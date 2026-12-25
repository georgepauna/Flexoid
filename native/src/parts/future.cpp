/**
 * More of the future, beside `scifi.cpp`: what is worn on the bridge of a ship, in a boarding action, on a job
 * that must not be seen and on a street where the law carries a rifle. Hard plates over a dark under-suit, a few
 * lights, and seams where a body bends.
 */
#include "future.h"

#include "../config.h"
#include "../core/prims.h"
#include "back.h"
#include "casual.h"
#include "drape.h"
#include "gear.h"
#include "hair.h"
#include "hats.h"
#include "modern.h"
#include "tops.h"

namespace fx::parts {

using gear::Gap, hair::stand, hats::gapOf, tops::Fit;

namespace {

double saw(double x) { return x - floor(x); }
/** The swelling of a sheet across its width: nought at both edges, as steep there as a circle is. */
double roll(double k) { return sqrt(max(0, sin(PI * k))); }
ChannelDef GLOW(const Str& label = "Lights", const Str& color = "#45d6ff") { return {.label = label, .color = color, .kind = "glow"}; }
ChannelDef UNDER(const Str& label = "Under-suit") { return {.label = label, .color = "#23272e", .kind = "knit"}; }
ChannelDef inked(const Str& label) {
  ChannelDef own = INK;
  own.label = label;
  return own;
}

List<Cover> all(const Cover& one, const List<Cover>& more = {}, const List<Cover>& last = {}) {
  List<Cover> of{one};
  of.insert(of.end(), more.begin(), more.end());
  of.insert(of.end(), last.begin(), last.end());
  return of;
}

void bringSuits() {
  registerPart({
    .id = "officertunic",
    .slot = "top",
    .filed = filed("scifi"),
    .label = "Officer's tunic",
    .about = "A close tunic that shuts to one side under a piped flap, with a high collar carrying rank pips, a yoke of a second colour across the shoulders, a lit badge on the breast and banded cuffs: an officer on the bridge of a ship or a station.",
    .walks = {"gentry", "guard", "learned"},
    .tags = {"ease", "longsleeve"},
    .channels = {{"main", {.label = "Tunic", .color = "#2f4a6a"}}, {"yoke", {.label = "Yoke & cuffs", .color = "#1d2b3f"}}, {"trim", {.label = "Piping & pips", .color = "#d9c06a", .kind = "metal"}}, {"glow", GLOW("Badge")}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.002;
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const Line neck = [t = &t](double th) { return t->m("neckBase", 0.012 - 0.01 * near(th, FRONT, 0.3)); };
      const double hem = t.m("hips", 0.015);
      c.loft("main", "torso", {.from = hem, .to = neck, .rows = 30, .offset = [=](double, double th, double tt) { return fit(th, tt); }, .lipStart = 0.007, .lipEnd = 0.005});
      // the yoke: over the shoulders and straight across the chest and the back
      const double yk = t.m("chest", 0.075);
      c.loft("yoke", "torso", {.from = yk, .to = neck, .rows = 10, .offset = [=](double, double th, double tt) { return fit(th, tt) + 0.0012; }, .lipStart = 0.003, .lipEnd = 0.005});
      piping(c, "trim", "torso", [&](double f) { return V2{yk, f * TAU}; }, [&](double th, double tt) { return fit(th, tt) + 0.0012; }, 0.0022, 44, 4);
      // the flap: from the right of the collar down to the hem, piped
      const double edge = FRONT - 0.3;
      ridge(c, "trim", "torso", hem + 0.004 / L, yk, edge, 0.03, [=](double, double th, double tt) { return fit(th, tt); }, 0.0026, 40);
      rivets(c, "trim", "torso", neck(FRONT) - 0.012 / L, c.ragged() ? List<double>{FRONT + 0.5} : List<double>{FRONT + 0.5, FRONT + 0.66, FRONT - 0.5}, O + 0.003, 0.0042);
      const double bt = t.m("chest", 0.02);
      patch(c, "yoke", "torso", bt - 0.022 / L, bt + 0.022 / L, FRONT + 0.4, FRONT + 0.62, [=](double, double a, double tt) { return fit(a, tt); }, 0.0026, 3);
      if (!c.torn()) strokes(c, "glow", "torso", [&](double a, double tt) { return fit(a, tt) + 0.0032; }, {{bt, bt, FRONT + 0.44, FRONT + 0.58}}, {.width = 0.008, .taper = false, .n = 4});
      bustLines(c, "ink", fit);
      bodyLines(c, "ink", fit, t.m("hips", 0.04), {.front = 0.0});
      band(c, "yoke", "torso", hem, hem + 0.03 / L, O + ease(0, hem) + 0.0006, 0.002);
      const double end = arm.m("wrist", -0.008);
      const Fit sl = fitted(c, O, {.tight = 0.003, .slack = 0.005});
      fittedSleeves(c, "main", end, sl, {.lip = 0.005, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double, auto) {
        const Tube& tube = c.tube("arm", side);
        band(c, "yoke", tube, end - 0.05 / AL, end + 0.003 / AL, sl(0, end) + 0.0006, 0.003);
        for (int i = 0; i < (c.ragged() ? 1 : 2); i++) band(c, "trim", tube, end - (0.062 + i * 0.014) / AL, end - (0.056 + i * 0.014) / AL, sl(0, end) + 0.001, 0.0016);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.03), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("wrist", -0.008))); },
  });

  registerPart({
    .id = "marinearmor",
    .slot = "top",
    .filed = filed("scifi"),
    .label = "Marine armour",
    .about = "Heavy boarding armour: a breastplate in three lapped plates with a lit bar across it, a ridged gorget, broad shoulder plates, forearm guards and short thigh plates, all over a dark under-suit: a marine at an airlock, a guard who expects to be shot at.",
    .walks = {"guard"},
    .tags = {"armor", "skirted", "longsleeve", "bulky"},
    .channels = {{"main", {.label = "Plates", .color = "#59664f", .kind = "metal"}}, {"accent", {.label = "Edges & marks", .color = "#e0b020", .kind = "plastic"}}, {"under", UNDER()}, {"glow", GLOW("Chest bar")}, {"ink", INK}},
    .build = [](Ctx& c) {
      c.whole();
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.009;
      const Line neck = neckline(c, 0.0);
      const double waist = t.m("waist", -0.035), top = t.m("chest", 0.1);
      underBriefs(c, "under");
      // belly, ribs, chest: each plate stands out over the one below; the chest swells
      const auto lap = [=](double tt) { return 0.005 * (1 - saw(((tt - waist) / (top - waist)) * 3)) + 0.008 * smoothstep(waist, top, tt) * (1 - smoothstep(top, top + 0.06 / L, tt)); };
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return O + (tt < top + 0.06 / L ? lap(tt) * (0.5 + 0.5 * near(th, FRONT, 2.2)) : 0); });
      for (int i = 1; i < 3; i++) {
        const double tt = lerp(waist, top, double(i) / 3);
        strokes(c, "ink", "torso", [&](double, double a) { return O + lap(a) + 0.006; }, {{tt, tt, 0, TAU}}, {.width = 0.002, .taper = false, .n = 44});
      }
      strokes(c, "glow", "torso", [&](double, double a) { return O + lap(a) + 0.0012; }, {{t.m("chest", 0.03), t.m("chest", 0.03), FRONT - 0.5, FRONT + 0.5}}, {.width = 0.009, .taper = false, .n = 10});
      strokes(c, "accent", "torso", [&](double, double a) { return O + lap(a) + 0.001; }, {{t.m("chest", 0.065), t.m("chest", 0.065), FRONT + 0.25, FRONT + 0.6}, {waist + 0.03 / L, waist + 0.03 / L, FRONT - 0.5, FRONT - 0.2}}, {.width = 0.006, .taper = false, .n = 6});
      // the gorget: a ridged ring that stands up round the neck
      c.loft("main", "torso", {.from = [=](double th) { return neck(th) - 0.03 / L; }, .to = t.m("neckBase", 0.035), .cols = 40, .steps = 6, .offset = [=](double k) { return O - 0.002 + 0.01 * sin(PI * min(1, k * 1.2)); }, .lipEnd = 0.006});
      // thigh plates: five, short
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.15, .offset = O, .flare = 0.1, .pleats = 0, .cols = 50, .bloom = 0.004});
      skirt(c, "main", shape);
      skirt(c, "accent", shape.with({.range = V2{0.9, 1}, .extra = 0.0016}));
      List<double> gaps;
      for (int i = 0; i < 5; i++) gaps.push_back(FRONT + 0.63 + (i * TAU) / 5);
      skirtLines(c, "ink", shape, gaps, {0.02, 1});
      band(c, "under", "torso", t.m("waist", -0.055), t.m("waist", -0.02), O + 0.003, 0.004);
      rivets(c, "accent", "torso", t.m("waist", -0.037), {FRONT}, O + 0.008, 0.012);
      const double end = arm.m("wrist", 0.01);
      const Fit sl = fitted(c, LAYER.top, {.tight = 0.003, .slack = 0.004});
      fittedSleeves(c, "under", end, sl, {.lip = 0.004, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double, auto) {
        const Tube& tube = c.tube("arm", side);
        const double a0 = arm.m("shoulder", -0.02), a1 = arm.m("bicep", 0.02);
        // shoulder plate, two lames under it; a guard from the elbow to the wrist
        c.loft("main", tube, {.from = a0, .to = a1, .rows = 10, .cols = 14, .theta = V2{-10 * DEG, 190 * DEG}, .offset = [=](double k) { return O + 0.008 + 0.012 * sin(PI * min(1, k * 1.3)); }, .lipStart = 0.005, .lipEnd = 0.005});
        c.loft("accent", tube, {.from = lerp(a0, a1, 0.9), .to = a1, .cols = 14, .steps = 2, .theta = V2{-10 * DEG, 190 * DEG}, .offset = O + 0.0135});
        const double f0 = arm.m("elbow", 0.04), f1 = arm.m("wrist", -0.02);
        c.loft("main", tube, {.from = f0, .to = f1, .rows = 8, .offset = [=](double k, double th) { return sl(th, lerp(f0, f1, k)) + 0.006 + 0.004 * near(th, 90 * DEG, 1.4); }, .lipStart = 0.004, .lipEnd = 0.004});
        strokes(c, "ink", tube, [&](double th, double tt) { return sl(th, tt) + 0.0108; }, {{f0 + 0.02 / AL, f1 - 0.02 / AL, 90 * DEG, 90 * DEG}}, {.width = 0.0018, .taper = false});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.035), c.t.torso.m("collar", -0.05)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", 0.01))); },
  });

  registerPart({
    .id = "marinehelmet",
    .slot = "hat",
    .filed = filed("scifi"),
    .label = "Marine helmet",
    .about = "A sealed helmet with a jutting face, a lit sight in the shape of a T, vents on the cheeks and a marked stripe before and behind the crown: worn with the marine armour, by whoever goes through the door first.",
    .walks = {"guard"},
    .channels = {{"main", {.label = "Shell", .color = "#59664f", .kind = "metal"}}, {"accent", {.label = "Crest & marks", .color = "#e0b020", .kind = "plastic"}}, {"glow", GLOW("Sight")}, {"ink", inked("Vents & seams")}},
    .hat = HatDef{.line = 0.7, .hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      c.whole();
      const double hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.03) + 0.01 * hs;
      // a round shell; the face pushed out into a muzzle below the eyes
      const Fit off = [=](double th, double tt) { return g + 0.018 * hs * pow(near(th, FRONT, 1.0), 1.5) + 0.014 * hs * pow(near(th, FRONT, 0.7), 2) * (1 - smoothstep(0.3, 0.5, tt)); };
      dome(c, "main", 0.0, [=](double, double th, double tt) { return off(th, tt); }, {}, 40, 24);
      piping(c, "main", "head", [](double f) { return V2{0.0, f * TAU}; }, [&](double th) { return off(th, 0); }, 0.005 * hs, 40, 4);
      // the sight: a bar across the eyes and a stem down the middle of the face
      const double eyes = 0.47;
      strokes(c, "glow", "head", [&](double th, double tt) { return off(th, tt) + 0.0008; }, {{eyes, eyes, FRONT - 0.62, FRONT + 0.62}, {eyes - 0.02, 0.2, FRONT, FRONT}}, {.width = 0.011 * hs, .taper = false, .n = 14});
      strokes(c, "ink", "head", [&](double th, double tt) { return off(th, tt) + 0.0005; }, {{eyes + 0.07, eyes + 0.07, FRONT - 0.9, FRONT + 0.9}, {line + 0.02, line + 0.02, 0, TAU}}, {.width = 0.0018, .taper = false, .n = 30});
      for (const double s : {1, -1}) {
        List<Stroke> vents;
        for (int i = 0; i < 3; i++) vents.push_back({0.3 - i * 0.07, 0.27 - i * 0.07, FRONT + s * 0.55, FRONT + s * 0.95});
        strokes(c, "ink", "head", [&](double th, double tt) { return off(th, tt) + 0.0006; }, vents, {.width = 0.005 * hs, .taper = false, .n = 5});
      }
      // the stripe: a flat ridge up the brow and one down the nape (they stop short of the crown, where a strip would pinch to a point)
      c.loft("accent", "head", {.from = line - 0.02, .to = 0.9, .rows = 8, .cols = 3, .theta = V2{FRONT - 0.13, FRONT + 0.13}, .offset = [=](double, double th, double tt) { return off(th, tt) + 0.005 * hs; }});
      c.loft("accent", "head", {.from = 0.3, .to = 0.9, .rows = 8, .cols = 3, .theta = V2{BACK - 0.13, BACK + 0.13}, .offset = [=](double, double th, double tt) { return off(th, tt) + 0.005 * hs; }});
    },
  });

  registerPart({
    .id = "stealthsuit",
    .slot = "top",
    .filed = filed("scifi"),
    .label = "Stealth suit",
    .about = "A skin-tight suit top of matt black weave, quilted in panels over the chest and shoulders, with a high neck and thin lines of light along the seams that go dark when it matters: an infiltrator, an assassin, a courier of things nobody carried.",
    .walks = {"rogue", "performer"},
    .tags = {"fitted", "longsleeve"},
    .channels = {{"main", {.label = "Weave", .color = "#1b1d22", .kind = "knit"}}, {"panel", {.label = "Panels", .color = "#2a2d35", .kind = "plastic"}}, {"glow", GLOW("Seam lights", "#7a5cff")}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double O = LAYER.top;
      const Fit fit = [=] { return O; };
      const Line neck = [nk = t.m("neckBase", 0.022)] { return nk; };
      const double hem = t.m("hips", 0.02);
      c.loft("main", "torso", {.from = hem, .to = neck, .rows = 32, .offset = O, .lipStart = 0.004, .lipEnd = 0.004});
      // panels: a chest piece cut in a V, the ribs each side, a spine piece
      c.loft("panel", "torso", {.from = [t = &t](double th) { return t->m("chest", -0.05 + 0.07 * (1 - near(th, FRONT, 1.1))); }, .to = t.m("chest", 0.085), .rows = 8, .cols = 20, .theta = V2{FRONT - 1.1, FRONT + 1.1}, .offset = O + 0.002, .lipStart = 0.002, .lipEnd = 0.002});
      for (const double s : {1, -1}) c.loft("panel", "torso", {.from = t.m("waist", -0.02), .to = t.m("chest", -0.06), .rows = 6, .cols = 6, .theta = V2{FRONT + s * 0.95 - 0.33, FRONT + s * 0.95 + 0.33}, .offset = O + 0.002, .lipStart = 0.002, .lipEnd = 0.002});
      c.loft("panel", "torso", {.from = t.m("waist", 0.0), .to = t.m("shoulder", -0.04), .rows = 10, .cols = 5, .theta = V2{BACK - 0.3, BACK + 0.3}, .offset = O + 0.002, .lipStart = 0.002, .lipEnd = 0.002});
      if (!c.torn()) {
        List<Stroke> lights;
        for (const double s : {1, -1}) {
          lights.push_back({t.m("waist", -0.03), t.m("chest", -0.05), FRONT + s * 0.45, FRONT + s * 0.6});
          lights.push_back({t.m("waist", 0.0), t.m("shoulder", -0.05), BACK + s * 0.38, BACK + s * 0.38});
        }
        strokes(c, "glow", "torso", O + 0.0012, lights, {.width = 0.0028, .taper = false, .n = 12});
      }
      bustLines(c, "ink", fit);
      strokes(c, "ink", "torso", O + 0.0006, {{t.m("waist", -0.03), t.m("waist", -0.03), 0, TAU}}, {.width = 0.0014, .taper = false, .n = 40});
      const double end = arm.m("wrist", 0.012);
      const Fit sl = fitted(c, O, {.tight = 0.002, .slack = 0.002});
      fittedSleeves(c, "main", end, sl, {.lip = 0.003, .neck = neck});
      c.sides([&](Side side, double, auto) {
        const Tube& tube = c.tube("arm", side);
        const auto onSleeve = [=](double, double th, double tt) { return sl(th, tt) + 0.002; };
        c.loft("panel", tube, {.from = arm.m("shoulder", -0.01), .to = arm.m("bicep", 0.0), .rows = 6, .cols = 10, .theta = V2{0, 180 * DEG}, .offset = onSleeve, .lipEnd = 0.002});
        c.loft("panel", tube, {.from = arm.m("elbow", 0.05), .to = arm.m("wrist", -0.02), .rows = 6, .cols = 8, .theta = V2{20 * DEG, 160 * DEG}, .offset = onSleeve, .lipStart = 0.002, .lipEnd = 0.002});
        if (!c.ragged()) strokes(c, "glow", tube, [&](double th, double tt) { return sl(th, tt) + 0.0032; }, {{arm.m("elbow", 0.07), arm.m("wrist", -0.04), 90 * DEG, 90 * DEG}}, {.width = 0.0026, .taper = false});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.03), c.t.torso.m("collar", -0.01)), armCover(c.t.armL.m("wrist", 0.012))); },
  });

  registerPart({
    .id = "tacvest",
    .slot = "top",
    .filed = filed("modern scifi wasteland"),
    .label = "Cropped tactical vest",
    .about = "A short armoured vest that stops above the waist, with three pouches across the front, webbing on the back, a status light on the breast and a fitted shirt under it: private security, a street enforcer, a bounty hunter between jobs.",
    .walks = {"guard", "rogue", "traveller", "labourer"},
    .tags = {"halfsleeves", "padded"},
    .channels = {{"main", {.label = "Vest", .color = "#3a3f47", .kind = "leather"}}, {"shirt", {.label = "Shirt", .color = "#8a2f2f", .kind = "knit"}}, {"strap", {.label = "Webbing & pouches", .color = "#26292f"}}, {"glow", GLOW("Status light")}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, O = LAYER.top;
      const Line neck = neckline(c, 0.012);
      bodice(c, "shirt", t.m("hips", 0.03), neck, O);
      const Fit sl = fitted(c, O, {.tight = 0.003, .slack = 0.004});
      fittedSleeves(c, "shirt", arm.m("bicep", 0.03), sl, {.lip = 0.004, .ink = "ink", .neck = neck});
      // the vest: from just above the waist up to two broad straps over the shoulders
      const double V = O + 0.008, crop = t.m("waist", 0.02);
      const StrapLine line = strapLine(c, 0.09, 0.07, 0.04);
      bodice(c, "main", crop, line, V);
      piping(c, "strap", "torso", [&](double f) { return V2{crop + 0.004 / L, f * TAU}; }, V + 0.0006, 0.0034, 44, 4);
      edging(c, "strap", line, V + 0.0006, 0.003);
      const int n = c.torn() ? 2 : 3;
      for (int i = 0; i < n; i++) {
        const double th = FRONT + (i - 1) * 0.5, p0 = crop + 0.012 / L, p1 = crop + 0.085 / L;
        patch(c, "strap", "torso", p0, p1, th - 0.2, th + 0.2, [=] { return V; }, 0.011, 4);
        strokes(c, "ink", "torso", V + 0.0116, {{p1 - 0.025 / L, p1 - 0.025 / L, th - 0.18, th + 0.18}}, {.width = 0.0016, .taper = false, .n = 5});
      }
      List<Stroke> webs;
      for (int i = 0; i < 3; i++) webs.push_back({crop + (0.03 + i * 0.045) / L, crop + (0.03 + i * 0.045) / L, BACK - 0.8, BACK + 0.8});
      strokes(c, "strap", "torso", V + 0.0008, webs, {.width = 0.009, .taper = false, .n = 12});
      const double bt = t.m("chest", 0.03);
      patch(c, "strap", "torso", bt - 0.016 / L, bt + 0.016 / L, FRONT + 0.35, FRONT + 0.65, [=] { return V; }, 0.003, 3);
      if (!c.ragged()) strokes(c, "glow", "torso", V + 0.0036, {{bt, bt, FRONT + 0.42, FRONT + 0.58}}, {.width = 0.007, .taper = false, .n = 4});
      bodyLines(c, "ink", [=] { return O; }, t.m("hips", 0.05), {.front = 0.0});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.04), c.t.torso.m("collar", -0.085)), armCover(c.t.armL.m("bicep", 0.03))); },
  });

  registerPart({
    .id = "labtunic",
    .slot = "top",
    .filed = filed("scifi"),
    .label = "Researcher's tunic",
    .about = "A long pale tunic to the middle of the thigh that shuts down one side under a seam of light, with a round stand collar, a pocket of instruments on the sleeve and a lit tag on the breast: a researcher, a ship's doctor, a keeper of an archive.",
    .walks = {"learned", "gentry"},
    .tags = {"outer", "skirted", "longsleeve"},
    .channels = {{"main", {.label = "Tunic", .color = "#dfe6ea"}}, {"trim", {.label = "Collar, cuffs & pocket", .color = "#7fa3b8"}}, {"glow", GLOW("Seam & tag")}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.006, waist = t.m("waist", -0.03);
      const Fit fit = [=] { return O; };
      const Line neck = [t = &t](double th) { return t->m("neckBase", 0.012 - 0.008 * near(th, FRONT, 0.3)); };
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, O);
      c.loft("trim", "torso", {.from = [=](double th) { return neck(th) - 0.008 / L; }, .to = [=](double th) { return neck(th) + 0.026 / L; }, .steps = 4, .offset = [=](double k) { return O - 0.001 - 0.004 * k; }, .lipEnd = 0.004});
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.3, .offset = O, .flare = 0.06, .pleats = 0, .cols = 48, .bloom = 0.004});
      skirt(c, "main", shape);
      if (!c.ragged()) skirt(c, "trim", shape.with({.range = V2{0.93, 1}, .extra = 0.0014, .lip = 0}));
      // the closing: off to the wearer's right, from the collar to the hem; it glows unless the cell is dead
      const double edge = FRONT - 0.34, top = neck(edge) - 0.008 / L;
      ridge(c, "main", "torso", waist, top, edge, 0.035, [=] { return O; }, 0.0022, 30);
      skirt(c, "main", shape.with({.theta = V2{edge - 0.035, edge + 0.035}, .cols = 2, .range = V2{0, 0.99}, .extra = 0.0022, .lip = 0}));
      if (!c.torn()) {
        strokes(c, "glow", "torso", O + 0.0036, {{waist, top, edge, edge}}, {.width = 0.008, .taper = false, .n = 20});
        skirt(c, "glow", shape.with({.theta = V2{edge - 0.014, edge + 0.014}, .cols = 1, .range = V2{0, 0.6}, .extra = 0.0036, .lip = 0}));
      }
      const double bt = t.m("chest", 0.02);
      patch(c, "trim", "torso", bt - 0.022 / L, bt + 0.022 / L, FRONT + 0.3, FRONT + 0.75, [=] { return O; }, 0.0022, 3);
      strokes(c, "glow", "torso", O + 0.003, {{bt, bt, FRONT + 0.38, FRONT + 0.67}}, {.width = 0.012, .taper = false, .n = 4});
      bustLines(c, "ink", fit);
      bodyLines(c, "ink", fit, waist + 0.02 / L, {.front = 0.0});
      skirtLines(c, "ink", shape, {BACK, FRONT + 1.5, FRONT - 1.5}, {0.15, 0.92});
      const double end = arm.m("wrist", -0.008);
      const Fit sl = fitted(c, O - 0.003, {.tight = 0.003, .slack = 0.006, .folds = 0.003});
      fittedSleeves(c, "main", end, sl, {.lip = 0.005, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double sgn, auto) {
        const Tube& tube = c.tube("arm", side);
        band(c, "trim", tube, end - 0.04 / AL, end + 0.003 / AL, sl(0, end) + 0.0006, 0.0028);
        // the pocket on the left sleeve, three styli in it
        if (sgn > 0) {
          const double p0 = arm.m("bicep", -0.03), p1 = arm.m("bicep", 0.04);
          patch(c, "trim", tube, p0, p1, 60 * DEG, 120 * DEG, [=](double, double th, double tt) { return sl(th, tt) + 0.001; }, 0.003, 4);
          for (int i = 0; i < (c.ragged() ? 1 : 3); i++) strokes(c, i == 1 ? "glow" : "ink", tube, [&](double th, double tt) { return sl(th, tt) + 0.0046; }, {{p0 - 0.012 / AL, p0 + 0.03 / AL, (75 + i * 15) * DEG, (75 + i * 15) * DEG}}, {.width = 0.003, .taper = false, .n = 4});
        }
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.03)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.008))); },
  });

  registerPart({
    .id = "envoyrobe",
    .slot = "top",
    .filed = filed("scifi"),
    .label = "Envoy's robe",
    .about = "A robe of state to the ankle under a long stole of a second colour that hangs before and behind, with a high open collar standing behind the head, a lit clasp at the throat and deep banded sleeves: an envoy between worlds, a councillor, the speaker of a house.",
    .walks = {"gentry", "learned"},
    .tags = {"outer", "skirted", "thicksleeves"},
    .channels = {{"main", {.label = "Robe", .color = "#3a2f52"}}, {"stole", {.label = "Stole & collar", .color = "#c9b37a"}}, {"trim", {.label = "Bands", .color = "#8a7a4a", .kind = "metal"}}, {"glow", GLOW("Clasp", "#ffd27a")}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.004, waist = t.m("waist", -0.03);
      const Fit fit = [=] { return O; };
      const Line neck = neckline(c, 0.01);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, O);
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = 0.07, .offset = O, .flare = 0.2, .pleats = 6, .pleatDepth = 0.026, .rows = 16, .cols = 48, .bloom = 0.005, .clear = 0.034, .seat = 0.09});
      skirt(c, "main", shape);
      skirtLines(c, "ink", shape, pleatLines(shape), {0.2, 0.92});
      if (!c.ragged()) skirt(c, "trim", shape.with({.range = V2{14.6 / 16, 15.2 / 16}, .extra = 0.0016, .lip = 0}));
      // the stole: on the skirt's own columns and as long as it is, so that it folds as the robe does
      const double W = 0.36, SW = (3 * TAU) / *shape.cols;
      for (const double mid : {FRONT, BACK}) {
        bodice(c, "stole", waist, neck, O + 0.003, V2{mid - W, mid + W}, 20, 8);
        skirt(c, "stole", shape.with({.theta = V2{mid - SW, mid + SW}, .cols = 6, .range = V2{0, c.torn() && mid == FRONT ? 0.6 : 0.9}, .extra = 0.005, .lip = 0.004}));
        for (const double s : {-1, 1}) strokes(c, "trim", "torso", O + 0.0062, {{waist, t.m("shoulder", -0.06), mid + s * (W - 0.03), mid + s * (W - 0.03)}}, {.width = 0.004, .taper = false, .n = 14});
      }
      // the collar: a fan standing behind the head, open in front; the clasp where it closes
      c.loft("stole", "torso", {.from = [=](double th) { return neck(th) - 0.01 / L; }, .to = [t = &t](double th) { return t->m("neckBase", 0.03 + 0.085 * pow(near(th, BACK, 1.5), 0.8)); }, .cols = 30, .steps = 7, .theta = V2{FRONT + 0.55, FRONT + TAU - 0.55}, .offset = [=](double k, double th) { return O + 0.002 + 0.03 * k * k * near(th, BACK, 1.9); }, .lipEnd = 0.005});
      rivets(c, "glow", "torso", neck(FRONT) - 0.014 / L, {FRONT}, O + 0.006, c.torn() ? 0.006 : 0.011);
      band(c, "trim", "torso", t.m("waist", -0.045), t.m("waist", -0.015), O + 0.0045, 0.003);
      bodyLines(c, "ink", fit, waist + 0.02 / L, {.front = 0});
      // sleeves that open into a deep cuff, banded twice
      const double end = arm.m("wrist", 0.0), el = arm.m("elbow");
      const Fit bell = [=](double th, double tt) {
        const double k = smoothstep(el - 0.06 / AL, end, tt);
        return O - 0.002 + 0.012 * k + 0.045 * pow(k, 1.6) * pow(near(th, 270 * DEG, 1.5), 1.3);
      };
      fittedSleeves(c, "main", end, bell, {.lip = 0.008, .neck = neck});
      c.sides([&](Side side, double, auto) {
        const Tube& tube = c.tube("arm", side);
        for (const double d : c.ragged() ? List<double>{0.03} : List<double>{0.03, 0.06}) band(c, "trim", tube, end - (d + 0.012) / AL, end - d / AL, 0, 0, {.steps = 2, .offset = [=](double, double th, double tt) { return bell(th, tt) + 0.0016; }});
        strokes(c, "ink", tube, bell, {{el + 0.02 / AL, end - 0.07 / AL, 240 * DEG, 252 * DEG}}, {.width = 0.003});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.085)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", 0))); },
  });

  registerPart({
    .id = "scoutarmor",
    .slot = "top",
    .filed = filed("scifi"),
    .label = "Scout armour",
    .about = "Light armour to move far and fast in: one moulded plate over the chest and one over the back joined by straps, a single guard on the left shoulder, a lit band on the collar and a dark under-suit with ribbed joints: a pathfinder, a courier under fire, a ranger of a new world.",
    .walks = {"guard", "traveller", "rogue"},
    .tags = {"armor", "longsleeve"},
    .channels = {{"main", {.label = "Plates", .color = "#b8b09a", .kind = "plastic"}}, {"accent", {.label = "Straps & marks", .color = "#c2532f"}}, {"under", UNDER()}, {"glow", GLOW()}, {"ink", INK}},
    .build = [](Ctx& c) {
      c.whole();
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, U = LAYER.top, O = LAYER.top + 0.007;
      const Line neck = [t = &t](double th) { return t->m("neckBase", 0.014 - 0.008 * near(th, FRONT, 0.3)); };
      const double hem = t.m("hips", 0.02);
      const Fit fit = [=] { return U; };
      c.loft("under", "torso", {.from = hem, .to = neck, .rows = 30, .offset = U, .lipStart = 0.006, .lipEnd = 0.004});
      for (const double d : {-0.03, 0.0, 0.03}) strokes(c, "ink", "torso", U + 0.0005, {{t.m("waist", d), t.m("waist", d), 0, TAU}}, {.width = 0.0014, .taper = false, .n = 40});
      // the plates: chest and back, each a shield that stops short of the arms and the belly
      const double p0 = t.m("waist", 0.03), p1 = t.m("chest", 0.085);
      for (const double mid : {FRONT, BACK}) {
        const double W = mid == FRONT ? 0.95 : 0.85;
        c.loft("main", "torso", {.from = [=](double th) { return p0 + (0.05 * pow(abs(th - mid) / W, 2)) / L; }, .to = [=](double th) { return p1 - (0.03 * pow(abs(th - mid) / W, 2)) / L; }, .rows = 12, .cols = 20, .theta = V2{mid - W, mid + W}, .offset = [=](double k, double th) { return O + 0.006 * sin(PI * min(1, k * 1.1)) * near(th, mid, W * 1.4); }, .lipStart = 0.005, .lipEnd = 0.005});
        strokes(c, "ink", "torso", O + 0.0066, {{p0 + 0.03 / L, p1 - 0.02 / L, mid, mid}}, {.width = 0.0016, .taper = false});
        if (!(c.torn() && mid == BACK)) strokes(c, "accent", "torso", O + 0.0062, {{t.m("chest", 0.03), t.m("chest", 0.03), mid + 0.25, mid + 0.6}}, {.width = 0.007, .taper = false, .n = 6});
      }
      // straps over the shoulders and round the ribs hold the two together
      const auto onSuit = [=] { return U + 0.0008; };
      for (const double s : {1, -1}) {
        for (const double mid : {FRONT, BACK}) patch(c, "accent", "torso", p1 - 0.02 / L, t.m("collar", -0.004), mid + s * 0.46, mid + s * 0.7, onSuit, 0.003, 6);
        patch(c, "accent", "torso", t.m("waist", 0.075), t.m("waist", 0.105), FRONT + s * 0.85, FRONT + s * (PI - 0.75), onSuit, 0.003, 3);
      }
      c.loft("under", "torso", {.from = [=](double th) { return neck(th) - 0.008 / L; }, .to = t.m("neckBase", 0.04), .steps = 4, .offset = [=](double k) { return U + 0.001 + 0.003 * sin(PI * k); }, .lipEnd = 0.004});
      if (!c.torn()) piping(c, "glow", "torso", [&](double f) { return V2{t.m("neckBase", 0.024), FRONT + 0.5 + (TAU - 1.0) * f}; }, U + 0.0065, 0.0024, 30, 4);
      bustLines(c, "ink", fit);
      const double end = arm.m("wrist", 0.008);
      const Fit sl = fitted(c, U, {.tight = 0.003, .slack = 0.003});
      fittedSleeves(c, "under", end, sl, {.lip = 0.004, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double sgn, auto) {
        const Tube& tube = c.tube("arm", side);
        const double el = arm.m("elbow");
        for (const double d : {-0.02, 0.0, 0.02}) strokes(c, "ink", tube, [&](double th, double tt) { return sl(th, tt) + 0.0005; }, {{el + d / AL, el + d / AL, 0, TAU}}, {.width = 0.0013, .taper = false, .n = 14});
        band(c, "main", tube, end - 0.07 / AL, end - 0.01 / AL, sl(0, end) + 0.001, 0.004);
        if (sgn > 0) {
          const double a0 = arm.m("shoulder", -0.02), a1 = arm.m("bicep", 0.0);
          c.loft("main", tube, {.from = a0, .to = a1, .rows = 10, .cols = 14, .theta = V2{-10 * DEG, 190 * DEG}, .offset = [=](double k) { return O + 0.004 + 0.009 * sin(PI * min(1, k * 1.3)); }, .lipStart = 0.005, .lipEnd = 0.005});
          c.loft("accent", tube, {.from = lerp(a0, a1, 0.88), .to = a1, .cols = 14, .steps = 2, .theta = V2{-10 * DEG, 190 * DEG}, .offset = O + 0.0092});
        }
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.03), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("wrist", 0.008))); },
  });

  registerPart({
    .id = "medicarmor",
    .slot = "top",
    .filed = filed("scifi"),
    .label = "Medic's armour",
    .about = "White armour that is seen from far off: a moulded plate over the chest and one over the back with three narrow plates under each down to the belt, a round guard on each shoulder and one along each forearm, the left with a lit strip to read by. A broad band of colour runs down the left of the chest and round the right arm, and three sealed cells ride between the shoulder blades. A medic of the line, a rescue crew, a ship's surgeon sent down with the landing party.",
    .walks = {"learned", "guard"},
    .tags = {"armor", "longsleeve"},
    .channels = {{"main", {.label = "Plates", .color = "#e6e8e4", .kind = "plastic"}}, {"accent", {.label = "Marks", .color = "#2f9a8c"}}, {"pack", {.label = "Cells", .color = "#9aa3a8", .kind = "metal"}}, {"under", UNDER()}, {"glow", GLOW()}, {"ink", INK}},
    .build = [](Ctx& c) {
      c.whole();
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, U = LAYER.top, O = LAYER.top + 0.007;
      const Line neck = [t = &t](double th) { return t->m("neckBase", 0.014 - 0.008 * near(th, FRONT, 0.3)); };
      const double hem = t.m("hips", 0.02);
      const Fit fit = [=] { return U; };
      c.loft("under", "torso", {.from = hem, .to = neck, .rows = 30, .offset = U, .lipStart = 0.006, .lipEnd = 0.004});
      // chest and back: a plate each to under the arms, and three lames below it that slide over one another
      const double w0 = t.m("waist", -0.012), c0 = t.m("chest", -0.07), c1 = t.m("collar", -0.035);
      const auto swell = [=](double k, double th, double mid) { return O + 0.007 * sin(PI * min(1, k * 1.15)) * near(th, mid, 1.7); };
      for (const double mid : {FRONT, BACK}) {
        const double W = 1.42, w = mid == FRONT ? 1.2 : 1.1;
        c.loft("main", "torso", {.from = c0, .to = [=](double th) { return c1 - (0.04 * pow(abs(th - mid) / W, 2)) / L; }, .rows = 12, .cols = 22, .theta = V2{mid - W, mid + W}, .offset = [=](double k, double th) { return swell(k, th, mid); }, .lipStart = 0.006, .lipEnd = 0.005});
        for (int i = 0; i < 3; i++) {
          if (c.torn() && mid == FRONT && i == 0) continue;
          const double up = lerp(w0, c0, double(i + 1) / 3);
          c.loft("main", "torso", {.from = lerp(w0, c0, double(i) / 3), .to = up + 0.01 / L, .cols = 16, .steps = 4, .theta = V2{mid - w, mid + w}, .offset = [=](double k) { return O - 0.002 + 0.0045 * sin(PI * min(1, k * 1.2)) + 0.0012 * i; }, .lipStart = 0.004, .lipEnd = 0.004});
          strokes(c, "ink", "torso", O + 0.0036 + 0.0012 * i, {{up, up, mid - w + 0.06, mid + w - 0.06}}, {.width = 0.0014, .taper = false, .n = 20});
        }
      }
      // the mark of the trade: a band down the left of the chest (scraped off a ragged suit), a light on the right
      if (!c.ragged()) strokes(c, "accent", "torso", [&](double th) { return swell(0.5, th, FRONT) + 0.0008; }, {{c0 + 0.03 / L, c1 - 0.075 / L, FRONT + 0.42, FRONT + 0.42}}, {.width = 0.024, .taper = false, .n = 8});
      if (!c.torn()) patch(c, "glow", "torso", t.m("chest", 0.036), t.m("chest", 0.05), FRONT - 0.52, FRONT - 0.3, [=](double, double th) { return swell(0.55, th, FRONT) + 0.0006; }, 0.0012, 2);
      strokes(c, "ink", "torso", [&](double th) { return swell(0.5, th, BACK) + 0.0006; }, {{c0 + 0.02 / L, c1 - 0.05 / L, BACK, BACK}}, {.width = 0.0015, .taper = false});
      c.loft("main", "torso", {.from = [=](double th) { return neck(th) - 0.01 / L; }, .to = t.m("neckBase", 0.04), .steps = 4, .offset = [=](double k) { return U + 0.0025 + 0.004 * sin(PI * k); }, .lipEnd = 0.004});
      // three cells on the back, under a bar that holds them (one gone from a ragged suit)
      const Fn<Skin(const Vec3& p)> sk = torsoSkin(c);
      for (const int i : {-1, 0, 1}) {
        if (c.ragged() && i == 1) continue;
        const Pt a = onTorso(c, BACK + i * 0.34, c.d.chestY + 0.045, O + 0.026);
        ball(c.m("pack"), facing(a.p, a.n, {0.027, 0.072, 0.024}), sk, {.rows = 8, .cols = 10});
      }
      patch(c, "accent", "torso", t.m("chest", 0.03), t.m("chest", 0.06), BACK - 0.52, BACK + 0.52, [=] { return O + 0.04; }, 0.003, 3);
      bustLines(c, "ink", fit);
      const double end = arm.m("wrist", 0.008);
      const Fit sl = fitted(c, U, {.tight = 0.003, .slack = 0.003});
      fittedSleeves(c, "under", end, sl, {.lip = 0.004, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double sgn, auto) {
        const Tube& tube = c.tube("arm", side);
        const double el = arm.m("elbow");
        for (const double d : {-0.02, 0.0, 0.02}) strokes(c, "ink", tube, [&](double th, double tt) { return sl(th, tt) + 0.0005; }, {{el + d / AL, el + d / AL, 0, TAU}}, {.width = 0.0013, .taper = false, .n = 14});
        const double a0 = arm.m("shoulder", -0.02), a1 = arm.m("bicep", 0.0);
        c.loft("main", tube, {.from = a0, .to = a1, .rows = 10, .cols = 14, .theta = V2{-10 * DEG, 190 * DEG}, .offset = [=](double k) { return O + 0.004 + 0.009 * sin(PI * min(1, k * 1.3)); }, .lipStart = 0.005, .lipEnd = 0.005});
        if (sgn < 0) band(c, "accent", tube, a1 + 0.012 / AL, a1 + 0.045 / AL, sl(0, a1) + 0.0012, 0.003);
        // a guard along the outside of the forearm
        const double f0 = el + 0.045 / AL, f1 = end - 0.02 / AL;
        c.loft("main", tube, {.from = f0, .to = f1, .rows = 8, .cols = 12, .theta = V2{-5 * DEG, 185 * DEG}, .offset = [=](double k, double th, double tt) { return sl(th, tt) + 0.003 + 0.005 * sin(PI * min(1, k * 1.3)); }, .lipStart = 0.004, .lipEnd = 0.004});
        if (sgn > 0 && !c.torn()) c.loft("glow", tube, {.from = lerp(f0, f1, 0.3), .to = lerp(f0, f1, 0.7), .cols = 3, .steps = 2, .theta = V2{70 * DEG, 110 * DEG}, .offset = [=](double, double th, double tt) { return sl(th, tt) + 0.0092; }});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.03), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("wrist", 0.008))); },
  });

  registerPart({
    .id = "corpsuit",
    .slot = "top",
    .filed = filed("scifi"),
    .label = "Corporate suit",
    .about = "A dark jacket to the hip cut close, shut slantwise from the right of a tall stand collar to the left hip under a piped edge with three lit studs, the mark of the house on the breast: somebody on the forty-first floor, a negotiator, a clean kind of threat.",
    .walks = {"gentry", "learned", "townsfolk"},
    .tags = {"outer", "skirted", "longsleeve"},
    .channels = {{"main", {.label = "Suit", .color = "#22252b"}}, {"trim", {.label = "Piping & mark", .color = "#8d9399", .kind = "metal"}}, {"glow", GLOW("Studs")}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.004;
      const Line neck = [t = &t](double th) { return t->m("neckBase", 0.006 - 0.006 * near(th, FRONT, 0.3)); };
      const LongCoat coat = longCoat(c, {.length = 0.12, .flare = 0.03, .neck = neck, .O = O});
      const Fit& fit = coat.fit;
      const SkirtOpts& shape = coat.shape;
      const double waist = coat.waist;
      // the collar: tall, open two fingers at the throat, piped along its top
      const auto cth = [](double f) { return FRONT + 0.14 + (TAU - 0.28) * f; };
      const Line ctop = [=](double th) { return min(1, neck(th) + 0.05 / L); };
      c.loft("main", "torso", {.from = [=](double th) { return neck(th) - 0.008 / L; }, .to = ctop, .cols = 30, .steps = 5, .theta = V2{cth(0), cth(1)}, .offset = [=](double k) { return O - 0.001 - 0.005 * k; }, .lipEnd = 0.004});
      if (!c.ragged()) piping(c, "trim", "torso", [&](double f) { return V2{ctop(cth(f)), cth(f)}; }, O - 0.0055, 0.0022, 30, 4);
      // the closing: slantwise over the chest and straight down the skirt from where it meets the waist
      const double a0 = FRONT - 0.22, a1 = FRONT + 0.5, y0 = neck(a0) - 0.012 / L;
      const auto at = [&](double f) { return V2{lerp(y0, waist, f), lerp(a0, a1, f)}; };
      piping(c, "trim", "torso", at, O + 0.0006, 0.003, 24, 4);
      skirt(c, "trim", shape.with({.theta = V2{a1 - 0.025, a1 + 0.025}, .cols = 1, .range = V2{0, 0.98}, .extra = 0.002, .lip = 0}));
      for (const double f : c.torn() ? List<double>{0.25} : List<double>{0.25, 0.5, 0.75}) rivets(c, "glow", "torso", at(f)[0], {at(f)[1] + 0.11}, O + 0.004, 0.009);
      // a welt pocket either side, and the mark
      for (const double s : {1, -1}) strokes(c, "ink", "torso", O + 0.001, {{waist + 0.034 / L, waist + 0.03 / L, FRONT + s * 0.78, FRONT + s * 1.18}}, {.width = 0.002, .taper = false});
      patch(c, "trim", "torso", t.m("chest", 0.03), t.m("chest", 0.052), FRONT + 0.52, FRONT + 0.74, [=] { return O; }, 0.002, 2);
      bustLines(c, "ink", fit);
      bodyLines(c, "ink", fit, waist + 0.02 / L, {.front = 0});
      skirtLines(c, "ink", shape, {BACK}, {0.1, 0.9});
      c.sides([&](Side side, double, auto) {
        const double w = arm.m("wrist", -0.012);
        band(c, "trim", c.tube("arm", side), w - 0.012 / AL, w + 0.002 / AL, coat.sl(0, w) + 0.0004, 0.002);
      });
    },
    .covers = coatCovers,
  });

  registerPart({
    .id = "lighthoodie",
    .slot = "top",
    .filed = filed("scifi"),
    .label = "Light-strip hoodie",
    .about = "A dark hooded top with a line of light sewn round the hem, down the outside of each sleeve and round the edge of the hood that lies on the back: a street after rain, a courier who wants to be seen, a kid who does not.",
    .walks = {"townsfolk", "rogue", "performer", "traveller"},
    .tags = {"outer", "ease", "thicksleeves"},
    .channels = {{"main", {.label = "Fleece", .color = "#26282e", .kind = "knit"}}, {"trim", {.label = "Ribbing & cords", .color = "#3a3d45", .kind = "knit"}}, {"glow", GLOW("Light strips", "#ff4fd8")}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer, hem = t.m("hips", 0.0), hemTop = t.m("hips", 0.045);
      const Line neck = neckline(c, 0.01);
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt) - 0.007 * (1 - smoothstep(hem, hemTop, tt)) + 0.0035 * sin(PI * smoothstep(hemTop, hemTop + 0.07 / L, tt)); };
      bodice(c, "main", hem, neck, [=](double, double th, double tt) { return fit(th, tt); });
      band(c, "trim", "torso", hem - 0.002, hemTop, O - 0.009, 0.005);
      // the strips: a dead cell leaves a gap in the one round the hem, and a torn sleeve has lost its own
      const double lit = c.torn() ? 0.62 : c.ragged() ? 0.86 : 1;
      piping(c, "glow", "torso", [&](double f) { return V2{hemTop + 0.006 / L, FRONT + 0.3 + f * lit * TAU}; }, [&](double th, double tt) { return fit(th, tt) + 0.004; }, 0.0055, 44, 4);
      bodyLines(c, "ink", fit, hemTop);
      // the pocket across the belly: its two slanted mouths
      for (const double s : {1, -1}) strokes(c, "ink", "torso", [&](double th, double tt) { return fit(th, tt) + 0.001; }, {{t.m("hips", 0.06), t.m("waist", 0.0), FRONT + s * 0.62, FRONT + s * 0.36}}, {.width = 0.002, .taper = false});
      const double wrist = arm.m("wrist", -0.01);
      const Fit sl = fitted(c, O - 0.003, {.tight = 0.0035, .slack = 0.006, .folds = 0.004});
      fittedSleeves(c, "main", wrist, sl, {.ink = "ink", .neck = neck});
      c.sides([&](Side side, double sgn, auto) {
        const Tube& tube = c.tube("arm", side);
        band(c, "trim", tube, wrist - 0.035 / AL, wrist + 0.002 / AL, sl(0, wrist) - 0.001, 0.004);
        if (!(c.torn() && sgn < 0)) strokes(c, "glow", tube, [&](double th, double tt) { return sl(th, tt) + 0.0055; }, {{arm.m("shoulder", 0.03), wrist - 0.045 / AL, 90 * DEG, 90 * DEG}}, {.width = 0.007, .taper = false, .n = 18});
      });
      // the hood, down: a fat roll round the back of the neck, lit along its edge, and the two cords
      const auto hth = [](double f) { return FRONT + 0.45 + (TAU - 0.9) * f; };
      c.loft("main", "torso", {.from = [=](double th) { return neck(th) - (0.02 + 0.1 * pow(near(th, BACK, 1.1), 1.4)) / L; }, .to = [=](double th) { return neck(th) + 0.018 / L; }, .cols = 36, .steps = 6, .theta = V2{hth(0), hth(1)}, .offset = [=](double k, double th) { return O + 0.004 + (0.012 + 0.016 * near(th, BACK, 1.3)) * roll(k); }});
      piping(c, "glow", "torso", [&](double f) { return V2{neck(hth(f)) - (0.045 * pow(near(hth(f), BACK, 1.1), 1.4)) / L, hth(f)}; }, [=](double th) { return O + 0.02 + 0.016 * near(th, BACK, 1.3); }, 0.0055, 30, 4);
      for (const double s : {1, -1}) strokes(c, "trim", "torso", O + 0.004, {{neck(FRONT + s * 0.3) - 0.005 / L, neck(FRONT + s * 0.3) - (0.09 - 0.012 * s) / L, FRONT + s * 0.2, FRONT + s * 0.16}}, {.width = 0.0022, .taper = false});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.01), c.t.torso.m("collar", -0.03)), armCover(c.t.armL.m("wrist", -0.01))); },
  });

  registerPart({
    .id = "asymcoat",
    .slot = "top",
    .filed = filed("scifi"),
    .label = "Asymmetrical coat",
    .about = "A coat cut on the slant: to the thigh on the right and to the calf on the left, where a long panel hangs from the hip, shut far over to one side by three buckled straps under a collar that stands to the jaw: a fixer, a duellist of the lower city, somebody who is paid to be remembered.",
    .walks = {"rogue", "gentry", "traveller", "performer"},
    .tags = {"outer", "skirted", "thicksleeves"},
    .channels = {{"main", {.label = "Coat", .color = "#3a2f3f"}}, {"trim", {.label = "Straps, collar & panel edge", .color = "#17151a", .kind = "leather"}}, {"buckle", {.label = "Buckles", .color = "#b9b4a8", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer;
      const Line neck = [t = &t](double th) { return t->m("neckBase", 0.004 - 0.01 * near(th, FRONT, 0.4)); };
      const LongCoat coat = longCoat(c, {.length = 0.3, .flare = 0.09, .neck = neck, .O = O});
      const Fit &fit = coat.fit, &sl = coat.sl;
      const SkirtOpts& shape = coat.shape;
      const double waist = coat.waist;
      // the long side: a panel from the front of the left hip round to the middle of the back, to the calf; rags of it once it is torn
      const double p0 = FRONT + 0.35, p1 = BACK + 0.25;
      const SkirtOpts panel = shape.with({.hem = c.d.hipY - (c.torn() ? 0.48 : 0.66), .theta = V2{p0, p1}, .cols = 20, .extra = 0.003});
      skirt(c, "main", panel);
      if (!c.ragged()) skirt(c, "trim", panel.with({.range = V2{0.95, 1}, .extra = 0.0045, .lip = 0}));
      skirtLines(c, "ink", panel, {FRONT + 1.1, FRONT + 2.0}, {0.5, 0.95});
      // the collar: to the jaw on the side the coat shuts from, lower round the other
      const auto cth = [](double f) { return FRONT - 0.5 + (TAU - 0.35) * f; };
      c.loft("trim", "torso", {.from = [=](double th) { return neck(th) - 0.008 / L; }, .to = [=](double th) { return min(1, neck(th) + (0.035 + 0.035 * near(th, FRONT - 1.2, 1.6)) / L); }, .cols = 30, .steps = 5, .theta = V2{cth(0), cth(1)}, .offset = [=](double k) { return O + 0.001 + 0.006 * k * k; }, .lipEnd = 0.005});
      // the closing, far over on the wearer's right, and the straps that hold it: each from the edge across the chest to a buckle
      const double edge = FRONT - 0.55, top = neck(edge) - 0.01 / L;
      ridge(c, "main", "torso", waist, top, edge, 0.045, [=](double, double th, double tt) { return fit(th, tt); }, 0.003, 40);
      skirt(c, "main", shape.with({.theta = V2{edge - 0.045, edge + 0.045}, .cols = 2, .range = V2{0, 0.98}, .extra = 0.003, .lip = 0}));
      for (const double f : c.torn() ? List<double>{0.2, 0.8} : List<double>{0.2, 0.5, 0.8}) {
        const double y = lerp(waist + 0.02 / L, t.m("chest", 0.03), f);
        band(c, "trim", "torso", y - 0.011 / L, y + 0.011 / L, O + 0.0035, 0.003, {.cols = 8, .theta = V2{edge - 0.06, FRONT + 0.2}});
        rivets(c, "buckle", "torso", y, {FRONT + 0.12}, O + 0.0075, 0.009);
      }
      bodyLines(c, "ink", fit, waist + 0.02 / L, {.front = 0});
      skirtLines(c, "ink", shape, {FRONT - 1.5, BACK - 0.4}, {0.1, 0.9});
      // a strap round the left upper arm, and deep plain cuffs
      c.sides([&](Side side, double sgn, auto) {
        const Tube& tube = c.tube("arm", side);
        const double w = arm.m("wrist", -0.012);
        band(c, "trim", tube, w - 0.07 / AL, w + 0.002 / AL, sl(0, w) + 0.0004, 0.003);
        if (sgn > 0 && !c.torn()) {
          band(c, "trim", tube, arm.m("bicep", -0.012), arm.m("bicep", 0.012), sl(0, arm.m("bicep")) + 0.003, 0.003);
          rivets(c, "buckle", tube, arm.m("bicep"), {90 * DEG}, sl(0, arm.m("bicep")) + 0.007, 0.007);
        }
      });
    },
    .covers = coatCovers,
  });
}

void bringUniforms() {
  registerPart({
    .id = "securityarmor",
    .slot = "top",
    .filed = filed("scifi"),
    .label = "Security armour",
    .about = "The armour of a company's own guards: a hard cuirass all round the ribs, cut away under the arms, three lapped plates over the belly, a stiff collar, a cap on each shoulder and a guard on each forearm over a dark under-suit, with a lit bar on the breast where a name would be and a slanted stripe in the company's colour: a lobby, a checkpoint, a picket line.",
    .walks = {"guard"},
    .tags = {"armor", "longsleeve"},
    .channels = {{"main", {.label = "Plates", .color = "#3d434c", .kind = "plastic"}}, {"accent", {.label = "Stripe & edges", .color = "#c8a02a"}}, {"under", UNDER()}, {"glow", GLOW()}, {"ink", INK}},
    .build = [](Ctx& c) {
      c.whole();
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, U = LAYER.top, O = LAYER.top + 0.008, hem = t.m("hips", 0.02);
      const Line neck = [t = &t](double th) { return t->m("neckBase", 0.014 - 0.008 * near(th, FRONT, 0.3)); };
      const Fit fit = [=] { return U; };
      c.loft("under", "torso", {.from = hem, .to = neck, .rows = 30, .offset = U, .lipStart = 0.006, .lipEnd = 0.004});
      // the cuirass: lower under the arms than over the chest and the back
      const auto side = [](double th) { return pow(abs(cos(th)), 4); };
      const double p0 = t.m("waist", 0.07);
      const Line p1 = [=, t = &t](double th) { return t->m("chest", 0.09) - (0.075 * side(th)) / L; };
      c.loft("main", "torso", {.from = p0, .to = p1, .rows = 12, .cols = 44, .offset = [=](double k, double th) { return O + 0.007 * sin(PI * min(1, k * 1.1)) * (1 - 0.7 * side(th)); }, .lipStart = 0.005, .lipEnd = 0.005});
      for (const double th : {0.0, PI}) strokes(c, "ink", "torso", O + 0.0026, {{p0 + 0.01 / L, p1(th) - 0.01 / L, th, th}}, {.width = 0.0018, .taper = false});
      for (const double mid : {FRONT, BACK}) strokes(c, "ink", "torso", O + 0.0076, {{p0 + 0.03 / L, t.m("chest", 0.07), mid, mid}}, {.width = 0.0016, .taper = false});
      piping(c, "accent", "torso", [&](double f) { return V2{p0 + 0.004 / L, f * TAU}; }, O + 0.0012, 0.0022, 44, 4);
      // the belly: three plates, each lapping the one below (the lowest lost from a torn set)
      for (int i = c.torn() ? 1 : 0; i < 3; i++) {
        const double y1 = t.m("waist", 0.08 - (2 - i) * 0.043);
        band(c, "main", "torso", y1 - 0.052 / L, y1, O - 0.004 + 0.0018 * i, 0.0035, {.cols = 40});
      }
      // the stripe on the right breast and the bar of light on the left
      strokes(c, "accent", "torso", O + 0.0074, {{t.m("chest", 0.06), t.m("chest", -0.03), FRONT - 0.72, FRONT - 0.3}}, {.width = 0.013, .taper = false, .n = 8});
      if (!c.torn()) band(c, "glow", "torso", t.m("chest", 0.025), t.m("chest", 0.045), O + 0.0072, 0.0016, {.cols = 6, .theta = V2{FRONT + 0.26, FRONT + 0.64}});
      // the collar: stiff, open at the throat
      c.loft("main", "torso", {.from = [=](double th) { return neck(th) - 0.01 / L; }, .to = t.m("neckBase", 0.048), .cols = 30, .steps = 4, .theta = V2{FRONT + 0.4, FRONT + TAU - 0.4}, .offset = [=](double k) { return U + 0.003 + 0.005 * k; }, .lipEnd = 0.005});
      bustLines(c, "ink", fit);
      const double end = arm.m("wrist", 0.008);
      const Fit sl = fitted(c, U, {.tight = 0.003, .slack = 0.003});
      fittedSleeves(c, "under", end, sl, {.lip = 0.004, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double sgn, auto) {
        const Tube& tube = c.tube("arm", side);
        const double el = arm.m("elbow");
        for (const double d : {-0.02, 0.0, 0.02}) strokes(c, "ink", tube, [&](double th, double tt) { return sl(th, tt) + 0.0005; }, {{el + d / AL, el + d / AL, 0, TAU}}, {.width = 0.0013, .taper = false, .n = 14});
        // the forearm guard, on the outside of the arm, and the cap on the shoulder (a torn set has lost the right one)
        const double f0 = el + 0.05 / AL, f1 = end - 0.015 / AL;
        c.loft("main", tube, {.from = f0, .to = f1, .rows = 8, .cols = 14, .theta = V2{-20 * DEG, 200 * DEG}, .offset = [=](double k) { return U + 0.006 + 0.004 * sin(PI * k); }, .lipStart = 0.004, .lipEnd = 0.004});
        c.loft("accent", tube, {.from = lerp(f0, f1, 0.9), .to = f1, .cols = 14, .steps = 2, .theta = V2{-20 * DEG, 200 * DEG}, .offset = U + 0.0072});
        if (c.torn() && sgn < 0) return;
        const double a0 = arm.m("shoulder", -0.02), a1 = arm.m("bicep", -0.005);
        c.loft("main", tube, {.from = a0, .to = a1, .rows = 10, .cols = 14, .theta = V2{-10 * DEG, 190 * DEG}, .offset = [=](double k) { return O + 0.003 + 0.009 * sin(PI * min(1, k * 1.3)); }, .lipStart = 0.005, .lipEnd = 0.005});
        strokes(c, "ink", tube, O + 0.0105, {{lerp(a0, a1, 0.55), lerp(a0, a1, 0.55), 0, PI}}, {.width = 0.0015, .taper = false, .n = 10});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.03), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("wrist", 0.008))); },
  });

  registerPart({
    .id = "orderrobe",
    .slot = "top",
    .filed = filed("medieval renaissance europe | scifi"),
    .label = "Robe over armour",
    .about = "The dress of a fighting order: a long sleeveless robe crossed over the chest and bound with a wide sash, its cowl lying on the shoulders, worn over armour that shows where the cloth stops: a plate at the throat, a guard on each shoulder and plated arms. A warrior monk, a templar of a far world, a keeper of an old oath.",
    .walks = {"guard", "learned", "traveller"},
    .tags = {"armor", "skirted", "longsleeve"},
    .channels = {{"main", {.label = "Robe", .color = "#7a5a3a"}}, {"sash", {.label = "Sash & edging", .color = "#3a2a20"}}, {"plate", {.label = "Armour", .color = "#9aa0a6", .kind = "metal"}}, {"under", UNDER()}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, U = LAYER.top, O = LAYER.top + 0.006, waist = t.m("waist", -0.03);
      const Line high = [t = &t](double th) { return t->m("neckBase", 0.01 - 0.008 * near(th, FRONT, 0.3)); }, low = vneck(c, 0.13, 0.8);
      const Fit fit = [=] { return O; };
      underBriefs(c, "under");
      // the armour under it: a breast and a gorget, of which the robe shows the middle
      bodice(c, "plate", t.m("chest", -0.09), high, U + 0.002);
      strokes(c, "ink", "torso", U + 0.003, {{t.m("chest", -0.06), high(FRONT) - 0.02 / L, FRONT, FRONT}, {t.m("chest", 0.075), t.m("chest", 0.075), FRONT - 0.5, FRONT + 0.5}}, {.width = 0.0016, .taper = false});
      bodice(c, "main", waist, low, O);
      piping(c, "sash", "torso", [&](double f) { return V2{low(f * TAU) - 0.003 / L, f * TAU}; }, O + 0.0008, 0.0038, 44, 4);
      // crossed left over right, down to the sash
      strokes(c, "ink", "torso", O + 0.0008, {{waist + 0.05 / L, low(FRONT) - 0.004 / L, FRONT - 0.3, FRONT + 0.02}}, {.width = 0.002, .taper = false});
      band(c, "sash", "torso", t.m("waist", -0.045), t.m("waist", 0.035), O + 0.002, 0.004);
      for (const double d : {-0.018, 0.01}) strokes(c, "ink", "torso", O + 0.0064, {{t.m("waist", d), t.m("waist", d), 0, TAU}}, {.width = 0.0013, .taper = false, .n = 40});
      // the skirt to the shin, open up the front from the knee; the ends of the sash hang on the left hip
      SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = c.torn() ? 0.42 : 0.27, .offset = O, .flare = 0.22, .pleats = 6, .pleatDepth = 0.03, .cols = 52, .bloom = 0.004, .clear = 0.03, .seat = 0.09});
      if (c.ragged()) shape.hemFn = [](double th) { return -0.03 * abs(sin(th * 5.5)); };
      skirt(c, "main", shape);
      if (!c.ragged()) skirt(c, "sash", shape.with({.range = V2{0.95, 0.985}, .extra = 0.0018, .lip = 0}));
      List<double> folds = pleatLines(shape);
      folds.push_back(FRONT - 0.12);
      skirtLines(c, "ink", shape, folds, {0.12, 0.92});
      for (const double d : {0.0, 0.14}) skirt(c, "sash", shape.with({.theta = V2{FRONT + 0.62 + d, FRONT + 0.72 + d}, .cols = 2, .range = V2{0, 0.3 + d}, .extra = 0.004, .lip = 0.002}));
      // the cowl, down: a thick roll round the back of the neck, deep between the shoulder blades
      c.loft("main", "torso", {.from = [=](double th) { return high(th) - (0.03 + 0.11 * pow(near(th, BACK, 1.2), 1.4)) / L; }, .to = [=](double th) { return high(th) + 0.02 / L; }, .cols = 36, .steps = 7, .theta = V2{FRONT + 0.55, FRONT + TAU - 0.55}, .offset = [=](double k, double th) { return O + 0.004 + (0.013 + 0.016 * near(th, BACK, 1.3)) * roll(k); }, .tear = false});
      bustLines(c, "ink", fit);
      // plated arms: the under-suit to the wrist, a guard on the shoulder, the upper arm and the forearm
      const double end = arm.m("wrist", 0.006);
      const Fit sl = fitted(c, U, {.tight = 0.003, .slack = 0.003});
      fittedSleeves(c, "under", end, sl, {.lip = 0.004, .ink = "ink", .neck = high});
      c.sides([&](Side side, double sgn, auto) {
        const Tube& tube = c.tube("arm", side);
        const double el = arm.m("elbow"), a0 = arm.m("shoulder", -0.025), a1 = arm.m("bicep", 0.0);
        if (!(c.torn() && sgn > 0)) {
          c.loft("plate", tube, {.from = a0, .to = a1, .rows = 10, .cols = 14, .theta = V2{-15 * DEG, 195 * DEG}, .offset = [=](double k) { return O + 0.004 + 0.011 * sin(PI * min(1, k * 1.3)); }, .lipStart = 0.005, .lipEnd = 0.005});
          for (const double f : {0.45, 0.72}) strokes(c, "ink", tube, O + 0.013 - 0.004 * f, {{lerp(a0, a1, f), lerp(a0, a1, f), 0, PI}}, {.width = 0.0015, .taper = false, .n = 10});
        }
        band(c, "plate", tube, a1 + 0.012 / AL, el - 0.045 / AL, sl(0, el) + 0.0035, 0.003);
        band(c, "plate", tube, el + 0.045 / AL, end - 0.012 / AL, sl(0, end) + 0.0045, 0.0035);
        for (const double d : {-0.02, 0.0, 0.02}) strokes(c, "ink", tube, [&](double th, double tt) { return sl(th, tt) + 0.0005; }, {{el + d / AL, el + d / AL, 0, TAU}}, {.width = 0.0013, .taper = false, .n = 14});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.02)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", 0.006))); },
  });

  // People of the ships, the stations and the streets under them.
  registerPart({
    .id = "faceplate",
    .slot = "mask",
    .filed = filed("scifi"),
    .label = "Face plate",
    .about = "A smooth moulded face over the whole of the real one, parted along its seams down the cheeks and across the brow, with a light at each temple: an android, a guard nobody is to know, a mannequin that walks.",
    .walks = {"guard", "rogue", "performer", "learned"},
    .tags = {"rigid", "eyes"},
    .channels = {{"main", {.label = "Plate", .color = "#e6e8ea", .kind = "plastic"}}, {"trim", {.label = "Seams", .color = "#2a2e35", .kind = "plastic"}}, {"glow", GLOW()}},
    .build = [](Ctx& c) {
      const Tube& head = c.t.head;
      const Skin& hd = c.rigid(Head);
      const Ease nose = noseClear(c);
      const double hs = c.d.hs, te = head.m("eyes"), tn = head.m("nose"), W = 1.2;
      const V2 arc{FRONT - W, FRONT + W};
      const auto dth = [=](double th) { return abs(th - FRONT) / W; };
      const double tTop = min(0.78, head.m("hatLine") + 0.03);
      const Line top = [=](double th) { return tTop - (tTop - te - 0.03) * pow(dth(th), 4); };
      const Line bot = [=](double th) { return 0.02 + (te - 0.08) * pow(dth(th), 4); };
      const Gap off = [=, &c](double th, double t) { return max(0.007 * hs + 1.05 * nose(th, t), overHair(c, t, th) * 1.25 + 0.004 * hs); };
      const HoleEdges H = holes(te, {{.at = FRONT - 0.4, .w = 0.2, .up = 0.03, .down = 0.026}, {.at = FRONT + 0.4, .w = 0.2, .up = 0.03, .down = 0.026}});
      c.loft("main", "head", {.from = bot, .to = H.bottom, .cols = 44, .steps = 12, .theta = arc, .offset = [=](double, double th, double t) { return off(th, t); }, .lipStart = 0.005});
      c.loft("main", "head", {.from = H.top, .to = top, .cols = 44, .steps = 9, .theta = arc, .offset = [=](double, double th, double t) { return off(th, t); }, .lipEnd = 0.005});
      const Gap over = [&](double th, double t) { return off(th, t) + 0.0006 * hs; };
      // where the plates part: across the brow, down each cheek from the corner of the eye, and a slot to speak through
      piping(c, "trim", "head", [&](double k) { return V2{te + 0.15, FRONT + lerp(-0.7, 0.7, k)}; }, over, 0.0013 * hs, 24, 4);
      for (const double s : {1, -1}) {
        if (c.torn() && s < 0) continue;
        piping(c, "trim", "head", [&](double k) { return V2{lerp(te - 0.035, 0.07, k), FRONT + s * lerp(0.62, 0.44, k)}; }, over, 0.0013 * hs, 14, 4);
      }
      piping(c, "trim", "head", [&](double k) { return V2{tn - 0.115, FRONT + lerp(-0.2, 0.2, k)}; }, over, 0.0018 * hs, 8, 4);
      // a torn plate is cracked from the brow to the eye
      if (c.torn()) piping(c, "trim", "head", [&](double k) { return V2{lerp(tTop - 0.04, te + 0.04, k), FRONT - 0.3 - 0.12 * sin(k * 7)}; }, over, 0.0011 * hs, 10, 4);
      for (const double s : {1, -1}) {
        const double th = FRONT + s * 1.02;
        const Pt o = onHead(c, te + 0.03, th, 0);
        const Vec3 p = o.p.clone().addScaledVector(o.n, off(th, te + 0.03) + 0.0004);
        ball(c.m("glow"), Mat4().makeTranslation(p.x, p.y, p.z).scale(Vec3(0.0045 * hs, 0.0075 * hs, 0.0045 * hs)), hd, {.rows = 4, .cols = 8});
      }
    },
  });

  registerPart({
    .id = "patroljacket",
    .slot = "top",
    .filed = filed("scifi"),
    .label = "Patrol jacket",
    .about = "The short jacket of a station's police: shut up the front under a covered flap, a stiff stand collar, a band that shows in the dark round the chest and each upper arm, a numbered plate on the left breast, a call box with its light on the right shoulder and a tab on each shoulder: a beat on the concourse, a customs gate, a knock on a cabin door.",
    .walks = {"guard", "townsfolk"},
    .tags = {"ease", "longsleeve"},
    .channels = {{"main", {.label = "Jacket", .color = "#27344a"}}, {"accent", {.label = "Bright band", .color = "#d8e23a", .kind = "plastic"}}, {"trim", {.label = "Number plate & tabs", .color = "#b9bec6", .kind = "metal"}}, {"box", {.label = "Collar, cuffs & call box", .color = "#17191d", .kind = "plastic"}}, {"glow", GLOW("Call light")}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.003, hem = t.m("hips", 0.04);
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const Line neck = [t = &t](double th) { return t->m("neckBase", 0.01 - 0.01 * near(th, FRONT, 0.3)); };
      const auto onCloth = [=](double, double a, double tt) { return fit(a, tt); };
      c.loft("main", "torso", {.from = hem, .to = neck, .rows = 30, .offset = onCloth, .lipStart = 0.007, .lipEnd = 0.005});
      band(c, "box", "torso", hem, hem + 0.035 / L, O + ease(0, hem) + 0.0006, 0.0028);
      // the band that shows in the dark, all the way round under the arms
      const double yb = t.m("chest", -0.035);
      c.loft("accent", "torso", {.from = yb - 0.02 / L, .to = yb + 0.02 / L, .cols = 44, .steps = 3, .offset = [=](double, double th, double tt) { return fit(th, tt) + 0.0012; }, .lipStart = 0.0015, .lipEnd = 0.0015});
      ridge(c, "main", "torso", hem + 0.04 / L, neck(FRONT) - 0.012 / L, FRONT, 0.045, [=](double, double th, double tt) { return fit(th, tt) + 0.0012; }, 0.003, 40);
      for (const double s : {1, -1}) strokes(c, "ink", "torso", [&](double th, double tt) { return fit(th, tt) + 0.0016; }, {{hem + 0.04 / L, neck(FRONT) - 0.02 / L, FRONT + s * 0.06, FRONT + s * 0.06}}, {.width = 0.0014, .taper = false});
      c.loft("box", "torso", {.from = [=](double th) { return neck(th) - 0.008 / L; }, .to = t.m("neckBase", 0.042), .cols = 30, .steps = 4, .theta = V2{FRONT + 0.22, FRONT + TAU - 0.22}, .offset = [=](double k) { return O + 0.001 + 0.003 * k; }, .lipEnd = 0.004});
      // the number on the left breast; the call box high on the right, its light gone from a torn one
      const double bt = t.m("chest", 0.035);
      patch(c, "trim", "torso", bt - 0.027 / L, bt + 0.027 / L, FRONT + 0.32, FRONT + 0.7, onCloth, 0.0024, 3);
      List<Stroke> number, slots;
      for (const double d : {-0.01, 0.01}) number.push_back({bt + d / L, bt + d / L, FRONT + 0.4, FRONT + 0.62});
      strokes(c, "ink", "torso", [&](double a, double tt) { return fit(a, tt) + 0.003; }, number, {.width = 0.0016, .taper = false, .n = 4});
      const double c0 = t.m("chest", 0.05), c1 = t.m("chest", 0.105);
      patch(c, "box", "torso", c0, c1, FRONT - 0.78, FRONT - 0.5, onCloth, 0.011, 4);
      for (const double f : {0.3, 0.45, 0.6}) slots.push_back({lerp(c0, c1, f), lerp(c0, c1, f), FRONT - 0.72, FRONT - 0.56});
      strokes(c, "ink", "torso", [&](double a, double tt) { return fit(a, tt) + 0.0116; }, slots, {.width = 0.0013, .taper = false, .n = 4});
      if (!c.torn()) rivets(c, "glow", "torso", lerp(c0, c1, 0.82), {FRONT - 0.64}, [&](double a, double tt) { return fit(a, tt) + 0.0115; }, 0.0042);
      bustLines(c, "ink", fit);
      bodyLines(c, "ink", fit, t.m("hips", 0.06), {.front = 0.0});
      const double end = arm.m("wrist", -0.006);
      const Fit sl = fitted(c, O, {.tight = 0.003, .slack = 0.006});
      fittedSleeves(c, "main", end, sl, {.lip = 0.005, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double sgn, auto) {
        const Tube& tube = c.tube("arm", side);
        const double bi = arm.m("bicep", -0.01);
        band(c, "accent", tube, bi - 0.016 / AL, bi + 0.016 / AL, sl(0, bi) + 0.0012, 0.0012);
        band(c, "box", tube, end - 0.04 / AL, end + 0.003 / AL, sl(0, end) + 0.0006, 0.003);
        if (c.torn() && sgn < 0) return;
        patch(c, "trim", tube, arm.m("shoulder", 0.0), arm.m("shoulder", 0.06), 66 * DEG, 114 * DEG, [=](double, double th, double tt) { return sl(th, tt) + 0.003; }, 0.003, 3);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.05), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("wrist", -0.006))); },
  });

  registerPart({
    .id = "patrolhelm",
    .slot = "hat",
    .filed = filed("scifi"),
    .label = "Patrol helmet",
    .about = "An open duty helmet: a round shell down over the ears and the nape, a band of squares round it, a bar of light over the brow and a ridge along the crown: station police, port security, whoever answers the alarm.",
    .walks = {"guard"},
    .channels = {{"main", {.label = "Shell", .color = "#27344a", .kind = "plastic"}}, {"accent", {.label = "Squares", .color = "#e6e8ea", .kind = "plastic"}}, {"trim", {.label = "Rim & ridge", .color = "#17191d", .kind = "rubber"}}, {"glow", GLOW("Brow light")}, {"ink", INK}},
    .hat = HatDef{.hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, b = c.t.head.m("brow") + 0.05, g = gapOf(c, 0.25) + 0.004 * hs;
      // level over the brow, down over the ears and the nape
      const Line edge = [=](double th) { return lerp(0.24, b, pow(near(th, FRONT, 1.5), 0.4)); };
      dome(c, "main", edge, g, {}, 44, 20);
      piping(c, "trim", "head", [&](double f) { return V2{edge(f * TAU) + 0.004, f * TAU}; }, g + 0.0008, 0.0036 * hs, 56, 4);
      piping(c, "trim", "head", [&](double f) { return f < 0.5 ? V2{lerp(b + 0.11, 0.97, f * 2), FRONT} : V2{lerp(0.97, 0.4, f * 2 - 1), BACK}; }, g + 0.001, 0.004 * hs, 24, 4);
      // every other square of the band (a ragged helmet has lost some)
      for (int i = 0; i < 14; i++) if (!(c.ragged() && i % 5 == 2)) c.loft("accent", "head", {.from = b + 0.055, .to = b + 0.125, .rows = 3, .cols = 3, .theta = V2{((i + 0.25) * TAU) / 14, ((i + 0.75) * TAU) / 14}, .offset = g + 0.0016 * hs});
      if (!c.torn()) strokes(c, "glow", "head", g + 0.0012, {{b + 0.028, b + 0.028, FRONT - 0.45, FRONT + 0.45}}, {.width = 0.008 * hs, .taper = false, .n = 8});
      else strokes(c, "ink", "head", g + 0.001, {{0.86, 0.72, FRONT + 0.4, FRONT + 0.7}}, {.width = 0.002});
    },
  });

  registerPart({
    .id = "mercrig",
    .slot = "top",
    .filed = filed("scifi wasteland"),
    .label = "Mercenary's rig",
    .about = "Armour bought a piece at a time: a scarred breastplate strapped over a padded sleeveless jacket, one big plate on the left shoulder and none on the right, a studded strap slung across the chest, a guard on the left forearm and a wrap on the right, the shirt under it rolled above the elbows: a gun for hire, a bounty hunter, a caravan's guard.",
    .walks = {"guard", "rogue", "traveller"},
    .tags = {"armor", "halfsleeves", "padded"},
    .channels = {{"main", {.label = "Padded jacket", .color = "#5a4a38", .kind = "leather"}}, {"plate", {.label = "Plates", .color = "#7d8388", .kind = "metal"}}, {"shirt", {.label = "Shirt", .color = "#3a3f38", .kind = "knit"}}, {"strap", {.label = "Straps & wrap", .color = "#2a231c", .kind = "leather"}}, {"accent", {.label = "Paint", .color = "#b8402e"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top;
      const Line neck = neckline(c, 0.012);
      bodice(c, "shirt", t.m("hips", 0.03), neck, O);
      const Fit sl = fitted(c, O, {.tight = 0.003, .slack = 0.004});
      const double sleeve = arm.m("elbow", -0.045);
      fittedSleeves(c, "shirt", sleeve, sl, {.lip = 0.004, .ink = "ink", .neck = neck});
      // the jacket: quilted in rows, to the hips
      const double V = O + 0.006, hem = t.m("hips", 0.05);
      const StrapLine line = strapLine(c, 0.1, 0.05, 0.03);
      bodice(c, "main", hem, line, V);
      piping(c, "strap", "torso", [&](double f) { return V2{hem + 0.004 / L, f * TAU}; }, V + 0.0006, 0.003, 44, 4);
      List<Stroke> quilt;
      for (int i = 1; i < 4; i++) {
        const double tt = lerp(hem, t.m("waist", 0.04), double(i) / 4);
        quilt.push_back({tt, tt, 0, TAU});
      }
      strokes(c, "ink", "torso", V + 0.0006, quilt, {.width = 0.0014, .taper = false, .n = 44});
      // the breastplate: swelling over the chest, down to the jacket at its edges
      const double p0 = t.m("waist", 0.045), p1 = t.m("chest", 0.085), W = 1.15;
      const auto swell = [=](double th, double tt) { return tt < p0 || tt > p1 ? 0 : (0.0065 + 0.006 * sin((PI * (tt - p0)) / (p1 - p0))) * sqrt(near(th, FRONT, W + 0.1)); };
      const Fit over = [=](double th, double tt) { return V + swell(th, tt); };
      c.loft("plate", "torso", {.from = p0, .to = p1, .rows = 26, .cols = 36, .theta = V2{FRONT - W, FRONT + W}, .offset = [=](double, double th, double tt) { return over(th, tt); }, .lipStart = 0.004, .lipEnd = 0.004, .tear = false});
      strokes(c, "ink", "torso", [&](double th, double tt) { return over(th, tt) + 0.0006; }, {{p0 + 0.02 / L, p1 - 0.02 / L, FRONT, FRONT}, {t.m("chest", -0.01), t.m("chest", 0.05), FRONT + 0.3, FRONT + 0.62}, {t.m("chest", 0.0), t.m("chest", 0.03), FRONT + 0.5, FRONT + 0.36}}, {.width = 0.0018});
      if (!c.torn()) strokes(c, "accent", "torso", [&](double th, double tt) { return over(th, tt) + 0.0005; }, {{t.m("chest", 0.06), t.m("chest", -0.05), FRONT - 0.85, FRONT - 0.45}}, {.width = 0.016, .taper = false, .n = 8});
      // what holds it on: a strap over each shoulder and one round the back
      const double mid = lerp(p0, p1, 0.4);
      for (const double s : {1, -1}) strokes(c, "strap", "torso", V + 0.001, {{p1 - 0.012 / L, line(FRONT + s * 0.72) - 0.004 / L, FRONT + s * 0.66, FRONT + s * 0.72}}, {.width = 0.013, .taper = false, .n = 6});
      strokes(c, "strap", "torso", V + 0.001, {{mid, mid, FRONT + W - 0.05, FRONT + TAU - W + 0.05}}, {.width = 0.013, .taper = false, .n = 26});
      // the belt of charges: from the left shoulder down to the right hip
      const double a0 = t.m("chest", 0.1), a1 = t.m("waist", -0.01), th0 = FRONT + 0.72, th1 = FRONT - 1.05;
      strokes(c, "strap", "torso", [&](double th, double tt) { return over(th, tt) + 0.0012; }, {{a0, a1, th0, th1}}, {.width = 0.02, .taper = false, .n = 18});
      const int n = c.torn() ? 2 : c.ragged() ? 3 : 5;
      for (int i = 0; i < n; i++) {
        const double f = 0.25 + i * 0.13;
        rivets(c, "plate", "torso", lerp(a0, a1, f), {lerp(th0, th1, f)}, [&](double th, double tt) { return over(th, tt) + 0.0075; }, 0.011);
      }
      bodyLines(c, "ink", [=] { return O; }, t.m("hips", 0.05), {.front = 0.0});
      c.sides([&](Side side, double sgn, auto) {
        const Tube& tube = c.tube("arm", side);
        const double el = arm.m("elbow"), f0 = el + 0.05 / AL, f1 = arm.m("wrist", -0.025);
        band(c, "shirt", tube, sleeve - 0.022 / AL, sleeve + 0.002 / AL, sl(0, sleeve) + 0.0006, 0.004);
        if (sgn < 0) {
          // the right arm: a wrap round the forearm and nothing else
          band(c, "strap", tube, f0 + 0.02 / AL, f1, 0.0015, 0.0022);
          List<Stroke> laps;
          for (const double f : {0.2, 0.4, 0.6, 0.8}) laps.push_back({lerp(f0, f1, f), lerp(f0, f1, f + 0.08), 0, TAU});
          strokes(c, "ink", tube, 0.0042, laps, {.width = 0.0013, .taper = false, .n = 14});
          return;
        }
        c.loft("plate", tube, {.from = f0, .to = f1, .rows = 8, .cols = 14, .theta = V2{-20 * DEG, 200 * DEG}, .offset = [](double k) { return 0.006 + 0.004 * sin(PI * k); }, .lipStart = 0.004, .lipEnd = 0.004, .tear = false});
        for (const double f : {0.25, 0.75}) band(c, "strap", tube, lerp(f0, f1, f) - 0.008 / AL, lerp(f0, f1, f) + 0.008 / AL, 0.002, 0.002);
        const double s0 = arm.m("shoulder", -0.03), s1 = arm.m("bicep", 0.015);
        c.loft("plate", tube, {.from = s0, .to = s1, .rows = 10, .cols = 14, .theta = V2{-15 * DEG, 195 * DEG}, .offset = [=](double k) { return V + 0.006 + 0.014 * sin(PI * min(1, k * 1.3)); }, .lipStart = 0.005, .lipEnd = 0.005, .tear = false});
        if (!c.ragged()) c.loft("accent", tube, {.from = lerp(s0, s1, 0.88), .to = s1, .cols = 14, .steps = 2, .theta = V2{-15 * DEG, 195 * DEG}, .offset = V + 0.0105});
        strokes(c, "ink", tube, V + 0.019, {{lerp(s0, s1, 0.5), lerp(s0, s1, 0.5), 10 * DEG, 170 * DEG}, {lerp(s0, s1, 0.2), lerp(s0, s1, 0.45), 60 * DEG, 85 * DEG}}, {.width = 0.0016, .taper = false, .n = 10});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.06), c.t.torso.m("collar", -0.085)), armCover(c.t.armL.m("elbow", -0.045))); },
  });

  registerPart({
    .id = "pressuresuit",
    .slot = "top",
    .filed = filed("scifi"),
    .label = "Pressure suit",
    .about = "The top of a soft pressure suit: thick cloth blown a little round, a hard ring at the neck for a helmet to lock to, bellows at the shoulders and the elbows, a box on the chest with two hose couplings and a light, a harness strap over each shoulder and a locking ring at each wrist: a crew at launch and at landing, a pilot of anything that flies high, whoever is sent down to a deck that leaks.",
    .walks = {"labourer", "traveller", "learned"},
    .tags = {"bulky", "thicksleeves", "longsleeve"},
    .channels = {{"main", {.label = "Cloth", .color = "#d9772b"}}, {"ring", {.label = "Rings & couplings", .color = "#b9bec6", .kind = "metal"}}, {"joint", {.label = "Bellows & harness", .color = "#3a3f47", .kind = "rubber"}}, {"box", {.label = "Chest box", .color = "#e6e8ea", .kind = "plastic"}}, {"glow", GLOW("Light", "#7dff6a")}, {"ink", INK}},
    .build = [](Ctx& c) {
      c.whole();
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.008, hem = t.m("hips", 0.02), nk = t.m("neckBase", 0.012);
      const Line neck = [=] { return nk; };
      const Fit fit = [=](double, double tt) { return O + 0.006 * sin(PI * min(1, max(0, (tt - hem) / (nk - hem)))); };
      c.loft("main", "torso", {.from = hem, .to = neck, .rows = 30, .offset = [=](double, double th, double tt) { return fit(th, tt); }, .lipStart = 0.008, .lipEnd = 0.004});
      c.loft("ring", "torso", {.from = nk - 0.022 / L, .to = t.m("neckBase", 0.036), .cols = 40, .steps = 6, .offset = [=](double k) { return O + 0.002 + 0.011 * sin(PI * min(1, k * 1.2)); }, .lipStart = 0.004, .lipEnd = 0.007});
      band(c, "joint", "torso", t.m("waist", -0.035), t.m("waist", 0.005), fit(0, t.m("waist", -0.015)) + 0.0006, 0.004);
      strokes(c, "ink", "torso", [&](double th, double tt) { return fit(th, tt) + 0.0006; }, {{t.m("chest", 0.085), t.m("chest", 0.085), 0, TAU}, {hem + 0.04 / L, hem + 0.04 / L, 0, TAU}}, {.width = 0.0015, .taper = false, .n = 44});
      // the harness: up from the belt and over each shoulder
      const double st0 = t.m("waist", 0.005), st1 = t.m("chest", 0.11);
      for (const double s : {1, -1}) strokes(c, "joint", "torso", [&](double th, double tt) { return fit(th, tt) + 0.001; }, {{st0, st1, FRONT + s * 0.6, FRONT + s * 0.66}, {st0, st1, BACK + s * 0.5, BACK + s * 0.6}}, {.width = 0.014, .taper = false, .n = 10});
      // the box: two couplings under it, a light on it (out on a torn suit)
      const double b0 = t.m("chest", -0.07), b1 = t.m("chest", 0.025);
      patch(c, "box", "torso", b0, b1, FRONT - 0.36, FRONT + 0.36, [=](double, double a, double tt) { return fit(a, tt); }, 0.008, 4);
      rivets(c, "ring", "torso", b0 + 0.02 / L, {FRONT - 0.2, FRONT + 0.2}, [&](double a, double tt) { return fit(a, tt) + 0.011; }, 0.012);
      strokes(c, "ink", "torso", [&](double a, double tt) { return fit(a, tt) + 0.0086; }, {{lerp(b0, b1, 0.55), lerp(b0, b1, 0.55), FRONT - 0.3, FRONT + 0.3}}, {.width = 0.0014, .taper = false, .n = 6});
      if (!c.torn()) strokes(c, "glow", "torso", [&](double a, double tt) { return fit(a, tt) + 0.0088; }, {{lerp(b0, b1, 0.78), lerp(b0, b1, 0.78), FRONT + 0.08, FRONT + 0.26}}, {.width = 0.008, .taper = false, .n = 4});
      const double end = arm.m("wrist", 0.004), el = arm.m("elbow");
      const Fit base = fitted(c, O, {.tight = 0.005, .slack = 0.008}), sl = [=](double th, double tt) { return base(th, tt) + 0.003; };
      fittedSleeves(c, "main", end, sl, {.lip = 0.006, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double, auto) {
        const Tube& tube = c.tube("arm", side);
        for (const double at : {arm.m("shoulder", 0.05), el}) for (const double d : {-0.026, 0.0, 0.026}) band(c, "joint", tube, at + (d - 0.009) / AL, at + (d + 0.009) / AL, sl(0, at + d / AL) + 0.0005, 0.0045);
        band(c, "ring", tube, end - 0.03 / AL, end + 0.002 / AL, sl(0, end) + 0.001, 0.005);
        // a patch taped over the forearm of one that has seen use
        if (c.ragged() && side == Side::L) patch(c, "box", tube, lerp(el, end, 0.4), lerp(el, end, 0.62), 40 * DEG, 130 * DEG, [=](double, double th, double tt) { return sl(th, tt); }, 0.0016, 3);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.03), c.t.torso.m("collar", -0.01)), armCover(c.t.armL.m("wrist", 0.004))); },
  });

  registerPart({
    .id = "ensignjacket",
    .slot = "top",
    .filed = filed("scifi"),
    .label = "Ensign's jacket",
    .about = "A short close jacket cut off at the waist, its front lapped over to one side and shut along a piped edge from the shoulder down, with a stand collar, a board on each shoulder, a ring round each cuff and one lit pip of rank on the breast: the youngest officer on a bridge, a cadet on a first cruise, a courier with sealed orders.",
    .walks = {"guard", "learned", "gentry"},
    .tags = {"ease", "longsleeve"},
    .channels = {{"main", {.label = "Jacket", .color = "#2c3e5a"}}, {"trim", {.label = "Piping, boards & rings", .color = "#c9b37a", .kind = "metal"}}, {"dark", {.label = "Collar & waistband", .color = "#17191d"}}, {"glow", GLOW("Pip of rank")}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.003, nk = t.m("neckBase", 0.006), hem = t.m("waist", -0.055);
      const Fit fit = [=] { return O; };
      const Line neck = [=] { return nk; };
      bodice(c, "main", hem, neck, O);
      band(c, "dark", "torso", hem, hem + 0.03 / L, O + 0.0008, 0.0028);
      c.loft("dark", "torso", {.from = [=] { return nk - 0.008 / L; }, .to = t.m("neckBase", 0.04), .cols = 30, .steps = 4, .theta = V2{FRONT + 0.16, FRONT + TAU - 0.16}, .offset = [=](double k) { return O + 0.001 + 0.003 * k; }, .lipEnd = 0.004});
      // the lap: from the wearer's left shoulder in to the edge, and down it to the waist
      const double edge = FRONT - 0.42, sh = t.m("shoulder", -0.03), turn = t.m("chest", 0.0);
      piping(c, "trim", t, [&](double f) { return V2{lerp(sh, turn, f), lerp(FRONT - 0.95, edge, f)}; }, O + 0.0016, 0.004, 14, 4);
      piping(c, "trim", t, [&](double f) { return V2{lerp(turn, hem + 0.03 / L, f), edge}; }, O + 0.0016, 0.004, 16, 4);
      strokes(c, "ink", "torso", O + 0.0006, {{hem + 0.03 / L, t.m("chest", 0.0), edge + 0.05, edge + 0.05}}, {.width = 0.0014, .taper = false});
      if (!c.torn()) rivets(c, "glow", "torso", t.m("chest", 0.03), {FRONT + 0.5}, O + 0.003, 0.009);
      bustLines(c, "ink", fit);
      bodyLines(c, "ink", fit, hem + 0.03 / L, {.front = 0.0});
      const double end = arm.m("wrist", -0.006);
      const Fit sl = fitted(c, O, {.tight = 0.003, .slack = 0.006});
      fittedSleeves(c, "main", end, sl, {.lip = 0.005, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double, auto) {
        const Tube& tube = c.tube("arm", side);
        patch(c, "trim", tube, arm.m("shoulder", -0.03), arm.m("shoulder", 0.05), 62 * DEG, 118 * DEG, [=](double, double th, double tt) { return sl(th, tt) + 0.003; }, 0.0035, 4);
        if (!c.ragged()) band(c, "trim", tube, end - 0.06 / AL, end - 0.04 / AL, sl(0, end) + 0.0012, 0.002);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.055), c.t.torso.m("collar", -0.03)), armCover(c.t.armL.m("wrist", -0.006))); },
  });

  registerPart({
    .id = "admiralcoat",
    .slot = "top",
    .filed = filed("scifi"),
    .label = "Admiral's long coat",
    .about = "A long coat of command to below the knee, shut to a tall stiff collar with two piped edges running down its front, a broad belt with a lit clasp, heavy boards on the shoulders and three rings of rank round each cuff: the flag officer of a fleet, the governor of a station, the one whose word moves ships.",
    .walks = {"guard", "gentry"},
    .tags = {"outer", "skirted", "thicksleeves"},
    .channels = {{"main", {.label = "Coat", .color = "#1f2838"}}, {"trim", {.label = "Piping, boards & rings", .color = "#c9b37a", .kind = "metal"}}, {"belt", {.label = "Collar & belt", .color = "#111318", .kind = "leather"}}, {"glow", GLOW("Clasp")}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer, nk = t.m("neckBase", 0.004);
      const LongCoat coat = longCoat(c, {.length = c.torn() ? 0.36 : 0.52, .flare = 0.14, .neck = [=] { return nk; }, .O = O});
      const Fit& sl = coat.sl;
      const SkirtOpts& shape = coat.shape;
      const double waist = coat.waist;
      c.loft("belt", "torso", {.from = [=] { return nk - 0.008 / L; }, .to = t.m("neckBase", 0.055), .cols = 30, .steps = 5, .theta = V2{FRONT + 0.12, FRONT + TAU - 0.12}, .offset = [=](double k) { return O + 0.001 + 0.004 * k; }, .lipEnd = 0.004});
      // two piped edges from the collar to the hem, the coat's front between them
      for (const double s : {1, -1}) {
        const double a = FRONT + s * 0.2;
        piping(c, "trim", t, [&](double f) { return V2{lerp(waist, nk - 0.012 / L, f), a + s * 0.1 * f * f}; }, O + 0.0016, 0.004, 20, 4);
        skirt(c, "trim", shape.with({.theta = V2{a - 0.035, a + 0.035}, .cols = 1, .range = V2{0, c.ragged() ? 0.7 : 0.97}, .extra = 0.0018, .lip = 0}));
      }
      band(c, "belt", "torso", t.m("waist", -0.055), t.m("waist", -0.01), O + 0.002, 0.004);
      rivets(c, "glow", "torso", t.m("waist", -0.032), {FRONT}, O + 0.0065, c.torn() ? 0.008 : 0.014);
      skirtLines(c, "ink", shape, {BACK, FRONT + 1.5, FRONT - 1.5}, {0.15, 0.95});
      bodyLines(c, "ink", coat.fit, waist + 0.02 / L, {.front = 0.0});
      c.sides([&](Side side, double, auto) {
        const Tube& tube = c.tube("arm", side);
        const double w = arm.m("wrist", -0.012);
        patch(c, "trim", tube, arm.m("shoulder", -0.04), arm.m("shoulder", 0.06), 55 * DEG, 125 * DEG, [=](double, double th, double tt) { return sl(th, tt) + 0.004; }, 0.005, 5);
        for (int i = 0; i < (c.ragged() ? 2 : 3); i++) band(c, "trim", tube, w - (0.036 + i * 0.03) / AL, w - (0.02 + i * 0.03) / AL, sl(0, w) + 0.0012, 0.002);
      });
    },
    .covers = coatCovers,
  });

  registerPart({
    .id = "hardsuit",
    .slot = "top",
    .filed = filed("scifi wasteland"),
    .label = "Miner's hard suit",
    .about = "The upper half of a suit for work in rock and vacuum: a thick shell with a broad neck ring, a lamp box on the chest, a striped band round the chest and each upper arm, ribbed joints at the elbows and scuffed plates on the shoulders: an ore face on an asteroid, a salvage crew, a tunnel under a dome.",
    .walks = {"labourer", "traveller"},
    .tags = {"outer", "thicksleeves"},
    .channels = {{"main", {.label = "Shell", .color = "#c98a2a"}}, {"plate", {.label = "Plates & neck ring", .color = "#6a6f78", .kind = "metal"}}, {"joint", {.label = "Joints & lamp box", .color = "#1d1f24", .kind = "rubber"}}, {"accent", {.label = "Striped band", .color = "#e8e2c8", .kind = "plastic"}}, {"glow", GLOW("Lamp", "#fff2c2")}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer + 0.004, nk = t.m("neckBase", -0.004), hem = t.m("hips", 0.035);
      const Fit fit = [=] { return O; };
      const Line neck = [=] { return nk; };
      bodice(c, "main", hem, neck, O);
      band(c, "joint", "torso", hem, hem + 0.04 / L, O + 0.0008, 0.004);
      c.loft("plate", "torso", {.from = [=] { return nk - 0.022 / L; }, .to = nk + 0.022 / L, .cols = 32, .steps = 4, .offset = [=](double k) { return O + 0.004 + 0.007 * pow(sin(PI * k), 0.6); }, .lipStart = 0.004, .lipEnd = 0.006});
      // the band round the chest, striped, and the lamp box over it
      const double yb = t.m("chest", -0.05);
      c.loft("accent", "torso", {.from = yb - 0.018 / L, .to = yb + 0.018 / L, .cols = 44, .steps = 2, .offset = [=] { return O + 0.0012; }});
      List<Stroke> bars;
      for (int i = 0; i < 14; i++) bars.push_back({yb - 0.016 / L, yb + 0.016 / L, (double(i) / 14) * TAU, (double(i) / 14) * TAU + 0.12});
      strokes(c, "joint", "torso", O + 0.002, bars, {.width = 0.006, .taper = false, .n = 3});
      const double c0 = t.m("chest", 0.0), c1 = t.m("chest", 0.07);
      patch(c, "joint", "torso", c0, c1, FRONT - 0.2, FRONT + 0.2, O, 0.014, 4);
      rivets(c, "glow", "torso", lerp(c0, c1, 0.5), {FRONT}, O + 0.0145, c.torn() ? 0.008 : 0.017);
      bodyLines(c, "ink", fit, hem + 0.05 / L, {.front = 0.0});
      const double end = arm.m("wrist", -0.01), el = arm.m("elbow");
      const Fit sl = fitted(c, O - 0.002, {.tight = 0.006, .slack = 0.009});
      fittedSleeves(c, "main", end, sl, {.lip = 0.006, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double, auto) {
        const Tube& tube = c.tube("arm", side);
        const double bi = arm.m("bicep", -0.01);
        if (!(c.torn() && side == Side::L)) patch(c, "plate", tube, arm.m("shoulder", -0.04), arm.m("shoulder", 0.085), 20 * DEG, 160 * DEG, [=](double, double th, double tt) { return sl(th, tt) + 0.003; }, 0.008, 6);
        band(c, "accent", tube, bi - 0.014 / AL, bi + 0.014 / AL, sl(0, bi) + 0.0012, 0.0014);
        for (const double d : {-0.03, 0.0, 0.03}) band(c, "joint", tube, el + (d - 0.011) / AL, el + (d + 0.011) / AL, sl(0, el) + 0.0006, 0.0042);
        band(c, "joint", tube, end - 0.04 / AL, end + 0.003 / AL, sl(0, end) + 0.0008, 0.004);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.035), c.t.torso.m("collar", -0.03)), armCover(c.t.armL.m("wrist", -0.01))); },
  });
}

}  // namespace
}  // namespace fx::parts
