#include "base.h"

// Music, games and sport.

namespace fx {
void bring_props_play() {
  using namespace props;

  reg({
    .id = "ball",
    .label = "Ball",
    .about = "A stitched leather ball of 9 cm, held round in the fingers. `Throw`, `Catch`, `Give`.",
    .kind = "toy",
    .channels = {{"main", {.label = "Leather", .color = "#b5673a", .kind = "leather"}}, {"trim", {.label = "Seams", .color = "#e8dcc0", .kind = "felt"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const double R = 0.045;
      const V3 at = {0.02, 0, 0.032}, turns[] = {{0, 0, 0}, {90 * DEG, 0, 0}, {0, 0, 90 * DEG}};
      ball(d.m("main"), xf(at, {0, 0, 0}, R), d.sk, {.rows = 8, .cols = 12});
      // two seams round it, square to each other; one has come away on a ball that is done for
      for (int i = 0; i < 3; i++) lathe(d.m("trim"), {{R + 0.0006, -0.0035}, {R + 0.0022, 0}, {R + 0.0006, 0.0035}}, xf(at, turns[i]), d.sk, {.cols = 14, .arc = arcIf(d.worn >= 3 && i == 2, {0, 0.7 * TAU})});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"middle", {0.02, 0, 0.032}}, {"side", {0.065, 0, 0.032}}}; },
  });

  reg({
    .id = "football",
    .label = "Football",
    .about = "A ball for kicking, 22 cm across, white with dark patches, lying on the open hand as the `ball` does but too big to close the fingers on. `Throw`, `Give`.",
    .kind = "toy",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Ball", .color = "#f1efe8", .kind = "leather"}}, {"trim", {.label = "Patches", .color = "#23262e", .kind = "leather"}}},
    .grip = "item",
    .wide = true,
    .build = [](const PropDraw& d) {
      // (its skin is on the palm: its middle is its own radius out from there; a flat on a ball that has lost its air)
      const double R = 0.11;
      const Mat4 at = xf({0.02, 0, R - 0.012});
      BallOpts skin{.rows = 10, .cols = 14};
      if (d.worn >= 3) skin.warp = [](Vec3& q) { if (q.z < -0.7) q.z = -0.7; };
      ball(d.m("main"), at * xf({0, 0, 0}, {0, 0, 0}, R), d.sk, skin);
      // twelve patches, at the corners of an icosahedron
      const double g = 1.618;
      for (double a : {-1.0, 1.0}) for (double b : {-g, g}) for (const auto& [x, y, z] : List<V3>{{0, a, b}, {a, b, 0}, {b, 0, a}}) {
        const Vec3 n = Vec3(x, y, z).normalize();
        if (d.worn >= 3 && n.z < -0.6) continue;
        const Mat4 turn = Mat4().lookAt(Vec3(), n, Vec3(0.3, 1, 0.2));
        ball(d.m("trim"), at * Mat4().makeTranslation(n.x * R * 0.985, n.y * R * 0.985, n.z * R * 0.985) * turn * xf({0, 0, 0}, {0, 0, 0}, {0.034, 0.034, 0.006}), d.sk, {.rows = 3, .cols = 5});
      }
    },
  });

  reg({
    .id = "flowers",
    .label = "Bunch of flowers",
    .about = "A bunch of flowers tied with a ribbon, its stems across the open hand and the heads out past the fingers as the top of the `apple` is. `Give`, `Take`.",
    .kind = "token",
    .channels = {{"main", {.label = "Flowers", .color = "#d9534a", .kind = "felt"}}, {"paint", {.label = "Second flowers", .color = "#f1d04a", .kind = "felt"}}, {"leaf", {.label = "Stems & leaves", .color = "#5f8a3f", .kind = "felt"}}, {"trim", {.label = "Ribbon", .color = "#e9e6df", .kind = "cloth"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 at = xf({-0.02, 0, 0.028}, {0, 0, -90 * DEG});
      const auto put = [&](const V3& p, const V3& r = {0, 0, 0}, const Size3& s = 1) { return at * xf(p, r, s); };
      // seven stems from one tie, fanning to their heads; fewer, and hanging, when the bunch is old
      const int n = d.worn >= 3 ? 4 : 7;
      for (int i = 0; i < n; i++) {
        const double a = (double(i) / n) * TAU, out = i == 0 ? 0 : 0.045, x = out * cos(a), z = out * sin(a) * 0.7, top = 0.17 - (i % 3) * 0.012, droop = d.worn >= 2 ? 0.03 : 0;
        sweep(d.m("leaf"), through(at, {{x * 0.15, -0.09, z * 0.15}, {x * 0.3, 0.02, z * 0.3}, {x, top - droop, z}}), 0.0028, d.sk, {.cols = 4});
        const Mat4 head = put({x, top - droop, z}, {z * 6, 0, -x * 6});
        ball(d.m(i % 2 ? "paint" : "main"), head * xf({0, 0.006, 0}, {0, 0, 0}, {0.022, 0.011, 0.022}), d.sk, {.rows = 4, .cols = 8});
        ball(d.m(i % 2 ? "main" : "paint"), head * xf({0, 0.014, 0}, {0, 0, 0}, {0.009, 0.007, 0.009}), d.sk, {.rows = 3, .cols = 6});
      }
      for (int s : {-1, 1}) ball(d.m("leaf"), put({s * 0.026, 0.07, 0.004}, {0, 0, -s * 0.5}, {0.012, 0.04, 0.004}), d.sk, {.rows = 4, .cols = 6});
      cyl(d.m("trim"), put({0, 0.0, 0}), 0.0115, 0.0095, 0.02, d.sk, 8);
      for (int s : {-1, 1}) ball(d.m("trim"), put({s * 0.016, 0.0, 0.011}, {0, 0, s * 0.5}, {0.013, 0.007, 0.003}), d.sk, {.rows = 3, .cols = 6});
    },
  });

  reg({
    .id = "giftbox",
    .label = "Gift box",
    .about = "A present: a box 14 cm square and 9 high in coloured paper, a ribbon crossed over it and tied in a bow on the lid, standing on the open hand. `Give`, `Take`.",
    .kind = "token",
    .filed = filed("steam-modern scifi"),
    .channels = {{"main", {.label = "Paper", .color = "#3f7fa8", .kind = "plastic"}}, {"trim", {.label = "Ribbon", .color = "#e3c65a", .kind = "cloth"}}},
    .grip = "item",
    .wide = true,
    .build = [](const PropDraw& d) {
      // (it stands on the palm: the palm's normal is the grip's +Z, the box's top is toward it)
      const double S = 0.14, H = 0.09;
      const Mat4 at = xf({0.01, 0, H / 2 + 0.004});
      box(d.m("main"), at, {S, S, H}, d.sk);
      box(d.m("main"), at * xf({0, 0, H / 2 - 0.012}), {S + 0.006, S + 0.006, 0.026}, d.sk);
      box(d.m("trim"), at, {0.02, S + 0.008, H + 0.003}, d.sk);
      box(d.m("trim"), at, {S + 0.008, 0.02, H + 0.003}, d.sk);
      // the bow: two loops and two tails (pulled undone once it has been handled a lot)
      if (d.worn < 2) for (int s : {-1, 1}) ball(d.m("trim"), at * xf({s * 0.024, 0, H / 2 + 0.012}, {0, s * 0.5, 0}, {0.024, 0.011, 0.012}), d.sk, {.rows = 4, .cols = 8});
      for (int s : {-1, 1}) box(d.m("trim"), at * xf({s * 0.03, s * 0.03, H / 2 + 0.003}, {0, 0, 45 * DEG}), {0.05, 0.014, 0.003}, d.sk);
      ball(d.m("trim"), at * xf({0, 0, H / 2 + 0.01}, {0, 0, 0}, {0.01, 0.01, 0.009}), d.sk, {.rows = 3, .cols = 6});
    },
  });

  reg({
    .id = "dumbbell",
    .label = "Dumbbell",
    .about = "A dumbbell: a short knurled bar in the fist with a six-sided weight at each end, 27 cm over all, along the thumb (+Y). One in each hand: `Curl`.",
    .kind = "tool",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Weights", .color = "#2b2d31", .kind = "rubber"}}, {"metal", {.label = "Bar", .color = "#b4b9be", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      cyl(d.m("metal"), xf({0, 0, 0}), 0.0135, 0.0135, 0.15, d.sk, 8);
      for (int s : {-1, 1}) {
        cyl(d.m("metal"), xf({0, s * 0.071, 0}), 0.019, 0.019, 0.008, d.sk, 8);
        // (a chipped corner on an old one: the head a little out of true)
        cyl(d.m("main"), xf({0, s * 0.105, 0}, {0, s > 0 && d.worn >= 2 ? 0.2 : 0, 0}), 0.046, 0.046, 0.06, d.sk, 6);
        cyl(d.m("main"), xf({0, s * 0.138, 0}), 0.036, 0.036, 0.006, d.sk, 6);
      }
    },
  });

  reg({
    .id = "basketball",
    .label = "Basketball",
    .about = "A ball for the hoop, 24 cm across, pebbled orange with black seams, lying on the open hand as the `football` does (gone soft and flat on one side at `torn`). `Throw`, `Give`.",
    .kind = "toy",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Ball", .color = "#c8642a", .kind = "rubber"}}, {"trim", {.label = "Seams", .color = "#1d1a18", .kind = "rubber"}}},
    .grip = "item",
    .wide = true,
    .build = [](const PropDraw& d) {
      const double R = 0.12;
      const Mat4 at = xf({0.02, 0, R - 0.012});
      const bool flat = d.worn >= 3;
      BallOpts skin{.rows = 10, .cols = 14};
      if (flat) skin.warp = [](Vec3& q) { if (q.z < -0.7) q.z = -0.7; };
      ball(d.m("main"), at * xf({0, 0, 0}, {0, 0, 0}, R), d.sk, skin);
      // the seams: two rings square to each other, and one bowed in towards the middle on each side
      const auto seam = [&](const auto& f) {
        List<Vec3> pts;
        for (int i = 0; i < 20; i++) {
          const V3 p = f((i / 20.0) * PI * 2);
          pts.push_back(Vec3(p[0] * R * 1.004, p[1] * R * 1.004, max(p[2], flat ? -0.7 : -1.0) * R * 1.004).applyMatrix4(at));
        }
        sweep(d.m("trim"), pts, 0.0028, d.sk, {.closed = true, .cols = 4});
      };
      seam([](double a) { return V3{cos(a), sin(a), 0}; });
      seam([](double a) { return V3{0, cos(a), sin(a)}; });
      for (int s : {-1, 1}) seam([&](double a) { return V3{s * 0.56, 0.83 * cos(a), 0.83 * sin(a)}; });
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"middle", {0.02, 0, 0.108}}, {"side", {0.14, 0, 0.108}}}; },
  });

  reg({
    .id = "skipole",
    .label = "Ski pole",
    .about = "A ski pole of 1.2 m by its grip, the point down at -Y: a strap over the fist, a round basket a hand above the point. One in each hand. `Ski`.",
    .kind = "tool",
    .filed = filed("modern scifi"),
    .channels = {{"main", {.label = "Shaft", .color = "#c9ced3", .kind = "metal"}}, {"grip", {.label = "Grip & basket", .color = "#1b1d22", .kind = "rubber"}}, {"strap", {.label = "Strap", .color = "#c2352e"}}},
    .grip = "handle",
    .thick = 0.03,
    .build = [](const PropDraw& d) {
      const double hand = d.hand;
      rod(d.m("grip"), d.sk, 0.0145 * hand, -0.07, 0.055, {.r1 = 0.0165 * hand});
      ball(d.m("grip"), xf({0, 0.058, 0}, {0, 0, 0}, {0.019 * hand, 0.012, 0.019 * hand}), d.sk, {.rows = 5, .cols = 8});
      rod(d.m("main"), d.sk, 0.0052, -1.1, -0.06, {.r1 = 0.0078});
      rod(d.m("main"), d.sk, 0.0024, -1.14, -1.09, {.r1 = 0.005, .segs = 6});
      lathe(d.m("grip"), {{0.006, -0.012}, {0.012, -0.012}, {0.046, -0.004}, {0.049, 0.002}, {0.044, 0.004}, {0.012, 0.006}, {0.006, 0.006}}, xf({0, -1.03, 0}), d.sk, {.cols = 12});
      sweep(d.m("strap"), yz({{0.05, -0.012}, {0.03, -0.05 * hand}, {-0.03, -0.058 * hand}, {-0.07, -0.04 * hand}}), Girth(0.008, 0.0018), d.sk, {.cols = 4, .caps = true, .up = Vec3(1, 0, 0)});
    },
  });
}
}  // namespace fx
