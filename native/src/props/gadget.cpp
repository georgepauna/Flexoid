#include "gadget.h"

#include "arms.h"
#include "cords.h"

// Trade, service and machines: what a waiter, a cleaner and a crowd have in hand, and the small machines of the present
// and of the ages after it.

namespace fx::props {
namespace {

/** A line of `n` points, each by its place in it. */
template <class F> List<Vec3> points(int n, F at) {
  List<Vec3> out;
  for (int i = 0; i < n; i++) out.push_back(at(i));
  return out;
}
/** Each corner of an outline as a point. */
template <class F> List<Vec3> mapped(const Line& of, F at) {
  List<Vec3> out;
  for (const auto& [x, y] : of) out.push_back(at(x, y));
  return out;
}

/** The same size all three ways. (TypeScript's `round`) */
Mat4 sized(double r) { return xf({0, 0, 0}, {0, 0, 0}, {r, r, r}); }
/** A thing that hangs from the fist by what is over its top: built standing on its foot, `drop` under the fist. */
Mat4 under(double drop) { return xf({0, 0, drop}, {-90 * DEG, 0, 0}); }
/** Along the fingers, its keys away from the palm. */
Mat4 lie() { return Mat4().makeBasis(Vec3(0, 1, 0), Vec3(0, 0, 1), Vec3(1, 0, 0)).setPosition(0.0075, 0, 0.022); }

/** What stands on its foot, in the frame it hangs in. */
struct Put {
  Mat4 at;
  Mat4 operator()(const V3& p, const V3& r = {0, 0, 0}) const { return at * xf(p, r); }
};

/** The vacuum cleaner: how far under the fist its head runs on the floor, which is as far as the broom's bristles are. */
constexpr double VACUUM = 1.17;
constexpr struct { double w = 0.34, h = 0.2, d = 0.26, top = 0.045; } NEWS;
/** (`length`: TypeScript's `long`) */
constexpr struct { double length = 1.3; } TETHER;

}  // namespace
}  // namespace fx::props

namespace fx {
void bring_props_gadget() {
  using namespace props;

  reg({
    .id = "menu",
    .label = "Menu",
    .about = "The bill of fare of an inn or a restaurant: a tall folded card in a cover, open on the left hand as the `book` is, its spine on the palm, the dishes and their prices to +Z. `Read`; `Give`.",
    .kind = "writing",
    .filed = filed("steam-modern scifi"),
    .channels = {{"main", {.label = "Cover", .color = "#5a1f28", .kind = "leather"}}, {"paper", {.label = "Card", .color = "#f1ead6", .kind = "felt"}}, {"lines", {.label = "Dishes", .color = "#3a2f2a", .kind = "felt"}}, {"trim", {.label = "Border & tassel", .color = "#c9a040", .kind = "metal"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const double y = 0.05, z = -PALM * d.hand, H = 0.3, W = 0.138;
      for (int s : {-1, 1}) {
        const Put on{xf({s * 0.0014, y, z}, {0, s * -14 * DEG, d.worn >= 3 ? s * 0.02 : 0})};
        box(d.m("main"), on({s * W / 2, 0, 0.0014}), {W, H, 0.0028}, d.sk);
        box(d.m("paper"), on({s * (W / 2 - 0.001), 0, 0.0034}), {W - 0.012, H - 0.016, 0.0014}, d.sk);
        for (const auto& [w, h, x, dy] : List<V4>{{W - 0.026, 0.0016, 0, H / 2 - 0.018}, {W - 0.026, 0.0016, 0, -H / 2 + 0.018}, {0.0016, H - 0.036, -W / 2 + 0.013, 0}, {0.0016, H - 0.036, W / 2 - 0.013, 0}}) box(d.m("trim"), on({s * W / 2 + x, dy, 0.0043}), {w, h, 0.0006}, d.sk);
        box(d.m("lines"), on({s * W / 2, H / 2 - 0.036, 0.0044}), {0.052, 0.0072, 0.0006}, d.sk);
        for (int i = 0; i < 8; i++) {
          const double dy = H / 2 - 0.062 - i * 0.026;
          box(d.m("lines"), on({s * W / 2 - 0.016 - (i % 3) * 0.003, dy, 0.0044}), {0.062 - (i % 3) * 0.006, 0.0034, 0.0006}, d.sk);
          box(d.m("lines"), on({s * W / 2 + 0.041, dy, 0.0044}), {0.013, 0.0034, 0.0006}, d.sk);
        }
      }
      sweep(d.m("trim"), {Vec3(0, y + H / 2 + 0.003, z + 0.006), Vec3(0, y, z + 0.0075), Vec3(0, y - H / 2 - 0.004, z + 0.006), Vec3(0.003, y - H / 2 - 0.045, z + 0.002)}, 0.0013, d.sk, {.cols = 4});
      lathe(d.m("trim"), {{0, 0}, {0.004, -0.004}, {0.0036, -0.01}, {0.0058, -0.034}, {0, -0.034}}, xf({0.003, y - H / 2 - 0.044, z + 0.002}), d.sk, {.cols = 7});
    },
  });

  reg({
    .id = "cashbox",
    .label = "Cash box",
    .about = "A shopkeeper's steel box with a slot in its lid, a lock and a folding handle on top, 26 cm long and heavy with coin: hung from the fist by the handle to +Z, 14 cm to its foot, or stood on a counter. `CarryHung`; `Give`, `Take`.",
    .kind = "vessel",
    .filed = filed("steam-modern wasteland"),
    .channels = {{"main", {.label = "Box", .color = "#35513f", .kind = "metal"}}, {"trim", {.label = "Edges", .color = "#22352a", .kind = "metal"}}, {"metal", {.label = "Lock & handle", .color = "#c5a84e", .kind = "metal"}}},
    .grip = "handle",
    .thick = 0.0124,
    .hangs = true,
    .build = [](const PropDraw& d) {
      const Mat4 at = under(0.142);
      const Put put{at};
      const double W = 0.18, L = 0.26, H = 0.105;  // standing: across X, long Z
      box(d.m("main"), put({0, 0.036, 0}), {W, 0.068, L}, d.sk);
      box(d.m("main"), put({0, 0.088, 0}), {W + 0.004, 0.032, L + 0.004}, d.sk);
      box(d.m("trim"), put({0, 0.0715, 0}), {W + 0.007, 0.0044, L + 0.007}, d.sk);
      box(d.m("trim"), put({0, 0.003, 0}), {W + 0.004, 0.006, L + 0.004}, d.sk);
      box(d.m("trim"), put({0, H, 0}), {W - 0.03, 0.0022, L - 0.03}, d.sk);
      box(d.m("metal"), put({0.052, H + 0.0014, 0}), {0.006, 0.002, 0.05}, d.sk);
      box(d.m("trim"), put({0.052, H + 0.0022, 0}), {0.0028, 0.002, 0.042}, d.sk);
      // the lock on its long side, a keyhole in it; the hasp of an old one hangs open
      lathe(d.m("metal"), {{0.0125, 0}, {0.0115, 0.0036}, {0, 0.0036}}, along(Vec3(W / 2, 0.048, 0).applyMatrix4(at), Vec3(1, 0, 0)), d.sk, {.cols = 14});
      box(d.m("trim"), put({W / 2 + 0.0038, 0.047, 0}), {0.001, 0.009, 0.0026}, d.sk);
      box(d.m("metal"), put({W / 2 + 0.004, d.worn >= 2 ? 0.092 : 0.08, 0}, {0, 0, d.worn >= 2 ? 0.7 : 0}), {0.0026, 0.026, 0.016}, d.sk);
      for (int s : {-1, 1}) {
        box(d.m("metal"), put({0, H + 0.004, s * 0.046}), {0.02, 0.007, 0.012}, d.sk);
        for (int x : {-1, 1}) for (double y : {0.012, 0.098}) ball(d.m("metal"), put({x * (W / 2 + 0.002), y, s * (L / 2 - 0.012)}) * sized(0.0036), d.sk, {.rows = 4, .cols = 6});
      }
      sweep(d.m("metal"), through(at, yz({{H + 0.005, -0.046}, {H + 0.03, -0.048}, {H + 0.037, -0.038}, {H + 0.037, 0.038}, {H + 0.03, 0.048}, {H + 0.005, 0.046}})), 0.0055, d.sk, {.cols = 7});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.142}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "squeegee",
    .label = "Window squeegee",
    .about = "A window cleaner's blade: a brass handle in the fist and a rubber edge 32 cm wide on a bar 17 cm out past the thumb, its broad face to +Z as the `wallbrush` has its own. `Paint` draws it down the glass.",
    .kind = "tool",
    .filed = filed("machine modern scifi"),
    .channels = {{"main", {.label = "Bar & handle", .color = "#c2a14a", .kind = "metal"}}, {"rubber", {.label = "Blade", .color = "#22252a", .kind = "rubber"}}, {"trim", {.label = "Clips & grip", .color = "#7f878d", .kind = "rubber"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0125 * d.hand;
      lathe(d.m("trim"), {{0, -0.068}, {r * 0.9, -0.066}, {r * 1.12, -0.05}, {r, -0.02}, {r * 1.1, 0.02}, {r, 0.056}}, FLAT, d.sk, {.cols = 9});
      for (int i = 0; i < 5; i++) rod(d.m("trim"), d.sk, r * 1.14, -0.046 + i * 0.02, -0.042 + i * 0.02);
      sweep(d.m("main"), {Vec3(0, 0.05, 0), Vec3(0, 0.1, 0.002), Vec3(0, 0.145, 0)}, [](double f) { return Girth(lerp(0.011, 0.026, f * f), 0.0068); }, d.sk, {.cols = 8, .caps = true, .up = Vec3(0, 0, 1)});
      box(d.m("main"), xf({0, 0.153, 0}), {0.32, 0.017, 0.0125}, d.sk);
      for (int s : {-1, 1}) box(d.m("trim"), xf({s * 0.158, 0.156, 0}), {0.008, 0.021, 0.015}, d.sk);
      box(d.m("rubber"), xf({d.worn >= 3 ? 0.03 : 0, 0.1715, 0.001}, {0.12, 0, 0}), {d.worn >= 3 ? 0.255 : 0.322, 0.024, 0.0042}, d.sk);
    },
  });

  reg({
    .id = "vacuum",
    .label = "Vacuum cleaner",
    .about = "An upright vacuum cleaner: a tube with a trigger in the fist as the stick of the `broom` is, a cloth bag swelling along it, a motor and a wide head on rollers on the floor 1.17 m down (-Y), its cord wound on two hooks. `Sweep` pushes it before the feet.",
    .kind = "tool",
    .filed = filed("machine modern scifi"),
    .channels = {{"main", {.label = "Motor & head", .color = "#b04a35", .kind = "plastic"}}, {"bag", {.label = "Bag", .color = "#4f5c66", .kind = "cloth"}}, {"metal", {.label = "Tube", .color = "#c0c6ca", .kind = "metal"}}, {"dark", {.label = "Cord & rubber", .color = "#23262a", .kind = "rubber"}}, {"trim", {.label = "Lamp", .color = "#f2e3a8", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double F = -VACUUM, r = 0.013 * d.hand;
      rod(d.m("dark"), d.sk, r, -0.07, 0.085, {.segs = 9});
      ball(d.m("dark"), xf({0, 0.088, 0}) * sized(r * 1.1), d.sk, {.rows = 5, .cols = 9});
      rod(d.m("metal"), d.sk, 0.0112, F + 0.24, -0.06, {.segs = 8});
      // the bag hangs along the front of the tube, tied at its top, full towards its foot
      sweep(d.m("bag"), yz({{-0.2, 0.012}, {-0.27, 0.035}, {-0.45, 0.05}, {-0.66, 0.062}, {F + 0.36, 0.058}, {F + 0.27, 0.036}}), [](double f) {
        const double k = min(1, sin(PI * min(0.94, f * 0.86 + 0.09)) * (0.6 + 0.55 * f));
        return Girth(lerp(0.018, 0.092, k), lerp(0.014, 0.062, k));
      }, d.sk, {.cols = 14, .caps = true, .up = Vec3(0, 0, 1)});
      for (double y : {-0.215, -0.24}) rod(d.m("dark"), d.sk, 0.0235, y - 0.005, y + 0.005, {.z = 0.02});
      if (d.worn >= 2) box(d.m("trim"), xf({0.03, -0.62, 0.121}, {0.1, 0.3, 0.4}), {0.06, 0.05, 0.004}, d.sk);
      // the motor on its fork, the head low and broad ahead of it, a strip of rubber round it, a lamp in its brow, wheels behind
      lathe(d.m("main"), {{0, 0.3}, {0.03, 0.296}, {0.052, 0.275}, {0.074, 0.235}, {0.08, 0.18}, {0.078, 0.13}, {0, 0.11}}, xf({0, F, 0.012}), d.sk, {.cols = 16});
      for (int i = 0; i < 6; i++) box(d.m("dark"), xf({0.0785 * sin((i - 2.5) * 0.28), F + 0.185, 0.012 + 0.0785 * cos((i - 2.5) * 0.28)}, {0, (i - 2.5) * 0.28, 0}), {0.009, 0.046, 0.004}, d.sk);
      cut(d.m("main"), d.sk, {{-0.085, 0.022}, {0.17, 0.022}, {0.178, 0.045}, {0.15, 0.078}, {0.06, 0.13}, {-0.04, 0.138}, {-0.085, 0.1}}, 0.29, {.m = xf({0, F, 0}) * EDGE});
      box(d.m("dark"), xf({0, F + 0.017, 0.046}), {0.302, 0.018, 0.272}, d.sk);
      box(d.m("trim"), xf({0, F + 0.088, 0.146}, {-0.75, 0, 0}), {0.09, 0.026, 0.008}, d.sk);
      for (int s : {-1, 1}) {
        cyl(d.m("dark"), xf({s * 0.142, F + 0.04, -0.075}, {0, 0, 90 * DEG}), 0.04, 0.04, 0.022, d.sk, 14);
        box(d.m("metal"), xf({s * 0.084, F + 0.15, 0.012}), {0.008, 0.1, 0.02}, d.sk);
      }
      // the cord on its two hooks at the back
      for (const auto& [y, u] : Line{{-0.3, 1}, {-0.62, -1}}) sweep(d.m("metal"), {Vec3(0, y, -0.008), Vec3(0, y, -0.034), Vec3(0, y + u * 0.016, -0.036)}, 0.0045, d.sk, {.cols = 5, .caps = true});
      for (int i = 0; i < 4; i++) {
        const double w = 0.026 + i * 0.004, z = -0.014 - i * 0.0055;
        sweep(d.m("dark"), {Vec3(0, -0.29, z), Vec3(w, -0.32, z), Vec3(w + 0.004, -0.46, z), Vec3(w, -0.6, z), Vec3(0, -0.63, z), Vec3(-w, -0.6, z), Vec3(-w - 0.004, -0.46, z), Vec3(-w, -0.32, z)}, 0.0034, d.sk, {.closed = true, .cols = 4});
      }
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, -VACUUM, 0.05}}}; },
  });

  reg({
    .id = "newsbundle",
    .label = "Newspaper bundle",
    .about = "A bundle of folded newspapers tied crosswise with string, 34 cm wide, 20 high and 26 deep: its grip point is the loop of its string and the papers are below it along -Y; carried in both arms against the belly as the `parcel` is. `CarryArms`.",
    .kind = "load",
    .filed = filed("steam-modern"),
    .channels = {{"main", {.label = "Paper", .color = "#d9d2bf", .kind = "felt"}}, {"lines", {.label = "Print", .color = "#3a3a3c", .kind = "felt"}}, {"trim", {.label = "String", .color = "#8f6f3e", .kind = "straw"}}},
    .grip = "handle",
    .thick = 0.02,
    .build = [](const PropDraw& d) {
      const double W = NEWS.w, H = NEWS.h, D = NEWS.d, T = NEWS.top, cy = -T - H / 2;
      const int n = 11;
      // each paper a little off the last; the folded edges are to the front
      for (int i = 0; i < n; i++) {
        const double y = -T - H + (i + 0.5) * (H / n), dx = 0.0035 * sin(i * 2.4), dz = 0.0035 * cos(i * 1.7);
        box(d.m("main"), xf({dx, y, dz}, {0, 0.012 * sin(i * 3.1) * (1 + d.worn), 0}), {W - 0.004, H / n - 0.0022, D - 0.004}, d.sk);
        cyl(d.m("main"), xf({dx, y, dz + D / 2 - 0.004}, {0, 0, 90 * DEG}), (H / n - 0.0022) / 2, (H / n - 0.0022) / 2, W - 0.004, d.sk, 6);
      }
      // the front page on top: the name of the paper, a headline, a picture, columns
      const double Y = -T + 0.0004;
      box(d.m("lines"), xf({0, Y, -0.088}), {0.2, 0.001, 0.02}, d.sk);
      box(d.m("lines"), xf({0, Y, -0.066}), {0.29, 0.001, 0.0022}, d.sk);
      for (const auto& [z, w] : Line{{-0.052, 0.27}, {-0.037, 0.21}}) box(d.m("lines"), xf({0, Y, z}), {w, 0.001, 0.009}, d.sk);
      box(d.m("lines"), xf({0.062, Y, 0.022}), {0.128, 0.001, 0.082}, d.sk);
      box(d.m("main"), xf({0.062, Y + 0.0006, 0.03}), {0.06, 0.001, 0.05}, d.sk);
      for (double x : {-0.115, -0.045}) for (int i = 0; i < 11; i++) box(d.m("lines"), xf({x, Y, -0.018 + i * 0.0122}), {0.058, 0.001, 0.0034}, d.sk);
      for (double x : {0.03, 0.098}) for (int i = 0; i < 3; i++) box(d.m("lines"), xf({x, Y, 0.076 + i * 0.0122}), {0.058, 0.001, 0.0034}, d.sk);
      box(d.m("trim"), xf({0, cy, 0}), {W + 0.006, H + 0.006, 0.0062}, d.sk);
      box(d.m("trim"), xf({0, cy, 0}), {0.0062, H + 0.006, D + 0.008}, d.sk);
      sweep(d.m("trim"), points(9, [&](int i) { const double a = PI * (i / 8.0); return Vec3(0.044 * cos(a), -T + 0.004 + (T + 0.001) * pow(sin(a), 0.6), 0); }), 0.0042, d.sk, {.cols = 5});
      for (int s : {-1, 1}) sweep(d.m("trim"), {Vec3(0, -T + 0.006, 0), Vec3(s * 0.02, -T + 0.012, 0.02), Vec3(s * 0.034, -T + 0.004, 0.036)}, 0.003, d.sk, {.cols = 4, .caps = true});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, -NEWS.top - NEWS.h, 0}}, {"up", {0, 1, 0}}, {"middle", {0, -NEWS.top - NEWS.h / 2, 0}}}; },
  });

  reg({
    .id = "placard",
    .label = "Placard",
    .about = "A board on a stick to be carried in a crowd: the lower fist 20 cm over the end of the stick, the other 30 cm above it, the board 64 by 46 cm with its middle 92 cm up, painted with a raised fist and two lines of letters that say nothing, its face to +Z. `Protest`; `BearStandard`.",
    .kind = "token",
    .filed = filed("steam-modern scifi wasteland"),
    .channels = {{"main", {.label = "Stick", .color = "#a5804f", .kind = "plastic"}}, {"board", {.label = "Board", .color = "#eee8d8", .kind = "felt"}}, {"paint", {.label = "Paint", .color = "#b0261f", .kind = "felt"}}, {"dark", {.label = "Letters", .color = "#24201e", .kind = "felt"}}},
    .grip = "handle",
    .thick = 0.027,
    .build = [](const PropDraw& d) {
      const double Y = PLACARD.mid, W = 0.64, H = 0.46, F = 0.0225;
      box(d.m("main"), xf({0, (Y + 0.2 - 0.2) / 2, 0}), {0.026, Y + 0.4, 0.019}, d.sk);
      const double c = 0.05;
      Line outline{{-W / 2, -H / 2}, {W / 2, -H / 2}, {W / 2, d.worn >= 3 ? H / 2 - 0.1 : H / 2}};
      if (d.worn >= 3) outline.push_back({W / 2 - 0.12, H / 2});
      outline.push_back({-W / 2 + (d.worn >= 2 ? c : 0), H / 2});
      if (d.worn >= 2) outline.push_back({-W / 2, H / 2 - c});
      cut(d.m("board"), d.sk, outline, 0.009, {.m = xf({0, Y, 0.015})});
      for (double y : {-0.15, 0.13}) for (double x : {-0.006, 0.006}) ball(d.m("dark"), xf({x, Y + y, F - 0.0015}) * sized(0.0045), d.sk, {.rows = 4, .cols = 6});
      // a fist, painted broad; letters that are only strokes
      const Mat4 P = xf({-0.18, Y + 0.0, F - 0.002});
      const auto put = [&](double x, double y, double w, double h, double a = 0) { box(d.m("paint"), P * xf({x, y, 0}, {0, 0, a}), {w, h, 0.002}, d.sk); };
      put(0, -0.115, 0.088, 0.11);
      put(0.004, 0.005, 0.15, 0.1);
      for (int i = 0; i < 4; i++) put(-0.052 + i * 0.0385, 0.088 - (i == 0 || i == 3 ? 0.006 : 0), 0.033, 0.074);
      put(0.062, -0.012, 0.1, 0.036, 0.35);
      for (int row : {0, 1}) {
        const double y = row ? -0.055 : 0.1, h = row ? 0.075 : 0.09;
        for (int i = 0; i < 4 - row; i++) {
          const double x = 0.045 + i * 0.068;
          Sink& s = d.m("dark");
          const auto q = [&](double dx, double dy, double w, double hh, double a = 0) { box(s, xf({x + dx, Y + y + dy, F - 0.002}, {0, 0, a}), {w, hh, 0.002}, d.sk); };
          q(-0.018, 0, 0.0125, h);
          if ((i + row) % 3 != 2) q(0.017, 0, 0.0125, h);
          if ((i + row) % 2) q(0, h / 2 - 0.006, 0.046, 0.0125);
          else q(0, 0, 0.044, 0.0125, 0.25 * row);
          if ((i * 2 + row) % 3 == 0) q(0, -h / 2 + 0.006, 0.046, 0.0125);
        }
      }
      box(d.m("paint"), xf({0.12, Y - 0.15, F - 0.002}, {0, 0, 0.03}), {0.27, 0.014, 0.002}, d.sk);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"other", {0, PLACARD.other, 0}}}; },
  });

  reg({
    .id = "remote",
    .label = "Remote control",
    .about = "A slim remote control 17 cm long with rows of rubber keys: it lies along the fingers of the hand as the `phone` does, its keys away from the palm. `Text` presses them; `HoldItem`, `Give`, `Take`.",
    .kind = "device",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Case", .color = "#25282c", .kind = "plastic"}}, {"trim", {.label = "Keys", .color = "#aab0b5", .kind = "rubber"}}, {"warn", {.label = "Power key", .color = "#c4302a", .kind = "rubber"}}, {"dark", {.label = "Window", .color = "#5a1016", .kind = "glass"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 L = lie(), tipped = xf({0, 0, 0}, {90 * DEG, 0, 0});
      const auto on = [&](double x, double y, double z) { return L * xf({x, y, z}); };
      cut(d.m("main"), d.sk, {{-0.02, -0.078}, {-0.016, -0.084}, {0.016, -0.084}, {0.02, -0.078}, {0.023, 0.078}, {0.018, 0.085}, {-0.018, 0.085}, {-0.023, 0.078}}, 0.0145, {.m = L});
      box(d.m("dark"), on(0, 0.0852, 0), {0.022, 0.003, 0.008}, d.sk);
      cyl(d.m("warn"), on(-0.012, 0.069, 0.0078) * tipped, 0.0042, 0.0042, 0.003, d.sk, 10);
      lathe(d.m("trim"), {{0.0145, 0.0068}, {0.0142, 0.0092}, {0.0072, 0.0092}, {0.0068, 0.0068}}, L * xf({0, 0.034, 0}, {90 * DEG, 0, 0}), d.sk, {.cols = 16});
      cyl(d.m("trim"), on(0, 0.034, 0.0078) * tipped, 0.0046, 0.0046, 0.0028, d.sk, 10);
      for (int r = 0; r < 5; r++) for (int c = -1; c <= 1; c++) if (d.worn < 3 || (r + c) % 4 != 2) box(d.m("trim"), on(c * 0.0125, 0.006 - r * 0.0118, 0.0078), {0.0088, 0.0066, 0.0028}, d.sk);
    },
  });

  reg({
    .id = "gamepad",
    .label = "Game controller",
    .about = "A controller for both hands: one of its two horns in the right hand, lying along the palm with the thumb over it, the other horn 11 cm to the left (+X); two thumb sticks, a cross and four round keys on its face, which is up (+Y), its front edge ahead (+Z). `Game`.",
    .kind = "device",
    .filed = filed("modern scifi"),
    .channels = {{"main", {.label = "Case", .color = "#dfe3e6", .kind = "plastic"}}, {"dark", {.label = "Sticks & cross", .color = "#24272c", .kind = "rubber"}}, {"paint", {.label = "Keys", .color = "#2f7fd0", .kind = "plastic"}}, {"glow", {.label = "Lamp", .color = "#6fd0ff", .kind = "glow"}}},
    .grip = "handle",
    .thick = FistGirth(0.034, 0.05),
    .wide = true,
    .build = [](const PropDraw& d) {
      const double A = CONTROLLER.apart, C = A / 2;
      const Vec3 up(0, 1, 0);
      const auto g = [](double x, double ahead, double high) { return Vec3(x, high, ahead); };
      const auto face = [](double x, double ahead, double high) { return xf({x, high, ahead}); };
      // the body across, the two horns back out of it towards whoever plays
      sweep(d.m("main"), {g(-0.004, 0.042, 0), g(0.026, 0.05, 0.001), g(C, 0.046, 0.001), g(A - 0.026, 0.05, 0.001), g(A + 0.004, 0.042, 0)}, [](double f) { return Girth(0.0145 + 0.003 * sin(PI * f), lerp(0.019, 0.027, pow(sin(PI * f), 0.5))); }, d.sk, {.cols = 10, .caps = true, .up = up});
      for (int s : {0, 1}) {
        const double x = s * A;
        const int o = s ? 1 : -1;
        sweep(d.m("main"), {g(x - o * 0.012, 0.046, 0.001), g(x + o * 0.002, 0.02, -0.001), g(x + o * 0.002, -0.015, -0.004), g(x + o * 0.004, -0.044, -0.008)}, [](double f) { return Girth(0.0162 - 0.002 * f, lerp(0.021, 0.0145, f)); }, d.sk, {.cols = 10, .caps = true, .up = up});
        box(d.m("dark"), face(x - o * 0.008, 0.066, 0.004) * xf({0, 0, 0}, {-0.3, o * 0.12, 0}), {0.03, 0.0125, 0.009}, d.sk);
      }
      box(d.m("main"), face(C, 0.028, -0.001), {A - 0.02, 0.026, 0.03}, d.sk);
      const auto stick = [&](Sink& sink, double x) {
        cyl(sink, face(x, 0.018, 0.0165), 0.0042, 0.0042, 0.012, d.sk, 8);
        lathe(sink, {{0.0082, 0}, {0.0086, 0.0024}, {0.0066, 0.0042}, {0, 0.0032}}, face(x, 0.018, 0.021), d.sk, {.cols = 12});
      };
      stick(d.part("stick")("dark"), 0.034);
      if (d.worn < 3) stick(d.m("dark"), A - 0.034);
      for (double x : {0.034, A - 0.034}) lathe(d.m("dark"), {{0.0125, 0}, {0.011, 0.0022}, {0, 0.0012}}, face(x, 0.018, 0.0118), d.sk, {.cols = 14});
      for (const auto& [dx, dz] : Line{{0, 1}, {1, 0}, {0, -1}, {-1, 0}}) cyl(d.m("paint"), face(0.006 + dx * 0.0082, 0.046 + dz * 0.0082, 0.0178), 0.0038, 0.0038, 0.0042, d.sk, 9);
      for (const auto& [w, deep] : Line{{0.021, 0.0068}, {0.0068, 0.021}}) box(d.m("dark"), face(A - 0.006, 0.046, 0.0178), {w, 0.0044, deep}, d.sk);
      box(d.m("glow"), face(C, 0.058, 0.0186) * xf({0, 0, 0}, {0.2, 0, 0}), {0.024, 0.002, 0.0036}, d.sk);
      for (int s : {-1, 1}) box(d.m("dark"), face(C + s * 0.0125, 0.044, 0.0186), {0.0066, 0.0022, 0.0034}, d.sk);
    },
    .moves = {{"stick", {.about = "the right thumb stick, pushed ahead", .at = {0.034, 0.013, 0.018}, .turn = V3{16, 0, 0}}}},
    .spots = [](const SpotsFor&) -> Spots { return {{"other", {CONTROLLER.apart, 0, 0}}}; },
  });

  reg({
    .id = "dronecontroller",
    .label = "Drone controller",
    .about = "A controller for something that flies: a broad case held by its two ends in both hands as the `gamepad` is, a stick under each thumb (its face up, +Y), two aerials out ahead (+Z) and a small lit screen under a hood between them (`dronecontroller_glow`). `Game`.",
    .kind = "device",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Case", .color = "#3b4148", .kind = "plastic"}}, {"dark", {.label = "Sticks & aerials", .color = "#191b1e", .kind = "rubber"}}, {"trim", {.label = "Switches", .color = "#d9862b", .kind = "plastic"}}, {"glow", {.label = "Screen", .color = "#8fd6e8", .kind = "glow"}}},
    .grip = "handle",
    .thick = FistGirth(0.034, 0.05),
    .wide = true,
    .build = [](const PropDraw& d) {
      const double A = CONTROLLER.apart, C = A / 2;
      const Vec3 up(0, 1, 0);
      const auto g = [](double x, double ahead, double high) { return Vec3(x, high, ahead); };
      const auto face = [](double x, double ahead, double high) { return xf({x, high, ahead}); };
      box(d.m("main"), face(C, 0.03, 0), {A + 0.002, 0.026, 0.09}, d.sk);
      for (int s : {0, 1}) {
        const double x = s * A;
        const int o = s ? 1 : -1;
        sweep(d.m("main"), {g(x, 0.07, 0), g(x + o * 0.003, 0.02, -0.001), g(x + o * 0.002, -0.038, -0.004)}, Girth(0.0148, 0.0158), d.sk, {.cols = 9, .caps = true, .up = up});
      }
      const auto stick = [&](Sink& sink, double x) {
        cyl(sink, face(x, 0.03, 0.022), 0.003, 0.003, 0.02, d.sk, 7);
        lathe(sink, {{0.0052, 0}, {0.0056, 0.005}, {0.003, 0.0066}, {0, 0.0066}}, face(x, 0.03, 0.03), d.sk, {.cols = 9});
      };
      stick(d.part("stick")("dark"), 0.02);
      stick(d.m("dark"), A - 0.02);
      for (double x : {0.02, A - 0.02}) lathe(d.m("dark"), {{0.0145, 0}, {0.012, 0.0024}, {0, 0.0006}}, face(x, 0.03, 0.0128), d.sk, {.cols = 14});
      for (double x : {0.012, A - 0.012}) {
        cyl(d.m("dark"), face(x, 0.08, 0.002) * xf({0, 0, 0}, {90 * DEG, 0, 0}), 0.0062, 0.0062, 0.016, d.sk, 8);
        if (d.worn < 2 || x < C) sweep(d.m("dark"), {g(x, 0.085, 0.002), g(x + (x < C ? -0.006 : 0.006), 0.17, 0.012)}, [](double f) { return Girth(0.0038, 0.0058 - 0.0015 * f); }, d.sk, {.cols = 5, .caps = true, .up = up});
      }
      // the screen on its arm over the front edge, leant to the eyes, with a hood round it
      const Put s{xf({C, 0.034, 0.096}, {-35 * DEG, 0, 0})};
      box(d.m("dark"), xf({C, 0.016, 0.076}, {-35 * DEG, 0, 0}), {0.03, 0.01, 0.04}, d.sk);
      box(d.m("main"), s({0, 0, 0}), {0.096, 0.009, 0.062}, d.sk);
      box(d.m("glow"), s({0, 0.0048, 0}), {0.084, 0.0012, 0.05}, d.sk);
      box(d.m("dark"), s({0, 0.01, 0.032}), {0.1, 0.028, 0.003}, d.sk);
      for (int q : {-1, 1}) box(d.m("dark"), s({q * 0.049, 0.009, 0}), {0.003, 0.022, 0.064}, d.sk);
      if (d.worn >= 3) box(d.m("dark"), s({0.012, 0.0058, 0.004}) * xf({0, 0, 0}, {0, 0.7, 0}), {0.055, 0.0006, 0.0016}, d.sk);
      for (int i = 0; i < 4; i++) cyl(d.m("trim"), face(C - 0.021 + i * 0.014, 0, 0.0145), 0.0034, 0.0034, 0.004, d.sk, 8);
    },
    .moves = {{"stick", {.about = "the right thumb stick, pushed ahead", .at = {0.02, 0.014, 0.03}, .turn = V3{18, 0, 0}}}},
    .spots = [](const SpotsFor&) -> Spots { return {{"other", {CONTROLLER.apart, 0, 0}}}; },
  });

  reg({
    .id = "fuelrod",
    .label = "Fuel rod",
    .about = "A rod of a reactor in its shielded holder, hung from the fist by the bar over its head: 62 cm to its foot (+Z), a cage of four steel ribs with the rod alight in it (`fuelrod_glow`: hide it for one that is spent) and a striped collar. `CarryHung`, well away from the leg.",
    .kind = "load",
    .filed = filed("scifi wasteland modern"),
    .channels = {{"main", {.label = "Cage", .color = "#77818a", .kind = "metal"}}, {"dark", {.label = "Bar & feet", .color = "#25292d", .kind = "rubber"}}, {"warn", {.label = "Warning", .color = "#e0b02a", .kind = "plastic"}}, {"glow", {.label = "Rod", .color = "#7dffb0", .kind = "glow"}}},
    .grip = "handle",
    .thick = 0.025,
    .hangs = true,
    .build = [](const PropDraw& d) {
      const Mat4 at = under(0.62);
      const auto disc = [&](double y, double r, double h, const char* ch) { cyl(d.m(ch), at * xf({0, y, 0}), r, r, h, d.sk, 14); };
      const auto up = [&](double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(at); };
      cyl(d.m("dark"), xf({0, 0, 0}), 0.0123 * d.hand, 0.0123 * d.hand, 0.12, d.sk, 9);
      for (int s : {-1, 1}) sweep(d.m("main"), {up(0, 0.62, s * 0.058), up(0, 0.61, s * 0.066), up(0, 0.565, s * 0.05), up(0, 0.53, s * 0.036)}, 0.0062, d.sk, {.cols = 6});
      disc(0.515, 0.048, 0.03, "main");
      disc(0.492, 0.042, 0.02, "dark");
      disc(0.04, 0.046, 0.03, "main");
      disc(0.012, 0.05, 0.024, "dark");
      for (int i = 0; i < 12; i++) {
        const double a = (i / 12.0) * TAU;
        box(d.m(i % 2 ? "warn" : "dark"), at * xf({0.0482 * cos(a), 0.515, 0.0482 * sin(a)}, {0, -a, 0.0}), {0.0022, 0.026, 0.0258}, d.sk);
      }
      cyl(d.m("glow"), at * xf({0, 0.268, 0}), 0.017, 0.017, 0.43, d.sk, 12);
      for (double y : {0.16, 0.268, 0.376}) disc(y, 0.0195, 0.01, "main");
      for (int i = 0; i < 4; i++) {
        const double a = (i + 0.5) * 90 * DEG, bent = d.worn >= 3 && i == 1 ? 0.012 : 0;
        sweep(d.m("main"), {up(0.036 * cos(a), 0.05, 0.036 * sin(a)), up((0.041 + bent) * cos(a), 0.27, (0.041 + bent) * sin(a)), up(0.036 * cos(a), 0.49, 0.036 * sin(a))}, 0.0058, d.sk, {.cols = 6});
      }
      for (double y : {0.16, 0.376}) sweep(d.m("main"), mapped(circle(0, 0, 0.041, 18), [&](double x, double z) { return up(x, y, z); }), 0.0032, d.sk, {.closed = true, .cols = 5});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.62}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "sampledrill",
    .label = "Sample drill",
    .about = "A prospector's core drill: a pistol grip in the fist, the motor and a clear tube for the core along the knuckles 6.5 cm over it, a toothed hollow bit whose rim is 26 cm out (+Z), where the `drill` has its point; a dial at its back. `Drill` into a rock face.",
    .kind = "tool",
    .filed = filed("scifi modern wasteland"),
    .channels = {{"main", {.label = "Body", .color = "#d9a02b", .kind = "metal"}}, {"dark", {.label = "Grip", .color = "#26292d", .kind = "rubber"}}, {"metal", {.label = "Bit", .color = "#a9b1b7", .kind = "metal"}}, {"glass", {.label = "Core tube", .color = "#cfdfe2", .kind = "glass", .opacity = 0.4}}, {"rock", {.label = "Core", .color = "#8c5f46", .kind = "felt"}}, {"glow", {.label = "Dial", .color = "#6fe0ff", .kind = "glow"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double Y = 0.065, r = 0.016 * d.hand;
      const auto Z = [&](double z) { return xf({0, Y, z}, {90 * DEG, 0, 0}); };
      rod(d.m("dark"), d.sk, r, -0.062, Y - 0.02, {.segs = 8, .flat = 1.2});
      box(d.m("main"), xf({0, -0.078, 0.004}), {0.044, 0.03, 0.062}, d.sk);
      box(d.m("metal"), xf({0, 0.016, 0.0225}), {0.011, 0.028, 0.012}, d.sk);
      cyl(d.m("main"), Z(-0.035), 0.034, 0.034, 0.09, d.sk, 14);
      cyl(d.m("dark"), Z(0.016), 0.0365, 0.0365, 0.014, d.sk, 14);
      cyl(d.m("dark"), Z(-0.084), 0.029, 0.033, 0.01, d.sk, 14);
      lathe(d.m("glow"), {{0.018, 0}, {0, 0.0012}}, along(Vec3(0, Y, -0.0888), Vec3(0, 0, -1)), d.sk, {.cols = 14});
      box(d.m("dark"), xf({0.004, Y + 0.003, -0.0902}, {0, 0, 0.8}), {0.015, 0.0022, 0.0012}, d.sk);
      cyl(d.m("glass"), Z(0.07), 0.025, 0.025, 0.094, d.sk, 14);
      cyl(d.m("rock"), Z(d.worn >= 2 ? 0.05 : 0.066), 0.0175, 0.0175, d.worn >= 2 ? 0.045 : 0.082, d.sk, 9);
      for (int i = 0; i < 3; i++) {
        const double a = i * 120 * DEG + 90 * DEG;
        cyl(d.m("main"), xf({0.028 * cos(a), Y + 0.028 * sin(a), 0.07}, {90 * DEG, 0, 0}), 0.0042, 0.0042, 0.1, d.sk, 6);
      }
      cyl(d.m("main"), Z(0.124), 0.034, 0.031, 0.018, d.sk, 14);
      const double end = d.worn >= 3 ? 0.225 : 0.248;
      lathe(d.m("metal"), {{0.0235, 0.13}, {0.0235, 0.15}, {0.0195, 0.156}, {0.0195, end}, {0.0158, end}, {0.0158, 0.2}}, xf({0, Y, 0}, {90 * DEG, 0, 0}), d.sk, {.cols = 16});
      for (int i = 0; i < 8; i++) {
        const double a = (i / 8.0) * TAU;
        cut(d.m("metal"), d.sk, {{-0.0052, -0.004}, {0.0052, -0.004}, {0.0052, 0.012}, {-0.002, 0.004}}, 0.0038, {.m = xf({0.0177 * cos(a), Y + 0.0177 * sin(a), end}, {0, 0, a + 90 * DEG}) * xf({0, 0, 0}, {90 * DEG, 0, 0})});
      }
      sweep(d.m("metal"), points(25, [&](int i) { const double a = i * 0.75, z = 0.16 + (i / 24.0) * (end - 0.17); return Vec3(0.0205 * cos(a), Y + 0.0205 * sin(a), z); }), 0.0022, d.sk, {.cols = 4});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"tip", {0, 0.065, 0.26}}}; },
  });

  reg({
    .id = "magclamp",
    .label = "Magnetic clamp",
    .about = "A magnet to hang one's weight or a load on a hull: a handle across the back in the fist, a round steel shoe 19 cm across with its face away from it (+Z, 9 cm on), three coils round it, a lever that lets go and a ring for a tether. The lamp is a mesh of its own (`magclamp_glow`: hide it for a dead one). `PlantCharge` puts it on a wall.",
    .kind = "device",
    .filed = filed("scifi modern"),
    .channels = {{"main", {.label = "Shoe", .color = "#59636c", .kind = "metal"}}, {"dark", {.label = "Handle", .color = "#212428", .kind = "rubber"}}, {"coil", {.label = "Coils", .color = "#b86a35", .kind = "metal"}}, {"warn", {.label = "Band", .color = "#e0a02a", .kind = "plastic"}}, {"glow", {.label = "Lamp", .color = "#58d6ff", .kind = "glow"}}},
    .grip = "handle",
    .thick = 0.03,
    .build = [](const PropDraw& d) {
      const Mat4 P = xf({0, 0, 0}, {90 * DEG, 0, 0});  // the shoe's axis along Z
      rod(d.m("dark"), d.sk, 0.0145 * d.hand, -0.052, 0.052, {.segs = 9});
      for (int s : {-1, 1}) sweep(d.m("main"), {Vec3(0, s * 0.05, 0), Vec3(0, s * 0.064, 0.006), Vec3(0, s * 0.066, 0.056)}, Girth(0.0105, 0.0125), d.sk, {.cols = 6, .caps = true});
      lathe(d.m("main"), {{0, 0.05}, {0.07, 0.05}, {0.08, 0.056}, {0.094, 0.072}, {0.095, 0.088}, {0.088, 0.09}, {0.08, 0.086}, {0, 0.086}}, P, d.sk, {.cols = 26});
      lathe(d.m("warn"), {{0.0945, 0.0745}, {0.0962, 0.0765}, {0.0962, 0.0835}, {0.0945, 0.0855}}, P, d.sk, {.cols = 26, .arc = arcIf(d.worn >= 3, {0.4, 5})});
      for (int i = 0; i < 3; i++) {
        const double a = i * 120 * DEG + 30 * DEG;
        Vec3 o(0.056 * cos(a), 0.056 * sin(a), 0.044);
        if (i == 0) o.x -= 0.004;
        cyl(d.m("coil"), xf(o.toArray(), {90 * DEG, 0, 0}), 0.0155, 0.0155, 0.022, d.sk, 12);
        cyl(d.m("main"), xf({o.x, o.y, o.z - 0.012}, {90 * DEG, 0, 0}), 0.0085, 0.0085, 0.006, d.sk, 10);
      }
      const ToSink L = d.part("lever");
      cyl(L("main"), xf({0.045, 0.055, 0.044}, {90 * DEG, 0, 0}), 0.007, 0.007, 0.018, d.sk, 9);
      sweep(L("dark"), {Vec3(0.045, 0.055, 0.036), Vec3(0.02, 0.071, 0.032), Vec3(0.002, 0.084, 0.03)}, [](double f) { return Girth(0.0032, 0.0068 - 0.001 * f); }, d.sk, {.cols = 5, .caps = true});
      lathe(d.m("glow"), {{0.0068, 0}, {0.005, 0.0042}, {0, 0.0055}}, along(Vec3(-0.034, 0.03, 0.05), Vec3(0, 0, -1)), d.sk, {.cols = 10});
      sweep(d.m("main"), mapped(circle(0, 0, 0.0165, 14), [](double a, double b) { return Vec3(a, -0.084 - 0.0 + b, 0.052); }), 0.0036, d.sk, {.closed = true, .cols = 5});
      for (int i = 0; i < 4; i++) {
        const double a = (i / 4.0) * TAU + 0.4;
        box(d.m("dark"), xf({0.05 * cos(a), 0.05 * sin(a), 0.0872}, {0, 0, a}), {0.05, 0.014, 0.0036}, d.sk);
      }
    },
    .moves = {{"lever", {.about = "the lever beside the handle, thrown to hold", .at = {0.045, 0.055, 0.052}, .turn = V3{0, 0, -65}}}},
  });

  reg({
    .id = "tetherreel",
    .label = "Tether reel",
    .about = "A drum of safety line for outside a hull or on a cliff: hung from the fist by the bar over it, 26 cm to its foot (+Z), a crank at one side and 1.3 m of line off it to a snap hook that swings free (`cordOf(reel).tie(...)` makes it fast). `CarryHung`.",
    .kind = "tool",
    .filed = filed("scifi modern"),
    .channels = {{"main", {.label = "Drum", .color = "#d9862b", .kind = "plastic"}}, {"dark", {.label = "Frame", .color = "#2b2f34", .kind = "metal"}}, {"line", {.label = "Line", .color = "#dfe5e8", .kind = "cloth"}}, {"metal", {.label = "Hook & crank", .color = "#aeb6bc", .kind = "metal"}}},
    .grip = "handle",
    .thick = 0.025,
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double Z = 0.165, R = 0.082;  // the drum's axle along the fist
      rod(d.m("dark"), d.sk, 0.0123 * d.hand, -0.056, 0.056, {.segs = 9});
      for (int s : {-1, 1}) {
        sweep(d.m("dark"), {Vec3(0, s * 0.054, 0), Vec3(0, s * 0.066, 0.012), Vec3(0, s * 0.066, Z), Vec3(0, s * 0.066, 0.262)}, Girth(0.0048, 0.0115), d.sk, {.cols = 5, .caps = true, .up = Vec3(0, 1, 0)});
        sweep(d.m("dark"), {Vec3(-0.062, s * 0.066, 0.258), Vec3(0, s * 0.066, 0.252), Vec3(0.062, s * 0.066, 0.258)}, 0.0058, d.sk, {.cols = 6, .caps = true});
      }
      const ToSink drum = d.part("crank");
      const Mat4 A = xf({0, 0, Z});
      for (int s : {-1, 1}) {
        lathe(drum("main"), {{0, s * 0.053}, {R - 0.014, s * 0.053}, {R, s * 0.05}, {R, s * 0.046}, {0, s * 0.045}}, A, d.sk, {.cols = 22});
        for (int i = 0; i < 5; i++) {
          const double a = (i / 5.0) * TAU;
          lathe(drum("dark"), {{0.0105, 0}, {0, 0.0008}}, along(Vec3(0.05 * cos(a), s * 0.0535, Z + 0.05 * sin(a)), Vec3(0, s, 0)), d.sk, {.cols = 10});
        }
      }
      cyl(drum("dark"), A, 0.026, 0.026, 0.09, d.sk, 12);
      for (int i = 0; i < 9; i++) lathe(drum("line"), {{d.worn >= 2 ? 0.044 : 0.058, -0.0048}, {d.worn >= 2 ? 0.05 : 0.064, 0}, {d.worn >= 2 ? 0.044 : 0.058, 0.0048}}, xf({0, -0.04 + i * 0.01, Z}), d.sk, {.cols = 18});
      cyl(drum("metal"), xf({0, -0.074, Z}), 0.0062, 0.0062, 0.026, d.sk, 8);
      sweep(drum("metal"), {Vec3(0, -0.085, Z), Vec3(0, -0.087, Z + 0.052)}, 0.0052, d.sk, {.cols = 5, .caps = true});
      cyl(drum("dark"), xf({0, -0.106, Z + 0.05}), 0.0085, 0.0085, 0.034, d.sk, 9);
      const ToSink t = d.part("tether");
      const double L = TETHER.length;
      cordTube(t("line"), d.sk, 0.0036, 0, L);
      cyl(t("dark"), xf({0, 0, L - 0.02}, {90 * DEG, 0, 0}), 0.0058, 0.0058, 0.036, d.sk, 8);
      sweep(t("metal"), mapped(circle(0, 0, 1, 18), [&](double a, double b) { return Vec3(0.0155 * a, 0, L + 0.036 + 0.034 * b); }), 0.0038, d.sk, {.closed = true, .cols = 6});
      cyl(t("metal"), xf({0.0155, 0, L + 0.036}, {90 * DEG, 0, 0}), 0.0056, 0.0056, 0.022, d.sk, 8);
    },
    .moves = {{"crank", {.about = "the drum with its crank, wound", .at = {0, 0, 0.165}, .turn = V3{0, 180, 0}}}},
    .cords = {
      {"tether", {.about = "the line off the drum, a snap hook at its end", .at = {0.058, 0.02, 0.21}, .out = {0.3, 0, 1}, .length = TETHER.length, .thick = 0.0036, .points = 18, .weight = 0.5, .stiff = 0.06, .drag = 0.6, .tip = 0.07, .tipThick = 0.012}},
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.264}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "foamgun",
    .label = "Repair foam gun",
    .about = "A gun that shuts a leak: a pistol grip in the fist, a canister of foam lying over it, a hose loop and a flared nozzle 26 cm out (+Z) and 6.5 cm over the fist, where the `drill` has its point, a crust of old foam round it. `Drill` holds it to the crack; `AimPistol`. The foam is the game's.",
    .kind = "tool",
    .filed = filed("scifi modern"),
    .channels = {{"main", {.label = "Body", .color = "#dfe4e6", .kind = "plastic"}}, {"dark", {.label = "Grip & hose", .color = "#26292e", .kind = "rubber"}}, {"tank", {.label = "Canister", .color = "#c8482f", .kind = "metal"}}, {"foam", {.label = "Foam", .color = "#efe3b8", .kind = "felt"}}, {"glow", {.label = "Gauge", .color = "#8dff9a", .kind = "glow"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double Y = 0.065, r = 0.016 * d.hand;
      const Mat4 Z = xf({0, Y, 0}, {90 * DEG, 0, 0});
      sweep(d.m("dark"), {Vec3(0, -0.07, -0.012), Vec3(0, 0, 0), Vec3(0, Y - 0.018, 0.004)}, Girth(r * 0.94, r * 1.16), d.sk, {.cols = 8, .caps = true, .up = Vec3(0, 0, 1)});
      sweep(d.part("trigger")("dark"), {Vec3(0, 0.036, 0.022), Vec3(0, 0.014, 0.029), Vec3(0, -0.006, 0.026)}, Girth(0.0036, 0.0055), d.sk, {.cols = 5, .caps = true, .up = Vec3(0, 0, 1)});
      box(d.m("main"), xf({0, Y - 0.004, 0.036}), {0.04, 0.044, 0.15}, d.sk);
      lathe(d.m("main"), {{0.02, 0.1}, {0.0165, 0.13}, {0.0125, 0.16}, {0.0125, 0.216}, {0.021, 0.25}, {0.0185, 0.25}, {0.0105, 0.218}, {0, 0.216}}, Z, d.sk, {.cols = 14});
      lathe(d.m("dark"), {{0.0145, 0.15}, {0.0175, 0.154}, {0.0175, 0.172}, {0.0145, 0.176}}, Z, d.sk, {.cols = 12});
      // the canister over the back of it, its valve, the hose round to the nozzle
      const Mat4 T = xf({0, Y + 0.052, 0}, {90 * DEG, 0, 0});
      lathe(d.m("tank"), {{0, -0.128}, {0.02, -0.122}, {0.031, -0.104}, {0.032, 0.03}, {0.026, 0.048}, {0.012, 0.056}, {0, 0.056}}, T, d.sk, {.cols = 18});
      lathe(d.m("main"), {{0.0325, -0.05}, {0.0335, -0.048}, {0.0335, -0.022}, {0.0325, -0.02}}, T, d.sk, {.cols = 18});
      cyl(d.m("dark"), xf({0, Y + 0.052, 0.066}, {90 * DEG, 0, 0}), 0.0085, 0.0085, 0.022, d.sk, 9);
      sweep(d.m("dark"), {Vec3(0, Y + 0.052, 0.074), Vec3(0.004, Y + 0.056, 0.104), Vec3(0.008, Y + 0.036, 0.132), Vec3(0.006, Y + 0.016, 0.15)}, 0.0052, d.sk, {.cols = 6});
      for (double z : {-0.07, 0.012}) box(d.m("dark"), xf({0, Y + 0.026, z}), {0.046, 0.03, 0.012}, d.sk);
      lathe(d.m("glow"), {{0.0095, 0}, {0, 0.0012}}, along(Vec3(0, Y + 0.0, -0.0392), Vec3(0, 0.1, -1)), d.sk, {.cols = 12});
      for (int i = 0; i < (d.worn >= 2 ? 8 : 4); i++) {
        const double a = i * 2.3;
        ball(d.m("foam"), xf({0.0185 * cos(a), Y + 0.0185 * sin(a), 0.243 + 0.004 * sin(i)}) * sized(0.0062 + 0.0022 * (i % 3)), d.sk, {.rows = 5, .cols = 7});
      }
    },
    .moves = {{"trigger", {.about = "the trigger, drawn", .at = {0, 0.03, 0.024}, .turn = V3{18, 0, 0}}}},
    .spots = [](const SpotsFor&) -> Spots { return {{"tip", {0, 0.065, 0.26}}, {"muzzle", {0, 0.065, 0.255}}}; },
  });

  reg({
    .id = "creditchit",
    .label = "Credit chit",
    .about = "Money of the ages after ours: a clear wafer with cut corners in a metal rim, a sum alight in it (`creditchit_glow`), between thumb and forefinger by one end as the `keycard` is. `Swipe`, `Give`, `Take`, `ShowPapers`.",
    .kind = "token",
    .filed = filed("scifi"),
    .channels = {{"main", {.label = "Wafer", .color = "#3c4f66", .kind = "glass"}}, {"trim", {.label = "Rim", .color = "#d0a548", .kind = "metal"}}, {"glow", {.label = "Sum", .color = "#7fe6ff", .kind = "glow"}}},
    .grip = "item",
    .pinch = true,
    .build = [](const PropDraw& d) {
      const Mat4 at = xf({0, 0.018, 0.012}, {0, 90 * DEG, 0});
      const double hw = 0.034, hh = 0.02, c = 0.0085;  // in the plane of Y and Z; its length along Z
      const Line o{{-hw + c, -hh}, {hw - c, -hh}, {hw, -hh + c}, {hw, hh - (d.worn >= 3 ? 0.018 : c)}, {hw - (d.worn >= 3 ? 0.018 : c), hh}, {-hw + c, hh}, {-hw, hh - c}, {-hw, -hh + c}};
      cut(d.m("main"), d.sk, o, 0.0022, {.m = at});
      sweep(d.m("trim"), through(at, xy(o)), 0.00165, d.sk, {.closed = true, .cols = 5});
      for (int s : {-1, 1}) {
        const auto on = [&](double x, double y) { return at * xf({x, y, s * 0.0013}); };
        for (int i = 0; i < 4; i++) box(d.m("glow"), on(-0.0065 + i * 0.0092, 0.004), {i % 2 ? 0.0056 : 0.0022, 0.0105, 0.0005}, d.sk);
        box(d.m("glow"), on(0.004, -0.009), {0.036, 0.0016, 0.0005}, d.sk);
        lathe(d.m("trim"), {{0.0058, 0}, {0.0036, 0.0006}, {0, 0.0006}}, along(Vec3(-0.0215, 0, s * 0.0011).applyMatrix4(at), Vec3(s, 0, 0)), d.sk, {.cols = 6});
      }
    },
  });

  reg({
    .id = "stim",
    .label = "Stim",
    .about = "A single dose for a soldier: a stubby pen in the fist, a cap under the thumb, a window with the dose alight in it (`stim_glow`, gone once it has been used) and a broad nose 12 cm out past the thumb, where the `syringe` has its point. `Inject`; `Give`, `Take`.",
    .kind = "tool",
    .filed = filed("scifi wasteland modern"),
    .channels = {{"main", {.label = "Pen", .color = "#3b4650", .kind = "plastic"}}, {"warn", {.label = "Cap & ring", .color = "#d8432f", .kind = "plastic"}}, {"metal", {.label = "Nose", .color = "#b9c1c7", .kind = "metal"}}, {"glow", {.label = "Dose", .color = "#ff9b3d", .kind = "glow"}}},
    .grip = "handle",
    .thick = 0.029,
    .build = [](const PropDraw& d) {
      lathe(d.m("main"), {{0, -0.052}, {0.0125, -0.05}, {0.0145, -0.044}, {0.0145, 0.036}, {0.0135, 0.04}}, FLAT, d.sk, {.cols = 12});
      lathe(d.m("warn"), {{0.0146, -0.0525}, {0.0156, -0.05}, {0.0156, -0.038}, {0.0146, -0.036}}, FLAT, d.sk, {.cols = 12});
      for (int i = 0; i < 4; i++) rod(d.m("main"), d.sk, 0.0154, -0.024 + i * 0.013, -0.018 + i * 0.013, {.segs = 12});
      if (d.worn < 2) rod(d.m("glow"), d.sk, 0.0112, 0.04, 0.074, {.segs = 12});
      for (int i = 0; i < 4; i++) {
        const double a = (i + 0.5) * 90 * DEG;
        box(d.m("metal"), xf({0.0118 * cos(a), 0.057, 0.0118 * sin(a)}, {0, -a, 0}), {0.0036, 0.036, 0.0052}, d.sk);
      }
      lathe(d.m("warn"), {{0.0112, 0.073}, {0.0152, 0.075}, {0.0152, 0.083}, {0.0112, 0.085}}, FLAT, d.sk, {.cols = 12});
      lathe(d.m("metal"), {{0.0112, 0.084}, {0.0098, 0.1}, {0.0125, 0.106}, {0.0125, 0.117}, {0.0105, 0.12}, {0, 0.1195}}, FLAT, d.sk, {.cols = 12});
    },
  });

  reg({
    .id = "artefact",
    .label = "Alien artefact",
    .about = "A thing nobody made: an eight-cornered body of dark stone 11 cm high with bright channels cut into it, a light in them (`artefact_glow`) and a loose ring that has no business to stay where it is, on the open hand (the ring is a part of it: it turns). `HoldItem`, `Scry`; `Give`, `Take`.",
    .kind = "token",
    .filed = filed("scifi | horror"),
    .channels = {{"main", {.label = "Stone", .color = "#2d3340", .kind = "plastic"}}, {"trim", {.label = "Ring", .color = "#8c7ab8", .kind = "metal"}}, {"glow", {.label = "Channels", .color = "#b07bff", .kind = "glow"}}},
    .grip = "item",
    .wide = true,
    .build = [](const PropDraw& d) {
      const double C = 0.059, R = 0.041, H = 0.056;
      const Mat4 o = onPalm() * xf({0, 0, C}) * xf({0, 0, 0}, {90 * DEG, 0, 0});  // up out of the palm
      const auto q = [&](double k, double y, double r) { return Vec3(r * cos(k * 90 * DEG + 45 * DEG), y, r * sin(k * 90 * DEG + 45 * DEG)).applyMatrix4(o); };
      lathe(d.m("main"), {{0, -H}, {0.012, -H * 0.86}, {R * 0.93, -0.008}, {R, 0}, {R * 0.93, 0.008}, {0.012, H * 0.86}, {0, d.worn >= 3 ? H * 0.88 : H}}, o, d.sk, {.cols = 4});
      // the channels: along its edges and across its faces
      for (int k = 0; k < 4; k++) {
        for (int s : {-1, 1}) {
          sweep(d.m("glow"), {q(k, s * 0.0075, R * 0.945), q(k, s * H * 0.85, 0.0126)}, 0.0014, d.sk, {.cols = 4});
          const Vec3 a = q(k + 0.5, s * 0.012, R * 0.585), b = q(k + 0.5, s * H * 0.55, R * 0.3);
          sweep(d.m("glow"), {a, a.clone().lerp(b, 0.5), b}, 0.0011, d.sk, {.cols = 4});
        }
        sweep(d.m("glow"), {q(k, 0, R * 1.003), q(k + 1, 0, R * 1.003)}, 0.0012, d.sk, {.cols = 4});
      }
      const ToSink g = d.part("ring");
      sweep(g("trim"), mapped(circle(0, 0, 1, 30), [&](double a, double b) { return Vec3(0.0535 * a, 0.012 * b, 0.0535 * b).applyMatrix4(o); }), Girth(0.0021, 0.0046), d.sk, {.closed = true, .cols = 5});
      for (int i = 0; i < 6; i++) {
        const double a = (i / 6.0) * TAU;
        ball(g("glow"), xf(Vec3(0.0535 * cos(a), 0.012 * sin(a), 0.0535 * sin(a)).applyMatrix4(o).toArray()) * sized(0.0034), d.sk, {.rows = 5, .cols = 7});
      }
    },
    .moves = {{"ring", {.about = "the ring round it, half a turn about the way the palm faces", .at = {0.062, 0, 0.03}, .turn = V3{180, 0, 0}}}},
  });

  reg({
    .id = "containmentjar",
    .label = "Containment jar",
    .about = "A jar for what must not get out: thick glass between two steel caps with three bolts and a lock, something alight and restless in it (`containmentjar_glow`: hide it for an empty one), hung from the fist by the bar over its lid, 33 cm to its foot (+Z). `CarryHung`.",
    .kind = "vessel",
    .filed = filed("scifi wasteland | horror"),
    .channels = {{"main", {.label = "Caps", .color = "#5b656e", .kind = "metal"}}, {"dark", {.label = "Bar & lock", .color = "#22262a", .kind = "rubber"}}, {"glass", {.label = "Glass", .color = "#cfe4e6", .kind = "glass", .opacity = 0.34}}, {"warn", {.label = "Warning", .color = "#e0a52a", .kind = "plastic"}}, {"glow", {.label = "What is in it", .color = "#9dff5a", .kind = "glow"}}},
    .grip = "handle",
    .thick = 0.025,
    .hangs = true,
    .build = [](const PropDraw& d) {
      const Mat4 at = under(0.33);
      const Put put{at};
      const auto up = [&](double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(at); };
      const double R = 0.066;
      cyl(d.m("dark"), xf({0, 0, 0}), 0.0122 * d.hand, 0.0122 * d.hand, 0.1, d.sk, 9);
      for (int s : {-1, 1}) sweep(d.m("main"), {up(0, 0.33, s * 0.05), up(0, 0.324, s * 0.058), up(0, 0.262, s * 0.052)}, 0.0062, d.sk, {.cols = 6});
      lathe(d.m("main"), {{0, 0}, {R + 0.012, 0}, {R + 0.014, 0.004}, {R + 0.014, 0.034}, {R + 0.004, 0.042}, {0, 0.042}}, at, d.sk, {.cols = 24});
      lathe(d.m("main"), {{0, 0.212}, {R + 0.004, 0.212}, {R + 0.014, 0.22}, {R + 0.014, 0.244}, {R, 0.258}, {0.03, 0.266}, {0, 0.266}}, at, d.sk, {.cols = 24});
      lathe(d.m("glass"), {{R, 0.04}, {R, 0.214}}, at, d.sk, {.cols = 24});
      for (int i = 0; i < 3; i++) {
        const double a = i * 120 * DEG + 30 * DEG;
        cyl(d.m("main"), put({(R + 0.0075) * cos(a), 0.127, (R + 0.0075) * sin(a)}), 0.0046, 0.0046, 0.18, d.sk, 7);
      }
      for (int i = 0; i < 14; i++) {
        const double a = (i / 14.0) * TAU;
        box(d.m(i % 2 ? "warn" : "dark"), put({(R + 0.0146) * cos(a), 0.019, (R + 0.0146) * sin(a)}, {0, -a, 0}), {0.0018, 0.018, 0.0345}, d.sk);
      }
      box(d.m("dark"), put({-R - 0.0165, 0.232, 0}), {0.012, 0.03, 0.036}, d.sk);
      if (d.worn < 2) box(d.m("glow"), put({-R - 0.0232, 0.236, 0}), {0.0016, 0.006, 0.018}, d.sk);
      // a knot of light with feelers that try the glass
      ball(d.m("glow"), at * xf({0.004, 0.122, 0}, {0, 0, 0}, {0.021, 0.026, 0.021}), d.sk, {.rows = 8, .cols = 12});
      for (int i = 0; i < 7; i++) {
        const double a = i * 0.9 + 0.2, h = 0.122 + 0.055 * sin(i * 2.2), e = R - 0.006;
        sweep(d.m("glow"), {up(0.01 * cos(a), 0.122, 0.01 * sin(a)), up(0.03 * cos(a + 0.35), (h + 0.122) / 2 + 0.012, 0.03 * sin(a + 0.35)), up(e * 0.86 * cos(a + 0.1), h, e * 0.86 * sin(a + 0.1)), up(e * cos(a - 0.25), h + 0.016, e * sin(a - 0.25))}, [](double f) { return 0.0062 - 0.0042 * f; }, d.sk, {.cols = 6, .caps = true});
      }
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.33}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "plantflag",
    .label = "Planting flag",
    .about = "A flag to claim a new shore or a new world with: a light metal pole 2.1 m long with an iron point 1.2 m under the fist (-Y), a cloth 78 by 46 cm held out by a rod along its top (+Z), so that it stands where there is no wind. `PlantFlag` drives it into the ground; `BearStandard`, `HoldTorch`.",
    .kind = "token",
    .filed = filed("sail-modern scifi | fantasy"),
    .channels = {{"main", {.label = "Pole", .color = "#cfd5d9", .kind = "metal"}}, {"cloth", {.label = "Cloth", .color = "#2f5f9a", .kind = "cloth"}}, {"band", {.label = "Band", .color = "#e9e4d4", .kind = "cloth"}}, {"trim", {.label = "Knob & point", .color = "#c9a03c", .kind = "metal"}}},
    .grip = "handle",
    .thick = 0.025,
    .build = [](const PropDraw& d) {
      const double P = -PLANTFLAG.point, top = 0.88, W = 0.78, H = 0.46;
      rod(d.m("main"), d.sk, 0.0122, P + 0.12, top, {.segs = 9});
      lathe(d.m("trim"), {{0, P}, {0.0125, P + 0.1}, {0.0165, P + 0.12}, {0.0122, P + 0.135}}, FLAT, d.sk, {.cols = 8});
      ball(d.m("trim"), xf({0, top + 0.012, 0}) * sized(0.021), d.sk, {.rows = 8, .cols = 12});
      cyl(d.m("main"), xf({0, top - 0.028, W / 2 + 0.01}, {90 * DEG, 0, 0}), 0.0048, 0.0048, W + 0.02, d.sk, 7);
      ball(d.m("trim"), xf({0, top - 0.028, W + 0.022}) * sized(0.0085), d.sk, {.rows = 5, .cols = 8});
      // the cloth hangs from the rod in upright folds, wider to the free end; three strips, the middle one of the second colour
      const int cols = 24;
      const auto strip = [&](Sink& sink, double y0, double y1, double z1) {
        sweep(sink, points(cols + 1, [&](int i) { const double f = double(i) / cols, z = 0.016 + f * (z1 - 0.016); return Vec3((0.004 + 0.016 * f) * sin(f * 15 + 0.4), (y0 + y1) / 2, z); }), Girth(0.0016, (y0 - y1) / 2), d.sk, {.cols = 4, .caps = true, .up = Vec3(1, 0, 0)});
      };
      const double a = top - 0.03;
      strip(d.m("cloth"), a, a - H * 0.36, W);
      strip(d.m("band"), a - H * 0.36, a - H * 0.64, d.worn >= 3 ? W * 0.86 : W);
      strip(d.m("cloth"), a - H * 0.64, a - H, d.worn >= 2 ? W * (d.worn >= 3 ? 0.62 : 0.93) : W);
      for (double y : {a - 0.03, a - H + 0.03}) rod(d.m("trim"), d.sk, 0.0152, y - 0.008, y + 0.008);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, -PLANTFLAG.point + 0.24, 0}}, {"other", {0, PLANTFLAG.other, 0}}}; },
  });

  reg({
    .id = "probe",
    .label = "Survey probe",
    .about = "An instrument that is left behind: a grip over three folded feet, a drum with lit slots (`probe_glow`), a dish and a whip aerial, 38 cm in all, held as the `beacon` is and stood on the ground by its grip. `SetBeacon`, `HoldTorch`; `Give`.",
    .kind = "device",
    .filed = filed("scifi modern"),
    .channels = {{"main", {.label = "Drum", .color = "#d6dade", .kind = "metal"}}, {"dark", {.label = "Grip & feet", .color = "#30353a", .kind = "rubber"}}, {"trim", {.label = "Dish & aerial", .color = "#c9a03c", .kind = "metal"}}, {"glow", {.label = "Lights", .color = "#58e0c8", .kind = "glow"}}},
    .grip = "handle",
    .thick = 0.029,
    .build = [](const PropDraw& d) {
      rod(d.m("dark"), d.sk, 0.0138 * d.hand, -0.062, 0.06, {.segs = 9});
      for (double y : {-0.036, -0.012, 0.012, 0.036}) rod(d.m("dark"), d.sk, 0.0138 * d.hand + 0.0014, y - 0.003, y + 0.003, {.segs = 9});
      lathe(d.m("main"), {{0, -0.06}, {0.014, -0.06}, {0.021, -0.066}, {0.021, -0.074}, {0, -0.076}}, FLAT, d.sk, {.cols = 12});
      for (int i = 0; i < (d.worn >= 3 ? 2 : 3); i++) {
        const double a = i * 120 * DEG + 90 * DEG, c = cos(a), s = sin(a);
        sweep(d.m("dark"), {Vec3(0.016 * c, -0.068, 0.016 * s), Vec3(0.04 * c, -0.071, 0.04 * s), Vec3(0.056 * c, -0.086, 0.056 * s)}, [](double f) { return Girth(0.0042, 0.0072 - 0.002 * f); }, d.sk, {.cols = 5, .caps = true});
        ball(d.m("dark"), xf({0.057 * c, -0.084, 0.057 * s}, {0, 0, 0}, {0.009, 0.005, 0.009}), d.sk, {.rows = 5, .cols = 8});
      }
      lathe(d.m("main"), {{0.0135, 0.056}, {0.03, 0.066}, {0.035, 0.074}, {0.035, 0.128}, {0.03, 0.138}, {0, 0.142}}, FLAT, d.sk, {.cols = 18});
      for (int i = 0; i < 6; i++) {
        const double a = (i / 6.0) * TAU;
        box(d.m(d.worn >= 2 && i % 3 == 0 ? "dark" : "glow"), xf({0.0352 * cos(a), 0.1, 0.0352 * sin(a)}, {0, -a, 0}), {0.0022, 0.034, 0.0085}, d.sk);
      }
      const Vec3 way = Vec3(0.35, 0.6, 0.72).normalize(), dish(0.0055, 0.164, 0.012);
      sweep(d.m("main"), {Vec3(0, 0.138, 0), Vec3(0.004, 0.158, 0.008)}, 0.0058, d.sk, {.cols = 7});
      lathe(d.m("trim"), {{0.003, 0.002}, {0.022, 0.008}, {0.038, 0.022}, {0.0395, 0.0215}, {0.023, 0.005}, {0, -0.003}}, along(dish, way), d.sk, {.cols = 18});
      sweep(d.m("trim"), {dish, dish.clone().addScaledVector(way, 0.032)}, 0.0018, d.sk, {.cols = 5});
      ball(d.m("glow"), xf(dish.clone().addScaledVector(way, 0.034).toArray()) * sized(0.0042), d.sk, {.rows = 5, .cols = 7});
      sweep(d.m("trim"), {Vec3(-0.016, 0.137, -0.012), Vec3(-0.017, 0.22, -0.013), Vec3(d.worn >= 3 ? 0.02 : -0.019, 0.3, -0.014)}, [](double f) { return 0.0022 - 0.001 * f; }, d.sk, {.cols = 5, .caps = true});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, -0.088, 0}}, {"up", {0, 1, 0}}}; },
  });

  reg({
    .id = "controlpanel",
    .label = "Control panel",
    .about = "The panel of a ship or a plant, to stand at: a sloping desk 93 cm up at its near edge with keys, a slider (`slider`), lamps and one big button on it, an upright behind that with a screen and a row of switches (`switch1`, `switch2`), its face to whoever works it (-Z). `Console`.",
    .kind = "stand",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Housing", .color = "#59636c", .kind = "metal"}}, {"dark", {.label = "Face & keys", .color = "#22272c", .kind = "plastic"}}, {"trim", {.label = "Edges & knobs", .color = "#c3c9cc", .kind = "metal"}}, {"warn", {.label = "Button", .color = "#c8342a", .kind = "plastic"}}, {"glow", {.label = "Screen & lamps", .color = "#6fe0ff", .kind = "glow"}}},
    .grip = "item",
    .tall = 1.46,
    .build = [](const PropDraw& d) {
      const V2 &N = PANEL.near, &F = PANEL.far, &Q = PANEL.keys, &B = PANEL.button;
      const V3& S = PANEL.slider;
      const V4& W = PANEL.switches;
      const double slope = atan2(F[0] - N[0], F[1] - N[1]);
      const Vec3 nrm(0, cos(slope), -sin(slope));
      // on the slope: x to the left, how far up it, how far off it; and a box laid there
      const auto on = [&](double x, double f, double off = 0) { return Vec3(x, lerp(N[0], F[0], f), lerp(N[1], F[1], f)).addScaledVector(nrm, off); };
      const auto lay = [&](double x, double f, double off = 0) { return xf(on(x, f, off).toArray(), {-slope, 0, 0}); };
      const double HW = 0.5, mid = (N[1] + F[1]) / 2, run = hypot(F[0] - N[0], F[1] - N[1]);
      box(d.m("main"), lay(0, 0.5, -0.022), {HW * 2, 0.04, run + 0.02}, d.sk);
      box(d.m("dark"), lay(0, 0.5, 0), {HW * 2 - 0.05, 0.004, run - 0.02}, d.sk);
      box(d.m("main"), xf({0, 0.45, mid + 0.06}), {HW * 1.6, 0.86, 0.22}, d.sk);
      box(d.m("dark"), xf({0, 0.04, mid + 0.06}), {HW * 1.7, 0.08, 0.26}, d.sk);
      for (int s : {-1, 1}) cut(d.m("main"), d.sk, {{-0.13, 0}, {0.24, 0}, {0.24, 0.5}, {0.17, 0.5}, {-0.17, 0.02}}, 0.022, {.m = xf({s * (HW - 0.011), F[0] - 0.14 - 0.02, mid}) * EDGE});
      sweep(d.m("trim"), {Vec3(-HW, N[0] - 0.012, N[1] - 0.014), Vec3(HW, N[0] - 0.012, N[1] - 0.014)}, 0.013, d.sk, {.cols = 8, .caps = true});
      // the upright, leaning back a little: the screen in the middle and left of it, a row of switches to the right
      const double lean = 8 * DEG, U = F[0] - 0.01;
      const auto up = [&](double x, double y, double off = 0) { return Vec3(x, U + y * cos(lean) + off * sin(lean), F[1] + 0.012 + y * sin(lean) - off * cos(lean)); };
      const auto put = [&](double x, double y, double off = 0) { return xf(up(x, y, off).toArray(), {lean, 0, 0}); };
      box(d.m("main"), put(0, 0.2, -0.032), {HW * 2, 0.4, 0.06}, d.sk);
      box(d.m("dark"), put(0.13, 0.215, 0.002), {0.64, 0.31, 0.012}, d.sk);
      box(d.m("glow"), put(0.13, 0.215, 0.0085), {0.58, 0.25, 0.002}, d.sk);
      // what the screen shows: a frame of bars, a curve and a cross
      for (int i = 0; i < 6; i++) box(d.m("dark"), put(0.36 - i * 0.03, 0.135 + 0.012 * ((i * 5) % 7) / 2, 0.0098), {0.018, 0.03 + 0.012 * ((i * 5) % 7), 0.001}, d.sk);
      sweep(d.m("dark"), points(15, [&](int i) { return up(0.12 - i * 0.017, 0.22 + 0.045 * sin(i * 0.75) * cos(i * 0.21), 0.0102); }), 0.0022, d.sk, {.cols = 4, .caps = true});
      box(d.m("dark"), put(0, 0.29, 0.0098), {0.24, 0.004, 0.001}, d.sk);
      box(d.m("dark"), put(0.32, 0.31, 0.0098), {0.12, 0.012, 0.001}, d.sk);
      // switches: a plate each, a lever, a lamp over it (the last two are only there to be looked at)
      for (int i = 0; i < 4; i++) {
        const double X = i < 2 ? W[0] + i * W[3] : W[0] - (i - 1) * W[3];
        if (abs(X) > HW - 0.04) continue;
        box(d.m("dark"), xf({X, W[1], W[2] + 0.026}, {lean, 0, 0}), {0.04, 0.062, 0.008}, d.sk);
        ball(d.m(d.worn >= 2 && i == 2 ? "dark" : "glow"), xf({X, W[1] + 0.052, W[2] + 0.026}) * sized(0.0075), d.sk, {.rows = 4, .cols = 8});
        const ToSink s = i < 2 ? d.part("switch" + std::to_string(i + 1)) : d.m;
        sweep(s("trim"), {Vec3(X, W[1], W[2] + 0.026), Vec3(X, W[1] + 0.012, W[2] + 0.008), Vec3(X, W[1] + 0.016, W[2] - 0.004)}, [](double f) { return 0.004 + 0.0022 * f; }, d.sk, {.cols = 6, .caps = true});
      }
      // the slot with its marks and the knob in it
      box(d.m("trim"), lay(S[0], (S[1] + S[2]) / 2, 0.002), {0.07, 0.003, run * (S[2] - S[1]) + 0.05}, d.sk);
      box(d.m("dark"), lay(S[0], (S[1] + S[2]) / 2, 0.0036), {0.009, 0.002, run * (S[2] - S[1]) + 0.03}, d.sk);
      for (int i = 0; i <= 5; i++) box(d.m("dark"), lay(S[0] + 0.022, lerp(S[1], S[2], i / 5.0), 0.0036), {0.014, 0.001, 0.0025}, d.sk);
      const ToSink k = d.part("slider");
      box(k("dark"), lay(S[0], S[1], 0.013), {0.034, 0.02, 0.026}, d.sk);
      box(k("trim"), lay(S[0], S[1], 0.0235), {0.036, 0.003, 0.006}, d.sk);
      // three rows of keys and what is lit among them, the button under its ring, a row of lamps along the top
      for (int r = 0; r < 3; r++) for (int i = 0; i < 6; i++) box(d.m((r * 6 + i) % 7 == 3 ? "glow" : "trim"), lay(Q[0] + (i - 2.5) * 0.029, Q[1] + r * 0.085 - 0.04, 0.006), {0.023, 0.009, 0.02}, d.sk);
      const Mat4 button = lay(B[0], B[1]);
      lathe(d.m("trim"), {{0.033, 0}, {0.033, 0.008}, {0.027, 0.011}, {0.026, 0.004}}, button, d.sk, {.cols = 18});
      lathe(d.m("warn"), {{0.024, 0.002}, {0.024, 0.014}, {0.017, 0.02}, {0, 0.0215}}, button, d.sk, {.cols = 16});
      for (int i = 0; i < 6; i++) {
        if (d.worn >= 2 && i % 4 == 1) continue;
        ball(d.m("glow"), lay(-0.36 + i * 0.06, 0.9, 0.003) * sized(0.0075), d.sk, {.rows = 4, .cols = 8});
      }
      for (const auto& [x, f] : Line{{-0.36, 0.3}, {-0.36, 0.55}, {-0.08, 0.45}}) {
        const Mat4 P = lay(x, f);
        lathe(d.m("trim"), {{0.017, 0}, {0.0165, 0.012}, {0.013, 0.016}, {0, 0.0165}}, P, d.sk, {.cols = 12});
        box(d.m("dark"), P * xf({0, 0.0165, 0.007}), {0.003, 0.002, 0.012}, d.sk);
      }
    },
    .moves = {
      {"slider", {.about = "the knob of the slider, pushed up its slot", .at = {PANEL.slider[0], lerp(PANEL.near[0], PANEL.far[0], PANEL.slider[1]), lerp(PANEL.near[1], PANEL.far[1], PANEL.slider[1])}, .slide = V3{0, (PANEL.far[0] - PANEL.near[0]) * (PANEL.slider[2] - PANEL.slider[1]), (PANEL.far[1] - PANEL.near[1]) * (PANEL.slider[2] - PANEL.slider[1])}}},
      {"switch1", {.about = "the first switch of the row, pressed down", .at = {PANEL.switches[0], PANEL.switches[1], PANEL.switches[2] + 0.024}, .turn = V3{-38, 0, 0}}},
      {"switch2", {.about = "the second switch of the row, pressed down", .at = {PANEL.switches[0] + PANEL.switches[3], PANEL.switches[1], PANEL.switches[2] + 0.024}, .turn = V3{-38, 0, 0}}},
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0}}, {"up", {0, 1, 0}}}; },
  });
}
}  // namespace fx
