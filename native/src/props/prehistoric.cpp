#include "base.h"
#include "field.h"

// What the stone age has in its hands: flint knapped to an edge, bound to wood with sinew and pitch.

namespace fx::props {
namespace {

/** Turns of sinew binding round a haft at `y`, crossing as lashings do. */
void lashing(Sink& sink, const Skin& sk, double r, double y, double h, int n = 4) {
  for (int i = 0; i < n; i++) {
    const double y0 = y + (h * i) / n;
    List<Vec3> pts;
    for (int k = 0; k < 9; k++) pts.emplace_back(r * cos((k / 8.0) * PI * 2), y0 + (h / n) * (k / 8.0) * (i % 2 ? 1 : -1) * 0.6, r * sin((k / 8.0) * PI * 2));
    sweep(sink, pts, 0.0024, sk, {.cols = 4});
  }
}

}  // namespace
}  // namespace fx::props

namespace fx {
void bring_props_prehistoric() {
  using namespace props;

  reg({
    .id = "stoneaxe",
    .label = "Stone axe",
    .about = "A hafted stone axe: a ground flint head lashed with sinew into the split end of a wooden haft, 30 cm out past the thumb, its edge to the grip's +Z. `Attack` (preferred).",
    .kind = "weapon",
    .filed = filed("prehistoric"),
    .channels = {{"handle", {.label = "Haft", .color = "#8a6238", .kind = "plastic"}}, {"head", {.label = "Flint", .color = "#5f6468", .kind = "plastic"}}, {"edge", {.label = "Knapped edge", .color = "#a9b0b3", .kind = "plastic"}}, {"trim", {.label = "Sinew", .color = "#d6c8a4", .kind = "straw"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0145 * d.hand;
      haft(d.m("handle"), d.sk, r, -0.1, 0.37, {.swell = 1.15, .bow = 0.01});
      // the head: thick at the haft and flaked to an edge, a chip out of it once it has seen work
      cut(d.m("head"), d.sk, {{-0.045, 0.3}, {-0.03, 0.335}, {0.03, 0.345}, {0.075, 0.352}, {0.078, 0.262}, {0.03, 0.272}, {-0.03, 0.28}}, 0.03, {.m = EDGE});
      cut(d.m("edge"), d.sk, {{0.074, 0.354}, {0.098, 0.345}, {0.11, 0.315}, {0.108 - (d.worn >= 2 ? 0.012 : 0), 0.3}, {0.108, 0.285}, {0.096, 0.262}, {0.074, 0.26}}, 0.011, {.m = EDGE});
      lashing(d.m("trim"), d.sk, r + 0.016, 0.262, 0.03);
      lashing(d.m("trim"), d.sk, r + 0.016, 0.335, 0.03);
    },
  });

  reg({
    .id = "flintknife",
    .label = "Flint knife",
    .about = "A leaf of knapped flint 12 cm long set in a short wooden grip with pitch and sinew, its edge to +Z: `Slice` (preferred) cuts with it, `Stab` and `Attack` (preferred) use it as a dagger.",
    .kind = "tool",
    .filed = filed("prehistoric"),
    .channels = {{"handle", {.label = "Grip", .color = "#7a5230", .kind = "plastic"}}, {"blade", {.label = "Flint", .color = "#8d9296", .kind = "plastic"}}, {"trim", {.label = "Sinew", .color = "#d6c8a4", .kind = "straw"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.012 * d.hand;
      haft(d.m("handle"), d.sk, r, -0.065, 0.055, {.swell = 1.1});
      lashing(d.m("trim"), d.sk, r + 0.002, 0.03, 0.024, 3);
      // flaked on both faces: the outline is all small bites
      const double tip = d.worn >= 3 ? 0.15 : 0.175;
      cut(d.m("blade"), d.sk, {{-0.014, 0.05}, {0.016, 0.05}, {0.022, 0.075}, {0.019, 0.09}, {0.023, 0.105}, {0.018, 0.125}, {0.016, 0.145}, {0.004, tip}, {-0.008, 0.15}, {-0.012, 0.125}, {-0.01, 0.1}, {-0.015, 0.08}}, 0.0075, {.m = EDGE});
    },
  });

  reg({
    .id = "handaxe",
    .label = "Hand axe",
    .about = "A teardrop of flint the size of a hand, flaked to an edge all round and held by its thick butt with the point out past the thumb: the oldest tool there is. `Hammer` and `Attack` (preferred).",
    .kind = "tool",
    .filed = filed("prehistoric"),
    .channels = {{"main", {.label = "Flint", .color = "#6f7477", .kind = "plastic"}}, {"edge", {.label = "Flaked edge", .color = "#a9b0b3", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double k = d.hand;
      ball(d.m("main"), xf({0, 0.005, 0}, {0, 0, 0}, {0.019 * k, 0.05, 0.034 * k}), d.sk, {.rows = 6, .cols = 8, .warp = [](Vec3& q) { q.z *= 1 - 0.3 * max(0, q.y), q.x *= 1 - 0.2 * max(0, q.y); }});
      const double tip = d.worn >= 3 ? 0.125 : 0.145;
      cut(d.m("edge"), d.sk, {{-0.034, 0.02}, {-0.03, 0.055}, {-0.033, 0.07}, {-0.024, 0.1}, {-0.012, 0.128}, {0, tip}, {0.014, 0.125}, {0.026, 0.098}, {0.031, 0.072}, {0.03, 0.05}, {0.034, 0.02}, {0.02, 0.0}, {-0.02, 0.0}}, 0.012, {.m = EDGE});
    },
  });

  reg({
    .id = "stoneclub",
    .label = "Stone-headed club",
    .about = "A club with a round river stone bound into the fork of a branch with rawhide, 40 cm out past the thumb: what breaks a skull or a marrow bone. `Attack` (preferred).",
    .kind = "weapon",
    .filed = filed("prehistoric"),
    .channels = {{"handle", {.label = "Branch", .color = "#7d5a36", .kind = "plastic"}}, {"head", {.label = "Stone", .color = "#8a8f92", .kind = "plastic"}}, {"trim", {.label = "Rawhide", .color = "#d6c8a4", .kind = "straw"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.015 * d.hand;
      haft(d.m("handle"), d.sk, r, -0.1, 0.36, {.swell = 1.2, .bow = 0.012});
      // the stone, a little longer than it is round, a flake off it once it has seen work; the two arms of the fork up its sides
      BallOpts stone{.rows = 6, .cols = 10};
      if (d.worn >= 2) stone.warp = [](Vec3& q) { if (q.z > 0.6 && q.y > 0) q.z = 0.6; };
      ball(d.m("head"), xf({0, 0.4, 0}, {0.2, 0, 0}, {0.046, 0.058, 0.05}), d.sk, stone);
      for (int s : {-1, 1}) sweep(d.m("handle"), {{0, 0.34, 0}, {s * 0.04, 0.38, 0}, {s * 0.047, 0.42, 0}}, [](double f) { return 0.012 - 0.004 * f; }, d.sk, {.cols = 6, .caps = true});
      lashing(d.m("trim"), d.sk, 0.05, 0.385, 0.034, 5);
      lashing(d.m("trim"), d.sk, r + 0.004, 0.33, 0.03);
    },
  });
}
}  // namespace fx
