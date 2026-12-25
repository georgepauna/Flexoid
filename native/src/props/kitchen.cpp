#include "kitchen.h"

#include "food.h"
#include "house.h"

// The kitchen and the table, further on: what is cooked with, carried to work or on a march, and set before a guest.

namespace fx {
void bring_props_kitchen() {
  using namespace props;

  reg({
    .id = "cheese",
    .label = "Wedge of cheese",
    .about = "A wedge cut from a round cheese, 11 cm from its point to its rind, holes in the cut face, lying on the open hand (nibbled at the point once it is not new). `Give`, `Take`.",
    .kind = "food",
    .channels = {{"main", {.label = "Cheese", .color = "#e6b84a", .kind = "plastic"}}, {"trim", {.label = "Rind", .color = "#b3662c", .kind = "plastic"}}, {"hole", {.label = "Holes", .color = "#c28f2e", .kind = "plastic"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 lie = onPalm();
      const double L = 0.11, W = 0.036, H = 0.042, tip = d.worn >= 2 ? 0.026 : 0;
      // the point to the wrist, the rind over the fingers
      const Line rind = {{-W, L - 0.052}, {0, L - 0.045}, {W, L - 0.052}};
      cut(d.m("main"), d.sk, joined({rind, tip != 0 ? Line{{0.012, -0.05 + tip}, {0, -0.05 + tip + 0.007}, {-0.012, -0.05 + tip}} : Line{{0, -0.05}}}), H, {.m = lie * xf({0, 0, H / 2})});
      const List<Vec3> back = through(lie, {{-W - 0.001, L - 0.053, H / 2}, {0, L - 0.045, H / 2}, {W + 0.001, L - 0.053, H / 2}});
      sweep(d.m("trim"), back, Girth(H / 2 + 0.001, 0.004), d.sk, {.cols = 4, .caps = true, .up = Vec3(1, 0, 0)});
      for (const auto& [x, y, r] : List<V3>{{0.01, 0.02, 0.008}, {-0.012, 0.034, 0.006}, {0, -0.002, 0.005}}) cyl(d.m("hole"), lie * xf({x, y, H + 0.0004}, {90 * DEG, 0, 0}), r, r, 0.0012, d.sk, 8);
      const double side = atan2(W, L);
      for (int s : {-1, 1})
        for (const auto& [k, z, r] : List<V3>{{0.62, 0.028, 0.007}, {0.8, 0.014, 0.006}, {0.42, 0.013, 0.005}})
          cyl(d.m("hole"), lie * xf({s * W * k, -0.05 + L * 0.965 * k, z}, {0, 0, -s * side}) * xf({s * 0.0004, 0, 0}, {0, 0, 90 * DEG}), r, r, 0.0016, d.sk, 8);
    },
  });

  reg({
    .id = "chopsticks",
    .label = "Chopsticks",
    .about = "Two lacquered chopsticks held together near their thick ends, their points 17 cm out past the thumb and a grain apart, a morsel between them (a mesh of its own, `chopsticks_food`). `Eat`, with the `ricebowl` in the other hand.",
    .kind = "food",
    .filed = filed("eastasia ancient medieval-modern scifi"),
    .channels = {{"main", {.label = "Lacquer", .color = "#7c2320", .kind = "plastic"}}, {"trim", {.label = "Ends", .color = "#d2a24a", .kind = "metal"}}, {"food", {.label = "Morsel", .color = "#e9e2cc", .kind = "felt"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      for (int s : {-1, 1}) {
        const Mat4 at = xf({s * 0.0065, 0, 0}, {0, 0, s * 1.5 * DEG});
        cyl(d.m("main"), at * xf({0, 0.05, 0}), 0.0026, 0.0044, 0.24, d.sk, 5);
        cyl(d.m("trim"), at * xf({0, -0.063, 0}), 0.0046, 0.0044, 0.018, d.sk, 5);
      }
      ball(d.m("food"), xf({0, 0.168, 0}, {0, 0, 0}, {0.012, 0.009, 0.01}), d.sk, {.rows = 4, .cols = 6});
    },
  });

  reg({
    .id = "teacup",
    .label = "Teacup",
    .about = "A thin china cup held by its ear, with a ring of flowers and a gilt lip: the cup is ahead of the fist, to its +Z, 8.6 cm across and as high as the fist. The tea is a mesh of its own (`teacup_drink`). With the `saucer`: `SipTea`.",
    .kind = "vessel",
    .filed = filed("eastasia medieval | sail-modern"),
    .channels = {{"main", {.label = "China", .color = "#f2efe6", .kind = "plastic"}}, {"trim", {.label = "Gilt", .color = "#c79a3e", .kind = "metal"}}, {"paint", {.label = "Flowers", .color = "#3f63a8", .kind = "plastic"}}, {"drink", {.label = "Tea", .color = "#8a4a1e", .kind = "plastic"}}},
    .grip = "handle",
    .thick = 0.02,
    .build = [](const PropDraw& d) {
      const double F = TEACUP.foot, H = TEACUP.rim, Z = TEACUP.ahead, R = TEACUP.r;
      const Mat4 at = xf({0, 0, Z});
      lathe(d.m("main"), {{0, -F}, {0.018, -F}, {0.02, -F + 0.004}, {0.017, -F + 0.007}, {0.032, -0.008}, {0.04, 0.014}, {R, H}, {R - 0.003, H}, {0.036, 0.012}, {0.026, -0.009}, {0, -0.014}}, at, d.sk, {.cols = 16});
      sweep(d.m("trim"), through(at, ring(H, R - 0.0015, 16)), 0.0018, d.sk, {.closed = true, .cols = 4});
      sweep(d.m("trim"), through(at, ring(-F + 0.0075, 0.0175, 12)), 0.0014, d.sk, {.closed = true, .cols = 4});
      for (int i = 0; i < (d.worn >= 3 ? 5 : 9); i++) {
        const double a = (i / 9.0) * TAU + 0.3;
        ball(d.m("paint"), at * xf({cos(a) * 0.0395, 0.013 + (i % 2) * 0.005, sin(a) * 0.0395}, {0, -a, 0}, {0.0018, 0.0052, 0.0052}), d.sk, {.rows = 3, .cols = 5});
      }
      lathe(d.m("drink"), {{0.0385, 0.016}, {0, 0.016}}, at, d.sk, {.cols = 14});
      // the ear, two fingers through it: back from the cup into the hand
      sweep(d.m("main"), yz({{0.014, Z - 0.037}, {0.021, Z - 0.054}, {0.012, Z - 0.068}, {-0.004, Z - 0.06}, {-0.013, Z - 0.04}, {-0.014, Z - 0.02}}), 0.0036, d.sk, {.cols = 5});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, -TEACUP.foot, TEACUP.ahead}}, {"up", {0, 1, 0}}, {"mouth", {0, TEACUP.rim, TEACUP.ahead}}}; },
  });

  reg({
    .id = "saucer",
    .label = "Saucer",
    .about = "The saucer of the `teacup`, with its ring for the foot of the cup and a small spoon on its edge: held level from under on the open fingers as a `bowl` is, 14 cm across. `SipTea`.",
    .kind = "vessel",
    .filed = filed("eastasia medieval | sail-modern"),
    .channels = {{"main", {.label = "China", .color = "#f2efe6", .kind = "plastic"}}, {"trim", {.label = "Gilt", .color = "#c79a3e", .kind = "metal"}}, {"spoon", {.label = "Spoon", .color = "#c3c8cc", .kind = "metal"}}},
    .grip = "item",
    .wide = true,
    .build = [](const PropDraw& d) {
      const Mat4 at = xf(BOWL.foot);
      const double R = 0.07;
      const Warp chip = warpIf(d.worn >= 3, [&](Vec3& q, double a) { if (hyp(q.x, q.z) > R - 0.008 && cos(a - 2) > 0.96) q.x *= 0.88, q.z *= 0.88; });
      lathe(d.m("main"), {{0, 0}, {0.026, 0}, {0.028, 0.004}, {R, 0.014}, {R - 0.002, 0.017}, {0.028, 0.0085}, {0.022, 0.0065}, {0, 0.0065}}, at, d.sk, {.cols = 18, .warp = chip});
      sweep(d.m("trim"), through(at, ring(0.0165, R - 0.002, 18)), 0.0017, d.sk, {.closed = true, .cols = 4});
      const Mat4 s = at * xf({0.046, 0.0165, 0.004}, {0, 0.35, 0});
      if (d.worn < 3) {
        sweep(d.m("spoon"), through(s, {{0, 0.0005, -0.05}, {0, 0.003, -0.01}, {0, 0, 0.03}}), 0.0019, d.sk, {.cols = 4, .caps = true});
        ball(d.m("spoon"), s * xf({0, 0, 0.042}, {0, 0, 0}, {0.008, 0.0024, 0.0125}), d.sk, {.rows = 3, .cols = 7});
      }
    },
    // (`cup`: where the foot of a cup stands on it)
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", BOWL.foot}, {"up", {0, 1, 0}}, {"cup", {BOWL.foot[0], BOWL.foot[1] + 0.0065, BOWL.foot[2]}}}; },
  });

  reg({
    .id = "messtin",
    .label = "Mess tin",
    .about = "A soldier's mess tin with its wire handle folded round under the rim, half full of stew, level on the open fingers as a `bowl` is: 17 cm long, 5 cm deep. The stew is a mesh of its own (`messtin_food`). `Eat`.",
    .kind = "vessel",
    .filed = filed("steam-modern scifi wasteland"),
    .channels = {{"main", {.label = "Tin", .color = "#8f958f", .kind = "metal"}}, {"trim", {.label = "Wire", .color = "#5c625e", .kind = "metal"}}, {"food", {.label = "Stew", .color = "#8a4f28", .kind = "felt"}}, {"bits", {.label = "Bits", .color = "#d08a3a", .kind = "felt"}}},
    .grip = "item",
    .wide = true,
    .build = [](const PropDraw& d) {
      // a round tin drawn out long, its corners full: x along the fingers' own way across
      const Mat4 at = xf(BOWL.foot);
      const double H = 0.05;
      const auto square = [&](Vec3& q, double a) {
        const double c = cos(a), s = sin(a), k = 1 / pow(pow(abs(c), 5) + pow(abs(s), 5), 0.2);
        q.x *= k * 1.36, q.z *= k;
        if (d.worn >= 2 && q.x > 0.05 && q.y > 0.03) q.x *= 0.95;
      };
      lathe(d.m("main"), {{0, 0}, {0.05, 0}, {0.055, 0.005}, {0.058, H - 0.004}, {0.062, H}, {0.0545, H}, {0.052, 0.008}, {0, 0.006}}, at, d.sk, {.cols = 28, .warp = square});
      lathe(d.m("food"), {{0.054, H - 0.018}, {0.03, H - 0.015}, {0, H - 0.014}}, at, d.sk, {.cols = 28, .warp = square});
      for (const auto& [x, z, a] : List<V3>{{0.03, 0.014, 0.4}, {-0.034, -0.012, 1.2}, {-0.008, 0.024, 2}, {0.014, -0.024, 0.1}, {-0.05, 0.02, 0.8}}) box(d.m("bits"), at * xf({x, H - 0.014, z}, {0.2, a, 0.15}), {0.015, 0.009, 0.012}, d.sk);
      List<Vec3> wire;
      for (const auto& [x, z] : Line{{-0.05, 0.063}, {0.05, 0.063}, {0.08, 0.052}, {0.0865, 0.02}, {0.0865, -0.02}, {0.08, -0.052}, {0.05, -0.063}, {-0.05, -0.063}}) wire.emplace_back(x, H - 0.012, z);
      sweep(d.m("trim"), through(at, wire), 0.0028, d.sk, {.cols = 5, .caps = true});
      for (int z : {-1, 1}) box(d.m("trim"), at * xf({-0.05, H - 0.012, z * 0.061}), {0.016, 0.014, 0.008}, d.sk);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", BOWL.foot}, {"up", {0, 1, 0}}}; },
  });

  reg({
    .id = "rationpack",
    .label = "Ration pack",
    .about = "A day's ration in a sealed pouch with a notch to tear it by, a label and a stock number on it, lying on the open hand: 12 by 17 cm (torn open and half flat once it is not new). `Give`, `Take`.",
    .kind = "food",
    .filed = filed("machine-modern scifi wasteland"),
    .channels = {{"main", {.label = "Pouch", .color = "#7d7a56", .kind = "plastic"}}, {"trim", {.label = "Seams", .color = "#5e5c40", .kind = "plastic"}}, {"label", {.label = "Label", .color = "#e4dfc8", .kind = "cloth"}}, {"ink", {.label = "Print", .color = "#2d2f2a", .kind = "felt"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 lie = onPalm();
      const double W = 0.12, H = 0.165, T = d.worn >= 2 ? 0.012 : 0.02;
      ball(d.m("main"), lie * xf({0, 0.012, T}, {0, 0, 0}, {W / 2 - 0.004, H / 2 - 0.012, T}), d.sk, {.rows = 8, .cols = 14, .warp = [](Vec3& q) { q.y = sign(q.y) * pow(abs(q.y), 0.5), q.x = sign(q.x) * pow(abs(q.x), 0.45); }});
      for (int s : {-1, 1}) {
        if (s > 0 && d.worn >= 2) continue;
        box(d.m("trim"), lie * xf({0, 0.012 + s * (H / 2 - 0.008), T}), {W, 0.022, 0.005}, d.sk);
        for (double y : {-0.006, 0.0, 0.006}) box(d.m("main"), lie * xf({0, 0.012 + s * (H / 2 - 0.008) + y, T}), {W - 0.004, 0.0024, 0.0068}, d.sk);
      }
      box(d.m("label"), lie * xf({0, 0.014, 2 * T - 0.0008}), {0.078, 0.07, 0.003}, d.sk);
      box(d.m("ink"), lie * xf({0, 0.036, 2 * T + 0.0009}), {0.062, 0.011, 0.0008}, d.sk);
      for (const auto& [y, w] : Line{{0.02, 0.05}, {0.012, 0.056}, {0.004, 0.04}}) box(d.m("ink"), lie * xf({-(0.062 - w) / 2, y, 2 * T + 0.0009}), {w, 0.0028, 0.0008}, d.sk);
      for (int i = 0; i < 7; i++) box(d.m("ink"), lie * xf({-0.024 + i * 0.0075, -0.011, 2 * T + 0.0009}), {i % 3 ? 0.0022 : 0.0044, 0.012, 0.0008}, d.sk);
    },
  });

  reg({
    .id = "lunchbox",
    .label = "Lunch box",
    .about = "A tin lunch box with a domed lid for its flask, two clasps and a handle, hung from the fist by it: its foot 24 cm from the fist to +Z, 26 cm long. `CarryHung`.",
    .kind = "load",
    .filed = filed("steam-modern wasteland"),
    .channels = {{"main", {.label = "Box", .color = "#33485a", .kind = "metal"}}, {"trim", {.label = "Clasps & edges", .color = "#b8bdc2", .kind = "metal"}}, {"handle", {.label = "Handle", .color = "#2a2522", .kind = "plastic"}}},
    .grip = "handle",
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double W = 0.11, L = 0.26, H = 0.12, R = W / 2, DROP = 0.24;
      const Mat4 at = hung(DROP);
      const auto put = [&](double x, double y, double z) { return at * xf({x, y, z}); };
      box(d.m("main"), put(0, H / 2, 0), {W, H, L}, d.sk);
      // the lid, a half barrel along it
      Line dome;
      for (int i = 0; i < 9; i++) dome.push_back({R * cos((i / 8.0) * PI), H + 0.004 + R * 0.92 * sin((i / 8.0) * PI)});
      cut(d.m("main"), d.sk, dome, L, {.m = at});
      for (double z : {-L / 2, L / 2}) {
        List<Vec3> edge = xy(dome);
        for (Vec3& q : edge) q.setZ(z);
        sweep(d.m("trim"), through(at, edge), 0.0036, d.sk, {.cols = 4});
      }
      box(d.m("trim"), put(0, H + 0.002, 0), {W + 0.005, 0.007, L + 0.005}, d.sk);
      box(d.m("trim"), put(0, 0.004, 0), {W + 0.004, 0.008, L + 0.004}, d.sk);
      for (double z : {-0.07, 0.07}) if (d.worn < 3 || z > 0) box(d.m("trim"), put(W / 2 + 0.003, H - 0.002, z), {0.009, 0.036, 0.024}, d.sk);
      if (d.worn >= 2) box(d.m("trim"), put(W / 2 + 0.001, 0.05, -0.02), {0.002, 0.03, 0.05}, d.sk);  // bare metal, where the paint has gone
      const double top = H + 0.004 + R * 0.92;
      sweep(d.m("trim"), yz({{-0.055, DROP - top + 0.004}, {-0.056, 0.016}, {-0.044, 0.002}}), 0.0034, d.sk, {.cols = 4});
      sweep(d.m("trim"), yz({{0.055, DROP - top + 0.004}, {0.056, 0.016}, {0.044, 0.002}}), 0.0034, d.sk, {.cols = 4});
      cyl(d.m("handle"), xf(), 0.0105 * d.hand, 0.0105 * d.hand, 0.094, d.sk, 8);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.24}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "ricebowl",
    .label = "Bowl of rice",
    .about = "A small glazed bowl on a foot ring, heaped with rice: held up on the open fingers as the `bowl` is, 12 cm across. The rice is a mesh of its own (`ricebowl_food`). `Eat`, with the `chopsticks`.",
    .kind = "vessel",
    .filed = filed("eastasia southasia southseas ancient medieval-modern"),
    .channels = {{"main", {.label = "Glaze", .color = "#8fb0a6", .kind = "plastic"}}, {"trim", {.label = "Lip & foot", .color = "#4a5a6a", .kind = "plastic"}}, {"food", {.label = "Rice", .color = "#f1eee4", .kind = "felt"}}},
    .grip = "item",
    .wide = true,
    .build = [](const PropDraw& d) {
      const Mat4 at = xf(BOWL.foot);
      const double R = 0.06, H = 0.06, left = d.worn >= 2 ? 0.024 : 0;
      lathe(d.m("main"), {{0.026, 0.007}, {0.044, 0.02}, {0.055, 0.04}, {R, H}, {R - 0.004, H}, {0.05, 0.04}, {0.036, 0.018}, {0, 0.012}}, at, d.sk, {.cols = 16});
      lathe(d.m("trim"), {{0, 0}, {0.025, 0}, {0.026, 0.008}, {0, 0.009}}, at, d.sk, {.cols = 12});
      sweep(d.m("trim"), through(at, ring(H, R - 0.002, 16)), 0.0021, d.sk, {.closed = true, .cols = 4});
      // heaped, and not smooth
      lathe(d.m("food"), {{0.055, H - 0.008 - left}, {0.046, H + 0.006 - left}, {0.03, H + 0.019 - left}, {0.012, H + 0.025 - left}, {0, H + 0.026 - left}}, at, d.sk, {.cols = 18, .warp = [](Vec3& q, double a, int i) { if (i > 0 && i < 4) q.y += 0.0028 * sin(a * 5 + i * 2), q.x *= 1 + 0.03 * sin(a * 7 + i); }});
      for (int i = 0; i < 14; i++) {
        const double a = i * 2.4, r = 0.012 + (i % 5) * 0.007;
        ball(d.m("food"), at * xf({cos(a) * r, H + 0.0265 - left - r * r * 11, sin(a) * r}, {0.3, i * 1.7, 0}, {0.0052, 0.0024, 0.0026}), d.sk, {.rows = 3, .cols = 5});
      }
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", BOWL.foot}, {"up", {0, 1, 0}}}; },
  });

  reg({
    .id = "skewer",
    .label = "Skewer of meat",
    .about = "A wooden skewer with five pieces of roast meat and peppers on it, its point 25 cm out past the thumb (two pieces gone once it is not new). `Eat`: the fist closed round its end.",
    .kind = "food",
    .channels = {{"main", {.label = "Stick", .color = "#c69a5c", .kind = "plastic"}}, {"food", {.label = "Meat", .color = "#7a3d1e", .kind = "plastic"}}, {"trim", {.label = "Peppers", .color = "#b8402a", .kind = "plastic"}}},
    .grip = "handle",
    .thick = 0.008,
    .build = [](const PropDraw& d) {
      rod(d.m("main"), d.sk, 0.0034, -0.065, 0.225, {.segs = 5});
      rod(d.m("main"), d.sk, 0.0034, 0.225, 0.252, {.r1 = 0.0008, .segs = 5});
      struct Bit { const char* ch; double y, r; };
      const List<Bit> bits = {{"food", 0.082, 0.016}, {"trim", 0.103, 0.014}, {"food", 0.126, 0.017}, {"trim", 0.15, 0.013}, {"food", 0.173, 0.0165}, {"food", 0.202, 0.015}};
      for (int i = 0; i < (d.worn >= 2 ? 4 : 6); i++) {
        const auto& [ch, y, r] = bits[i];
        ball(d.m(ch), xf({0.002 * (i % 2 ? 1 : -1), y, 0}, {0, i * 1.1, 0.12 * (i % 3 - 1)}, {r, ch == Str("trim") ? 0.0085 : 0.0125, r * 0.92}), d.sk, {.rows = 5, .cols = 7, .warp = [](Vec3& q) {
          q.x = sign(q.x) * pow(abs(q.x), 0.7), q.z = sign(q.z) * pow(abs(q.z), 0.7), q.y = sign(q.y) * pow(abs(q.y), 0.6);
        }});
      }
    },
  });

  reg({
    .id = "whisk",
    .label = "Whisk",
    .about = "A balloon whisk of eight wires on a turned handle, its round end 24 cm out past the thumb. `Stir`.",
    .kind = "food",
    .filed = filed("renaissance-modern"),
    .channels = {{"main", {.label = "Wires", .color = "#b9bfc4", .kind = "metal"}}, {"handle", {.label = "Handle", .color = "#8a5a34", .kind = "plastic"}}, {"trim", {.label = "Collar", .color = "#8f959b", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0115 * d.hand;
      lathe(d.m("handle"), {{0, -0.075}, {r * 0.9, -0.072}, {r * 1.1, -0.058}, {r * 0.9, -0.03}, {r, 0.02}, {r * 0.85, 0.056}}, xf(), d.sk, {.cols = 8});
      lathe(d.m("trim"), {{r * 0.85, 0.054}, {r * 1.0, 0.056}, {r * 0.8, 0.086}, {0, 0.087}}, xf(), d.sk, {.cols = 8});
      const Line loop = {{0.006, 0.08}, {0.012, 0.11}, {0.024, 0.15}, {0.031, 0.19}, {0.026, 0.222}, {0.013, 0.237}, {0, 0.24}};
      for (int i = 0; i < 4; i++) {
        const double a = (i / 4.0) * PI, bent = d.worn >= 3 && i == 1 ? 0.72 : 1;
        List<Vec3> wire;
        const auto on = [&](const V2& p, double s) { wire.emplace_back(cos(a) * p[0] * s * bent, p[1], sin(a) * p[0] * s * bent); };
        for (const V2& p : loop) on(p, 1);
        for (int k = int(loop.size()) - 2; k >= 0; k--) on(loop[k], -1);
        sweep(d.m("main"), wire, 0.0017, d.sk, {.cols = 4});
      }
    },
  });

  reg({
    .id = "quern",
    .label = "Quern",
    .about = "A saddle quern: a slab of rough stone hollowed along its middle, 46 cm long, its near end propped up on a cobble, meal heaped at its far end and grain at its near one; the rubbing stone is a part of its own (part `rubber`) and goes along it under both hands. It stands on the ground before whoever kneels at it, its far end to +Z: `GrindQuern`.",
    .kind = "stand",
    .filed = filed("prehistoric ancient | africa americas medieval-steam"),
    .channels = {{"main", {.label = "Slab", .color = "#8d8a80", .kind = "plastic"}}, {"trim", {.label = "Rubbing stone & prop", .color = "#6d6a63", .kind = "plastic"}}, {"food", {.label = "Meal & grain", .color = "#dcc58e", .kind = "felt"}}},
    .grip = "item",
    .tall = QUERN.near + 0.05,
    .build = [](const PropDraw& d) {
      const double N = QUERN.near, F = QUERN.far, L = QUERN.length, W = QUERN.wide, lean = atan2(N - F, L);
      const Mat4 at = xf({0, (N + F) / 2, 0}, {lean, 0, 0});
      // the slab, hollowed along where the stone goes, thick below
      const double T = 0.07;
      ball(d.m("main"), at * xf({0, -T / 2, 0}, {0, 0, 0}, {W / 2, T / 2, L / 2}), d.sk, {.rows = 10, .cols = 22, .warp = [&](Vec3& q) {
        q.x = sign(q.x) * pow(abs(q.x), 0.55), q.y = sign(q.y) * pow(abs(q.y), 0.35), q.z = sign(q.z) * pow(abs(q.z), 0.55);
        if (q.y > 0) q.y -= (d.worn >= 2 ? 0.5 : 0.32) * max(0, 1 - q.x * q.x * 1.6) * max(0, 1 - 0.7 * q.z * q.z);
        q.x += 0.03 * sin(q.z * 6 + 1);
      }});
      // the cobble under its near end, and one that keeps it from sliding
      ball(d.m("trim"), xf({0.01, (N - T) / 2 - 0.004, -L / 2 + 0.07}, {0, 0.4, 0}, {0.085, (N - T) / 2 + 0.006, 0.06}), d.sk, {.rows = 6, .cols = 10});
      ball(d.m("trim"), xf({-0.02, 0.018, L / 2 - 0.05}, {0, 1, 0}, {0.05, 0.022, 0.035}), d.sk, {.rows = 5, .cols = 8});
      ball(d.m("food"), at * xf({0.006, -0.006, L / 2 - 0.045}, {0, 0, 0}, {0.07, 0.022, 0.042}), d.sk, {.rows = 6, .cols = 10});
      ball(d.m("food"), xf({0, 0.004, L / 2 + 0.05}, {0, 0, 0}, {0.12, 0.02, 0.06}), d.sk, {.rows = 5, .cols = 12});
      ball(d.m("food"), at * xf({-0.01, -0.006, -L / 2 + 0.06}, {0, 0, 0}, {0.045, 0.014, 0.03}), d.sk, {.rows = 5, .cols = 9});
      // the stone: a loaf of it across the slab, flat under
      ball(d.part("rubber")("trim"), at * xf({0, 0.012, -QUERN.way / 2}, {0, 0, 90 * DEG}, {0.026, QUERN.stone / 2 + 0.045, 0.045}), d.sk, {.rows = 9, .cols = 10, .warp = [](Vec3& q) { if (q.x < -0.6) q.x = -0.6; }});
    },
    .moves = {{"rubber", {.about = "the rubbing stone: near the kneeler, or pushed 20 cm away along the slab", .at = {0, (QUERN.near + QUERN.far) / 2, 0}, .slide = V3{0, -QUERN.way * sin(atan2(QUERN.near - QUERN.far, QUERN.length)), QUERN.way * cos(atan2(QUERN.near - QUERN.far, QUERN.length))}}}},
  });

  reg({
    .id = "gourd",
    .label = "Gourd flask",
    .about = "A dried gourd with two bellies, a cord round its waist and a stopper on it, held by the neck as the `bottle` is: its mouth 10 cm out past the thumb. `Swig`.",
    .kind = "vessel",
    .filed = filed("eastasia africa americas southseas prehistoric ancient medieval-steam"),
    .channels = {{"main", {.label = "Gourd", .color = "#b9853f", .kind = "plastic"}}, {"trim", {.label = "Cord", .color = "#8a2f28", .kind = "cloth"}}, {"mouth", {.label = "Mouth & stopper", .color = "#5a3a20", .kind = "plastic"}}},
    .grip = "handle",
    .thick = 0.026,
    .build = [](const PropDraw& d) {
      const double n = 0.0135 * clamp(d.hand, 0.9, 1.1);
      lathe(d.m("main"), {{0, -0.225}, {0.03, -0.222}, {0.057, -0.2}, {0.064, -0.172}, {0.056, -0.142}, {0.034, -0.118}, {0.026, -0.108}, {0.03, -0.096}, {0.039, -0.078}, {0.036, -0.056}, {0.022, -0.036}, {n, -0.016}, {n, 0.05}}, xf(), d.sk, {.cols = 14});
      lathe(d.m("mouth"), {{n, 0.05}, {n + 0.003, 0.052}, {n + 0.003, 0.098}, {n * 0.6, 0.1}}, xf(), d.sk, {.cols = 8});
      for (double y : {-0.111, -0.104}) sweep(d.m("trim"), ring(y, 0.0275, 10), 0.003, d.sk, {.closed = true, .cols = 4});
      sweep(d.m("trim"), {Vec3(0.004, -0.107, -0.028), Vec3(0.004, -0.118, -0.046), Vec3(0.004, -0.15, -0.056), Vec3(0.004, -0.196, -0.058)}, 0.0024, d.sk, {.cols = 4});
      if (d.worn < 3) {
        cyl(d.m("mouth"), xf({0.004, -0.205, -0.058}), 0.009, 0.007, 0.024, d.sk, 7);
        ball(d.m("mouth"), xf({0.004, -0.19, -0.058}, {0, 0, 0}, {0.011, 0.007, 0.011}), d.sk, {.rows = 4, .cols = 7});
      }
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, -0.225, 0}}, {"up", {0, 1, 0}}, {"mouth", {0, 0.1, 0}}}; },
  });

  reg({
    .id = "thermos",
    .label = "Thermos",
    .about = "A steel flask that keeps what is in it hot, held round its middle with its cup off: 28 cm tall, the mouth of it 10 cm out past the thumb. `Swig`.",
    .kind = "vessel",
    .filed = filed("machine-modern scifi wasteland"),
    .channels = {{"main", {.label = "Flask", .color = "#3a5a4a", .kind = "metal"}}, {"trim", {.label = "Bands & lip", .color = "#c0c5ca", .kind = "metal"}}},
    .grip = "handle",
    .thick = 0.068,
    .build = [](const PropDraw& d) {
      const Mat4 low = xf({0, -0.04, 0});
      const double r = 0.034 * clamp(d.hand, 0.9, 1.06);
      const Warp dent = warpIf(d.worn >= 2, [](Vec3& q, double a) { if (q.y < -0.05 && q.y > -0.11 && cos(a - 1.4) > 0.5) q.x *= 0.9, q.z *= 0.9; });
      lathe(d.m("main"), {{0, -0.14}, {r, -0.14}, {r + 0.0012, -0.12}, {r, -0.05}, {r, 0.086}, {r * 0.78, 0.106}}, low, d.sk, {.cols = 14, .warp = dent});
      for (double y : {-0.132, 0.082}) lathe(d.m("trim"), {{r, y - 0.006}, {r + 0.0022, y - 0.004}, {r + 0.0022, y + 0.004}, {r, y + 0.006}}, low, d.sk, {.cols = 14});
      lathe(d.m("trim"), {{r * 0.8, 0.104}, {r * 0.74, 0.112}, {r * 0.7, 0.138}, {r * 0.76, 0.14}, {r * 0.58, 0.14}, {r * 0.56, 0.12}, {0, 0.118}}, low, d.sk, {.cols = 12, .warp = [](Vec3& q) { if (q.y > 0.13 && q.z > 0.012) q.z += 0.006, q.y += 0.003; }});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, -0.18, 0}}, {"up", {0, 1, 0}}, {"mouth", {0, 0.1, 0}}}; },
  });

  reg({
    .id = "servingdish",
    .label = "Serving dish",
    .about = "A long platter with a roast fowl on a bed of greens, two lemons by it, borne level on the open hand as the `tray` is: 40 cm long, its long way along the grip's Z. The fowl is a mesh of its own (`servingdish_food`). `CarryTray`.",
    .kind = "load",
    .filed = filed("ancient medieval-modern"),
    .channels = {{"main", {.label = "Dish", .color = "#d8d4c6", .kind = "metal"}}, {"food", {.label = "Roast", .color = "#a8622a", .kind = "plastic"}}, {"leaf", {.label = "Greens", .color = "#5f7f3a", .kind = "felt"}}, {"trim", {.label = "Fruit & frills", .color = "#ecd04a", .kind = "felt"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 lie = onPalm() * xf({0, 0, 0}, {90 * DEG, 0, 0}), at = lie * xf({0, 0, 0}, {0, 0, 0}, {0.66, 1, 1});
      lathe(d.m("main"), {{0, 0}, {0.13, 0}, {0.142, 0.006}, {0.2, 0.02}, {0.202, 0.024}, {0.14, 0.011}, {0, 0.008}}, at, d.sk, {.cols = 24});
      if (d.worn >= 3) return ball(d.m("food"), lie * xf({0.02, 0.02, 0.03}, {0.3, 0.4, 0}, {0.012, 0.012, 0.05}), d.sk, {.rows = 5, .cols = 7});  // the bones of it
      for (int i = 0; i < 12; i++) {
        const double a = (i / 12.0) * TAU, r = 0.118 + 0.012 * (i % 2);
        ball(d.m("leaf"), at * xf({cos(a) * r, 0.017, sin(a) * r}, {0, -a, 0.35}, {0.034, 0.006, 0.026}), d.sk, {.rows = 4, .cols = 7, .warp = [](Vec3& q) { q.y += 0.5 * sin(q.z * 6); }});
      }
      // the fowl on its back: the breast, two legs drawn up with a frill at each end, two wings against its sides
      const Mat4 f = lie * xf({0, 0.055, 0});
      ball(d.m("food"), f * xf({0, 0, -0.01}, {0, 0, 0}, {0.058, 0.05, 0.085}), d.sk, {.rows = 8, .cols = 12, .warp = [](Vec3& q) { if (q.y > 0.3) q.x *= 1 - 0.3 * (q.y - 0.3); }});
      for (int s : {-1, 1}) {
        ball(d.m("food"), f * xf({s * 0.048, 0.008, 0.045}, {-0.5, -s * 0.2, 0}, {0.024, 0.026, 0.045}), d.sk, {.rows = 6, .cols = 8});
        sweep(d.m("food"), through(f, {{s * 0.044, 0.026, 0.07}, {s * 0.034, 0.05, 0.104}}), 0.0075, d.sk, {.cols = 6, .caps = true});
        ball(d.m("trim"), f * xf({s * 0.033, 0.054, 0.109}, {0, 0, 0}, {0.012, 0.012, 0.01}), d.sk, {.rows = 4, .cols = 7});
        ball(d.m("food"), f * xf({s * 0.058, 0.0, -0.03}, {0.2, 0, s * 0.2}, {0.012, 0.02, 0.04}), d.sk, {.rows = 5, .cols = 7});
        ball(d.m("trim"), lie * xf({s * 0.07, 0.03, -0.115}, {0, s * 0.8, 0}, {0.018, 0.018, 0.023}), d.sk, {.rows = 5, .cols = 8});
      }
    },
  });
}
}  // namespace fx
