#include "study.h"

#include "house.h"

// Medicine and study: what a healer, a surgeon, an alchemist and somebody on the trail of something have in the hand.

namespace fx::props {
namespace {

ChannelDef glass(const char* label = "Glass") { return {.label = label, .color = "#cfe0e0", .kind = "glass", .opacity = 0.4}; }
/** A ring of `n` points about the Y axis at a height: a cord round a neck. */
List<Vec3> ringY(double r, double y, int n = 10) { return ring(y, r, n); }

}  // namespace
}  // namespace fx::props

namespace fx {
void bring_props_study() {
  using namespace props;

  reg({
    .id = "magnifier",
    .label = "Magnifying glass",
    .about = "A round lens 8 cm across in a brass ring on a turned handle, the lens above the thumb and facing +Z. `Examine` holds it up before the eye and looks through it.",
    .kind = "tool",
    .filed = filed("sail-modern"),
    .channels = {{"handle", {.label = "Handle", .color = "#4a3524", .kind = "plastic"}}, {"trim", {.label = "Ring", .color = "#c29a45", .kind = "metal"}}, {"main", glass("Lens")}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double g = 0.0125 * d.hand, C = MAGNIFIER.face[1], R = MAGNIFIER.r;
      lathe(d.m("handle"), {{0, -0.07}, {g * 0.8, -0.066}, {g, -0.04}, {g * 0.9, 0}, {g * 0.7, 0.04}, {g * 0.5, 0.048}}, FLAT, d.sk, {.cols = 8});
      lathe(d.m("trim"), {{g * 0.5, 0.044}, {g * 0.75, 0.047}, {g * 0.75, 0.054}, {0.004, 0.058}}, FLAT, d.sk, {.cols = 8});
      List<Vec3> hoop;
      for (int i = 0; i < 18; i++) hoop.emplace_back((R + 0.002) * cos((i / 18.0) * TAU), C + (R + 0.002) * sin((i / 18.0) * TAU), 0);
      sweep(d.m("trim"), hoop, 0.0036, d.sk, {.closed = true, .cols = 5});
      // (the lens is turned about the line through its middle, to +Z)
      lathe(d.m("main"), {{0, -0.004}, {R * 0.7, -0.003}, {R, 0}, {R * 0.7, 0.003}, {0, 0.004}}, xf({0, C, 0}, {90 * DEG, 0, 0}), d.sk, {.cols = 14});
      // a crack across a lens that was dropped
      if (d.worn >= 2) box(d.m("trim"), xf({0.006, C + 0.004, 0.0042}, {0, 0, 0.7}), {R * 1.5, 0.0012, 0.0008}, d.sk);
    },
  });

  reg({
    .id = "testtube",
    .label = "Test tube",
    .about = "A glass tube 15 cm long with a round foot, in the fist by its middle, what is in it a mesh of its own (`testtube_glow`). `Examine` holds it up to the light.",
    .kind = "vessel",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", glass()}, {"glow", {.label = "What is in it", .color = "#6fd06a", .kind = "glass"}}, {"trim", {.label = "Stopper", .color = "#b08a56", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0088;
      lathe(d.m("main"), {{0, -0.075}, {r * 0.7, -0.072}, {r, -0.064}, {r, 0.07}, {r + 0.0022, 0.072}, {r + 0.0022, 0.075}, {r - 0.001, 0.075}}, FLAT, d.sk, {.cols = 10});
      const double top = d.worn >= 3 ? -0.05 : d.worn >= 2 ? -0.02 : 0.02;
      lathe(d.m("glow"), {{0, -0.072}, {r * 0.6, -0.07}, {r - 0.0014, -0.063}, {r - 0.0014, top}, {0, top}}, FLAT, d.sk, {.cols = 8});
      if (d.worn < 2) cyl(d.m("trim"), xf({0, 0.078, 0}), r + 0.001, r - 0.0016, 0.014, d.sk, 8);
    },
  });

  reg({
    .id = "labflask",
    .label = "Flask",
    .about = "A cone of glass with a flat foot and a straight neck, held by the neck as the `bottle` is, its mouth 10 cm out past the thumb; what is in it a mesh of its own (`labflask_glow`). `Examine` (swirled against the light), `Swig`.",
    .kind = "vessel",
    .filed = filed("renaissance-modern scifi wasteland"),
    .channels = {{"main", glass()}, {"glow", {.label = "What is in it", .color = "#4f8fd6", .kind = "glass"}}, {"lines", {.label = "Marks", .color = "#e9edf0"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double M = BOTTLE.mouth, n = 0.0148 * clamp(d.hand, 0.9, 1.1), F = -0.15, W = 0.056;
      lathe(d.m("main"), {{0, F}, {W - 0.006, F}, {W, F + 0.008}, {n, -0.045}, {n, M - 0.008}, {n + 0.004, M - 0.004}, {n + 0.004, M}, {n - 0.002, M}}, FLAT, d.sk, {.cols = 14});
      // (the cone narrows to the neck, so what is in it is as wide as the glass at its own level)
      const auto at = [&](double y) { return W - 0.003 - ((W - n) * (y - F - 0.008)) / (-0.045 - F - 0.008); };
      const double top = d.worn >= 3 ? F + 0.016 : d.worn >= 2 ? F + 0.035 : F + 0.058;
      lathe(d.m("glow"), {{0, F + 0.003}, {W - 0.008, F + 0.003}, {W - 0.003, F + 0.009}, {at(top), top}, {0, top}}, FLAT, d.sk, {.cols = 12});
      // the marks up one side, a long one every third
      for (int i = 0; i < 6; i++) {
        const double y = F + 0.02 + i * 0.012;
        box(d.m("lines"), xf({0, y, at(y) + 0.0036}, {-0.5, 0, 0}), {i % 3 ? 0.008 : 0.014, 0.0012, 0.0008}, d.sk);
      }
    },
  });

  reg({
    .id = "medbottle",
    .label = "Medicine bottle",
    .about = "A small brown bottle with a paper label and a stopper, round in the fist, its mouth 10 cm out past the thumb as the `bottle` has it. `Swig`, `Examine`.",
    .kind = "vessel",
    .filed = filed("steam-modern wasteland"),
    .channels = {{"main", {.label = "Glass", .color = "#6a4424", .kind = "glass", .opacity = 0.8}}, {"paint", {.label = "Label", .color = "#e6dcc0"}}, {"lines", {.label = "Writing", .color = "#3a2a1c"}}, {"trim", {.label = "Stopper", .color = "#b08a56", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double M = BOTTLE.mouth, r = 0.02 * clamp(d.hand, 0.9, 1.1), n = 0.0095;
      lathe(d.m("main"), {{0, -0.062}, {r - 0.003, -0.062}, {r, -0.057}, {r, 0.04}, {r * 0.8, 0.056}, {n, 0.066}, {n, M - 0.008}, {n + 0.003, M - 0.006}, {n + 0.003, M}, {n - 0.002, M}}, FLAT, d.sk, {.cols = 12});
      // the label is on the half that faces out of the fist, and comes off with wear
      if (d.worn < 3) {
        lathe(d.m("paint"), {{r + 0.0006, -0.04}, {r + 0.0006, 0.024}}, xf({0, 0, 0}, {0, -50 * DEG, 0}), d.sk, {.cols = 8, .arc = V2{0, d.worn >= 2 ? 1.4 : 2.4}});
        for (int i = 0; i < 3; i++) box(d.m("lines"), xf({0, 0.012 - i * 0.014, r + 0.001}), {0.018 - i * 0.004, 0.003, 0.0008}, d.sk);
      }
      if (d.worn < 2) cyl(d.m("trim"), xf({0, M + 0.005, 0}), n, n - 0.002, 0.016, d.sk, 8);
      sweep(d.m("trim"), ringY(n + 0.0012, M - 0.014), 0.0014, d.sk, {.closed = true, .cols = 4});
    },
  });

  reg({
    .id = "syringe",
    .label = "Syringe",
    .about = "A glass barrel with a dose in it, a steel needle out past the thumb (its point 12 cm from the grip) and the plunger under the heel of the hand. `Inject` puts it into the other arm.",
    .kind = "tool",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", glass()}, {"glow", {.label = "Dose", .color = "#e0c04a", .kind = "glass"}}, {"trim", {.label = "Needle & plunger", .color = "#b9c0c6", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0082;
      lathe(d.m("main"), {{r, -0.03}, {r, 0.058}, {0.003, 0.064}}, FLAT, d.sk, {.cols = 10});
      // the flange the fingers pull against, the rod, and the plate the thumb is on
      box(d.m("trim"), xf({0, -0.031, 0}), {0.034, 0.003, 0.016}, d.sk);
      const double back = d.worn >= 2 ? -0.045 : -0.07;
      rod(d.m("trim"), d.sk, 0.003, back, -0.03, {.segs = 6});
      cyl(d.m("trim"), xf({0, back - 0.002, 0}), 0.0095, 0.0095, 0.004, d.sk, 8);
      // (pushed home once it has been used: the dose is gone with the wear)
      const double stop = d.worn >= 2 ? -0.004 : 0.02;
      cyl(d.m("trim"), xf({0, stop - 0.034, 0}), r - 0.0012, r - 0.0012, 0.006, d.sk, 8);
      if (d.worn < 3) lathe(d.m("glow"), {{0, stop - 0.03}, {r - 0.0014, stop - 0.03}, {r - 0.0014, 0.056}, {0, 0.06}}, FLAT, d.sk, {.cols = 8});
      rod(d.m("trim"), d.sk, 0.0034, 0.062, 0.074, {.segs = 6});
      rod(d.m("trim"), d.sk, 0.0011, 0.074, SYRINGE.tip, {.r1 = 0.0004, .segs = 5});
    },
  });

  reg({
    .id = "scalpel",
    .label = "Scalpel",
    .about = "A flat steel handle and a small blade with a curved belly, its edge to +Z, 17 cm from end to point. `Slice`.",
    .kind = "tool",
    .filed = filed("steam-modern scifi"),
    .channels = {{"handle", {.label = "Handle", .color = "#8d9399", .kind = "metal"}}, {"blade", {.label = "Blade", .color = "#d0d6da", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      rod(d.m("handle"), d.sk, 0.0048, -0.07, 0.055, {.segs = 6, .flat = 0.45});
      // the grooves the fingers are on
      for (int i = 0; i < 4; i++) box(d.m("blade"), xf({0, 0.018 + i * 0.008, 0}), {0.0052, 0.002, 0.0098}, d.sk);
      cut(d.m("blade"), d.sk, {{-0.004, 0.055}, {0.004, 0.055}, {0.008, 0.066}, {0.0075, 0.084}, {0.002, 0.096}, {-0.004, 0.1}}, 0.0012, {.m = EDGE});
    },
  });

  reg({
    .id = "bandage",
    .label = "Bandage roll",
    .about = "A roll of linen bandage 5 cm wide with a hand of it loose and a pin through it, round in the fingers as the `apple` is. `Give`, `Take`.",
    .kind = "token",
    .channels = {{"main", {.label = "Linen", .color = "#e9e3d2", .kind = "cloth"}}, {"trim", {.label = "Core & turns", .color = "#b9a98a", .kind = "cloth"}}, {"paint", {.label = "Pin", .color = "#b9c0c6", .kind = "metal"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      // (the roll lies across the palm, its ends to the thumb and the little finger)
      const Mat4 at = xf({0.012, 0, 0.03});
      const double R = 0.024, W = 0.05;
      cyl(d.m("main"), at, R, R, W, d.sk, 14);
      cyl(d.m("trim"), at, 0.007, 0.007, W + 0.002, d.sk, 8);
      // the turns of it, seen on the ends
      for (int y : {-1, 1}) for (double r : {0.012, 0.018}) sweep(d.m("trim"), through(at, ringY(r, (y * (W + 0.0006)) / 2)), 0.0007, d.sk, {.closed = true, .cols = 3});
      // the loose end: off the top of the roll and down over the fingers
      const List<Vec3> tail = through(at, {{0, 0, R}, {0.02, 0, R + 0.002}, {0.04, 0, R - 0.004}, {0.052 + (d.worn >= 2 ? 0.02 : 0), 0, R - 0.016}});
      sweep(d.m("main"), tail, Girth(W / 2 - 0.001, 0.0012), d.sk, {.cols = 6});
      // the pin that holds the roll shut, until it is in use
      box(d.m("paint"), at * xf(d.worn >= 2 ? V3{-0.014, 0.016, R - 0.002} : V3{-0.012, 0, R + 0.0006}, {0, 0.3, 0}), {0.003, 0.03, 0.0016}, d.sk);
    },
  });

  reg({
    .id = "herbs",
    .label = "Bunch of herbs",
    .about = "Sprigs of a healing herb tied with a cord, the stems across the open hand and the leaves out past the fingers as the `flowers` lie. Dry and fewer as it wears. `Give`, `Take`.",
    .kind = "token",
    .filed = filed("prehistoric ancient medieval-steam wasteland"),
    .channels = {{"leaf", {.label = "Leaves", .color = "#6f8f4a", .kind = "felt"}}, {"main", {.label = "Flower heads", .color = "#b79ad0", .kind = "felt"}}, {"trim", {.label = "Stems & cord", .color = "#8a7447", .kind = "cloth"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 at = xf({-0.02, 0, 0.028}, {0, 0, -90 * DEG});
      const auto put = [&](const V3& p, const V3& r = {0, 0, 0}, const Size3& s = 1) { return at * xf(p, r, s); };
      const int n = d.worn >= 3 ? 3 : 6;
      for (int i = 0; i < n; i++) {
        const double a = (double(i) / n) * TAU + 0.4, x = 0.03 * cos(a), z = 0.02 * sin(a), top = 0.2 - (i % 3) * 0.022;
        sweep(d.m("trim"), through(at, {{x * 0.15, -0.08, z * 0.15}, {x * 0.3, 0.02, z * 0.3}, {x, top, z}}), 0.0022, d.sk, {.cols = 4});
        // pairs of leaves up each sprig, and a spike of small flowers at its top
        for (int j = 0; j < (d.worn >= 2 ? 2 : 4); j++) {
          const double f = 0.35 + j * 0.15, y = -0.08 + (top + 0.08) * f, sx = x * (0.3 + 0.7 * max(0, f - 0.36) * 1.5), sz = z * (0.3 + 0.7 * max(0, f - 0.36) * 1.5);
          for (int s : {-1, 1}) ball(d.m("leaf"), put({sx + s * 0.011, y + 0.006, sz}, {0, a + j, -s * 0.9}, {0.005, 0.016, 0.0022}), d.sk, {.rows = 3, .cols = 5});
        }
        if (i % 2 == 0) ball(d.m("main"), put({x, top + 0.008, z}, {0, 0, 0}, {0.006, 0.016, 0.006}), d.sk, {.rows = 4, .cols = 6});
      }
      cyl(d.m("trim"), put({0, 0, 0}), 0.0105, 0.009, 0.012, d.sk, 8);
    },
  });

  reg({
    .id = "handmirror",
    .label = "Hand mirror",
    .about = "An oval looking glass in a metal frame on a turned handle, the glass above the thumb and facing +Z (cracked once it has been dropped). `Examine` holds it up before the face.",
    .kind = "tool",
    .filed = filed("ancient medieval-modern"),
    .channels = {{"handle", {.label = "Handle", .color = "#6a3a4a", .kind = "plastic"}}, {"trim", {.label = "Frame", .color = "#c9a44a", .kind = "metal"}}, {"main", {.label = "Glass", .color = "#cfe0e6", .kind = "glass"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double g = 0.012 * d.hand, C = 0.115, RX = 0.045, RY = 0.058;
      lathe(d.m("handle"), {{0, -0.075}, {g * 0.85, -0.07}, {g, -0.04}, {g * 0.85, 0.01}, {g * 0.6, 0.045}}, FLAT, d.sk, {.cols = 8});
      lathe(d.m("trim"), {{g * 0.6, 0.043}, {g * 0.85, 0.047}, {0.005, 0.058}}, FLAT, d.sk, {.cols = 8});
      List<Vec3> hoop;
      for (int i = 0; i < 20; i++) hoop.emplace_back((RX + 0.002) * cos((i / 20.0) * TAU), C + (RY + 0.002) * sin((i / 20.0) * TAU), 0);
      sweep(d.m("trim"), hoop, 0.0042, d.sk, {.closed = true, .cols = 5});
      // the glass, and its back
      const Mat4 face = xf({0, C, 0}, {90 * DEG, 0, 0}, {1, 1, RY / RX});
      lathe(d.m("main"), {{0, 0.0016}, {RX, 0.0016}, {RX, 0.003}, {0, 0.0036}}, face, d.sk, {.cols = 16});
      lathe(d.m("trim"), {{0, -0.003}, {RX, -0.002}, {RX, 0.0016}, {0, 0.0016}}, face, d.sk, {.cols = 16});
      if (d.worn >= 2) for (const auto& [x, y, a, l] : List<V4>{{0.006, 0.01, 0.7, 0.07}, {-0.012, -0.012, -0.5, 0.045}}) box(d.m("trim"), xf({x, C + y, 0.004}, {0, 0, a}), {l, 0.0012, 0.0008}, d.sk);
    },
  });
}
}  // namespace fx
