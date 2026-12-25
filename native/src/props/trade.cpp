#include "trade.h"

#include "arms.h"
#include "field.h"
#include "house.h"
#include "ranged.h"

// The rest of the workshop, the mine and the road: what wood, leather, clay and iron are worked with, what rock is broken
// with and what is looked for in it, and what a traveller and a boatman have in hand.

namespace fx::props {
namespace {

Mat4 slip(double x, double y, double z) { return onPalm() * xf({x, y, z}); }
/** A turned handle's outline, its radii for a hand of this size. */
Line forHand(double hand, Line of) { for (auto& [r, y] : of) r *= hand; return of; }
/** What lies along X. */
const V3 ACROSS{0, 0, 90 * DEG};

}  // namespace
}  // namespace fx::props

namespace fx {
void bring_props_trade() {
  using namespace props;

  reg({
    .id = "plumbline",
    .label = "Plumb line",
    .about = "A brass bob on a chalked line, hung from the fist by the reel the line is wound on: the point of the bob 62 cm from the fist to +Z. It hangs still and says what is upright. `RaiseLantern`, `CarryHung`.",
    .kind = "tool",
    .filed = filed("ancient medieval-modern"),
    .channels = {{"main", {.label = "Brass", .color = "#b8934a", .kind = "metal"}}, {"line", {.label = "Line", .color = "#e8e2d0", .kind = "straw"}}, {"reel", {.label = "Reel", .color = "#7a4a2b", .kind = "plastic"}}},
    .grip = "handle",
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double F = 0.62;
      const Mat4 at = hung(F);
      rod(d.m("reel"), d.sk, 0.0105 * d.hand, -0.062, 0.062);
      for (double y : {-0.064, 0.064}) cyl(d.m("reel"), xf({0, y, 0}), 0.021 * d.hand, 0.021 * d.hand, 0.008, d.sk, 12);
      for (int i = 0; i < 4; i++) rod(d.m("line"), d.sk, 0.0128 * d.hand, 0.03 + i * 0.007, 0.035 + i * 0.007);
      cyl(d.m("line"), at * xf({0, (F + 0.11) / 2, -0.03}), 0.0016, 0.0016, F - 0.13, d.sk, 5);
      lathe(d.m("main"), {{0, 0}, {0.004, 0.012}, {0.017, 0.055}, {0.0205, 0.075}, {0.019, 0.09}, {0.011, 0.098}, {0.009, 0.104}, {0.0125, 0.109}, {0.008, 0.117}, {0, 0.119}}, at * xf({0, 0, -0.03}), d.sk, {.cols = 12});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.62}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "spiritlevel",
    .label = "Spirit level",
    .about = "A level 60 cm long, held by one end: a yellow bar with a vial of green spirit in its middle and one across its near end, where it is looked at 10 cm out past the thumb, all of them seen from +Z. `Examine`.",
    .kind = "tool",
    .filed = filed("steam-scifi"),
    .channels = {{"main", {.label = "Body", .color = "#d9a520", .kind = "metal"}}, {"trim", {.label = "Ends", .color = "#26292d", .kind = "plastic"}}, {"vial", {.label = "Vials", .color = "#9fd04a", .kind = "glass"}}, {"lines", {.label = "Lines", .color = "#1c1e21", .kind = "plastic"}}},
    .grip = "handle",
    .thick = FistGirth(0.021, 0.05),
    .build = [](const PropDraw& d) {
      const double Y0 = -0.09, L = 0.6, W = 0.05, T = 0.021;
      box(d.m("main"), xf({0, Y0 + L / 2, 0}), {T, L, W}, d.sk);
      for (double y : {Y0, Y0 + L}) box(d.m("trim"), xf({0, y, 0}), {T + 0.003, 0.012, W + 0.003}, d.sk);
      // the vials, each in a window through the bar: a bubble between two lines (one leaked dry in an old one)
      for (const auto& [y, across] : Line{{0.1, 1}, {Y0 + L / 2, 0}, {Y0 + L - 0.07, 1}}) {
        box(d.m("trim"), xf({0, y, 0}), {T + 0.002, across ? 0.03 : 0.056, across ? W * 0.86 : 0.026}, d.sk);
        if (d.worn >= 3 && y > 0.3) continue;
        cyl(d.m("vial"), xf({0, y, 0}, {across ? 90 * DEG : 0, 0, 0}), 0.0128, 0.0128, across ? W * 0.76 : 0.046, d.sk, 8);
        for (int s : {-1, 1}) cyl(d.m("lines"), xf({0, y + (across ? 0 : s * 0.007), across ? s * 0.007 : 0}, {across ? 90 * DEG : 0, 0, 0}), 0.0131, 0.0131, 0.0014, d.sk, 8);
      }
    },
  });

  reg({
    .id = "tapemeasure",
    .label = "Measuring tape",
    .about = "A steel tape run out of its case, flat on a table under the flat of the left hand as the `rule` is: the tape 50 cm out to the right (-X) with a hook at its end, its marked face up to the palm, the case on the table outside the hand. `Measure`.",
    .kind = "tool",
    .filed = filed("machine-scifi wasteland"),
    .channels = {{"main", {.label = "Tape", .color = "#e3b92f", .kind = "metal"}}, {"body", {.label = "Case", .color = "#2b2f34", .kind = "plastic"}}, {"trim", {.label = "Clip & hook", .color = "#aab2b8", .kind = "metal"}}, {"lines", {.label = "Marks", .color = "#1d1f22", .kind = "plastic"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const double z = -PALM * d.hand, X = 0.085, LEN = 0.56, W = 0.022;
      box(d.m("main"), xf({X - LEN / 2, 0, z + 0.002}), {LEN, W, 0.0022}, d.sk);
      box(d.m("trim"), xf({X - LEN + 0.004, 0, z + 0.003}), {0.012, W + 0.002, 0.0044}, d.sk);
      for (int i = 1; i < 26; i++) {
        const bool big = i % 5 == 0;
        const double len = big ? 0.018 : 0.009;
        if (d.worn < 2 || i % 7 != 3) box(d.m("lines"), xf({X - LEN + 0.004 + i * 0.02, W / 2 - len / 2 - 0.001, z + 0.0007}), {big ? 0.002 : 0.0013, len, 0.0005}, d.sk);
      }
      // the case stands on the table past the little finger: its foot where the tape lies
      const Mat4 c = xf({X + 0.034, 0, z + 0.0035}, {90 * DEG, 0, 0});
      cut(d.m("body"), d.sk, {{-0.036, 0}, {0.034, 0}, {0.036, 0.03}, {0.03, 0.054}, {0.01, 0.066}, {-0.016, 0.062}, {-0.034, 0.04}}, 0.034, {.m = c * xf({0, 0, 0}, {0, 0, 0})});
      for (int s : {-1, 1}) lathe(d.m("main"), {{0, 0.0008}, {0.021, 0.0008}, {0.022, 0}, {0, 0}}, c * xf({0, 0.034, s * 0.0172}, {s * 90 * DEG, 0, 0}), d.sk, {.cols = 14});
      box(d.m("trim"), c * xf({-0.033, 0.012, 0}), {0.006, 0.014, 0.022}, d.sk);
    },
  });

  reg({
    .id = "brace",
    .label = "Brace and bit",
    .about = "A carpenter's brace: a round pad in the fist that leans on it, and under that the crank (part `crank`, which goes round) with its handle 9.5 cm out to +Z and 16 cm down, a chuck and an auger bit whose point is 42 cm under the pad (-Y). `Bore`.",
    .kind = "tool",
    .filed = filed("renaissance-machine wasteland"),
    .channels = {{"main", {.label = "Wood", .color = "#6b3f22", .kind = "plastic"}}, {"metal", {.label = "Steel", .color = "#8d959b", .kind = "metal"}}, {"bit", {.label = "Bit", .color = "#5b6269", .kind = "metal"}}},
    .grip = "handle",
    .wide = true,
    .build = [](const PropDraw& d) {
      const double O = BRACE.out, A = BRACE.from, B = BRACE.to, T = BRACE.tip;
      lathe(d.m("main"), {{0, 0.03}, {0.02, 0.028}, {0.032, 0.018}, {0.034, 0.006}, {0.028, -0.006}, {0.014, -0.014}, {0, -0.016}}, FLAT, d.sk, {.cols = 14});
      cyl(d.m("metal"), xf({0, -0.03, 0}), 0.0105, 0.0125, 0.03, d.sk, 10);
      const ToSink K = d.part("crank");
      sweep(K("metal"), {{0, -0.04, 0}, {0, -0.07, 0.004}, {0, -0.095, 0.05}, {0, -0.108, O - 0.012}, {0, A, O}, {0, B, O}, {0, B - 0.012, O - 0.012}, {0, B - 0.025, 0.05}, {0, B - 0.05, 0.004}, {0, B - 0.08, 0}}, 0.0072, d.sk, {.cols = 7, .caps = true});
      lathe(K("main"), {{0.008, A - 0.002}, {0.0135 * d.hand, A - 0.01}, {0.0155 * d.hand, (A + B) / 2}, {0.0135 * d.hand, B + 0.01}, {0.008, B + 0.002}}, xf({0, 0, O}), d.sk, {.cols = 10});
      lathe(K("metal"), {{0.009, B - 0.07}, {0.0165, B - 0.078}, {0.0165, B - 0.1}, {0.012, B - 0.116}, {0.006, B - 0.12}}, FLAT, d.sk, {.cols = 10});
      // the auger: a twist round a core, a point under it
      const double y0 = B - 0.118, y1 = d.worn >= 3 ? T + 0.03 : T;
      cyl(K("bit"), xf({0, (y0 + y1) / 2, 0}), 0.0034, 0.0034, y0 - y1, d.sk, 6);
      List<Vec3> twist;
      for (int i = 0; i < 19; i++) { const double f = i / 18.0, a = f * TAU * 3; twist.emplace_back(0.0052 * cos(a), lerp(y0 - 0.012, y1 + 0.008, f), 0.0052 * sin(a)); }
      sweep(K("bit"), twist, 0.0034, d.sk, {.cols = 5, .caps = true});
    },
    .moves = {{"crank", {.about = "the crank and the bit with it: once round", .at = {0, -0.04, 0}, .turn = V3{0, 360, 0}}}},
  });

  reg({
    .id = "handplane",
    .label = "Bench plane",
    .about = "A smoothing plane held by the handle at its back: the handle upright in the fist, the plane ahead of it (+Z) 25 cm long with a round knob for the other hand 16 cm on, its sole 7.4 cm under the fist, a shaving curling out of its mouth (`handplane_shaving`). `Plane`.",
    .kind = "tool",
    .filed = filed("ancient medieval-modern wasteland"),
    .channels = {{"main", {.label = "Wood", .color = "#8a5a30", .kind = "plastic"}}, {"body", {.label = "Body", .color = "#2f3a40", .kind = "metal"}}, {"metal", {.label = "Iron", .color = "#aab2b8", .kind = "metal"}}, {"shaving", {.label = "Shaving", .color = "#e4c48c", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double S = -PLANE.sole, z0 = -0.065, z1 = 0.205, W = 0.064;
      // the body: a sole, two cheeks that rise by the iron
      box(d.m("metal"), xf({0, S + 0.004, (z0 + z1) / 2}), {W, 0.008, z1 - z0}, d.sk);
      for (int s : {-1, 1}) cut(d.m("body"), d.sk, {{z0 + 0.03, S + 0.006}, {z1 - 0.01, S + 0.006}, {z1 - 0.02, S + 0.016}, {0.13, S + 0.022}, {0.092, S + 0.048}, {0.05, S + 0.05}, {0.02, S + 0.026}, {z0 + 0.04, S + 0.014}}, 0.004, {.m = xf({s * (W / 2 - 0.002), 0, 0}) * EDGE});
      // the handle in the fist, raked forward and horned at the top
      sweep(d.m("main"), {{0, S + 0.006, -0.016}, {0, -0.04, -0.008}, {0, 0, 0}, {0, 0.036, 0.004}, {0, 0.056, -0.006}, {0, 0.062, -0.024}}, [&](double f) { return Girth(0.0115 * d.hand, (0.0165 + 0.004 * cos(f * 9)) * d.hand * (f > 0.9 ? 0.7 : 1)); }, d.sk, {.cols = 8, .caps = true, .up = Vec3(1, 0, 0)});
      lathe(d.m("main"), {{0.012, S + 0.006}, {0.011, -0.03}, {0.018, -0.016}, {0.0205, -0.004}, {0.016, 0.008}, {0, 0.013}}, xf({0, 0, PLANE.knob[2]}), d.sk, {.cols = 12});
      // the iron at its slant, the lever over it, the screw behind
      box(d.m("metal"), xf({0, S + 0.05, 0.052}, {-42 * DEG, 0, 0}), {0.046, 0.11, 0.004}, d.sk);
      box(d.m("body"), xf({0, S + 0.054, 0.059}, {-42 * DEG, 0, 0}), {0.036, 0.07, 0.008}, d.sk);
      ball(d.m("metal"), xf({0, S + 0.066, 0.058}), d.sk, {.rows = 4, .cols = 8, .warp = [](Vec3& q) { q.multiplyScalar(0.01); }});
      if (d.worn < 3) {
        List<Vec3> curl;
        for (int i = 0; i < 15; i++) { const double f = i / 14.0, a = f * TAU * 1.5, r = 0.022 - 0.008 * f; curl.emplace_back(0.004 + 0.012 * f, S + 0.05 + 0.02 * f + r * sin(a), 0.106 - r * cos(a) + 0.02 * f); }
        sweep(d.m("shaving"), curl, Girth(0.017, 0.0009), d.sk, {.cols = 4, .caps = true, .up = Vec3(1, 0, 0)});
      }
    },
  });

  reg({
    .id = "adze",
    .label = "Adze",
    .about = "A carpenter's adze, held near the end of its curved haft as the `axe` is: its blade across the haft, 60 cm out past the thumb and turned to +Z, its edge along X. It hollows and squares timber. `Chop`.",
    .kind = "tool",
    .filed = filed("prehistoric ancient medieval-steam southseas norse"),
    .channels = {{"handle", {.label = "Haft", .color = "#a07a4a", .kind = "plastic"}}, {"head", {.label = "Head", .color = "#4a5057", .kind = "metal"}}, {"edge", {.label = "Edge", .color = "#aeb6bb", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      haft(d.m("handle"), d.sk, 0.0145 * d.hand, -0.11, 0.64, {.bow = 0.018});
      box(d.m("head"), xf({0, 0.615, 0}), {0.038, 0.052, 0.05}, d.sk);
      box(d.m("head"), xf({0, 0.62, -0.036}), {0.028, 0.03, 0.03}, d.sk);
      const List<Vec3> line = {{0, 0.618, 0.02}, {0, 0.61, 0.06}, {0, 0.585, 0.105}, {0, 0.55, 0.138}};
      sweep(d.m("head"), line, [](double f) { return Girth(0.018 + 0.024 * f, 0.011 - 0.007 * f); }, d.sk, {.cols = 4, .caps = true, .up = Vec3(1, 0, 0)});
      sweep(d.m("edge"), {line[3], {0, 0.532, 0.151}, {0, d.worn >= 2 ? 0.526 : 0.52, 0.157}}, [](double f) { return Girth(0.042 + 0.003 * f, 0.004 * (1 - 0.8 * f)); }, d.sk, {.cols = 4, .caps = true, .up = Vec3(1, 0, 0)});
    },
  });

  reg({
    .id = "broadaxe",
    .label = "Broad axe",
    .about = "A hewing axe with a blade as broad as two hands, flat on one side, for squaring a log: held near the end of its haft, the head 52 cm out past the thumb, its edge to +Z and 24 cm long. `Chop`, `Smash`.",
    .kind = "tool",
    .filed = filed("medieval-steam norse europe"),
    .channels = {{"handle", {.label = "Haft", .color = "#94703f", .kind = "plastic"}}, {"head", {.label = "Head", .color = "#474d54", .kind = "metal"}}, {"edge", {.label = "Edge", .color = "#b4bcc1", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      haft(d.m("handle"), d.sk, 0.015 * d.hand, -0.11, 0.585);
      cut(d.m("head"), d.sk, {{-0.032, 0.495}, {-0.032, 0.56}, {0.03, 0.558}, {0.07, 0.585}, {0.128, 0.636}, {0.142, 0.6}, {0.142, 0.45}, {0.128, 0.405}, {0.07, 0.466}, {0.03, 0.497}}, 0.02, {.m = EDGE});
      const double nick = d.worn >= 2 ? 0.007 : 0;
      cut(d.m("edge"), d.sk, {{0.126, 0.638}, {0.158, 0.65}, {0.168, 0.6}, {0.171 - nick, 0.545}, {0.17, 0.53}, {0.166, 0.44}, {0.156, 0.39}, {0.126, 0.403}}, 0.006, {.m = EDGE});
      box(d.m("edge"), xf({0, 0.587, 0}), {0.005, 0.006, 0.03}, d.sk);
    },
  });

  reg({
    .id = "pulleyblock",
    .label = "Pulley block",
    .about = "A wooden pulley block with an iron hook and a rope through it, hung from the fist by the hook: its foot 34 cm from the fist to +Z, the rope's two ends below it. `CarryHung`.",
    .kind = "tool",
    .filed = filed("ancient medieval-machine sail wasteland"),
    .channels = {{"main", {.label = "Shell", .color = "#8b6236", .kind = "plastic"}}, {"metal", {.label = "Iron", .color = "#4b5157", .kind = "metal"}}, {"rope", {.label = "Rope", .color = "#b99a66", .kind = "straw"}}},
    .grip = "handle",
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double F = 0.34;
      const Mat4 at = hung(F);
      // the hook lies in the fist along Y; its shank goes down to the swivel
      sweep(d.m("metal"), {{0, -0.055, 0.03}, {0, -0.05, 0.008}, {0, -0.02, 0}, {0, 0.02, 0}, {0, 0.05, 0.01}, {0, 0.052, 0.04}, {0, 0.03, 0.07}, {0, 0, 0.1}}, [&](double f) { return (0.007 + 0.003 * sin(PI * f)) * d.hand; }, d.sk, {.cols = 7, .caps = true});
      cyl(d.m("metal"), at * xf({0, F - 0.115, 0}), 0.0155, 0.0155, 0.026, d.sk, 10);
      // the shell: two cheeks and the sheave between them, an iron strap round it
      for (int s : {-1, 1}) lathe(d.m("main"), {{0, 0.014}, {0.03, 0.013}, {0.05, 0.004}, {0.052, -0.006}, {0, -0.006}}, at * xf({0, 0.125, s * 0.019}, {s * 90 * DEG, 0, 0}, {0.84, 1, 1.34}), d.sk, {.cols = 16});
      lathe(d.m("metal"), {{0, 0.012}, {0.04, 0.012}, {0.033, 0}, {0.04, -0.012}, {0, -0.012}}, at * xf({0, 0.125, 0}, {90 * DEG, 0, 0}), d.sk, {.cols = 16});
      for (int s : {-1, 1}) box(d.m("metal"), at * xf({0, 0.14, s * 0.0345}), {0.02, 0.13, 0.005}, d.sk);
      cyl(d.m("metal"), at * xf({0, 0.125, 0}, {90 * DEG, 0, 0}), 0.009, 0.009, 0.082, d.sk, 8);
      sweep(d.m("rope"), through(at, xy({{-0.038, -0.03}, {-0.039, 0.05}, {-0.0395, 0.12}, {-0.03, 0.152}, {0, 0.1655}, {0.03, 0.152}, {0.0395, 0.12}, {0.042, 0.05}, {0.05, 0.0}})), 0.0085, d.sk, {.cols = 6, .caps = true});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.34}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "paintroller",
    .label = "Paint roller",
    .about = "A paint roller: a ribbed handle in the fist, a bent wire frame and a woolly roller 23 cm wide across the far end of it, 19 cm out past the thumb, its side to +Z on the wall. `Paint`, `Give`.",
    .kind = "tool",
    .filed = filed("machine-modern scifi"),
    .channels = {{"main", {.label = "Handle", .color = "#c2352e", .kind = "plastic"}}, {"metal", {.label = "Frame", .color = "#a4acb2", .kind = "metal"}}, {"paint", {.label = "Roller", .color = "#d6c08a", .kind = "fur"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0125 * d.hand, Y = 0.165, W = 0.115;
      rod(d.m("main"), d.sk, r, -0.07, 0.05, {.r1 = r * 0.8});
      for (int i = 0; i < 4; i++) rod(d.m("main"), d.sk, r * 1.1, -0.052 + i * 0.024, -0.042 + i * 0.024);
      sweep(d.m("metal"), {{0, 0.045, 0}, {0, 0.09, 0}, {0.02, 0.105, 0}, {W + 0.012, 0.112, 0}, {W + 0.02, 0.125, 0}, {W + 0.018, Y, 0}, {W - 0.01, Y, 0}}, 0.0036, d.sk, {.cols = 6, .caps = true});
      lathe(d.m("paint"), {{0, -W}, {0.021, -W}, {0.0245, -W + 0.006}, {d.worn >= 2 ? 0.0225 : 0.0245, 0}, {0.0245, W - 0.006}, {0.021, W}, {0, W}}, xf({0, Y, 0}, ACROSS), d.sk, {.cols = 14});
      for (int s : {-1, 1}) cyl(d.m("metal"), xf({s * (W + 0.0015), Y, 0}, ACROSS), 0.0125, 0.0125, 0.004, d.sk, 10);
    },
  });

  reg({
    .id = "handfile",
    .label = "File",
    .about = "A flat steel file with a wooden handle in the fist, its cut faces to +Z and -Z, its end 30 cm out past the thumb, where the other hand leads it. `File`.",
    .kind = "tool",
    .filed = filed("ancient medieval-modern wasteland"),
    .channels = {{"main", {.label = "Handle", .color = "#b07b3e", .kind = "plastic"}}, {"blade", {.label = "File", .color = "#5c646b", .kind = "metal"}}, {"trim", {.label = "Ferrule & cut", .color = "#a8b0b6", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0135 * d.hand;
      lathe(d.m("main"), {{0, -0.075}, {r * 0.8, -0.072}, {r * 1.12, -0.05}, {r, 0}, {r * 0.86, 0.03}, {r * 0.9, 0.05}, {0, 0.052}}, FLAT, d.sk, {.cols = 10});
      rod(d.m("trim"), d.sk, r * 0.94, 0.036, 0.054);
      cut(d.m("blade"), d.sk, {{-0.004, 0.052}, {0.004, 0.052}, {0.0125, 0.082}, {0.0125, 0.27}, {0.0085, FILE_END}, {-0.0085, FILE_END}, {-0.0125, 0.27}, {-0.0125, 0.082}}, 0.0056);
      // the cut: rows of slanting teeth on both faces, worn bright in the middle of an old one
      for (int i = 0; i < 24; i++) if (d.worn < 2 || i < 8 || i > 15) for (int s : {-1, 1}) box(d.m("trim"), xf({0, 0.09 + i * 0.0078, s * 0.0029}, {0, 0, 0.5}), {0.021, 0.0014, 0.0008}, d.sk);
    },
  });

  reg({
    .id = "awl",
    .label = "Awl",
    .about = "A saddler's awl: a pear of a handle in the fist and a steel point 11 cm out past the thumb. It makes the holes a needle goes through. `Repair`, `Stab`.",
    .kind = "tool",
    .filed = filed("prehistoric ancient medieval-modern wasteland"),
    .channels = {{"main", {.label = "Handle", .color = "#8d5a2f", .kind = "plastic"}}, {"metal", {.label = "Steel", .color = "#a6aeb4", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      lathe(d.m("main"), forHand(d.hand, {{0, -0.052}, {0.013, -0.048}, {0.0185, -0.03}, {0.0165, 0.002}, {0.0105, 0.032}, {0.0085, 0.042}, {0, 0.044}}), FLAT, d.sk, {.cols = 10});
      rod(d.m("metal"), d.sk, 0.0092, 0.036, 0.05);
      sweep(d.m("metal"), {{0, 0.046, 0}, {0, 0.085, 0.001}, {0, 0.112, 0.004}}, [](double f) { return 0.0036 * (1 - 0.88 * f); }, d.sk, {.cols = 6, .caps = true});
    },
  });

  reg({
    .id = "leatherknife",
    .label = "Leather knife",
    .about = "A saddler's round knife: a short handle in the fist and a half moon of a blade 13 cm across at the end of it, its edge all round the far side, 14 cm out past the thumb. `Slice` rocks it through a hide.",
    .kind = "tool",
    .filed = filed("ancient nile | medieval-modern"),
    .channels = {{"main", {.label = "Handle", .color = "#5a3a22", .kind = "plastic"}}, {"blade", {.label = "Blade", .color = "#8f979c", .kind = "metal"}}, {"edge", {.label = "Edge", .color = "#c5ccd0", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      lathe(d.m("main"), forHand(d.hand, {{0, -0.062}, {0.012, -0.058}, {0.0145, -0.03}, {0.012, 0.01}, {0.0115, 0.044}, {0, 0.046}}), FLAT, d.sk, {.cols = 10});
      rod(d.m("blade"), d.sk, 0.0108, 0.036, 0.056);
      const double C = 0.082;
      const auto moon = [&](double r) { return arc(0, C, r, -12, 192, 16); };
      cut(d.m("blade"), d.sk, joined({moon(0.052), {{-0.02, C - 0.02}, {-0.006, 0.05}, {0.006, 0.05}, {0.02, C - 0.02}}}), 0.0032, {.m = EDGE});
      cut(d.m("edge"), d.sk, joined({moon(0.062), reversed(moon(0.051))}), 0.0014, {.m = EDGE});
    },
  });

  reg({
    .id = "loom",
    .label = "Upright loom",
    .about = "A standing loom: two posts and a beam 1.75 m up with the threads of the warp hung straight down from it in one sheet at Z = 0, the finished cloth on the beam below, woven up to 1.03 m; and the rod that lifts every other thread, on two pegs (part `rod`: 10 cm out to -Z). Whoever weaves stands before it at -Z. `Weave`, with the `shuttle`.",
    .kind = "stand",
    .filed = filed("ancient medieval-steam norse africa americas"),
    .channels = {{"main", {.label = "Frame", .color = "#7d5a36", .kind = "plastic"}}, {"warp", {.label = "Warp", .color = "#e6dcc4", .kind = "straw"}}, {"cloth", {.label = "Cloth", .color = "#8f3b34", .kind = "cloth"}}, {"band", {.label = "Pattern", .color = "#dcb45a", .kind = "cloth"}}, {"stone", {.label = "Pegs", .color = "#5a4028", .kind = "plastic"}}},
    .grip = "item",
    .tall = 1.8,
    .build = [](const PropDraw& d) {
      const double F = LOOM.fell, R = LOOM.rod, H = LOOM.half, X = H + 0.1, low = 0.6;
      for (int s : {-1, 1}) {
        box(d.m("main"), xf({s * X, 0.9, 0.03}), {0.06, 1.8, 0.06}, d.sk);
        box(d.m("main"), xf({s * X, 0.03, 0.03}), {0.07, 0.06, 0.52}, d.sk);
        sweep(d.m("main"), {{s * X, 0.05, 0.25}, {s * X, 0.62, 0.05}}, Girth(0.018, 0.024), d.sk, {.cols = 4, .caps = true});
        // the pegs the rod lies on
        sweep(d.m("stone"), {{s * X, R - 0.03, 0.01}, {s * X, R - 0.028, -0.15}, {s * X, R - 0.012, -0.168}}, 0.009, d.sk, {.cols = 6, .caps = true});
      }
      cyl(d.m("main"), xf({0, 1.75, 0.022}, ACROSS), 0.026, 0.026, 2 * X + 0.1, d.sk, 10);
      cyl(d.m("main"), xf({0, low, 0.034}, ACROSS), 0.032, 0.032, 2 * X + 0.08, d.sk, 10);
      // the warp: every other thread before and behind the shed (a few broken and knotted in an old one)
      const int n = 40;
      const auto thread = [&](int i) { return lerp(-H, H, double(i) / (n - 1)); };
      for (int i = 0; i < n; i++) if (!(d.worn >= 3 && i % 13 == 6)) box(d.m("warp"), xf({thread(i), (F + 1.75) / 2, i % 2 ? 0.0035 : -0.0035}), {0.0036, 1.75 - F, 0.0036}, d.sk);
      // the web: bands of pattern across it, down on to its beam and round it
      box(d.m("cloth"), xf({0, (F + low) / 2 + 0.01, 0}), {2 * H + 0.008, F - low - 0.02, 0.009}, d.sk);
      cyl(d.m("cloth"), xf({0, low, 0.034}, ACROSS), 0.043, 0.043, 2 * H + 0.008, d.sk, 14);
      for (double y : {0.7, 0.735, 0.86, 0.895}) box(d.m("band"), xf({0, y, -0.0005}), {2 * H + 0.009, 0.014, 0.0095}, d.sk);
      for (int i = 0; i < 12; i++) box(d.m("band"), xf({lerp(-H + 0.035, H - 0.035, i / 11.0), 0.798, -0.001}, {0, 0, 45 * DEG}), {0.034, 0.034, 0.0092}, d.sk);
      // the rod, and the loops from it to its threads
      const ToSink K = d.part("rod");
      cyl(K("main"), xf({0, R, -0.03}, ACROSS), 0.0125, 0.0125, 2 * X + 0.12, d.sk, 8);
      for (int i = 0; i < n; i += 2) {
        cyl(K("warp"), xf({thread(i), R, -0.03}, ACROSS), 0.0145, 0.0145, 0.004, d.sk, 6);
        box(K("warp"), xf({thread(i), R - 0.004, -0.01}), {0.0022, 0.0022, 0.03}, d.sk);
      }
    },
    .moves = {{"rod", {.about = "the rod: on the threads, or drawn 10 cm out on its pegs so that a way opens between them", .at = {0, LOOM.rod, -0.03}, .slide = V3{0, 0, -LOOM.way}}}},
  });

  reg({
    .id = "shuttle",
    .label = "Weaver's shuttle",
    .about = "A boat of polished wood with a bobbin of yarn in it, held by its middle: 26 cm from point to point along Y, the bobbin seen from +Z. `Weave` passes it through the `loom`.",
    .kind = "tool",
    .filed = filed("ancient medieval-machine norse africa americas"),
    .channels = {{"main", {.label = "Wood", .color = "#a5713c", .kind = "plastic"}}, {"yarn", {.label = "Yarn", .color = "#8f3b34", .kind = "straw"}}, {"metal", {.label = "Tips", .color = "#8d959b", .kind = "metal"}}},
    .grip = "handle",
    .thick = FistGirth(0.0285, 0.033),
    .build = [](const PropDraw& d) {
      const double Y = 0.03, L = 0.13;
      List<Vec3> P;
      for (double f : {-1.0, -0.8, -0.45, 0.0, 0.45, 0.8, 1.0}) P.emplace_back(0, Y + f * L, 0);
      sweep(d.m("main"), P, [&](double f) { const double k = sqrt(max(0, 1 - pow(2 * f - 1, 2))); return Girth((0.002 + 0.0125 * k) * d.hand, (0.002 + 0.0145 * k) * d.hand); }, d.sk, {.cols = 8, .caps = true, .up = Vec3(1, 0, 0)});
      lathe(d.m("yarn"), {{0, -0.05}, {0.006, -0.05}, {0.0105, -0.03}, {0.011, 0.01}, {0.007, 0.042}, {0, 0.044}}, xf({0, Y, 0.008 * d.hand}), d.sk, {.cols = 8});
      for (int s : {-1, 1}) sweep(d.m("metal"), {{0, Y + s * L * 0.95, 0}, {0, Y + s * (L + 0.006), 0}}, [](double f) { return 0.0058 * (1 - 0.7 * f); }, d.sk, {.cols = 6, .caps = true});
    },
  });

  reg({
    .id = "distaff",
    .label = "Distaff",
    .about = "A distaff: a stick 88 cm long with a cone of combed wool dressed on its top half and a ribbon wound round it, its foot at the origin and its wool up +Y. It is stuck through the belt at the left side and held there by the elbow, the hands free: `Spin` has it so, with the `spindle`.",
    .kind = "tool",
    .filed = filed("ancient medieval-steam norse mediterranean europe"),
    .channels = {{"main", {.label = "Stick", .color = "#7f5a34", .kind = "plastic"}}, {"wool", {.label = "Wool", .color = "#e9e2d2", .kind = "fur"}}, {"ribbon", {.label = "Ribbon", .color = "#a8322f", .kind = "cloth"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0095 * d.hand;
      const Line wool = {{0.012, 0.44}, {0.034, 0.47}, {0.05, 0.54}, {0.046, 0.64}, {0.034, 0.75}, {0.018, 0.825}, {0.008, 0.84}};
      rod(d.m("main"), d.sk, r, -0.02, 0.87, {.r1 = r * 0.8});
      ball(d.m("main"), xf({0, 0.875, 0}, {0, 0, 0}, {0.013, 0.016, 0.013}), d.sk, {.rows = 5, .cols = 8});
      lathe(d.m("wool"), wool, FLAT, d.sk, {.cols = 14, .warp = [](Vec3& q, double a, int i) { const double k = 1 + 0.07 * sin(a * 3 + i * 1.7); q.x *= k, q.z *= k; }});
      const auto rad = [&](double y) {
        for (size_t i = 1; i < wool.size(); i++) if (y <= wool[i][1]) return lerp(wool[i - 1][0], wool[i][0], (y - wool[i - 1][1]) / (wool[i][1] - wool[i - 1][1]));
        return 0.01;
      };
      for (int s : {-1, 1}) {
        List<Vec3> wound;
        for (int i = 0; i < 22; i++) { const double f = i / 21.0, y = lerp(0.48, 0.8, f), a = s * f * TAU * 1.5, q = rad(y) * 1.05 + 0.002; wound.emplace_back(q * cos(a), y, q * sin(a)); }
        sweep(d.m("ribbon"), wound, Girth(0.0055, 0.0018), d.sk, {.cols = 4, .caps = true, .up = Vec3(0, 1, 0)});
      }
    },
  });

  reg({
    .id = "potterswheel",
    .label = "Potter's wheel",
    .about = "A kick wheel in a low frame with a pot of wet clay on it, the head of it 63 cm up: the head, the shaft and the heavy wheel for the foot go round together (part `wheel`: once), and the wall of the pot is drawn up out of it (part `wall`, 7 cm). A bowl of water and a sponge at the right. The potter sits at -Z, a knee either side. `ThrowPot`.",
    .kind = "stand",
    .filed = filed("ancient medieval-modern"),
    .channels = {{"main", {.label = "Frame", .color = "#7c5b38", .kind = "plastic"}}, {"wheel", {.label = "Wheel", .color = "#5e4a36", .kind = "plastic"}}, {"clay", {.label = "Clay", .color = "#a8633f", .kind = "leather"}}, {"water", {.label = "Water", .color = "#a7b7b4", .kind = "glass"}}, {"metal", {.label = "Iron", .color = "#4b5157", .kind = "metal"}}},
    .grip = "item",
    .tall = 0.74,
    .build = [](const PropDraw& d) {
      const double T = POTTERSWHEEL.top, R = POTTERSWHEEL.r, H = POTTERSWHEEL.h, F = 0.5;
      // the frame: four legs, open on the potter's side, a tray round the head
      for (int s : {-1, 1}) {
        box(d.m("main"), xf({s * 0.195, F / 2, 0.2}), {0.045, F, 0.045}, d.sk);
        box(d.m("main"), xf({s * 0.195, F / 2, -0.06}), {0.045, F, 0.045}, d.sk);
        box(d.m("main"), xf({s * 0.195, 0.06, 0.07}), {0.035, 0.04, 0.26}, d.sk);
        box(d.m("main"), xf({s * 0.195, F - 0.02, 0.07}), {0.05, 0.04, 0.32}, d.sk);
      }
      for (double y : {F - 0.02, 0.06}) box(d.m("main"), xf({0, y, 0.2}), {0.39, 0.04, 0.045}, d.sk);
      box(d.m("main"), xf({0, F + 0.01, 0.07}), {0.45, 0.022, 0.36}, d.sk);
      // the shaft's collar, the head and what is on it; the kick wheel under all
      cyl(d.m("metal"), xf({0, F + 0.026, 0}), 0.034, 0.04, 0.016, d.sk, 12);
      const ToSink K = d.part("wheel");
      cyl(K("metal"), xf({0, (T + 0.05) / 2, 0}), 0.0135, 0.0135, T - 0.05, d.sk, 8);
      cyl(K("wheel"), xf({0, T - 0.012, 0}), 0.128, 0.128, 0.024, d.sk, 28);
      cyl(K("wheel"), xf({0, 0.1, 0}), 0.17, 0.17, 0.06, d.sk, 24);
      for (double i = 0; i < 6; i++) box(K("metal"), xf({0.135 * cos(i * TAU / 6), 0.129, 0.135 * sin(i * TAU / 6)}, {0, -i * TAU / 6, 0}), {0.05, 0.006, 0.02}, d.sk);
      for (double r : {0.09, 0.113}) lathe(K("clay"), {{r - 0.003, T}, {r, T + 0.002}, {r + 0.003, T}}, FLAT, d.sk, {.cols = 28});
      // the pot: its foot and belly go round, a hair off true so that it is seen to
      lathe(K("clay"), {{0, T}, {R * 0.82, T}, {R * 0.86, T + 0.012}, {R * 1.05, T + 0.045}, {R, T + 0.082}, {R * 0.86, T + H}, {R * 0.8, T + H + 0.002}, {R * 0.78, T + H - 0.004}, {R * 0.9, T + 0.06}, {0, T + 0.02}}, FLAT, d.sk, {.cols = 24, .warp = [](Vec3& q, double a) { q.x *= 1 + 0.018 * cos(a), q.z *= 1 + 0.018 * cos(a); }});
      // the wall inside it that is drawn up to a neck and a lip
      lathe(d.part("wall")("clay"), {{R * 0.72, T + 0.03}, {R * 0.8, T + H - 0.028}, {R * 0.74, T + H - 0.012}, {R * 0.76, T + H}, {R * 0.82, T + H + 0.007}, {R * 0.76, T + H + 0.009}, {R * 0.66, T + H - 0.004}, {R * 0.64, T + H - 0.02}, {R * 0.64, T + 0.03}}, FLAT, d.sk, {.cols = 24});
      lathe(d.m("clay"), {{0.05, F + 0.021}, {0.074, F + 0.06}, {0.078, F + 0.074}, {0.072, F + 0.074}, {0.066, F + 0.06}, {0, F + 0.03}}, xf({-0.165, 0, 0.17}), d.sk, {.cols = 16});
      lathe(d.m("water"), {{0.069, F + 0.066}, {0, F + 0.066}}, xf({-0.165, 0, 0.17}), d.sk, {.cols = 14});
      if (d.worn >= 1) for (double i = 0; i < 7; i++) ball(d.m("clay"), xf({0.09 + 0.11 * sin(i * 2), F + 0.022, 0.13 + 0.09 * cos(i * 3)}, {0, i, 0}, {0.02, 0.005, 0.014}), d.sk, {.rows = 3, .cols = 6});
    },
    .moves = {
      {"wheel", {.about = "the head, the shaft and the kick wheel: once round", .at = {0, 0, 0}, .turn = V3{0, 360, 0}}},
      {"wall", {.about = "the wall of the pot, drawn up 7 cm between the fingers", .at = {0, POTTERSWHEEL.top, 0}, .slide = V3{0, POTTERSWHEEL.rise, 0}}},
    },
  });

  reg({
    .id = "solderingiron",
    .label = "Soldering iron",
    .about = "A soldering iron: a cork-ribbed handle in the fist, a guard and a hot copper bit 19 cm out past the thumb, a length of its cord out of the bottom. `Repair`, `Weld`.",
    .kind = "tool",
    .filed = filed("machine-scifi wasteland"),
    .channels = {{"main", {.label = "Handle", .color = "#2f5f8a", .kind = "plastic"}}, {"metal", {.label = "Steel", .color = "#a8b0b6", .kind = "metal"}}, {"tip", {.label = "Bit", .color = "#c4733a", .kind = "metal"}}, {"cord", {.label = "Cord", .color = "#1f2226", .kind = "rubber"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0125 * d.hand;
      rod(d.m("main"), d.sk, r, -0.065, 0.06, {.r1 = r * 0.86});
      for (int i = 0; i < 4; i++) rod(d.m("main"), d.sk, r * 1.13, -0.045 + i * 0.024, -0.036 + i * 0.024);
      cyl(d.m("metal"), xf({0, 0.064, 0}), 0.019, 0.019, 0.004, d.sk, 12);
      rod(d.m("metal"), d.sk, 0.0075, 0.064, 0.15);
      for (int i = 0; i < 3; i++) rod(d.m("metal"), d.sk, 0.0088, 0.08 + i * 0.012, 0.085 + i * 0.012);
      sweep(d.m("tip"), {{0, 0.15, 0}, {0, 0.178, 0}, {0, 0.194, 0.0}}, [](double f) { return Girth(0.0048 * (1 - 0.4 * f), 0.0048 * (1 - 0.85 * f)); }, d.sk, {.cols = 6, .caps = true, .up = Vec3(1, 0, 0)});
      sweep(d.m("cord"), {{0, -0.062, 0}, {0, -0.095, 0}, {0.004, -0.14, -0.014}, {0.004, -0.2, -0.05}}, 0.0036, d.sk, {.cols = 6, .caps = true});
    },
  });

  reg({
    .id = "anglegrinder",
    .label = "Angle grinder",
    .about = "A grinder held round its body: the motor in the fist, the head out past the thumb with a thin cutting disc that stands along the grip, its rim 24 cm out and 9 cm to +Z, half in a guard, and a side handle to -X. `Weld` cuts with it.",
    .kind = "tool",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Body", .color = "#1f6b57", .kind = "plastic"}}, {"trim", {.label = "Grip", .color = "#23262a", .kind = "rubber"}}, {"metal", {.label = "Head & guard", .color = "#9ba3a9", .kind = "metal"}}, {"disc", {.label = "Disc", .color = "#3a3d42", .kind = "felt"}}},
    .grip = "handle",
    .thick = 0.048,
    .build = [](const PropDraw& d) {
      const double r = 0.0235 * d.hand;
      rod(d.m("main"), d.sk, r, -0.1, 0.075, {.r1 = r * 1.06, .segs = 12});
      for (double y : {-0.09, -0.06, 0.05}) rod(d.m("trim"), d.sk, r * 1.05, y, y + 0.014, {.segs = 12});
      box(d.m("trim"), xf({0, 0.02, -r * 0.98}), {0.02, 0.05, 0.008}, d.sk);
      sweep(d.m("trim"), {{0, -0.098, 0}, {0, -0.14, 0}, {0.01, -0.19, -0.02}}, 0.0048, d.sk, {.cols = 6, .caps = true});
      // the head turns the drive across: the disc stands in the plane of Y and Z on the thumb's side
      sweep(d.m("metal"), {{0, 0.07, 0}, {0, 0.105, 0.002}, {0, 0.145, 0.014}}, [](double f) { return 0.026 - 0.005 * f; }, d.sk, {.cols = 10, .caps = true});
      const V3 C = {0.032, 0.16, 0.03};
      const double Rd = d.worn >= 2 ? 0.054 : 0.062;
      cyl(d.m("metal"), xf({0.018, C[1], C[2] - 0.004}, ACROSS), 0.017, 0.02, 0.03, d.sk, 10);
      cyl(d.m("disc"), xf(C, ACROSS), Rd, Rd, 0.0026, d.sk, 26);
      cyl(d.m("metal"), xf({C[0] + 0.004, C[1], C[2]}, ACROSS), 0.013, 0.013, 0.006, d.sk, 8);
      cut(d.m("metal"), d.sk, joined({arc(C[2], C[1], 0.068, 150, 330, 12), reversed(arc(C[2], C[1], 0.02, 150, 330, 6))}), 0.0022, {.m = xf({C[0] - 0.006, 0, 0}) * EDGE});
      lathe(d.m("metal"), {{0.0665, -0.007}, {0.069, -0.007}, {0.069, 0.009}, {0.0665, 0.009}, {0.0665, -0.007}}, xf(C, ACROSS) * xf({0, 0, 0}, {0, 0, 0}), d.sk, {.cols = 14, .arc = V2{60 * DEG, 240 * DEG}});
      sweep(d.m("trim"), {{-0.022, 0.125, 0.008}, {-0.06, 0.13, 0.008}, {-0.13, 0.135, 0.008}}, [](double f) { return f < 0.3 ? 0.008 : 0.0155; }, d.sk, {.cols = 9, .caps = true});
    },
  });

  reg({
    .id = "boltcutters",
    .label = "Bolt cutters",
    .about = "Bolt cutters 80 cm long with their handles closed, both in the fist at the near end, the other hand on them a forearm on: short heavy jaws 60 to 70 cm out past the thumb. They open a lock or a fence. `Lever`; a blow with `Attack`.",
    .kind = "tool",
    .filed = filed("machine-scifi wasteland"),
    .channels = {{"main", {.label = "Handles", .color = "#c2352e", .kind = "metal"}}, {"grip", {.label = "Grips", .color = "#1d1f22", .kind = "rubber"}}, {"metal", {.label = "Jaws", .color = "#6d757b", .kind = "metal"}}},
    .grip = "handle",
    .thick = FistGirth(0.0225, 0.04),
    .build = [](const PropDraw& d) {
      for (int s : {-1, 1}) {
        const double z = s * 0.0105 * d.hand;
        rod(d.m("grip"), d.sk, 0.0112 * d.hand, -0.09, 0.09, {.z = z});
        sweep(d.m("main"), {{0, 0.08, z}, {0, 0.3, z * 1.25}, {0, 0.5, z * 1.9}, {0, 0.545, z * 1.5}}, 0.0095, d.sk, {.cols = 8, .caps = true});
        // the links, the bolts of the joint, the jaw
        cut(d.m("metal"), d.sk, {{s * 0.004, 0.53}, {s * 0.034, 0.545}, {s * 0.036, 0.6}, {s * 0.026, 0.645}, {s * 0.016, 0.7}, {s * 0.003, 0.705}, {s * 0.001, 0.63}}, 0.013, {.m = EDGE});
        for (double y : {0.558, 0.612}) cyl(d.m("main"), xf({0, y, s * 0.022}, ACROSS), 0.0082, 0.0082, 0.022, d.sk, 8);
      }
      for (int x : {-1, 1}) box(d.m("metal"), xf({x * 0.0085, 0.585, 0}), {0.004, 0.078, 0.05}, d.sk);
    },
  });

  // ---------------------------------------------------------------- the mine

  reg({
    .id = "drillsteel",
    .label = "Hand drill",
    .about = "A miner's drill for the left hand: a bar of eight-sided steel, its burred head 8 cm over the fist and its star-shaped bit 13.5 cm under it, struck and turned, struck and turned. `Chisel`, with the `drillhammer`.",
    .kind = "tool",
    .filed = filed("renaissance-machine frontier | wasteland"),
    .channels = {{"main", {.label = "Steel", .color = "#5a6168", .kind = "metal"}}, {"edge", {.label = "Bright steel", .color = "#a7afb5", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0118 * d.hand;
      cyl(d.m("main"), xf({0, -0.024, 0}), r, r, 0.19, d.sk, 8);
      lathe(d.m("edge"), {{0, 0.078}, {0.012, 0.0775}, {0.0165, 0.072}, {0.015, 0.066}, {r * 0.98, 0.064}}, FLAT, d.sk, {.cols = 9, .warp = [&](Vec3& q, double a) { const double k = 1 + 0.08 * sin(a * 4) * (d.worn + 1) * 0.5; q.x *= k, q.z *= k; }});
      cyl(d.m("main"), xf({0, -0.124, 0}), r, 0.0155, 0.014, d.sk, 8);
      for (int a : {0, 90}) box(d.m("edge"), xf({0, -0.1325, 0}, {0, a * DEG, 0}), {0.034, 0.007, 0.006}, d.sk);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"head", {0, 0.078, 0}}, {"edge", {0, -0.135, 0}}}; },
  });

  reg({
    .id = "drillhammer",
    .label = "Drill hammer",
    .about = "The miner's hammer for one hand: a short ash haft and a head of two round faces to +Z and -Z, 26 cm up from the fist as the mallet's are. `Chisel`, with the `drillsteel`; `Hammer`.",
    .kind = "tool",
    .filed = filed("renaissance-machine frontier | modern wasteland"),
    .channels = {{"handle", {.label = "Haft", .color = "#b08a55", .kind = "plastic"}}, {"head", {.label = "Head", .color = "#3f454c", .kind = "metal"}}, {"trim", {.label = "Faces", .color = "#a3abb1", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double y = 0.262;
      rod(d.m("handle"), d.sk, 0.0138 * d.hand, -0.075, 0.29, {.r1 = 0.0125, .flat = 1.3});
      lathe(d.m("head"), {{0, -0.058}, {0.021, -0.058}, {0.0265, -0.05}, {0.0265, -0.03}, {0.022, -0.02}, {0.022, 0.02}, {0.0265, 0.03}, {0.0265, 0.05}, {0.021, 0.058}, {0, 0.058}}, xf({0, y, 0}, {90 * DEG, 0, 0}), d.sk, {.cols = 8});
      for (int s : {-1, 1}) cyl(d.m("trim"), xf({0, y, s * 0.0584}, {90 * DEG, 0, 0}), 0.02, 0.02, 0.0018, d.sk, 8);
      box(d.m("trim"), xf({0, 0.2905, 0}, {0, 0.2, 0}), {0.004, 0.008, 0.02}, d.sk);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"face", {0, 0.262, 0.058}}}; },
  });

  reg({
    .id = "goldpan",
    .label = "Gold pan",
    .about = "A prospector's pan of black iron, 38 cm across, held level by its rim in both fists: the right one has it here, +Y ahead along the rim and +Z up, the middle of it 19 cm to -X. Water (`goldpan_water`), gravel, and a few bright grains in the crook of it. `Pan`.",
    .kind = "tool",
    .filed = filed("renaissance-machine frontier | modern wasteland"),
    .channels = {{"main", {.label = "Iron", .color = "#3d4043", .kind = "metal"}}, {"gravel", {.label = "Gravel", .color = "#7d6b55", .kind = "felt"}}, {"water", {.label = "Water", .color = "#8fa9a4", .kind = "glass"}}, {"gold", {.label = "Gold", .color = "#f0c13a", .kind = "metal"}}},
    .grip = "handle",
    .thick = 0.011,
    .build = [](const PropDraw& d) {
      const double R = GOLDPAN.r, D = GOLDPAN.deep;
      const Mat4 at = xf({-R, 0, 0}, {90 * DEG, 0, 0});
      lathe(d.m("main"), {{0, -D}, {0.115, -D}, {R - 0.008, -0.004}, {R + 0.004, 0.0}, {R + 0.004, 0.005}, {R - 0.012, 0.003}, {0.111, -D + 0.004}, {0, -D + 0.004}}, at, d.sk, {.cols = 26, .warp = [&](Vec3& q, double a, int i) { if (d.worn >= 2 && i > 1 && i < 6) q.y += 0.01 * pow(max(0, cos(a - 2)), 8); }});
      // three ridges down one side, which hold the gold back
      for (double f : {0.3, 0.5, 0.7}) {
        const double r = lerp(0.111, R - 0.012, f), y = lerp(-D + 0.004, 0.003, f);
        List<Vec3> ridge;
        for (const auto& [x, z] : arc(0, 0, r, 45, 135, 10)) ridge.emplace_back(x, y, z);
        sweep(d.m("main"), through(at, ridge), 0.004, d.sk, {.cols = 4, .caps = true});
      }
      lathe(d.m("water"), {{lerp(0.111, R - 0.012, 0.5), lerp(-D + 0.004, 0.003, 0.5)}, {0, -D + 0.038}}, at, d.sk, {.cols = 22});
      ball(d.m("gravel"), xf({-R - 0.02, -0.03, -D + 0.014}, {0, 0, 0.5}, {0.09, 0.065, 0.02}), d.sk, {.rows = 5, .cols = 12});
      for (double i = 0; i < 18; i++) { const double a = i * 2.4, q = 0.085 * sqrt((i + 0.5) / 18); ball(d.m("gravel"), xf({-R - 0.02 + q * cos(a), -0.03 + q * 0.8 * sin(a), -D + 0.034 - q * 0.18}, {i, i, 0}, {0.009, 0.007, 0.006}), d.sk, {.rows = 3, .cols = 5}); }
      for (double i = 0; i < 7; i++) ball(d.m("gold"), xf({-R + 0.05 * cos(i * 1.3 + 1), 0.078 + 0.018 * sin(i * 2.1), -D + 0.0405}, {i, 0, i}, {0.0042, 0.0034, 0.0026}), d.sk, {.rows = 3, .cols = 5});
    },
  });

  reg({
    .id = "dynamite",
    .label = "Stick of dynamite",
    .about = "A paper-wrapped stick of explosive in the fist with a short fuse alight at its top (`dynamite_glow`: hide it for one that is not lit): 20 cm long. `Throw`; put down with `Give`, handed on with `Take`.",
    .kind = "weapon",
    .filed = filed("steam-machine frontier | wasteland"),
    .channels = {{"main", {.label = "Paper", .color = "#b5322a", .kind = "cloth"}}, {"band", {.label = "Label", .color = "#e2d3ac", .kind = "cloth"}}, {"fuse", {.label = "Fuse", .color = "#4a4038", .kind = "straw"}}, {"glow", {.label = "Spark", .color = "#ffc04a", .kind = "glow"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0155 * d.hand;
      lathe(d.m("main"), {{0, -0.095}, {r * 0.7, -0.094}, {r, -0.088}, {r, 0.098}, {r * 0.7, 0.104}, {0, 0.105}}, FLAT, d.sk, {.cols = 10});
      rod(d.m("band"), d.sk, r + 0.0006, 0.05, 0.078, {.segs = 10});
      for (double y : {-0.08, 0.09}) rod(d.m("fuse"), d.sk, r + 0.0008, y - 0.0015, y + 0.0015, {.segs = 10});
      const Vec3 end = d.worn >= 2 ? Vec3(0.012, 0.135, 0.01) : Vec3(0.024, 0.165, 0.02);
      sweep(d.m("fuse"), {{0, 0.1, 0}, {0, 0.12, 0}, {0.004, 0.14, 0.004}, end}, 0.0026, d.sk, {.cols = 5, .caps = true});
      ball(d.m("glow"), xf(end.toArray(), {0, 0, 0}, 0.0062), d.sk, {.rows = 4, .cols = 6});
      for (int i = 0; i < 7; i++) {
        const double a = i * 2.4;
        const Vec3 way = Vec3(cos(a), 0.7 + 0.4 * sin(i * 3), sin(a)).normalize();
        sweep(d.m("glow"), {end.clone().addScaledVector(way, 0.005), end.clone().addScaledVector(way, 0.018 + 0.006 * (i % 3))}, [](double f) { return 0.0014 * (1 - 0.8 * f); }, d.sk, {.cols = 4, .caps = true});
      }
    },
  });

  reg({
    .id = "geohammer",
    .label = "Geologist's hammer",
    .about = "A hammer all of one piece of steel with a rubber grip: a square face to +Z and a pick to -Z, 26 cm up from the fist. It breaks rock and looks inside. `Hammer`, `Chisel`; a blow with `Attack`.",
    .kind = "tool",
    .filed = filed("steam-scifi wasteland"),
    .channels = {{"main", {.label = "Steel", .color = "#9aa2a8", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#2a5a8c", .kind = "rubber"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double y = 0.255;
      rod(d.m("grip"), d.sk, 0.0135 * d.hand, -0.08, 0.065, {.flat = 1.25});
      for (int i = 0; i < 5; i++) rod(d.m("grip"), d.sk, 0.0146 * d.hand, -0.066 + i * 0.026, -0.056 + i * 0.026, {.flat = 1.25});
      sweep(d.m("main"), {{0, 0.06, 0}, {0, 0.16, 0}, {0, y, 0}}, Girth(0.0068, 0.0105), d.sk, {.cols = 6, .caps = true, .up = Vec3(1, 0, 0)});
      box(d.m("main"), xf({0, y, 0.004}), {0.023, 0.03, 0.04}, d.sk);
      box(d.m("main"), xf({0, y, 0.04}), {0.019, 0.02, 0.034}, d.sk);
      box(d.m("main"), xf({0, y, 0.058}), {0.026, 0.026, 0.014}, d.sk);
      sweep(d.m("main"), {{0, y, -0.012}, {0, y - 0.002, -0.06}, {0, y - 0.016, -0.112}}, [](double f) { return Girth(0.0115 * (1 - 0.86 * f), 0.013 * (1 - 0.8 * f)); }, d.sk, {.cols = 4, .caps = true, .up = Vec3(1, 0, 0)});
    },
  });

  reg({
    .id = "sampletube",
    .label = "Sample tube",
    .about = "A core of rock in a clear tube with a steel cap at each end and a label, held by its lower part: its middle 10 cm out past the thumb, 27 cm long. `Examine` holds it to the light; `Give`, `Take`.",
    .kind = "vessel",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Tube", .color = "#cfe0e4", .kind = "glass"}}, {"trim", {.label = "Caps", .color = "#8d959b", .kind = "metal"}}, {"core", {.label = "Core", .color = "#9a7a5c", .kind = "plastic"}}, {"seam", {.label = "Seams", .color = "#4d6a78", .kind = "plastic"}}, {"label", {.label = "Label", .color = "#e8e3d2", .kind = "plastic"}}},
    .grip = "handle",
    .thick = 0.0285,
    .build = [](const PropDraw& d) {
      const double r = 0.0165 * d.hand, y0 = -0.075, y1 = 0.195;
      for (const auto& [a, b] : Line{{y0, y0 + 0.02}, {y1 - 0.02, y1}}) {
        rod(d.m("trim"), d.sk, r * 1.1, a, b, {.segs = 12});
        for (int i = 0; i < 3; i++) rod(d.m("trim"), d.sk, r * 1.16, a + 0.003 + i * 0.006, a + 0.0055 + i * 0.006, {.segs = 12});
      }
      // the core, broken in three places and banded with seams; the tube over its upper half is what the eye goes through
      const struct { double a, b; bool seam; } beds[] = {{y0 + 0.02, 0.03, false}, {0.03, 0.042, true}, {0.042, 0.086, false}, {0.088, 0.096, true}, {0.096, 0.13, false}, {0.132, 0.152, true}, {0.152, y1 - 0.02, false}};
      for (const auto& [a, b, seam] : beds) if (d.worn < 3 || b < 0.16) rod(d.m(seam ? "seam" : "core"), d.sk, r * (seam ? 0.9 : 0.88), a, b, {.segs = 10});
      for (double y : {0.028, 0.109}) lathe(d.m("main"), {{r, y}, {r * 1.02, y + 0.002}, {r, y + 0.004}}, FLAT, d.sk, {.cols = 12});
      for (double a : {0.6, 2.2, 3.9, 5.4}) box(d.m("main"), xf({r * 0.98 * cos(a), 0.06, r * 0.98 * sin(a)}, {0, -a, 0}), {0.0016, 0.22, 0.003}, d.sk);
      box(d.m("label"), xf({0, 0.064, r * 0.97}), {0.018, 0.04, 0.003}, d.sk);
      for (int i = 0; i < 3; i++) box(d.m("seam"), xf({0, 0.052 + i * 0.01, r * 0.97 + 0.0017}), {0.012, 0.0028, 0.0006}, d.sk);
    },
  });

  reg({
    .id = "mininglaser",
    .label = "Mining laser",
    .about = "A heavy cutting laser for rock, held as a long gun is: a body in warning stripes with a cooling jacket of rings before it, a big lens where the `rifle` has its muzzle, a brace for the shoulder and a cable from its heel. `AimRifle`, `FireRifle`, `AimKneel`.",
    .kind = "tool",
    .filed = filed("scifi wasteland"),
    .channels = {{"main", {.label = "Body", .color = "#d39a22", .kind = "metal"}}, {"frame", {.label = "Frame", .color = "#2c3036", .kind = "plastic"}}, {"trim", {.label = "Jacket", .color = "#8f989e", .kind = "metal"}}, {"glow", {.label = "Lens", .color = "#ff5a36", .kind = "glow"}}, {"warn", {.label = "Stripes", .color = "#1b1d20", .kind = "plastic"}}},
    .grip = "handle",
    .thick = FistGirth(0.03, 0.043),
    .build = [](const PropDraw& d) {
      const double Y = RIFLE.muzzle[1], Z = RIFLE.muzzle[2];
      box(d.m("frame"), xf({0, -0.012, -0.004}, {-18 * DEG, 0, 0}), {0.03 * d.hand, 0.1, 0.04}, d.sk);
      guard(d.m("frame"), d.sk);
      // the brace and its plate, the cable out of the heel
      box(d.m("frame"), xf({0, 0.052, -0.2}), {0.03, 0.03, 0.26}, d.sk);
      box(d.m("frame"), xf({0, 0.02, -0.335}), {0.045, 0.13, 0.024}, d.sk);
      sweep(d.m("frame"), {{0, 0.055, -0.09}, {0.03, 0.02, -0.16}, {0.036, -0.06, -0.2}, {0.03, -0.2, -0.19}}, 0.011, d.sk, {.cols = 7, .caps = true});
      // the body, a block with sloped ends, stripes across its nose
      cut(d.m("main"), d.sk, {{-0.1, 0.036}, {-0.1, 0.104}, {-0.06, 0.13}, {0.2, 0.13}, {0.25, 0.108}, {0.25, 0.04}, {0.2, 0.022}, {0.12, 0.034}}, 0.084, {.m = EDGE});
      for (int i = 0; i < 4; i++) for (int s : {-1, 1}) if (d.worn < 3 || i != 2) box(d.m("warn"), xf({s * 0.0425, 0.078, 0.13 + i * 0.03}, {35 * DEG, 0, 0}), {0.0016, 0.075, 0.0125}, d.sk);
      box(d.m("glow"), xf({0, 0.1312, 0.05}), {0.03, 0.003, 0.09}, d.sk);
      box(d.m("frame"), xf({0, 0.034, RIFLE.fore[2]}), {0.052, 0.034, 0.14}, d.sk);
      // the jacket: rings round the tube, three rails that hold the lens
      cyl(d.m("frame"), xf({0, Y, 0.46}, {90 * DEG, 0, 0}), 0.026, 0.026, 0.44, d.sk, 12);
      for (int i = 0; i < 9; i++) cyl(d.m("trim"), xf({0, Y, 0.29 + i * 0.038}, {90 * DEG, 0, 0}), 0.038, 0.038, 0.012, d.sk, 14);
      for (int i = 0; i < 3; i++) { const double a = i * TAU / 3 + PI / 2; box(d.m("main"), xf({0.041 * cos(a), Y + 0.041 * sin(a), 0.47}, {0, 0, a}), {0.008, 0.014, 0.42}, d.sk); }
      lathe(d.m("trim"), {{0.032, 0.655}, {0.05, 0.68}, {0.052, Z - 0.004}, {0.046, Z}, {0.041, Z - 0.012}}, xf({0, Y, 0}, {90 * DEG, 0, 0}), d.sk, {.cols = 14});
      ball(d.m("glow"), xf({0, Y, Z - 0.016}, {0, 0, 0}, {0.041, 0.041, 0.012}), d.sk, {.rows = 6, .cols = 12});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"muzzle", RIFLE.muzzle}, {"fore", RIFLE.fore}}; },
  });

  // ---------------------------------------------------------------- the road and the water

  reg({
    .id = "saddlebag",
    .label = "Saddlebags",
    .about = "A pair of leather saddlebags joined by a broad yoke, taken off the horse and hung over the fist by the yoke: a bag to each side of it, their feet 47 cm from the fist to +Z. `CarryHung`.",
    .kind = "load",
    .filed = filed("ancient medieval-steam frontier steppe mideast | wasteland"),
    .channels = {{"main", {.label = "Leather", .color = "#7c4b2a", .kind = "leather"}}, {"trim", {.label = "Straps", .color = "#4a2c1a", .kind = "leather"}}, {"metal", {.label = "Buckles", .color = "#b59a4e", .kind = "metal"}}},
    .grip = "handle",
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double F = 0.47, H = 0.25, W = 0.27, T = 0.075;
      const Mat4 at = hung(F);
      // the yoke over the fist
      sweep(d.m("main"), through(at, xy({{-0.052, 0.2}, {-0.05, F - 0.09}, {-0.03, F - 0.015}, {0, F + 0.006}, {0.03, F - 0.015}, {0.05, F - 0.09}, {0.052, 0.2}})), [&](double f) { return Girth((0.05 + 0.05 * pow(2 * f - 1, 2)) * (abs(2 * f - 1) < 0.4 ? d.hand : 1), 0.0045); }, d.sk, {.cols = 4, .caps = true, .up = Vec3(0, 1, 0)});
      for (int s : {-1, 1}) {
        const Mat4 o = at * xf({s * 0.058, 0, 0}, {0, 0, s * 0.03});
        // a bag: full at its foot, rounded at its corners, a flap over the outer face held by two straps
        cut(d.m("main"), d.sk, {{-W / 2, 0.03}, {-W / 2 + 0.03, 0}, {W / 2 - 0.03, 0}, {W / 2, 0.03}, {W / 2 - 0.006, H - 0.02}, {W / 2 - 0.024, H}, {-W / 2 + 0.024, H}, {-W / 2 + 0.006, H - 0.02}}, T, {.m = o * xf({s * T / 2, 0, 0}, {0, 90 * DEG, 0})});
        cut(d.m("main"), d.sk, {{-W / 2 - 0.004, H + 0.004}, {W / 2 + 0.004, H + 0.004}, {W / 2 + 0.002, H * 0.5}, {0, H * 0.36}, {-W / 2 - 0.002, H * 0.5}}, 0.006, {.m = o * xf({s * (T + 0.003), 0, 0}, {0, 90 * DEG, 0})});
        box(d.m("main"), o * xf({s * T / 2, H + 0.002, 0}), {T + 0.008, 0.007, W}, d.sk);
        for (double z : {-0.07, 0.07}) {
          if (d.worn >= 2 && s > 0 && z > 0) continue;
          box(d.m("trim"), o * xf({s * (T + 0.0075), H * 0.5, z}), {0.004, H * 0.74, 0.02}, d.sk);
          box(d.m("metal"), o * xf({s * (T + 0.0105), H * 0.36, z}), {0.004, 0.022, 0.028}, d.sk);
        }
        ball(d.m("main"), o * xf({s * T * 0.98, 0.06, 0}, {0, 0, 0}, {0.018, 0.05, W * 0.4}), d.sk, {.rows = 5, .cols = 10});
      }
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.47}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "ridingcrop",
    .label = "Riding crop",
    .about = "A short stiff whip for a rider: a leather grip in the fist, a loop for the wrist and 52 cm of plaited shaft past the thumb to a flat keeper. `Slash`; under the arm of an officer it is only for show.",
    .kind = "tool",
    .filed = filed("renaissance-modern"),
    .channels = {{"main", {.label = "Shaft", .color = "#2a211c", .kind = "leather"}}, {"grip", {.label = "Grip", .color = "#5a3420", .kind = "leather"}}, {"metal", {.label = "Collar", .color = "#c2c8cc", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0098 * d.hand;
      rod(d.m("grip"), d.sk, r, -0.08, 0.062);
      for (int i = 0; i < 6; i++) box(d.m("grip"), xf({0, -0.065 + i * 0.022, 0}, {0, i * 0.7, 0.35}), {r * 2.12, 0.004, r * 2.12}, d.sk);
      for (double y : {-0.084, 0.066}) rod(d.m("metal"), d.sk, r * 1.12, y - 0.005, y + 0.005);
      sweep(d.m("grip"), {{0, -0.085, 0}, {0.012, -0.12, 0.018}, {0.004, -0.16, 0.03}, {-0.012, -0.13, 0.012}, {-0.002, -0.088, 0}}, Girth(0.0042, 0.0016), d.sk, {.cols = 4, .caps = true});
      sweep(d.m("main"), {{0, 0.066, 0}, {0, 0.25, 0.002}, {0, 0.42, 0.008}, {0, 0.52, 0.014}}, [](double f) { return 0.0062 - 0.0028 * f; }, d.sk, {.cols = 6, .caps = true});
      sweep(d.m("main"), {{0, 0.515, 0.014}, {0, 0.545, 0.017}, {0, 0.585, 0.02}}, [](double f) { return Girth(0.008 + 0.006 * f, 0.0024); }, d.sk, {.cols = 4, .caps = true, .up = Vec3(1, 0, 0)});
    },
  });

  reg({
    .id = "puntpole",
    .label = "Punt pole",
    .about = "A pole of 4.3 m to push a flat boat along with, held at its middle: 2.2 m of it below the fist (-Y) to an iron shoe with two prongs, the wet end darker. `Pole`.",
    .kind = "tool",
    .filed = filed("ancient medieval-modern eastasia"),
    .channels = {{"main", {.label = "Pole", .color = "#b99258", .kind = "plastic"}}, {"wet", {.label = "Wet end", .color = "#7a5c38", .kind = "plastic"}}, {"metal", {.label = "Shoe", .color = "#4b5157", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0155 * d.hand, F = PUNTPOLE.foot, T = PUNTPOLE.top, Q = -1.25;
      sweep(d.m("main"), {{0, Q, 0.004}, {0, -0.4, 0}, {0, 0.5, -0.003}, {0, T, 0.003}}, [&](double f) { return r * (1.12 - 0.3 * f); }, d.sk, {.cols = 8, .caps = true});
      sweep(d.m("wet"), {{0, F + 0.06, 0}, {0, Q - 0.4, 0.002}, {0, Q, 0.004}}, [&](double f) { return r * (1.18 - 0.05 * f); }, d.sk, {.cols = 8, .caps = true});
      cyl(d.m("metal"), xf({0, F + 0.07, 0}), r * 1.3, r * 1.36, 0.14, d.sk, 8);
      for (int s : {-1, 1}) sweep(d.m("metal"), {{s * 0.008, F + 0.01, 0}, {s * 0.034, F - 0.03, 0}, {s * 0.038, F - 0.09, 0}}, [](double f) { return 0.009 * (1 - 0.5 * f); }, d.sk, {.cols = 5, .caps = true});
    },
  });

  reg({
    .id = "tiller",
    .label = "Tiller",
    .about = "The head of a boat's rudder with its tiller, on a piece of the stern: the bar comes ahead (+Z) 1.05 m from the rudder post to a turned end 86 cm over the boards, where the hand is (part `bar`: 24 degrees over to the left, and with a negative amount to the right). The post stands at the origin. `Steer`.",
    .kind = "stand",
    .filed = filed("medieval-modern norse sail"),
    .channels = {{"main", {.label = "Tiller", .color = "#a5713c", .kind = "plastic"}}, {"wood", {.label = "Stern & rudder", .color = "#6b4a2c", .kind = "plastic"}}, {"metal", {.label = "Iron", .color = "#4b5157", .kind = "metal"}}, {"rope", {.label = "Grip", .color = "#c9b385", .kind = "straw"}}},
    .grip = "item",
    .tall = TILLER.tall,
    .build = [](const PropDraw& d) {
      const double H = d.tall, k = d.tall / TILLER.tall, L = TILLER.length * k, P = H - 0.12 * k;
      const auto plank = [](double wide, double y) {
        List<Vec3> line;
        for (int j = 0; j < 9; j++) { const double x = (j / 8.0 - 0.5) * wide; line.emplace_back(x, y, 0.1 + 0.55 * x * x); }
        return line;
      };
      // the top of the stern: a curved plank wall the post stands behind
      for (int i = 0; i < 3; i++) sweep(d.m("wood"), plank(0.9, 0.08 + i * 0.17), Girth(0.078, 0.014), d.sk, {.cols = 4, .caps = true, .up = Vec3(0, 1, 0)});
      sweep(d.m("wood"), plank(0.98, 0.545), Girth(0.034, 0.02), d.sk, {.cols = 4, .caps = true, .up = Vec3(0, 0, 1)});
      for (double y : {0.18, 0.44}) box(d.m("metal"), xf({0, y, 0.05}), {0.09, 0.03, 0.09}, d.sk);
      const ToSink K = d.part("bar");
      // the rudder's head turns with the bar
      box(K("wood"), xf({0, (P + 0.04) / 2, 0}), {0.06, P + 0.04, 0.075}, d.sk);
      cut(K("wood"), d.sk, {{-0.05, 0}, {-0.3, 0}, {-0.34, 0.2}, {-0.2, 0.5}, {-0.05, 0.56}}, 0.036, {.m = EDGE});
      box(K("metal"), xf({0, P, 0.012}), {0.075, 0.05, 0.11}, d.sk);
      sweep(K("main"), {{0, P, -0.04}, {0, P + 0.01, 0.2 * k}, {0, P + 0.06 * k, 0.55 * k}, {0, H - 0.012, 0.85 * k}, {0, H, L - 0.09}, {0, H, L + 0.04}}, [&](double f) { return Girth(lerp(0.024, 0.0135 * d.hand, f), lerp(0.03, 0.0135 * d.hand, f)); }, d.sk, {.cols = 8, .caps = true, .up = Vec3(1, 0, 0)});
      ball(K("main"), xf({0, H, L + 0.05}, {0, 0, 0}, {0.021 * d.hand, 0.021 * d.hand, 0.024}), d.sk, {.rows = 6, .cols = 10});
      for (int i = 0; i < 9; i++) lathe(K("rope"), {{0.0135 * d.hand, -0.0055}, {0.0172 * d.hand, 0}, {0.0135 * d.hand, 0.0055}}, xf({0, H, L - 0.075 + i * 0.0115}, {90 * DEG, 0, 0}), d.sk, {.cols = 8});
    },
    .moves = {{"bar", {.about = "the tiller and the rudder with it: amidships, 24 degrees over to the left at 1 and as far to the right at -1", .at = {0, 0, 0}, .turn = V3{0, TILLER.over, 0}}}},
  });

  reg({
    .id = "sextant",
    .label = "Sextant",
    .about = "A brass sextant held by the handle at its back: a frame of a sixth of a circle with its arm and scale, two mirrors and dark glasses, and a small telescope along Y whose eyepiece is 16 cm out past the thumb as the spyglass's is. `Spyglass` takes the sun with it.",
    .kind = "device",
    .filed = filed("sail-machine"),
    .channels = {{"main", {.label = "Brass", .color = "#b8934a", .kind = "metal"}}, {"grip", {.label = "Handle", .color = "#4a2c1c", .kind = "plastic"}}, {"glass", {.label = "Glasses", .color = "#5a7a4a", .kind = "glass"}}, {"mirror", {.label = "Mirrors", .color = "#c8d4da", .kind = "metal"}}, {"dark", {.label = "Scale", .color = "#24282c", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      rod(d.m("grip"), d.sk, 0.0125 * d.hand, -0.06, 0.055, {.flat = 1.2});
      // the frame, beside the fist on the thumb's outer side: its plane is that of Y and Z, the arc away down (+Z)
      const double X = -0.045, R = 0.185, a0 = 60, a1 = 120;
      const Mat4 at = xf({X, 0, 0}) * EDGE;
      const V2 apex = {-0.055, -0.02};
      for (double y : {-0.05, 0.045}) cyl(d.m("main"), xf({X / 2, y, 0}, ACROSS), 0.006, 0.006, -X, d.sk, 7);
      const auto p = [&](double r, double a) -> V2 { return {apex[0] + r * sin(a * DEG), apex[1] + r * cos(a * DEG)}; };
      const auto limb = [&](double r0, double r1) {
        Line out;
        for (int i = 0; i < 13; i++) out.push_back(p(r1, lerp(a0, a1, i / 12.0)));
        for (int i = 0; i < 13; i++) out.push_back(p(r0, lerp(a1, a0, i / 12.0)));
        return out;
      };
      cut(d.m("main"), d.sk, limb(R - 0.02, R), 0.007, {.m = at});
      cut(d.m("dark"), d.sk, limb(R - 0.009, R - 0.003), 0.008, {.m = at});
      const auto bar = [&](const V2& a, const V2& b, double w, double x) {
        const bool level = a[0] == b[0];
        sweep(d.m("main"), {{x, a[1], a[0]}, {x, b[1], b[0]}}, Girth(w, 0.0032), d.sk, {.cols = 4, .caps = true, .up = Vec3(0, level ? 0 : 1, level ? 1 : 0).cross(Vec3(1, 0, 0)).normalize()});
      };
      bar(apex, p(R - 0.01, a0 + 2), 0.006, X);
      bar(apex, p(R - 0.01, a1 - 2), 0.006, X);
      bar(p(R * 0.55, a0 + 3), p(R * 0.55, a1 - 3), 0.0045, X);
      // the arm that is moved along the scale, a mirror on its pivot, the other on the frame
      bar(apex, p(R + 0.012, 97), 0.008, X - 0.0085);
      box(d.m("main"), xf({X - 0.01, p(R, 97)[1], p(R, 97)[0]}, {7 * DEG, 0, 0}), {0.012, 0.03, 0.022}, d.sk);
      box(d.m("mirror"), xf({X - 0.022, apex[1], apex[0]}, {40 * DEG, 0, 0}), {0.028, 0.03, 0.005}, d.sk);
      box(d.m("mirror"), xf({X - 0.022, -0.075, 0.01}, {-20 * DEG, 0, 0}), {0.028, 0.024, 0.005}, d.sk);
      for (int i = 0; i < 3; i++) if (d.worn < 2 || i) cyl(d.m("glass"), xf({X - 0.022, -0.052 + i * 0.012, -0.022 + i * 0.004}, {20 * DEG, 0, 0}), 0.012, 0.012, 0.002, d.sk, 10);
      // the telescope, from its eyepiece to the half-silvered mirror
      const Mat4 t = xf({X - 0.022, 0, 0.012});
      lathe(d.m("main"), {{0.007, 0.16}, {0.0125, 0.159}, {0.0125, 0.138}, {0.009, 0.134}, {0.009, 0.06}, {0.0135, 0.052}, {0.0135, 0.02}, {0.011, 0.018}}, t, d.sk, {.cols = 12});
      lathe(d.m("mirror"), {{0.0115, 0.022}, {0, 0.021}}, t, d.sk, {.cols = 10});
      box(d.m("main"), xf({X - 0.009, 0.075, 0.012}), {0.022, 0.012, 0.01}, d.sk);
    },
  });

  reg({
    .id = "hourglass",
    .label = "Hourglass",
    .about = "An hourglass between two turned plates on three pillars, standing on the open hand: 16 cm tall, the sand (`hourglass_sand`) half run through. `Give`, `Take`, `HoldItem`.",
    .kind = "device",
    .filed = filed("medieval-steam europe mideast sail | fantasy"),
    .channels = {{"main", {.label = "Frame", .color = "#6b4426", .kind = "plastic"}}, {"glass", {.label = "Glass", .color = "#d5e4e6", .kind = "glass"}}, {"sand", {.label = "Sand", .color = "#dcb878", .kind = "felt"}}, {"trim", {.label = "Collar", .color = "#b8934a", .kind = "metal"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 at = onPalm() * xf({0, 0.002, -0.02}, {90 * DEG, 0, 0});
      const double H = 0.16, M = H / 2;
      for (double y : {0.0, H - 0.014}) lathe(d.m("main"), {{0, y}, {0.04, y}, {0.044, y + 0.004}, {0.044, y + 0.01}, {0.04, y + 0.014}, {0, y + 0.014}}, at, d.sk, {.cols = 18});
      for (int i = 0; i < 3; i++) {
        const double a = i * TAU / 3 + 0.5;
        lathe(d.m("main"), {{0.004, 0.012}, {0.0036, 0.03}, {0.0055, 0.045}, {0.0034, 0.06}, {0.0052, M}, {0.0034, H - 0.06}, {0.0055, H - 0.045}, {0.0036, H - 0.03}, {0.004, H - 0.012}}, at * xf({0.036 * cos(a), 0, 0.036 * sin(a)}), d.sk, {.cols = 7});
      }
      // the two bulbs: the glass is drawn as its shoulders and its waist, the sand as what is in it
      const Line bulb = {{0.02, 0.014}, {0.027, 0.024}, {0.028, 0.038}, {0.02, 0.058}, {0.0055, M - 0.006}, {0.0042, M}, {0.0055, M + 0.006}, {0.02, H - 0.058}, {0.028, H - 0.038}, {0.027, H - 0.024}, {0.02, H - 0.014}};
      const double run = d.worn >= 2 ? 0.8 : 0.5;
      lathe(d.m("sand"), {{0, 0.0145}, {0.019, 0.0145}, {0.0262, 0.024}, {0.027, 0.03}, {0.012, 0.034 + 0.014 * run}, {0, 0.04 + 0.018 * run}}, at, d.sk, {.cols = 12});
      lathe(d.m("sand"), {{0, M + 0.004}, {0.0045, M + 0.006}, {0.0185, H - 0.058}, {0.021, H - 0.055}, {0, H - 0.06}}, at, d.sk, {.cols = 12});
      cyl(d.m("sand"), at * xf({0, M - 0.018, 0}), 0.0011, 0.0011, 0.04, d.sk, 4);
      lathe(d.m("glass"), bulb, at, d.sk, {.cols = 14, .arc = V2{20 * DEG, 100 * DEG}});
      lathe(d.m("glass"), bulb, at, d.sk, {.cols = 14, .arc = V2{200 * DEG, 280 * DEG}});
      lathe(d.m("trim"), {{0.0048, M - 0.005}, {0.0085, M - 0.004}, {0.0085, M + 0.004}, {0.0048, M + 0.005}}, at, d.sk, {.cols = 10});
    },
  });

  reg({
    .id = "tentpole",
    .label = "Tent poles",
    .about = "Three ash poles 1.8 m long strapped together with brass spigots at their ends, carried on a shoulder as the `timber` is: the fist round them in front of the collarbone. `CarryShoulder`.",
    .kind = "load",
    .filed = filed("ancient medieval-modern wasteland"),
    .channels = {{"main", {.label = "Poles", .color = "#b89058", .kind = "plastic"}}, {"metal", {.label = "Spigots", .color = "#b59a4e", .kind = "metal"}}, {"strap", {.label = "Straps", .color = "#5a3a24", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const SackLines S = sackLines(d.body);
      const V3& crest = S.crest;
      const double r = 0.0135 * d.hand, LEN = 1.8, BACK = 0.98;
      const Vec3 y = S.D(crest[0], crest[1] + r * 1.9 + 0.004, crest[2]).normalize(), x = y.clone().cross(Vec3(0, 1, 0).transformDirection(S.G)).normalize(), z = x.clone().cross(y);
      const Mat4 at = Mat4().makeBasis(x, y, z);
      const double mid = BACK - LEN / 2;
      const Line poles = {{-r, -r * 0.58}, {r, -r * 0.58}, {0, r * 1.15}};
      for (int i = 0; i < 3; i++) {
        const auto& [px, pz] = poles[i];
        const double s = i == 2 && d.worn >= 2 ? 0.12 : 0.02 * i;
        cyl(d.m("main"), at * xf({px, mid + s, pz}), r * 0.98, r * 0.98, LEN, d.sk, 9);
        cyl(d.m("metal"), at * xf({px, mid + s + LEN / 2 + 0.03, pz}), 0.005, 0.005, 0.07, d.sk, 6);
        for (int e : {-1, 1}) cyl(d.m("metal"), at * xf({px, mid + s + e * (LEN / 2 - 0.025), pz}), r * 1.07, r * 1.07, 0.045, d.sk, 9);
      }
      for (double q : {-0.42, 0.42}) lathe(d.m("strap"), {{r * 2.02, -0.012}, {r * 2.24, -0.012}, {r * 2.24, 0.012}, {r * 2.02, 0.012}}, at * xf({0, mid + q, 0}), d.sk, {.cols = 9});
    },
  });

  reg({
    .id = "tentpeg",
    .label = "Tent peg",
    .about = "A wooden tent peg with a notch for its rope, held upright round its middle to be driven: its struck head 8 cm over the fist and its point 13.5 cm under it, the notch to +Z. `Chisel` with a `mallet` drives it.",
    .kind = "tool",
    .filed = filed("prehistoric ancient medieval-modern wasteland"),
    .channels = {{"main", {.label = "Wood", .color = "#a37d4b", .kind = "plastic"}}, {"cut", {.label = "Fresh wood", .color = "#d8b983", .kind = "plastic"}}, {"rope", {.label = "Rope", .color = "#cbb78c", .kind = "straw"}}},
    .grip = "handle",
    .thick = FistGirth(0.026, 0.0325),
    .build = [](const PropDraw& d) {
      const double w = 0.0165 * d.hand, t = 0.026 * d.hand;
      cut(d.m("main"), d.sk, {{-w, 0.074}, {w, 0.074}, {w, 0.066}, {w * 0.4, 0.052}, {w, 0.04}, {w * 0.95, -0.07}, {0.002, -0.135}, {-0.002, -0.135}, {-w * 0.95, -0.07}}, t, {.m = EDGE});
      box(d.m("cut"), xf({0, 0.076, 0}), {t * 0.94, 0.004, 2 * w * 0.94}, d.sk);
      cut(d.m("cut"), d.sk, {{w * 0.42, 0.053}, {w * 0.98, 0.065}, {w * 1.005, 0.066}, {w * 0.46, 0.052}, {w * 1.005, 0.0395}, {w * 0.98, 0.0405}}, t * 1.01, {.m = EDGE});
      // the turn of guy rope left on it, in the notch
      for (double y : {0.0555, 0.0495}) {
        List<Vec3> turn;
        for (const Vec3& p : ring(y, 1, 12)) turn.emplace_back(p.x * (t / 2 + 0.003), y + 0.0015 * p.z, p.z * (w * 0.78) - w * 0.2);
        sweep(d.m("rope"), turn, 0.0034, d.sk, {.closed = true, .cols = 5});
      }
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"head", {0, 0.078, 0}}, {"edge", {0, -0.135, 0}}}; },
  });

  reg({
    .id = "iceaxe",
    .label = "Ice axe",
    .about = "A climber's ice axe, held near the spike at its foot: a steel shaft and a head 56 cm out past the thumb with a toothed pick drooping to +Z and an adze to -Z, a loop of webbing for the wrist. `Mine` cuts ice with it; `Attack`.",
    .kind = "tool",
    .filed = filed("steam-scifi wasteland"),
    .channels = {{"main", {.label = "Head", .color = "#9aa2a8", .kind = "metal"}}, {"shaft", {.label = "Shaft", .color = "#2f6fa8", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#24272b", .kind = "rubber"}}, {"strap", {.label = "Webbing", .color = "#d3542e", .kind = "cloth"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0115 * d.hand, Y = 0.56;
      rod(d.m("shaft"), d.sk, r, -0.09, Y, {.flat = 1.35});
      rod(d.m("grip"), d.sk, r * 1.12, -0.06, 0.16, {.flat = 1.35});
      cyl(d.m("main"), xf({0, -0.115, 0}), r * 0.95, 0.0008, 0.06, d.sk, 6);
      box(d.m("main"), xf({0, Y, 0}), {0.026, 0.045, 0.04}, d.sk);
      // the pick, toothed under its end, and the adze across
      const Line teeth = d.worn >= 3 ? Line{{0.12, Y - 0.028}} : Line{{0.17, Y - 0.05}, {0.158, Y - 0.036}, {0.15, Y - 0.042}, {0.138, Y - 0.029}, {0.13, Y - 0.034}, {0.118, Y - 0.023}};
      cut(d.m("main"), d.sk, joined({{{0.01, Y + 0.02}, {0.08, Y + 0.012}, {0.15, Y - 0.014}, {0.2, Y - 0.056}}, teeth, {{0.06, Y - 0.012}, {0.01, Y - 0.018}}}), 0.0072, {.m = EDGE});
      sweep(d.m("main"), {{0, Y + 0.004, -0.016}, {0, Y + 0.004, -0.05}, {0, Y - 0.01, -0.098}}, [](double f) { return Girth(0.012 + 0.018 * f, 0.0042 - 0.002 * f); }, d.sk, {.cols = 4, .caps = true, .up = Vec3(1, 0, 0)});
      sweep(d.m("strap"), {{0, Y - 0.03, 0.016}, {0.03, 0.42, 0.034}, {0.035, 0.28, 0.04}, {0.02, 0.17, 0.034}, {-0.006, 0.17, 0.034}, {-0.012, 0.3, 0.032}, {0, Y - 0.03, 0.016}}, Girth(0.0075, 0.0014), d.sk, {.cols = 4, .up = Vec3(0, 0, 1)});
    },
  });

  reg({
    .id = "passport",
    .label = "Passport",
    .about = "A small stiff-covered booklet with a gilt device on its front and a slip looking out of its pages, on the open hand: 9 by 12.5 cm. `ShowPapers`, `Give`, `Take`.",
    .kind = "writing",
    .filed = filed("machine-scifi wasteland"),
    .channels = {{"main", {.label = "Cover", .color = "#5a2030", .kind = "leather"}}, {"pages", {.label = "Pages", .color = "#ece5d2", .kind = "plastic"}}, {"trim", {.label = "Gilding", .color = "#d3ac4c", .kind = "metal"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const double W = 0.09, L = 0.125, cy = 0.012;
      box(d.m("pages"), slip(0.001, cy, 0.0036), {W - 0.004, L - 0.004, 0.0044}, d.sk);
      for (double z : {0.0008, 0.0066}) box(d.m("main"), slip(0, cy, z), {W, L, 0.0014}, d.sk);
      box(d.m("main"), slip(-W / 2, cy, 0.0037), {0.0022, L, 0.0072}, d.sk);
      if (d.worn < 3) box(d.m("pages"), slip(0.012, cy + 0.012, 0.0036), {W * 0.55, L, 0.0008}, d.sk);
      // the device: a ring with a star of eight rays, a line of letters over it and two under
      const double z = 0.0077;
      const Mat4 o = slip(0, cy + 0.004, z);
      sweep(d.m("trim"), through(o, xy(circle(0, 0, 0.0195, 20))), 0.0011, d.sk, {.closed = true, .cols = 4});
      for (int i = 0; i < 4; i++) box(d.m("trim"), o * xf({0, 0, 0}, {0, 0, i * 45 * DEG}), {i % 2 ? 0.018 : 0.03, 0.0028, 0.0007}, d.sk);
      for (const auto& [y, w, h] : List<V3>{{0.043, 0.052, 0.005}, {-0.034, 0.044, 0.0038}, {-0.043, 0.026, 0.0026}}) box(d.m("trim"), slip(0, cy + y, z), {w, h, 0.0007}, d.sk);
    },
  });
}
}  // namespace fx
