#include "food.h"

// Food, and what it is eaten from.

namespace fx {
void bring_props_food() {
  using namespace props;

  reg({
    .id = "loaf",
    .label = "Loaf of bread",
    .about = "A small round loaf with a cross cut in its crust, 11 cm across: it lies on the open fingers, or is held at its edge and bitten. `Eat`, `Give`.",
    .kind = "food",
    .channels = {{"main", {.label = "Crust", .color = "#b07a3c", .kind = "plastic"}}, {"cut", {.label = "Cuts & crumb", .color = "#e6cf9a", .kind = "felt"}}},
    .grip = "item",
    .wide = true,
    .build = [](const PropDraw& d) {
      // (its flat underside to the palm: thin along the grip's X, as everything that lies on a hand)
      const Mat4 at = xf({0.014, 0, 0.035}, {0, 0, -90 * DEG}, 0.7);
      const auto bitten = [&](Vec3& q) { if (d.worn >= 2 && q.z > 0.045 && q.x > 0) q.z = 0.045 + (q.z - 0.045) * 0.2; };
      lathe(d.m("main"), {{0, -0.012}, {0.062, -0.012}, {0.08, 0.004}, {0.076, 0.03}, {0.05, 0.052}, {0, 0.06}}, at, d.sk, {.cols = 14, .warp = bitten});
      for (int a : {0, 90}) box(d.m("cut"), at * xf({0, 0.054, 0}, {0, a * DEG, 0}), {0.085, 0.012, 0.012}, d.sk);
      if (d.worn >= 2) ball(d.m("cut"), at * xf({0.03, 0.02, 0.046}, {0, 0, 0}, {0.04, 0.026, 0.008}), d.sk, {.rows = 4, .cols = 8});
    },
  });

  reg({
    .id = "apple",
    .label = "Apple",
    .about = "An apple with its stalk and a leaf, held round in the fingers. `Eat`, `Throw`, `Catch`, `Give`, three of them in `Juggle`.",
    .kind = "food",
    .channels = {{"main", {.label = "Skin", .color = "#b8402e", .kind = "plastic"}}, {"trim", {.label = "Stalk", .color = "#4a3524", .kind = "plastic"}}, {"leaf", {.label = "Leaf & bite", .color = "#7d9a45", .kind = "felt"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 at = xf({0.012, 0, 0.03}, {0, 0, -90 * DEG});
      lathe(d.m("main"), {{0, -0.03}, {0.012, -0.034}, {0.03, -0.026}, {0.039, -0.004}, {0.037, 0.016}, {0.024, 0.031}, {0.008, 0.031}, {0, 0.024}}, at, d.sk, {.cols = 12});
      cyl(d.m("trim"), at * xf({0.002, 0.036, 0}, {0, 0, -14 * DEG}), 0.0022, 0.0028, 0.022, d.sk, 5);
      ball(d.m("leaf"), at * xf({0.016, 0.042, 0}, {0, 0, -30 * DEG}, {0.014, 0.003, 0.008}), d.sk, {.rows = 3, .cols = 6});
      // a bite out of it, once it is not new
      if (d.worn >= 2) ball(d.m("leaf"), at * xf({0, 0.004, 0.033}, {0, 0, 0}, {0.017, 0.016, 0.008}), d.sk, {.rows = 4, .cols = 8});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"middle", {0.012, 0, 0.03}}, {"side", {0.051, 0, 0.03}}}; },
  });

  reg({
    .id = "bowl",
    .label = "Bowl",
    .about = "A turned wooden bowl, 15 cm across, held level from under on the open hand, as `Eat` has it at the chest: its foot on the fingers, its mouth to the grip's +Y. What is in it is a mesh of its own (`bowl_food`): hide it for an empty bowl. `Eat`.",
    .kind = "vessel",
    .channels = {{"main", {.label = "Bowl", .color = "#9a6f3f", .kind = "plastic"}}, {"trim", {.label = "Rim", .color = "#6e4a2a", .kind = "plastic"}}, {"food", {.label = "Food", .color = "#c9a45a", .kind = "felt"}}},
    .grip = "item",
    .wide = true,
    .build = [](const PropDraw& d) {
      // (its foot just under the grip point, its middle a little out along the fingers)
      const Mat4 at = xf(BOWL.foot);
      const double R = BOWL.across / 2, H = BOWL.rim;
      lathe(d.m("main"), {{0, 0}, {0.034, 0}, {0.036, 0.006}, {0.058, 0.024}, {R, H}, {R - 0.007, H}, {0.05, 0.03}, {0.03, 0.014}, {0, 0.012}}, at, d.sk, {.cols = 14});
      lathe(d.m("trim"), {{R - 0.008, H - 0.001}, {R - 0.008, H + 0.003}, {R + 0.002, H + 0.003}, {R + 0.002, H - 0.006}}, at, d.sk, {.cols = 14, .arc = arcIf(d.worn >= 3, {0.5, 6.0})});
      lathe(d.m("food"), {{0, H - 0.012}, {0.03, H - 0.014}, {R - 0.016, H - 0.02}}, at, d.sk, {.cols = 10});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", BOWL.foot}, {"up", {0, 1, 0}}}; },
  });

  reg({
    .id = "tankard",
    .label = "Tankard",
    .about = "A wooden tankard of staves with two hoops, held round, its mouth up: 13 cm tall. What is in it is a mesh of its own (`tankard_drink`). `Drink` (preferred).",
    .kind = "vessel",
    .filed = filed("medieval-steam wasteland"),
    .channels = {{"main", {.label = "Staves", .color = "#9a6f3f", .kind = "plastic"}}, {"trim", {.label = "Hoops", .color = "#4a4f55", .kind = "metal"}}, {"drink", {.label = "Drink", .color = "#e8dcc0", .kind = "felt"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double k = min(1.1, max(0.9, d.hand));
      const Mat4 at = xf({0, 0, 0}, {0, 0, 0}, {k, 1, k});
      // staves with a groove between each two, a little wider at the foot
      const auto stave = [](Vec3& q, double a) { if (int(round((a / (2 * PI)) * 20)) % 2 && hyp(q.x, q.z) > 0.03) q.x *= 0.955, q.z *= 0.955; };
      lathe(d.m("main"), {{0, -0.05}, {0.04, -0.05}, {0.036, 0.078}, {0.031, 0.078}, {0.033, -0.04}, {0, -0.04}}, at, d.sk, {.cols = 20, .warp = stave});
      for (double y : {-0.03, 0.05}) sweep(d.m("trim"), ring(y, (0.0395 - 0.03 * (y + 0.05) + 0.001) * k, 12), 0.0036, d.sk, {.closed = true, .cols = 4});
      // a head of froth, gone from one that has stood
      lathe(d.m("drink"), d.worn >= 2 ? Line{{0.0318, 0.05}, {0, 0.05}} : Line{{0.0318, 0.066}, {0.02, 0.076}, {0, 0.079}}, at, d.sk, {.cols = 10});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, -0.05, 0}}, {"up", {0, 1, 0}}, {"mouth", {0, 0.079, 0}}}; },
  });

  reg({
    .id = "waterskin",
    .label = "Waterskin",
    .about = "A leather waterskin with a horn mouth and a stopper on a thong, held by its neck: its mouth 10 cm out past the thumb, its belly under the fist. `Swig` (preferred).",
    .kind = "vessel",
    .filed = filed("prehistoric ancient medieval-steam wasteland"),
    .channels = {{"main", {.label = "Skin", .color = "#7a5230", .kind = "leather"}}, {"trim", {.label = "Seam & thong", .color = "#3f2c20", .kind = "leather"}}, {"mouth", {.label = "Mouth & stopper", .color = "#d8cfae", .kind = "plastic"}}},
    .grip = "handle",
    .thick = FistGirth(0.024, 0.036),
    .build = [](const PropDraw& d) {
      const double n = 0.0155 * min(1.1, max(0.9, d.hand));
      const Mat4 flat = xf({0, 0, 0}, {0, 0, 0}, {0.62, 1, 1});
      // the bag, slack when it is nearly empty: a pear under the fist, flatter across the palm
      const double sag = d.worn >= 2 ? 0.86 : 1;
      lathe(d.m("main"), {{0, -0.235}, {0.04, -0.228}, {0.07 * sag, -0.19}, {0.078 * sag, -0.14}, {0.062, -0.09}, {0.034, -0.055}, {n * 1.25, -0.035}, {n, 0}, {n, 0.055}}, flat, d.sk, {.cols = 12});
      // the seam round its edge, in the plane it is flat in
      sweep(d.m("trim"), yz({{-0.238, 0}, {-0.2, 0.07 * sag}, {-0.14, 0.081 * sag}, {-0.09, 0.065}, {-0.05, 0.036}}), 0.0035, d.sk, {.cols = 4});
      sweep(d.m("trim"), yz({{-0.238, 0}, {-0.2, -0.07 * sag}, {-0.14, -0.081 * sag}, {-0.09, -0.065}, {-0.05, -0.036}}), 0.0035, d.sk, {.cols = 4});
      lathe(d.m("mouth"), {{n * 0.6, 0.05}, {n + 0.002, 0.05}, {n + 0.004, 0.058}, {n + 0.001, 0.1}, {n * 0.6, 0.1}}, xf(), d.sk, {.cols = 8});
      // the stopper, out and hanging by its thong (lost with the worst of them)
      if (d.worn < 3) {
        sweep(d.m("trim"), {Vec3(0, 0.056, -n - 0.003), Vec3(0.004, 0.04, -n - 0.016), Vec3(0.005, 0.02, -n - 0.018)}, 0.0014, d.sk, {.cols = 4});
        lathe(d.m("mouth"), {{0, -0.012}, {0.008, -0.012}, {0.0105, 0.008}, {0, 0.011}}, xf({0.005, 0.008, -n - 0.018}, {0.2, 0, 0.1}), d.sk, {.cols = 6});
      }
    },
  });

  reg({
    .id = "plate",
    .label = "Plate",
    .about = "A plate 21 cm across with a meal on it, held level from under on the open hand as the `bowl` is, its foot at the same place. The food is a mesh of its own (`plate_food`): hide it for a clean plate. `Eat` (preferred).",
    .kind = "vessel",
    .channels = {{"main", {.label = "Plate", .color = "#e2ddd0", .kind = "plastic"}}, {"trim", {.label = "Rim line", .color = "#2f4a6b", .kind = "plastic"}}, {"food", {.label = "Food", .color = "#b5703c", .kind = "felt"}}, {"greens", {.label = "Greens", .color = "#6e8f3c", .kind = "felt"}}},
    .grip = "item",
    .wide = true,
    .build = [](const PropDraw& d) {
      const Mat4 at = xf(BOWL.foot);
      const double R = 0.105;
      const Opt<V2> left = arcIf(d.worn >= 3, {0.45, 6.1});
      lathe(d.m("main"), {{0, 0}, {0.05, 0}, {0.056, 0.004}, {0.075, 0.008}, {R, 0.018}, {R, 0.022}, {0.072, 0.013}, {0.054, 0.009}, {0, 0.009}}, at, d.sk, {.cols = 16, .arc = left});
      lathe(d.m("trim"), {{R - 0.014, 0.0185}, {R - 0.008, 0.0205}}, at, d.sk, {.cols = 16, .arc = left});
      // a cut of something, and greens beside it
      ball(d.m("food"), at * xf({-0.012, 0.018, 0.008}, {0, 0.4, 0}, {0.036, 0.012, 0.026}), d.sk, {.rows = 4, .cols = 8});
      for (const auto& [x, z] : Line{{0.03, -0.02}, {0.038, 0.004}, {0.022, 0.026}}) ball(d.m("greens"), at * xf({x, 0.015, z}, {0, x * 40, 0}, {0.013, 0.007, 0.01}), d.sk, {.rows = 3, .cols = 6});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", BOWL.foot}, {"up", {0, 1, 0}}}; },
  });

  reg({
    .id = "goblet",
    .label = "Goblet",
    .about = "A metal goblet: a deep cup on a stem and a wide foot, held round its cup as the `cup` is, its mouth up at the same height. `Drink`, `OfferCup`.",
    .kind = "vessel",
    .filed = filed("ancient medieval-sail"),
    .channels = {{"main", {.label = "Goblet", .color = "#c9a44a", .kind = "metal"}}, {"rim", {.label = "Bands", .color = "#8f6f24", .kind = "metal"}}, {"drink", {.label = "Drink", .color = "#6b1f2a", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double k = clamp(d.hand, 0.88, 1.1);
      const Mat4 at = xf({0, 0, 0}, {0, 0, 0}, {k, 1, k});
      lathe(d.m("main"), {{0, -0.12}, {0.036, -0.12}, {0.034, -0.112}, {0.01, -0.1}, {0.008, -0.06}, {0.014, -0.052}, {0.027, -0.04}, {0.034, 0}, {0.0365, 0.056}, {0.034, 0.056}, {0.031, -0.03}, {0, -0.036}}, at, d.sk, {.cols = 12, .warp = warpIf(d.worn >= 3, [](Vec3& q, double a) { q.x *= 1 - 0.12 * max(0.0, cos(a - 1)) * (q.y > 0 ? 1 : 0); })});
      sweep(d.m("rim"), ring(0.057, 0.0355 * k, 12), 0.0026, d.sk, {.closed = true, .cols = 5});
      sweep(d.m("rim"), ring(-0.078, 0.011 * k, 8), 0.0045, d.sk, {.closed = true, .cols = 5});
      lathe(d.m("drink"), {{0.0318, 0.034}, {0, 0.034}}, at, d.sk, {.cols = 12});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, -0.12, 0}}, {"up", {0, 1, 0}}, {"mouth", {0, 0.057, 0}}}; },
  });

  reg({
    .id = "drinkinghorn",
    .label = "Drinking horn",
    .about = "A horn to drink from, held round below its mouth, the mouth up and the point curving away under the hand: a metal rim, a band and a cap on the tip. What is in it is a mesh of its own (`drinkinghorn_drink`). `Drink`.",
    .kind = "vessel",
    .filed = filed("prehistoric ancient medieval"),
    .channels = {{"main", {.label = "Horn", .color = "#cdbf9c", .kind = "plastic"}}, {"trim", {.label = "Rim, band & tip", .color = "#b8923f", .kind = "metal"}}, {"drink", {.label = "Drink", .color = "#c9973a", .kind = "felt"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double k = clamp(d.hand, 0.9, 1.1);
      // the horn: straight through the fist, then down and forward in a curve to its point
      const List<Vec3> line = yz({{0.079, 0}, {0.02, 0}, {-0.04, 0}, {-0.1, 0.012}, {-0.155, 0.045}, {-0.195, 0.1}, {-0.21, 0.165}});
      sweep(d.m("main"), line, [&](double f) { return 0.036 * k * (1 - 0.86 * pow(f, 1.3)); }, d.sk, {.cols = 10});
      sweep(d.m("trim"), ring(0.079, 0.0372 * k, 12), 0.0032, d.sk, {.closed = true, .cols = 4});
      if (d.worn < 3) sweep(d.m("trim"), {Vec3(0, -0.118, 0.02), Vec3(0, -0.132, 0.03)}, 0.0205 * k, d.sk, {.cols = 10});
      sweep(d.m("trim"), {line.begin() + 5, line.end()}, [](double f) { return 0.0105 * (1 - 0.7 * f); }, d.sk, {.cols = 6, .caps = true});
      if (d.worn < 2) lathe(d.m("drink"), {{0.0335 * k, 0.07}, {0, 0.07}}, xf({0, 0, 0}), d.sk, {.cols = 10});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0.0, -0.21, 0.08}}, {"up", {0, 1, 0}}, {"mouth", {0, 0.079, 0}}}; },
  });

  reg({
    .id = "jug",
    .label = "Jug",
    .about = "An earthenware jug with a pinched lip, 20 cm tall, by the handle at its back: upright in the fist, its belly out along the knuckles (+Z), the lip 19 cm from the fist and 8.5 cm over it. What is in it is a mesh of its own (`jug_drink`). `PourJug`.",
    .kind = "vessel",
    .channels = {{"main", {.label = "Glazed clay", .color = "#a8623a", .kind = "plastic"}}, {"trim", {.label = "Slip bands", .color = "#e6d6b0", .kind = "plastic"}}, {"drink", {.label = "What is in it", .color = "#7fa6bf", .kind = "plastic"}}},
    .grip = "handle",
    .thick = FistGirth(0.016, 0.023),
    .build = [](const PropDraw& d) {
      const Mat4 at = xf({0, -JUG.foot, 0.105});
      // the lip pinched out to the front; a chip out of the rim of a torn one
      const auto lip = [&](Vec3& q, double a) {
        const double up = clamp((q.y - 0.165) / 0.04, 0, 1);
        q.z += 0.032 * up * pow(max(0.0, sin(a)), 8);
        if (d.worn >= 3 && q.y > 0.19 && cos(a - 3.6) > 0.9) q.y -= 0.014;
      };
      lathe(d.m("main"), {{0, 0}, {0.05, 0}, {0.056, 0.012}, {0.074, 0.05}, {0.078, 0.085}, {0.068, 0.125}, {0.048, 0.158}, {0.045, 0.178}, {0.054, 0.205}, {0.049, 0.205}, {0.041, 0.178}, {0.043, 0.16}, {0, 0.15}}, at, d.sk, {.cols = 16, .warp = lip});
      lathe(d.m("trim"), {{0.0769, 0.062}, {0.0795, 0.085}, {0.0745, 0.105}}, at, d.sk, {.cols = 16});
      List<Vec3> mouth = ring(0.203, 0.0525, 14);
      for (Vec3& p : mouth) lip(p, atan2(p.z, p.x)), p.applyMatrix4(at);
      sweep(d.m("trim"), mouth, 0.0034, d.sk, {.closed = true, .cols = 4});
      const double full = d.worn >= 2 ? 0.15 : 0.172;
      lathe(d.m("drink"), {{0.042, full}, {0, full}}, at, d.sk, {.cols = 10});
      // the handle: out of the neck, down through the fist, back into the belly
      sweep(d.m("main"), yz({{0.068, 0.058}, {0.074, 0.02}, {0.05, 0}, {-0.04, 0}, {-0.07, 0.012}, {-0.078, 0.036}}), [&](double f) { return Girth(0.008, (0.0105 + 0.003 * sin(f * PI)) * d.hand); }, d.sk, {.cols = 6, .caps = true, .up = Vec3(1, 0, 0)});
    },
    // what it stands on, the way that is up, and its lip: where the water leaves it
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, -JUG.foot, 0.105}}, {"up", {0, 1, 0}}, {"spout", {0, JUG.above, JUG.ahead}}}; },
  });

  reg({
    .id = "wineglass",
    .label = "Wine glass",
    .about = "A stemmed glass with wine in it, held round its bowl as the `cup` is, its mouth up at the same height, the stem and a round foot under the hand. What is in it is a mesh of its own (`wineglass_drink`). `Drink`, `OfferCup`.",
    .kind = "vessel",
    .filed = filed("sail-modern scifi"),
    .channels = {{"main", {.label = "Glass", .color = "#d6e6e6", .kind = "glass", .opacity = 0.4}}, {"drink", {.label = "Wine", .color = "#6b1f2a", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double k = clamp(d.hand, 0.88, 1.1), full = d.worn >= 2 ? 0.012 : 0.024;
      const Mat4 at = xf({0, 0, 0}, {0, 0, 0}, {k, 1, k});
      // foot, stem, and a bowl that closes a little to its mouth (a chip out of the rim of a torn one)
      lathe(d.m("main"), {{0, -0.12}, {0.034, -0.12}, {0.03, -0.115}, {0.005, -0.108}, {0.0045, -0.05}, {0.012, -0.04}, {0.03, -0.02}, {0.038, 0.01}, {0.0345, 0.057}, {0.033, 0.057}, {0.036, 0.01}, {0.028, -0.018}, {0, -0.034}}, at, d.sk, {.cols = 12, .warp = warpIf(d.worn >= 3, [](Vec3& q, double a) { if (q.y > 0.04 && cos(a - 1) > 0.8) q.y -= 0.012; })});
      lathe(d.m("drink"), {{0, -0.03}, {0.027, -0.016}, {0.0345, 0.008}, {0.035, full}, {0, full}}, at, d.sk, {.cols = 12});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, -0.12, 0}}, {"up", {0, 1, 0}}, {"mouth", {0, 0.057, 0}}}; },
  });

  reg({
    .id = "tincan",
    .label = "Tin can",
    .about = "An opened tin held round as the `cup` is, its rim at the height of the cup's mouth: ribbed, a paper label round it, the lid cut and bent back (the label gone and a dent in it when old). Soup by a fire, water in a ruin. `Drink`.",
    .kind = "vessel",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Tin", .color = "#aeb3b6", .kind = "metal"}}, {"trim", {.label = "Label", .color = "#b5462f"}}, {"fill", {.label = "What is in it", .color = "#7a4a26"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double k = clamp(d.hand, 0.88, 1.1), R = 0.034;
      const Mat4 at = xf({0, 0, 0}, {0, 0, 0}, {k, 1, k});
      const Warp dent = warpIf(d.worn >= 2, [](Vec3& q, double a) { q.x *= 1 - 0.14 * max(0.0, cos(a - 0.6)) * (q.y > -0.03 && q.y < 0.03 ? 1 : 0.2); });
      Line prof = {{0, -0.058}, {R, -0.058}, {R + 0.0012, -0.055}, {R, -0.052}};
      for (double y : {-0.04, -0.03, 0.02, 0.03}) prof.insert(prof.end(), {{R, y - 0.004}, {R + 0.001, y}, {R, y + 0.004}});
      prof.insert(prof.end(), {{R, 0.042}, {R + 0.0012, 0.045}, {R, 0.048}, {R - 0.002, 0.048}, {R - 0.002, 0.036}, {0, 0.036}});
      lathe(d.m("main"), prof, at, d.sk, {.cols = 14, .warp = dent});
      if (d.worn < 2) lathe(d.m("trim"), {{R + 0.0006, -0.024}, {R + 0.0014, -0.023}, {R + 0.0014, 0.013}, {R + 0.0006, 0.014}}, at, d.sk, {.cols = 14});
      lathe(d.m("fill"), {{R - 0.003, 0.0365}, {0, 0.0375}}, at, d.sk, {.cols = 10});
      // the lid, cut round and bent up on what is left of it
      cyl(d.m("main"), xf({0, 0.062, -(R - 0.004) * k}, {-72 * DEG, 0, 0}, {k, 1, 1}), R - 0.004, R - 0.004, 0.0012, d.sk, 12);
    },
  });

  reg({
    .id = "papercup",
    .label = "Paper cup",
    .about = "A paper cup of coffee with a lid and a card sleeve, held round as the `cup` is, the sip hole of its lid up at the height of the cup's mouth. `Drink`.",
    .kind = "vessel",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Cup", .color = "#f1ede2"}}, {"trim", {.label = "Sleeve", .color = "#a8794a"}}, {"lid", {.label = "Lid", .color = "#2b2e33", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double k = clamp(d.hand, 0.88, 1.1);
      const Mat4 at = xf({0, 0, 0}, {0, 0, 0}, {k, 1, k});
      // (a torn one has been squeezed in on one side)
      const Warp crush = warpIf(d.worn >= 3, [](Vec3& q, double a) { q.x *= 1 - 0.16 * max(0.0, cos(a - 0.6)) * (q.y > -0.02 ? 1 : 0.3); });
      lathe(d.m("main"), {{0, -0.055}, {0.027, -0.055}, {0.0365, 0.046}, {0, 0.046}}, at, d.sk, {.cols = 12, .warp = crush});
      lathe(d.m("trim"), {{0.0308, -0.026}, {0.0318, -0.026}, {0.0358, 0.022}, {0.0348, 0.022}}, at, d.sk, {.cols = 12, .warp = crush});
      if (d.worn < 2) lathe(d.m("lid"), {{0.0385, 0.044}, {0.0385, 0.05}, {0.034, 0.054}, {0.032, 0.058}, {0, 0.056}}, at, d.sk, {.cols = 12});
      else lathe(d.m("lid"), {{0.034, 0.04}, {0, 0.04}}, at, d.sk, {.cols = 12});
      if (d.worn < 2) box(d.m("main"), xf({0, 0.0575, 0.024 * k}), {0.012, 0.002, 0.006}, d.sk);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, -0.055, 0}}, {"up", {0, 1, 0}}, {"mouth", {0, 0.057, 0}}}; },
  });

  reg({
    .id = "hipflask",
    .label = "Hip flask",
    .about = "A flat metal flask curved to the hip, in the fist as the `bottle`'s neck is: its screw cap off and hanging by a chain, its mouth 10 cm out past the thumb. `Swig`.",
    .kind = "vessel",
    .filed = filed("steam-modern wasteland"),
    .channels = {{"main", {.label = "Flask", .color = "#aab2b8", .kind = "metal"}}, {"trim", {.label = "Band & cap", .color = "#4a3020", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      // flat to the palm, as broad as the fist is high; a dent in one that has been dropped
      const Mat4 flat = xf({0.006, 0, 0}, {0, 0, 0}, {0.3, 1, 1});
      const Warp dent = warpIf(d.worn >= 2, [](Vec3& q, double a) { if (q.y < -0.01 && q.y > -0.05 && cos(a - 0.4) > 0.6) q.x *= 0.86, q.z *= 0.86; });
      lathe(d.m("main"), {{0, -0.066}, {0.036, -0.066}, {0.043, -0.058}, {0.044, 0.04}, {0.036, 0.056}, {0.014, 0.066}, {0, 0.066}}, flat, d.sk, {.cols = 14, .warp = dent});
      lathe(d.m("trim"), {{0.0445, -0.03}, {0.0455, -0.03}, {0.0455, 0.02}, {0.0445, 0.02}}, flat, d.sk, {.cols = 14});
      cyl(d.m("main"), xf({0.006, 0.082, 0}), 0.0085, 0.0085, 0.036, d.sk, 8);
      // the cap, hanging from its chain down the back
      sweep(d.m("main"), {Vec3(0.006, 0.07, -0.012), Vec3(0.008, 0.05, -0.04), Vec3(0.008, 0.02, -0.05)}, 0.0016, d.sk, {.cols = 4});
      cyl(d.m("trim"), xf({0.008, 0.01, -0.05}), 0.011, 0.011, 0.016, d.sk, 8);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0.006, -0.066, 0}}, {"up", {0, 1, 0}}, {"mouth", {0.006, 0.1, 0}}}; },
  });

  reg({
    .id = "ladle",
    .label = "Ladle",
    .about = "An iron ladle: a flat handle with a hook at its end in the fist, a deep round bowl where the `spoon` has its own, 23 cm from the fist, open toward the hand that holds it. `Stir`, `Eat`.",
    .kind = "tool",
    .channels = {{"main", {.label = "Iron", .color = "#4d5257", .kind = "metal"}}, {"trim", {.label = "Rivet & hook", .color = "#8f979c", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      rod(d.m("main"), d.sk, 0.008 * d.hand, -0.075, 0.2, {.flat = 0.5});
      sweep(d.m("trim"), yz({{-0.075, 0}, {-0.092, 0.004}, {-0.094, 0.02}, {-0.08, 0.026}}), 0.0038, d.sk, {.cols = 5, .caps = true});
      // the bowl: riveted to the end of the handle, standing off it to +Z (dented once it has seen work)
      lathe(d.m("main"), {{0, 0}, {0.018, 0.003}, {0.031, 0.014}, {0.036, 0.034}, {0.0335, 0.034}, {0.029, 0.016}, {0, 0.007}}, xf({0, 0.248, 0.03}, {PI, 0, 0}), d.sk, {.cols = 12, .warp = warpIf(d.worn >= 2, [](Vec3& q, double a) { q.x *= 1 - 0.14 * max(0.0, cos(a - 2)); })});
      cyl(d.m("trim"), xf({0, 0.205, 0.004}, {90 * DEG, 0, 0}), 0.0045, 0.0045, 0.008, d.sk, 6);
    },
  });

  reg({
    .id = "drumstick",
    .label = "Meat on the bone",
    .about = "A roast leg of fowl by the knuckle of its bone: the meat out past the thumb, thickest 15 cm from the fist, where a mouth takes it (a bite out of it once it is not new, the bone bare at `torn`). `Eat` (preferred).",
    .kind = "food",
    .channels = {{"main", {.label = "Roast skin", .color = "#a8622e", .kind = "plastic"}}, {"trim", {.label = "Bone", .color = "#e9e0c6", .kind = "plastic"}}, {"bite", {.label = "Meat", .color = "#d9b48a", .kind = "felt"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      rod(d.m("trim"), d.sk, 0.0075 * d.hand, -0.05, d.worn >= 3 ? 0.2 : 0.09);
      for (int s : {-1, 1}) ball(d.m("trim"), xf({s * 0.007, -0.055, 0}, {0, 0, 0}, 0.0105), d.sk, {.rows = 4, .cols = 8});
      if (d.worn >= 3) {
        ball(d.m("main"), xf({0, 0.09, 0}, {0, 0, 0}, {0.016, 0.022, 0.014}), d.sk, {.rows = 4, .cols = 8});
        ball(d.m("bite"), xf({0.004, 0.2, 0}, {0, 0, 0}, {0.011, 0.008, 0.011}), d.sk, {.rows = 4, .cols = 8});
        return;
      }
      List<Vec3> leg;
      for (double y : {0.07, 0.1, 0.15, 0.2, 0.235, 0.25}) leg.emplace_back(0, y, 0.006 * sin((y - 0.07) * 14));
      sweep(d.m("main"), leg, [](double f) { return 0.012 + 0.03 * sin(min(1.0, f * 1.35) * PI * 0.62); }, d.sk, {.cols = 9, .caps = true});
      ball(d.m("bite"), d.worn >= 2 ? xf({0.02, 0.2, 0.022}, {0, 0, 0}, {0.02, 0.026, 0.016}) : xf({0, 0.253, 0.004}, {0, 0, 0}, {0.012, 0.006, 0.012}), d.sk, {.rows = 4, .cols = 8});
    },
  });

  reg({
    .id = "fork",
    .label = "Fork",
    .about = "A table fork of four tines, held as the `spoon` is: the handle in the fist, the tines 23 cm out past the thumb, where a mouth takes what is on them (one tine bent on a fork that is torn). `Eat`.",
    .kind = "food",
    .channels = {{"main", {.label = "Metal", .color = "#b9bec4", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      rod(d.m("main"), d.sk, 0.0065 * d.hand, -0.07, 0.2, {.r1 = 0.0042, .flat = 0.6});
      box(d.m("main"), xf({0, 0.208, 0.002}), {0.024, 0.02, 0.003}, d.sk);
      for (int i = 0; i < 4; i++) box(d.m("main"), xf({(i - 1.5) * 0.0064, 0.236, 0.003}, {d.worn >= 3 && i == 0 ? -0.5 : -0.12, 0, 0}), {0.003, 0.04, 0.0026}, d.sk);
    },
  });

  reg({
    .id = "fryingpan",
    .label = "Frying pan",
    .about = "A black iron frying pan by its long handle: the pan out past the thumb, its middle 23 cm from the fist and open to the grip's -Z (up, in a fist held knuckles up), an egg in it while it is new. `Attack`.",
    .kind = "tool",
    .channels = {{"main", {.label = "Iron", .color = "#2b2d30", .kind = "metal"}}, {"handle", {.label = "Handle", .color = "#5a3d28", .kind = "plastic"}}, {"white", {.label = "Egg white", .color = "#f1efe6", .kind = "plastic"}}, {"yolk", {.label = "Yolk", .color = "#e8a52a", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      rod(d.m("handle"), d.sk, 0.012 * d.hand, -0.08, 0.05, {.flat = 0.8});
      rod(d.m("main"), d.sk, 0.007, 0.05, 0.125, {.flat = 1.6});
      const Mat4 at = xf({0, 0.23, 0.012}, {-90 * DEG, 0, 0});
      // the dish: its floor, its sloped wall and the thickness of its rim (knocked out of round when it is done for)
      lathe(d.m("main"), {{0, 0}, {0.092, 0}, {0.112, 0.034}, {0.107, 0.035}, {0.089, 0.006}, {0, 0.006}}, at, d.sk, {.cols = 16, .warp = warpIf(d.worn >= 3, [](Vec3& q, double a) { q.x *= 1 - 0.1 * max(0.0, cos(a - 1)); })});
      lathe(d.m(d.worn >= 2 ? "main" : "white"), {{0, 0.006}, {0.046, 0.0065}, {0.05, 0.008}, {0.044, 0.0105}, {0, 0.011}}, at * xf({0.012, 0, -0.008}, {0, 0, 0}, {1.15, 1, 0.9}), d.sk, {.cols = 10, .warp = [](Vec3& q, double a) { q.x *= 1 + 0.16 * sin(3 * a); }});
      ball(d.m(d.worn >= 2 ? "main" : "yolk"), at * xf({0.02, 0.011, -0.004}, {0, 0, 0}, {0.017, 0.007, 0.017}), d.sk, {.rows = 4, .cols = 8});
      if (d.worn >= 2) {
        // an empty pan, scraped: the egg is eaten, and the two channels keep a crumb each
        ball(d.m("white"), at * xf({0.05, 0.007, 0.03}, {0, 0, 0}, {0.008, 0.002, 0.006}), d.sk, {.rows = 2, .cols = 5});
        ball(d.m("yolk"), at * xf({-0.03, 0.007, -0.04}, {0, 0, 0}, {0.005, 0.002, 0.005}), d.sk, {.rows = 2, .cols = 5});
      }
    },
  });

  reg({
    .id = "rollingpin",
    .label = "Rolling pin",
    .about = "A wooden rolling pin by one of its handles: 26 cm of roller out past the thumb and the other handle beyond it, floured at the middle. `Attack`.",
    .kind = "tool",
    .channels = {{"main", {.label = "Wood", .color = "#c9a36b", .kind = "plastic"}}, {"flour", {.label = "Flour", .color = "#f1ece0", .kind = "felt"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.012 * d.hand;
      for (double y : {-0.01, 0.42}) {
        rod(d.m("main"), d.sk, r, y - 0.05, y + 0.05);
        ball(d.m("main"), xf({0, y + (y < 0.2 ? -0.05 : 0.05), 0}, {0, 0, 0}, {r * 1.15, 0.008, r * 1.15}), d.sk, {.rows = 3, .cols = 8});
      }
      lathe(d.m("main"), {{0, 0.07}, {0.028, 0.072}, {0.031, 0.085}, {0.031, 0.325}, {0.028, 0.338}, {0, 0.34}}, xf({0, 0, 0}), d.sk, {.cols = 12});
      // the flour: a dusting round the middle, thinner as the pin is used
      lathe(d.m("flour"), {{0.0312, d.worn >= 2 ? 0.17 : 0.13}, {0.0318, 0.2}, {0.0312, d.worn >= 2 ? 0.23 : 0.28}}, xf({0, 0, 0}), d.sk, {.cols = 12, .arc = V2{20 * DEG, (d.worn >= 3 ? 120 : 250) * DEG}});
    },
  });

  reg({
    .id = "sandwich",
    .label = "Filled roll",
    .about = "A long bread roll cut and filled, held in the fist by its end: leaves and a slice of cheese showing along its sides, the bitten end out past the thumb (a bite out of it once it is not new). `Eat`.",
    .kind = "food",
    .filed = filed("steam-modern scifi wasteland"),
    .channels = {{"main", {.label = "Crust", .color = "#c98f4a", .kind = "plastic"}}, {"leaf", {.label = "Leaves", .color = "#7d9a45", .kind = "felt"}}, {"cheese", {.label = "Cheese", .color = "#e8c25a", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double top = d.worn >= 3 ? 0.07 : d.worn >= 2 ? 0.105 : 0.14;
      // two halves of the roll with the filling between them, standing out past the crust on both sides
      for (int s : {-1, 1}) lathe(d.m("main"), {{0, -0.06}, {0.022, -0.052}, {0.031, -0.02}, {0.032, top - 0.05}, {0.024, top - 0.012}, {0, top}}, xf({s * 0.008, 0, 0}, {0, 0, 0}, {0.55, 1, 1.05}), d.sk, {.cols = 10, .arc = s > 0 ? V2{-90 * DEG, 90 * DEG} : V2{90 * DEG, 270 * DEG}});
      box(d.m("cheese"), xf({0.002, (top - 0.06) / 2, 0}), {0.004, top + 0.035, 0.072}, d.sk);
      for (int i = 0; i < 4; i++) {
        const double y = -0.04 + ((top + 0.01) * i) / 3.4;
        if (y > top - 0.03) continue;
        ball(d.m("leaf"), xf({-0.003, y, i % 2 ? 0.03 : -0.03}, {0.3 * sin(i * 2.2), 0, 0}, {0.0035, 0.024, 0.016}), d.sk, {.rows = 3, .cols = 6});
      }
      ball(d.m("leaf"), xf({-0.003, top - 0.03, 0}, {0, 0, 0}, {0.0035, 0.02, 0.034}), d.sk, {.rows = 3, .cols = 6});
    },
  });

  reg({
    .id = "fish",
    .label = "Fish",
    .about = "A fresh fish the length of a forearm, held by the tail: its head out past the thumb, its back to the grip's +Z, a silver belly and a dark eye (the belly slit once it has been cleaned). `Examine`.",
    .kind = "food",
    .channels = {{"main", {.label = "Back", .color = "#5f7a86", .kind = "plastic"}}, {"belly", {.label = "Belly", .color = "#cfd6d4", .kind = "metal"}}, {"fin", {.label = "Fins", .color = "#3f5560", .kind = "plastic"}}, {"eye", {.label = "Eye", .color = "#17181a", .kind = "glass"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const Line body = {{0, 0.03}, {0.011, 0.045}, {0.024, 0.1}, {0.036, 0.18}, {0.038, 0.23}, {0.03, 0.29}, {0.016, 0.325}, {0, 0.335}};
      const Mat4 flat = xf({0, 0, 0}, {0, 0, 0}, {0.42, 1, 1});
      // the back half and the belly half meet along the side
      lathe(d.m("main"), body, flat, d.sk, {.cols = 8, .arc = V2{0, 180 * DEG}});
      lathe(d.m("belly"), body, flat, d.sk, {.cols = 8, .arc = V2{180 * DEG, 360 * DEG}});
      // the tail the fist is on, the fin on the back and the two under the throat
      cut(d.m("fin"), d.sk, {{0, 0.05}, {0.045, -0.055}, {0.012, -0.035}, {0, -0.045}, {-0.012, -0.035}, {-0.045, -0.055}}, 0.004, {.m = EDGE});
      cut(d.m("fin"), d.sk, {{0.03, 0.15}, {0.062, 0.17}, {0.058, 0.215}, {0.034, 0.235}}, 0.003, {.m = EDGE});
      cut(d.m("fin"), d.sk, {{-0.03, 0.2}, {-0.055, 0.19}, {-0.036, 0.235}}, 0.003, {.m = EDGE});
      for (int s : {-1, 1}) ball(d.m("eye"), xf({s * 0.0105, 0.295, 0.008}, {0, 0, 0}, {0.003, 0.006, 0.006}), d.sk, {.rows = 3, .cols = 6});
      if (d.worn >= 2) box(d.m("fin"), xf({0, 0.17, -0.036}), {0.004, 0.11, 0.004}, d.sk);
    },
  });

  reg({
    .id = "mortar",
    .label = "Mortar",
    .about = "A stone mortar, 11 cm across and 8 cm high, thick in the wall and standing on a foot, held level from under on the open hand as a bowl is. What is being ground lies in the bottom of it, a mesh of its own (`mortar_food`). With the `pestle`: `Grind`.",
    .kind = "vessel",
    .channels = {{"main", {.label = "Stone", .color = "#a3a39b", .kind = "plastic"}}, {"trim", {.label = "Rim", .color = "#85857e", .kind = "plastic"}}, {"food", {.label = "What is ground", .color = "#6a7a3a", .kind = "felt"}}},
    .grip = "item",
    .wide = true,
    .build = [](const PropDraw& d) {
      const Mat4 at = xf(BOWL.foot);
      const double R = MORTAR.across / 2, H = MORTAR.rim;
      lathe(d.m("main"), {{0, 0}, {0.036, 0}, {0.04, 0.007}, {0.035, 0.016}, {0.048, 0.04}, {R, H}, {R - 0.013, H}, {0.034, 0.045}, {0.02, MORTAR.floor}, {0, MORTAR.floor - 0.002}}, at, d.sk, {.cols = 14});
      lathe(d.m("trim"), {{R - 0.014, H - 0.001}, {R - 0.014, H + 0.003}, {R + 0.002, H + 0.003}, {R + 0.002, H - 0.008}}, at, d.sk, {.cols = 14, .arc = arcIf(d.worn >= 3, {0.5, 6.0})});
      lathe(d.m("food"), {{0, MORTAR.floor + 0.004}, {0.016, MORTAR.floor + 0.003}, {0.026, MORTAR.floor + 0.008}}, at, d.sk, {.cols = 10});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", BOWL.foot}, {"up", {0, 1, 0}}}; },
  });

  reg({
    .id = "pestle",
    .label = "Pestle",
    .about = "A stone pestle 17 cm long: the fist round its thinner end, the heavy rounded end 11 cm down past the little finger (-Y), where it goes into the `mortar`. `Grind`.",
    .kind = "tool",
    .channels = {{"main", {.label = "Stone", .color = "#8f8f88", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double k = clamp(d.hand, 0.9, 1.1);
      lathe(d.m("main"), {{0, -PESTLE}, {0.012, -PESTLE + 0.004}, {0.018, -PESTLE + 0.018}, {0.017, -0.075}, {0.012 * k, -0.045}, {0.0115 * k, 0.04}, {0.0135, 0.05}, {0.009, 0.058}, {0, 0.06}}, xf({0, 0, 0}), d.sk, {.cols = 10});
    },
  });
}
}  // namespace fx
