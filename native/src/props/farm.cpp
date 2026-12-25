#include "farm.h"

#include "cords.h"
#include "field.h"
#include "house.h"

// The rest of a farm and of a hunt: what earth is broken with, what beasts are fed from and driven with, what butter is
// made in, what is set for game and what is brought home of it.

namespace fx::props {
namespace {

/** A line of `n` points, each by its place in it. */
template <class F> List<Vec3> points(int n, F at) {
  List<Vec3> out;
  for (int i = 0; i < n; i++) out.push_back(at(i));
  return out;
}
/** A bail whose ears are `up` over the foot of what it is on, in the frame that hangs in. */
List<Vec3> bailOver(const Mat4& at, double half, double rise, double up) {
  List<Vec3> line = bail(half, rise);
  for (Vec3& q : line) q.add(Vec3(0, up, 0)).applyMatrix4(at);
  return line;
}

/** The garden hose: where its water leaves, and how much hose is behind the fist. (`length`: TypeScript's `long`) */
constexpr struct { V3 rose{0, 0.035, 0.24}; double length = 1.9; } GARDENHOSE;
constexpr double BOLA = 0.66;
/** The spear thrower: from the fist back to its hook, and the dart that lies on it. */
constexpr struct { double hook = -0.46, over = 0.026, dart = 1.65; } ATLATL;

/** A fish hung by the jaw from `top` (the hung frame: up is up), `len` long, turned `yaw` about the vertical and swung out `lean`. */
void hangingFish(const ToSink& m, const Skin& sk, const Mat4& at, const V3& top, double len, double yaw, double lean) {
  const double k = len / 0.34;
  const Mat4 o = at * xf(top, {0, yaw, lean}, {k, k, k}), flat = o * xf({0, 0, 0}, {0, 0, 0}, {0.42, 1, 1});
  const Line body{{0, -0.335}, {0.009, -0.32}, {0.018, -0.27}, {0.034, -0.19}, {0.038, -0.12}, {0.032, -0.055}, {0.018, -0.012}, {0, 0.002}};
  lathe(m("main"), body, flat, sk, {.cols = 8, .arc = V2{0, 180 * DEG}});
  lathe(m("belly"), body, flat, sk, {.cols = 8, .arc = V2{180 * DEG, 360 * DEG}});
  cut(m("fin"), sk, {{0, -0.31}, {0.045, -0.4}, {0.012, -0.382}, {0, -0.39}, {-0.012, -0.382}, {-0.045, -0.4}}, 0.004, {.m = o * EDGE});
  cut(m("fin"), sk, {{0.03, -0.09}, {0.06, -0.12}, {0.056, -0.17}, {0.033, -0.19}}, 0.003, {.m = o * EDGE});
  for (int s : {-1, 1}) ball(m("eye"), o * xf({s * 0.0105, -0.034, 0.007}, {0, 0, 0}, {0.003, 0.006, 0.006}), sk, {.rows = 3, .cols = 6});
}

}  // namespace
}  // namespace fx::props

namespace fx {
void bring_props_farm() {
  using namespace props;

  reg({
    .id = "twomansaw",
    .label = "Two-man saw",
    .about = "A cross-cut saw for two, 1.3 m of blade with an upright handle at each end: one handle in the fist, the blade out along the knuckles (+Z), its teeth down (-Y) on a belly that curves. The far handle is another's. `Saw`.",
    .kind = "tool",
    .filed = filed("ancient-machine wasteland"),
    .channels = {{"handle", {.label = "Handles", .color = "#8a6238", .kind = "plastic"}}, {"blade", {.label = "Blade", .color = "#9aa3a8", .kind = "metal"}}, {"trim", {.label = "Bolts", .color = "#4c5258", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double L = 1.3, r = 0.0135 * d.hand;
      for (double z : {0.0, L}) {
        rod(d.m("handle"), d.sk, r, -0.1, 0.13, {.z = z, .r1 = r * 0.9});
        for (double y : {-0.1, 0.13}) ball(d.m("handle"), xf({0, y, z}, {0, 0, 0}, {r * 1.1, r * 0.7, r * 1.1}), d.sk, {.rows = 4, .cols = 8});
      }
      // the blade: a straight back, a belly with teeth in fours and a gap between them (some broken out of an old one)
      const int n = 44;
      const auto belly = [](double f) { return -0.055 - 0.055 * sin(PI * f); };
      Line outline;
      for (int i = 0; i <= n; i++) {
        const double f = double(i) / n, z = lerp(0.03, L - 0.03, f);
        outline.push_back({z, belly(f) + (i % 2 ? -0.013 : i % 8 == 0 ? 0.012 : 0) * (d.worn >= 2 && i % 11 == 3 ? 0 : 1)});
      }
      for (const V2& p : Line{{L - 0.03, -0.008}, {L * 0.5, -0.02}, {0.03, -0.008}}) outline.push_back(p);
      cut(d.m("blade"), d.sk, outline, 0.0022, {.m = EDGE});
      for (double z : {0.022, L - 0.022}) for (double y : {-0.045, -0.018}) cyl(d.m("trim"), xf({0, y, z}, {0, 0, 90 * DEG}), 0.006, 0.006, 0.03 * d.hand, d.sk, 6);
    },
  });

  reg({
    .id = "billhook",
    .label = "Billhook",
    .about = "A hedger's bill: a wooden handle and a broad blade that ends in a beak, 31 cm out past the thumb, its edge and the point of the beak to +Z. `Slash`, `Attack`; `Prune` cuts back a hedge with it.",
    .kind = "tool",
    .filed = filed("ancient medieval-machine wasteland"),
    .channels = {{"handle", {.label = "Handle", .color = "#7a5230", .kind = "plastic"}}, {"blade", {.label = "Blade", .color = "#5c646b", .kind = "metal"}}, {"edge", {.label = "Edge", .color = "#b4bcc1", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      haft(d.m("handle"), d.sk, 0.0145 * d.hand, -0.085, 0.06, {.swell = 1.18});
      collar(d.m("edge"), d.sk, 0.0155 * d.hand, 0.062, 0.016);
      const double tip = d.worn >= 3 ? 0.285 : 0.3;
      cut(d.m("blade"), d.sk, {{-0.012, 0.066}, {0.012, 0.066}, {0.032, 0.1}, {0.036, 0.19}, {0.042, 0.235}, {0.062, 0.268}, {0.052, tip}, {0.018, 0.312}, {-0.016, 0.292}, {-0.024, 0.22}, {-0.022, 0.12}}, 0.006, {.m = EDGE});
      cut(d.m("edge"), d.sk, {{0.032, 0.1}, {0.036, 0.19}, {0.042, 0.235}, {0.062, 0.268}, {0.082, 0.272}, {0.056, 0.232}, {0.048, 0.19}, {0.043, 0.108}}, 0.0026, {.m = EDGE});
    },
  });

  reg({
    .id = "winnowbasket",
    .label = "Winnowing basket",
    .about = "A broad shallow basket of split cane, 54 cm across, held level by its rim in both fists: the right one has it here, +Y ahead along the rim and +Z up, the middle of it 27 cm to -X and the other hand as far again. The grain in it is a part of its own (part `grain`) that goes up in the air as it is tossed. `Winnow`.",
    .kind = "tool",
    .filed = filed("prehistoric ancient medieval-steam africa southasia eastasia"),
    .channels = {{"main", {.label = "Cane", .color = "#c9a869", .kind = "straw"}}, {"rim", {.label = "Rim", .color = "#8c6a3a", .kind = "straw"}}, {"grain", {.label = "Grain", .color = "#e0c078", .kind = "straw"}}},
    .grip = "handle",
    .thick = 0.026,
    .build = [](const PropDraw& d) {
      const double R = WINNOW.r, D = WINNOW.deep;
      const Mat4 at = xf({-R, 0, 0}, {90 * DEG, 0, 0});
      const auto weave = [](Vec3& q, double a, int i) { q.y += (int(round((a / TAU) * 36)) + i) % 2 ? 0.0022 : -0.0022; };
      lathe(d.m("main"), {{0.02, -D}, {0.12, -D + 0.006}, {0.2, -D + 0.026}, {R - 0.012, -0.012}, {R - 0.016, 0}, {0.19, -D + 0.036}, {0.11, -D + 0.014}, {0.02, -D + 0.008}}, at, d.sk, {.cols = 36, .warp = weave});
      lathe(d.m("main"), {{0, -D}, {0.021, -D}, {0.021, -D + 0.008}, {0, -D + 0.008}}, at, d.sk, {.cols = 8});
      sweep(d.m("rim"), through(at, ring(0, R, 28)), 0.0115, d.sk, {.closed = true, .cols = 6});
      // (the rim's binding, gone in places from an old one)
      for (int i = 0; i < 28; i++) if (d.worn < 2 || i % 5) {
        const double a = (i / 28.0) * TAU;
        ball(d.m("rim"), xf({-R + R * cos(a), R * sin(a), 0}, {0, 0, a}, {0.015, 0.006, 0.015}), d.sk, {.rows = 3, .cols = 6});
      }
      // the grain: a drift of it, and loose corns over that, which is what is seen in the air
      Sink& g = d.part("grain")("grain");
      ball(g, xf({-R - 0.02, 0.01, -D + 0.026}, {0, 0, 0}, {0.135, 0.13, 0.022}), d.sk, {.rows = 6, .cols = 14});
      for (int i = 0; i < 26; i++) {
        const double a = i * 2.4, q = 0.13 * sqrt((i + 0.5) / 26), turn = i;
        ball(g, xf({-R - 0.02 + q * cos(a), 0.01 + q * sin(a), -D + 0.046 - 0.1 * q + 0.004 * (i % 3)}, {turn, turn, 0}, {0.0055, 0.0055, 0.009}), d.sk, {.rows = 3, .cols = 5});
      }
    },
    .moves = {{"grain", {.about = "the grain: in the basket, or tossed 17 cm over it", .at = {-WINNOW.r, 0, 0}, .slide = V3{0.012, -0.015, 0.17}}}},
  });

  reg({
    .id = "diggingstick",
    .label = "Digging stick",
    .about = "A digging stick a metre long, held by the short bar across its top as a `spade` is: the bar in the fist (along Y), the stick out along the knuckles (+Z) to a point hardened in fire, a peg on it for the foot. `Dig`.",
    .kind = "tool",
    .filed = filed("prehistoric ancient americas africa southseas"),
    .channels = {{"main", {.label = "Wood", .color = "#8a6440", .kind = "plastic"}}, {"tip", {.label = "Charred point", .color = "#33291f", .kind = "plastic"}}, {"wrap", {.label = "Lashing", .color = "#b89a68", .kind = "straw"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0145 * d.hand, end = d.worn >= 2 ? 0.96 : 1;
      rod(d.m("main"), d.sk, r, -0.075, 0.075, {.segs = 7});
      sweep(d.m("main"), {Vec3(0, 0, -0.012), Vec3(0.004, 0.003, 0.3), Vec3(-0.004, -0.003, 0.6), Vec3(0, 0, 0.84)}, [&](double f) { return r * (1.08 + 0.2 * f); }, d.sk, {.cols = 8, .caps = true});
      sweep(d.m("tip"), {Vec3(0, 0, 0.835), Vec3(0, 0, 0.92), Vec3(0, 0, end)}, [&](double f) { return Girth(r * 1.3 * (1 - 0.5 * f), r * 1.3 * (1 - 0.92 * f)); }, d.sk, {.cols = 8, .caps = true, .up = Vec3(1, 0, 0)});
      // the peg the foot bears on, lashed to it
      sweep(d.m("main"), {Vec3(0, -0.03, 0.74), Vec3(0, 0.02, 0.735), Vec3(0, 0.1, 0.71)}, r * 0.78, d.sk, {.cols = 7, .caps = true});
      for (int i = 0; i < 5; i++) lathe(d.m("wrap"), {{r * 1.24, -0.005}, {r * 1.42, 0}, {r * 1.24, 0.005}}, xf({0, 0, 0.695 + i * 0.0105}, {90 * DEG, 0, 0}), d.sk, {.cols = 8});
      for (double y : {-0.012, 0.012}) for (int i = 0; i < 2; i++) box(d.m("wrap"), xf({0, y * 0.5, 0.0}, {0, 0, (i ? 1 : -1) * 35 * DEG}), {r * 2.3, 0.009, r * 2.3}, d.sk);
    },
  });

  reg({
    .id = "dibber",
    .label = "Dibber",
    .about = "A planting stick: a short thick peg with an iron point and a crook of a handle, held with its point down out of the bottom of the fist (-Y), 21 cm of it. `Plant` makes the hole and firms the earth with it.",
    .kind = "tool",
    .filed = filed("ancient medieval-modern wasteland"),
    .channels = {{"main", {.label = "Wood", .color = "#9a7448", .kind = "plastic"}}, {"tip", {.label = "Iron point", .color = "#6a7177", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0135 * d.hand;
      // the handle, bent over at the top like a bird's head
      sweep(d.m("main"), {Vec3(0, 0.066, 0.034), Vec3(0, 0.066, 0.012), Vec3(0, 0.052, 0), Vec3(0, 0, 0), Vec3(0, -0.06, 0)}, [&](double f) { return r * (0.95 + 0.25 * f); }, d.sk, {.cols = 8, .caps = true});
      lathe(d.m("main"), {{0, -0.15}, {r * 1.2, -0.15}, {r * 1.36, -0.08}, {r * 1.2, -0.055}, {0, -0.05}}, xf(), d.sk, {.cols = 10});
      lathe(d.m("tip"), {{0, -0.21}, {0.004, -0.205}, {r * 1.2, -0.15}, {r * 1.28, -0.142}, {r * 1.1, -0.138}}, xf(), d.sk, {.cols = 10});
    },
  });

  reg({
    .id = "handfork",
    .label = "Hand fork",
    .about = "A small garden fork: a wooden handle in the fist, a cranked neck and three flat tines 25 cm out past the thumb, hollow to the grip's +Z as the `trowel` is (a tine bent on an old one). `Plant` loosens the earth with it.",
    .kind = "tool",
    .filed = filed("renaissance-modern"),
    .channels = {{"handle", {.label = "Handle", .color = "#7f5a34", .kind = "plastic"}}, {"blade", {.label = "Tines", .color = "#8f979c", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.013 * d.hand;
      rod(d.m("handle"), d.sk, r, -0.07, 0.05, {.r1 = r * 0.85});
      ball(d.m("handle"), xf({0, -0.07, 0}, {0, 0, 0}, {r * 1.15, r * 0.8, r * 1.15}), d.sk, {.rows = 4, .cols = 8});
      collar(d.m("blade"), d.sk, r * 1.02, 0.046, 0.016);
      sweep(d.m("blade"), {Vec3(0, 0.05, 0), Vec3(0, 0.08, 0), Vec3(0, 0.105, -0.016), Vec3(0, 0.13, -0.018)}, 0.005, d.sk, {.cols = 5, .caps = true});
      for (int s : {-1, 0, 1}) {
        const double bent = d.worn >= 2 && s == 1 ? 0.016 : 0;
        sweep(d.m("blade"), {Vec3(0, 0.126, -0.018), Vec3(s * 0.026, 0.14, -0.018), Vec3(s * 0.029, 0.165, -0.015), Vec3(s * 0.029, 0.215, -0.004 + bent * 0.4), Vec3(s * 0.027, 0.25, 0.012 + bent)}, [](double f) { return Girth(0.0062 * (1 - 0.72 * f * f), 0.0028); }, d.sk, {.cols = 5, .caps = true, .up = Vec3(1, 0, 0)});
      }
    },
  });

  reg({
    .id = "splittingmaul",
    .label = "Splitting maul",
    .about = "A long-hafted maul for splitting logs, held near the end of its haft: a head as heavy as a hammer's and as sharp as a blunt axe's, 63 cm out past the thumb, its edge to +Z and its hammer face the other way, for a `wedge`. `Chop`, `Smash`.",
    .kind = "tool",
    .filed = filed("medieval-modern wasteland"),
    .channels = {{"handle", {.label = "Haft", .color = "#a07444", .kind = "plastic"}}, {"head", {.label = "Head", .color = "#454b52", .kind = "metal"}}, {"edge", {.label = "Edge", .color = "#a9b1b7", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      haft(d.m("handle"), d.sk, 0.0155 * d.hand, -0.11, 0.69);
      // a wedge of a head: broad at the haft, straight to the edge; the poll square behind it
      const Mat4 mid = xf({0, 0.63, 0});
      sweep(d.m("head"), through(mid, {Vec3(0, 0, -0.075), Vec3(0, 0, -0.03), Vec3(0, 0, 0.02), Vec3(0, 0, 0.1)}), [](double f) { return Girth(lerp(0.032, 0.009, f < 0.5 ? 0 : (f - 0.5) * 2), 0.036 + 0.006 * f); }, d.sk, {.cols = 4, .caps = true, .up = Vec3(1, 0, 0)});
      cut(d.m("edge"), d.sk, {{0.09, 0.586}, {0.09, 0.674}, {0.126, 0.672}, {0.13, 0.63}, {0.126, 0.588}}, 0.009, {.m = EDGE});
      collar(d.m("edge"), d.sk, 0.017 * d.hand, 0.7, 0.008);
    },
  });

  reg({
    .id = "wedge",
    .label = "Iron wedge",
    .about = "An iron wedge for splitting wood or stone, stood on its edge and held round its middle: its burred head 8 cm over the fist and its edge 13.5 cm under it, across the grip's X. `Chisel` drives it.",
    .kind = "tool",
    .filed = filed("ancient-machine wasteland"),
    .channels = {{"main", {.label = "Iron", .color = "#5a6168", .kind = "metal"}}, {"edge", {.label = "Bright metal", .color = "#a4acb2", .kind = "metal"}}},
    .grip = "handle",
    .thick = FistGirth(0.052, 0.026),
    .build = [](const PropDraw& d) {
      const double hand = d.hand;
      sweep(d.m("main"), {Vec3(0, 0.07, 0), Vec3(0, 0, 0), Vec3(0, -0.12, 0)}, [&](double f) { return Girth(0.026 * hand, 0.019 * hand * (1 - 0.86 * f)); }, d.sk, {.cols = 4, .caps = true, .up = Vec3(1, 0, 0)});
      box(d.m("edge"), xf({0, -0.127, 0}), {0.052 * hand, 0.016, 0.0035}, d.sk);
      // the head it is struck on, spread over its own sides
      lathe(d.m("edge"), {{0, 0.079}, {0.024, 0.078}, {0.032, 0.07}, {0.03, 0.062}, {0.022, 0.06}}, xf({0, 0, 0}, {0, 0, 0}, {hand, 1, 0.76 * hand}), d.sk, {.cols = 10, .warp = [](Vec3& q, double a) {
        q.x *= 1 + 0.07 * sin(a * 5);
        q.z *= 1 + 0.09 * sin(a * 4 + 1);
      }});
    },
  });

  reg({
    .id = "milkingstool",
    .label = "Milking stool",
    .about = "A low stool of a round board on three splayed legs, a hand hole through the board, as high as `tall` says (32 cm where it says nothing). Its foot at the origin, the middle under whoever sits. `Milk`.",
    .kind = "stand",
    .filed = filed("ancient medieval-machine wasteland"),
    .channels = {{"main", {.label = "Wood", .color = "#8f6a3f", .kind = "plastic"}}},
    .grip = "item",
    .tall = 0.32,
    .build = [](const PropDraw& d) {
      const double H = d.tall, T = 0.034;
      const int worn = d.worn;
      lathe(d.m("main"), {{0.02, H - T}, {0.148, H - T}, {0.156, H - T * 0.6}, {0.154, H - 0.006}, {0.145, H}, {0.02, H - 0.004}}, xf(), d.sk, {.cols = 18, .warp = [&](Vec3& q, double a) {
        if (worn >= 3 && abs(a - 1.1) < 0.24 && hypot(q.x, q.z) > 0.1) q.x *= 0.88, q.z *= 0.88;
      }});
      lathe(d.m("main"), {{0.02, H - 0.004}, {0.02, H - T}}, xf(), d.sk, {.cols = 8});
      for (int i = 0; i < 3; i++) {
        const double a = (i / 3.0) * TAU + PI / 2, c = cos(a), s = sin(a);
        sweep(d.m("main"), {Vec3(c * 0.09, H - T + 0.004, s * 0.09), Vec3(c * 0.155, 0, s * 0.155)}, [](double f) { return 0.0185 - 0.004 * f; }, d.sk, {.cols = 8, .caps = true});
      }
    },
  });

  reg({
    .id = "churn",
    .label = "Butter churn",
    .about = "A tall churn of staves that narrows upward, 62 cm to its lid, and the dash that goes up and down through it: a stick with the hands on it, its top 1.0 m up when it is down (part `dash`, 24 cm of way). It stands on the floor with its foot at the origin. `Churn`.",
    .kind = "stand",
    .filed = filed("medieval-machine europe norse africa | wasteland"),
    .channels = {{"main", {.label = "Staves", .color = "#a98553", .kind = "plastic"}}, {"trim", {.label = "Hoops", .color = "#5b6066", .kind = "metal"}}, {"dash", {.label = "Dash", .color = "#7d5a34", .kind = "plastic"}}, {"cream", {.label = "Cream", .color = "#f0e6cc", .kind = "felt"}}},
    .grip = "item",
    .tall = CHURN.lid,
    .build = [](const PropDraw& d) {
      const double H = CHURN.lid, R = CHURN.r, top = 0.098;
      const auto stave = [&](Vec3& q, double a) {
        if (int(round((a / TAU) * 28)) % 2 && hypot(q.x, q.z) > top - 0.01) q.x *= 0.976, q.z *= 0.976;
      };
      lathe(d.m("main"), {{0, 0.012}, {R - 0.004, 0}, {R, 0.03}, {top + 0.004, H - 0.03}, {top, H - 0.004}, {top - 0.014, H - 0.004}}, xf(), d.sk, {.cols = 28, .warp = stave});
      for (const auto& [y, w] : Line{{0.06, 0.02}, {0.24, 0.016}, {0.42, 0.016}, {H - 0.06, 0.018}}) if (d.worn < 3 || y != 0.24) lathe(d.m("trim"), {{lerp(R, top, y / H), y - w / 2}, {lerp(R, top, y / H) + 0.006, y - w / 2}, {lerp(R, top, y / H) + 0.005, y + w / 2}, {lerp(R, top, y / H) - 0.002, y + w / 2}}, xf(), d.sk, {.cols = 28});
      // the lid: a dished board with a collar the stick goes through, cream that has come up round it
      lathe(d.m("main"), {{0.019, H + 0.022}, {0.034, H + 0.022}, {0.038, H + 0.006}, {top - 0.006, H + 0.002}, {top - 0.004, H - 0.014}}, xf(), d.sk, {.cols = 20});
      lathe(d.m("cream"), {{0.018, H + 0.027}, {0.03, H + 0.024}, {0.036, H + 0.01}, {0.05, H + 0.0045}}, xf(), d.sk, {.cols = 14, .warp = [&](Vec3& q, double a) {
        if (!(q.y > H + 0.012)) q.x *= 1 + 0.18 * sin(a * 3), q.z *= 1 + 0.2 * sin(a * 2 + 1);
      }});
      Sink& dash = d.part("dash")("dash");
      const double r = 0.0125 * d.hand;
      rod(dash, d.sk, r, H - 0.26, 1.0, {.r1 = r * 0.92});
      ball(dash, xf({0, 1.0, 0}, {0, 0, 0}, {r * 1.35, r * 1.1, r * 1.35}), d.sk, {.rows = 5, .cols = 8});
    },
    .moves = {{"dash", {.about = "the dash: down in the cream, or drawn up 24 cm", .at = {0, CHURN.lid, 0}, .slide = V3{0, CHURN.way, 0}}}},
  });

  reg({
    .id = "goad",
    .label = "Goad",
    .about = "A drover's goad: a long light stick of 1.75 m with a small iron point, held a third of the way up, the point 1.15 m out past the thumb. `Stab`, `SpearThrust`; in the crook of a hand it is a stick to walk with.",
    .kind = "tool",
    .filed = filed("ancient medieval-steam southasia africa"),
    .channels = {{"handle", {.label = "Stick", .color = "#9b7a4c", .kind = "plastic"}}, {"tip", {.label = "Iron", .color = "#6a7177", .kind = "metal"}}, {"wrap", {.label = "Binding", .color = "#6b3f2a", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0105 * d.hand;
      sweep(d.m("handle"), {Vec3(0, -0.6, 0.006), Vec3(0.004, -0.2, 0), Vec3(0, 0, 0), Vec3(-0.005, 0.5, 0.002), Vec3(0, 1.08, 0)}, [&](double f) { return r * (1.12 - 0.35 * f); }, d.sk, {.cols = 7, .caps = true});
      rod(d.m("wrap"), d.sk, r * 1.16, -0.07, 0.07);
      cyl(d.m("tip"), xf({0, 1.085, 0}), r * 0.62, r * 0.92, 0.05, d.sk, 7);
      cyl(d.m("tip"), xf({0, 1.13, 0}), 0.0008, 0.0035, 0.045, d.sk, 6);
    },
  });

  reg({
    .id = "feedbucket",
    .label = "Feed bucket",
    .about = "A squat rubber bucket of grain and chopped straw for a horse or a cow, hung from the fist by its wire bail: its foot 37 cm from the fist to +Z, 32 cm across. The feed is a mesh of its own (`feedbucket_feed`). `CarryHung`.",
    .kind = "vessel",
    .filed = filed("steam-modern wasteland frontier"),
    .channels = {{"main", {.label = "Rubber", .color = "#3a4a3f", .kind = "rubber"}}, {"trim", {.label = "Wire", .color = "#8d969c", .kind = "metal"}}, {"feed", {.label = "Feed", .color = "#cda45f", .kind = "straw"}}},
    .grip = "handle",
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double H = 0.21, F = 0.37, top = 0.16;
      const Mat4 at = hung(F);
      const int worn = d.worn;
      lathe(d.m("main"), {{0, 0.006}, {0.122, 0}, {0.128, 0.012}, {top - 0.004, H - 0.024}, {top + 0.006, H - 0.02}, {top + 0.006, H}, {top - 0.006, H}, {0.12, 0.03}}, at, d.sk, {.cols = 20, .warp = [&](Vec3& q, double a, int i) {
        if (worn >= 2 && i > 2 && i < 7) q.y -= 0.02 * pow(max(0, cos(a - 1)), 3);
      }});
      for (int s : {-1, 1}) ball(d.m("main"), at * xf({s * (top + 0.008), H - 0.012, 0}, {0, 0, 0}, 0.018), d.sk, {.rows = 4, .cols = 6});
      sweep(d.m("trim"), bailOver(at, top + 0.012, F - H + 0.012, H - 0.012), 0.0036, d.sk, {.cols = 5, .caps = true});
      rod(d.m("main"), d.sk, 0.0125 * d.hand, -0.055, 0.055);
      // the feed, heaped, with straws lying in it
      lathe(d.m("feed"), {{0, H - 0.02}, {0.08, H - 0.034}, {top - 0.014, H - 0.052}}, at, d.sk, {.cols = 14, .warp = [](Vec3& q, double a) { q.y += 0.008 * sin(a * 4); }});
      for (int i = 0; i < 14; i++) {
        const double a = i * 2.4, q = 0.11 * sqrt((i + 1) / 15.0);
        box(d.m("feed"), at * xf({q * cos(a), H - 0.022 - q * 0.14, q * sin(a)}, {0.2 * sin(i), a * 3, 0.24}), {0.052, 0.003, 0.004}, d.sk);
      }
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.37}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "eggbasket",
    .label = "Egg basket",
    .about = "A round basket of wire with a dozen eggs in it on straw, hung from the fist by its wire handle: its foot 33 cm from the fist to +Z, 25 cm across. The eggs are a mesh of their own (`eggbasket_eggs`). `CarryHung`, or in the crook of an elbow, `CarryCrook`.",
    .kind = "vessel",
    .filed = filed("steam-modern europe frontier | wasteland"),
    .channels = {{"main", {.label = "Wire", .color = "#8b9398", .kind = "metal"}}, {"eggs", {.label = "Eggs", .color = "#d9b48c", .kind = "plastic"}}, {"straw", {.label = "Straw", .color = "#d8bd74", .kind = "straw"}}},
    .grip = "handle",
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double F = 0.33, H = 0.15, R = 0.125;
      const Mat4 at = hung(F);
      const auto belly = [&](double f) { return V2{0.055 + (R - 0.055) * sin(min(1, f * 1.5) * PI / 2) - 0.012 * max(0, f - 0.7) * 3, f * H}; };
      for (double f : {0.0, 0.3, 0.62, 1.0}) {
        const auto [r, y] = belly(f);
        sweep(d.m("main"), through(at, ring(y, r, 20)), f == 1 ? 0.0044 : 0.003, d.sk, {.closed = true, .cols = 5});
      }
      for (int i = 0; i < 14; i++) if (d.worn < 3 || i != 4) {
        const double a = (i / 14.0) * TAU;
        List<Vec3> wire;
        for (double f : {0.0, 0.18, 0.4, 0.7, 1.0}) {
          const auto [r, y] = belly(f);
          wire.push_back(Vec3(r * cos(a), y, r * sin(a)).applyMatrix4(at));
        }
        sweep(d.m("main"), wire, 0.0024, d.sk, {.cols = 4, .caps = true});
      }
      sweep(d.m("main"), bailOver(at, belly(1)[0], F - H, H), 0.0042, d.sk, {.cols = 5, .caps = true});
      rod(d.m("main"), d.sk, 0.0085 * d.hand, -0.05, 0.05, {.segs = 7});
      lathe(d.m("straw"), {{0, 0.006}, {0.056, 0.006}, {0.1, 0.05}, {0.09, 0.066}, {0, 0.058}}, at, d.sk, {.cols = 12, .warp = [](Vec3& q, double a) { q.y += 0.006 * sin(a * 5); }});
      // a dozen, in two layers
      for (int i = 0; i < 12; i++) {
        const bool low = i < 8;
        const double a = (i / (low ? 8.0 : 4.0)) * TAU + (low ? 0 : 0.5), r = low ? 0.074 : 0.034;
        ball(d.m("eggs"), at * xf({r * cos(a), low ? 0.078 : 0.104, r * sin(a)}, {0.9 * sin(i * 3), double(i), 1.1}), d.sk, {.rows = 6, .cols = 8, .warp = [](Vec3& q) {
          q.x *= 0.0205;
          q.z *= 0.0205;
          q.y *= q.y > 0 ? 0.03 : 0.024;
        }});
      }
    },
    .spots = [](const SpotsFor& o) -> Spots { return {{"foot", {0, 0, 0.33}}, {"up", {0, 0, -1}}, {"crook", {0, 0, 0.012 + 0.036 * o.body}}}; },
  });

  reg({
    .id = "gardenhose",
    .label = "Garden hose",
    .about = "A garden hose with a watering lance on it: the grip upright in the fist with a trigger before the fingers, the lance ahead of the knuckles (+Z) to a rose 24 cm out, and 1.9 m of hose from under the fist that hangs to the ground and lies there (the cord `hose`). `Water`.",
    .kind = "tool",
    .filed = filed("modern wasteland"),
    .channels = {{"main", {.label = "Hose", .color = "#3f7d46", .kind = "rubber"}}, {"body", {.label = "Lance", .color = "#d18a2a", .kind = "plastic"}}, {"trim", {.label = "Fittings", .color = "#2a2d31", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.014 * d.hand, L = GARDENHOSE.length;
      rod(d.m("body"), d.sk, r, -0.075, 0.045, {.flat = 1.2});
      for (int i = 0; i < 4; i++) rod(d.m("trim"), d.sk, r + 0.0012, -0.05 + i * 0.022, -0.042 + i * 0.022, {.flat = 1.2});
      cyl(d.m("trim"), xf({0, -0.088, 0}), 0.0155, 0.017, 0.03, d.sk, 8);
      // the lance, bent over the fist and out to the rose
      sweep(d.m("body"), {Vec3(0, 0.03, 0), Vec3(0, 0.052, 0.008), Vec3(0, 0.056, 0.05), Vec3(0, 0.048, 0.14), Vec3(0, 0.038, 0.2)}, [](double f) { return 0.0145 - 0.004 * f; }, d.sk, {.cols = 8, .caps = true});
      lathe(d.m("trim"), {{0.01, 0}, {0.026, 0.028}, {0.028, 0.036}, {0.024, 0.04}, {0, 0.041}}, along(Vec3(0, 0.038, 0.2), Vec3(0, -0.1, 1)), d.sk, {.cols = 12});
      // the trigger
      sweep(d.m("trim"), {Vec3(0, 0.038, 0.04), Vec3(0, 0.01, 0.036), Vec3(0, -0.026, 0.044)}, Girth(0.006, 0.0032), d.sk, {.cols = 4, .caps = true, .up = Vec3(1, 0, 0)});
      const ToSink hose = d.part("hose");
      cordTube(hose("main"), d.sk, 0.0098, 0, L, {.step = 0.05, .cols = 7});
      if (d.worn >= 2) cordTube(hose("trim"), d.sk, 0.0112, L * 0.4, L * 0.4 + 0.07, {.step = 0.035, .cols = 7});
    },
    .cords = {{"hose", {.about = "the hose, from under the fist to the ground and along it", .at = {0, -0.102, 0}, .out = {0, -1, 0}, .length = GARDENHOSE.length, .thick = 0.0196, .points = 18, .weight = 1, .stiff = 0.09, .drag = 0.6}}},
    .spots = [](const SpotsFor&) -> Spots { return {{"rose", GARDENHOSE.rose}}; },
  });

  reg({
    .id = "plough",
    .label = "Plough",
    .about = "A plough for one beast or two: a pair of long wooden handles, an iron share and a turned mouldboard behind a coulter, and a beam ahead to a hook the traces go to. It stands in its furrow with the ground under the two handle ends at the origin, whoever ploughs behind it at -Z, the beasts ahead; 92 cm to the hands, or as `tall` says. `Plough`.",
    .kind = "stand",
    .filed = filed("medieval-machine europe frontier | wasteland"),
    .channels = {{"main", {.label = "Wood", .color = "#8a6238", .kind = "plastic"}}, {"metal", {.label = "Iron", .color = "#4b5157", .kind = "metal"}}, {"share", {.label = "Share & mouldboard", .color = "#a3abb0", .kind = "metal"}}, {"earth", {.label = "Earth", .color = "#5a4230", .kind = "felt"}}},
    .grip = "item",
    .tall = PLOUGH.tall,
    .build = [](const PropDraw& d) {
      const double hand = d.hand, k = d.tall / PLOUGH.tall, H = d.tall, A = (PLOUGH.apart / 2) * k, Z = PLOUGH.share * k, L = PLOUGH.length * k, r = 0.0185 * k;
      // the handles: out of the foot of the plough, back and up, and level where the hands are
      for (int s : {-1, 1}) {
        sweep(d.m("main"), {Vec3(s * 0.05 * k, 0.1 * k, Z + 0.06 * k), Vec3(s * 0.11 * k, 0.34 * k, Z - 0.17 * k), Vec3(s * 0.2 * k, 0.66 * k, Z - 0.42 * k), Vec3(s * A * 0.97, H - 0.03 * k, 0.12 * k), Vec3(s * A, H, 0), Vec3(s * A, H - 0.002, -0.09 * k)}, [&](double f) { return Girth(lerp(r * 1.35, 0.0155 * hand, f), lerp(r * 1.1, 0.0155 * hand, f)); }, d.sk, {.cols = 8, .caps = true});
      }
      // a brace between them, and a pair of irons down to the foot
      cyl(d.m("main"), xf({0, 0.52 * k, Z - 0.31 * k}, {0, 0, 90 * DEG}), 0.012 * k, 0.012 * k, 0.32 * k, d.sk, 7);
      // the beam: up out of the foot and ahead, a hook at its end
      sweep(d.m("main"), {Vec3(0, 0.17 * k, Z - 0.1 * k), Vec3(0, 0.36 * k, Z + 0.06 * k), Vec3(0, 0.47 * k, Z + 0.32 * k), Vec3(0, 0.49 * k, Z + 0.7 * k), Vec3(0, 0.47 * k, L)}, [&](double f) { return Girth(0.032 * k, (0.046 - 0.012 * f) * k); }, d.sk, {.cols = 4, .caps = true, .up = Vec3(1, 0, 0)});
      cyl(d.m("metal"), xf({0, 0.47 * k, L - 0.02 * k}, {90 * DEG, 0, 0}), 0.044 * k, 0.044 * k, 0.05 * k, d.sk, 8);
      List<Vec3> hook;
      for (const auto& [z, y] : Line{{0, 0}, {0.05, 0}, {0.085, 0.012}, {0.1, 0.05}, {0.07, 0.075}, {0.04, 0.06}}) hook.push_back(Vec3(0, (0.47 + y - 0.02) * k, L + z * k));
      sweep(d.m("metal"), hook, 0.0085 * k, d.sk, {.cols = 6, .caps = true});
      // the foot (the landside), the share ahead of it, and the mouldboard that turns the slice over to the right
      box(d.m("metal"), xf({0.018 * k, 0.05 * k, Z - 0.1 * k}), {0.03 * k, 0.1 * k, 0.5 * k}, d.sk);
      Line share, knife;
      for (const auto& [x, z] : Line{{0, 0.36}, {0.05, 0.12}, {-0.17, 0.02}, {-0.03, 0}}) share.push_back({x * k, z * k});
      cut(d.m("share"), d.sk, share, 0.014 * k, {.m = xf({0, 0.035 * k, Z}, {90 * DEG, 0, 0})});
      const int rows = 7;
      const auto wing = [&](double u) {
        const double t = (100 - 152 * u) * DEG, x = lerp(0.0, -0.17, pow(u, 1.2)), z = lerp(0.28, -0.24, u), h = 0.12 + 0.04 * u;
        const Vec3 c(x * k, (0.13 + 0.05 * u) * k, Z + z * k), way = Vec3(-cos(t), sin(t), 0.12 * (1 - u)).multiplyScalar(h * k * (0.55 + 0.45 * sin(PI * min(1, 0.25 + u))));
        return std::pair<Vec3, Vec3>{c.clone().sub(way.clone().multiplyScalar(0.9)), c.clone().add(way)};
      };
      sweep(d.m("share"), points(rows + 1, [&](int i) {
        const auto [a, b] = wing(double(i) / rows);
        return a.clone().lerp(b, 0.5);
      }), [&](double f) {
        const auto [a, b] = wing(f);
        return Girth(a.distanceTo(b) / 2, 0.006 * k);
      }, d.sk, {.cols = 4, .caps = true, .up = Vec3(0.35, 1, 0)});
      // the coulter: a knife down out of the beam ahead of the share
      for (const auto& [z, y] : Line{{-0.02, 0.5}, {0.02, 0.5}, {0.028, 0.12}, {0.02, 0.03}, {-0.012, 0.08}}) knife.push_back({(z + 0.4) * k + Z, y * k});
      cut(d.m("metal"), d.sk, knife, 0.012 * k, {.m = EDGE});
      // the earth it goes through, thrown up against the board
      if (d.worn >= 1) for (int i = 0; i < 9; i++) {
        const double turn = i;
        ball(d.m("earth"), xf({(-0.12 - 0.03 * sin(i * 2)) * k, (0.03 + 0.03 * (i % 3)) * k, Z + (0.12 - i * 0.05) * k}, {turn, turn, turn}, {0.03 * k, 0.02 * k, 0.026 * k}), d.sk, {.rows = 3, .cols = 5});
      }
    },
  });

  // ---------------------------------------------------------------- the hunt, the trap line and the water

  reg({
    .id = "creel",
    .label = "Creel",
    .about = "An angler's creel: a wicker basket with one flat side, a lid with a hole to drop a fish through and a strap, hung from the fist by the strap: its foot 40 cm from the fist to +Z, 30 cm long. `CarryHung`.",
    .kind = "vessel",
    .filed = filed("renaissance-modern"),
    .channels = {{"main", {.label = "Wicker", .color = "#b58d53", .kind = "straw"}}, {"strap", {.label = "Strap", .color = "#6b442a", .kind = "leather"}}, {"metal", {.label = "Buckle", .color = "#b59a4e", .kind = "metal"}}},
    .grip = "handle",
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double F = 0.4, H = 0.19, W = 0.15;
      const Mat4 at = hung(F);
      // round ahead, flat behind, bellied
      const auto shape = [](Vec3& q, double a, int i) {
        q.z = q.z * 0.72;
        if (q.z < -0.03) q.z = -0.03 - (q.z + 0.03) * -0.12;
        q.y += (int(round((a / TAU) * 32)) + i) % 2 ? 0.0016 : -0.0016;
      };
      lathe(d.m("main"), {{0, 0.003}, {W * 0.84, 0}, {W * 0.95, 0.03}, {W, 0.08}, {W * 0.95, 0.14}, {W * 0.86, H - 0.012}}, at, d.sk, {.cols = 32, .warp = shape});
      lathe(d.m("main"), {{W * 0.9, H - 0.012}, {W * 0.92, H}, {W * 0.84, H + 0.008}, {0.036, H + 0.014}, {0.03, H + 0.006}}, at, d.sk, {.cols = 32, .warp = shape});
      for (double y : {0.012, H - 0.014}) lathe(d.m("strap"), {{W * 0.9, y - 0.006}, {W * (y < 0.1 ? 0.935 : 0.915), y}, {W * 0.88, y + 0.006}}, at, d.sk, {.cols = 32, .warp = [](Vec3& q) {
        q.z *= 0.73;
        if (q.z < -0.032) q.z = -0.032;
      }});
      box(d.m("strap"), at * xf({0, H * 0.62, W * 0.715}), {0.022, 0.14, 0.005}, d.sk);
      box(d.m("metal"), at * xf({0, H * 0.5, W * 0.722}), {0.03, 0.02, 0.004}, d.sk);
      // the strap from side to side through the fist
      sweep(d.m("strap"), through(at, xy({{-W * 0.9, H - 0.05}, {-W * 0.94, H - 0.01}, {-0.09, 0.3}, {-0.03, F - 0.006}, {0, F}, {0.03, F - 0.006}, {0.09, 0.3}, {W * 0.94, H - 0.01}, {W * 0.9, H - 0.05}})), Girth(0.013 * d.hand, 0.003), d.sk, {.cols = 4, .caps = true, .up = Vec3(0, 1, 0)});
      if (d.worn >= 2) box(d.m("main"), at * xf({0.06, 0.1, W * 0.7}, {0, 0, 0.5}), {0.05, 0.003, 0.02}, d.sk);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.4}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "fishstring",
    .label = "String of fish",
    .about = "Three fresh fish on a loop of cord through their gills, hung from the fist by a stick across the top of it: the longest tail 62 cm from the fist to +Z. `CarryHung`; `RaiseLantern` holds the catch up.",
    .kind = "food",
    .channels = {{"main", {.label = "Backs", .color = "#5f7a86", .kind = "plastic"}}, {"belly", {.label = "Bellies", .color = "#cfd6d4", .kind = "metal"}}, {"fin", {.label = "Fins", .color = "#3f5560", .kind = "plastic"}}, {"eye", {.label = "Eyes", .color = "#17181a", .kind = "glass"}}, {"cord", {.label = "Cord", .color = "#b89a68", .kind = "straw"}}, {"stick", {.label = "Stick", .color = "#7d5a36", .kind = "plastic"}}},
    .grip = "handle",
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double F = 0.62;
      const Mat4 at = hung(F);
      rod(d.m("stick"), d.sk, 0.0095 * d.hand, -0.07, 0.075, {.segs = 7});
      sweep(d.m("cord"), through(at, xy({{-0.012, F}, {-0.02, 0.5}, {-0.028, 0.36}, {0, 0.325}, {0.028, 0.36}, {0.02, 0.5}, {0.012, F}})), 0.0028, d.sk, {.cols = 5, .caps = true});
      hangingFish(d.m, d.sk, at, {0, 0.345, 0.01}, 0.3, 0.2, 0);
      hangingFish(d.m, d.sk, at, {0.022, 0.365, -0.018}, 0.25, 1.1, 0.13);
      hangingFish(d.m, d.sk, at, {-0.022, 0.37, 0.0}, 0.27, -0.8, -0.13);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.62}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "snare",
    .label = "Snare",
    .about = "A wire snare on its peg, on the open hand: a running loop 13 cm across, a twist of wire and a notched peg with its cord wound on it. Handed over with `Give` and `Take`.",
    .kind = "tool",
    .filed = filed("prehistoric ancient medieval-modern wasteland"),
    .channels = {{"wire", {.label = "Wire", .color = "#a9813f", .kind = "metal"}}, {"main", {.label = "Peg", .color = "#8d6b42", .kind = "plastic"}}, {"cord", {.label = "Cord", .color = "#b89a68", .kind = "straw"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 o = onPalm();
      const auto p = [&](double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(o); };
      sweep(d.m("wire"), points(18, [&](int i) { const double a = (i / 18.0) * TAU; return p(0.012 + 0.066 * cos(a), 0.035 + 0.058 * sin(a), 0.004 + 0.006 * sin(a * 2 + 1)); }), 0.0016, d.sk, {.closed = true, .cols = 4});
      sweep(d.m("wire"), {p(0.012, -0.022, 0.006), p(0.004, -0.04, 0.008), p(-0.012, -0.052, 0.01)}, 0.0026, d.sk, {.cols = 5, .caps = true});
      sweep(d.m("main"), {p(-0.06, -0.066, 0.01), p(0.0, -0.045, 0.012), p(0.066, -0.022, 0.012)}, [](double f) { return (f < 0.15 ? 0.007 : 0.009) * (1 - 0.5 * max(0, f - 0.7) * 3); }, d.sk, {.cols = 6, .caps = true});
      for (int i = 0; i < 6; i++) {
        const double f = 0.24 + i * 0.05;
        lathe(d.m("cord"), {{0.0085, -0.0032}, {0.0118, 0}, {0.0085, 0.0032}}, along(p(-0.06 + 0.126 * f, -0.066 + 0.044 * f, 0.011), p(0.066, -0.022, 0.012).sub(p(-0.06, -0.066, 0.01)).normalize()), d.sk, {.cols = 8});
      }
    },
  });

  reg({
    .id = "jawtrap",
    .label = "Jaw trap",
    .about = "A steel trap with two toothed jaws, a spring at each end, a plate in the middle and a chain to a stake: it stands on the ground, the jaws hinged along X. They stand shut (parts `near` and `far`, each laid down flat at the end of its way: near to -Z, far to +Z). `SetTrap`.",
    .kind = "stand",
    .filed = filed("renaissance-machine frontier | wasteland"),
    .channels = {{"main", {.label = "Iron", .color = "#4a4540", .kind = "metal"}}, {"teeth", {.label = "Teeth", .color = "#8a8f93", .kind = "metal"}}, {"rust", {.label = "Plate", .color = "#7a4a2e", .kind = "metal"}}},
    .grip = "item",
    .tall = 0.17,
    .build = [](const PropDraw& d) {
      const double W = JAWTRAP.half, R = JAWTRAP.reach, Y = JAWTRAP.y;
      // the base: a cross of bars, a ring under the plate, a leaf spring to each side
      box(d.m("main"), xf({0, 0.008, 0}), {0.56, 0.01, 0.026}, d.sk);
      box(d.m("main"), xf({0, 0.008, 0}), {0.022, 0.009, 0.3}, d.sk);
      for (int s : {-1, 1}) {
        sweep(d.m("main"), {Vec3(s * 0.27, 0.014, 0), Vec3(s * 0.31, 0.03, 0), Vec3(s * 0.27, 0.046, 0), Vec3(s * (W + 0.012), 0.05, 0)}, Girth(0.016, 0.0036), d.sk, {.cols = 4, .caps = true, .up = Vec3(0, 0, 1)});
        box(d.m("main"), xf({s * (W + 0.006), Y, 0}), {0.012, 0.04, 0.03}, d.sk);
      }
      lathe(d.m("rust"), {{0, 0.03}, {0.036, 0.03}, {0.04, 0.026}, {0.036, 0.022}, {0, 0.022}}, xf(), d.sk, {.cols = 12});
      cyl(d.m("main"), xf({0, 0.016, 0}), 0.006, 0.006, 0.014, d.sk, 6);
      // the chain and the stake
      for (int i = 0; i < 9; i++) {
        const double a = i * 0.5;
        lathe(d.m("main"), {{0.008, -0.0028}, {0.0112, 0}, {0.008, 0.0028}, {0.0054, 0}, {0.008, -0.0028}}, xf({0.33 + i * 0.022, 0.008, 0.02 + 0.03 * sin(a)}, {i % 2 ? 90 * DEG : 0, 0.5 * cos(a), 0}, {1.5, 1, 1}), d.sk, {.cols = 8});
      }
      sweep(d.m("main"), {Vec3(0.54, 0.13, 0.03), Vec3(0.54, 0.0, 0.03)}, [](double f) { return 0.01 * (1 - 0.3 * f); }, d.sk, {.cols = 6, .caps = true});
      ball(d.m("main"), xf({0.54, 0.13, 0.03}, {0, 0, 0}, {0.016, 0.008, 0.016}), d.sk, {.rows = 4, .cols = 8});
      // the jaws, shut: each half a hoop, the teeth of the one between the other's
      for (int s : {-1, 1}) {
        const ToSink j = d.part(s < 0 ? "near" : "far");
        const double z = s * 0.006;
        sweep(j("main"), points(13, [&](int i) { const double a = PI * (i / 12.0); return Vec3(W * cos(a), Y + R * pow(max(0, sin(a)), 0.72), z); }), Girth(0.0055, 0.0085), d.sk, {.cols = 4, .caps = true, .up = Vec3(0, 0, 1)});
        for (int i = 0; i < 9; i++) {
          if (d.worn >= 3 && i % 4 == 1) continue;
          const double a = PI * (0.14 + (0.72 * (i + (s > 0 ? 0.5 : 0))) / 9);
          const Vec3 c(W * cos(a), Y + R * pow(sin(a), 0.72), z);
          cyl(j("teeth"), along(Vec3(c.x, c.y, c.z - s * 0.012), Vec3(0, 0, -s)), 0.0006, 0.0055, 0.026, d.sk, 5);
        }
      }
    },
    .moves = {
      {"near", {.about = "the jaw on the near side: up and shut, or pressed down flat", .at = {0, JAWTRAP.y, 0}, .turn = V3{-84, 0, 0}}},
      {"far", {.about = "the jaw on the far side", .at = {0, JAWTRAP.y, 0}, .turn = V3{84, 0, 0}}},
    },
  });

  reg({
    .id = "gamebird",
    .label = "Game bird",
    .about = "A brace of game: one shot bird hung from the fist by its feet, its wings fallen open and its head down, a ring round its neck and a long tail up past the fist: the bill 50 cm from the fist to +Z. `CarryHung`, `RaiseLantern`.",
    .kind = "food",
    .filed = filed("ancient medieval-modern wasteland"),
    .channels = {{"main", {.label = "Breast", .color = "#a5552e", .kind = "felt"}}, {"wing", {.label = "Wings & tail", .color = "#8d7350", .kind = "felt"}}, {"head", {.label = "Head", .color = "#234a3c", .kind = "felt"}}, {"ring", {.label = "Neck ring", .color = "#e6e2d6", .kind = "felt"}}, {"leg", {.label = "Legs & bill", .color = "#8f8a72", .kind = "plastic"}}},
    .grip = "handle",
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double F = 0.5;
      const Mat4 at = hung(F);
      // the feet in the fist, the shanks down to the thighs
      for (int s : {-1, 1}) {
        sweep(d.m("leg"), through(at, {Vec3(s * 0.008, F + 0.03, 0.004), Vec3(s * 0.007, F - 0.03, 0), Vec3(s * 0.022, F - 0.1, 0)}), 0.0052 * d.hand, d.sk, {.cols = 6, .caps = true});
        for (int t : {-1, 0, 1}) sweep(d.m("leg"), through(at, {Vec3(s * 0.008, F + 0.028, 0.004), Vec3(s * (0.014 + 0.004 * t), F + 0.045, 0.004 + t * 0.016), Vec3(s * 0.02, F + 0.052 - 0.006 * abs(t), t * 0.034)}), 0.0032, d.sk, {.cols = 5, .caps = true});
        ball(d.m("main"), at * xf({s * 0.03, F - 0.13, 0.004}, {0, 0, s * 0.3}, {0.024, 0.045, 0.028}), d.sk, {.rows = 6, .cols = 8});
      }
      // the body hangs breast ahead, the neck and head under it
      lathe(d.m("main"), {{0, 0.13}, {0.022, 0.14}, {0.044, 0.19}, {0.062, 0.25}, {0.066, 0.3}, {0.05, 0.36}, {0.02, 0.395}, {0, 0.4}}, at, d.sk, {.cols = 14, .warp = [](Vec3& q) { q.z *= q.z > 0 ? 1.1 : 0.82; }});
      lathe(d.m("ring"), {{0.018, 0.142}, {0.025, 0.135}, {0.02, 0.126}, {0.014, 0.124}}, at, d.sk, {.cols = 12});
      sweep(d.m("head"), through(at, {Vec3(0, 0.134, 0), Vec3(0, 0.09, 0.004), Vec3(0.004, 0.06, 0.01)}), [](double f) { return 0.018 - 0.004 * f; }, d.sk, {.cols = 8, .caps = true});
      ball(d.m("head"), at * xf({0.004, 0.05, 0.014}, {0.5, 0, 0}, {0.0175, 0.024, 0.02}), d.sk, {.rows = 6, .cols = 8});
      cyl(d.m("leg"), at * along(Vec3(0.004, 0.028, 0.03), Vec3(0, -0.8, 0.5)), 0.0014, 0.0068, 0.03, d.sk, 6);
      for (int s : {-1, 1}) {
        // a wing fallen open: three rows of feathers, broad at the wrist
        const Mat4 o = at * xf({s * 0.045, 0.31, -0.012}, {0.12, s * -0.3, s * (d.worn >= 2 ? 0.42 : 0.56)});
        for (int i = 0; i < 7; i++) cut(d.m("wing"), d.sk, {{-0.011, 0}, {0.011, 0}, {0.012, -0.12 - 0.012 * i}, {0, -0.142 - 0.012 * i}, {-0.012, -0.12 - 0.012 * i}}, 0.0032, {.m = o * xf({s * i * 0.013, 0.012 * i, 0.001 * i}, {0, 0, s * (0.05 + 0.075 * i)})});
        ball(d.m("wing"), o * xf({s * 0.036, 0.018, 0.002}, {0, 0, s * 0.72}, {0.026, 0.07, 0.0125}), d.sk, {.rows = 6, .cols = 8});
      }
      // the tail, barred, up behind the fist
      for (int i = -2; i <= 2; i++) cut(d.m("wing"), d.sk, {{-0.008, 0}, {0.008, 0}, {0.007, 0.19 - 0.02 * abs(i)}, {0, 0.215 - 0.02 * abs(i)}, {-0.007, 0.19 - 0.02 * abs(i)}}, 0.003, {.m = at * xf({i * 0.006, 0.38, -0.028 - 0.002 * abs(i)}, {-0.34, 0, -i * 0.07})});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.5}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "rabbit",
    .label = "Rabbit",
    .about = "A wild rabbit brought home from the snares, hung from the fist by its hind legs: its ears 56 cm from the fist to +Z, a white scut and a pale belly. `CarryHung`, `RaiseLantern`.",
    .kind = "food",
    .channels = {{"main", {.label = "Coat", .color = "#8c7355", .kind = "fur"}}, {"belly", {.label = "Belly & scut", .color = "#e4dccb", .kind = "fur"}}, {"eye", {.label = "Eye", .color = "#1c1715", .kind = "glass"}}},
    .grip = "handle",
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double F = 0.56, hand = d.hand;
      const Mat4 at = hung(F);
      const auto q3 = [&](double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(at); };
      // the hind legs: the long feet up through the fist, the haunches under it
      for (int s : {-1, 1}) {
        sweep(d.m("main"), {q3(s * 0.009, F + 0.055, 0.006), q3(s * 0.008, F, 0), q3(s * 0.014, F - 0.06, -0.006), q3(s * 0.03, F - 0.12, 0.004)}, [&](double f) { return (0.0095 + 0.011 * f * f) * hand; }, d.sk, {.cols = 7, .caps = true});
        ball(d.m("main"), at * xf({s * 0.03, F - 0.15, 0.002}, {0, 0, s * 0.2}, {0.03, 0.05, 0.036}), d.sk, {.rows = 6, .cols = 8});
      }
      sweep(d.m("main"), {q3(0, F - 0.13, -0.004), q3(0, F - 0.2, -0.008), q3(0, F - 0.29, -0.004), q3(0, F - 0.35, 0.004), q3(0, F - 0.39, 0.012)}, [](double f) {
        const double widths[] = {0.044, 0.05, 0.046, 0.034, 0.02}, w = widths[int(min(4, round(f * 4)))];
        return Girth(w, w * 0.9);
      }, d.sk, {.cols = 12, .caps = true});
      ball(d.m("belly"), at * xf({0, F - 0.24, 0.02}, {0.05, 0, 0}, {0.034, 0.095, 0.03}), d.sk, {.rows = 7, .cols = 10});
      ball(d.m("belly"), at * xf({0, F - 0.125, -0.044}, {0, 0, 0}, {0.018, 0.022, 0.018}), d.sk, {.rows = 5, .cols = 8});
      // the forelegs hang past the head, the ears past the nose
      for (int s : {-1, 1}) {
        sweep(d.m("main"), {q3(s * 0.022, F - 0.34, 0.018), q3(s * 0.024, F - 0.4, 0.034), q3(s * 0.018, F - 0.455, 0.034)}, [](double f) { return 0.0125 - 0.004 * f; }, d.sk, {.cols = 7, .caps = true});
        ball(d.m("eye"), at * xf({s * 0.0225, F - 0.425, 0.014}, {0, 0, 0}, 0.0048), d.sk, {.rows = 4, .cols = 6});
        sweep(d.m("main"), {q3(s * 0.01, F - 0.415, -0.012), q3(s * 0.018, F - 0.47, -0.022), q3(s * 0.02, F - 0.53, -0.02), q3(s * 0.017, F - 0.56, -0.012)}, [](double f) { return Girth(0.0125 * sin(PI * (0.25 + 0.7 * f)), 0.0045); }, d.sk, {.cols = 6, .caps = true, .up = Vec3(1, 0, 0)});
      }
      ball(d.m("main"), at * xf({0, F - 0.425, 0.016}, {0.55, 0, 0}, {0.0245, 0.037, 0.029}), d.sk, {.rows = 7, .cols = 10});
      ball(d.m("belly"), at * xf({0, F - 0.452, 0.032}, {0, 0, 0}, {0.012, 0.012, 0.013}), d.sk, {.rows = 5, .cols = 7});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.56}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "bola",
    .label = "Bola",
    .about = "Three stones in rawhide on three plaited cords that are knotted together in the fist, to be whirled overhead and thrown at a beast's legs: 66 cm of cord. They swing from the fist, and spread as they fly (the cord `strings`); let go (`cordOf(bola).loose()`, which `Sling` does at its `launch`) the whole of it is gone from the hand. `Sling`.",
    .kind = "weapon",
    .filed = filed("prehistoric ancient americas frontier"),
    .channels = {{"main", {.label = "Cords", .color = "#9a7346", .kind = "leather"}}, {"stone", {.label = "Stones", .color = "#7a5a40", .kind = "leather"}}, {"wrap", {.label = "Binding", .color = "#b5432f", .kind = "cloth"}}},
    .grip = "handle",
    .thick = 0.02,
    .build = [](const PropDraw& d) {
      const ToSink s = d.part("strings");
      const int n = 15;
      for (int k = 0; k < 3; k++) {
        const double a = (k / 3.0) * TAU + 0.5, c = cos(a), e = sin(a);
        const List<Vec3> pts = points(n + 1, [&](int i) { const double f = double(i) / n; return Vec3(c * (0.004 + 0.034 * pow(f, 3)), e * (0.004 + 0.034 * pow(f, 3)), f * (BOLA - 0.03 + 0.03 * k)); });
        Sink& cord = s("main");
        const int grid = static_cast<int>(cord.grids.size() / 3);
        sweep(cord, pts, 0.0042, d.sk, {.cols = 5, .caps = true});
        for (int i = 0; i < n + 3; i++) cord.frame.insert(cord.frame.end(), {grid, 0, i});
        ball(s("stone"), xf({c * 0.038, e * 0.038, BOLA - 0.01 + 0.03 * k}, {0, 0, 0}, 0.03), d.sk, {.rows = 7, .cols = 10});
        ball(s("main"), xf({c * 0.038, e * 0.038, BOLA - 0.04 + 0.03 * k}, {0, 0, 0}, {0.009, 0.009, 0.008}), d.sk, {.rows = 4, .cols = 6});
      }
      // the knot in the fist goes with them
      sweep(s("wrap"), {Vec3(0, 0, -0.09), Vec3(0, 0, -0.03), Vec3(0, 0, 0.01)}, 0.0085 * d.hand, d.sk, {.cols = 7, .caps = true});
      ball(s("wrap"), xf({0, 0, 0.012}, {0, 0, 0}, {0.013, 0.013, 0.011}), d.sk, {.rows = 4, .cols = 7});
    },
    .cords = {
      {"strings", {
        .about = "its three cords and the stones on them", .at = {0, 0.044, 0}, .out = {0, 1, 0}, .length = BOLA, .thick = 0.012, .points = 14, .weight = 2.4, .stiff = 0.02, .drag = 0.3, .tip = 0.06, .tipThick = 0.03,
        // thrown it is away whole: what was in the fist is drawn together to nothing
        .opens = PropCord::Opens{.to = [](const Vec3&, Vec3& o) { o.set(0, 0, 0); }, .thrown = true, .rate = 60},
      }},
    },
  });

  reg({
    .id = "boomerang",
    .label = "Boomerang",
    .about = "A throwing stick: a flat bent blade of hard wood 46 cm from tip to tip, held by one end with the bend out past the thumb and the other arm to +Z, bands painted across it. `Throw`; at close quarters `Attack`.",
    .kind = "weapon",
    .filed = filed("prehistoric ancient southseas nile"),
    .channels = {{"main", {.label = "Wood", .color = "#8a4f2c", .kind = "plastic"}}, {"paint", {.label = "Bands", .color = "#e3d3ae", .kind = "plastic"}}, {"dark", {.label = "Dark bands", .color = "#2c211b", .kind = "plastic"}}},
    .grip = "handle",
    .thick = FistGirth(0.008, 0.018),
    .build = [](const PropDraw& d) {
      const double hand = d.hand;
      sweep(d.m("main"), {Vec3(0, -0.07, -0.006), Vec3(0, 0.02, 0), Vec3(0, 0.12, 0.004), Vec3(0, 0.2, 0.024), Vec3(0, 0.245, 0.075), Vec3(0, 0.262, 0.15), Vec3(0, 0.268, d.worn >= 3 ? 0.225 : 0.25)}, [&](double f) { return Girth(0.0068 * hand, (0.0175 + 0.006 * sin(PI * f)) * (f > 0.98 || f < 0.02 ? 0.55 : 1) * hand); }, d.sk, {.cols = 8, .caps = true, .up = Vec3(1, 0, 0)});
      const auto band = [&](double y, double z, double a, double w, const char* c) { box(d.m(c), xf({0, y, z}, {a, 0, 0}), {0.0144 * hand, w, 0.0475 * hand}, d.sk); };
      band(0.09, 0.003, 0, 0.012, "paint");
      band(0.108, 0.004, 0.02, 0.006, "dark");
      band(0.124, 0.006, 0.05, 0.01, "paint");
      band(0.263, 0.165, 88 * DEG, 0.012, "paint");
      band(0.264, 0.181, 88 * DEG, 0.006, "dark");
      band(0.265, 0.197, 88 * DEG, 0.01, "paint");
    },
  });

  reg({
    .id = "atlatl",
    .label = "Spear thrower and dart",
    .about = "A board that makes an arm longer, and the light dart it throws: the board back from the fist (-Y) to a hook 46 cm behind, the dart lying along it to +Z with its butt in the hook and its point 1.2 m out past the thumb (part `dart`, which turns on the hook as the board is swung up, and is gone when it is thrown). `Atlatl`.",
    .kind = "weapon",
    .filed = filed("prehistoric americas southseas"),
    .channels = {{"main", {.label = "Board", .color = "#7a5230", .kind = "plastic"}}, {"wrap", {.label = "Binding", .color = "#b89a68", .kind = "straw"}}, {"shaft", {.label = "Dart", .color = "#c2a06a", .kind = "plastic"}}, {"feather", {.label = "Feathers", .color = "#d8d2c2", .kind = "felt"}}, {"point", {.label = "Point", .color = "#3f4448", .kind = "plastic"}}, {"bone", {.label = "Hook & weight", .color = "#e0d6bd", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double H = ATLATL.hook, O = ATLATL.over, hand = d.hand;
      sweep(d.m("main"), {Vec3(0, 0.075, 0.002), Vec3(0, 0, 0), Vec3(0, -0.2, 0.002), Vec3(0, H - 0.02, 0.004)}, [&](double f) { return Girth((0.0125 + 0.006 * sin(PI * f)) * hand, (0.0095 - 0.003 * f) * hand); }, d.sk, {.cols = 8, .caps = true, .up = Vec3(1, 0, 0)});
      for (int i = 0; i < 6; i++) box(d.m("wrap"), xf({0, -0.062 + i * 0.012, 0}, {0, 0, 0.12}), {0.031 * hand, 0.006, 0.0215 * hand}, d.sk);
      // the hook the dart's butt sits in, and a weight under the board
      sweep(d.m("bone"), {Vec3(0, H - 0.03, 0.006), Vec3(0, H - 0.022, O - 0.004), Vec3(0, H - 0.006, O)}, [](double f) { return 0.0065 - 0.004 * f; }, d.sk, {.cols = 6, .caps = true});
      ball(d.m("bone"), xf({0, H + 0.14, -0.012}, {0, 0, 0}, {0.014, 0.034, 0.012}), d.sk, {.rows = 5, .cols = 8});
      const ToSink dart = d.part("dart");
      const double y0 = H - 0.004, y1 = y0 + ATLATL.dart;
      cyl(dart("shaft"), xf({0, (y0 + y1) / 2, O}), 0.0055, 0.0062, y1 - y0, d.sk, 7);
      for (int k = 0; k < 3; k++) if (d.worn < 3 || k) cut(dart("feather"), d.sk, {{0.005, 0.03}, {0.024, 0.045}, {0.022, 0.14}, {0.005, 0.165}}, 0.0014, {.m = xf({0, y0, O}, {0, (k / 3.0) * TAU, 0})});
      for (double y : {0.028, 0.168}) cyl(dart("wrap"), xf({0, y0 + y, O}), 0.0072, 0.0072, 0.012, d.sk, 7);
      cyl(dart("wrap"), xf({0, y1 - 0.01, O}), 0.007, 0.0082, 0.03, d.sk, 7);
      cut(dart("point"), d.sk, {{0, 0.075}, {0.013, 0.028}, {0.0105, 0.006}, {0.004, 0}, {-0.004, 0}, {-0.0105, 0.006}, {-0.013, 0.028}}, 0.006, {.m = xf({0, y1, O})});
    },
    .moves = {{"dart", {.about = "the dart: along the board, or level still with the board swung up behind it", .at = {0, ATLATL.hook, ATLATL.over}, .turn = V3{80, 0, 0}}}},
  });

  reg({
    .id = "falcon",
    .label = "Falcon on the fist",
    .about = "A hunting falcon on a gloved fist: it stands on the thumb and the forefinger with its breast to +Z, 36 cm from its feet to its crown, leather jesses from its legs down into the fist and a bell on one. Its head turns (part `head`) and its wings open (parts `left` and `right`). The glove is worn: `hawkglove`. `Falcon`.",
    .kind = "toy",
    .filed = filed("medieval-steam steppe mideast | modern"),
    .channels = {{"main", {.label = "Back & wings", .color = "#4d5560", .kind = "felt"}}, {"breast", {.label = "Breast", .color = "#e2d8c4", .kind = "felt"}}, {"bar", {.label = "Bars", .color = "#5b4a3c", .kind = "felt"}}, {"bill", {.label = "Bill & claws", .color = "#2b2c2f", .kind = "plastic"}}, {"skin", {.label = "Legs", .color = "#dcb23a", .kind = "plastic"}}, {"jess", {.label = "Jesses", .color = "#7a4327", .kind = "leather"}}, {"bell", {.label = "Bell", .color = "#d0a640", .kind = "metal"}}},
    .grip = "handle",
    .thick = 0.011,
    .build = [](const PropDraw& d) {
      const double Y = 0.052 * d.hand;
      const auto up = [&](double x, double y, double z) { return Vec3(x, Y + y, z); };
      const Line toes{{-0.012, 0.03}, {0, 0.036}, {0.012, 0.03}, {0, -0.022}};
      // jesses into the fist
      rod(d.m("jess"), d.sk, 0.0055, -0.075, 0.05, {.segs = 6});
      sweep(d.m("jess"), {Vec3(0, -0.07, 0), Vec3(0.004, -0.13, 0.004), Vec3(-0.004, -0.2, -0.002)}, Girth(0.006, 0.002), d.sk, {.cols = 4, .caps = true, .up = Vec3(1, 0, 0)});
      for (int s : {-1, 1}) {
        // the feet: three toes ahead, one behind; the shanks up into feathered thighs
        for (const auto& [x, z] : toes) sweep(d.m("skin"), {up(s * 0.021, 0.014, 0), up(s * 0.021 + x * 0.7, 0.011, z * 0.6), up(s * 0.021 + x, 0.001, z)}, [](double f) { return 0.0052 - 0.0016 * f; }, d.sk, {.cols = 5, .caps = true});
        for (const auto& [x, z] : toes) cyl(d.m("bill"), along(Vec3(s * 0.021 + x * 1.08, Y - 0.004, z * 1.12), Vec3(0, -0.8, z > 0 ? 0.6 : -0.6)), 0.0005, 0.0028, 0.012, d.sk, 5);
        sweep(d.m("skin"), {up(s * 0.021, 0.01, 0), up(s * 0.022, 0.045, -0.002)}, 0.0056, d.sk, {.cols = 6, .caps = true});
        lathe(d.m("jess"), {{0.0062, -0.005}, {0.0082, 0}, {0.0062, 0.005}}, xf({s * 0.0215, Y + 0.024, -0.001}), d.sk, {.cols = 8});
        sweep(d.m("jess"), {up(s * 0.0215, 0.022, 0.008), up(s * 0.016, 0.006, 0.02), Vec3(s * 0.006, Y - 0.02, 0.016), Vec3(0, Y - 0.046, 0.002)}, Girth(0.004, 0.0014), d.sk, {.cols = 4, .caps = true, .up = Vec3(1, 0, 0)});
        ball(d.m("breast"), xf({s * 0.025, Y + 0.074, 0.002}, {0.1, 0, s * -0.1}, {0.021, 0.042, 0.027}), d.sk, {.rows = 6, .cols = 8});
      }
      ball(d.m("bell"), xf({0.03, Y + 0.036, 0.004}, {0, 0, 0}, 0.008), d.sk, {.rows = 5, .cols = 7});
      // the body, upright, a pale barred breast and a slate back; the tail down behind the fist
      const Line body{{0, 0.055}, {0.022, 0.07}, {0.042, 0.12}, {0.053, 0.18}, {0.052, 0.225}, {0.036, 0.268}, {0.022, 0.285}};
      const Mat4 lean = xf({0, Y, -0.004}, {-7 * DEG, 0, 0});
      lathe(d.m("breast"), body, lean, d.sk, {.cols = 12, .arc = V2{-10 * DEG, 190 * DEG}, .warp = [](Vec3& q) { q.z *= 1.02; }});
      lathe(d.m("main"), body, lean, d.sk, {.cols = 12, .arc = V2{190 * DEG, 350 * DEG}, .warp = [](Vec3& q) { q.z *= 0.86; }});
      const double breadth[] = {0.0405, 0.0505, 0.0535, 0.05};
      for (int i = 0; i < 16; i++) {
        const int row = i / 4;
        const double a = (90 + (i % 4 - 1.5) * 32 + (row % 2) * 14) * DEG, y = 0.11 + row * 0.034, r = breadth[row];
        ball(d.m("bar"), lean * xf({r * cos(a), y, r * sin(a) * 1.02}, {0, -a + PI / 2, 0}, {0.0085, 0.0035, 0.0018}), d.sk, {.rows = 3, .cols = 5});
      }
      for (int i = -2; i <= 2; i++) cut(d.m("main"), d.sk, {{-0.01, 0}, {0.01, 0}, {0.011, -0.15}, {0, -0.165}, {-0.011, -0.15}}, 0.003, {.m = xf({i * 0.007, Y + 0.085, -0.034 - 0.002 * abs(i)}, {18 * DEG, 0, i * 0.05})});
      // the wings, folded along the back, their points crossed over the tail
      for (int s : {1, -1}) {
        Sink& w = d.part(s > 0 ? "left" : "right")("main");
        ball(w, xf({s * 0.043, Y + 0.215, -0.012}, {0.12, s * 0.25, s * -0.1}, {0.016, 0.052, 0.032}), d.sk, {.rows = 7, .cols = 9});
        for (int i = 0; i < 6; i++) cut(w, d.sk, {{-0.011, 0.01}, {0.011, 0.01}, {0.0115, -0.13 - 0.018 * i}, {0, -0.152 - 0.018 * i}, {-0.0115, -0.13 - 0.018 * i}}, 0.0026, {.m = xf({s * (0.049 - 0.005 * i), Y + 0.215 - 0.004 * i, -0.012 - 0.0075 * i}, {(5 + 2.2 * i) * DEG, s * (68 - 9 * i) * DEG, 0})});
      }
      // the head: a dark hood of feathers, a moustache under the eye, a hooked bill
      const ToSink h = d.part("head");
      const V3 c{0, Y + 0.302, 0.018};
      ball(h("main"), xf(c, {0.2, 0, 0}, {0.0275, 0.029, 0.031}), d.sk, {.rows = 8, .cols = 12});
      ball(h("breast"), xf({0, c[1] - 0.012, c[2] + 0.008}, {0, 0, 0}, {0.0235, 0.021, 0.026}), d.sk, {.rows = 6, .cols = 10});
      sweep(h("skin"), {Vec3(0, c[1] + 0.001, c[2] + 0.024), Vec3(0, c[1] + 0.001, c[2] + 0.034)}, 0.0066, d.sk, {.cols = 7, .caps = true});
      sweep(h("bill"), {Vec3(0, c[1] + 0.001, c[2] + 0.033), Vec3(0, c[1] - 0.002, c[2] + 0.043), Vec3(0, c[1] - 0.012, c[2] + 0.047)}, [](double f) { return 0.0064 * (1 - 0.82 * f); }, d.sk, {.cols = 7, .caps = true});
      for (int s : {-1, 1}) {
        ball(h("skin"), xf({s * 0.022, c[1] + 0.005, c[2] + 0.0135}, {0, 0, 0}, {0.0048, 0.0072, 0.0072}), d.sk, {.rows = 4, .cols = 8});
        ball(h("bill"), xf({s * 0.0238, c[1] + 0.005, c[2] + 0.0145}, {0, 0, 0}, {0.0042, 0.0054, 0.0054}), d.sk, {.rows = 4, .cols = 8});
        ball(h("main"), xf({s * 0.0215, c[1] - 0.011, c[2] + 0.012}, {0, 0, s * 0.2}, {0.004, 0.012, 0.005}), d.sk, {.rows = 4, .cols = 6});
      }
    },
    .moves = {
      {"head", {.about = "its head: looking ahead over the fist, or round over its left shoulder", .at = {0, 0.052 + 0.285, 0.006}, .turn = V3{0, 62, 0}}},
      {"left", {.about = "its left wing, folded or thrown open", .at = {0.036, 0.052 + 0.245, -0.004}, .turn = V3{12, -58, 96}}},
      {"right", {.about = "its right wing", .at = {-0.036, 0.052 + 0.245, -0.004}, .turn = V3{12, 58, -96}}},
    },
  });
}
}  // namespace fx
