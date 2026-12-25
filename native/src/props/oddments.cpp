#include "oddments.h"

#include "arms.h"
#include "cords.h"
#include "craft.h"

// What few people ever need and nothing else will do for: the corkscrew, the rug beater, the tally of a debt cut into a
// stick, the box that is pushed down when everybody is behind the wall.

namespace fx::props {
namespace {

/** The same size all ways: a ball `r` thick where it is put. (`round` in TypeScript.) */
Mat4 sized(double r) { return xf({0, 0, 0}, {0, 0, 0}, {r, r, r}); }
/** A thing that hangs from the fist by what is over its top: built standing on its foot, `drop` under the fist. */
Mat4 under(double drop) { return xf({0, 0, drop}, {-90 * DEG, 0, 0}); }
/** `x` to a power, its sign kept: what squares a ball. */
double squared(double x, double p) { return sign(x) * pow(abs(x), p); }
/** Stands on the ground, the way it was drawn. */
Spots stood(const SpotsFor&) { return {{"foot", {0, 0, 0}}, {"up", {0, 1, 0}}}; }

}  // namespace
}  // namespace fx::props

namespace fx {
void bring_props_oddments() {
  using namespace props;

  reg({
    .id = "corkscrew",
    .label = "Corkscrew",
    .about = "A turned wooden handle across the fist and a steel worm out between the fingers (+Z), 8 cm to its point. Somebody forgot it, and there are eleven people on the beach. `Give`, `Take`; `Stab`, in a kitchen.",
    .kind = "tool",
    .filed = filed("sail-modern"),
    .channels = {{"main", {.label = "Handle", .color = "#7a4a2a", .kind = "plastic"}}, {"metal", {.label = "Worm", .color = "#b9bfc4", .kind = "metal"}}},
    .grip = "handle",
    .thick = 0.026,
    .build = [](const PropDraw& d) {
      lathe(d.m("main"), {{0, -0.046}, {0.0085, -0.045}, {0.0135, -0.034}, {0.0115, -0.014}, {0.0128, 0}, {0.0115, 0.014}, {0.0135, 0.034}, {0.0085, 0.045}, {0, 0.046}}, FLAT, d.sk, {.cols = 12});
      cyl(d.m("metal"), xf({0, 0, 0.021}, {90 * DEG, 0, 0}), 0.0042, 0.0042, 0.022, d.sk, 8);
      const int N = 34;
      const double end = d.worn >= 3 ? 0.066 : 0.092;
      List<Vec3> worm = {{0, 0, 0.03}};
      for (int i = 0; i < N; i++) {
        const double f = double(i) / (N - 1), a = f * TAU * 4.5, r = 0.0052 * min(1, f * 6) * (1 - 0.5 * max(0, f - 0.8) * 5);
        worm.emplace_back(r * cos(a), r * sin(a), 0.034 + f * (end - 0.034));
      }
      sweep(d.m("metal"), worm, [](double f) { return 0.0019 * (1 - 0.6 * f); }, d.sk, {.cols = 5, .caps = true});
    },
  });

  reg({
    .id = "nutcracker",
    .label = "Nutcracker",
    .about = "Two jointed arms of plated iron, ridged where the nut goes, both in one fist with a walnut between them past the thumb. `Give`, `Take`; `Repair` when there is none and a nut has to be turned.",
    .kind = "tool",
    .filed = filed("renaissance-modern"),
    .channels = {{"main", {.label = "Arms", .color = "#b9bfc4", .kind = "metal"}}, {"nut", {.label = "Walnut", .color = "#b48a56", .kind = "felt"}}},
    .grip = "handle",
    .thick = FistGirth(0.02, 0.036),
    .build = [](const PropDraw& d) {
      const auto one = [&](Sink& sink, int s) {
        sweep(sink, {{0, -0.07, s * 0.021}, {0, -0.02, s * 0.016}, {0, 0.03, s * 0.0125}, {0, 0.07, s * 0.018}, {0, 0.096, s * 0.017}, {0, 0.126, s * 0.006}}, [](double f) { return Girth(0.0052 + 0.0012 * sin(PI * f), 0.0036); }, d.sk, {.cols = 8, .caps = true, .up = Vec3(1, 0, 0)});
        for (int i = 0; i < 4; i++) box(sink, xf({0, 0.07 + i * 0.008, s * 0.0145}), {0.011, 0.0025, 0.003}, d.sk);
        ball(sink, xf({0, -0.072, s * 0.021}) * sized(0.0062), d.sk, {.rows = 5, .cols = 8});
      };
      one(d.m("main"), -1);
      one(d.part("arm")("main"), 1);
      cyl(d.m("main"), xf({0, 0.128, 0}, {0, 0, 90 * DEG}), 0.0058, 0.0058, 0.017, d.sk, 10);
      if (d.worn < 3) ball(d.m("nut"), xf({0, 0.083, 0}, {0.3, 0, 0}, {0.0145, 0.0165, 0.0135}), d.sk, {.rows = 8, .cols = 12, .warp = [](Vec3& q) { q.multiplyScalar(1 + 0.05 * sin(q.y * 9) * cos(q.x * 7)); }});
    },
    .moves = {{"arm", {.about = "the far arm, squeezed home", .at = {0, 0.128, 0.002}, .turn = V3{7, 0, 0}}}},
  });

  reg({
    .id = "rugbeater",
    .label = "Rug beater",
    .about = "A bent cane beater: 38 cm of bound handle and stem, and then a knot of loops as broad as a tray, 72 cm in all. Every child in the street knows the sound of it. `Slash`, `Attack`, at a rug over a rail.",
    .kind = "tool",
    .filed = filed("steam-modern"),
    .channels = {{"main", {.label = "Cane", .color = "#c79a55", .kind = "straw"}}, {"wrap", {.label = "Binding", .color = "#8a5f2c", .kind = "straw"}}},
    .grip = "handle",
    .thick = 0.026,
    .build = [](const PropDraw& d) {
      const double r = 0.0125 * d.hand;
      bound(d, "wrap", "wrap", r, -0.11, 0.08, 6);
      rod(d.m("main"), d.sk, r * 0.86, 0.06, 0.26);
      // three canes laid side by side as one line: out in a wide loop, over itself, and home
      for (int k = d.worn >= 3 ? 0 : -1; k <= 1; k++) {
        List<Vec3> line;
        for (int i = 0; i < 49; i++) {
          const double a = (i / 48.0) * TAU, R = 0.118 + k * 0.0075, w = 1 - 0.32 * cos(2 * a);
          line.emplace_back(R * w * sin(a), 0.41 - 0.15 * cos(a) - 0.012 * k * cos(a), 0.004 * sin(3 * a));
        }
        sweep(d.m("main"), line, 0.0036, d.sk, {.cols = 5});
      }
      for (int s : {1, -1}) for (int k : {0, 1}) sweep(d.m("main"), {{s * (0.006 + 0.006 * k), 0.25, s * 0.002}, {s * (0.055 + 0.007 * k), 0.33, s * 0.006}, {s * (0.034 + 0.007 * k), 0.42, 0}, {-s * (0.034 + 0.007 * k), 0.47, -s * 0.006}, {-s * (0.022 + 0.005 * k), 0.535, 0}, {0, 0.556, 0}}, 0.0034, d.sk, {.cols = 5});
      for (double y : {0.245, 0.262, 0.56}) rod(d.m("wrap"), d.sk, y > 0.5 ? 0.011 : 0.0145, y - 0.006, y + 0.006);
    },
  });

  reg({
    .id = "soap",
    .label = "Bar of soap",
    .about = "A bar of soap 9 cm long on the open palm, a word pressed into it that has nearly been washed away, some suds. `Give`, `Take`; `Wash`.",
    .kind = "tool",
    .filed = filed("medieval-modern mideast mediterranean | ancient scifi"),
    .channels = {{"main", {.label = "Soap", .color = "#e6d9b4", .kind = "plastic"}}, {"mark", {.label = "Stamp", .color = "#c9b98c", .kind = "plastic"}}, {"foam", {.label = "Suds", .color = "#f7fbfd", .kind = "plastic"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 lie = onPalm();
      const double k = d.worn >= 2 ? 0.74 : 1;
      ball(d.m("main"), lie * xf({0, 0, 0.0145 * k}, {0, 0, 0}, {0.046 * k, 0.029 * k, 0.0145 * k}), d.sk, {.rows = 9, .cols = 20, .warp = [](Vec3& q) { q.x = squared(q.x, 0.6), q.y = squared(q.y, 0.65), q.z = squared(q.z, 0.7); }});
      if (d.worn < 2) for (int i = 0; i < 5; i++) box(d.m("mark"), lie * xf({-0.02 + i * 0.01, 0, 0.029}, {0, 0, (i % 2 ? 1 : -1) * 0.3}), {0.0022, 0.013 - 0.003 * (i % 3), 0.0012}, d.sk);
      for (const auto& [x, y, r] : List<V3>{{0.03, 0.02, 0.0065}, {0.037, 0.012, 0.0045}, {-0.03, -0.02, 0.0055}, {-0.02, -0.024, 0.004}, {0.024, 0.026, 0.0035}}) ball(d.m("foam"), lie * xf({x * k, y * k, 0.02 * k}) * sized(r), d.sk, {.rows = 5, .cols = 8});
    },
  });

  reg({
    .id = "chamberpot",
    .label = "Chamber pot",
    .about = "A glazed pot with a roll of a rim, one handle and a lid, carried hanging from the fist by the handle, a little away from oneself. `CarryHung`, `SetDownPail`, `PourOut`.",
    .kind = "vessel",
    .filed = filed("ancient medieval-steam"),
    .channels = {{"main", {.label = "Glaze", .color = "#eceadf", .kind = "plastic"}}, {"trim", {.label = "Painted band", .color = "#3f5f94", .kind = "plastic"}}, {"lid", {.label = "Lid", .color = "#8a6238", .kind = "plastic"}}},
    .grip = "handle",
    .thick = 0.02,
    .hangs = true,
    .build = [](const PropDraw& d) {
      // (it stands 19 cm under the fist, its handle at its side: hung so, the pot is beside the leg)
      const Mat4 at = under(0.2) * xf({0, 0, 0.0});
      lathe(d.m("main"), {{0, 0}, {0.066, 0}, {0.07, 0.008}, {0.092, 0.05}, {0.095, 0.085}, {0.084, 0.118}, {0.088, 0.13}, {0.1, 0.136}, {0.101, 0.142}, {0.09, 0.144}, {0.08, 0.135}, {0.078, 0.118}, {0.089, 0.085}, {0, 0.02}}, at, d.sk, {.cols = 26});
      for (double y : {0.066, 0.078}) lathe(d.m("trim"), {{0.0946, y - 0.0025}, {0.0962, y - 0.001}, {0.0962, y + 0.001}, {0.0946, y + 0.0025}}, at, d.sk, {.cols = 26});
      if (d.worn < 3) lathe(d.m("lid"), {{0.093, 0.145}, {0.094, 0.151}, {0.03, 0.156}, {0.012, 0.157}, {0.0085, 0.163}, {0.013, 0.17}, {0.008, 0.175}, {0, 0.176}}, at, d.sk, {.cols = 22});
      // a bail over the top, ears at the rim
      List<Vec3> bail;
      for (const auto& [x, y] : arc(0, 0.13, 0.092, 4, 176, 16)) bail.emplace_back(x, 0.132 + (y - 0.13) * 0.76, 0);
      sweep(d.m("main"), through(at, bail), 0.0062, d.sk, {.cols = 8});
      for (int s : {1, -1}) ball(d.m("main"), at * xf({s * 0.094, 0.132, 0}) * sized(0.0115), d.sk, {.rows = 6, .cols = 8});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.2}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "typewriter",
    .label = "Typewriter",
    .about = "A black office typewriter with four rows of round keys, a basket of type bars, a roller with half a letter in it and a lever to push it back with (`carriage` slides it): stood on a table with its keys to whoever types (-Z). `Type`.",
    .kind = "stand",
    .filed = filed("steam-modern | wasteland"),
    .channels = {{"main", {.label = "Enamel", .color = "#1f2023", .kind = "metal"}}, {"key", {.label = "Keys", .color = "#e9e4d2", .kind = "plastic"}}, {"metal", {.label = "Rims & levers", .color = "#b9bfc4", .kind = "metal"}}, {"roller", {.label = "Roller", .color = "#2f3033", .kind = "rubber"}}, {"paper", {.label = "Paper", .color = "#f3eedd", .kind = "felt"}}, {"lines", {.label = "Typing", .color = "#35302a", .kind = "felt"}}},
    .grip = "item",
    .tall = 0.24,
    .build = [](const PropDraw& d) {
      // the case: high behind, falling away to the keys; feet under it
      for (int s : {1, -1}) cut(d.m("main"), d.sk, {{0.02, 0.012}, {0.3, 0.012}, {0.305, 0.13}, {0.2, 0.135}, {0.17, 0.09}, {0.03, 0.035}}, 0.012, {.m = xf({s * 0.155, 0, 0}) * EDGE});
      box(d.m("main"), xf({0, 0.02, 0.16}), {0.31, 0.018, 0.28}, d.sk);
      box(d.m("main"), xf({0, 0.075, 0.298}), {0.31, 0.11, 0.012}, d.sk);
      box(d.m("main"), xf({0, 0.13, 0.25}, {6 * DEG, 0, 0}), {0.31, 0.012, 0.09}, d.sk);
      for (int s : {1, -1}) for (double z : {0.05, 0.28}) cyl(d.m("roller"), xf({s * 0.14, 0.006, z}), 0.014, 0.016, 0.012, d.sk, 10);
      // keys on stalks, four rows climbing away; the bar in front of them
      for (int r = 0; r < 4; r++) for (int i = 0; i < 10; i++) {
        if (d.worn >= 3 && (r * 10 + i) % 13 == 5) continue;
        const double x = (4.5 - i) * 0.0272 - (r % 2 ? 0.007 : 0), y = 0.05 + r * 0.0125, z = 0.048 + r * 0.0265;
        lathe(d.m("metal"), {{0, y}, {0.0098, y}, {0.0104, y + 0.003}, {0.0088, y + 0.0038}}, xf({x, 0, z}), d.sk, {.cols = 9});
        lathe(d.m("key"), {{0.0088, y + 0.0032}, {0, y + 0.0036}}, xf({x, 0, z}), d.sk, {.cols = 9});
        sweep(d.m("metal"), {{x, y, z}, {x, y - 0.012, z + 0.012}}, 0.0018, d.sk, {.cols = 4});
      }
      cyl(d.m("main"), xf({0, 0.04, 0.024}, {0, 0, 90 * DEG}), 0.0065, 0.0065, 0.17, d.sk, 8);
      // the basket: type bars fanned in a half ring
      for (int i = 0; i < 19; i++) {
        const double a = lerp(16, 164, i / 18.0) * DEG, c = cos(a), s = sin(a);
        sweep(d.m("metal"), {{0.028 * c, 0.108, 0.19 - 0.018 * s}, {0.082 * c, 0.1 - 0.004 * s, 0.19 - 0.052 * s}}, 0.0019, d.sk, {.cols = 4, .caps = true});
      }
      List<Vec3> rim;
      for (const auto& [x, y] : arc(0, 0, 0.088, 10, 170, 16)) rim.emplace_back(x, 0.098, 0.192 - y * 0.62);
      sweep(d.m("main"), rim, 0.005, d.sk, {.cols = 6, .caps = true});
      // spools of ribbon, and the carriage
      for (int s : {1, -1}) lathe(d.m("metal"), {{0, 0.135}, {0.023, 0.135}, {0.0235, 0.139}, {0.006, 0.142}, {0, 0.146}}, xf({s * 0.098, 0, 0.228}), d.sk, {.cols = 16});
      const ToSink K = d.part("carriage");
      const double Y = 0.165, Z = 0.262;
      cyl(K("roller"), xf({0, Y, Z}, {0, 0, 90 * DEG}), 0.0185, 0.0185, 0.27, d.sk, 16);
      for (int s : {1, -1}) {
        cyl(K("main"), xf({s * 0.15, Y, Z}, {0, 0, 90 * DEG}), 0.02, 0.02, 0.018, d.sk, 14);
        cyl(K("metal"), xf({s * 0.142, Y, Z}, {0, 0, 90 * DEG}), 0.022, 0.022, 0.004, d.sk, 14);
      }
      box(K("main"), xf({0, Y - 0.018, Z + 0.012}), {0.27, 0.01, 0.034}, d.sk);
      sweep(K("metal"), {{0.15, Y + 0.006, Z - 0.01}, {0.168, Y + 0.03, Z - 0.05}, {0.166, Y + 0.034, Z - 0.075}}, [](double f) { return Girth(0.0036, 0.0052 - 0.002 * f); }, d.sk, {.cols = 6, .caps = true});
      const double W = 0.096;
      const Mat4 P = xf({0, Y + 0.012, Z + 0.012}, {16 * DEG, 0, 0});
      box(K("paper"), P * xf({0, 0.065, 0}), {W * 2, 0.13, 0.0012}, d.sk);
      for (int i = 0; i < 7; i++) box(K("lines"), P * xf({i == 6 ? 0.022 : i % 3 == 2 ? 0.01 : 0, 0.112 - i * 0.014, -0.0012}), {W * 1.66 - (i == 6 ? 0.07 : i % 3 == 2 ? 0.02 : 0), 0.0028, 0.0008}, d.sk);
    },
    .moves = {{"carriage", {.about = "the roller with the paper in it, run along to the end of the line", .at = {0, 0.165, 0.25}, .slide = V3{0.14, 0, 0}}}},
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0}}, {"up", {0, 1, 0}}, {"keys", {0, TYPEWRITER.keys[0], TYPEWRITER.keys[1]}}}; },
  });

  reg({
    .id = "telegraphkey",
    .label = "Telegraph key",
    .about = "A brass key on a board with a spring, two binding posts and a knob that is pressed down (`key`), its wires run off behind: on a table, the knob to whoever sends (-Z). `Hack`, `PressButton`.",
    .kind = "device",
    .filed = filed("steam machine | wasteland"),
    .channels = {{"main", {.label = "Board", .color = "#6b4024", .kind = "plastic"}}, {"metal", {.label = "Brass", .color = "#c9a03c", .kind = "metal"}}, {"knob", {.label = "Knob", .color = "#1e1c1b", .kind = "plastic"}}, {"wire", {.label = "Wires", .color = "#2f5a3a", .kind = "rubber"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      box(d.m("main"), xf({0, 0.008, 0.075}), {0.085, 0.016, 0.16}, d.sk);
      box(d.m("main"), xf({0, 0.018, 0.075}), {0.074, 0.005, 0.148}, d.sk);
      box(d.m("metal"), xf({0, 0.022, 0.08}), {0.032, 0.004, 0.11}, d.sk);
      for (int s : {1, -1}) {
        sweep(d.m("metal"), {{s * 0.0165, 0.022, 0.085}, {s * 0.0165, 0.042, 0.085}}, 0.0045, d.sk, {.cols = 7, .caps = true});
        lathe(d.m("metal"), {{0, 0.02}, {0.007, 0.02}, {0.007, 0.03}, {0.004, 0.033}, {0.0085, 0.037}, {0.0085, 0.043}, {0, 0.045}}, xf({s * 0.028, 0, 0.136}), d.sk, {.cols = 10});
        if (d.worn < 3 || s > 0) sweep(d.m("wire"), {{s * 0.028, 0.034, 0.138}, {s * 0.024, 0.03, 0.17}, {s * 0.016, 0.004, 0.2}, {s * 0.006, 0.004, 0.26}}, 0.0024, d.sk, {.cols = 5, .caps = true});
      }
      const ToSink K = d.part("key");
      sweep(K("metal"), {{0, 0.035, 0.012}, {0, 0.037, 0.05}, {0, 0.038, 0.085}, {0, 0.036, 0.13}}, [](double f) { return Girth(0.0055 + 0.002 * sin(PI * f), 0.0032); }, d.sk, {.cols = 7, .caps = true, .up = Vec3(1, 0, 0)});
      cyl(K("metal"), xf({0, 0.038, 0.085}, {0, 0, 90 * DEG}), 0.0042, 0.0042, 0.034, d.sk, 8);
      lathe(K("knob"), {{0.004, 0.036}, {0.008, 0.042}, {0.0165, 0.047}, {0.0175, 0.051}, {0.015, 0.055}, {0, 0.0565}}, xf({0, 0, 0.012}), d.sk, {.cols = 16});
      List<Vec3> spring;
      for (int i = 0; i < 21; i++) spring.emplace_back(0.004 * cos(i * 1.2), 0.024 + i * 0.0006, 0.055 + 0.004 * sin(i * 1.2));
      sweep(d.m("metal"), spring, 0.0009, d.sk, {.cols = 4});
      cyl(d.m("metal"), xf({0, 0.028, 0.018}), 0.0036, 0.0036, 0.008, d.sk, 8);
    },
    .moves = {{"key", {.about = "the lever, pressed until it touches", .at = {0, 0.034, 0.085}, .turn = V3{-4, 0, 0}}}},
    .spots = stood,
  });

  reg({
    .id = "signalflag",
    .label = "Signal flag",
    .about = "A hand flag 40 cm square, halved corner to corner in two colours, on a short stick: one for each hand, held out straight in the eight places that make the letters. `Signal`; `WaveFlag`.",
    .kind = "token",
    .filed = filed("sail-modern scifi | wasteland"),
    .channels = {{"main", {.label = "Stick", .color = "#8a6238", .kind = "plastic"}}, {"cloth", {.label = "Red half", .color = "#c8321f", .kind = "cloth"}}, {"second", {.label = "Yellow half", .color = "#f0c43a", .kind = "cloth"}}},
    .grip = "handle",
    .thick = 0.024,
    .build = [](const PropDraw& d) {
      const double S = SIGNALFLAG.cloth, y1 = SIGNALFLAG.stick, y0 = y1 - S;
      const int n = 16;
      rod(d.m("main"), d.sk, 0.0115 * d.hand, -0.09, y1 + 0.012);
      ball(d.m("main"), xf({0, y1 + 0.016, 0}) * sized(0.0145), d.sk, {.rows = 6, .cols = 9});
      // two triangles of cloth out to +Z with a soft wave; the seam runs from the top at the stick down to the free corner
      const auto wave = [](double f, double y) { return 0.012 * f * sin(f * 7 + y * 9); };
      const auto half = [&](Sink& sink, bool up) {
        const int cols = d.worn >= 3 && !up ? n - 4 : n;
        List<Vec3> P;
        for (int i = 0; i <= cols; i++) {
          const double f = (double(i) / n) * 0.985 + 0.005, seam = y1 - f * S, mid = up ? (seam + y1) / 2 : (seam + y0) / 2;
          P.emplace_back(wave(f, mid), mid, 0.008 + f * S);
        }
        sweep(sink, P, [&](double u) { const double f = ((u * cols) / n) * 0.985 + 0.005; return Girth(0.0014, max(0.001, (up ? f * S : S - f * S) / 2)); }, d.sk, {.cols = 6, .up = Vec3(1, 0, 0)});
      };
      half(d.m("cloth"), true);
      half(d.m("second"), false);
    },
  });

  reg({
    .id = "tallystick",
    .label = "Tally stick",
    .about = "A squared stick of hazel 22 cm long with the sum cut across it in notches, broad ones for the pounds and fine ones for the pence, and split down its length so that each side of the bargain has the same: neither can add to it. `Give`, `Take`, `CountFingers`.",
    .kind = "writing",
    .filed = filed("prehistoric ancient medieval renaissance europe | sail steam"),
    .channels = {{"main", {.label = "Wood", .color = "#c9a56e", .kind = "plastic"}}, {"cut", {.label = "Notches", .color = "#6b4a2a", .kind = "felt"}}, {"cord", {.label = "Cord", .color = "#8a6a45", .kind = "straw"}}},
    .grip = "handle",
    .thick = 0.018,
    .build = [](const PropDraw& d) {
      const double end = d.worn >= 3 ? 0.11 : 0.15;
      cut(d.m("main"), d.sk, {{-0.0085, -0.07}, {0.0085, -0.07}, {0.0085, end - 0.012}, {0.004, end}, {-0.0085, end - 0.004}}, 0.013);
      double y = 0.045;
      for (double w : {0.007, 0.007, 0.007, 0.0042, 0.0042, 0.0042, 0.0042, 0.0022, 0.0022, 0.0022}) {
        if (y > end - 0.012) break;
        box(d.m("cut"), xf({0, y, 0.0062}), {0.0178, w, 0.0016}, d.sk);
        y += w + 0.0044;
      }
      for (int i = 0; i < 4; i++) box(d.m("cut"), xf({0, -0.056 + i * 0.0055, 0.0064}, {0, 0, i % 2 ? 0.6 : -0.6}), {0.012, 0.0013, 0.0012}, d.sk);
      sweep(d.m("cord"), {{0, -0.066, 0.007}, {0.012, -0.085, 0.004}, {0.006, -0.12, 0}, {-0.008, -0.1, -0.004}, {0, -0.068, -0.006}}, 0.0019, d.sk, {.cols = 5});
    },
  });

  reg({
    .id = "bambooslips",
    .label = "Book of bamboo slips",
    .about = "A book from before there was paper: eighteen narrow slips of bamboo with a column of writing each, tied side by side with two cords, the end of it still rolled: open on the left hand as the `book` is, the writing to +Z. `Read`; `Give`.",
    .kind = "writing",
    .filed = filed("ancient eastasia | medieval"),
    .channels = {{"main", {.label = "Bamboo", .color = "#cdae6e", .kind = "straw"}}, {"cord", {.label = "Cords", .color = "#8a3a2a", .kind = "straw"}}, {"ink", {.label = "Writing", .color = "#1d1815", .kind = "felt"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const double y = 0.05, W = 0.0112, H = 0.24;
      const int N = 18;
      double x = -0.1, z = 0.003 - PALM * d.hand, a = 0;
      for (int i = 0; i < N; i++) {
        // flat for twelve, then round into the roll at its left end
        const Mat4 M = xf({x + (W / 2) * cos(a), y, z + (W / 2) * sin(a)}, {0, -a, 0});
        if (!(d.worn >= 3 && i == 4)) {
          box(d.m("main"), M, {W - 0.0012, H * (1 - 0.01 * (i % 3)), 0.0026}, d.sk);
          if (i < 12) {
            double v = H / 2 - 0.022;
            for (int k = 0; v > -H / 2 + 0.03 && !(i == 11 && k > 5); k++) {
              const double h = 0.0052 + 0.002 * ((i * 3 + k) % 3);
              box(d.m("ink"), M * xf({0, v, 0.0016}, {0, 0, k % 2 ? 0.3 : -0.2}), {0.0052, 0.0012, 0.0008}, d.sk);
              box(d.m("ink"), M * xf({(k % 3 - 1) * 0.0014, v - 0.002, 0.0016}), {0.0012, h, 0.0008}, d.sk);
              v -= h + 0.0068;
            }
          }
        }
        for (double v : {0.075, -0.075}) box(d.m("cord"), M * xf({0, v, 0}), {W + 0.0006, 0.0022, 0.0044}, d.sk);
        x += W * cos(a), z += W * sin(a);
        if (i > 10) a += 52 * DEG;
      }
    },
  });

  reg({
    .id = "quipu",
    .label = "Knotted cords",
    .about = "An account kept in knots: a thick cord over the fist with twenty-odd dyed ones hung from it, each with its knots at the heights that are its ones, tens and hundreds, and a few that hang from those. It hangs to 62 cm (+Z, straight down in the hand). `Give`, `Take`, `CarryHung`.",
    .kind = "writing",
    .filed = filed("medieval americas | ancient"),
    .channels = {{"main", {.label = "Main cord", .color = "#d9c79c", .kind = "straw"}}, {"red", {.label = "Red cords", .color = "#a83a2a", .kind = "straw", .ink = false}}, {"blue", {.label = "Blue cords", .color = "#3a5a7c", .kind = "straw", .ink = false}}, {"dun", {.label = "Dun cords", .color = "#a8824f", .kind = "straw", .ink = false}}, {"pale", {.label = "Pale cords", .color = "#e4d6b0", .kind = "straw", .ink = false}}},
    .grip = "handle",
    .thick = 0.02,
    .hangs = true,
    .build = [](const PropDraw& d) {
      // the main cord goes over the hand and down either side of it
      const auto line = [](double f) { const double a = (f - 0.5) * 2; return Vec3(0, a * 0.062, 0.0075 + 0.15 * a * a * pow(abs(a), 0.3) - 0.0); };
      List<Vec3> P;
      for (int i = 0; i < 25; i++) P.push_back(line(i / 24.0));
      sweep(d.m("main"), P, [](double f) { return 0.0052 + 0.0006 * sin(f * 90); }, d.sk, {.cols = 7, .caps = true});
      const Str tint[] = {"red", "dun", "pale", "blue", "dun", "red", "blue"};
      for (int i = 0; i < 22; i++) {
        if (d.worn >= 2 && i % 7 == 3) continue;
        const double f = lerp(0.02, 0.98, i / 21.0);
        const Vec3 from = line(f);
        const double len = 0.38 + 0.1 * sin(i * 2.3), end = 0.18 + len * (d.worn >= 3 && i % 3 == 0 ? 0.5 : 1), side = (i % 2 ? 1 : -1) * 0.007;
        const Str& ch = tint[(i * 5) % 7];
        const auto X = [&](double u) { return Vec3(side * (0.6 + u * 2.2) + 0.004 * sin(u * 6 + i), from.y * (1 + 0.35 * u), lerp(from.z, end, u)); };
        List<Vec3> hung;
        for (int k = 0; k < 9; k++) hung.push_back(X(k / 8.0));
        sweep(d.m(ch), hung, 0.0025, d.sk, {.cols = 5, .caps = true});
        const struct { double u; int n; } knots[] = {{0.22, 1 + (i % 3)}, {0.5, (i * 2) % 4}, {0.8, 1 + ((i * 3) % 4)}};
        for (const auto& [u, n] : knots) for (int k = 0; k < n; k++) ball(d.m(ch), xf(X(min(0.97, u + k * 0.022)).toArray(), {0, 0, 0}, {0.0054, 0.0054, 0.0044}), d.sk, {.rows = 4, .cols = 6});
        if (i % 6 == 1) {
          const Vec3 p = X(0.35);
          sweep(d.m("pale"), {p, p + Vec3(side * 1.4, 0.006, 0.05), p + Vec3(side * 1.6, 0.008, 0.15)}, 0.0016, d.sk, {.cols = 4, .caps = true});
        }
      }
    },
  });

  reg({
    .id = "beesmoker",
    .label = "Bee smoker",
    .about = "A tin can with a spout like a duck's bill, a guard of wire round it and a small bellows behind (`bellows` is pressed), the hand round the bellows and the spout ahead (+Z), smoking a little: the bees think of fire, and of packing. `HoldTorch`.",
    .kind = "tool",
    .filed = filed("steam-modern | wasteland"),
    .channels = {{"main", {.label = "Can", .color = "#b9bfc4", .kind = "metal"}}, {"wood", {.label = "Boards", .color = "#a5804f", .kind = "plastic"}}, {"leather", {.label = "Bellows", .color = "#7a4a2a", .kind = "leather"}}, {"smoke", {.label = "Smoke", .color = "#dfe3e4", .kind = "glass", .opacity = 0.35}}},
    .grip = "handle",
    .thick = FistGirth(0.05, 0.034),
    .wide = true,
    .build = [](const PropDraw& d) {
      const ToSink K = d.part("bellows");
      const Mat4 C = xf({0, -0.055, 0.075});
      box(d.m("wood"), xf({0, 0.0, 0.018}), {0.078, 0.13, 0.006}, d.sk);
      box(K("wood"), xf({0, 0.004, -0.02}, {-7 * DEG, 0, 0}), {0.078, 0.13, 0.006}, d.sk);
      for (int i = 0; i < 4; i++) {
        const double f = (i + 0.5) / 4;
        box(d.m("leather"), xf({0, 0.002, lerp(0.014, -0.016, f)}, {-7 * DEG * f, 0, 0}), {0.07 + (i % 2 ? 0.006 : 0), 0.122 + (i % 2 ? 0.005 : 0), 0.0072}, d.sk);
      }
      lathe(d.m("main"), {{0, -0.02}, {0.046, -0.02}, {0.048, -0.017}, {0.048, 0.13}, {0.05, 0.133}, {0.05, 0.142}, {0.045, 0.145}}, C, d.sk, {.cols = 20});
      sweep(d.m("main"), {{0, 0.086, 0.075}, {0, 0.125, 0.079}, {0, 0.16, 0.098}, {0, 0.178, 0.13}, {0, 0.182, 0.148}}, [](double f) { return lerp(0.0465, 0.0105, pow(f, 0.75)); }, d.sk, {.cols = 16});
      for (double y : d.worn >= 2 ? Doubles{-0.03, 0.05} : Doubles{-0.03, 0.01, 0.05}) {
        List<Vec3> wire;
        for (const auto& [x, z] : circle(0, 0.075, 0.057, 24)) wire.emplace_back(x, y, z);
        sweep(d.m("main"), wire, 0.0018, d.sk, {.closed = true, .cols = 4});
      }
      for (int i = 0; i < 8; i++) {
        const double a = (i / 8.0) * TAU + 0.2;
        sweep(d.m("main"), {{0.057 * cos(a), -0.045, 0.075 + 0.057 * sin(a)}, {0.057 * cos(a), 0.065, 0.075 + 0.057 * sin(a)}}, 0.0018, d.sk, {.cols = 4});
      }
      sweep(d.m("main"), {{0, 0.06, 0.025}, {0, 0.075, 0.0}, {0, 0.07, -0.02}}, 0.0024, d.sk, {.cols = 5, .caps = true});
      if (d.worn < 3) for (const auto& [f, r] : Line{{0.2, 0.012}, {0.5, 0.019}, {0.85, 0.028}}) ball(d.m("smoke"), xf({0.008 * sin(f * 9), 0.19 + 0.09 * f, 0.155 + 0.05 * f}, {0, 0, 0}, {r, r * 0.85, r}), d.sk, {.rows = 6, .cols = 9});
    },
    .moves = {{"bellows", {.about = "the board in the palm, pressed in", .at = {0, -0.06, -0.018}, .turn = V3{9, 0, 0}}}},
  });

  reg({
    .id = "fruitpicker",
    .label = "Fruit picker",
    .about = "A long pole with a wire basket and a crown of bent fingers at the end of it, 2.1 m over the fist, two apples in it already: for the ones at the top, which are the best. `BearStandard`, `Pole`.",
    .kind = "tool",
    .filed = filed("medieval-modern | wasteland"),
    .channels = {{"main", {.label = "Pole", .color = "#b99258", .kind = "plastic"}}, {"wire", {.label = "Wire", .color = "#8d9499", .kind = "metal"}}, {"fruit", {.label = "Apples", .color = "#b8362c", .kind = "plastic"}}, {"pad", {.label = "Pad", .color = "#d8cfb8", .kind = "fur"}}},
    .grip = "handle",
    .thick = 0.03,
    .build = [](const PropDraw& d) {
      const double Y = 2.1, r = 0.0145 * d.hand;
      sweep(d.m("main"), {{0, -0.75, 0}, {0, 0.6, 0.002}, {0, Y - 0.04, 0}}, [&](double f) { return r * (1.06 - 0.16 * f); }, d.sk, {.cols = 8, .caps = true});
      for (double y : {Y - 0.09, Y - 0.05}) rod(d.m("wire"), d.sk, r * 1.1, y - 0.008, y + 0.008);
      const int N = 14;
      const auto R = [](double h) { return 0.045 + 0.04 * sin(min(1, h / 0.12) * PI * 0.5); };
      const auto P = [&](double a, double h) { return Vec3(R(h) * cos(a), Y - 0.02 + h, 0.02 + R(h) * sin(a)); };
      ball(d.m("pad"), xf({0, Y - 0.012, 0.02}, {0, 0, 0}, {0.045, 0.012, 0.045}), d.sk, {.rows = 5, .cols = 12});
      for (int i = 0; i < N; i++) {
        if (d.worn >= 3 && i == 5) continue;
        const double a = (double(i) / N) * TAU;
        sweep(d.m("wire"), {P(a, 0), P(a, 0.05), P(a, 0.12), P(a, 0.17), P(a, 0.2) + Vec3(-0.018 * cos(a), 0.008, -0.018 * sin(a))}, 0.0022, d.sk, {.cols = 5, .caps = true});
      }
      for (double h : {0.012, 0.075, 0.135}) {
        List<Vec3> round;
        for (int i = 0; i < 24; i++) round.push_back(P((i / 24.0) * TAU, h));
        sweep(d.m("wire"), round, 0.0022, d.sk, {.closed = true, .cols = 4});
      }
      for (const auto& [x, h, z, s] : List<V4>{{0.024, 0.045, 0.03, 0}, {-0.026, 0.05, 0.008, 1}}) if (!(d.worn >= 2 && s)) ball(d.m("fruit"), xf({x, Y - 0.02 + h, z}) * sized(0.034), d.sk, {.rows = 9, .cols = 12, .warp = [](Vec3& q) {
        const double k = 1 - 0.14 * pow(max(0, q.y), 6);
        q.x *= k, q.z *= k;
        q.y -= 0.12 * max(0, 1 - hypot(q.x, q.z) * 3) * sign(q.y);
      }});
    },
  });

  reg({
    .id = "leafblower",
    .label = "Leaf blower",
    .about = "A fan in a plastic snail with an engine on it, held by the grip behind it, its tube running out ahead to 98 cm (+Z) and down: it moves the leaves to where the neighbour will move them back. `BlowLeaves`.",
    .kind = "tool",
    .filed = filed("modern scifi | wasteland"),
    .channels = {{"main", {.label = "Housing", .color = "#d06a28", .kind = "plastic"}}, {"dark", {.label = "Tube & handle", .color = "#26282c", .kind = "plastic"}}, {"metal", {.label = "Grille & cap", .color = "#9aa1a7", .kind = "metal"}}},
    .grip = "handle",
    .thick = FistGirth(0.03, 0.036),
    .build = [](const PropDraw& d) {
      const double r = 0.0145 * d.hand;
      // the handle: along the fist, bent down at both ends into the housing
      sweep(d.m("dark"), {{0, -0.075, 0.09}, {0, -0.07, 0.02}, {0, -0.045, 0}, {0, 0.04, 0}, {0, 0.07, 0.022}, {0, 0.075, 0.09}}, r, d.sk, {.cols = 9, .caps = true});
      // the snail: a drum with its axis across, below the fingers
      const Mat4 D = xf({0, -0.01, 0.155}, {0, 0, 90 * DEG});
      lathe(d.m("main"), {{0, -0.06}, {0.05, -0.06}, {0.09, -0.05}, {0.1, -0.03}, {0.1, 0.03}, {0.09, 0.05}, {0.05, 0.06}, {0, 0.06}}, D, d.sk, {.cols = 24});
      for (double R : {0.022, 0.038, 0.054}) lathe(d.m("metal"), {{R - 0.004, -0.061}, {R - 0.003, -0.066}, {R + 0.003, -0.066}, {R + 0.004, -0.061}}, D, d.sk, {.cols = 20});
      for (int i = 0; i < 6; i++) { const double a = (i / 6.0) * TAU; box(d.m("metal"), D * xf({0.034 * cos(a), -0.064, 0.034 * sin(a)}, {0, -a, 0}), {0.06, 0.004, 0.005}, d.sk); }
      box(d.m("main"), xf({-0.075, 0.03, 0.15}), {0.05, 0.09, 0.09}, d.sk);
      box(d.m("dark"), xf({-0.09, -0.045, 0.15}), {0.06, 0.06, 0.1}, d.sk);
      cyl(d.m("metal"), xf({-0.09, -0.078, 0.15}), 0.016, 0.016, 0.014, d.sk, 12);
      box(d.m("dark"), xf({-0.075, 0.08, 0.15}), {0.03, 0.02, 0.05}, d.sk);
      const auto& [mx, my, mz] = LEAFBLOWER.mouth;
      const double end = d.worn >= 3 ? 0.72 : 1;
      const List<Vec3> tube = {{0, -0.07, 0.2}, {0, -0.085, 0.3}, {mx, lerp(-0.1, my, 0.45), 0.6}, {mx, lerp(-0.1, my, end), lerp(0.32, mz, end)}};
      sweep(d.m("dark"), tube, [](double f) { return Girth(lerp(0.044, 0.034, f), lerp(0.044, f > 0.8 ? 0.026 : 0.034, f)); }, d.sk, {.cols = 14});
      for (double f : {0.34, 0.68}) {
        const Vec3 p = tube[1].clone().lerp(tube[3], f);
        sweep(d.m("main"), {p, p + (tube[3] - tube[1]).normalize().multiplyScalar(0.02)}, lerp(0.045, 0.038, f), d.sk, {.cols = 14});
      }
      sweep(d.m("dark"), {{0.0, -0.06, 0.026}, {0, -0.04, 0.022}, {0, -0.026, 0.024}}, 0.005, d.sk, {.cols = 6, .caps = true});
    },
  });

  reg({
    .id = "hedgetrimmer",
    .label = "Hedge trimmer",
    .about = "Two rows of teeth 56 cm long that run past one another, an engine behind them, a grip in this fist and a hoop for the other where the `chainsaw` has them. What it leaves of the peacock is a matter for the family. `Chainsaw`.",
    .kind = "tool",
    .filed = filed("modern wasteland scifi"),
    .channels = {{"main", {.label = "Body", .color = "#3f7a4a", .kind = "plastic"}}, {"dark", {.label = "Handles & guard", .color = "#24272b", .kind = "rubber"}}, {"blade", {.label = "Teeth", .color = "#b9c0c4", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.014 * d.hand, U = CHAINSAW.up, A = CHAINSAW.ahead;
      sweep(d.m("dark"), {{0, -0.055, 0.09}, {0, -0.06, 0.02}, {0, -0.035, 0}, {0, 0.035, 0}, {0, 0.06, 0.02}, {0, 0.058, 0.1}}, r, d.sk, {.cols = 9, .caps = true});
      ball(d.m("main"), xf({0, 0.006, 0.185}, {0, 0, 0}, {0.056, 0.07, 0.115}), d.sk, {.rows = 12, .cols = 16, .warp = [](Vec3& q) { q.x = squared(q.x, 0.7), q.y = squared(q.y, 0.7), q.z = squared(q.z, 0.75); }});
      for (int i = 0; i < 5; i++) box(d.m("dark"), xf({0.052, 0.012, 0.13 + i * 0.024}, {0, 0, 0}), {0.006, 0.05, 0.009}, d.sk);
      // the hoop for the other hand, the shield before it
      sweep(d.m("dark"), {{-0.06, -0.02, A - 0.02}, {-0.075, 0.07, A}, {-0.045, U - 0.01, A}, {0, U, A}, {0.045, U - 0.01, A}, {0.075, 0.07, A}, {0.06, -0.02, A - 0.02}}, r * 0.95, d.sk, {.cols = 8});
      cut(d.m("dark"), d.sk, {{-0.09, -0.04}, {0.09, -0.04}, {0.095, 0.06}, {0.05, 0.115}, {-0.05, 0.115}, {-0.095, 0.06}}, 0.005, {.m = xf({0, 0, A + 0.035})});
      // the bar: a rib and teeth to both sides of it, two rows a little past each other
      const double Z0 = A + 0.03, L = 0.56, y = -0.015;
      box(d.m("blade"), xf({0, y, Z0 + L / 2}), {0.026, 0.006, L}, d.sk);
      box(d.m("dark"), xf({0, y + 0.006, Z0 + L * 0.45}), {0.012, 0.008, L * 0.9}, d.sk);
      for (int row = 0; row < 2; row++) for (int i = 0; i < 17; i++) for (int s : {1, -1}) {
        if (d.worn >= 2 && (i * 7 + row + (s > 0 ? 3 : 0)) % 11 == 4) continue;
        const double z = Z0 + 0.03 + i * 0.032 + row * 0.012;
        cut(d.m("blade"), d.sk, {{0, -0.007}, {0.036, -0.003}, {0.036, 0.003}, {0, 0.007}}, 0.003, {.m = xf({s * 0.01, y - 0.002 + row * 0.0036, z}, {0, 0, s < 0 ? PI : 0}) * xf({0, 0, 0}, {90 * DEG, 0, 0})});
      }
      ball(d.m("blade"), xf({0, y, Z0 + L}, {0, 0, 0}, {0.014, 0.004, 0.016}), d.sk, {.rows = 4, .cols = 9});
    },
  });

  reg({
    .id = "ard",
    .label = "Ard",
    .about = "The plough before there were ploughs: a crooked trunk with a fire-hardened point that scratches a furrow, a cross-handle for both hands and a long beam to the yoke. It stands as the `plough` does, the ground under its handles at the origin, the beasts ahead (+Z). `Plough`.",
    .kind = "stand",
    .filed = filed("prehistoric ancient medieval | africa southasia mideast"),
    .channels = {{"main", {.label = "Wood", .color = "#8f6b40", .kind = "plastic"}}, {"point", {.label = "Burnt point", .color = "#2c2219", .kind = "plastic"}}, {"cord", {.label = "Lashings", .color = "#c9b48a", .kind = "straw"}}, {"earth", {.label = "Earth", .color = "#5a4230", .kind = "felt"}}},
    .grip = "item",
    .tall = ARD.tall,
    .build = [](const PropDraw& d) {
      const double k = d.tall / ARD.tall, H = d.tall, Z = ARD.share * k, A = (ARD.apart / 2) * k;
      // the sole and its tail: one crooked branch from the point back and up between the hands
      sweep(d.m("main"), {{0, 0.03 * k, Z - 0.06 * k}, {0.006, 0.09 * k, Z - 0.24 * k}, {-0.008, 0.3 * k, Z - 0.42 * k}, {0.01, 0.6 * k, Z - 0.6 * k}, {0, H - 0.03 * k, 0.03 * k}}, [&](double f) { return k * (0.042 - 0.014 * f + 0.003 * sin(f * 17)); }, d.sk, {.cols = 9, .caps = true});
      sweep(d.m("point"), {{0, 0.055 * k, Z - 0.13 * k}, {0, 0.0, Z + 0.02 * k}, {0, -0.06 * k, Z + 0.09 * k}}, [&](double f) { return Girth(k * (0.046 - 0.036 * f), k * (0.034 - 0.026 * f)); }, d.sk, {.cols = 8, .caps = true});
      // the cross-handle, straight between the fists
      sweep(d.m("main"), {{-A - 0.07 * k, H - 0.012 * k, 0.0}, {-A, H, 0}, {0, H - 0.004, 0.006 * k}, {A, H, 0}, {A + 0.07 * k, H + 0.01 * k, 0.0}}, [&](double f) { return 0.0165 * d.hand * (1 + 0.05 * sin(f * 23)); }, d.sk, {.cols = 8, .caps = true});
      // the beam to the yoke, let into the sole and wedged
      sweep(d.m("main"), {{0, 0.12 * k, Z - 0.3 * k}, {0.01, 0.3 * k, Z + 0.1 * k}, {-0.006, 0.5 * k, Z + 0.7 * k}, {0, d.worn >= 3 ? 0.56 * k : 0.62 * k, Z + (d.worn >= 3 ? 0.95 : 1.35) * k}}, [&](double f) { return k * (0.036 - 0.01 * f); }, d.sk, {.cols = 8, .caps = true});
      for (const auto& [y, z, r] : List<V3>{{0.175, -0.31, 0.05}, {0.19, -0.33, 0.05}, {H / k - 0.035, 0.022, 0.034}, {H / k - 0.05, 0.03, 0.034}}) {
        List<Vec3> tie;
        for (const auto& [x, q] : circle(0, 0, r * k, 14)) tie.emplace_back(x, y * k + q * 0.6, (z > -0.2 && z < 0.1 && y > 0.5 ? z * k : Z + z * k) + q * 0.7);
        sweep(d.m("cord"), tie, 0.0052 * k, d.sk, {.closed = true, .cols = 5});
      }
      for (int s : {1, -1}) ball(d.m("earth"), xf({s * 0.13 * k, 0.0, Z - 0.2 * k}, {0, 0, 0}, {0.1 * k, 0.045 * k, 0.32 * k}), d.sk, {.rows = 6, .cols = 10, .warp = [](Vec3& q) { q.multiplyScalar(1 + 0.08 * sin(q.x * 9 + q.z * 13)); }});
    },
    .spots = stood,
  });

  reg({
    .id = "glasspipe",
    .label = "Glassblower's pipe",
    .about = "An iron tube 1.3 m long with a wooden sleeve, its mouthpiece 20 cm out past the thumb and at the far end a bubble of glass that still glows; blown into, it grows (`bubble`). `Blow`.",
    .kind = "tool",
    .filed = filed("ancient medieval-modern | fantasy"),
    .channels = {{"main", {.label = "Tube", .color = "#5b6167", .kind = "metal"}}, {"wood", {.label = "Sleeve", .color = "#8a6238", .kind = "plastic"}}, {"glass", {.label = "Hot glass", .color = "#ff8a34", .kind = "glow"}}},
    .grip = "handle",
    .thick = 0.027,
    .build = [](const PropDraw& d) {
      const double B = GLASSPIPE.bubble, M = GLASSPIPE.mouth;
      rod(d.m("main"), d.sk, 0.0095, B + 0.06, M - 0.02, {.segs = 9});
      lathe(d.m("main"), {{0.0095, M - 0.03}, {0.0125, M - 0.018}, {0.0085, M - 0.004}, {0.0095, M}, {0.005, M}, {0.004, M - 0.01}}, FLAT, d.sk, {.cols = 10});
      rod(d.m("wood"), d.sk, 0.0132 * d.hand, -0.44, 0.07, {.segs = 9});
      for (double y : {-0.43, 0.06}) rod(d.m("main"), d.sk, 0.0142 * d.hand, y - 0.005, y + 0.005, {.segs = 9});
      lathe(d.m("glass"), {{0.0098, B + 0.1}, {0.016, B + 0.082}, {0.03, B + 0.06}, {0.043, B + 0.028}, {0.047, B - 0.004}, {0.041, B - 0.034}, {0.026, B - 0.054}, {0, B - 0.061}}, FLAT, d.sk, {.cols = 20});
    },
    .moves = {{"bubble", {.about = "the glass, blown to twice its size", .at = {0, GLASSPIPE.bubble + 0.1, 0}, .shift = [](const Str& ch, const Vec3& p, Vec3& out) {
      out.set(0, 0, 0);
      if (ch != "glass") return;
      const double top = GLASSPIPE.bubble + 0.085, down = max(0, top - p.y);
      out.set(p.x * 0.75, -down * 0.55, p.z * 0.75);
    }}}},
    .spots = [](const SpotsFor&) -> Spots { return {{"other", {0, GLASSPIPE.other, 0}}}; },
  });

  reg({
    .id = "chalkline",
    .label = "Chalk line",
    .about = "A reel in a teardrop case full of blue chalk, with a crank and a string with a hook on its end: drawn tight between two nails and plucked, it leaves the only straight line on the building site. `Give`, `Take`.",
    .kind = "tool",
    .filed = filed("ancient medieval-modern"),
    .channels = {{"main", {.label = "Case", .color = "#c8a02c", .kind = "metal"}}, {"dark", {.label = "Crank & slide", .color = "#3a3d42", .kind = "metal"}}, {"line", {.label = "String", .color = "#3f66b8", .kind = "straw"}}},
    .grip = "handle",
    .thick = FistGirth(0.03, 0.05),
    .build = [](const PropDraw& d) {
      cut(d.m("main"), d.sk, joined({arc(0, -0.02, 0.041, 160, 380, 14), {{0.012, 0.07}, {0.007, 0.085}, {-0.007, 0.085}, {-0.012, 0.07}}}), 0.024, {.m = EDGE});
      cut(d.m("dark"), d.sk, circle(0, -0.02, 0.032, 18), 0.028, {.m = EDGE});
      sweep(d.m("dark"), {{-0.016, -0.02, 0}, {-0.021, -0.02, 0}, {-0.021, 0.004, 0.016}}, 0.0032, d.sk, {.cols = 6, .caps = true});
      cyl(d.m("dark"), xf({-0.027, 0.004, 0.016}, {0, 0, 90 * DEG}), 0.006, 0.006, 0.014, d.sk, 9);
      rod(d.m("dark"), d.sk, 0.0088, 0.074, 0.09);
      if (d.worn >= 2) box(d.m("line"), xf({0.0143, -0.02, 0.01}), {0.001, 0.03, 0.02}, d.sk);
      const ToSink L = d.part("line");
      cordTube(L("line"), d.sk, 0.0016, 0, 0.32);
      sweep(L("dark"), {{0, 0, 0.318}, {0, 0, 0.334}, {0, 0.007, 0.34}, {0, 0.011, 0.332}}, 0.0016, d.sk, {.cols = 5, .caps = true});
    },
    .cords = {{"line", {.about = "the string, out of the nose of the case to its hook", .at = {0, 0.085, 0}, .out = {0, 1, 0}, .length = 0.32, .thick = 0.0016, .weight = 0.6, .tip = 0.02, .tipThick = 0.004}}},
  });

  reg({
    .id = "nailgun",
    .label = "Nail gun",
    .about = "A framing nailer: a fat barrel over the fist with a sprung foot at its nose, a slanting strip of nails, an air hose off its heel. It is no pistol, says the page in the front of the book, in red. `Drill`, `AimPistol`, `FirePistol`.",
    .kind = "tool",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Body", .color = "#d9a32e", .kind = "plastic"}}, {"dark", {.label = "Grip & foot", .color = "#26282c", .kind = "rubber"}}, {"metal", {.label = "Nose & nails", .color = "#b3b9be", .kind = "metal"}}},
    .grip = "handle",
    .thick = FistGirth(0.03, 0.04),
    .build = [](const PropDraw& d) {
      const double Y = PISTOL.muzzle[1], Z = PISTOL.muzzle[2];
      box(d.m("dark"), xf({0, -0.012, -0.004}, {-12 * DEG, 0, 0}), {0.03 * d.hand, 0.112, 0.04}, d.sk);
      box(d.m("main"), xf({0, 0.045, -0.014}), {0.036, 0.03, 0.075}, d.sk);
      const Mat4 V = xf({0, Y + 0.012, 0.08}, {0, 0, 0});
      lathe(d.m("main"), {{0, 0.085}, {0.036, 0.083}, {0.043, 0.072}, {0.043, -0.03}, {0.034, -0.045}, {0.022, -0.052}, {0, -0.052}}, V, d.sk, {.cols = 20});
      lathe(d.m("dark"), {{0.0436, 0.052}, {0.0455, 0.056}, {0.0455, 0.07}, {0.0436, 0.074}}, V, d.sk, {.cols = 20});
      // (its nose points down past the fist's front: a nail goes where +Z does once the clip has it level, so the barrel lies along Z as well)
      lathe(d.m("main"), {{0, -0.02}, {0.03, -0.018}, {0.034, -0.008}, {0.034, 0.05}, {0.024, 0.062}, {0.015, 0.066}}, xf({0, Y, 0.06}, {90 * DEG, 0, 0}), d.sk, {.cols = 18});
      rod(d.m("metal"), d.sk, 0.001, 0, 0.001);
      cyl(d.m("metal"), xf({0, Y, Z - 0.02}, {90 * DEG, 0, 0}), 0.0085, 0.0105, 0.05, d.sk, 10);
      cyl(d.m("dark"), xf({0, Y, Z + 0.002}, {90 * DEG, 0, 0}), 0.0125, 0.0125, 0.012, d.sk, 12);
      // the magazine: from the nose back under the grip, nails in a row in it
      const Vec3 a(0, Y - 0.022, Z - 0.03), b(0, -0.085, -0.03), dir = b - a;
      const int n = d.worn >= 3 ? 5 : 13;
      sweep(d.m("metal"), {a, b}, Girth(0.0085, 0.0165), d.sk, {.cols = 6, .caps = true, .up = Vec3(1, 0, 0)});
      for (int i = 0; i < n; i++) {
        const Vec3 p = a.clone().addScaledVector(dir, 0.12 + i * 0.062);
        sweep(d.m("main"), {p + Vec3(0, 0.0, 0.0), p + Vec3(0, -0.02, 0.022)}, 0.0024, d.sk, {.cols = 4, .caps = true});
      }
      box(d.m("dark"), xf({0, -0.075, -0.024}, {-12 * DEG, 0, 0}), {0.028, 0.022, 0.05}, d.sk);
      sweep(d.m("metal"), {{0, -0.068, -0.052}, {0, -0.076, -0.07}}, 0.0075, d.sk, {.cols = 8, .caps = true});
      if (d.worn < 3) sweep(d.m("dark"), {{0, -0.076, -0.068}, {0.0, -0.1, -0.12}, {0.01, -0.2, -0.15}, {0.02, -0.3, -0.12}}, 0.0062, d.sk, {.cols = 7, .caps = true});
      sweep(d.m("dark"), {{0, 0.03, 0.028}, {0, 0.006, 0.034}, {0, -0.01, 0.026}}, 0.0042, d.sk, {.cols = 6, .caps = true});
    },
  });

  reg({
    .id = "carjack",
    .label = "Jack",
    .about = "A bottle jack to lift a car or the corner of a house with: a squat cylinder with a ram that comes up out of it (`ram`) and a long lever in a socket at its foot (`lever`). It stands on the ground, the lever to whoever works it (-Z).",
    .kind = "stand",
    .filed = filed("steam-modern wasteland scifi"),
    .channels = {{"main", {.label = "Body", .color = "#b5382e", .kind = "metal"}}, {"metal", {.label = "Ram & lever", .color = "#aab2b8", .kind = "metal"}}, {"dark", {.label = "Foot & grip", .color = "#2a2d31", .kind = "metal"}}},
    .grip = "item",
    .tall = 0.26,
    .build = [](const PropDraw& d) {
      const Mat4 C = xf({0, 0, 0.42});
      box(d.m("dark"), xf({0, 0.009, 0.41}), {0.13, 0.018, 0.17}, d.sk);
      lathe(d.m("main"), {{0.05, 0.018}, {0.052, 0.025}, {0.052, 0.16}, {0.046, 0.172}, {0.03, 0.176}, {0.029, 0.19}, {0, 0.19}}, C, d.sk, {.cols = 20});
      lathe(d.m("dark"), {{0.0525, 0.06}, {0.0535, 0.063}, {0.0535, 0.09}, {0.0525, 0.093}}, C, d.sk, {.cols = 20});
      lathe(d.part("ram")("metal"), {{0, 0.15}, {0.0215, 0.15}, {0.0215, 0.205}, {0.028, 0.21}, {0.03, 0.224}, {0.024, 0.228}, {0, 0.224}}, C, d.sk, {.cols = 16});
      cyl(d.m("main"), xf({0, 0.055, 0.345}), 0.016, 0.018, 0.075, d.sk, 12);
      const ToSink V = d.part("lever");
      sweep(V("dark"), {{0, 0.06, 0.352}, {0, 0.082, 0.31}}, 0.0125, d.sk, {.cols = 9, .caps = true});
      sweep(V("metal"), {{0, 0.08, 0.315}, {0, d.worn >= 2 ? 0.3 : 0.32, d.worn >= 2 ? -0.1 : -0.14}}, 0.0085, d.sk, {.cols = 8, .caps = true});
      sweep(V("dark"), {{0, 0.27, -0.045}, {0, 0.322, -0.145}}, 0.0115, d.sk, {.cols = 8, .caps = true});
    },
    .moves = {{"ram", {.about = "the ram, raised", .at = {0, 0.2, 0.42}, .slide = V3{0, 0.12, 0}}}, {"lever", {.about = "the lever, pushed down", .at = {0, 0.06, 0.34}, .turn = V3{-24, 0, 0}}}},
    .spots = stood,
  });

  reg({
    .id = "detonator",
    .label = "Detonator box",
    .about = "A wooden box with a toothed rod standing out of it and a bar across its top for both hands (`plunger` goes down 27 cm), two brass posts on its lid and two wires that run off a very long way. It stands on the ground, whoever pushes it behind it at -Z. `Plunge`.",
    .kind = "stand",
    .filed = filed("steam-modern frontier | wasteland"),
    .channels = {{"main", {.label = "Box", .color = "#9a3a2a", .kind = "plastic"}}, {"band", {.label = "Corners & bar", .color = "#4a4f56", .kind = "metal"}}, {"rack", {.label = "Rod", .color = "#b9bfc4", .kind = "metal"}}, {"brass", {.label = "Posts", .color = "#c9a03c", .kind = "metal"}}, {"wire", {.label = "Wires", .color = "#1f1f22", .kind = "rubber"}}},
    .grip = "item",
    .tall = DETONATOR.bar,
    .build = [](const PropDraw& d) {
      const double Y = DETONATOR.bar, A = DETONATOR.apart, Z = DETONATOR.ahead, H = 0.31, W = 0.2, D = 0.17;
      box(d.m("main"), xf({0, H / 2, Z}), {W, H, D}, d.sk);
      box(d.m("main"), xf({0, H + 0.007, Z}), {W + 0.018, 0.014, D + 0.018}, d.sk);
      for (int s : {1, -1}) for (int q : {1, -1}) for (double y : d.worn >= 3 && s > 0 ? Doubles{H - 0.02} : Doubles{0.02, H - 0.02}) {
        box(d.m("band"), xf({s * (W / 2 + 0.001), y, Z + q * (D / 2 - 0.016)}), {0.004, 0.036, 0.034}, d.sk);
        box(d.m("band"), xf({s * (W / 2 - 0.016), y, Z + q * (D / 2 + 0.001)}), {0.034, 0.036, 0.004}, d.sk);
      }
      box(d.m("band"), xf({0, 0.215, Z - D / 2 - 0.001}), {W, 0.02, 0.003}, d.sk);
      cut(d.m("band"), d.sk, {{0, 0.045}, {-0.04, -0.02}, {0.04, -0.02}}, 0.002, {.m = xf({0, 0.12, Z - D / 2 - 0.001})});
      const ToSink K = d.part("plunger");
      box(K("rack"), xf({0, Y - 0.17, Z}), {0.02, 0.35, 0.009}, d.sk);
      for (int i = 0; i < 13; i++) box(K("rack"), xf({0.0115, Y - 0.05 - i * 0.021, Z}), {0.006, 0.009, 0.009}, d.sk);
      sweep(K("band"), {{-A / 2 - 0.065, Y, Z}, {A / 2 + 0.065, Y, Z}}, 0.0142 * d.hand, d.sk, {.cols = 10, .caps = true});
      cyl(K("band"), xf({0, Y - 0.014, Z}), 0.0165, 0.013, 0.034, d.sk, 10);
      lathe(d.m("band"), {{0.032, H + 0.014}, {0.03, H + 0.022}, {0.0155, H + 0.026}, {0.0155, H + 0.014}}, xf({0, 0, Z}), d.sk, {.cols = 14});
      for (int s : {1, -1}) {
        lathe(d.m("brass"), {{0.007, H + 0.013}, {0.007, H + 0.026}, {0.0042, H + 0.029}, {0.0095, H + 0.033}, {0.0095, H + 0.04}, {0, H + 0.042}}, xf({s * 0.066, 0, Z + 0.05}), d.sk, {.cols = 10});
        sweep(d.m("wire"), {{s * 0.066, H + 0.03, Z + 0.052}, {s * 0.07, H + 0.02, Z + 0.11}, {s * 0.06, 0.1, Z + 0.15}, {s * 0.045, 0.006, Z + 0.22}, {s * 0.03, 0.005, Z + 0.45}, {0.05 + s * 0.012, 0.005, Z + 0.8}}, 0.0036, d.sk, {.cols = 5, .caps = true});
      }
    },
    .moves = {{"plunger", {.about = "the bar and its rod, driven down into the box", .at = {0, DETONATOR.bar, DETONATOR.ahead}, .slide = V3{0, -DETONATOR.down, 0}}}},
    .spots = stood,
  });

  reg({
    .id = "crabpot",
    .label = "Crab pot",
    .about = "A pot of tarred net over bent hazel on a slatted floor, 48 cm long, a funnel in its side that is easier to find from outside, and somebody in there who has just found that out: carried by the rope over its top, hanging. `CarryHung`, `Haul`.",
    .kind = "load",
    .filed = filed("medieval-modern europe | wasteland southseas"),
    .channels = {{"main", {.label = "Hoops & slats", .color = "#8f6b40", .kind = "plastic"}}, {"net", {.label = "Net", .color = "#3f5a4a", .kind = "straw"}}, {"rope", {.label = "Rope", .color = "#c9b48a", .kind = "straw"}}, {"crab", {.label = "Crab", .color = "#c4522c", .kind = "plastic"}}},
    .grip = "handle",
    .thick = 0.02,
    .hangs = true,
    .build = [](const PropDraw& d) {
      const Mat4 D = under(0.5);
      const double L = 0.24, W = 0.17, H = 0.27;
      const auto at = [&](double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(D); };
      for (double x : {-W + 0.03, -W * 0.33, W * 0.33, W - 0.03}) box(d.m("main"), D * xf({x, 0.008, 0}), {0.036, 0.014, L * 2}, d.sk);
      for (double z : {-L + 0.02, 0.0, L - 0.02}) box(d.m("main"), D * xf({0, 0.02, z}), {W * 2, 0.012, 0.03}, d.sk);
      for (double z : {-L + 0.01, 0.0, L - 0.01}) {
        List<Vec3> hoop;
        for (const auto& [x, y] : arc(0, 0, 1, 0, 180, 18)) hoop.push_back(at(x * W, 0.02 + y * (H - 0.02), z));
        sweep(d.m("main"), hoop, 0.0072, d.sk, {.cols = 7, .caps = true});
      }
      sweep(d.m("main"), {at(0, H, -L), at(0, H, L)}, 0.0058, d.sk, {.cols = 6, .caps = true});
      // the net: strings on the slant over the hoops, both ways; the ends too
      for (int i = 0; i < 14; i++) for (int s : {1, -1}) {
        if (d.worn >= 2 && (i + (s > 0 ? 4 : 0)) % 9 == 3) continue;
        const double z0 = lerp(-L - 0.18, L, i / 13.0);
        List<Vec3> P;
        for (int j = 0; j < 13; j++) {
          const double a = (j / 12.0) * PI, z = min(L - 0.01, max(-L + 0.01, s * (z0 + (0.24 * j) / 12)));
          P.push_back(at(cos(a) * W * 1.01, 0.02 + sin(a) * (H - 0.02) * 1.01, z));
        }
        sweep(d.m("net"), P, 0.0018, d.sk, {.cols = 4});
      }
      for (int e : {1, -1}) for (int i = 0; i < 7; i++) for (int s : {1, -1}) {
        const double x0 = lerp(-W * 1.3, W * 0.9, i / 6.0);
        List<Vec3> P;
        for (int j = 0; j < 7; j++) {
          const double x = s * (x0 + 0.1 * (j / 6.0)), y = 0.02 + (j / 6.0) * (H - 0.03);
          if (pow(x / W, 2) + pow((y - 0.02) / (H - 0.02), 2) < 1.02) P.push_back(at(x, y, e * (L - 0.01)));
        }
        if (P.size() > 1) sweep(d.m("net"), P, 0.0018, d.sk, {.cols = 4});
      }
      // the way in: a ring in its side and the funnel behind it
      const Vec3 C(W * 0.86, 0.13, 0.08);
      for (const auto& [k, r] : Line{{0, 0.055}, {0.05, 0.045}, {0.1, 0.036}}) {
        List<Vec3> ring;
        for (const auto& [q, y] : circle(0, 0, r, 16)) ring.push_back(at(C.x - k, C.y + y, C.z + q));
        sweep(d.m(k ? "net" : "main"), ring, k ? 0.0022 : 0.0055, d.sk, {.closed = true, .cols = 5});
      }
      for (int i = 0; i < 9; i++) {
        const double a = (i / 9.0) * TAU;
        sweep(d.m("net"), {at(C.x, C.y + 0.055 * sin(a), C.z + 0.055 * cos(a)), at(C.x - 0.1, C.y + 0.036 * sin(a), C.z + 0.036 * cos(a))}, 0.0018, d.sk, {.cols = 4});
      }
      if (d.worn < 3) {
        const Mat4 K = D * xf({-0.03, 0.055, -0.09}, {0, 0.5, 0});
        ball(d.m("crab"), K * xf({0, 0, 0}, {0, 0, 0}, {0.055, 0.022, 0.038}), d.sk, {.rows = 8, .cols = 12});
        for (int s : {1, -1}) {
          for (int i = 0; i < 3; i++) sweep(d.m("crab"), through(K, {{s * 0.044, 0, -0.018 + i * 0.016}, {s * 0.078, 0.016, -0.026 + i * 0.022}, {s * 0.095, -0.022, -0.032 + i * 0.028}}), 0.0045, d.sk, {.cols = 5, .caps = true});
          sweep(d.m("crab"), through(K, {{s * 0.036, 0.002, 0.03}, {s * 0.066, 0.012, 0.046}, {s * 0.05, 0.02, 0.072}}), 0.0062, d.sk, {.cols = 6, .caps = true});
          ball(d.m("crab"), K * xf({s * 0.043, 0.022, 0.082}, {0, s * 0.5, 0}, {0.012, 0.009, 0.019}), d.sk, {.rows = 6, .cols = 8});
        }
      }
      // the rope: from both ends of the ridge up to the fist
      sweep(d.m("rope"), {at(0, H, -L + 0.03), at(0, H + 0.12, -0.1), at(0, 0.494, -0.028), at(0, 0.5, 0), at(0, 0.494, 0.028), at(0, H + 0.12, 0.1), at(0, H, L - 0.03)}, 0.0068, d.sk, {.cols = 7, .caps = true});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.5}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "duckcall",
    .label = "Duck call",
    .about = "A turned wooden tube with a reed in it and a brass ring round its waist, on a cord: blown into from the end that is 6 cm out past the thumb, it says what a duck says about good food. `BlowWhistle`; `PlayPipe`.",
    .kind = "tool",
    .filed = filed("steam-modern americas frontier | wasteland"),
    .channels = {{"main", {.label = "Barrel", .color = "#6b3a20", .kind = "plastic"}}, {"trim", {.label = "Ring", .color = "#c9a03c", .kind = "metal"}}, {"dark", {.label = "Mouth", .color = "#1a1512", .kind = "plastic"}}, {"cord", {.label = "Cord", .color = "#4a5a3a", .kind = "straw"}}},
    .grip = "handle",
    .thick = 0.026,
    .build = [](const PropDraw& d) {
      lathe(d.m("main"), {{0.009, -0.066}, {0.0145, -0.064}, {0.016, -0.05}, {0.0118, -0.018}, {0.0118, 0.0}, {0.0142, 0.018}, {0.0132, 0.044}, {0.0125, 0.056}, {0.0105, 0.061}, {0.006, 0.0605}}, FLAT, d.sk, {.cols = 14});
      lathe(d.m("dark"), {{0.0062, 0.06}, {0, 0.056}}, FLAT, d.sk, {.cols = 10});
      lathe(d.m("dark"), {{0, -0.055}, {0.0092, -0.0655}}, FLAT, d.sk, {.cols = 10});
      lathe(d.m("trim"), {{0.012, 0.001}, {0.0142, 0.003}, {0.0142, 0.013}, {0.0128, 0.015}}, FLAT, d.sk, {.cols = 14});
      for (double y : {-0.004, -0.01}) rod(d.m("dark"), d.sk, 0.0123, y - 0.0007, y + 0.0007, {.segs = 14});
      const List<Vec3> whole = {{0.011, -0.012, 0}, {0.026, -0.05, 0}, {0.03, -0.16, 0.004}, {0.002, -0.24, 0.006}, {-0.026, -0.16, 0.004}, {-0.022, -0.05, 0}, {-0.011, -0.012, 0}}, torn = {{0.011, -0.012, 0}, {0.022, -0.05, 0.0}, {0.016, -0.1, 0.004}};
      sweep(d.m("cord"), d.worn >= 3 ? torn : whole, 0.0022, d.sk, {.cols = 5, .caps = true});
    },
  });

  reg({
    .id = "boathook",
    .label = "Boat hook",
    .about = "A pole 2.4 m long with a brass point and a hook beside it, the hook 1.3 m out past the thumb: to fend off with, to fetch a mooring, or a hat. `SpearGuard`, `SpearThrust`, `Pole`.",
    .kind = "tool",
    .filed = filed("ancient medieval-modern | wasteland"),
    .channels = {{"main", {.label = "Pole", .color = "#c09a62", .kind = "plastic"}}, {"metal", {.label = "Hook", .color = "#b8923f", .kind = "metal"}}, {"band", {.label = "Painted bands", .color = "#e9e4d4", .kind = "plastic"}}},
    .grip = "handle",
    .thick = 0.03,
    .build = [](const PropDraw& d) {
      const double r = 0.0148 * d.hand, Y = 1.22;
      sweep(d.m("main"), {{0, -1.08, 0}, {0, 0, 0.001}, {0, Y, 0}}, [&](double f) { return r * (1.05 - 0.1 * f); }, d.sk, {.cols = 9, .caps = true});
      for (double y : {0.86, 1.0}) rod(d.m("band"), d.sk, r * 1.02, y - 0.035, y + 0.035, {.segs = 9});
      lathe(d.m("metal"), {{r * 1.02, Y - 0.1}, {r * 1.18, Y - 0.095}, {r * 1.12, Y}, {0.011, Y + 0.03}, {0.009, Y + 0.07}, {0.0125, Y + 0.105}, {0.012, Y + 0.125}, {0, Y + 0.138}}, FLAT, d.sk, {.cols = 12});
      sweep(d.m("metal"), {{0, Y + 0.02, 0.006}, {0, Y + 0.05, 0.03}, {0, Y + 0.046, 0.058}, {0, Y + 0.018, 0.076}, {0, d.worn >= 3 ? Y : Y - 0.026, 0.074}}, [](double f) { return 0.0092 - 0.0034 * f; }, d.sk, {.cols = 8, .caps = true});
    },
  });

  reg({
    .id = "anchor",
    .label = "Small anchor",
    .about = "A boat's anchor of 14 kilos: an iron shank with a stock across it and two flukes, its ring in the fist and a fathom of chain wound about it, 58 cm down to its crown (it hangs, +Z to the ground). `CarryHung`, `SetDownPail`, `Drag`.",
    .kind = "load",
    .filed = filed("ancient medieval-modern | wasteland"),
    .channels = {{"main", {.label = "Iron", .color = "#3f464c", .kind = "metal"}}, {"chain", {.label = "Chain", .color = "#6f757b", .kind = "metal"}}, {"rust", {.label = "Rust", .color = "#8a4a2a", .kind = "felt"}}},
    .grip = "handle",
    .thick = 0.022,
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double Z = 0.56;
      sweep(d.m("main"), yz(circle(0, 0.026, 0.026, 18)), 0.0078, d.sk, {.closed = true, .cols = 7});
      sweep(d.m("main"), {{0, 0, 0.048}, {0, 0, 0.1}, {0, 0, Z}}, [](double f) { return Girth(0.0115 + 0.006 * f, 0.0135 + 0.007 * f); }, d.sk, {.cols = 8, .caps = true});
      sweep(d.m("main"), {{-0.19, 0, 0.115}, {0.19, 0, 0.115}}, [](double f) { return 0.0085 + 0.004 * sin(PI * f); }, d.sk, {.cols = 8, .caps = true});
      for (int s : {1, -1}) ball(d.m("main"), xf({s * 0.195, 0, 0.115}) * sized(0.0155), d.sk, {.rows = 6, .cols = 9});
      List<Vec3> arms;
      for (const auto& [y, z] : arc(0, 0, 0.2, 205, 335, 14)) arms.emplace_back(0, y, Z - 0.185 - z);
      sweep(d.m("main"), arms, [](double f) { const double k = 0.6 + 0.4 * sin(PI * f); return Girth(0.017 * k, 0.019 * k); }, d.sk, {.cols = 8, .caps = true});
      for (int s : {1, -1}) cut(d.m("main"), d.sk, {{0, 0.06}, {0.044, -0.026}, {0, -0.038}, {-0.044, -0.026}}, 0.009, {.m = Mat4().makeBasis(Vec3(1, 0, 0), Vec3(0, s * 0.42, -0.9).normalize(), Vec3(0, -s * 0.9, -0.42).normalize()).setPosition(0, s * 0.165, Z - 0.095)});
      // the chain about the shank
      for (int i = 0; i < 30; i++) {
        const double a = i * 0.72, z = 0.17 + i * 0.009, r = 0.03;
        const Vec3 p(r * cos(a), r * sin(a), z), way = Vec3(-sin(a), cos(a), 0.3).normalize(), n(cos(a), sin(a), 0), u = i % 2 ? n : Vec3().crossVectors(way, n).normalize();
        List<Vec3> link;
        for (const auto& [x, y] : circle(0, 0, 1, 9)) link.push_back(p.clone().addScaledVector(way, x * 0.0155).addScaledVector(u, y * 0.0098));
        sweep(d.m("chain"), link, 0.0034, d.sk, {.closed = true, .cols = 4});
      }
      if (d.worn >= 1) for (const V3& p : List<V3>{{0.012, 0.004, 0.3}, {-0.01, 0.01, 0.42}, {0.1, 0.008, 0.12}}) ball(d.m("rust"), xf(p, {0, 0, 0}, {0.012, 0.012, 0.018}), d.sk, {.rows = 4, .cols = 7});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.575}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "scooter",
    .label = "Push scooter",
    .about = "Two small wheels, a board to stand on and a bar to hold by: this fist on its right grip with the knuckles forward (+Z), the other 40 cm to the left (+Y), the ground 98 cm under them (+X), as the `bicycle` is held.",
    .kind = "load",
    .filed = filed("machine-modern scifi | wasteland"),
    .channels = {{"main", {.label = "Board & post", .color = "#c9d0d5", .kind = "metal"}}, {"paint", {.label = "Fork & deck", .color = "#2f7f86", .kind = "plastic"}}, {"wheel", {.label = "Wheels", .color = "#e8803a", .kind = "rubber"}}, {"dark", {.label = "Grips & tape", .color = "#1f2226", .kind = "rubber"}}},
    .grip = "handle",
    .thick = 0.03,
    .build = [](const PropDraw& d) {
      // drawn in the rider's world, [to the left, up, forward] from the ground under the bar's middle: the grip's [y, -x, z]
      const double B = SCOOTER.bar, A = SCOOTER.apart, H = SCOOTER.board, back = -0.52, front = 0.16, R = 0.056;
      const auto W = [&](double x, double y, double z) { return Vec3(B - y, x + A / 2, z); };
      const Mat4 M = Mat4().makeBasis(Vec3(0, 1, 0), Vec3(-1, 0, 0), Vec3(0, 0, 1)).setPosition(B, A / 2, 0);
      sweep(d.m("main"), {W(-A / 2 - 0.05, B, 0), W(A / 2 + 0.05, B, 0)}, 0.0115, d.sk, {.cols = 9, .caps = true});
      for (int s : {1, -1}) sweep(d.m("dark"), {W(s * (A / 2 - 0.06), B, 0), W(s * (A / 2 + 0.056), B, 0)}, 0.0148 * d.hand, d.sk, {.cols = 9, .caps = true});
      sweep(d.m("main"), {W(0, B + 0.012, 0), W(0, 0.3, 0.09), W(0, 0.17, 0.115)}, 0.0155, d.sk, {.cols = 10, .caps = true});
      sweep(d.m("paint"), {W(0, 0.33, 0.082), W(0, 0.15, 0.12)}, 0.021, d.sk, {.cols = 10, .caps = true});
      for (int s : {1, -1}) sweep(d.m("paint"), {W(s * 0.018, 0.16, 0.118), W(s * 0.022, 0.1, 0.14), W(s * 0.022, R, front + 0.0)}, 0.0072, d.sk, {.cols = 7, .caps = true});
      sweep(d.m("main"), {W(0, 0.185, 0.108), W(0, 0.12, 0.05), W(0, H - 0.012, 0.0)}, Girth(0.017, 0.014), d.sk, {.cols = 8, .caps = true});
      box(d.m("main"), M * xf({0, H - 0.012, (back + 0.02) / 2 + 0.01}), {0.108, 0.02, 0.46}, d.sk);
      box(d.m(d.worn >= 3 ? "main" : "dark"), M * xf({0, H, (back + 0.02) / 2 + 0.01}), {0.096, 0.003, 0.4}, d.sk);
      for (double z : {front, back}) {
        const Mat4 D = M * xf({0, R, z}, {0, 0, 90 * DEG});
        lathe(d.m("wheel"), {{0.032, -0.012}, {R - 0.004, -0.013}, {R, -0.007}, {R, 0.007}, {R - 0.004, 0.013}, {0.032, 0.012}}, D, d.sk, {.cols = 22});
        lathe(d.m("main"), {{0, -0.013}, {0.012, -0.013}, {0.014, -0.006}, {0.033, -0.006}, {0.033, 0.006}, {0.014, 0.006}, {0.012, 0.013}, {0, 0.013}}, D, d.sk, {.cols = 18});
      }
      for (int s : {1, -1}) box(d.m("main"), M * xf({s * 0.024, R + 0.01, back + 0.03}), {0.006, 0.024, 0.09}, d.sk);
      List<Vec3> mudguard;
      for (const auto& [z, y] : arc(0, 0, R + 0.01, 60, 165, 10)) mudguard.push_back(W(0, R + y, back + z));
      sweep(d.m("paint"), mudguard, Girth(0.017, 0.003), d.sk, {.cols = 6, .caps = true, .up = Vec3(0, 1, 0)});
    },
  });

  reg({
    .id = "signallamp",
    .label = "Signal lamp",
    .about = "A ship's lamp with a big lens and slats before it that a trigger opens and shuts (`shutter`): a pistol grip under it, its beam ahead (+Z). Two ships can talk with it for hours without anybody hearing. `AimPistol`, `HoldTorch`.",
    .kind = "light",
    .filed = filed("steam-modern | scifi wasteland"),
    .channels = {{"main", {.label = "Drum", .color = "#4a545c", .kind = "metal"}}, {"dark", {.label = "Grip & slats", .color = "#24282c", .kind = "metal"}}, {"brass", {.label = "Rings", .color = "#b8923f", .kind = "metal"}}, {"glow", {.label = "Light", .color = "#fff0c0", .kind = "glow"}}},
    .grip = "handle",
    .thick = FistGirth(0.029, 0.036),
    .build = [](const PropDraw& d) {
      box(d.m("dark"), xf({0, -0.018, -0.004}, {-12 * DEG, 0, 0}), {0.029 * d.hand, 0.1, 0.036}, d.sk);
      const Mat4 C = xf({0, 0.115, 0}, {90 * DEG, 0, 0});
      lathe(d.m("main"), {{0, -0.085}, {0.035, -0.082}, {0.07, -0.062}, {0.082, -0.03}, {0.082, 0.09}, {0.088, 0.094}, {0.088, 0.112}, {0.078, 0.112}, {0.078, 0.06}}, C, d.sk, {.cols = 26});
      for (double y : {-0.028, 0.07}) lathe(d.m("brass"), {{0.0825, y - 0.004}, {0.0855, y - 0.002}, {0.0855, y + 0.002}, {0.0825, y + 0.004}}, C, d.sk, {.cols = 26});
      lathe(d.m(d.worn >= 3 ? "main" : "glow"), {{0.078, 0.088}, {0.05, 0.098}, {0, 0.102}}, C, d.sk, {.cols = 22});
      // slats across the face, ajar
      for (int i = -3; i <= 3; i++) { const double y = i * 0.024, w = sqrt(pow(0.077, 2) - y * y) * 2; box(d.m("dark"), xf({0, 0.115 + y, 0.113}), {w, 0.0165, 0.004}, d.sk); }
      for (int s : {1, -1}) box(d.m("main"), xf({s * 0.081, 0.115, 0.113}), {0.008, 0.1, 0.012}, d.sk);
      sweep(d.m("dark"), {{0, 0.03, 0.03}, {0, 0.008, 0.036}, {0, -0.012, 0.027}}, 0.0048, d.sk, {.cols = 6, .caps = true});
      box(d.m("main"), xf({0, 0.034, -0.002}), {0.034, 0.014, 0.06}, d.sk);
      for (int i = 0; i < 3; i++) box(d.m("dark"), C * xf({0, -0.02 + i * 0.022, -0.082}), {0.05, 0.007, 0.006}, d.sk);
      sweep(d.m("main"), {{0, 0.198, 0.03}, {0, 0.222, 0.028}, {0, 0.222, -0.04}, {0, 0.194, -0.044}}, 0.006, d.sk, {.cols = 7, .caps = true});
    },
    .moves = {{"shutter", {.about = "the slats, turned open", .at = {0, 0.115, 0.119}, .shift = [](const Str& ch, const Vec3& p, Vec3& out) {
      out.set(0, 0, 0);
      if (ch != "dark" || p.z < 0.1 || p.y < 0.02) return;
      const double i = round((p.y - 0.115) / 0.024), y = 0.115 + i * 0.024, off = p.y - y;
      out.set(0, -off * 0.86, abs(off) * 0.4 * sign(off));
    }}}},
  });

  reg({
    .id = "shopsign",
    .label = "Hanging shop sign",
    .about = "A carved board with a boot painted on it, 52 by 40 cm, on two rings from an iron bar: carried by the bar before it is hung over the door (`CarryHung`, to +Z), or put on its arm in the street, where it says what is sold to those who cannot read. `Give`, `Take`.",
    .kind = "token",
    .filed = filed("ancient medieval-steam europe | fantasy"),
    .channels = {{"main", {.label = "Board", .color = "#2f5a4a", .kind = "plastic"}}, {"frame", {.label = "Frame & boot", .color = "#c9a03c", .kind = "plastic"}}, {"iron", {.label = "Bar & rings", .color = "#2f3337", .kind = "metal"}}},
    .grip = "handle",
    .thick = 0.024,
    .hangs = true,
    .build = [](const PropDraw& d) {
      // (the fist round the bar, which lies along it; the board below, flat to either side)
      const Mat4 Q = Mat4().makeBasis(Vec3(0, 1, 0), Vec3(0, 0, -1), Vec3(-1, 0, 0));
      const double W = 0.26, H = 0.2, C = -0.31;
      sweep(d.m("iron"), through(Q, {{-0.31, 0, 0}, {0.31, 0, 0}}), 0.0098, d.sk, {.cols = 8, .caps = true});
      for (int s : {1, -1}) {
        sweep(d.m("iron"), through(Q, {{s * 0.31, 0, 0}, {s * 0.34, 0.02, 0}, {s * 0.325, 0.045, 0}, {s * 0.3, 0.036, 0}}), 0.007, d.sk, {.cols = 6, .caps = true});
        if (!(d.worn >= 3 && s > 0)) for (const auto& [y, r] : Line{{-0.028, 0.026}, {-0.074, 0.026}}) {
          List<Vec3> link;
          for (const auto& [a, b] : circle(0, y, r, 14)) link.push_back(y < -0.05 ? Vec3(s * 0.19, b, a) : Vec3(s * 0.19 + a, b, 0));
          sweep(d.m("iron"), through(Q, link), 0.0045, d.sk, {.closed = true, .cols = 5});
        }
      }
      const Mat4 T = d.worn >= 3 ? Q * xf({-0.19, -0.1, 0}, {0, 0, -14 * DEG}) * xf({0.19, 0.1, 0}) : Q;
      const auto on = [&](double x, double y) { return T * xf({x, C + y, 0}); };
      const auto edge = [](double w, double h) -> Line { return {{-w, -h * 0.8}, {-w * 0.55, -h}, {0, -h * 0.9}, {w * 0.55, -h}, {w, -h * 0.8}, {w, h * 0.72}, {w * 0.7, h}, {-w * 0.7, h}, {-w, h * 0.72}}; };
      cut(d.m("frame"), d.sk, edge(W, H), 0.022, {.m = on(0, 0)});
      cut(d.m("main"), d.sk, edge(W - 0.024, H - 0.024), 0.028, {.m = on(0, 0)});
      const Line boot = {{-0.055, 0.115}, {0.03, 0.115}, {0.026, 0.0}, {0.05, -0.03}, {0.115, -0.052}, {0.128, -0.082}, {0.12, -0.098}, {0.0, -0.1}, {-0.012, -0.088}, {-0.02, -0.112}, {-0.066, -0.112}, {-0.062, -0.03}, {-0.052, 0.02}};
      cut(d.m("frame"), d.sk, boot, 0.034, {.m = on(-0.02, 0)});
      for (double y : {0.09, -0.076}) box(d.m("main"), on(-0.02 + (y < 0 ? 0.035 : -0.012), y), {y < 0 ? 0.15 : 0.076, 0.006, 0.037}, d.sk);
    },
  });

  reg({
    .id = "stoppaddle",
    .label = "Stop paddle",
    .about = "A round red board on a short handle with a white bar across it, 28 cm across and 45 cm out past the thumb, held up into the road by somebody in a yellow coat while forty children cross. `Halt` with the other hand; `HoldTorch`, `WaveFlag`.",
    .kind = "token",
    .filed = filed("machine-modern scifi | wasteland"),
    .channels = {{"main", {.label = "Red", .color = "#c8241f", .kind = "plastic"}}, {"white", {.label = "White", .color = "#f4f1e8", .kind = "plastic"}}, {"handle", {.label = "Handle", .color = "#2a2d31", .kind = "rubber"}}},
    .grip = "handle",
    .thick = 0.028,
    .build = [](const PropDraw& d) {
      rod(d.m("handle"), d.sk, 0.0138 * d.hand, -0.09, 0.09, {.segs = 9});
      rod(d.m("white"), d.sk, 0.0105, 0.08, 0.24, {.segs = 9});
      const double Y = 0.37, R = 0.14, bent = d.worn >= 3 ? 0.12 : 0;
      const Mat4 F = xf({0, Y, 0}, {bent, 0, 0});
      cut(d.m("white"), d.sk, circle(0, 0, R, 32), 0.008, {.m = F});
      cut(d.m("main"), d.sk, circle(0, 0, R - 0.011, 32), 0.0096, {.m = F});
      box(d.m("white"), F, {0.18, 0.042, 0.011}, d.sk);
      if (d.worn >= 2) box(d.m("white"), F * xf({0.06, -0.07, 0.0049}, {0, 0, 0.6}), {0.05, 0.003, 0.001}, d.sk);
    },
  });

  reg({
    .id = "litterpicker",
    .label = "Litter picker",
    .about = "A light tube 86 cm long with a trigger in the grip and two rubber claws at the far end (`claw` shuts them), the claws ahead of the fist and down (+Z). A crisp packet has just been arrested. `PickLitter`.",
    .kind = "tool",
    .filed = filed("modern scifi | wasteland"),
    .channels = {{"main", {.label = "Tube", .color = "#aab2b8", .kind = "metal"}}, {"dark", {.label = "Grip & claws", .color = "#2a7a5a", .kind = "rubber"}}, {"litter", {.label = "Packet", .color = "#d8a02c", .kind = "plastic"}}},
    .grip = "handle",
    .thick = FistGirth(0.028, 0.034),
    .build = [](const PropDraw& d) {
      rod(d.m("dark"), d.sk, 0.0142 * d.hand, -0.062, 0.058, {.segs = 9, .flat = 1.15});
      sweep(d.m("dark"), {{0, 0.05, -0.006}, {0, 0.062, 0.02}, {0, 0.052, 0.07}}, 0.0135, d.sk, {.cols = 9, .caps = true});
      sweep(d.m("dark"), {{0, -0.058, 0.004}, {0, -0.05, 0.036}, {0, 0.02, 0.044}, {0, 0.048, 0.05}}, 0.0052, d.sk, {.cols = 7, .caps = true});
      sweep(d.m("main"), {{0, 0.052, 0.06}, {0, 0.05, 0.79}}, 0.0088, d.sk, {.cols = 9, .caps = true});
      box(d.m("dark"), xf({0, 0.05, 0.79}), {0.044, 0.018, 0.03}, d.sk);
      const auto claw = [&](Sink& sink, int s) {
        sweep(sink, {{s * 0.014, 0.05, 0.795}, {s * 0.036, 0.05, 0.83}, {s * 0.034, 0.05, 0.87}, {s * 0.012, 0.05, 0.9}}, Girth(0.0045, 0.0095), d.sk, {.cols = 7, .caps = true, .up = Vec3(0, 1, 0)});
        box(sink, xf({s * 0.012, 0.05, 0.9}, {0, s * 0.6, 0}), {0.006, 0.024, 0.018}, d.sk);
      };
      claw(d.m("dark"), 1);
      claw(d.part("claw")("dark"), -1);
      if (d.worn < 3) box(d.m("litter"), xf({0, 0.045, 0.915}, {0.2, 0.3, 0.5}), {0.005, 0.07, 0.05}, d.sk);
    },
    .moves = {{"claw", {.about = "the second claw, shut on the first", .at = {-0.014, 0.05, 0.79}, .turn = V3{0, 12, 0}}}},
  });

  reg({
    .id = "hairdryer",
    .label = "Hair dryer",
    .about = "A hair dryer: the grip in the fist, a drum over it with a grille behind and a flat nozzle ahead (+Z), a flex with a plug. Two mothers have been shot with it this week. `AimPistol`; `Comb` with the other hand.",
    .kind = "device",
    .filed = filed("machine-modern | scifi"),
    .channels = {{"main", {.label = "Case", .color = "#d8607c", .kind = "plastic"}}, {"dark", {.label = "Nozzle & grille", .color = "#24262a", .kind = "plastic"}}, {"trim", {.label = "Switch & ring", .color = "#e6e3da", .kind = "metal"}}},
    .grip = "handle",
    .thick = FistGirth(0.032, 0.038),
    .build = [](const PropDraw& d) {
      ball(d.m("main"), xf({0, -0.018, 0}, {-8 * DEG, 0, 0}, {0.0165 * d.hand, 0.075, 0.0195}), d.sk, {.rows = 10, .cols = 12, .warp = [](Vec3& q) { q.y = squared(q.y, 0.6); }});
      const Mat4 C = xf({0, 0.082, 0.02}, {90 * DEG, 0, 0});
      lathe(d.m("main"), {{0.036, -0.075}, {0.042, -0.068}, {0.044, -0.03}, {0.038, 0.03}, {0.028, 0.075}, {0.028, 0.09}}, C, d.sk, {.cols = 22});
      lathe(d.m("dark"), {{0.036, -0.0745}, {0.024, -0.079}, {0, -0.08}}, C, d.sk, {.cols = 18});
      for (double r : {0.01, 0.019, 0.028}) lathe(d.m("trim"), {{r - 0.0016, -0.079 + r * 0.05}, {r, -0.0815 + r * 0.05}, {r + 0.0016, -0.079 + r * 0.05}}, C, d.sk, {.cols = 16});
      lathe(d.m("trim"), {{0.0288, 0.083}, {0.0308, 0.085}, {0.0308, 0.092}, {0.0288, 0.094}}, C, d.sk, {.cols = 20});
      if (d.worn < 3) sweep(d.m("dark"), {{0, 0.082, 0.11}, {0, 0.082, 0.135}, {0, 0.082, 0.165}}, [](double f) { return Girth(lerp(0.027, 0.04, f), lerp(0.027, 0.009, f)); }, d.sk, {.cols = 14, .caps = true, .up = Vec3(0, 1, 0)});
      for (double y : {0.012, 0.03}) box(d.m("trim"), xf({0, y, 0.0205}, {-8 * DEG, 0, 0}), {0.013, 0.011, 0.005}, d.sk);
      sweep(d.m("dark"), {{0, -0.092, -0.01}, {0, -0.13, -0.018}, {0.02, -0.24, -0.01}, {-0.006, -0.36, 0.02}, {0.012, -0.44, 0.01}}, 0.0036, d.sk, {.cols = 6, .caps = true});
      box(d.m("dark"), xf({0.013, -0.455, 0.01}), {0.02, 0.03, 0.018}, d.sk);
      for (int s : {1, -1}) rod(d.m("trim"), d.sk, 0.0022, -0.485, -0.468, {.x = 0.013 + s * 0.006, .z = 0.01, .segs = 6});
    },
  });

  reg({
    .id = "shoebrush",
    .label = "Shoe brush",
    .about = "A curved wooden back with a thick pad of horsehair, 17 cm long, the back in the palm and the bristles out before the knuckles (+Z). `Give`, `Take`; there is always one more boot.",
    .kind = "tool",
    .filed = filed("steam-modern"),
    .channels = {{"main", {.label = "Back", .color = "#9a6236", .kind = "plastic"}}, {"hair", {.label = "Bristles", .color = "#2a211c", .kind = "fur"}}, {"polish", {.label = "Polish", .color = "#121013", .kind = "felt"}}},
    .grip = "handle",
    .thick = FistGirth(0.046, 0.03),
    .wide = true,
    .build = [](const PropDraw& d) {
      ball(d.m("main"), xf({0, 0.0, 0.0}, {0, 0, 0}, {0.0245, 0.086, 0.0125}), d.sk, {.rows = 14, .cols = 14, .warp = [](Vec3& q) {
        q.y = squared(q.y, 0.75);
        q.x = squared(q.x, 0.7) * (1 - 0.14 * (1 - q.y * q.y));
        q.z = squared(q.z, 0.7) - 0.35 * (1 - q.y * q.y) + 0.3;
      }});
      const int cols = 6, rows = 17;
      for (int i = 0; i < rows; i++) for (int j = 0; j < cols; j++) {
        const double f = double(i) / (rows - 1), y = lerp(-0.074, 0.074, f), x = lerp(-0.0185, 0.0185, double(j) / (cols - 1)) * (1 - 0.16 * pow(f - 0.5, 2)), h = 0.027 * (d.worn >= 2 ? 0.7 : 1) + 0.002 * sin(i * 5 + j * 3);
        if ((i == 0 || i == rows - 1) && (j == 0 || j == cols - 1)) continue;
        sweep(d.m("hair"), {{x, y, 0.008}, {x * 1.1 + 0.001 * sin(i * 3 + j), y * 1.02, 0.01 + h}}, 0.0047, d.sk, {.cols = 5, .caps = true});
      }
      box(d.m("polish"), xf({0.002, 0.03, 0.0372}), {0.026, 0.05, 0.002}, d.sk);
    },
  });

  reg({
    .id = "balloon",
    .label = "Balloon",
    .about = "A balloon as big as a head on a string a metre long that is wound once about the fist: it stands up over whoever has it, and is let go of once. `HoldTorch`, `Give`, `Wave` with the other hand.",
    .kind = "toy",
    .filed = filed("machine-modern | scifi steam"),
    .channels = {{"main", {.label = "Balloon", .color = "#c8322f", .kind = "rubber"}}, {"light", {.label = "Glint", .color = "#f6c0b8", .kind = "plastic"}}, {"string", {.label = "String", .color = "#e9e4d4", .kind = "straw", .ink = false}}},
    .grip = "handle",
    .thick = 0.016,
    .build = [](const PropDraw& d) {
      // (it is drawn as it stands in still air: the string has a lazy bend, the balloon at the top of it)
      const double top = 0.92, k = d.worn >= 2 ? 0.72 : 1;
      List<Vec3> line, round;
      for (int i = 0; i < 21; i++) { const double f = i / 20.0; line.emplace_back(0.03 * sin(f * 5.2) * f, lerp(-0.02, top, f), 0.022 * sin(f * 3.8) * f); }
      const Vec3 e = line[20];
      sweep(d.m("string"), line, 0.0016, d.sk, {.cols = 4, .caps = true});
      for (int i = 0; i < 24; i++) round.emplace_back(0.0085 * cos(i * 0.6), -0.016 + i * 0.0014, 0.0085 * sin(i * 0.6));
      sweep(d.m("string"), round, 0.0016, d.sk, {.cols = 4, .caps = true});
      sweep(d.m("string"), {{0.0085, -0.016, 0}, {0.02, -0.06, 0.004}, {0.012, -0.12, 0}}, 0.0016, d.sk, {.cols = 4, .caps = true});
      lathe(d.m("main"), {{0, 0.004}, {0.0085, 0}, {0.005, 0.01}, {0.012 * k, 0.026}, {0.06 * k, 0.082 * k}, {0.104 * k, 0.15 * k}, {0.122 * k, 0.215 * k}, {0.114 * k, 0.272 * k}, {0.082 * k, 0.314 * k}, {0.04 * k, 0.334 * k}, {0, 0.34 * k}}, xf({e.x, e.y - 0.004, e.z}, {0.04, 0, -0.05}), d.sk, {.cols = 26});
      ball(d.m("light"), xf({e.x + 0.052 * k, e.y + 0.255 * k, e.z + 0.092 * k}, {-0.4, 0.5, -0.5}, {0.013 * k, 0.027 * k, 0.004}), d.sk, {.rows = 5, .cols = 9});
    },
  });
}
}  // namespace fx
