#include "home.h"

// The rest of a house: wash day, the dressing table, wool work, the nursery, what is lit and what is rung.

namespace fx {
void bring_props_home() {
  using namespace props;

  reg({
    .id = "washtub",
    .label = "Wash tub",
    .about = "A round tub of staves on a three-legged stool, its rim 74 cm up and 62 cm across, full of suds (`washtub_water`, `washtub_suds`), a shirt over its far side. It stands before whoever washes, who is at its -Z; the `washboard` stands in it. `WashClothes`.",
    .kind = "stand",
    .filed = filed("ancient medieval-machine wasteland"),
    .channels = {{"main", {.label = "Staves", .color = "#a98a5c", .kind = "plastic"}}, {"trim", {.label = "Hoops", .color = "#5b6066", .kind = "metal"}}, {"leg", {.label = "Stool", .color = "#7b5a38", .kind = "plastic"}}, {"water", {.label = "Water", .color = "#a9c4cc", .kind = "glass"}}, {"suds", {.label = "Suds", .color = "#f3f6f7", .kind = "felt"}}, {"cloth", {.label = "Shirt", .color = "#d8cdb4", .kind = "cloth"}}},
    .grip = "item",
    .tall = WASHTUB.rim,
    .build = [](const PropDraw& d) {
      const double H = WASHTUB.rim, S = WASHTUB.stool, W = WASHTUB.water, R = WASHTUB.across / 2, R0 = R - 0.05;
      const auto stave = [R0](Vec3& q, double a) { if (int(round((a / TAU) * 32)) % 2 && hypot(q.x, q.z) > R0 - 0.01) q.x *= 0.982, q.z *= 0.982; };
      lathe(d.m("main"), {{0, S + 0.02}, {R0, S + 0.02}, {R, H}, {R - 0.022, H}, {R0 - 0.02, S + 0.05}, {0, S + 0.05}}, xf(), d.sk, {.cols = 32, .warp = stave});
      for (double y : {S + 0.07, H - 0.07}) sweep(d.m("trim"), ring(y, R0 + ((R - R0) * (y - S - 0.02)) / (H - S - 0.02) + 0.003, 24), Girth(0.004, 0.015), d.sk, {.closed = true, .cols = 4});
      lathe(d.m("water"), {{R - 0.032, W}, {0, W}}, xf(), d.sk, {.cols = 24});
      for (int i = 0; i < 16; i++) {
        const double a = i * 2.4 + 0.5, r = 0.06 + 0.185 * sqrt((i % 8) / 8.0), broad = 0.034 + (i % 3) * 0.013;
        ball(d.m("suds"), xf({cos(a) * r, W + 0.004, sin(a) * r}, {0, 0, 0}, {broad, 0.017 + (i % 4) * 0.006, broad}), d.sk, {.rows = 4, .cols = 8});
      }
      // the stool under it
      cyl(d.m("leg"), xf({0, S, 0}), 0.2, 0.2, 0.04, d.sk, 14);
      for (int i = 0; i < 3; i++) {
        const double a = (i / 3.0) * TAU + PI / 2;
        sweep(d.m("leg"), {Vec3(cos(a) * 0.13, S - 0.01, sin(a) * 0.13), Vec3(cos(a) * 0.23, 0.0, sin(a) * 0.23)}, 0.021, d.sk, {.cols = 7, .caps = true});
      }
      // what waits its turn, over the far edge
      List<Vec3> over;
      for (const auto& [y, z] : Line{{W + 0.005, R - 0.11}, {H - 0.012, R - 0.045}, {H + 0.012, R - 0.008}, {H - 0.02, R + 0.022}, {H - 0.13, R + 0.018}, {H - (d.worn >= 2 ? 0.2 : 0.24), R + 0.004}}) over.emplace_back(0.08, y, z);
      sweep(d.m("cloth"), over, [](double f) { return Girth(0.09 + 0.02 * sin(f * 9), 0.0075); }, d.sk, {.cols = 8, .caps = true, .up = Vec3(1, 0, 0)});
    },
  });

  reg({
    .id = "washboard",
    .label = "Washboard",
    .about = "A ribbed zinc board in a wooden frame with two feet and a rail across its top, 56 cm tall and 32 wide: it stands on its feet, its ribs to -Z and leaning back from whoever scrubs on it. In the `washtub`: `WashClothes`.",
    .kind = "stand",
    .filed = filed("sail-machine wasteland"),
    .channels = {{"main", {.label = "Frame", .color = "#a4793f", .kind = "plastic"}}, {"metal", {.label = "Ribs", .color = "#b3bcc2", .kind = "metal"}}},
    .grip = "item",
    .tall = 0.56,
    .build = [](const PropDraw& d) {
      const double H = 0.56, W = 0.32;
      for (int s : {-1, 1}) box(d.m("main"), xf({s * (W / 2 - 0.018), H / 2, 0}), {0.036, H, 0.03}, d.sk);
      box(d.m("main"), xf({0, H - 0.05, 0}), {W - 0.06, 0.1, 0.024}, d.sk);
      box(d.m("main"), xf({0, 0.115, 0}), {W - 0.06, 0.03, 0.024}, d.sk);
      box(d.m("metal"), xf({0, 0.29, 0.003}), {W - 0.066, 0.33, 0.006}, d.sk);
      const int n = 13;
      for (int i = 0; i < n; i++) if (d.worn < 3 || i % 5 != 3) cyl(d.m("metal"), xf({0, 0.145 + (i / (n - 1.0)) * 0.3, -0.004}, {0, 0, 90 * DEG}), 0.0088, 0.0088, W - 0.07, d.sk, 6);
    },
  });

  reg({
    .id = "featherduster",
    .label = "Feather duster",
    .about = "A bunch of soft feathers on a turned handle, their ends 36 cm out past the thumb (thin on an old one). `Dust`.",
    .kind = "tool",
    .filed = filed("renaissance-modern"),
    .channels = {{"handle", {.label = "Handle", .color = "#6e4427", .kind = "plastic"}}, {"main", {.label = "Feathers", .color = "#8a7462", .kind = "felt"}}, {"trim", {.label = "Under-feathers", .color = "#cdbfae", .kind = "felt"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0105 * d.hand;
      lathe(d.m("handle"), {{0, -0.1}, {r * 1.1, -0.095}, {r * 0.8, -0.08}, {r, -0.05}, {r, 0.045}, {r * 0.8, 0.07}, {r * 1.25, 0.085}, {r * 1.25, 0.1}, {0, 0.105}}, xf(), d.sk, {.cols = 8});
      // a bundle of them: a ring of long ones, a ring of short ones outside it, each a broad blade with a round end, laid over the next
      const auto bundle = [&](const char* ch, int n, double from, double out, double top, double w) {
        for (int i = 0; i < n; i++) {
          const double a = (double(i) / n) * TAU + from, c = cos(a), s = sin(a), up = top - 0.018 * ((i * 5) % 3);
          List<Vec3> line;
          for (const auto& [r, y] : Line{{0.008, 0.09}, {out * 0.62, 0.14}, {out, 0.2}, {out * 1.06, 0.26}, {out * 0.86, up}}) line.emplace_back(c * r, y, s * r);
          sweep(d.m(ch), line, [&](double f) { return Girth(0.005 + w * sqrt(max(0, sin(PI * min(1, 0.06 + 0.94 * pow(f, 0.8))))), 0.008); }, d.sk, {.cols = 6, .caps = true, .up = Vec3(-s, 0, c)});
        }
      };
      if (d.worn >= 3) bundle("trim", 5, 0.2, 0.03, 0.33, 0.017), bundle("main", 7, 0, 0.05, 0.27, 0.018);
      else bundle("trim", 8, 0.2, 0.034, 0.36, 0.024), bundle("main", 11, 0, 0.06, 0.3, 0.027);
    },
  });

  reg({
    .id = "matchbox",
    .label = "Box of matches",
    .about = "A small box of matches on the open hand, pushed half open on a row of red heads, one match lying across it: 5 by 8 cm. `Give`, `Take`.",
    .kind = "tool",
    .filed = filed("steam-modern wasteland"),
    .channels = {{"main", {.label = "Sleeve", .color = "#b5432f", .kind = "cloth"}}, {"trim", {.label = "Tray & label", .color = "#e6dcc0", .kind = "cloth"}}, {"wood", {.label = "Matches", .color = "#d9bd85", .kind = "plastic"}}, {"head", {.label = "Heads", .color = "#7a2320", .kind = "plastic"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 lie = onPalm();
      const double W = 0.05, L = 0.076, T = 0.018, out = 0.03;
      const auto put = [&](double x, double y, double z, double a = 0) { return lie * xf({x, y, z}, {0, 0, a}); };
      // the sleeve, and the tray out of it to the fingertips
      box(d.m("main"), put(0, 0, T / 2), {W, L, T}, d.sk);
      box(d.m("trim"), put(0, 0.004, T + 0.0004), {W - 0.012, L - 0.026, 0.001}, d.sk);
      ball(d.m("main"), put(0, 0.004, T + 0.001) * xf({0, 0, 0}, {0, 0, 0}, {0.012, 0.016, 0.0008}), d.sk, {.rows = 3, .cols = 8});
      box(d.m("trim"), put(0, L / 2 + out / 2, 0.003), {W - 0.004, out, 0.004}, d.sk);
      for (int s : {-1, 1}) box(d.m("trim"), put(s * (W / 2 - 0.003), L / 2 + out / 2, T / 2 - 0.001), {0.002, out, T - 0.004}, d.sk);
      box(d.m("trim"), put(0, L / 2 + out, T / 2 - 0.001), {W - 0.004, 0.002, T - 0.004}, d.sk);
      const int n = d.worn >= 2 ? 3 : 7;
      for (int i = 0; i < n; i++) {
        const double x = -0.018 + i * 0.006;
        box(d.m("wood"), put(x, L / 2 + 0.011, 0.01), {0.0032, 0.024, 0.0032}, d.sk);
        ball(d.m("head"), put(x, L / 2 + 0.0235, 0.01) * xf({0, 0, 0}, {0, 0, 0}, {0.0032, 0.0042, 0.0032}), d.sk, {.rows = 3, .cols = 5});
      }
      box(d.m("wood"), put(-0.002, -0.004, T + 0.003, 0.9), {0.0034, 0.052, 0.0034}, d.sk);
      ball(d.m("head"), put(-0.002, -0.004, T + 0.003, 0.9) * xf({0, 0.027, 0}, {0, 0, 0}, {0.0038, 0.005, 0.0038}), d.sk, {.rows = 3, .cols = 5});
    },
  });

  reg({
    .id = "chamberstick",
    .label = "Chamber stick",
    .about = "A candle in a broad low dish with a ring to carry it by, for the way up to bed: the fist has the ring, the dish is ahead of it to +Z, the flame 19 cm above the fist (a stub once it is not new). `HoldTorch`, `Bless`.",
    .kind = "light",
    .filed = filed("medieval-machine wasteland"),
    .channels = {{"main", {.label = "Dish & ring", .color = "#a9824a", .kind = "metal"}}, {"wax", {.label = "Candle", .color = "#ece4cf", .kind = "plastic"}}, {"glow", {.label = "Flame", .color = "#ffc24a", .kind = "glow"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double Z = 0.105, F = -0.024, top = d.worn >= 2 ? 0.075 : 0.15;
      const Mat4 at = xf({0, 0, Z});
      lathe(d.m("main"), {{0, F}, {0.05, F}, {0.072, F + 0.012}, {0.075, F + 0.02}, {0.071, F + 0.02}, {0.05, F + 0.006}, {0.018, F + 0.006}, {0.014, F + 0.014}, {0.0145, F + 0.044}, {0.02, F + 0.047}, {0.0125, F + 0.048}, {0, F + 0.044}}, at, d.sk, {.cols = 18});
      // the ring at its side, in the fist, and the tongue the thumb lies on
      List<Vec3> hoop;
      for (const auto& [a, b] : arc(0, 0, 0.021, -160, 160, 10)) hoop.emplace_back(0, b, -a + 0.004);
      sweep(d.m("main"), hoop, 0.0042, d.sk, {.cols = 6});
      sweep(d.m("main"), yz({{0.007, 0.024}, {-0.004, 0.034}}), 0.0046, d.sk, {.cols = 6});
      lathe(d.m("wax"), {{0.0115, F + 0.044}, {0.0115, top}, {0.008, top + 0.002}, {0, top - 0.002}}, at, d.sk, {.cols = 8});
      ball(d.m("wax"), at * xf({0.011, top - 0.022, 0.003}, {0, 0, 0}, {0.0038, 0.016, 0.0038}), d.sk, {.rows = 4, .cols = 5});
      cyl(d.m("main"), at * xf({0, top + 0.004, 0}), 0.0008, 0.0012, 0.012, d.sk, 4);
      ball(d.m("glow"), at * xf({0, top + 0.024, 0}, {0, 0, 0}, {0.0085, 0.021, 0.0085}), d.sk, {.rows = 5, .cols = 6, .warp = [](Vec3& q) { if (q.y > 0) q.x *= 1 - 0.7 * q.y, q.z *= 1 - 0.7 * q.y; }});
    },
  });

  reg({
    .id = "pillow",
    .label = "Pillow",
    .about = "A feather pillow in a striped tick with a frill along its ends, 56 by 40 cm, borne upright against the chest: its middle 24 cm under the grip point. `CarryArms`.",
    .kind = "load",
    .filed = filed("ancient medieval-modern"),
    .channels = {{"main", {.label = "Pillow", .color = "#e7e2d4", .kind = "cloth"}}, {"trim", {.label = "Stripes & frill", .color = "#7f93a8", .kind = "cloth"}}},
    .grip = "handle",
    .thick = 0.014,
    .build = [](const PropDraw& d) {
      const double W = 0.56, H = 0.4, T = d.worn >= 2 ? 0.055 : 0.078;
      const Mat4 at = xf({0, -0.045 - H / 2, 0});
      const auto plump = [](Vec3& q) {
        const double x = sign(q.x) * pow(abs(q.x), 0.42), y = sign(q.y) * pow(abs(q.y), 0.42);
        q.x = x * (1 - 0.07 * (1 - y * y)), q.y = y * (1 - 0.09 * (1 - x * x)), q.z *= 1 + 0.1 * sin(x * 5) * cos(y * 4);
      };
      ball(d.m("main"), at * xf({0, 0, 0}, {0, 0, 0}, {W / 2, H / 2, T}), d.sk, {.rows = 14, .cols = 24, .warp = plump});
      // the stripes of the tick: the same shape a hair bigger, a slice of it each
      for (double x : {-0.5, 0.0, 0.5}) for (int s : {-1, 1}) {
        List<Vec3> line;
        for (int i = 0; i < 11; i++) {
          const double y = -0.88 + (i / 10.0) * 1.76, k = max(0, 1 - pow(pow(abs(x), 1 / 0.42), 2) - pow(pow(abs(y), 1 / 0.42), 2));
          line.push_back(Vec3(x * (W / 2) * (1 - 0.07 * (1 - y * y)), y * (H / 2) * (1 - 0.09 * (1 - x * x)), s * T * sqrt(k) * (1 + 0.1 * sin(x * 5) * cos(y * 4))).applyMatrix4(at));
        }
        sweep(d.m("trim"), line, Girth(0.008, 0.002), d.sk, {.cols = 4, .up = Vec3(1, 0, 0)});
      }
      for (int s : {-1, 1}) {
        List<Vec3> edge;
        for (int i = 0; i < 17; i++) {
          const double y = (i / 8.0 - 1) * 0.94;
          edge.push_back(Vec3(s * ((W / 2) * (1 - 0.07 * (1 - y * y)) + 0.004), (y * H) / 2, 0.007 * (i % 2 ? 1 : -1)).applyMatrix4(at));
        }
        sweep(d.m("trim"), edge, Girth(0.0035, 0.015), d.sk, {.cols = 4, .caps = true, .up = Vec3(0, 0, 1)});
      }
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, -0.445, 0}}, {"up", {0, 1, 0}}, {"middle", {0, -0.245, 0}}}; },
  });

  reg({
    .id = "clothesiron",
    .label = "Clothes iron",
    .about = "A flat iron with a wooden handle over it, its sole 10.5 cm from the fist to +Z and its point to +Y: turn +Z down to press with it. `Iron`, over cloth laid on a table; it hangs from the fist in `CarryHung`.",
    .kind = "tool",
    .filed = filed("renaissance-modern wasteland"),
    .channels = {{"main", {.label = "Iron", .color = "#4a4e54", .kind = "metal"}}, {"trim", {.label = "Sole", .color = "#b9c0c6", .kind = "metal"}}, {"handle", {.label = "Handle", .color = "#7a4a2a", .kind = "plastic"}}},
    .grip = "handle",
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double S = IRON.sole, L = IRON.length;
      const Mat4 at = xf({0, 0.012, S}, {-90 * DEG, 0, 0});
      // the plan of it: square at the heel, its sides bowed to a point (x across, z back in the frame that stands on the sole)
      const auto lay = [&](const char* ch, double k, double y, double h) {
        Line plan = {{-0.046, -L / 2}, {-0.05, -L / 2 + 0.03}, {-0.047, 0.01}, {-0.032, 0.055}, {-0.012, 0.086}, {0, L / 2}, {0.012, 0.086}, {0.032, 0.055}, {0.047, 0.01}, {0.05, -L / 2 + 0.03}, {0.046, -L / 2}};
        for (auto& [x, z] : plan) x *= k, z *= k;
        cut(d.m(ch), d.sk, plan, h, {.m = at * xf({0, y, 0}, {-90 * DEG, 0, 0})});
      };
      lay("trim", 1, 0.004, 0.008);
      lay("main", 0.94, 0.02, 0.026);
      lay("main", 0.8, 0.037, 0.01);
      for (double y : {-0.052, 0.048}) sweep(d.m("main"), yz({{y * 0.9 + 0.012, S - 0.036}, {y + 0.012, 0.034}, {y + (y > 0 ? 0.006 : -0.004), 0.004}}), Girth(0.008, 0.005), d.sk, {.cols = 6, .up = Vec3(1, 0, 0)});
      lathe(d.m("handle"), {{0, -0.066}, {0.009, -0.064}, {0.0125 * d.hand, -0.05}, {0.0135 * d.hand, 0}, {0.0125 * d.hand, 0.05}, {0.009, 0.064}, {0, 0.066}}, xf(), d.sk, {.cols = 8});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0.012, IRON.sole}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "spindle",
    .label = "Drop spindle",
    .about = "A drop spindle on its thread: a cloud of combed wool in the fist, the thread 40 cm down from it, and the stick with the yarn wound on it and a round whorl near its foot. It hangs to +Z, its foot 68 cm from the fist. `Spin` (the other hand twirls it by the foot).",
    .kind = "tool",
    .filed = filed("ancient medieval-steam | prehistoric norse"),
    .channels = {{"main", {.label = "Stick", .color = "#a9783f", .kind = "plastic"}}, {"trim", {.label = "Whorl", .color = "#8a5a3a", .kind = "plastic"}}, {"wool", {.label = "Wool & yarn", .color = "#e4dcc8", .kind = "felt"}}},
    .grip = "handle",
    .thick = 0.012,
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double W = SPINDLE.whorl, F = SPINDLE.foot;
      const Mat4 at = xf({0, 0, F}, {-90 * DEG, 0, 0});
      // the wool: a tuft each side of the fist, drawn to a thread under it
      ball(d.m("wool"), xf({0.004, 0.062, -0.004}, {0.3, 0, 0}, {0.026, 0.044, 0.03}), d.sk, {.rows = 6, .cols = 9, .warp = [](Vec3& q) { q.x += 0.12 * sin(q.y * 7) + 0.1 * cos(q.z * 6); }});
      ball(d.m("wool"), xf({0, -0.052, 0.004}, {-0.3, 0, 0}, {0.019, 0.028, 0.02}), d.sk, {.rows = 6, .cols = 8, .warp = [](Vec3& q) { q.x += 0.12 * sin(q.y * 6); }});
      cyl(d.m("wool"), xf(), 0.011, 0.011, 0.09, d.sk, 7);
      sweep(d.m("wool"), yz({{0, 0.004}, {0, 0.04}, {0, 0.1}, {0, 0.42}}), [](double f) { return max(0.0013, 0.009 * (1 - 5 * f)); }, d.sk, {.cols = 5});
      // the spindle, y up from its foot
      lathe(d.m("main"), {{0, 0}, {0.0035, 0.004}, {0.0052, 0.1}, {0.0052, 0.18}, {0.003, 0.262}, {0, 0.264}}, at, d.sk, {.cols = 6});
      lathe(d.m("trim"), {{0.005, F - W - 0.013}, {0.024, F - W - 0.012}, {0.032, F - W - 0.003}, {0.032, F - W + 0.003}, {0.02, F - W + 0.011}, {0.005, F - W + 0.012}}, at, d.sk, {.cols = 14});
      const Line yarn = d.worn >= 2 ? Line{{0.005, F - W + 0.014}, {0.011, F - W + 0.02}, {0.005, F - W + 0.05}} : Line{{0.005, F - W + 0.012}, {0.024, F - W + 0.018}, {0.02, F - W + 0.034}, {0.005, F - W + 0.072}};
      lathe(d.m("wool"), yarn, at, d.sk, {.cols = 10});
    },
  });

  reg({
    .id = "knitting",
    .label = "Knitting",
    .about = "A wooden knitting needle with a hand of knitting on it, ribbed and striped: the needle in the left fist, its point 15 cm out past the thumb, the piece hanging to +Z from the stitches on it, 24 cm of it, and the yarn off its end. The other needle is the `knitneedle`: `Knit`.",
    .kind = "tool",
    .filed = filed("medieval-modern"),
    .channels = {{"main", {.label = "Needle", .color = "#b98a4e", .kind = "plastic"}}, {"wool", {.label = "Wool", .color = "#9a3b3b", .kind = "felt"}}, {"trim", {.label = "Stripes", .color = "#e2d6bc", .kind = "felt"}}},
    .grip = "handle",
    .thick = 0.01,
    .build = [](const PropDraw& d) {
      rod(d.m("main"), d.sk, 0.0036, -0.11, NEEDLE - 0.02, {.segs = 6});
      rod(d.m("main"), d.sk, 0.0036, NEEDLE - 0.02, NEEDLE, {.r1 = 0.0006, .segs = 6});
      ball(d.m("main"), xf({0, -0.112, 0}, {0, 0, 0}, 0.0075), d.sk, {.rows = 4, .cols = 7});
      // the stitches on the needle, and the piece below them in ribs, a stripe of the second colour in it
      const double y0 = 0.046, y1 = 0.128, H = 0.24;
      const int rows = d.worn >= 2 ? 5 : 8, n = 10;
      for (int i = 0; i < 9; i++) sweep(d.m("wool"), ring(y0 + 0.004 + (i / 8.0) * (y1 - y0 - 0.008), 0.0058, 7), 0.0026, d.sk, {.closed = true, .cols = 4});
      for (int r = 0; r < rows; r++) {
        const double z0 = 0.004 + (r / 8.0) * H, h = H / 8, wide = 0.052 * (r / 8.0);
        const bool stripe = r == 3 || r == 5;
        for (int i = 0; i < n; i++) {
          const double y = y0 - wide + ((i + 0.5) / n) * (y1 - y0 + wide * 1.2);
          ball(d.m(stripe ? "trim" : "wool"), xf({0.004 * sin(r * 0.9 + i * 0.6), y, z0 + h / 2}, {0, 0, 0}, {0.0052, ((y1 - y0 + wide * 1.2) / n) * 0.62, h * 0.62}), d.sk, {.rows = 4, .cols = 6});
        }
      }
      // the yarn, from the last stitch away to its ball
      sweep(d.m("wool"), {Vec3(0, y1, 0.004), Vec3(0.01, y1 + 0.02, 0.05), Vec3(0.012, y1 + 0.014, 0.16), Vec3(0.01, y1 - 0.01, 0.3)}, 0.0021, d.sk, {.cols = 4});
      ball(d.m("wool"), xf({0.01, y1 - 0.012, 0.335}, {0, 0, 0}, 0.036), d.sk, {.rows = 6, .cols = 9});
      for (double a : {0.2, 1.2, 2.2}) sweep(d.m("trim"), through(xf({0.01, y1 - 0.012, 0.335}, {a, a * 1.3, 0}), ring(0, 0.0362, 10)), 0.0016, d.sk, {.closed = true, .cols = 3});
    },
  });

  reg({
    .id = "knitneedle",
    .label = "Knitting needle",
    .about = "The second needle of the `knitting`, in the right fist: its point 15 cm out past the thumb. `Knit`.",
    .kind = "tool",
    .filed = filed("medieval-modern"),
    .channels = {{"main", {.label = "Needle", .color = "#b98a4e", .kind = "plastic"}}},
    .grip = "handle",
    .thick = 0.01,
    .build = [](const PropDraw& d) {
      rod(d.m("main"), d.sk, 0.0036, -0.11, NEEDLE - 0.02, {.segs = 6});
      rod(d.m("main"), d.sk, 0.0036, NEEDLE - 0.02, NEEDLE, {.r1 = 0.0006, .segs = 6});
      ball(d.m("main"), xf({0, -0.112, 0}, {0, 0, 0}, 0.0075), d.sk, {.rows = 4, .cols = 7});
    },
  });

  reg({
    .id = "comb",
    .label = "Comb",
    .about = "A comb of horn 19 cm long, held by its end: its teeth from the thumb outwards, their points to +Z (gaps in an old one). `Comb`.",
    .kind = "tool",
    .channels = {{"main", {.label = "Comb", .color = "#8a6238", .kind = "plastic"}}, {"trim", {.label = "Band", .color = "#d9c48a", .kind = "metal"}}},
    .grip = "handle",
    .thick = 0.01,
    .build = [](const PropDraw& d) {
      box(d.m("main"), xf({0, 0.055, -0.004}), {0.0065, 0.21, 0.02}, d.sk);
      ball(d.m("main"), xf({0, -0.05, -0.004}, {0, 0, 0}, {0.0033, 0.012, 0.01}), d.sk, {.rows = 5, .cols = 8});
      box(d.m("trim"), xf({0, 0.042, -0.004}), {0.008, 0.005, 0.022}, d.sk);
      const int n = 17;
      for (int i = 0; i < n; i++) {
        if (d.worn >= 3 && (i % 6 == 2 || i == 9)) continue;
        const double y = 0.054 + (i / (n - 1.0)) * 0.102;
        const bool end = i == 0 || i == n - 1;
        box(d.m("main"), xf({0, y, 0.006 + COMB.teeth / 2 - 0.004}), {end ? 0.0062 : 0.0042, end ? 0.006 : 0.0036, COMB.teeth}, d.sk);
      }
    },
  });

  reg({
    .id = "hairbrush",
    .label = "Hair brush",
    .about = "A hair brush with an oval back and a turned handle, its bristles to +Z, 10 cm out past the thumb. `Comb`.",
    .kind = "tool",
    .filed = filed("ancient medieval-modern"),
    .channels = {{"main", {.label = "Back & handle", .color = "#6a3f2a", .kind = "plastic"}}, {"trim", {.label = "Bristles", .color = "#e0d2ae", .kind = "straw"}}, {"metal", {.label = "Inlay", .color = "#c7a24c", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double g = 0.0105 * d.hand, C = COMB.at + 0.004;
      lathe(d.m("main"), {{0, -0.075}, {g * 0.9, -0.07}, {g, -0.045}, {g * 0.85, 0.005}, {g * 0.6, 0.042}, {g * 0.9, 0.056}}, xf({0, 0, 0}, {0, 0, 0}, {1, 1, 0.8}), d.sk, {.cols = 8});
      ball(d.m("main"), xf({0, C, -0.002}, {0, 0, 0}, {0.031, 0.056, 0.0085}), d.sk, {.rows = 7, .cols = 14, .warp = [](Vec3& q) { q.z = sign(q.z) * pow(abs(q.z), 0.6); }});
      List<Vec3> inlay = ring(0, 1, 16);
      for (Vec3& p : inlay) p.set(p.x * 0.021, C + p.z * 0.042, -0.0098);
      sweep(d.m("metal"), inlay, 0.0018, d.sk, {.closed = true, .cols = 4});
      const double splay = d.worn >= 2 ? 0.45 : 0.16;
      for (int j = -4; j <= 4; j++) for (int i = -2; i <= 2; i++) {
        const double x = i * 0.0098 + (j % 2 ? 0.0049 : 0), y = j * 0.0108;
        if (pow(x / 0.026, 2) + pow(y / 0.05, 2) > 1 || (d.worn >= 3 && (i + j * 3 + 12) % 4 == 0)) continue;
        box(d.m("trim"), xf({x, C + y, 0.013}, {-y * splay * 12, x * splay * 14, 0}), {0.0042, 0.0042, 0.018}, d.sk);
      }
    },
  });

  reg({
    .id = "razor",
    .label = "Razor",
    .about = "A cut-throat razor opened out, its tang in the fist and its scales folded back over the knuckles: the blade 5 to 12 cm out past the thumb, its edge to +Z. `Shave`, with the `handmirror`.",
    .kind = "tool",
    .filed = filed("ancient medieval-modern wasteland"),
    .channels = {{"main", {.label = "Blade", .color = "#c9d0d6", .kind = "metal"}}, {"handle", {.label = "Scales", .color = "#e4dcc4", .kind = "plastic"}}, {"trim", {.label = "Pins", .color = "#b58f3f", .kind = "metal"}}},
    .grip = "handle",
    .thick = 0.012,
    .build = [](const PropDraw& d) {
      const Line nick = d.worn >= 3 ? Line{{0.02, 0.1}, {0.014, 0.096}, {0.02, 0.091}} : Line{};
      cut(d.m("main"), d.sk, joined({{{-0.007, 0.045}, {-0.007, 0.128}, {0.002, 0.131}, {0.018, 0.124}}, nick, {{RAZOR.edge, 0.054}, {0.008, 0.044}}}), 0.0042, {.m = xf({0, 0, 0}, {0, -90 * DEG, 0})});
      rod(d.m("main"), d.sk, 0.005, -0.052, 0.05, {.segs = 6, .flat = 1.2});
      // the scales, turned right back: down past the little finger
      for (int s : {-1, 1}) sweep(d.m("handle"), {Vec3(s * 0.0055, 0.04, -0.004), Vec3(s * 0.0058, -0.02, -0.016), Vec3(s * 0.0056, -0.09, -0.016), Vec3(s * 0.0052, -0.122, -0.004)}, Girth(0.0018, 0.0075), d.sk, {.cols = 6, .caps = true, .up = Vec3(1, 0, 0)});
      for (const auto& [y, z] : Line{{0.034, -0.005}, {-0.116, -0.007}}) cyl(d.m("trim"), xf({0, y, z}, {0, 0, 90 * DEG}), 0.0036, 0.0036, 0.016, d.sk, 7);
    },
  });

  reg({
    .id = "handbell",
    .label = "Hand bell",
    .about = "A brass bell on a turned handle, held by the handle: its mouth 17.5 cm out past the thumb and 11 cm across, the clapper a part of its own (part `clapper`) that swings in it. A town crier's, a school's, a butler's. `RingBell`.",
    .kind = "tool",
    .filed = filed("medieval-modern wasteland"),
    .channels = {{"main", {.label = "Bell", .color = "#c79b41", .kind = "metal"}}, {"handle", {.label = "Handle", .color = "#4c2f1f", .kind = "plastic"}}, {"trim", {.label = "Clapper", .color = "#4a4f55", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0115 * d.hand, H = HANDBELL;
      lathe(d.m("handle"), {{0, -0.082}, {r * 1.1, -0.078}, {r * 1.25, -0.066}, {r * 0.85, -0.05}, {r * 1.1, -0.01}, {r, 0.03}, {r * 0.75, 0.05}, {r * 1.2, 0.056}, {r * 1.2, 0.064}, {0, 0.066}}, xf(), d.sk, {.cols = 9});
      lathe(d.m("main"), {{0, 0.064}, {0.012, 0.064}, {0.024, 0.07}, {0.032, 0.086}, {0.035, 0.112}, {0.041, 0.142}, {0.054, H - 0.006}, {0.055, H}, {0.051, H}, {0.037, 0.142}, {0.031, 0.112}, {0.027, 0.088}, {0, 0.074}}, xf(), d.sk, {.cols = 18});
      for (double y : {0.1, H - 0.016}) sweep(d.m("main"), ring(y, y < 0.12 ? 0.0345 : 0.0492, 18), 0.0018, d.sk, {.closed = true, .cols = 4});
      Sink& c = d.part("clapper")("trim");
      rod(c, d.sk, 0.0032, 0.078, 0.16, {.segs = 5});
      ball(c, xf({0, 0.164, 0}, {0, 0, 0}, {0.012, 0.013, 0.012}), d.sk, {.rows = 5, .cols = 8});
    },
    .moves = {{"clapper", {.about = "the clapper: against the near lip of the bell, or swung over to the far one", .at = {0, 0.078, 0}, .turn = V3{46, 0, 0}}}},
  });

  reg({
    .id = "parasol",
    .label = "Parasol",
    .about = "A sunshade of thin stuff with a scalloped, fringed edge on a slim shaft, a knob to its handle: 80 cm across, its top 78 cm over the fist (a panel gone from a torn one). `Umbrella`.",
    .kind = "tool",
    .filed = filed("eastasia southasia ancient medieval | sail-machine"),
    .channels = {{"main", {.label = "Canopy", .color = "#e7cfc4", .kind = "cloth"}}, {"trim", {.label = "Edge & bands", .color = "#b5646a", .kind = "cloth"}}, {"handle", {.label = "Shaft & knob", .color = "#a87b4a", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0095 * d.hand, TOP = 0.76, R = 0.42;
      lathe(d.m("handle"), {{0, -0.108}, {0.012, -0.104}, {0.015, -0.092}, {0.009, -0.078}, {r, -0.06}, {r, 0.06}, {0.0052, 0.09}, {0.0052, TOP + 0.03}, {0.002, TOP + 0.06}, {0, TOP + 0.06}}, xf(), d.sk, {.cols = 8});
      const Line dome = {{0, TOP + 0.004}, {0.12, TOP - 0.02}, {0.24, TOP - 0.066}, {0.34, TOP - 0.124}, {R, TOP - 0.19}};
      const int n = 12;
      const auto scallop = [n](Vec3& q, double a) {
        const double o = hypot(q.x, q.z);
        if (o > 0.3) q.y += (o > 0.4 ? 0.022 : 0.006) * abs(sin((a * n) / 2)) - 0.004;
      };
      const LatheOpts stuff{.cols = 48, .arc = arcIf(d.worn >= 3, {TAU / n, TAU}), .warp = scallop};
      Line under(dome.begin(), dome.end() - 1);
      for (auto& [x, y] : under) x = max(0, x - 0.004), y = y - 0.006;
      lathe(d.m("main"), joined({dome, reversed(under)}), xf(), d.sk, stuff);
      lathe(d.m("trim"), {{0.27, TOP - 0.077}, {0.272, TOP - 0.077 + 0.0035}, {0.306, TOP - 0.1 + 0.0035}, {0.308, TOP - 0.103}}, xf(), d.sk, stuff);
      // the fringe under its edge
      for (int i = d.worn >= 3 ? 3 : 0; i < 36; i++) {
        const double a = (i / 36.0) * TAU, y = TOP - 0.19 + 0.022 * abs(sin((a * n) / 2)) - 0.004;
        box(d.m("trim"), xf({cos(a) * R, y - 0.013, sin(a) * R}, {0, -a, 0}), {0.003, 0.03, 0.022}, d.sk);
      }
      for (int k = 0; k < 6; k++) {
        const double a = (k / 6.0) * TAU, c = cos(a), z = sin(a);
        sweep(d.m("handle"), {Vec3(c * 0.008, 0.48, z * 0.008), Vec3(c * 0.23, TOP - 0.07, z * 0.23)}, 0.0023, d.sk, {.cols = 4});
      }
      cyl(d.m("handle"), xf({0, 0.48, 0}), 0.01, 0.01, 0.026, d.sk, 8);
    },
  });

  reg({
    .id = "baby",
    .label = "Baby in swaddling",
    .about = "A sleeping baby wrapped to the chin in a blanket, a band wound round it and a cap on its head: 50 cm long, the crown to +Y and the face to +Z, its middle at the origin. It is borne on the chest in both arms (`Cradle`), its head in the crook of the left one.",
    .kind = "load",
    .channels = {{"main", {.label = "Blanket", .color = "#e4d9c0", .kind = "cloth"}}, {"trim", {.label = "Band & cap", .color = "#a9bccb", .kind = "cloth"}}, {"skin", {.label = "Face", .color = "#e2b08c", .kind = "plastic"}}, {"ink", {.label = "Eyes & mouth", .color = "#6a3a2e", .kind = "felt"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const double head = 0.168;
      // the bundle: broad at the shoulders, in at the feet, its end folded up
      lathe(d.m("main"), {{0, -0.25}, {0.034, -0.246}, {0.052, -0.225}, {0.06, -0.15}, {0.074, -0.03}, {0.084, 0.05}, {0.076, 0.1}, {0.052, 0.118}, {0, 0.12}}, xf({0, 0, 0}, {0, 0, 0}, {1.12, 1, 0.9}), d.sk, {.cols = 16});
      ball(d.m("main"), xf({0, -0.17, 0.036}, {0.15, 0, 0}, {0.052, 0.062, 0.026}), d.sk, {.rows = 6, .cols = 10});
      // the band crossed over it, three turns
      for (const auto& [y, r, k] : List<V3>{{-0.12, 0.068, 0.05}, {-0.035, 0.0765, -0.05}, {0.045, 0.0865, 0.05}})
        lathe(d.m("trim"), {{r - 0.006, -0.013}, {r + 0.0014, -0.011}, {r + 0.0014, 0.011}, {r - 0.006, 0.013}}, xf({0, y, 0}, {0, 0, 0}, {1.12, 1, 0.92}), d.sk, {.cols = 18, .warp = [r = r, k = k](Vec3& q) { q.y += (k * q.z) / r; }});
      // the head, its cap, the fold of the blanket round it
      ball(d.m("skin"), xf({0, head, 0.006}, {0, 0, 0}, {0.056, 0.064, 0.06}), d.sk, {.rows = 9, .cols = 12});
      ball(d.m("trim"), xf({0, head + 0.006, -0.002}, {-0.25, 0, 0}, {0.0605, 0.069, 0.0645}), d.sk, {.rows = 9, .cols = 14, .warp = [](Vec3& q) { if (q.z > 0.45 && q.y < 0.72) q.x *= 0.8, q.z *= 0.5, q.y *= 0.8; }});
      List<Vec3> fold;
      for (const auto& [a, b] : arc(0, 0, 0.062, 200, 340, 8)) fold.emplace_back(a, head + b * 0.9 + 0.004, 0.02 + 0.02 * abs(b / 0.062));
      sweep(d.m("main"), fold, 0.0125, d.sk, {.cols = 6, .caps = true});
      if (d.worn < 3) ball(d.m("trim"), xf({0, head + 0.07, -0.02}, {0, 0, 0}, 0.0105), d.sk, {.rows = 4, .cols = 7});
      for (int s : {-1, 1}) {
        sweep(d.m("ink"), {Vec3(s * 0.012, head + 0.004, 0.0635), Vec3(s * 0.021, head - 0.0005, 0.063), Vec3(s * 0.031, head + 0.004, 0.0585)}, 0.0018, d.sk, {.cols = 4});
        ball(d.m("skin"), xf({s * 0.03, head - 0.02, 0.046}, {0, 0, 0}, {0.017, 0.016, 0.014}), d.sk, {.rows = 4, .cols = 7});
      }
      ball(d.m("skin"), xf({0, head - 0.012, 0.0665}, {0, 0, 0}, {0.0075, 0.0065, 0.0062}), d.sk, {.rows = 4, .cols = 6});
      box(d.m("ink"), xf({0, head - 0.03, 0.0605}), {0.013, 0.0028, 0.004}, d.sk);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, -0.25, 0}}, {"up", {0, 1, 0}}, {"middle", {0, 0, 0}}}; },
  });

  reg({
    .id = "doll",
    .label = "Rag doll",
    .about = "A rag doll in an apron, wool for its hair and two buttons for its eyes, lying along the open hand with its legs over the fingertips: 26 cm long (an eye lost once it is not new). `Give`, `Take`.",
    .kind = "toy",
    .filed = filed("ancient medieval-modern wasteland"),
    .channels = {{"main", {.label = "Dress", .color = "#a8443c", .kind = "cloth"}}, {"skin", {.label = "Linen", .color = "#e6cfa8", .kind = "cloth"}}, {"hair", {.label = "Wool", .color = "#7a4a24", .kind = "felt"}}, {"trim", {.label = "Apron", .color = "#efe9d8", .kind = "cloth"}}, {"ink", {.label = "Buttons & mouth", .color = "#2c2a2a", .kind = "plastic"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      // y from its feet to its head: its head by the wrist, z up off the hand
      const Mat4 lie = onPalm() * xf({0, 0.03, 0.016}, {0, 0, 180 * DEG});
      const auto put = [&](double x, double y, double z) { return lie * xf({x, y, z}, {0, 0, 0}); };
      const auto fat = [](double x, double y, double z) { return xf({0, 0, 0}, {0, 0, 0}, {x, y, z}); };
      lathe(d.m("main"), {{0, 0.055}, {0.022, 0.05}, {0.026, 0.02}, {0.03, -0.01}, {0.052, -0.055}, {0.05, -0.058}, {0, -0.05}}, lie * fat(1, 1, 0.5), d.sk, {.cols = 12});
      box(d.m("trim"), put(0, -0.012, 0.0135) * xf({0, 0, 0.004}, {-0.16, 0, 0}), {0.044, 0.066, 0.003}, d.sk);
      ball(d.m("skin"), put(0, 0.083, 0) * fat(0.028, 0.03, 0.02), d.sk, {.rows = 7, .cols = 10});
      for (int s : {-1, 1}) {
        sweep(d.m("main"), through(lie, {{s * 0.02, 0.046, 0}, {s * 0.046, 0.024, 0.004}}), 0.0095, d.sk, {.cols = 6, .caps = true});
        sweep(d.m("skin"), through(lie, {{s * 0.044, 0.026, 0.004}, {s * 0.066, 0.002, 0.004}}), 0.0068, d.sk, {.cols = 6, .caps = true});
        sweep(d.m("skin"), through(lie, {{s * 0.016, -0.05, 0}, {s * 0.02, -0.1, -0.004}, {s * 0.021, -0.122, -0.016}}), 0.0085, d.sk, {.cols = 6, .caps = true});
        ball(d.m("ink"), put(s * 0.021, -0.128, -0.014) * fat(0.0105, 0.012, 0.012), d.sk, {.rows = 4, .cols = 7});
        sweep(d.m("hair"), through(lie, {{s * 0.022, 0.1, 0.004}, {s * 0.034, 0.078, 0.004}, {s * 0.034, 0.045, 0.006}}), 0.0075, d.sk, {.cols = 6, .caps = true});
        if (d.worn < 2 || s < 0) cyl(d.m("ink"), put(s * 0.0095, 0.086, 0.0186) * xf({0, 0, 0}, {90 * DEG, 0, 0}), 0.0038, 0.0038, 0.003, d.sk, 7);
      }
      ball(d.m("hair"), put(0, 0.096, -0.002) * fat(0.031, 0.024, 0.0215), d.sk, {.rows = 6, .cols = 10, .warp = [](Vec3& q) { if (q.y < 0 && q.z > 0) q.z *= 0.4; }});
      sweep(d.m("ink"), through(lie, {{-0.008, 0.073, 0.0178}, {0, 0.0695, 0.0182}, {0.008, 0.073, 0.0178}}), 0.0015, d.sk, {.cols = 4});
    },
  });

  reg({
    .id = "toyhorse",
    .label = "Toy horse",
    .about = "A painted wooden horse on a board with four wheels and a string to pull it by, standing on the open hand, its head to the fingertips: 13 cm long (a wheel gone once it is worn out). `Give`, `Take`.",
    .kind = "toy",
    .filed = filed("ancient medieval-modern wasteland"),
    .channels = {{"main", {.label = "Horse", .color = "#b9783a", .kind = "plastic"}}, {"trim", {.label = "Mane, tail & hooves", .color = "#3b2a20", .kind = "plastic"}}, {"paint", {.label = "Saddle & wheels", .color = "#a83232", .kind = "plastic"}}, {"wood", {.label = "Board", .color = "#7f9a5a", .kind = "plastic"}}, {"cord", {.label = "String", .color = "#d8cba8", .kind = "cloth"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      // y along the board to its front, z up
      const Mat4 lie = onPalm();
      const auto put = [&](double x, double y, double z, const V3& r = {0, 0, 0}) { return lie * xf({x, y, z}, r); };
      const auto fat = [](double x, double y, double z) { return xf({0, 0, 0}, {0, 0, 0}, {x, y, z}); };
      box(d.m("wood"), put(0, 0.005, 0.017), {0.05, 0.13, 0.008}, d.sk);
      for (int x : {-1, 1}) for (double y : {-0.04, 0.05}) if (d.worn < 3 || x < 0 || y < 0) cyl(d.m("paint"), put(x * 0.03, y, 0.012, {0, 0, 90 * DEG}), 0.012, 0.012, 0.008, d.sk, 10);
      ball(d.m("main"), put(0, 0.002, 0.072) * fat(0.017, 0.042, 0.019), d.sk, {.rows = 7, .cols = 10});
      for (int x : {-1, 1}) for (double y : {-0.03, 0.034}) {
        const double hoof = y + (y > 0 ? 0.004 : -0.004);
        sweep(d.m("main"), through(lie, {{x * 0.01, y, 0.066}, {x * 0.012, hoof, 0.03}}), [](double f) { return 0.0078 - 0.0026 * f; }, d.sk, {.cols = 6, .caps = true});
        ball(d.m("trim"), put(x * 0.012, hoof, 0.025) * fat(0.0062, 0.0068, 0.0052), d.sk, {.rows = 4, .cols = 6});
      }
      sweep(d.m("main"), through(lie, yz({{0.028, 0.078}, {0.048, 0.1}, {0.056, 0.118}})), [](double f) { return 0.0135 - 0.004 * f; }, d.sk, {.cols = 7, .caps = true});
      ball(d.m("main"), put(0, 0.066, 0.119, {-0.5, 0, 0}) * fat(0.0088, 0.02, 0.0105), d.sk, {.rows = 6, .cols = 8});
      for (int x : {-1, 1}) {
        ball(d.m("main"), put(x * 0.006, 0.052, 0.133) * fat(0.0032, 0.0036, 0.008), d.sk, {.rows = 4, .cols = 5});
        ball(d.m("trim"), put(x * 0.0085, 0.064, 0.122) * fat(0.0022, 0.0028, 0.0028), d.sk, {.rows = 3, .cols = 5});
      }
      sweep(d.m("trim"), through(lie, yz({{0.049, 0.131}, {0.036, 0.112}, {0.018, 0.092}})), Girth(0.0036, 0.0075), d.sk, {.cols = 5, .caps = true, .up = Vec3(0, 1, 0)});
      sweep(d.m("trim"), through(lie, yz({{-0.038, 0.08}, {-0.053, 0.068}, {-0.055, 0.044}})), 0.0052, d.sk, {.cols = 5, .caps = true});
      ball(d.m("paint"), put(0, -0.002, 0.078) * fat(0.0182, 0.018, 0.016), d.sk, {.rows = 6, .cols = 10, .warp = [](Vec3& q) { if (q.z < -0.2) q.z = -0.2; }});
      sweep(d.m("cord"), through(lie, {{0, 0.07, 0.018}, {0.012, 0.088, 0.012}, {0.026, 0.096, -0.012}, {0.03, 0.094, -0.05}}), 0.0019, d.sk, {.cols = 4});
      ball(d.m("paint"), put(0.03, 0.094, -0.054) * fat(0.0065, 0.0065, 0.0065), d.sk, {.rows = 4, .cols = 6});
    },
  });
}
}  // namespace fx
