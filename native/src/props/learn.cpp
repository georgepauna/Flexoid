#include "learn.h"

#include "food.h"

// Medicine and learning: what a healer, a chemist and a teacher have in hand beside the glass of study.cpp, and what they
// stand at.

namespace fx::props {
namespace {

/** (TypeScript's `round`, which is a function of `fx` here) */
Mat4 sized(double r) { return xf({0, 0, 0}, {0, 0, 0}, {r, r, r}); }

/** A strip laid round something round about Y, `w` long with its middle to +Z: a label, or a line of print on one. */
void wrapped(Sink& sink, const Skin& sk, double r, double y, double h, double w) {
  lathe(sink, {{r - 0.0008, y}, {r, y}, {r, y + h}, {r - 0.0008, y + h}}, FLAT, sk, {.cols = max(2, int(ceil(w / 0.006))), .arc = V2{PI / 2 - w / r / 2, PI / 2 + w / r / 2}});
}

}  // namespace
}  // namespace fx::props

namespace fx {
void bring_props_learn() {
  using namespace props;

  reg({
    .id = "pillbottle",
    .label = "Pill bottle",
    .about = "An amber tube of pills 8 cm high with a white cap and a label, round in the fist, its cap out past the thumb. `Examine` reads the label; `Give`, `Take`.",
    .kind = "vessel",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Tube", .color = "#d5812c", .kind = "glass", .opacity = 0.62}}, {"cap", {.label = "Cap", .color = "#eef0ee", .kind = "plastic"}}, {"label", {.label = "Label", .color = "#f3f1e8", .kind = "felt"}}, {"pills", {.label = "Pills", .color = "#e9e6da", .kind = "plastic"}}, {"print", {.label = "Print", .color = "#3b414a", .kind = "plastic"}}},
    .grip = "handle",
    .thick = 0.035,
    .build = [](const PropDraw& d) {
      lathe(d.m("main"), {{0, -0.034}, {0.0165, -0.034}, {0.0175, -0.031}, {0.0175, 0.034}, {0.0155, 0.037}, {0, 0.037}}, FLAT, d.sk, {.cols = 14});
      if (d.worn < 3) {
        lathe(d.m("cap"), {{0.0155, 0.034}, {0.0195, 0.0345}, {0.0195, 0.05}, {0.0178, 0.0525}, {0, 0.0525}}, FLAT, d.sk, {.cols = 16});
        for (int i = 0; i < 16; i++) {
          const double a = (i / 16.0) * TAU;
          box(d.m("cap"), xf({0.0196 * cos(a), 0.042, 0.0196 * sin(a)}, {0, -a, 0}), {0.0014, 0.014, 0.003}, d.sk);
        }
      }
      lathe(d.m("label"), {{0.0176, -0.024}, {0.0183, -0.024}, {0.0183, 0.024}, {0.0176, 0.024}}, FLAT, d.sk, {.cols = 28, .arc = V2{0.35, TAU - 0.45}});
      int row = 0;
      for (double w : {0.02, 0.016, 0.019, 0.012}) wrapped(d.m("print"), d.sk, 0.0187, 0.0168 - row++ * 0.0085, 0.0022, w);
      for (int i = 0; i < 7; i++) ball(d.m("pills"), xf({0.008 * cos(i * 2.1), -0.029 + (i % 3) * 0.006, 0.008 * sin(i * 2.1)}) * sized(0.0045), d.sk, {.rows = 4, .cols = 6});
    },
  });

  reg({
    .id = "thermometer",
    .label = "Thermometer",
    .about = "A glass thermometer 17 cm long with its scale and a red thread in it: held by the plain end, the bulb out past the thumb and the scale to +Z. `Examine` reads it; `Give`, `Take`.",
    .kind = "tool",
    .filed = filed("steam-modern"),
    .channels = {{"main", {.label = "Glass", .color = "#e6eef0", .kind = "glass", .opacity = 0.5}}, {"scale", {.label = "Scale", .color = "#f5f3ea", .kind = "plastic"}}, {"trim", {.label = "Marks", .color = "#2b3a48", .kind = "plastic"}}, {"red", {.label = "Thread", .color = "#c4221c", .kind = "plastic"}}},
    .grip = "handle",
    .thick = 0.013,
    .build = [](const PropDraw& d) {
      rod(d.m("main"), d.sk, 0.0062, -0.05, 0.115);
      lathe(d.m("main"), {{0, -0.056}, {0.0045, -0.054}, {0.0062, -0.05}}, FLAT, d.sk, {.cols = 8});
      box(d.m("scale"), xf({0, 0.055, 0.0024}), {0.0074, 0.112, 0.0076}, d.sk);
      ball(d.m("red"), xf({0, 0.121, 0}, {0, 0, 0}, {0.0052, 0.009, 0.0052}), d.sk, {.rows = 6, .cols = 8});
      if (d.worn < 3) box(d.m("red"), xf({0, 0.082, 0.0062}), {0.0015, 0.072, 0.0012}, d.sk);
      for (int i = 0; i < 11; i++) box(d.m("trim"), xf({-0.0017 + (i % 5 ? 0.0006 : 0), 0.01 + i * 0.0088, 0.00628}), {i % 5 ? 0.0022 : 0.0036, 0.0009, 0.0006}, d.sk);
    },
  });

  reg({
    .id = "stretcher",
    .label = "Stretcher",
    .about = "A canvas litter between two poles for two bearers, 2.5 m long: the bearer behind has its right pole in this fist, the pole going on ahead past the thumb (+Y), the other pole 58 cm to the left (+X), the ground to +Z. Where the one ahead takes it (`front`, `frontLeft`) and where somebody lies on it (`lies`) are spots of it. `BearStretcher`.",
    .kind = "load",
    .filed = filed("sail-modern wasteland"),
    .channels = {{"main", {.label = "Poles", .color = "#8a6a42", .kind = "plastic"}}, {"cloth", {.label = "Canvas", .color = "#b8ae8c", .kind = "cloth"}}, {"metal", {.label = "Struts & feet", .color = "#7c8388", .kind = "metal"}}, {"grip", {.label = "Handles", .color = "#4a3626", .kind = "leather"}}, {"paint", {.label = "Pillow", .color = "#e6e2d4", .kind = "cloth"}}},
    .grip = "handle",
    .thick = 0.033,
    .build = [](const PropDraw& d) {
      const double A = STRETCHER.apart, L = STRETCHER.length, r = min(0.0165, 0.016 * d.hand + 0.0005);
      for (double x : {0.0, A}) {
        sweep(d.m("main"), {Vec3(x, -0.1, 0), Vec3(x, L * 0.5, 0.006), Vec3(x, L + 0.1, 0)}, r, d.sk, {.cols = 8, .caps = true});
        for (double y : {0.0, L}) rod(d.m("grip"), d.sk, r * 1.06, y - 0.075, y + 0.075, {.x = x, .segs = 8});
        for (double y : {0.3, L - 0.3}) {
          sweep(d.m("metal"), {Vec3(x, y - 0.07, 0.012), Vec3(x, y - 0.055, 0.1), Vec3(x, y + 0.055, 0.1), Vec3(x, y + 0.07, 0.012)}, 0.0058, d.sk, {.cols = 5});
          rod(d.m("metal"), d.sk, r * 1.2, y - 0.085, y - 0.06, {.x = x});
          rod(d.m("metal"), d.sk, r * 1.2, y + 0.06, y + 0.085, {.x = x});
        }
      }
      for (double y : {0.3, L - 0.3}) sweep(d.m("metal"), {Vec3(0.012, y, 0.018), Vec3(A / 2, y, 0.03), Vec3(A - 0.012, y, 0.018)}, 0.0062, d.sk, {.cols = 5});
      // the canvas in strips along the poles' way, sagging between them, a hem round each pole
      const auto bed = [&](double y0, double y1) {
        List<Vec3> across;
        for (int i = 0; i < 9; i++) {
          const double f = i / 8.0, s = sin(PI * f);
          across.emplace_back(lerp(-0.004, A + 0.004, f), (y0 + y1) / 2, lerp(-r * 0.6, 0.045, pow(s, 0.7)));
        }
        sweep(d.m("cloth"), across, Girth(0.0022, (y1 - y0) / 2), d.sk, {.cols = 6, .caps = true, .up = Vec3(0, 0, 1)});
      };
      const double n = 8, from = 0.25, to = L - 0.25;
      for (int i = 0; i < n; i++) if (d.worn < 3 || i != 5) bed(lerp(from, to, i / n), lerp(from, to, (i + 1) / n) - (d.worn >= 2 && i == 2 ? 0.03 : 0));
      for (double x : {0.0, A}) rod(d.m("cloth"), d.sk, r * 1.2, from, to, {.x = x, .segs = 8});
      // the pillow at the head, which goes last: towards the bearer behind
      ball(d.m("paint"), xf({A / 2, from + 0.14, 0.002}, {0, 0, 0}, {0.17, 0.1, 0.036}), d.sk, {.rows = 8, .cols = 14});
    },
    .spots = [](const SpotsFor&) -> Spots {
      const double A = STRETCHER.apart, L = STRETCHER.length;
      return {{"other", {A, 0, 0}}, {"front", {0, L, 0}}, {"frontLeft", {A, L, 0}}, {"lies", {A / 2, L / 2, STRETCHER.lies}}, {"foot", {0, L / 2, 0.106}}, {"up", {0, 0, -1}}};
    },
  });

  reg({
    .id = "poulticebowl",
    .label = "Poultice bowl",
    .about = "A healer's glazed bowl, 14 cm across, with a green paste of crushed leaves in it and a folded linen over its edge, held level on the open hand as the `mortar` is; the paste is a mesh of its own (`poulticebowl_food`). `Grind` with the `pestle`; `Give`, `Take`.",
    .kind = "vessel",
    .filed = filed("ancient medieval-steam | fantasy"),
    .channels = {{"main", {.label = "Bowl", .color = "#c8b48c", .kind = "plastic"}}, {"trim", {.label = "Glaze", .color = "#4f7a72", .kind = "plastic"}}, {"food", {.label = "Paste", .color = "#5f7a34", .kind = "felt"}}, {"cloth", {.label = "Linen", .color = "#ece4cf", .kind = "cloth"}}},
    .grip = "item",
    .wide = true,
    .build = [](const PropDraw& d) {
      const Mat4 at = xf(BOWL.foot);
      lathe(d.m("main"), {{0, 0}, {0.034, 0}, {0.036, 0.008}, {0.056, 0.026}, {0.066, 0.052}, {0.068, 0.062}, {0.061, 0.062}, {0.052, 0.03}, {0.03, 0.016}, {0, 0.013}}, at, d.sk, {.cols = 18});
      lathe(d.m("trim"), {{0.0612, 0.0605}, {0.0612, 0.0645}, {0.0695, 0.0645}, {0.0682, 0.05}, {0.0655, 0.046}}, at, d.sk, {.cols = 18, .arc = arcIf(d.worn >= 3, {0.6, 6.0})});
      lathe(d.m("food"), {{0, 0.041}, {0.02, 0.037}, {0.04, 0.036}, {0.0565, 0.043}}, at, d.sk, {.cols = 14, .warp = [](Vec3& q, double a) { q.y += 0.003 * sin(a * 3) * hypot(q.x, q.z) * 20; }});
      for (int i = 0; i < 5; i++) {
        const double a = i * 1.7 + 0.4;
        cut(d.m("food"), d.sk, {{-0.004, -0.012}, {0.004, -0.01}, {0.0055, 0}, {0, 0.013}, {-0.0055, 0}}, 0.0012, {.m = at * xf({0.03 * cos(a), 0.0435, 0.03 * sin(a)}, {80 * DEG, a, 0.4})});
      }
      // the linen, laid over the edge that is away from the thumb
      const List<Vec3> edge = through(at, yz({{0.05, 0.03}, {0.062, 0.05}, {0.0685, 0.066}, {0.058, 0.078}, {0.03, 0.082}, {0.004, 0.079}}));
      sweep(d.m("cloth"), edge, [](double f) { return Girth(0.0036, 0.026 - 0.003 * f); }, d.sk, {.cols = 6, .caps = true, .up = Vec3(0, 0.6, 0.8)});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", BOWL.foot}, {"up", {0, 1, 0}}}; },
  });

  reg({
    .id = "beaker",
    .label = "Beaker",
    .about = "A glass beaker 12 cm high with a lip and a scale, held round its lower half, its rim 8 cm out past the thumb; what is in it a mesh of its own (`beaker_glow`). `Examine` (what is in it against the light); `Give`, `Take`.",
    .kind = "vessel",
    .filed = filed("steam-modern scifi"),
    .channels = {{"main", {.label = "Glass", .color = "#dfeaec", .kind = "glass", .opacity = 0.36}}, {"glow", {.label = "Liquid", .color = "#3f8fd0", .kind = "glow"}}, {"trim", {.label = "Scale", .color = "#f4f6f4", .kind = "plastic"}}},
    .grip = "handle",
    .thick = 0.064,
    .build = [](const PropDraw& d) {
      const auto lip = [](Vec3& q, double a, int i) {
        if (i < 3 || i > 5) return;
        const double k = pow(max(0, cos(a - PI / 2)), 10);
        q.z += 0.009 * k, q.y -= 0.002 * k;
      };
      lathe(d.m("main"), {{0, -0.042}, {0.029, -0.042}, {0.032, -0.038}, {0.032, 0.075}, {0.0355, 0.0795}, {0.033, 0.0795}, {0.03, 0.074}, {0.03, -0.038}, {0, -0.0395}}, FLAT, d.sk, {.cols = 20, .arc = arcIf(d.worn >= 3, {0.5, 6.1}), .warp = lip});
      lathe(d.m("glow"), {{0, -0.0385}, {0.0292, -0.0375}, {0.0292, 0.034}, {0, 0.0345}}, FLAT, d.sk, {.cols = 18});
      for (int i = 0; i < 7; i++) {
        const double w = i % 2 ? 0.008 : 0.014;
        for (int s : {-1, 1}) box(d.m("trim"), xf({s * (0.012 + w / 4), -0.02 + i * 0.0125, sqrt(pow(0.0324, 2) - pow(0.012 + w / 4, 2))}, {0, s * 0.4, 0}), {w / 2, 0.0012, 0.0008}, d.sk);
      }
    },
  });

  reg({
    .id = "pipette",
    .label = "Pipette",
    .about = "A laboratory pipette, held as a dagger point down: the plunger under the thumb, the finger hook over the fist, the grip in it and its tip 19 cm down past the little finger (-Y), a drop at the end of it that is a mesh of its own (`pipette_glow`). `Drip` lets a drop fall into what the other hand has.",
    .kind = "tool",
    .filed = filed("modern scifi"),
    .channels = {{"main", {.label = "Body", .color = "#e9ecee", .kind = "plastic"}}, {"trim", {.label = "Plunger & band", .color = "#2f6fb0", .kind = "plastic"}}, {"tip", {.label = "Tip", .color = "#dfe9ec", .kind = "glass", .opacity = 0.55}}, {"glow", {.label = "Drop", .color = "#3f8fd0", .kind = "glow"}}},
    .grip = "handle",
    .thick = 0.029,
    .build = [](const PropDraw& d) {
      lathe(d.m("main"), {{0, 0.062}, {0.0105, 0.061}, {0.0125, 0.054}, {0.0145, 0.04}, {0.0135, 0}, {0.0145, -0.035}, {0.0115, -0.05}, {0.0075, -0.062}, {0.006, -0.115}, {0.0042, -0.12}}, FLAT, d.sk, {.cols = 12});
      sweep(d.m("main"), {Vec3(0, 0.052, 0.008), Vec3(0, 0.0555, 0.024), Vec3(0, 0.049, 0.036)}, [](double f) { return Girth(0.0036, 0.0085 - 0.002 * f); }, d.sk, {.cols = 6, .caps = true, .up = Vec3(0, 1, 0)});
      box(d.m("trim"), xf({0, 0.028, 0.0142}), {0.0135, 0.016, 0.002}, d.sk);
      rod(d.m("trim"), d.sk, 0.0128, -0.052, -0.047);
      Sink& p = d.part("plunger")("trim");
      rod(p, d.sk, 0.0036, 0.058, 0.08);
      lathe(p, {{0.0036, 0.078}, {0.0085, 0.079}, {0.0085, 0.084}, {0.007, 0.086}, {0, 0.086}}, FLAT, d.sk, {.cols = 10});
      const double end = d.worn >= 3 ? -0.165 : -0.189;
      lathe(d.m("tip"), {{0.0055, -0.108}, {0.0046, -0.135}, {0.0017, end}, {0, end}}, FLAT, d.sk, {.cols = 8});
      if (d.worn < 3) ball(d.m("glow"), xf({0, -0.1925, 0}, {0, 0, 0}, {0.0026, 0.0034, 0.0026}), d.sk, {.rows = 5, .cols = 7});
    },
    .moves = {{"plunger", {.about = "the plunger, pressed home", .at = {0, 0.075, 0}, .slide = V3{0, -0.014, 0}}}},
    .spots = [](const SpotsFor&) -> Spots { return {{"tip", {0, -0.19, 0}}}; },
  });

  reg({
    .id = "microscope",
    .label = "Microscope",
    .about = "A microscope that stands on a table, 38 cm high: a horseshoe foot, an arm, a stage with a glass slide on it and a mirror under it, a tube leaning to whoever looks (-Z) with its eyepiece 37 cm over the table, a wheel at each side. Its origin is the middle of its foot. `Peer`.",
    .kind = "stand",
    .filed = filed("sail-modern scifi"),
    .channels = {{"main", {.label = "Stand", .color = "#23282d", .kind = "metal"}}, {"brass", {.label = "Tube & wheels", .color = "#c9a03c", .kind = "metal"}}, {"glass", {.label = "Slide & mirror", .color = "#cfe0e4", .kind = "glass"}}, {"trim", {.label = "Specimen", .color = "#b0453a", .kind = "felt"}}},
    .grip = "item",
    .tall = 0.38,
    .build = [](const PropDraw& d) {
      const V3& wheel = MICROSCOPE.wheel;
      const double a = MICROSCOPE.tilt * DEG;
      const Vec3 axis(0, cos(a), -sin(a)), top(MICROSCOPE.eye);
      // the foot: a horseshoe open to the one who looks; the pillar and the bent arm at its back
      sweep(d.m("main"), {Vec3(-0.068, 0.012, -0.085), Vec3(-0.072, 0.012, 0), Vec3(-0.045, 0.012, 0.062), Vec3(0, 0.012, 0.078), Vec3(0.045, 0.012, 0.062), Vec3(0.072, 0.012, 0), Vec3(0.068, 0.012, -0.085)}, Girth(0.012, 0.021), d.sk, {.cols = 6, .caps = true, .up = Vec3(0, 1, 0)});
      sweep(d.m("main"), yz({{0.015, 0.06}, {0.07, 0.058}, {0.13, 0.058}, {0.185, 0.068}, {0.235, 0.058}, {0.268, 0.022}, {0.282, -0.03}}), [](double f) { return Girth(0.0165 - 0.003 * f, 0.0135); }, d.sk, {.cols = 8, .caps = true, .up = Vec3(1, 0, 0)});
      // the stage across the front of it, a slide under two clips, the mirror on its fork
      box(d.m("main"), xf({0, 0.122, 0.0}, {0, 0, 0}), {0.112, 0.01, 0.1}, d.sk);
      box(d.m("glass"), xf({0, 0.1285, -0.008}), {0.076, 0.0026, 0.026}, d.sk);
      box(d.m("trim"), xf({0, 0.1302, -0.008}), {0.013, 0.0012, 0.013}, d.sk);
      for (int s : {-1, 1}) sweep(d.m("brass"), {Vec3(s * 0.034, 0.128, 0.034), Vec3(s * 0.03, 0.1345, 0.012), Vec3(s * 0.024, 0.1312, -0.008)}, Girth(0.0009, 0.0042), d.sk, {.cols = 4, .caps = true, .up = Vec3(0, 1, 0)});
      const Mat4 mirror = along({0, 0.058, -0.006}, {0, 1, -0.6});
      lathe(d.m("brass"), {{0.0255, 0}, {0.0275, 0.004}, {0.0255, 0.007}, {0, 0.007}}, mirror, d.sk, {.cols = 16});
      lathe(d.m("glass"), {{0.0245, 0.0085}, {0, 0.0062}}, mirror, d.sk, {.cols = 16});
      sweep(d.m("brass"), {Vec3(0, 0.056, 0), Vec3(0, 0.064, 0.05)}, 0.0045, d.sk, {.cols = 5});
      // the tube down its slant from the eyepiece to the nose with its three lenses over the slide
      const Vec3 low = top.clone().addScaledVector(axis, -0.212);
      const Mat4 T = along(low, axis);
      lathe(d.m("brass"), {{0, 0}, {0.0215, 0.002}, {0.0215, 0.014}, {0.0165, 0.02}, {0.0165, 0.142}, {0.0145, 0.146}, {0.0145, 0.188}, {0.0172, 0.191}, {0.0172, 0.206}, {0.0145, 0.212}, {0.0068, 0.212}, {0, 0.206}}, T, d.sk, {.cols = 16});
      lathe(d.m("main"), {{0.0168, 0.05}, {0.0188, 0.052}, {0.0188, 0.086}, {0.0168, 0.088}}, T, d.sk, {.cols = 16});
      const Vec3 nose = low.clone().addScaledVector(axis, -0.004), foot(0, 0.137, -0.008);
      struct Lens { Vec3 way; double L; };
      for (const auto& [way, L] : List<Lens>{{foot - nose, nose.distanceTo(foot)}, {{0.75, -0.55, 0.35}, 0.038}, {{-0.75, -0.55, 0.35}, 0.032}})
        if (d.worn < 3 || way.x > -0.1) lathe(d.m("brass"), {{0.0098, -0.008}, {0.0098, 0.006}, {0.008, 0.01}, {0.008, L * 0.72}, {0.004, L}, {0, L}}, along(nose, way.clone().normalize()), d.sk, {.cols = 12});
      Sink& w = d.part("wheel")("brass");
      for (int s : {-1, 1}) {
        cyl(w, xf({s * 0.028, wheel[1], wheel[2]}, {0, 0, 90 * DEG}), 0.0055, 0.0055, 0.03, d.sk, 8);
        lathe(w, {{0, 0.041}, {0.019, 0.041}, {0.021, 0.043}, {0.021, 0.056}, {0.019, 0.058}, {0, 0.058}}, along(Vec3(0, wheel[1], wheel[2]), Vec3(s, 0, 0)), d.sk, {.cols = 16});
        for (int i = 0; i < 12; i++) {
          const double q = (i / 12.0) * TAU;
          box(w, xf({s * 0.0495, wheel[1] + 0.0212 * cos(q), wheel[2] + 0.0212 * sin(q)}, {q, 0, 0}), {0.012, 0.0024, 0.003}, d.sk);
        }
      }
    },
    .moves = {{"wheel", {.about = "the wheels at its sides, turned to bring it into focus", .at = {0, 0.128, 0.042}, .turn = V3{120, 0, 0}}}},
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0}}, {"up", {0, 1, 0}}, {"eye", MICROSCOPE.eye}, {"wheel", MICROSCOPE.wheel}}; },
  });

  reg({
    .id = "specimenjar",
    .label = "Specimen jar",
    .about = "A glass jar with a sealed lid and a label, a pale curled creature hung in the spirits inside: held round its foot, 17 cm high, the creature 6 cm over the thumb. `Examine`; `Give`, `Take`.",
    .kind = "vessel",
    .filed = filed("sail-modern scifi | horror"),
    .channels = {{"main", {.label = "Glass", .color = "#d9e6da", .kind = "glass", .opacity = 0.3}}, {"spirits", {.label = "Spirits", .color = "#c9cf8a", .kind = "glass", .opacity = 0.4}}, {"thing", {.label = "Creature", .color = "#d8c4a4", .kind = "leather"}}, {"cap", {.label = "Lid", .color = "#2a2521", .kind = "plastic"}}, {"label", {.label = "Label", .color = "#e9dfc4", .kind = "felt"}}},
    .grip = "handle",
    .thick = 0.066,
    .build = [](const PropDraw& d) {
      lathe(d.m("main"), {{0, -0.045}, {0.031, -0.045}, {0.0335, -0.041}, {0.0335, 0.092}, {0.029, 0.101}, {0.029, 0.106}, {0.027, 0.106}, {0.0315, 0.09}, {0.0315, -0.04}, {0, -0.042}}, FLAT, d.sk, {.cols = 20});
      lathe(d.m("spirits"), {{0, -0.041}, {0.0308, -0.0395}, {0.0308, 0.084}, {0, 0.0845}}, FLAT, d.sk, {.cols = 18});
      lathe(d.m("cap"), {{0.0265, 0.1}, {0.032, 0.103}, {0.0335, 0.107}, {0.0335, 0.116}, {0.03, 0.12}, {0.008, 0.122}, {0.0085, 0.128}, {0, 0.13}}, FLAT, d.sk, {.cols = 20});
      if (d.worn < 2) rod(d.m("label"), d.sk, 0.0312, 0.0985, 0.1045);
      wrapped(d.m("label"), d.sk, 0.0336, -0.027, 0.03, 0.042);
      for (const auto& [y, w] : Line{{-0.004, 0.026}, {-0.011, 0.03}, {-0.018, 0.02}}) wrapped(d.m("cap"), d.sk, 0.0342, y, 0.0017, w);
      // it hangs curled: a back in a spiral, a head, small limbs
      List<Vec3> spine;
      for (const auto& [z, y] : arc(0, 0.052, 0.0165, 110, 430, 12)) {
        const double i = double(spine.size());
        spine.emplace_back(0.002 * sin(i), y - i * 0.0016, z * (1 - i * 0.045));
      }
      sweep(d.m("thing"), spine, [](double f) { return 0.0088 * pow(sin(PI * min(1, 0.28 + f * 0.72)), 0.7) + 0.0008; }, d.sk, {.cols = 8, .caps = true});
      ball(d.m("thing"), xf({0, spine[0].y - 0.004, spine[0].z + 0.0075}, {0.5, 0, 0}, {0.0088, 0.0098, 0.0112}), d.sk, {.rows = 7, .cols = 10});
      for (int s : {-1, 1}) {
        ball(d.m("cap"), xf({s * 0.0064, spine[0].y - 0.0035, spine[0].z + 0.0132}) * sized(0.0019), d.sk, {.rows = 4, .cols = 6});
        for (int i : {3, 7}) sweep(d.m("thing"), {spine[i], spine[i] + Vec3(s * 0.011, -0.002, 0.003), spine[i] + Vec3(s * 0.012, -0.013, 0.006)}, [](double f) { return 0.0026 - 0.001 * f; }, d.sk, {.cols = 5, .caps = true});
      }
    },
  });

  reg({
    .id = "tweezers",
    .label = "Tweezers",
    .about = "A pair of steel tweezers 11 cm long, pinched, their points down 5 cm under the fingertips (-Y), a splinter between them. `Sew`: into the cloth or the wound, and what was in it drawn out; `Give`, `Take`.",
    .kind = "tool",
    .filed = filed("ancient medieval-modern scifi"),
    .channels = {{"main", {.label = "Steel", .color = "#c3cad0", .kind = "metal"}}, {"trim", {.label = "Splinter", .color = "#6e4a2a", .kind = "plastic"}}},
    .grip = "item",
    .pinch = true,
    .build = [](const PropDraw& d) {
      for (int s : {-1, 1}) sweep(d.m("main"), {Vec3(0, 0.062, 0), Vec3(s * 0.0024, 0.045, 0), Vec3(s * 0.0052, 0.01, 0), Vec3(s * 0.0044, -0.022, 0.0004), Vec3(s * (d.worn >= 3 ? 0.0036 : 0.0011), -0.051, 0.001)}, [](double f) { return Girth(0.0009, 0.0046 - 0.0036 * f * f); }, d.sk, {.cols = 4, .caps = true, .up = Vec3(1, 0, 0)});
      box(d.m("main"), xf({0, 0.06, 0}), {0.0036, 0.008, 0.0092}, d.sk);
      for (int i = 0; i < 4; i++) for (int s : {-1, 1}) box(d.m("main"), xf({s * 0.0062, 0.004 + i * 0.004, 0}), {0.0008, 0.0014, 0.0078}, d.sk);
      sweep(d.m("trim"), {Vec3(0.0002, -0.046, 0.001), Vec3(0, -0.062, 0.0015)}, [](double f) { return 0.0012 - 0.0008 * f; }, d.sk, {.cols = 4, .caps = true});
    },
  });

  reg({
    .id = "samplebag",
    .label = "Sample bag",
    .about = "A clear bag with a sealed top and a label, a leaf and some earth in it: its top edge in the fist, the bag hanging to +Z, 21 cm to its foot. `RaiseLantern` holds it up to look at; `CarryHung`, `Give`, `Take`.",
    .kind = "vessel",
    .filed = filed("modern scifi"),
    .channels = {{"main", {.label = "Bag", .color = "#e3eaec", .kind = "glass", .opacity = 0.36}}, {"seal", {.label = "Seal", .color = "#c4302a", .kind = "plastic"}}, {"label", {.label = "Label", .color = "#f2f2ec", .kind = "felt"}}, {"earth", {.label = "Earth", .color = "#6b4a30", .kind = "felt"}}, {"leaf", {.label = "Leaf", .color = "#5d8a3a", .kind = "felt"}}},
    .grip = "handle",
    .thick = 0.016,
    .hangs = true,
    .build = [](const PropDraw& d) {
      const Line puff = {{-0.02, 0.0036}, {0.03, 0.0044}, {0.07, 0.009}, {0.12, 0.0145}, {0.17, 0.016}, {0.2, 0.0105}, {0.212, 0.002}};
      List<Vec3> down;
      for (const auto& [z, thick] : puff) down.emplace_back(0, 0, z);
      sweep(d.m("main"), down, [&](double f) {
        const double i = f * double(puff.size() - 1);
        const int k = min(int(puff.size()) - 2, int(floor(i)));
        return Girth(lerp(puff[k][1], puff[k + 1][1], i - k), 0.0715 - 0.006 * max(0, f - 0.8) * 5);
      }, d.sk, {.cols = 14, .caps = true, .up = Vec3(1, 0, 0)});
      for (int x : {-1, 1}) box(d.m("seal"), xf({x * 0.0058, 0, 0.034}), {0.0022, 0.138, 0.0068}, d.sk);
      box(d.m("label"), xf({-0.0125, 0, 0.098}, {0, 0.06, 0}), {0.0012, 0.078, 0.046}, d.sk);
      for (const auto& [z, w] : Line{{0.084, 0.05}, {0.096, 0.06}, {0.108, 0.036}}) box(d.m("seal"), xf({-0.0134, 0.004, z}, {0, 0.06, 0}), {0.0008, w, 0.0024}, d.sk);
      ball(d.m("earth"), xf({0, 0.004, 0.19}, {0, 0, 0}, {0.0125, 0.052, 0.0155}), d.sk, {.rows = 6, .cols = 12});
      if (d.worn < 3) cut(d.m("leaf"), d.sk, {{-0.03, 0}, {-0.014, 0.013}, {0.01, 0.0135}, {0.033, 0}, {0.01, -0.0135}, {-0.014, -0.013}}, 0.0016, {.m = xf({0.0065, -0.008, 0.15}, {0.5, 90 * DEG, 0})});
    },
  });

  reg({
    .id = "astrolabe",
    .label = "Astrolabe",
    .about = "A brass astrolabe 16 cm across hung from the finger by its ring: a plate cut into a star map over a disc of circles, and a rule turning on it: it hangs to +Z, its middle 14 cm under the fist, its face to -X. `RaiseLantern` holds it up at the eye; `CarryHung`.",
    .kind = "tool",
    .filed = filed("medieval-sail mideast mediterranean | fantasy"),
    .channels = {{"main", {.label = "Disc", .color = "#b98f3a", .kind = "metal"}}, {"map", {.label = "Star map", .color = "#dcb85a", .kind = "metal"}}, {"trim", {.label = "Rule & rings", .color = "#8a6526", .kind = "metal"}}},
    .grip = "handle",
    .thick = 0.012,
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double Z = 0.14, R = 0.08;
      const Mat4 F = xf({0, 0, Z}, {0, 0, 90 * DEG});  // the disc's own +Y turned to -X
      List<Vec3> hoop, eye;
      for (const auto& [a, b] : circle(0, 0, 0.017, 14)) hoop.emplace_back(0, a, 0.0112 + b);
      sweep(d.m("trim"), hoop, 0.0026, d.sk, {.closed = true, .cols = 5});
      for (const auto& [a, b] : circle(0, 0, 0.0085, 10)) eye.emplace_back(a, 0, 0.0335 + b);
      sweep(d.m("trim"), eye, 0.0021, d.sk, {.closed = true, .cols = 5});
      cut(d.m("main"), d.sk, {{0.062, -0.02}, {0.062, 0.02}, {0.05, 0.012}, {0.04, 0.005}, {0.04, -0.005}, {0.05, -0.012}}, 0.006, {.m = EDGE});
      lathe(d.m("main"), {{0, -0.003}, {R, -0.003}, {R + 0.001, 0}, {R, 0.0046}, {R - 0.0105, 0.0046}, {R - 0.0112, 0.001}, {0, 0.001}}, F, d.sk, {.cols = 36});
      for (int i = 0; i < 36; i++) {
        const double a = (i / 36.0) * TAU;
        box(d.m("trim"), F * xf({(R - 0.0053) * cos(a), 0.0048, (R - 0.0053) * sin(a)}, {0, -a, 0}), {i % 3 ? 0.0045 : 0.0085, 0.0008, 0.001}, d.sk);
      }
      for (const auto& [c, r] : Line{{0, 0.066}, {0, 0.034}, {0.019, 0.046}, {0, 0.012}}) {
        List<Vec3> round;
        for (const auto& [a, b] : circle(0, 0, r, 28)) round.emplace_back(c + a, 0.0024, b);
        sweep(d.m("map"), through(F, round), Girth(0.001, 0.0018), d.sk, {.closed = true, .cols = 4, .up = Vec3(-1, 0, 0)});
      }
      for (double a : {0, 90, 180, 270}) sweep(d.m("map"), through(F, {{0.012 * cos(a * DEG), 0.0024, 0.012 * sin(a * DEG)}, {0.066 * cos(a * DEG), 0.0024, 0.066 * sin(a * DEG)}}), Girth(0.001, 0.0016), d.sk, {.cols = 4, .up = Vec3(-1, 0, 0)});
      for (const auto& [a, r] : Line{{25, 0.05}, {65, 0.044}, {118, 0.053}, {150, 0.026}, {205, 0.05}, {245, 0.045}, {300, 0.054}, {335, 0.027}})
        cut(d.m("map"), d.sk, {{-0.0035, 0}, {0, 0.0135}, {0.0035, 0}}, 0.0014, {.m = F * xf({r * cos(a * DEG), 0.0024, r * sin(a * DEG)}, {90 * DEG, 0, a * DEG})});
      const ToSink rule = d.part("rule");
      box(rule("trim"), F * xf({0, 0.0062, 0}, {0, 0.6, 0}), {d.worn >= 3 ? 0.09 : 0.152, 0.0018, 0.0085}, d.sk);
      lathe(rule("map"), {{0.0062, 0.005}, {0.0062, 0.0098}, {0.003, 0.0125}, {0, 0.0125}}, F, d.sk, {.cols = 10});
      for (int s : {-1, 1}) if (d.worn < 3 || s > 0) box(rule("trim"), F * xf({0, 0, 0}, {0, 0.6, 0}) * xf({s * 0.05, 0.0115, 0}), {0.002, 0.0095, 0.0085}, d.sk);
    },
    .moves = {{"rule", {.about = "the rule across its face, turned to the star", .at = {0, 0, 0.14}, .turn = V3{70, 0, 0}}}},
  });

  reg({
    .id = "measuringrod",
    .label = "Measuring rod",
    .about = "A surveyor's rod 2 m long, painted in red and white hands with a figure mark at every half, its foot shod with iron: held upright like a staff, the foot 1 m under the fist. `BearStandard`, `StaffStrike`.",
    .kind = "tool",
    .filed = filed("ancient medieval-modern nile"),
    .channels = {{"main", {.label = "White", .color = "#ece8dc", .kind = "plastic"}}, {"paint", {.label = "Red", .color = "#b8342c", .kind = "plastic"}}, {"trim", {.label = "Marks", .color = "#26221e", .kind = "plastic"}}, {"metal", {.label = "Shoe", .color = "#6f7478", .kind = "metal"}}},
    .grip = "handle",
    .thick = 0.034,
    .build = [](const PropDraw& d) {
      const double from = -1, top = d.worn >= 3 ? 0.8 : 1;
      for (int i = 0; i < 20; i++) {
        const double y0 = from + i * 0.1;
        if (y0 >= top - 0.01) continue;
        rod(d.m(i % 2 ? "paint" : "main"), d.sk, 0.0168, y0, y0 + 0.1, {.segs = 8});
        box(d.m("trim"), xf({0, y0 + 0.05, 0.0164}), {0.011, 0.0032, 0.0016}, d.sk);
      }
      for (double y : {-0.5, 0.0, 0.5}) for (int s : {-1, 1}) box(d.m("trim"), xf({0, y + s * 0.006, 0.0164}, {0, 0, s * 0.7}), {0.014, 0.0032, 0.002}, d.sk);
      lathe(d.m("metal"), {{0, from - 0.012}, {0.01, from - 0.01}, {0.019, from}, {0.019, from + 0.04}, {0.0168, from + 0.043}}, FLAT, d.sk, {.cols = 10});
      lathe(d.m("metal"), {{0.0168, top - 0.016}, {0.0188, top - 0.014}, {0.0188, top + 0.002}, {0, top + 0.005}}, FLAT, d.sk, {.cols = 10});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, -1.012, 0}}}; },
  });

  reg({
    .id = "callipers",
    .label = "Callipers",
    .about = "A pair of brass and steel callipers, 24 cm long: the hinge and its grip in the fist, two bowed legs out past the thumb to points that stand 5 cm apart (+X and -X), an arc with a screw across them. `Examine` holds them up to a thing; `Give`, `Take`.",
    .kind = "tool",
    .filed = filed("ancient medieval-modern"),
    .channels = {{"main", {.label = "Legs", .color = "#aeb5bb", .kind = "metal"}}, {"brass", {.label = "Hinge & arc", .color = "#c9a03c", .kind = "metal"}}},
    .grip = "handle",
    .thick = 0.018,
    .build = [](const PropDraw& d) {
      lathe(d.m("brass"), {{0, -0.05}, {0.007, -0.049}, {0.0085, -0.042}, {0.0062, -0.034}, {0.0085, -0.02}, {0.0082, 0.02}, {0.0062, 0.026}}, FLAT, d.sk, {.cols = 10});
      for (int z : {-1, 1}) cyl(d.m("brass"), xf({0, 0.036, z * 0.004}, {90 * DEG, 0, 0}), 0.0145, 0.0145, 0.004, d.sk, 16);
      cyl(d.m("brass"), xf({0, 0.036, 0}, {90 * DEG, 0, 0}), 0.005, 0.005, 0.018, d.sk, 8);
      for (int s : {-1, 1}) sweep(d.m("main"), xy({{s * 0.003, 0.036}, {s * 0.03, 0.07}, {s * 0.05, 0.115}, {s * 0.045, 0.16}, {s * (d.worn >= 3 && s > 0 ? 0.036 : 0.026), 0.19}}), [](double f) { return Girth(0.0062 - 0.004 * f, 0.0032 - 0.001 * f); }, d.sk, {.cols = 5, .caps = true, .up = Vec3(0, 0, 1)});
      List<Vec3> across = xy(arc(0, 0.036, 0.075, 48, 132, 10));
      for (Vec3& q : across) q.setZ(0.0045);
      sweep(d.m("brass"), across, Girth(0.0042, 0.0014), d.sk, {.cols = 4, .caps = true, .up = Vec3(0, 0, 1)});
      if (d.worn < 2) cyl(d.m("brass"), xf({0.043, 0.098, 0.008}, {90 * DEG, 0, 0}), 0.0055, 0.0055, 0.008, d.sk, 9);
    },
  });

  Named<PropMove> written;
  for (int i = 0; i < 3; i++) {
    const Str n = std::to_string(i + 1);
    written["word" + n] = {.about = "word " + n + " of the line that is written, there once it has been", .at = {-BLACKBOARD.words[i][0], BLACKBOARD.line, -0.02}, .loose = true};
  }
  reg({
    .id = "blackboard",
    .label = "Blackboard",
    .about = "A slate board in a wooden frame on two legs with cross feet, 1.3 m wide, its middle 1.45 m up and its face to whoever writes (-Z), a ledge with a rag on it: some sums and a drawing in the upper corner stay on it, and three words that are written while one looks (`word1`, `word2`, `word3`, each a part of it that is not there before). `ChalkUp`.",
    .kind = "stand",
    .filed = filed("sail-modern"),
    .channels = {{"main", {.label = "Slate", .color = "#2c3a36", .kind = "plastic"}}, {"frame", {.label = "Frame", .color = "#8a6238", .kind = "plastic"}}, {"chalk", {.label = "Chalk", .color = "#eceae0", .kind = "felt", .ink = false}}, {"rag", {.label = "Rag", .color = "#b8a888", .kind = "cloth"}}},
    .grip = "item",
    .tall = 1.92,
    .build = [](const PropDraw& d) {
      const double Y = BLACKBOARD.mid, W = BLACKBOARD.wide, H = BLACKBOARD.high, line = BLACKBOARD.line, F = -0.0135, hw = W / 2, hh = H / 2;
      box(d.m("main"), xf({0, Y, 0}), {W, H, 0.024}, d.sk);
      for (int s : {-1, 1}) {
        box(d.m("frame"), xf({0, Y + s * (hh + 0.02), 0}), {W + 0.1, 0.042, 0.04}, d.sk);
        box(d.m("frame"), xf({s * (hw + 0.022), Y, 0}), {0.046, H, 0.04}, d.sk);
        box(d.m("frame"), xf({s * (hw + 0.022), (Y - hh) / 2, 0.0}), {0.046, Y - hh, 0.036}, d.sk);
        box(d.m("frame"), xf({s * (hw + 0.022), 0.025, 0}), {0.05, 0.05, 0.56}, d.sk);
        for (int z : {-1, 1}) sweep(d.m("frame"), {Vec3(s * (hw + 0.022), 0.05, z * 0.22), Vec3(s * (hw + 0.022), 0.34, z * 0.012)}, 0.013, d.sk, {.cols = 5});
      }
      box(d.m("frame"), xf({0, 0.3, 0}), {W, 0.04, 0.026}, d.sk);
      box(d.m("frame"), xf({0, Y - hh - 0.03, -0.045}), {W * 0.9, 0.014, 0.07}, d.sk);
      box(d.m("frame"), xf({0, Y - hh - 0.02, -0.079}), {W * 0.9, 0.022, 0.008}, d.sk);
      ball(d.m("rag"), xf({-0.36, Y - hh - 0.008, -0.048}, {0, 0.3, 0}, {0.07, 0.018, 0.026}), d.sk, {.rows = 6, .cols = 10});
      for (double x : {0.2, 0.27}) cyl(d.m("chalk"), xf({x, Y - hh - 0.0185, -0.05}, {0, 0.3 + x, 90 * DEG}), 0.0048, 0.0048, x > 0.25 ? 0.03 : 0.055, d.sk, 6);
      // chalk marks: strokes in the plane of the board, x to the right of the one who reads it
      const auto stroke = [&](Sink& s, const Line& pts, double w = 0.0034) {
        List<Vec3> on;
        for (const auto& [x, y] : pts) on.emplace_back(-x, y, F);
        sweep(s, on, Girth(0.0008, w), d.sk, {.cols = 4, .caps = true, .up = Vec3(0, 0, -1)});
      };
      Sink& c = d.m("chalk");
      // what was there before: a triangle with its height, a circle, two lines of sums, a line ruled under them
      stroke(c, {{0.28, 1.63}, {0.55, 1.63}, {0.4, 1.82}, {0.28, 1.63}});
      stroke(c, {{0.4, 1.82}, {0.4, 1.63}}, 0.0022);
      Line round;
      for (const auto& [a, b] : circle(0, 0, 0.055, 16)) round.push_back({0.14 + a, 1.72 + b});
      round.push_back({0.195, 1.72});
      stroke(c, round);
      for (const auto& [row, n] : Line{{1.8, 7}, {1.72, 6}})
        for (int i = 0; i < n; i++) {
          const double x = -0.55 + i * 0.072;
          if (i % 3 == 2) {
            stroke(c, {{x - 0.012, row}, {x + 0.012, row}});
            if (i % 2) stroke(c, {{x, row - 0.012}, {x, row + 0.012}});
            else stroke(c, {{x - 0.012, row - 0.011}, {x + 0.012, row - 0.011}});
          } else if (i % 2) stroke(c, {{x - 0.012, row + 0.02}, {x + 0.012, row + 0.02}, {x, row - 0.022}});
          else stroke(c, arc(x, row, 0.018, 60, 380, 9));
        }
      if (d.worn < 2) stroke(c, {{-0.58, 1.655}, {-0.08, 1.665}}, 0.0026);
      // the words: joined hands that rise and fall, each its own
      for (int i = 0; i < 3; i++) {
        const auto& [x, w] = BLACKBOARD.words[i];
        Sink& s = d.part("word" + std::to_string(i + 1))("chalk");
        const int n = 22, tallAt = std::array{3, 13, 8}[i];
        Line word;
        for (int k = 0; k <= n; k++) {
          const double f = double(k) / n, up = abs(k - tallAt) < 1.5 ? 0.034 : 0;
          word.push_back({x - w / 2 + f * w + 0.006 * sin(k * 1.9 + i), line + 0.0155 * sin(k * (1.55 + i * 0.12)) + up});
        }
        stroke(s, word, 0.003);
        if (i == 2) stroke(s, {{x + w / 2 + 0.012, line - 0.014}, {x + w / 2 + 0.018, line - 0.014}}, 0.004);
      }
    },
    .moves = written,
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0}}, {"up", {0, 1, 0}}}; },
  });

  reg({
    .id = "pointer",
    .label = "Pointer",
    .about = "A teacher's stick: a tapered cane with a turned grip in the fist and a rubber tip 78 cm out past the thumb. `Point`, `Conduct`; `Lecture`.",
    .kind = "tool",
    .filed = filed("medieval-modern"),
    .channels = {{"main", {.label = "Cane", .color = "#b98a50", .kind = "plastic"}}, {"grip", {.label = "Grip", .color = "#5a3b24", .kind = "plastic"}}, {"trim", {.label = "Tip & band", .color = "#d8d2c2", .kind = "rubber"}}},
    .grip = "handle",
    .thick = 0.019,
    .build = [](const PropDraw& d) {
      lathe(d.m("grip"), {{0, -0.075}, {0.0085, -0.073}, {0.0105, -0.062}, {0.0085, -0.05}, {0.0098, 0}, {0.0085, 0.048}, {0.0068, 0.055}}, FLAT, d.sk, {.cols = 9});
      rod(d.m("trim"), d.sk, 0.0078, 0.05, 0.057);
      const double end = d.worn >= 3 ? 0.6 : 0.765;
      sweep(d.m("main"), {Vec3(0, 0.05, 0), Vec3(0, 0.4, 0.002), Vec3(0, end, 0)}, [](double f) { return 0.0062 - 0.003 * f; }, d.sk, {.cols = 7, .caps = true});
      if (d.worn < 3) lathe(d.m("trim"), {{0.0036, 0.755}, {0.0048, 0.758}, {0.0046, 0.778}, {0, 0.782}}, FLAT, d.sk, {.cols = 8});
    },
  });

  reg({
    .id = "biocanister",
    .label = "Bio-sample canister",
    .about = "A white steel canister 34 cm high for what must be kept cold, a window in it on three lit tubes, a dial, and a stripe of warning round its foot: hung from the fist by the bar over its lid, to +Z. The light is a mesh of its own (`biocanister_glow`). `CarryHung`.",
    .kind = "load",
    .filed = filed("modern scifi | horror"),
    .channels = {{"main", {.label = "Shell", .color = "#dfe3e4", .kind = "metal"}}, {"dark", {.label = "Lid & rubber", .color = "#2b3034", .kind = "rubber"}}, {"warn", {.label = "Warning", .color = "#e0a52a", .kind = "plastic"}}, {"glow", {.label = "Samples", .color = "#5fe08a", .kind = "glow"}}, {"metal", {.label = "Clamps & bar", .color = "#9aa3aa", .kind = "metal"}}},
    .grip = "handle",
    .thick = 0.024,
    .hangs = true,
    .build = [](const PropDraw& d) {
      const Mat4 at = xf({0, 0, 0.34}, {-90 * DEG, 0, 0});
      const auto put = [&](const V3& p, const V3& r = {0, 0, 0}) { return at * xf(p, r); };
      const double R = 0.082;  // standing: its foot at 0, up
      lathe(d.m("main"), {{0, 0.002}, {R - 0.004, 0.002}, {R, 0.01}, {R, 0.225}, {R - 0.004, 0.232}, {0, 0.232}}, at, d.sk, {.cols = 26});
      lathe(d.m("dark"), {{R - 0.006, 0}, {R + 0.005, 0.002}, {R + 0.005, 0.018}, {R, 0.02}}, at, d.sk, {.cols = 26});
      lathe(d.m("dark"), {{R - 0.004, 0.228}, {R + 0.006, 0.231}, {R + 0.006, 0.252}, {R - 0.012, 0.262}, {0, 0.265}}, at, d.sk, {.cols = 26});
      for (int i = 0; i < 16; i++) {
        const double a = (i / 16.0) * TAU;
        box(d.m(i % 2 ? "warn" : "dark"), put({(R + 0.0008) * cos(a), 0.042, (R + 0.0008) * sin(a)}, {0, -a, 0.0}), {0.002, 0.024, 0.0326}, d.sk);
      }
      // the window, to the side: a dark frame, three tubes lit in it
      box(d.m("dark"), put({-R + 0.004, 0.142, 0}), {0.018, 0.112, 0.084}, d.sk);
      for (double z : {-0.024, 0.0, 0.024}) {
        cyl(d.m("glow"), put({-R - 0.0045, 0.138, z}), 0.0068, 0.0068, 0.076 - (d.worn >= 2 && z > 0 ? 0.04 : 0), d.sk, 9);
        cyl(d.m("metal"), put({-R - 0.0045, 0.184, z}), 0.0076, 0.0076, 0.012, d.sk, 9);
      }
      cyl(d.m("metal"), put({R + 0.002, 0.17, 0}, {0, 0, 90 * DEG}), 0.021, 0.021, 0.009, d.sk, 16);
      cyl(d.m("main"), put({R + 0.0068, 0.17, 0}, {0, 0, 90 * DEG}), 0.0175, 0.0175, 0.002, d.sk, 16);
      box(d.m("warn"), put({R + 0.0085, 0.174, 0.003}, {0.7, 0, 0}), {0.0014, 0.014, 0.0026}, d.sk);
      for (int s : {-1, 1}) {
        box(d.m("metal"), put({0, 0.226, s * (R + 0.007)}), {0.028, 0.052, 0.009}, d.sk);
        sweep(d.m("metal"), through(at, yz({{0.335, s * 0.05}, {0.33, s * 0.058}, {0.256, s * 0.062}})), 0.0062, d.sk, {.cols = 6});
      }
      cyl(d.m("dark"), xf({0, 0, 0}), 0.0118 * d.hand, 0.0118 * d.hand, 0.1, d.sk, 9);
    },
  });
}
}  // namespace fx
