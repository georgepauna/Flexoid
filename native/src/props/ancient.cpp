#include "arms.h"
#include "base.h"
#include "field.h"
#include "house.h"

// What the ancient world has in its hands: the arms of a legion and an arena, a jar in a rope sling, a lyre.

namespace fx {
void bring_props_ancient() {
  using namespace props;

  reg({
    .id = "gladius",
    .label = "Short sword",
    .about = "A short broad stabbing sword: 50 cm of blade out past the thumb with a long point, a wooden guard and a ball pommel, its edges to the grip's +Z and -Z. `Stab` (preferred), `Slash`, `Attack`.",
    .kind = "weapon",
    .filed = filed("ancient mediterranean"),
    .channels = {{"blade", {.label = "Blade", .color = "#c3cace", .kind = "metal"}}, {"hilt", {.label = "Guard & pommel", .color = "#7a5230", .kind = "plastic"}}, {"grip", {.label = "Grip", .color = "#e0d6bd", .kind = "plastic"}}, {"trim", {.label = "Fittings", .color = "#b8923f", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0135 * d.hand;
      // a bone grip cut in four ridges for the fingers, between a ball pommel and a guard like half a ball
      bound(d.m("grip"), d.m("grip"), d.sk, r, -0.075, 0.058, 4);
      ball(d.m("hilt"), xf({0, -0.096, 0}, {0, 0, 0}, {0.024, 0.022, 0.024}), d.sk, {.rows = 5, .cols = 8});
      ball(d.m("trim"), xf({0, -0.119, 0}, {0, 0, 0}, {0.006, 0.005, 0.006}), d.sk, {.rows = 3, .cols = 6});
      ball(d.m("hilt"), xf({0, 0.07, 0}, {0, 0, 0}, {0.022, 0.017, 0.042}), d.sk, {.rows = 4, .cols = 8});
      box(d.m("trim"), xf({0, 0.084, 0}), {0.016, 0.004, 0.074}, d.sk);
      const double tip = d.worn >= 3 ? 0.55 : 0.59;
      cut(d.m("blade"), d.sk, {{-0.031, 0.086}, {0.031, 0.086}, {0.028, 0.24}, {0.03, 0.4}, {0.022, 0.47}, {d.worn >= 3 ? 0.008 : 0, tip}, {-0.022, 0.47}, {-0.03, 0.4}, {-0.028, 0.24}}, 0.0078, {.m = EDGE});
      rod(d.m("blade"), d.sk, 0.0046, 0.088, 0.5, {.r1 = 0.0012, .segs = 6});
    },
  });

  reg({
    .id = "javelin",
    .label = "Heavy javelin",
    .about = "A heavy javelin 2 m long: a wooden shaft held a third of the way up, a thick block where the wood ends and a long thin iron shank with a small barbed head, 1.4 m out past the thumb. `ThrowSpear`, `SpearThrust`, `Stab`.",
    .kind = "weapon",
    .filed = filed("ancient"),
    .channels = {{"handle", {.label = "Shaft", .color = "#8a6b47", .kind = "plastic"}}, {"blade", {.label = "Shank & head", .color = "#8d9499", .kind = "metal"}}, {"trim", {.label = "Shoe & rivets", .color = "#6f767c", .kind = "metal"}}, {"grip", {.label = "Binding", .color = "#4a2f22", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0125 * d.hand;
      rod(d.m("handle"), d.sk, r, -0.6, 0.6, {.segs = 8});
      bound(d.m("grip"), d.m("grip"), d.sk, r + 0.0012, -0.07, 0.5, 2);
      cyl(d.m("trim"), xf({0, -0.63, 0}), 0.004, r + 0.002, 0.07, d.sk, 8);
      // the block the shank is riveted into, wider than the shaft and flat-sided
      box(d.m("handle"), xf({0, 0.68, 0}), {0.034, 0.17, 0.034}, d.sk);
      for (double y : {0.63, 0.72}) ball(d.m("trim"), xf({0, y, 0.018}, {0, 0, 0}, {0.006, 0.006, 0.004}), d.sk, {.rows = 3, .cols = 5});
      // a soft iron shank: it has taken a bend on one that has been thrown and pulled out again
      const double bend = d.worn >= 2 ? 0.03 : 0;
      List<Vec3> pts;
      for (double y : {0.74, 0.95, 1.15, 1.33}) {
        const double i = double(pts.size());
        pts.emplace_back(0, y, bend * (i / 3) * (i / 3));
      }
      sweep(d.m("blade"), pts, [](double f) { return 0.0062 - 0.002 * f; }, d.sk, {.cols = 6, .caps = true});
      collar(d.m("blade"), d.sk, 0.012, 0.765, 0.02);
      cut(d.m("blade"), d.sk, {{0, 1.42}, {0.014, 1.345}, {0.008, 1.34}, {0.004, 1.325}, {-0.004, 1.325}, {-0.008, 1.34}, {-0.014, 1.345}}, 0.008, {.m = xf({0, 0, bend}) * EDGE});
    },
  });

  reg({
    .id = "trident",
    .label = "Trident",
    .about = "A three-pronged fishing spear 1.9 m long on an ash shaft, held a third of the way up, its barbed tines in one plane 1.3 m out past the thumb: a fisherman, a net fighter of the arena, a god of the sea. `SpearThrust` (preferred), `Stab`.",
    .kind = "weapon",
    .filed = filed("ancient medieval-steam"),
    .channels = {{"handle", {.label = "Shaft", .color = "#8a6b47", .kind = "plastic"}}, {"blade", {.label = "Tines", .color = "#a9b0b5", .kind = "metal"}}, {"trim", {.label = "Socket & shoe", .color = "#6f767c", .kind = "metal"}}, {"grip", {.label = "Binding", .color = "#4a2f22", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0125 * d.hand;
      rod(d.m("handle"), d.sk, r, -0.6, 1.0, {.r1 = r * 0.92, .segs = 8});
      Sink& binding = d.m("grip");
      bound(binding, d.m("trim"), d.sk, r + 0.0012, -0.08, 0.56, 2);
      cyl(d.m("trim"), xf({0, -0.63, 0}), 0.004, r + 0.002, 0.07, d.sk, 8);
      cyl(d.m("trim"), xf({0, 1.02, 0}), r + 0.004, r + 0.001, 0.1, d.sk, 8);
      // the cross bar and three tines, each with a barb; the side ones bow out and come back in. One is bent on a battered one
      box(d.m("blade"), xf({0, 1.075, 0}), {0.014, 0.016, 0.15}, d.sk);
      for (int s : {-1, 0, 1}) {
        const double top = s ? 1.27 : 1.31, lean = d.worn >= 3 && s > 0 ? 0.03 : 0;
        const List<Vec3> pts = {{0, 1.075, s * 0.068}, {0, 1.17, s * 0.078 + lean * 0.5}, {0, top, s * 0.066 + lean}};
        sweep(d.m("blade"), pts, [](double f) { return 0.0062 - 0.0028 * f; }, d.sk, {.cols = 6, .caps = true});
        cut(d.m("blade"), d.sk, {{0, top + 0.05}, {0.014, top - 0.015}, {0.005, top - 0.008}, {-0.005, top - 0.008}, {-0.014, top - 0.015}}, 0.006, {.m = xf({0, 0, s * 0.066 + lean}) * EDGE});
      }
    },
  });

  reg({
    .id = "scutum",
    .label = "Tall shield",
    .about = "A tall curved shield of glued planks faced with painted hide, 1.05 m high and 60 cm across, bound in bronze at top and bottom with an iron boss: held by the bar behind the boss, the board before the back of the hand (+Z). `ShieldGuard`, `ShieldBlock`.",
    .kind = "weapon",
    .filed = filed("ancient"),
    .channels = {{"main", {.label = "Face", .color = "#9c2f2a", .kind = "leather"}}, {"paint", {.label = "Painted bands", .color = "#d9b04a", .kind = "plastic"}}, {"trim", {.label = "Binding", .color = "#b8923f", .kind = "metal"}}, {"metal", {.label = "Boss & bar", .color = "#8d9499", .kind = "metal"}}, {"handle", {.label = "Grip", .color = "#4a2f22", .kind = "leather"}}},
    .grip = "handle",
    .thick = 0.027,
    .build = [](const PropDraw& d) {
      const double R = 0.46, HALF = 0.525, T = 0.012, A = 40 * DEG, Z = 0.085 * d.hand;
      // a slice of a cylinder that stands along the fist (+Y), its middle before the knuckles
      const Mat4 at = xf({0, 0, Z + T - R});
      const V2 span = {90 * DEG - A, 90 * DEG + A};
      lathe(d.m("main"), {{R - T, -HALF}, {R, -HALF}, {R, HALF}, {R - T, HALF}}, at, d.sk, {.cols = 14, .arc = span});
      for (int s : {-1, 1}) {
        lathe(d.m("trim"), {{R - T - 0.003, s * HALF - 0.022}, {R + 0.004, s * HALF - 0.022}, {R + 0.004, s * HALF + 0.004}, {R - T - 0.003, s * HALF + 0.004}}, at, d.sk, {.cols = 14, .arc = span});
        // painted bands above and below the boss; the lower one is scraped away on a battered shield
        if (d.worn < 3 || s > 0) lathe(d.m("paint"), {{R + 0.0012, s * 0.3 - 0.035}, {R + 0.0012, s * 0.3 + 0.035}}, at, d.sk, {.cols = 12, .arc = V2{span[0] + 0.06, span[1] - 0.06}});
        const Vec3 edge = Vec3(R * cos(90 * DEG + s * A), 0, R * sin(90 * DEG + s * A)).applyMatrix4(at);
        box(d.m("trim"), xf({edge.x, 0, edge.z - T / 2}, {0, -s * A, 0}), {0.012, 2 * HALF, T + 0.008}, d.sk);
      }
      lathe(d.m("paint"), {{R + 0.0012, -0.2}, {R + 0.0012, 0.2}}, at, d.sk, {.cols = 3, .arc = V2{90 * DEG - 0.05, 90 * DEG + 0.05}});
      // the boss: a plate that follows the curve and a dome over the fist
      lathe(d.m("metal"), {{R + 0.003, -0.11}, {R + 0.003, 0.11}}, at, d.sk, {.cols = 5, .arc = V2{90 * DEG - 0.26, 90 * DEG + 0.26}});
      ball(d.m("metal"), xf({0, 0, Z + T}, {0, 0, 0}, {0.075, 0.075, 0.06}), d.sk, {.rows = 5, .cols = 10});
      bound(d.m("handle"), d.m("metal"), d.sk, 0.0135 * d.hand, -0.06, 0.06, 2);
      for (int s : {-1, 1}) sweep(d.m("metal"), {Vec3(0, s * 0.06, 0), Vec3(0, s * 0.1, Z - 0.004), Vec3(0, s * 0.2, Z - 0.002)}, 0.008, d.sk, {.cols = 5, .caps = true});
    },
  });

  reg({
    .id = "amphora",
    .label = "Slung amphora",
    .about = "A two-handled clay jar with a narrow neck and a pointed foot, carried in a rope sling through its handles: it hangs to +Z, 66 cm from the fist to its foot, 27 cm across the belly. `CarryHung`.",
    .kind = "vessel",
    .filed = filed("ancient medieval"),
    .channels = {{"main", {.label = "Clay", .color = "#b5653a", .kind = "plastic"}}, {"paint", {.label = "Painted band", .color = "#3a2a22", .kind = "plastic"}}, {"trim", {.label = "Rope", .color = "#b59a6a", .kind = "straw"}}, {"handle", {.label = "Stopper", .color = "#6e5a3c", .kind = "plastic"}}},
    .grip = "handle",
    .thick = FistGirth(0.022, 0.028),
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double H = 0.5, DROP = H + 0.16;
      const Mat4 at = hung(DROP);
      lathe(d.m("main"), {{0, 0}, {0.03, 0}, {0.034, 0.02}, {0.07, 0.1}, {0.118, 0.2}, {0.135, 0.28}, {0.12, 0.35}, {0.07, 0.395}, {0.042, 0.42}, {0.04, 0.47}, {0.056, 0.485}, {0.056, 0.5}, {0.034, 0.5}, {0, 0.49}}, at, d.sk, {.cols = 16});
      lathe(d.m("paint"), {{0.1265, 0.225}, {0.1362, 0.275}, {0.1335, 0.3}}, at, d.sk, {.cols = 16});
      if (d.worn < 3) ball(d.m("handle"), at * xf({0, 0.5, 0}, {0, 0, 0}, {0.032, 0.014, 0.032}), d.sk, {.rows = 3, .cols = 8});
      // a handle from the shoulder to the neck on either side, and the sling: through both and up to the fist
      for (int s : {-1, 1}) {
        sweep(d.m("main"), through(at, yz({{0.36, s * 0.105}, {0.42, s * 0.125}, {0.47, s * 0.1}, {0.47, s * 0.045}})), 0.011, d.sk, {.cols = 6, .caps = true});
        const Vec3 eye = Vec3(0, 0.455, s * 0.118).applyMatrix4(at);
        sweep(d.m("trim"), {Vec3(0, s * 0.012, 0.004), Vec3(0, s * 0.07, DROP - H - 0.03), eye}, 0.0042, d.sk, {.cols = 5, .caps = true});
        ball(d.m("trim"), xf({eye.x, eye.y, eye.z}, {0, 0, 0}, {0.008, 0.008, 0.008}), d.sk, {.rows = 3, .cols = 6});
      }
      cyl(d.m("trim"), xf(), 0.011 * d.hand, 0.011 * d.hand, 0.09, d.sk, 8);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.66}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "lyre",
    .label = "Lyre",
    .about = "A lyre of seven strings: a round sound box with two curved arms and a cross bar, 64 cm high, held by the nearer arm with the left hand, its other arm towards the palm (-Z), the strings and the skin of the box to -X, where the right hand plucks them. `Strum`.",
    .kind = "tool",
    .filed = filed("ancient medieval"),
    .channels = {{"main", {.label = "Sound box", .color = "#8a5a30", .kind = "plastic"}}, {"handle", {.label = "Arms & bar", .color = "#c9a86a", .kind = "plastic"}}, {"trim", {.label = "Strings & pegs", .color = "#e6e1d2", .kind = "metal"}}, {"paint", {.label = "Skin face", .color = "#d9c9a0", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double W = 0.24, D = 0.1, r = 0.0115 * d.hand;  // the far arm is W towards the palm; the fist is D up the near arm from where the lyre is in balance
      // the box: a bowl with a stretched skin over it, under the fist
      const Mat4 box0 = xf({0, -0.2 - D, -W / 2}, {0, 0, 90 * DEG});  // the skin and the strings to -X, away from the player
      lathe(d.m("main"), {{0, -0.055}, {0.08, -0.046}, {0.132, -0.016}, {0.145, 0.012}, {0, 0.012}}, box0, d.sk, {.cols = 14});
      lathe(d.m("paint"), {{0, 0.016}, {0.128, 0.016}, {0.145, 0.012}}, box0, d.sk, {.cols = 14});
      // two arms that bow out and come in again to the bar
      for (double z : {0.0, -W}) {
        const double out = z != 0 ? -1 : 1;
        List<Vec3> pts;
        for (double y : {-0.14, -0.05, 0.06, 0.18, 0.3}) {
          const double i = double(pts.size());
          pts.emplace_back(0, y - D, z + out * 0.02 * sin((i / 4) * PI));
        }
        sweep(d.m("handle"), pts, [&](double f) { return (r + 0.002) * (1 - 0.25 * f); }, d.sk, {.cols = 7, .caps = true});
      }
      cyl(d.m("handle"), xf({0, 0.28 - D, -W / 2}, {90 * DEG, 0, 0}), 0.0095, 0.0095, W + 0.08, d.sk, 8);
      // seven strings from the bar to a bridge on the skin; one has gone on a worn one
      box(d.m("handle"), xf({-0.022, -0.21 - D, -W / 2}), {0.008, 0.012, 0.12}, d.sk);
      for (int i = 0; i < 7; i++) {
        if (d.worn >= 2 && i == 4) continue;
        const double z = -W / 2 + (i - 3) * 0.024;
        sweep(d.m("trim"), {Vec3(-0.008, 0.28 - D, z), Vec3(-0.028, -0.21 - D, -W / 2 + (i - 3) * 0.016)}, 0.0013, d.sk, {.cols = 3});
        ball(d.m("trim"), xf({0, 0.292 - D, z}, {0, 0, 0}, {0.0045, 0.007, 0.0045}), d.sk, {.rows = 3, .cols = 5});
      }
    },
  });
}
}  // namespace fx
