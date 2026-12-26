#include "field.h"

#include "house.h"

// The things of field, forest, mine and water: what is felled, dug, hewn, caught and watered with.

namespace fx::props {

void haft(Sink& sink, const Skin& sk, double r, double y0, double y1, const HaftOpts& o) {
  const int n = 7;
  List<Vec3> pts;
  for (int i = 0; i <= n; i++) pts.emplace_back(0, y0 + ((y1 - y0) * i) / n, o.bow * sin((double(i) / n) * PI));
  sweep(sink, pts, [&](double f) { const double k = r * (1 + (o.swell - 1) * max(0.0, 1 - f * 7)); return Girth(k * 0.82, k * 1.12); }, sk, {.cols = 8, .caps = true, .up = Vec3(1, 0, 0)});
}

namespace {

/** The frame a spade is drawn in, standing on its point: up its shaft is the grip's -Z, its width along Y (`Dig` has the crossbar in the fist). */
const Mat4 DUG = Mat4().makeBasis(Vec3(0, 1, 0), Vec3(0, 0, -1), Vec3(-1, 0, 0));
/** The crossbar at the top of a digging tool, in the fist, and its shaft down to `to` (negative, in `DUG`). */
void dShaft(Sink& handle, const Skin& sk, double r, double to) {
  rod(handle, sk, r * 1.1, -0.07, 0.07);
  for (double y : {-0.07, 0.07}) ball(handle, xf({0, y, 0}, {0, 0, 0}, {r * 1.25, r * 0.9, r * 1.25}), sk, {.rows = 4, .cols = 8});
  cyl(handle, DUG * xf({0, to / 2, 0}), r * 1.15, r, -to, sk, 8);
}

}  // namespace
}  // namespace fx::props

namespace fx {
void bring_props_field() {
  using namespace props;

  reg({
    .id = "axe",
    .label = "Felling axe",
    .about = "A long-hafted felling axe, held near the end of its haft: the head 60 cm out past the thumb, its edge to the grip's +Z. The other hand is on the haft beside the fist. `Chop`, `ChopLog`.",
    .kind = "tool",
    .channels = {{"handle", {.label = "Haft", .color = "#a9783f", .kind = "plastic"}}, {"head", {.label = "Head", .color = "#4c5157", .kind = "metal"}}, {"edge", {.label = "Edge", .color = "#c9d0d4", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0145 * d.hand;
      haft(d.m("handle"), d.sk, r, -0.11, 0.67, {.bow = 0.012});
      // the head, cut from a slab: an eye round the haft, a poll behind it, cheeks that flare to the bit
      cut(d.m("head"), d.sk, {{-0.045, 0.565}, {-0.045, 0.635}, {0.02, 0.64}, {0.075, 0.668}, {0.108, 0.69}, {0.108, 0.51}, {0.075, 0.535}, {0.02, 0.56}}, 0.034, {.m = EDGE});
      // the ground edge, bright and thinner: nicked on an axe that has met a stone
      const double nick = d.worn >= 2 ? 0.006 : 0;
      cut(d.m("edge"), d.sk, {{0.106, 0.692}, {0.128, 0.68}, {0.138, 0.64}, {0.138 - nick, 0.612}, {0.14, 0.59}, {0.136, 0.545}, {0.124, 0.516}, {0.106, 0.508}}, 0.012, {.m = EDGE});
      // a wedge in the top of the eye
      box(d.m("edge"), xf({0, 0.672, -0.012}), {0.006, 0.006, 0.034}, d.sk);
    },
  });

  reg({
    .id = "pickaxe",
    .label = "Pickaxe",
    .about = "A miner's pick, held near the end of its haft: the head 70 cm out past the thumb, a point to the grip's +Z and a chisel end the other way, 54 cm from tip to tip. `Mine`.",
    .kind = "tool",
    .channels = {{"handle", {.label = "Haft", .color = "#a9783f", .kind = "plastic"}}, {"head", {.label = "Head", .color = "#4c5157", .kind = "metal"}}, {"edge", {.label = "Points", .color = "#b9c0c4", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0155 * d.hand;
      haft(d.m("handle"), d.sk, r, -0.11, 0.725, {.swell = 1.3});
      // the head: one bar bowed down to both ends, square in section, through an eye that stands proud of it
      const auto bar = [](double z) { return Vec3(0, 0.705 - 0.07 * pow(z / 0.27, 2), z); };
      List<Vec3> head;
      for (double z : {-0.2, -0.13, -0.05, 0.05, 0.13, 0.2}) head.push_back(bar(z));
      sweep(d.m("head"), head, [](double f) { const double k = 0.021 - 0.008 * abs(2 * f - 1); return Girth(k * 0.8, k); }, d.sk, {.cols = 4, .up = Vec3(1, 0, 0)});
      box(d.m("head"), xf({0, 0.705, 0}), {0.05, 0.05, 0.07}, d.sk);
      // the point, drawn out; and the chisel end, flat across. A worn pick has its point blunted.
      sweep(d.m("edge"), {bar(0.2), bar(0.245), bar(d.worn >= 2 ? 0.262 : 0.275)}, [](double f) { return 0.0135 * (1 - 0.82 * f); }, d.sk, {.cols = 4, .caps = true, .up = Vec3(1, 0, 0)});
      sweep(d.m("edge"), {bar(-0.2), bar(-0.24), bar(-0.268)}, [](double f) { return Girth(0.0135 * (1 + 0.5 * f), 0.0125 * (1 - 0.85 * f)); }, d.sk, {.cols = 4, .caps = true, .up = Vec3(1, 0, 0)});
    },
  });

  reg({
    .id = "rod",
    .label = "Fishing rod",
    .about = "A fishing rod of split cane with a wooden reel: the grip in the fist, the tip 1.7 m out past the thumb, the reel under the other hand on the rod's left (+X), 12 cm above the fist. The line runs up the rod through its rings and no further: what hangs from the tip is the water's. `Fish`.",
    .kind = "tool",
    .channels = {{"handle", {.label = "Grip", .color = "#b08a5a", .kind = "leather"}}, {"main", {.label = "Rod", .color = "#8a5a2c", .kind = "plastic"}}, {"reel", {.label = "Reel & rings", .color = "#9aa0a4", .kind = "metal"}}, {"line", {.label = "Line & whippings", .color = "#d8d2bd", .kind = "felt"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0125 * d.hand, TIP = 1.7;
      // cork grip with a butt cap, then the cane in three joints, each thinner
      rod(d.m("handle"), d.sk, r, -0.2, 0.075);
      ball(d.m("reel"), xf({0, -0.2, 0}, {0, 0, 0}, {r * 1.1, r * 0.7, r * 1.1}), d.sk, {.rows = 3, .cols = 8});
      const auto rr = [&](double y) { return 0.0072 - 0.0055 * ((y - 0.075) / (TIP - 0.075)); };
      for (const auto& [a, b] : Line{{0.075, 0.62}, {0.62, 1.16}, {1.16, TIP}}) rod(d.m("main"), d.sk, rr(a), a, b, {.r1 = rr(b), .segs = 6});
      // a brass ferrule at each joint, a whipping and a ring where the line runs: the rings hang under the rod (-Z), where the fingers are
      for (double y : {0.62, 1.16}) cyl(d.m("reel"), xf({0, y, 0}), rr(y) + 0.0022, rr(y) + 0.0022, 0.03, d.sk, 6);
      Doubles rings = {0.36, 0.8, 1.05, 1.34, 1.54, TIP - 0.008};
      for (double y : rings) {
        cyl(d.m("line"), xf({0, y, 0}), rr(y) + 0.0016, rr(y) + 0.0016, 0.022, d.sk, 6);
        lathe(d.m("reel"), {{0.0052, -0.0012}, {0.0074, -0.0012}, {0.0074, 0.0012}, {0.0052, 0.0012}, {0.0052, -0.0012}}, xf({0, y, -rr(y) - 0.0085}), d.sk, {.cols = 8});
      }
      // the reel: a drum on a foot, its axle across the rod (X), the handle knob outward
      box(d.m("reel"), xf({0.012, 0.12, 0}), {0.012, 0.07, 0.012}, d.sk);
      const Mat4 drum = xf({0.031, 0.12, 0}, {0, 0, 90 * DEG});
      lathe(d.m("main"), {{0, -0.013}, {0.025, -0.013}, {0.027, -0.01}, {0.014, -0.008}, {0.014, 0.008}, {0.027, 0.01}, {0.025, 0.013}, {0, 0.013}}, drum, d.sk, {.cols = 12});
      lathe(d.m("line"), {{0.014, -0.008}, {0.02, -0.007}, {0.02, 0.007}, {0.014, 0.008}}, drum, d.sk, {.cols = 12});
      cyl(d.m("reel"), xf({0.053, 0.12 + 0.015, 0.01}, {0, 0, 90 * DEG}), 0.0045, 0.0045, 0.014, d.sk, 6);
      // the line, from the drum up through the rings; a rod that has seen better days has lost its top ring's whipping
      if (d.worn >= 3) rings.pop_back();
      List<Vec3> pts = {{0.034, 0.147, -0.004}};
      for (double y : rings) pts.emplace_back(0, y, -rr(y) - 0.0085);
      sweep(d.m("line"), pts, 0.0009, d.sk, {.cols = 3});
    },
  });

  reg({
    .id = "wateringcan",
    .label = "Watering can",
    .about = "A tin watering can, held by the upright handle at its back: the can is ahead of the knuckles (+Z), 20 cm across, its spout out to a rose 47 cm from the fist. Tipped forward it pours. `Water`.",
    .kind = "vessel",
    .filed = filed("steam-modern wasteland"),
    .channels = {{"main", {.label = "Can", .color = "#6f8a86", .kind = "metal"}}, {"trim", {.label = "Rims & rose", .color = "#b79a54", .kind = "metal"}}, {"handle", {.label = "Grip", .color = "#4a3524", .kind = "leather"}}},
    .grip = "handle",
    .thick = FistGirth(0.028, 0.026),
    .build = [](const PropDraw& d) {
      const double H = 0.2, R = 0.1, Z = 0.14;
      const Mat4 at = xf({0, -0.19, Z});
      const auto dent = [&](Vec3& q) { if (d.worn >= 2 && q.x > 0.05 && q.y > 0.06 && q.y < 0.14) q.x -= 0.012; };
      // the can, a little wider at its foot, with a rolled rim and a half lid over its front
      lathe(d.m("main"), {{0, 0}, {R + 0.006, 0}, {R, H}, {R - 0.008, H}, {R - 0.002, 0.012}, {0, 0.012}}, at, d.sk, {.cols = 16, .warp = dent});
      for (double y : {0.004, H - 0.004}) lathe(d.m("trim"), {{R + 0.007 - 0.03 * y, y - 0.006}, {R + 0.012 - 0.03 * y, y}, {R + 0.007 - 0.03 * y, y + 0.006}}, at, d.sk, {.cols = 16});
      lathe(d.m("main"), {{0, H - 0.004}, {R - 0.004, H - 0.004}, {R - 0.004, H + 0.002}, {0, H + 0.006}}, at, d.sk, {.cols = 12, .arc = V2{-PI / 2, PI / 2}});
      // the handle the fist has: a strap from the top of the back to its foot, bound where the hand is
      sweep(d.m("main"), yz({{0.005, Z - R + 0.01}, {0.03, 0.02}, {0.05, 0}, {-0.06, 0}, {-0.13, 0.008}, {-0.17, Z - R - 0.002}}), Girth(0.014, 0.007), d.sk, {.cols = 6, .up = Vec3(1, 0, 0)});
      cyl(d.m("handle"), xf({0, -0.005, 0}), 0.0125 * d.hand, 0.0125 * d.hand, 0.1, d.sk, 8);
      // the carrying hoop over the top, front to back
      sweep(d.m("main"), yz({{0.008, Z - 0.07}, {0.06, Z - 0.04}, {0.075, Z + 0.02}, {0.05, Z + 0.075}, {0.008, Z + 0.09}}), Girth(0.013, 0.006), d.sk, {.cols = 6, .up = Vec3(1, 0, 0)});
      // the spout, from low on the front up and out to the rose, with a stay back to the can
      sweep(d.m("main"), yz({{-0.15, Z + R - 0.012}, {-0.11, Z + R + 0.07}, {-0.06, Z + R + 0.16}, {-0.03, Z + R + 0.215}}), [](double f) { return 0.021 - 0.009 * f; }, d.sk, {.cols = 8});
      sweep(d.m("trim"), yz({{-0.02, Z + R - 0.006}, {-0.075, Z + R + 0.125}}), 0.004, d.sk, {.cols = 4});
      const Mat4 rose = Mat4().makeBasis(Vec3(1, 0, 0), Vec3(0, 0.47, 0.88).normalize(), Vec3(0, -0.88, 0.47).normalize()).setPosition(0, -0.03, Z + R + 0.215);
      lathe(d.m("trim"), {{0.011, -0.004}, {0.034, 0.018}, {0.034, 0.022}, {0, 0.03}}, rose, d.sk, {.cols = 10});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, -0.19, 0.14}}, {"up", {0, 1, 0}}, {"rose", WATERINGCAN.rose}}; },
  });

  reg({
    .id = "shovel",
    .label = "Shovel",
    .about = "A round-pointed shovel of a metre with a dished blade, held by the crossbar at its top as the spade is: for loose earth, gravel, coal, snow. `Dig`.",
    .kind = "tool",
    .channels = {{"handle", {.label = "Shaft", .color = "#a57a45", .kind = "plastic"}}, {"blade", {.label = "Blade", .color = "#6f767c", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0135 * d.hand;
      dShaft(d.m("handle"), d.sk, r, -0.72);
      cyl(d.m("blade"), DUG * xf({0, -0.74, 0}), r * 1.3, r * 1.7, 0.12, d.sk, 8);
      // the blade: round at the point, its sides turned up a little; a bite out of the edge of one that is worn through
      const Line side = d.worn >= 2 ? Line{{0.07, -0.975}, {0.05, -0.955}, {0.035, -0.992}} : Line{{0.06, -0.985}};
      const Line edge = joined({{{-0.1, -0.76}, {0.1, -0.76}, {0.115, -0.86}, {0.1, -0.94}}, side, {{0, -1}, {-0.06, -0.985}, {-0.1, -0.94}, {-0.115, -0.86}}});
      cut(d.m("blade"), d.sk, edge, 0.005, {.z = 0.006, .m = DUG});
      for (int s : {-1, 1}) box(d.m("blade"), DUG * xf({s * 0.108, -0.85, 0.0}, {0, 0, s * 0.05}), {0.006, 0.17, 0.02}, d.sk);
      box(d.m("blade"), DUG * xf({0, -0.84, 0.0105}), {0.02, 0.16, 0.005}, d.sk);
    },
  });

  reg({
    .id = "pitchfork",
    .label = "Pitchfork",
    .about = "A hay fork of a metre with three long tines, held by the crossbar at its top as the spade is: hay, straw, dung. `Pitch`, `Dig`.",
    .kind = "tool",
    .filed = filed("ancient medieval-modern wasteland"),
    .channels = {{"handle", {.label = "Shaft", .color = "#a57a45", .kind = "plastic"}}, {"blade", {.label = "Tines", .color = "#6f767c", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0135 * d.hand;
      dShaft(d.m("handle"), d.sk, r, -0.7);
      cyl(d.m("blade"), DUG * xf({0, -0.715, 0}), r * 1.3, r * 1.5, 0.09, d.sk, 8);
      box(d.m("blade"), DUG * xf({0, -0.765, 0}), {0.15, 0.014, 0.012}, d.sk);
      // three tines, a little hollow, the middle one the longest; one is bent on a fork that has met a stone
      for (int i : {-1, 0, 1}) {
        const double bend = d.worn >= 2 && i == 1 ? 0.03 : 0, end = i ? -0.985 : -1;
        sweep(d.m("blade"), through(DUG, {{i * 0.07, -0.765, 0}, {i * 0.072, -0.85, 0.012}, {i * 0.07 + bend, end, 0.004}}), [](double f) { return 0.0052 * (1 - 0.65 * f); }, d.sk, {.cols = 5});
      }
    },
  });

  reg({
    .id = "rake",
    .label = "Rake",
    .about = "A garden rake: a long stick held near its top as the broom is, an iron head of twelve teeth 1.17 m down from the fist. `Sweep`.",
    .kind = "tool",
    .channels = {{"handle", {.label = "Stick", .color = "#b98b4e", .kind = "plastic"}}, {"head", {.label = "Head & teeth", .color = "#6f767c", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.013 * d.hand;
      rod(d.m("handle"), d.sk, r, -1.07, 0.1);
      ball(d.m("handle"), xf({0, 0.1, 0}, {0, 0, 0}, {r, r * 0.8, r}), d.sk, {.rows = 4, .cols = 8});
      cyl(d.m("head"), xf({0, -1.06, 0}), r + 0.003, r + 0.003, 0.06, d.sk, 8);
      box(d.m("head"), xf({0, -1.095, 0}), {0.4, 0.016, 0.014}, d.sk);
      for (int s : {-1, 1}) sweep(d.m("head"), {Vec3(0, -1.04, 0), Vec3(s * 0.11, -1.09, 0)}, 0.004, d.sk, {.cols = 4});
      // the teeth, towards the knuckles' side and down; a worn rake has lost two
      for (int i = 0; i < 12; i++) {
        if (d.worn >= 2 && (i == 3 || i == 9)) continue;
        cyl(d.m("head"), xf({-0.187 + i * 0.034, -1.135, 0.004}, {0.12, 0, 0}), 0.0018, 0.0036, 0.075, d.sk, 4);
      }
    },
  });

  reg({
    .id = "hoe",
    .label = "Hoe",
    .about = "A draw hoe: a long stick held near its top, a broad iron blade on a bent neck 1.17 m down from the fist, turned back towards the one who works it. `Hoe` (preferred).",
    .kind = "tool",
    .channels = {{"handle", {.label = "Stick", .color = "#b98b4e", .kind = "plastic"}}, {"head", {.label = "Blade", .color = "#6f767c", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.013 * d.hand;
      rod(d.m("handle"), d.sk, r, -1.1, 0.1);
      ball(d.m("handle"), xf({0, 0.1, 0}, {0, 0, 0}, {r, r * 0.8, r}), d.sk, {.rows = 4, .cols = 8});
      cyl(d.m("head"), xf({0, -1.08, 0}), r + 0.003, r + 0.003, 0.07, d.sk, 8);
      // the neck swans out and back to the blade, which hangs from it square to the stick, to its underside (-Z)
      sweep(d.m("head"), yz({{-1.1, 0}, {-1.15, 0.012}, {-1.175, 0}, {-1.17, -0.03}}), 0.006, d.sk, {.cols = 5});
      const Mat4 blade = Mat4().makeBasis(Vec3(1, 0, 0), Vec3(0, 0, -1), Vec3(0, 1, 0)).setPosition(0, -1.17, -0.02);
      const Line chip = d.worn >= 2 ? Line{{0.03, 0.142}, {0.015, 0.125}} : Line{};
      cut(d.m("head"), d.sk, joined({{{-0.065, 0}, {0.065, 0}, {0.078, 0.14}}, chip, {{-0.078, 0.14}}}), 0.005, {.m = blade});
    },
  });

  reg({
    .id = "flail",
    .label = "Threshing flail",
    .about = "A threshing flail, held near the end of its staff: the staff runs 1.05 m out past the thumb, and a beater of half a metre hangs from its end on a leather thong, turned 37° back from the staff (to the grip's -Z) so that it lies flat on the floor when the staff comes down. The other hand is on the staff under the fist. `Thresh` (preferred).",
    .kind = "tool",
    .filed = filed("ancient medieval-steam"),
    .channels = {{"handle", {.label = "Staff & beater", .color = "#b08a52", .kind = "plastic"}}, {"trim", {.label = "Thongs", .color = "#5a3d26", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0135 * d.hand;
      rod(d.m("handle"), d.sk, r, -0.3, FLAIL.staff, {.r1 = r * 0.85});
      // a cap of hide on the end of each stick, and the thong through both (knotted short on an old flail)
      const Vec3 end(0, FLAIL.staff, 0), dir(0, FLAIL.turn[0], FLAIL.turn[1]);
      const double gap = d.worn >= 2 ? 0.035 : 0.05;
      const Vec3 a = end.clone().addScaledVector(dir, gap);
      const Mat4 hung = Mat4().makeRotationX(atan2(dir.z, dir.y)).setPosition(a.x, a.y, a.z);
      cyl(d.m("trim"), xf({0, FLAIL.staff - 0.03, 0}), r + 0.003, r + 0.002, 0.06, d.sk, 8);
      cyl(d.m("trim"), hung * xf({0, 0.03, 0}), 0.019, 0.02, 0.06, d.sk, 8);
      sweep(d.m("trim"), {end.clone().add(Vec3(0, -0.01, 0)), end.clone().add(Vec3(0.012, gap * 0.5, -0.01)), a.clone().addScaledVector(dir, 0.01)}, 0.005, d.sk, {.cols = 5});
      sweep(d.m("trim"), {end.clone().add(Vec3(0, -0.01, 0)), end.clone().add(Vec3(-0.012, gap * 0.5, -0.006)), a.clone().addScaledVector(dir, 0.01)}, 0.005, d.sk, {.cols = 5});
      // the beater: shorter and thicker than the staff, a little thicker still at its far end
      cyl(d.m("handle"), hung * xf({0, FLAIL.beater / 2, 0}), 0.021, 0.017, FLAIL.beater, d.sk, 8);
    },
  });

  reg({
    .id = "scythe",
    .label = "Scythe",
    .about = "A scythe: a snath of 1.4 m held at its top, a peg lower down for the other hand, and a long curved blade at its heel that lies along the ground to +X of the grip, the way the stroke goes. `Mow` (preferred).",
    .kind = "tool",
    .filed = filed("ancient medieval-machine wasteland"),
    .channels = {{"handle", {.label = "Snath", .color = "#8a6b47", .kind = "plastic"}}, {"blade", {.label = "Blade", .color = "#aeb6bb", .kind = "metal"}}, {"trim", {.label = "Ring", .color = "#565b61", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.014 * d.hand, HEEL = -1.3;
      haft(d.m("handle"), d.sk, r, HEEL, 0.1, {.swell = 1, .bow = 0.05});
      // a peg for the lower hand, and one at the top under the upper
      cyl(d.m("handle"), xf({0, -0.46, 0.06}, {90 * DEG, 0, 0}), r * 0.85, r * 0.85, 0.11, d.sk, 8);
      cyl(d.m("handle"), xf({0, 0.07, 0.05}, {90 * DEG, 0, 0}), r * 0.85, r * 0.85, 0.09, d.sk, 8);
      collar(d.m("trim"), d.sk, r + 0.004, HEEL + 0.03, 0.03);
      // the blade, flat to the ground the snath is held over at about 40 degrees: out to +X and curving forward to its point
      const Mat4 flat = Mat4().makeBasis(Vec3(1, 0, 0), Vec3(0, -0.766, 0.643), Vec3(0, -0.643, -0.766)).setPosition(0, HEEL, 0);
      const V2 tip = d.worn >= 2 ? V2{0.66, 0.0} : V2{0.74, -0.03};
      cut(d.m("blade"), d.sk, {{-0.02, 0.03}, {0.02, 0.075}, {0.25, 0.09}, {0.5, 0.062}, tip, {0.5, 0.012}, {0.25, 0.03}, {0.02, 0.012}}, 0.004, {.m = flat});
      cut(d.m("blade"), d.sk, {{0.02, 0.07}, {0.25, 0.085}, {0.5, 0.058}, {0.5, 0.05}, {0.25, 0.076}, {0.02, 0.062}}, 0.009, {.m = flat});
    },
  });

  reg({
    .id = "sickle",
    .label = "Sickle",
    .about = "A reaping sickle: a short wooden handle and a blade that is half a ring, broad in the middle and drawn out to a point, open to -Z of the grip and its edge on the inside. `Slash`, `Attack`.",
    .kind = "tool",
    .filed = filed("ancient medieval-machine wasteland"),
    .channels = {{"handle", {.label = "Handle", .color = "#6e4a2a", .kind = "plastic"}}, {"blade", {.label = "Blade", .color = "#aeb6bb", .kind = "metal"}}, {"trim", {.label = "Ferrule", .color = "#565b61", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0135 * d.hand;
      rod(d.m("handle"), d.sk, r, -0.095, 0.055, {.r1 = r * 1.15});
      ball(d.m("handle"), xf({0, -0.095, 0}, {0, 0, 0}, {r * 1.25, r, r * 1.25}), d.sk, {.rows = 4, .cols = 8});
      collar(d.m("trim"), d.sk, r + 0.002, 0.05, 0.016);
      // the blade: half a ring from the ferrule round to where it looks back past the hand, broadest in the middle and drawn out to a
      // point (broken short on one that is worn out)
      const int N = 16, n = d.worn >= 2 ? 12 : N;
      const auto at = [&](int i, double off) -> V2 { const double a = (-60 + (180.0 * i) / N) * DEG; return {-0.095 + (0.19 - off) * cos(a), 0.22 + (0.19 - off) * sin(a)}; };
      const auto wide = [&](int i) { return 0.016 * (1 - double(i) / N) + 0.034 * sin((PI * i) / N); };
      List<V2> blade;
      for (int i = 0; i <= n; i++) blade.push_back(at(i, 0));
      for (int i = n < N ? n : n - 1; i >= 0; i--) blade.push_back(at(i, wide(i)));
      cut(d.m("blade"), d.sk, blade, 0.005, {.m = EDGE});
    },
  });

  reg({
    .id = "fireaxe",
    .label = "Fire axe",
    .about = "A fireman's axe, held as the felling `axe` is: a painted head with a broad bit to the grip's +Z and a pick behind it, on a haft with a taped grip. `Chop`.",
    .kind = "tool",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"handle", {.label = "Haft", .color = "#d9b25a", .kind = "plastic"}}, {"head", {.label = "Head", .color = "#b5302a", .kind = "metal"}}, {"edge", {.label = "Edge & pick point", .color = "#c9d0d4", .kind = "metal"}}, {"grip", {.label = "Tape", .color = "#23262b", .kind = "cloth"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0145 * d.hand;
      haft(d.m("handle"), d.sk, r, -0.11, 0.67, {.bow = 0.012});
      if (d.worn < 3) rod(d.m("grip"), d.sk, r * 1.16, -0.08, 0.07);
      // the head: the bit to +Z, flaring; the pick to -Z, drawn to a point
      cut(d.m("head"), d.sk, {{-0.03, 0.585}, {-0.03, 0.635}, {0.02, 0.64}, {0.07, 0.662}, {0.1, 0.685}, {0.1, 0.525}, {0.07, 0.548}, {0.02, 0.57}}, 0.032, {.m = EDGE});
      cut(d.m("head"), d.sk, {{-0.03, 0.632}, {-0.03, 0.588}, {-0.085, 0.598}, {-0.085, 0.618}}, 0.022, {.m = EDGE});
      cut(d.m("edge"), d.sk, {{-0.085, 0.619}, {-0.085, 0.597}, {d.worn >= 2 ? -0.118 : -0.135, 0.6}}, 0.012, {.m = EDGE});
      cut(d.m("edge"), d.sk, {{0.098, 0.687}, {0.118, 0.676}, {0.128, 0.64}, {0.13, 0.6}, {0.126, 0.556}, {0.116, 0.532}, {0.098, 0.523}}, 0.011, {.m = EDGE});
    },
  });

  reg({
    .id = "trowel",
    .label = "Trowel",
    .about = "A garden trowel: a wooden handle in the fist, a cranked neck and a pointed scoop of a blade 12 to 26 cm past the thumb, hollow to the grip's +Z. `Attack`.",
    .kind = "tool",
    .channels = {{"handle", {.label = "Handle", .color = "#6e4a2a", .kind = "plastic"}}, {"blade", {.label = "Blade", .color = "#8f979c", .kind = "metal"}}, {"trim", {.label = "Earth", .color = "#4a382a", .kind = "felt"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.013 * d.hand;
      rod(d.m("handle"), d.sk, r, -0.07, 0.05, {.r1 = r * 0.85});
      ball(d.m("handle"), xf({0, -0.07, 0}, {0, 0, 0}, {r * 1.15, r * 0.8, r * 1.15}), d.sk, {.rows = 4, .cols = 8});
      sweep(d.m("blade"), yz({{0.05, 0}, {0.08, 0}, {0.105, -0.016}, {0.125, -0.018}}), 0.005, d.sk, {.cols = 5, .caps = true});
      // the scoop: a third of a tube drawn to a point (its point worn round on an old one)
      const double tip = d.worn >= 2 ? 0.245 : 0.265;
      lathe(d.m("blade"), {{0.04, 0.115}, {0.042, 0.12}, {0.042, 0.2}, {0.02, tip - 0.012}, {0.003, tip}, {0.001, tip - 0.004}, {0.017, tip - 0.016}, {0.039, 0.2}, {0.039, 0.122}}, xf({0, 0, 0.022}), d.sk, {.cols = 8, .arc = V2{205 * DEG, 335 * DEG}});
      // what it was last in
      ball(d.m("trim"), xf({0.004, 0.2, -0.016}, {0, 0, 0}, {0.016, 0.03, 0.004}), d.sk, {.rows = 3, .cols = 6});
    },
  });

  reg({
    .id = "oar",
    .label = "Oar",
    .about = "An oar for a rowing boat, 2.25 m long: the grip in the fist, a leather collar where it lies in the rowlock 60 cm out past the thumb, and a long flat blade from 1.5 m, its faces to the grip's +Z and -Z, the way it is pulled through the water (the paint gone from its tip when worn, the tip split when old). `Row` (preferred) has one in each hand.",
    .kind = "tool",
    .channels = {{"handle", {.label = "Loom", .color = "#a67c4a", .kind = "plastic"}}, {"main", {.label = "Blade", .color = "#8a5f36", .kind = "plastic"}}, {"trim", {.label = "Collar", .color = "#4a3323", .kind = "leather"}}, {"band", {.label = "Painted tip", .color = "#e9e6df", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.015 * d.hand, T = 2.1;
      rod(d.m("handle"), d.sk, r, -0.15, 0.1);
      rod(d.m("handle"), d.sk, r * 1.35, 0.1, 1.55, {.r1 = r * 1.1});
      rod(d.m("trim"), d.sk, r * 1.55, OAR.lock - 0.07, OAR.lock + 0.07);
      for (double y : {OAR.lock - 0.075, OAR.lock + 0.075}) rod(d.m("trim"), d.sk, r * 1.9, y - 0.008, y + 0.008);
      const Line split = d.worn >= 3 ? Line{{-0.012, T}, {0, T - 0.1}, {0.012, T}} : Line{};
      cut(d.m("main"), d.sk, joined({{{-0.02, 1.5}, {-0.055, 1.62}, {-0.07, 1.8}, {-0.068, T - 0.04}, {-0.045, T}}, split, {{0.045, T}, {0.068, T - 0.04}, {0.07, 1.8}, {0.055, 1.62}, {0.02, 1.5}}}), 0.011);
      if (d.worn < 2) cut(d.m("band"), d.sk, {{-0.0695, T - 0.14}, {-0.0685, T - 0.04}, {-0.0455, T + 0.002}, {0.0455, T + 0.002}, {0.0685, T - 0.04}, {0.0695, T - 0.14}}, 0.013);
      for (double z : {0.004, -0.004}) rod(d.m("handle"), d.sk, r, 1.5, 1.9, {.z = z, .r1 = 0.004, .segs = 6, .flat = 0.5});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"lock", {0, OAR.lock, 0}}, {"blade", {0, 1.85, 0}}}; },
  });

  reg({
    .id = "paddle",
    .label = "Paddle",
    .about = "A long wooden paddle for a raft, a canoe or a punt, 1.65 m from end to end: a shaft with a knob over the top fist and a long blade, its middle 1.3 m down from the fist (-Y) and its faces to the grip's +Z and -Z, the way it is pulled through the water (the paint gone from its tip when worn, the tip split when old). `Paddle`.",
    .kind = "tool",
    .channels = {{"handle", {.label = "Shaft", .color = "#a67c4a", .kind = "plastic"}}, {"main", {.label = "Blade", .color = "#8a5f36", .kind = "plastic"}}, {"band", {.label = "Painted tip", .color = "#b33a32", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.015 * d.hand, B = PADDLE;
      rod(d.m("handle"), d.sk, r, -B + 0.26, 0.07);
      ball(d.m("handle"), xf({0, 0.075, 0}, {0, 0, 0}, {r * 1.5, r * 1.1, r * 1.5}), d.sk, {.rows = 4, .cols = 8});
      const Line split = d.worn >= 3 ? Line{{-0.014, -B - 0.27}, {0, -B - 0.17}, {0.014, -B - 0.27}} : Line{};
      cut(d.m("main"), d.sk, joined({{{-0.02, -B + 0.27}, {-0.07, -B + 0.14}, {-0.088, -B - 0.02}, {-0.085, -B - 0.2}, {-0.05, -B - 0.27}}, split, {{0.05, -B - 0.27}, {0.085, -B - 0.2}, {0.088, -B - 0.02}, {0.07, -B + 0.14}, {0.02, -B + 0.27}}}), 0.012);
      if (d.worn < 2) cut(d.m("band"), d.sk, {{-0.0875, -B - 0.15}, {-0.0865, -B - 0.2}, {-0.051, -B - 0.272}, {0.051, -B - 0.272}, {0.0865, -B - 0.2}, {0.0875, -B - 0.15}}, 0.014);
      // the shaft runs on down the blade as a rib
      for (double z : {0.004, -0.004}) rod(d.m("handle"), d.sk, 0.004, -B - 0.12, -B + 0.27, {.z = z, .r1 = r, .segs = 6, .flat = 0.5});
    },
  });

  reg({
    .id = "seedbag",
    .label = "Seed bag",
    .about = "A sower's bag of sackcloth hung from the fist by a short strap over its open mouth, heaped with seed corn: it hangs to +Z, 30 cm from the fist to its foot, 20 cm across. The seed is a mesh of its own (`seedbag_seed`). `Sow` (preferred) has it in the left hand; `CarryHung`.",
    .kind = "load",
    .filed = filed("ancient medieval-modern wasteland"),
    .channels = {{"main", {.label = "Sackcloth", .color = "#b59a6a", .kind = "felt"}}, {"trim", {.label = "Strap & hem", .color = "#6e5a3c", .kind = "straw"}}, {"seed", {.label = "Seed", .color = "#d9b45a", .kind = "felt"}}},
    .grip = "handle",
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double H = 0.2, RISE = 0.1, DROP = H + RISE;
      const Mat4 at = hung(DROP);
      // a bag that sags: fullest low down, creased in eight, its mouth rolled over
      const auto sag = [](Vec3& q, double a) {
        const double k = 1 + 0.045 * cos(a * 8) * min(1.0, q.y / 0.05);
        q.x *= k, q.z *= k;
      };
      lathe(d.m("main"), {{0, 0}, {0.06, 0.004}, {0.098, 0.045}, {0.102, 0.1}, {0.09, H}, {0.082, H}, {0.092, 0.1}, {0.088, 0.05}, {0, 0.03}}, at, d.sk, {.cols = 16, .warp = sag});
      lathe(d.m("trim"), {{0.082, H - 0.012}, {0.095, H - 0.008}, {0.095, H + 0.004}, {0.082, H + 0.006}}, at, d.sk, {.cols = 16});
      lathe(d.m("seed"), {{0, H - (d.worn >= 2 ? 0.05 : 0.015)}, {0.05, H - (d.worn >= 2 ? 0.055 : 0.022)}, {0.084, H - 0.05}}, at, d.sk, {.cols = 12});
      if (d.worn >= 2) box(d.m("trim"), at * xf({0.1, 0.07, 0}, {0, 0, 0.1}), {0.004, 0.05, 0.045}, d.sk);  // a patch on a bag that has been mended
      sweep(d.m("trim"), bail(0.088, RISE), Girth(0.011, 0.003), d.sk, {.cols = 4, .up = Vec3(1, 0, 0)});
      cyl(d.m("trim"), xf(), 0.009 * d.hand, 0.009 * d.hand, 0.06, d.sk, 6);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.3}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "skinningknife",
    .label = "Skinning knife",
    .about = "A hunter's skinning knife: a short blade of 11 cm with a deep belly and an upswept point, its edge to +Z, in a horn grip with a brass bolster (the point snapped off a torn one). `Slice` (preferred) cuts with it; `Stab` and `Attack` use it as a dagger.",
    .kind = "tool",
    .filed = filed("ancient medieval-modern wasteland"),
    .channels = {{"handle", {.label = "Grip", .color = "#4a3524", .kind = "plastic"}}, {"blade", {.label = "Blade", .color = "#b9bec2", .kind = "metal"}}, {"trim", {.label = "Bolster", .color = "#b08d4a", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.012 * d.hand;
      haft(d.m("handle"), d.sk, r, -0.062, 0.046, {.swell = 1.12, .bow = 0.004});
      rod(d.m("trim"), d.sk, r * 1.22, 0.042, 0.054);
      rod(d.m("trim"), d.sk, r * 1.1, -0.068, -0.06);
      const Line point = d.worn >= 3 ? Line{{0.033, 0.138}, {0.002, 0.13}} : Line{{0.031, 0.143}, {0.014, 0.163}, {-0.004, 0.17}};
      cut(d.m("blade"), d.sk, joined({{{-0.012, 0.052}, {0.012, 0.052}, {0.024, 0.07}, {0.035, 0.095}, {0.038, 0.12}}, point, {{-0.014, 0.13}, {-0.015, 0.09}}}), 0.0042, {.m = EDGE});
    },
  });

  reg({
    .id = "firesteel",
    .label = "Fire steel",
    .about = "A fire steel: a bar of hard steel bent round into a long loop, the fist through it and its flat striking edge before the knuckles (+Z), the ends curled back in two scrolls (rusted through at one scroll when torn). Struck down a flint held in the other hand it throws sparks. `StrikeLight`.",
    .kind = "tool",
    .filed = filed("ancient medieval-steam wasteland"),
    .channels = {{"main", {.label = "Steel", .color = "#6f757b", .kind = "metal"}}},
    .grip = "handle",
    .thick = FistGirth(0.012, 0.019),
    .build = [](const PropDraw& d) {
      const double r = 0.012 * d.hand, Z = 0.042 * d.hand;
      const Vec3 X(1, 0, 0);
      // the back bar in the fist, round each end, and the straight edge that strikes
      sweep(d.m("main"), yz({{-0.05, 0}, {-0.062, 0.012}, {-0.058, Z - 0.006}, {-0.045, Z}, {0.045, Z}, {0.058, Z - 0.006}, {0.062, 0.012}, {0.05, 0}, {-0.05, 0}}), Girth(0.0055, 0.011), d.sk, {.cols = 6, .up = X});
      rod(d.m("main"), d.sk, r * 0.5, -0.05, 0.05);
      for (int s : d.worn >= 3 ? List<int>{1} : List<int>{1, -1}) sweep(d.m("main"), yz({{s * 0.05, 0}, {s * 0.066, -0.006}, {s * 0.07, -0.02}, {s * 0.058, -0.026}}), [](double f) { return Girth(0.0036 - 0.0015 * f, 0.007 - 0.003 * f); }, d.sk, {.cols = 5, .up = X});
    },
  });
}
}  // namespace fx
