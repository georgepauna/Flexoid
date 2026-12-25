#include "arms.h"
#include "base.h"
#include "cords.h"
#include "field.h"

// The rest of the arms for the hand: long ones for a wall of men and for a horseman, the blades and clubs of other
// peoples, what a brawl is fought with, and the edges of the far future.

namespace fx::props {
namespace {

const Vec3 DOWN(1, 0, 0);

/** A line of `n` points, each by its place in it. */
template <class F> List<Vec3> points(int n, F at) {
  List<Vec3> out;
  for (int i = 0; i < n; i++) out.push_back(at(i));
  return out;
}

/** A shaft held a third of the way up as the `spear`'s is, with leather where the two fists go. */
void pole(const ToSink& m, const Skin& sk, double hand, double r, double low, double top) {
  rod(m("handle"), sk, r * hand, low, top, {.r1 = r * hand * 0.92, .segs = 8});
  Sink &grip = m("grip"), &trim = m("trim");
  bound(grip, trim, sk, r * hand + 0.0012, -0.08, 0.56, 2);
  cyl(trim, xf({0, low - 0.03, 0}), 0.004, r * hand + 0.002, 0.07, sk, 8);
}

/** The lance: its butt behind the fist, the plate over the hand, its point. */
constexpr struct { double butt = -0.5, plate = 0.09, tip = 2.6; } LANCE;
/** The military flail: the end of its haft, and the chain to the ball. */
constexpr struct { double top = 0.42, chain = 0.27, ball = 0.045; } WARFLAIL;
constexpr double CHAIN = 0.72;

/** Links of a chain along +Z of a cord's frame, from `from` to `to`, each turned a quarter from the last. */
void links(Sink& sink, const Skin& sk, double from, double to, double size = 0.0085, double wire = 0.0026) {
  const double step = size * 2.5;
  const int n = int(round((to - from) / step));
  for (int i = 0; i < n; i++) {
    const double z = from + ((i + 0.5) / n) * (to - from), a = i % 2 ? PI / 2 : 0;
    sweep(sink, points(10, [&](int k) { const double b = (k / 10.0) * TAU, x = size * 0.72 * cos(b); return Vec3(x * cos(a), x * sin(a), z + size * 1.5 * sin(b)); }), wire, sk, {.closed = true, .cols = 5});
  }
}

}  // namespace
}  // namespace fx::props

namespace fx {
void bring_props_melee() {
  using namespace props;

  reg({
    .id = "pike",
    .label = "Pike",
    .about = "A pike 3.7 m long for a wall of them: an ash shaft held a fifth of the way up as the `spear` is, two iron strips down from a small sharp head 3 m out past the thumb. `SpearGuard`, `SpearThrust`; upright in `BearStandard`.",
    .kind = "weapon",
    .filed = filed("ancient medieval renaissance mediterranean europe"),
    .channels = {{"handle", {.label = "Shaft", .color = "#a07c4c", .kind = "plastic"}}, {"blade", {.label = "Head", .color = "#aab2b8", .kind = "metal"}}, {"trim", {.label = "Iron", .color = "#565d64", .kind = "metal"}}, {"grip", {.label = "Binding", .color = "#5a3a26", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      pole(d.m, d.sk, d.hand, 0.0135, -0.64, 2.8);
      for (int s : {-1, 1}) box(d.m("trim"), xf({s * 0.0122 * d.hand, 2.5, 0}), {0.003, 0.6, 0.011}, d.sk);
      cyl(d.m("trim"), xf({0, 2.82, 0}), 0.008, 0.0155, 0.1, d.sk, 8);
      const double tip = d.worn >= 2 ? 3.0 : 3.03;
      cut(d.m("blade"), d.sk, {{0, tip}, {0.013, 2.95}, {0.016, 2.9}, {0.007, 2.86}, {-0.007, 2.86}, {-0.016, 2.9}, {-0.013, 2.95}}, 0.009, {.m = EDGE});
    },
  });

  reg({
    .id = "glaive",
    .label = "Glaive",
    .about = "A blade on a pole, 2.35 m in all: a broad knife with one edge (+Z), a hook on its back for a rider's collar and a straight point above, held a third of the way up as the `halberd` is. `SpearGuard`, `SpearThrust`, `StaffStrike`, `Stab`.",
    .kind = "weapon",
    .filed = filed("medieval renaissance europe eastasia wasteland"),
    .channels = {{"handle", {.label = "Shaft", .color = "#6d4a2a", .kind = "plastic"}}, {"blade", {.label = "Blade", .color = "#b0b8bd", .kind = "metal"}}, {"trim", {.label = "Iron", .color = "#565d64", .kind = "metal"}}, {"grip", {.label = "Binding", .color = "#7a2f2a", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      pole(d.m, d.sk, d.hand, 0.0138, -0.62, 1.2);
      for (int s : {-1, 1}) box(d.m("trim"), xf({s * 0.0126 * d.hand, 1.04, 0}), {0.003, 0.3, 0.012}, d.sk);
      collar(d.m("trim"), d.sk, 0.0185 * d.hand, 1.2, 0.04);
      const double nick = d.worn >= 2 ? 0.008 : 0;
      cut(d.m("blade"), d.sk, {{-0.014, 1.2}, {0.02, 1.2}, {0.044, 1.27}, {0.056, 1.42}, {0.053 - nick, 1.5}, {0.05, 1.54}, {0.03, 1.65}, {0.004, 1.735}, {-0.012, 1.62}, {-0.022, 1.47}, {-0.074, 1.455}, {-0.03, 1.42}, {-0.022, 1.3}}, 0.0068, {.m = EDGE});
      cut(d.m("trim"), d.sk, {{-0.006, 1.24}, {0.0, 1.24}, {0.006, 1.42}, {0.004, 1.6}, {-0.002, 1.44}}, 0.0082, {.m = EDGE});
    },
  });

  reg({
    .id = "lance",
    .label = "Lance",
    .about = "A horseman's lance 3.1 m long: thick where the hand is, a round iron plate before the fist, the butt back under the arm (-Y) and the shaft tapering to its point 2.6 m out past the thumb, painted in a spiral. `Couch`; upright in `BearStandard`.",
    .kind = "weapon",
    .filed = filed("medieval renaissance europe | fantasy"),
    .channels = {{"main", {.label = "Shaft", .color = "#e2dccb", .kind = "plastic"}}, {"paint", {.label = "Spiral", .color = "#a8322f", .kind = "plastic"}}, {"metal", {.label = "Iron", .color = "#8f979c", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#4a2f22", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double B = LANCE.butt, P = LANCE.plate, T = LANCE.tip, end = d.worn >= 3 ? 1.9 : T;
      rod(d.m("grip"), d.sk, 0.0165 * d.hand, -0.075, 0.07);
      lathe(d.m("main"), {{0, B}, {0.024, B}, {0.032, B + 0.05}, {0.034, -0.2}, {0.026, -0.11}, {0.0165 * d.hand, -0.072}}, FLAT, d.sk, {.cols = 12});
      lathe(d.m("metal"), {{0.0165, P - 0.02}, {0.05, P - 0.028}, {0.1, P - 0.012}, {0.105, P - 0.006}, {0.1, P - 0.004}, {0.05, P - 0.02}, {0.036, P + 0.03}, {0.034, P + 0.03}}, FLAT, d.sk, {.cols = 20});
      // the shaft, and the stripe wound up it
      const auto r = [&](double y) { return lerp(0.036, 0.0125, min(1, (y - P) / (2.45 - P))); };
      lathe(d.m("main"), {{r(P), P - 0.01}, {r(1.2), 1.2}, {r(min(end, 2.45)), min(end, 2.45)}, {0, min(end, 2.45) + 0.002}}, FLAT, d.sk, {.cols = 12});
      const List<Vec3> spiral = points(61, [&](int i) { const double y = lerp(P + 0.04, min(end, 2.4) - 0.02, i / 60.0), a = (i / 60.0) * TAU * 7; return Vec3((r(y) + 0.0002) * cos(a), y, (r(y) + 0.0002) * sin(a)); });
      sweep(d.m("paint"), spiral, [](double f) { return Girth(lerp(0.022, 0.009, f), 0.0016); }, d.sk, {.cols = 4, .up = Vec3(0, 1, 0)});
      if (d.worn < 3) lathe(d.m("metal"), {{0.0125, 2.42}, {0.0165, 2.43}, {0.0165, 2.48}, {0.011, 2.5}, {0.012, 2.53}, {0, T}}, FLAT, d.sk, {.cols = 8});
      else for (int i = 0; i < 5; i++) cut(d.m("main"), d.sk, {{-0.006, 0}, {0.006, 0}, {0.002 * (i % 3), 0.09 + 0.03 * (i % 3)}}, 0.006, {.m = xf({0.011 * cos(i * 1.26), end - 0.01, 0.011 * sin(i * 1.26)}, {0, double(i), 0.12 * (i - 2)})});
    },
  });

  reg({
    .id = "falchion",
    .label = "Falchion",
    .about = "A broad single-edged sword that widens to its end, for chopping: a short guard, 62 cm of blade out past the thumb, its edge to +Z and its back clipped at the point. `Slash`, `Attack`, beside a `shield`.",
    .kind = "weapon",
    .filed = filed("medieval renaissance europe wasteland"),
    .channels = {{"blade", {.label = "Blade", .color = "#b3bbc0", .kind = "metal"}}, {"back", {.label = "Back", .color = "#7d868c", .kind = "metal"}}, {"hilt", {.label = "Hilt", .color = "#6d5a34", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#5a2a22", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0135 * d.hand, nick = d.worn >= 2 ? 0.006 : 0;
      Sink &grip = d.m("grip"), &hilt = d.m("hilt");
      bound(grip, hilt, d.sk, r, -0.08, 0.066);
      lathe(hilt, {{0, -0.024}, {0.02, -0.02}, {0.026, 0}, {0.02, 0.02}, {0, 0.024}}, xf({0, -0.1, 0}, {0, 0, 90 * DEG}, {0.6, 0.55, 1}), d.sk, {.cols = 10});
      sweep(hilt, yz({{0.062, -0.075}, {0.076, -0.04}, {0.078, 0}, {0.076, 0.04}, {0.09, 0.075}}), [](double f) { return 0.0085 - 0.002 * abs(2 * f - 1); }, d.sk, {.cols = 6, .caps = true});
      cut(d.m("blade"), d.sk, {{-0.02, 0.084}, {0.018, 0.084}, {0.02, 0.3}, {0.034, 0.47}, {0.046 - nick, 0.55}, {0.046, 0.6}, {0.034, 0.66}, {0.008, 0.712}, {-0.012, 0.64}, {-0.02, 0.58}}, 0.006, {.m = EDGE});
      cut(d.m("back"), d.sk, {{-0.021, 0.084}, {-0.012, 0.084}, {-0.0115, 0.56}, {-0.021, 0.58}}, 0.0088, {.m = EDGE});
    },
  });

  reg({
    .id = "warflail",
    .label = "Military flail",
    .about = "A spiked iron ball on 27 cm of chain at the end of a bound haft 42 cm out past the thumb. The chain is a cord (`chain`) and the ball swings on it. `Attack`, beside a `shield`.",
    .kind = "weapon",
    .filed = filed("medieval renaissance europe | fantasy"),
    .channels = {{"handle", {.label = "Haft", .color = "#6d4a2a", .kind = "plastic"}}, {"grip", {.label = "Grip", .color = "#3a2620", .kind = "leather"}}, {"trim", {.label = "Bands & chain", .color = "#7d868c", .kind = "metal"}}, {"head", {.label = "Ball", .color = "#4b5157", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double T = WARFLAIL.top, L = WARFLAIL.chain, R = WARFLAIL.ball, r = 0.0142 * d.hand;
      rod(d.m("handle"), d.sk, r, 0.06, T - 0.02, {.r1 = r * 1.12});
      Sink &grip = d.m("grip"), &trim = d.m("trim");
      bound(grip, trim, d.sk, r, -0.09, 0.065, 3);
      ball(trim, xf({0, -0.1, 0}, {0, 0, 0}, {0.018, 0.013, 0.018}), d.sk, {.rows = 4, .cols = 8});
      for (double y : {0.2, 0.34}) collar(trim, d.sk, r * 1.2, y, 0.02);
      lathe(trim, {{r * 1.1, T - 0.05}, {r * 1.3, T - 0.045}, {r * 1.24, T - 0.012}, {0.006, T}, {0, T}}, FLAT, d.sk, {.cols = 10});
      const ToSink c = d.part("chain");
      links(c("trim"), d.sk, 0, L);
      ball(c("head"), xf({0, 0, L + R}), d.sk, {.rows = 8, .cols = 12, .warp = [&](Vec3& q) { q.multiplyScalar(R); }});
      // the spikes: twelve, as the corners of a solid stand (some broken off an old one)
      const double g = (1 + sqrt(5)) / 2;
      const Vec3 pts[] = {{0, 1, g}, {0, -1, g}, {0, 1, -g}, {0, -1, -g}, {1, g, 0}, {-1, g, 0}, {1, -g, 0}, {-1, -g, 0}, {g, 0, 1}, {-g, 0, 1}, {g, 0, -1}, {-g, 0, -1}};
      for (int i = 0; i < 12; i++) {
        if (d.worn >= 2 && i % 5 == 1) continue;
        const Vec3 way = pts[i].clone().normalize();
        if (way.z < -0.8) continue;
        cyl(c("head"), along(way.clone().multiplyScalar(R + 0.012).add(Vec3(0, 0, L + R)), way), 0.0008, 0.0092, 0.034, d.sk, 6);
      }
    },
    .cords = {
      {"chain", {.about = "the chain, with the ball on its end", .at = {0, WARFLAIL.top, 0}, .out = {0, 1, 0}, .length = WARFLAIL.chain, .thick = 0.012, .points = 9, .weight = 3, .stiff = 0.01, .drag = 0.15, .tip = 2 * WARFLAIL.ball, .tipThick = WARFLAIL.ball}},
    },
  });

  reg({
    .id = "morningstar",
    .label = "Morning star",
    .about = "A club with a round iron head set all over with spikes, 48 cm out past the thumb, and one long spike on top. `Attack`, beside a `shield`.",
    .kind = "weapon",
    .filed = filed("medieval renaissance europe | fantasy wasteland"),
    .channels = {{"handle", {.label = "Haft", .color = "#7b5a36", .kind = "plastic"}}, {"grip", {.label = "Grip", .color = "#3a2620", .kind = "leather"}}, {"trim", {.label = "Iron bands", .color = "#7d868c", .kind = "metal"}}, {"head", {.label = "Head", .color = "#4b5157", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0138 * d.hand, Y = 0.48, R = 0.042;
      rod(d.m("handle"), d.sk, r, 0.06, Y - 0.02, {.r1 = r * 1.22});
      Sink &grip = d.m("grip"), &trim = d.m("trim");
      bound(grip, trim, d.sk, r, -0.09, 0.065, 3);
      ball(trim, xf({0, -0.1, 0}, {0, 0, 0}, {0.018, 0.012, 0.018}), d.sk, {.rows = 4, .cols = 8});
      for (double y : {0.24, Y - 0.05}) collar(trim, d.sk, r * 1.36, y, 0.02);
      ball(d.m("head"), xf({0, Y, 0}, {0, 0, 0}, R), d.sk, {.rows = 8, .cols = 12});
      int row = 0;
      for (double e : {-35, 5, 45}) {
        for (int i = 0; i < 6; i++) {
          if (d.worn >= 2 && (row * 6 + i) % 7 == 3) continue;
          const double a = ((i + row / 2.0) / 6) * TAU;
          const Vec3 way(cos(e * DEG) * cos(a), sin(e * DEG), cos(e * DEG) * sin(a));
          cyl(d.m("head"), along(way.clone().multiplyScalar(R + 0.011).add(Vec3(0, Y, 0)), way), 0.0008, 0.0085, 0.032, d.sk, 5);
        }
        row++;
      }
      cyl(d.m("head"), xf({0, Y + R + 0.03, 0}), 0.0008, 0.0095, 0.078, d.sk, 6);
    },
  });

  netOf({
    .id = "fightnet",
    .label = "Fighter's net",
    .about = "The net of a fighter of the arena, gathered up and hung from the fist by its middle: a wide mesh of thick cord with leads round its rim, its foot 56 cm from the fist to +Z. Thrown (`cordOf(fightnet).fly(at)`, which `CastNet` does) it spreads and lies over whoever it falls on, the line still in the hand. With the `trident`; `CarryHung`, `CastNet`.",
    .kind = "weapon",
    .filed = filed("ancient mediterranean | fantasy wasteland"),
    .channels = {{"main", {.label = "Cords", .color = "#7a5a3a", .kind = "straw"}}, {"shade", {.label = "Folds", .color = "#3a2c20", .kind = "cloth"}}, {"trim", {.label = "Weights", .color = "#4b5157", .kind = "metal"}}},
  }, {.mesh = 6, .cord = 1.5, .lead = 1.35});

  reg({
    .id = "buckler",
    .label = "Buckler",
    .about = "A small round shield of iron 32 cm across with a deep boss over the fist: held by the bar behind the boss, its face before the knuckles (+Z). `ShieldGuard`, `ShieldBlock`, with a blade in the other hand.",
    .kind = "weapon",
    .filed = filed("medieval renaissance europe mideast"),
    .channels = {{"main", {.label = "Iron", .color = "#8a9298", .kind = "metal"}}, {"trim", {.label = "Rim & rivets", .color = "#b5964c", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#4a2f22", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double R = 0.16, Z = 0.03 * d.hand;
      const Mat4 at = xf({0, 0, Z}, {90 * DEG, 0, 0});
      const Warp dent = warpIf(d.worn >= 2, [](Vec3& q, double a) { if (hypot(q.x, q.z) > 0.08) q.y -= 0.014 * pow(max(0, cos(a - 0.9)), 4); });
      // the plate, dished back to its rim, and the boss standing out over the hand
      lathe(d.m("main"), {{0.062, 0.0}, {0.11, 0.01}, {R, 0.0}, {R, 0.004}, {0.11, 0.0145}, {0.064, 0.006}, {0.058, 0.024}, {0.04, 0.046}, {0.016, 0.056}, {0, 0.057}}, at, d.sk, {.cols = 22, .warp = dent});
      lathe(d.m("main"), {{0, 0.054}, {0.036, 0.044}, {0.056, 0.02}, {0.062, 0.0}}, at, d.sk, {.cols = 16});
      lathe(d.m("trim"), {{R - 0.006, -0.003}, {R + 0.004, -0.003}, {R + 0.004, 0.0065}, {R - 0.006, 0.007}, {R - 0.006, -0.003}}, at, d.sk, {.cols = 22, .warp = dent});
      for (int i = 0; i < 10; i++) {
        const double a = (i / 10.0) * TAU;
        ball(d.m("trim"), xf({0.105 * cos(a), 0.105 * sin(a), Z + 0.0145}, {0, 0, 0}, {0.0065, 0.0065, 0.005}), d.sk, {.rows = 3, .cols = 7});
      }
      lathe(d.m("trim"), {{0, 0.054}, {0.012, 0.056}, {0.009, 0.066}, {0, 0.078}}, at, d.sk, {.cols = 8});
      // the bar the fist has, from edge to edge of the hollow
      rod(d.m("grip"), d.sk, 0.0135 * d.hand, -0.055, 0.055);
      for (int s : {-1, 1}) sweep(d.m("main"), yz({{s * 0.05, 0}, {s * 0.066, 0.006}, {s * 0.084, Z + 0.004}}), Girth(0.011, 0.004), d.sk, {.cols = 4, .caps = true, .up = DOWN});
    },
  });

  reg({
    .id = "knuckledusters",
    .label = "Knuckledusters",
    .about = "Four iron rings in a row on a bar that lies in the palm: the fingers go through the rings, and their studs stand before the knuckles (+Z). For the right fist or the left. `Punch`, `Uppercut`, `Guard`.",
    .kind = "weapon",
    .filed = filed("steam-modern wasteland"),
    .channels = {{"main", {.label = "Metal", .color = "#b08a45", .kind = "metal"}}},
    .grip = "handle",
    .thick = 0.0172,
    .build = [](const PropDraw& d) {
      const double k = d.hand;
      Sink& main = d.m("main");
      // the bar across the palm, bellied where it bears on it
      sweep(main, yz({{-0.042 * k, -0.004}, {-0.02 * k, -0.001}, {0.012 * k, -0.001}, {0.04 * k, -0.004}}), Girth(0.0068 * k, 0.0088 * k), d.sk, {.cols = 7, .caps = true});
      // a ring round each finger where it leaves the hand, and what it strikes with: seen before the fist
      const double Z = 0.041 * k;
      sweep(main, yz({{-0.047 * k, Z - 0.012 * k}, {-0.04 * k, Z}, {-0.02 * k, Z + 0.004 * k}, {0.02 * k, Z + 0.004 * k}, {0.04 * k, Z}, {0.047 * k, Z - 0.012 * k}}), Girth(0.0072 * k, 0.0052 * k), d.sk, {.cols = 6, .caps = true});
      for (double y : {-0.0315, -0.0105, 0.0105, 0.0315}) ball(main, xf({0, y * k, Z + 0.0085 * k}, {0, 0, 0}, {0.0075 * k, 0.0085 * k, 0.0065 * k}), d.sk, {.rows = 5, .cols = 8});
      for (int s : {-1, 1}) sweep(main, {Vec3(0, s * 0.043 * k, -0.002), Vec3(0.001, s * 0.051 * k, 0.012 * k), Vec3(0, s * 0.049 * k, Z - 0.008 * k)}, 0.0048 * k, d.sk, {.cols = 6, .caps = true});
    },
  });

  reg({
    .id = "chain",
    .label = "Length of chain",
    .about = "Seventy centimetres of heavy chain with a turn of it round the fist: it hangs and swings from the hand (the cord `links`). For a gate, a dog or a fight. `Attack`; `Crack` swings it low.",
    .kind = "weapon",
    .filed = filed("ancient medieval-modern wasteland"),
    .channels = {{"main", {.label = "Links", .color = "#6d757b", .kind = "metal"}}, {"end", {.label = "End ring", .color = "#8f979c", .kind = "metal"}}},
    .grip = "handle",
    .thick = 0.026,
    .build = [](const PropDraw& d) {
      // the turn in the fist: links that lie along it, and one across the back of the fingers
      for (int i = 0; i < 6; i++) {
        const double y = -0.055 + i * 0.022, a = i % 2 ? PI / 2 : 0.2;
        sweep(d.m("main"), points(10, [&](int k) { const double b = (k / 10.0) * TAU, x = 0.0105 * cos(b); return Vec3(x * cos(a), y + 0.0185 * sin(b), x * sin(a)); }), 0.0042 * d.hand, d.sk, {.closed = true, .cols = 5});
      }
      const ToSink c = d.part("links");
      links(c("main"), d.sk, 0, CHAIN, 0.0122, 0.0038);
      sweep(c("end"), points(14, [](int k) { const double b = (k / 14.0) * TAU; return Vec3(0.022 * cos(b), 0, CHAIN + 0.02 + 0.022 * sin(b)); }), 0.0046, d.sk, {.closed = true, .cols = 6});
    },
    .cords = {
      {"links", {.about = "the chain below the fist", .at = {0, -0.062, 0}, .out = {0, -1, 0}, .length = CHAIN, .thick = 0.014, .points = 20, .weight = 2.2, .stiff = 0.01, .drag = 0.15, .tip = 0.045, .tipThick = 0.02}},
    },
  });

  reg({
    .id = "brokenbottle",
    .label = "Broken bottle",
    .about = "A bottle held by its neck with the bottom knocked off it: a ring of glass teeth 17 cm out past the thumb. `Stab`, `Attack`.",
    .kind = "weapon",
    .filed = filed("steam-modern wasteland"),
    .channels = {{"main", {.label = "Glass", .color = "#3f6b45", .kind = "glass"}}, {"label", {.label = "Label", .color = "#d9cba4", .kind = "cloth"}}, {"edge", {.label = "Broken edge", .color = "#a9d0b0", .kind = "glass"}}},
    .grip = "handle",
    .thick = 0.029,
    .build = [](const PropDraw& d) {
      const double r = 0.0145 * d.hand;
      const auto tooth = [](double a) { return 0.022 * abs(sin(a * 3.5 + 0.4)) + 0.018 * max(0, sin(a * 1.5)); };
      lathe(d.m("main"), {{r * 0.7, -0.075}, {r * 1.12, -0.075}, {r * 1.12, -0.06}, {r, -0.056}, {r, 0.035}, {0.024, 0.058}, {0.036, 0.078}, {0.0365, 0.12}}, FLAT, d.sk, {.cols = 20});
      lathe(d.m("label"), {{0.037, 0.082}, {0.0374, 0.084}, {0.0374, 0.108}, {0.037, 0.11}}, FLAT, d.sk, {.cols = 20, .arc = V2{0.5, 4.2}});
      // the teeth: the wall runs on to an edge that goes up and down
      lathe(d.m("main"), {{0.0365, 0.119}, {0.0365, 0.128}, {0.0345, 0.119}}, FLAT, d.sk, {.cols = 28, .warp = [&](Vec3& q, double a, int i) { if (i == 1) q.y += tooth(a); }});
      lathe(d.m("edge"), {{0.0366, 0.124}, {0.0355, 0.1315}, {0.0345, 0.124}}, FLAT, d.sk, {.cols = 28, .warp = [&](Vec3& q, double a, int i) { q.y += tooth(a) - (i == 1 ? 0 : 0.0015); }});
    },
  });

  reg({
    .id = "boneclub",
    .label = "Bone club",
    .about = "The thigh bone of something big: the narrow end in the fist and the two knuckles of the joint 42 cm out past the thumb. `Attack`, `Smash`.",
    .kind = "weapon",
    .filed = filed("prehistoric wasteland | fantasy"),
    .channels = {{"main", {.label = "Bone", .color = "#d9ccb0", .kind = "plastic"}}, {"dark", {.label = "Old breaks", .color = "#8a765a", .kind = "plastic"}}, {"wrap", {.label = "Hide wrap", .color = "#6b442c", .kind = "leather"}}},
    .grip = "handle",
    .thick = 0.034,
    .build = [](const PropDraw& d) {
      const double r = 0.0155 * d.hand;
      sweep(d.m("main"), yz({{-0.1, -0.004}, {-0.02, 0}, {0.14, 0.004}, {0.28, 0.002}, {0.38, -0.004}, {0.42, -0.006}}), [&](double f) { return f < 0.4 ? lerp(r, 0.0175, f / 0.4) : lerp(0.0175, 0.034, pow((f - 0.4) / 0.6, 2)); }, d.sk, {.cols = 9, .caps = true});
      // the joint: two knuckles and the pit between them; the small knobs at the other end
      for (int s : {-1, 1}) ball(d.m("main"), xf({s * 0.024, 0.425, -0.012}, {0, 0, 0}, {0.027, 0.034, 0.036}), d.sk, {.rows = 7, .cols = 10});
      ball(d.m("main"), xf({0, 0.392, 0.026}, {0, 0, 0}, {0.024, 0.032, 0.016}), d.sk, {.rows = 6, .cols = 8});
      ball(d.m("dark"), xf({0, 0.452, -0.008}, {0, 0, 0}, {0.012, 0.008, 0.022}), d.sk, {.rows = 4, .cols = 7});
      for (int s : {-1, 1}) ball(d.m("main"), xf({s * 0.012, -0.106, -0.004}, {0, 0, 0}, {0.016, 0.018, 0.019}), d.sk, {.rows = 6, .cols = 8});
      for (int i = 0; i < 6; i++) box(d.m("wrap"), xf({0, -0.052 + i * 0.019, 0}, {0.1, 0, i % 2 ? 0.16 : -0.1}), {r * 2.12, 0.013, r * 2.12}, d.sk);
      if (d.worn >= 2) for (const auto& [y, a] : Line{{0.2, 0.4}, {0.31, 2.2}}) box(d.m("dark"), xf({0.018 * cos(a), y, 0.018 * sin(a)}, {0.5, -a, 0}), {0.003, 0.036, 0.004}, d.sk);
    },
  });

  reg({
    .id = "obsidianclub",
    .label = "Obsidian-edged club",
    .about = "A flat club of hard wood with blades of black volcanic glass set along both its edges (+Z and -Z): 58 cm out past the thumb, a carved band and a wrist loop at its foot. `Attack`, `Slash`, `Smash`.",
    .kind = "weapon",
    .filed = filed("ancient americas | medieval renaissance americas"),
    .channels = {{"main", {.label = "Wood", .color = "#8a5a32", .kind = "plastic"}}, {"blade", {.label = "Obsidian", .color = "#15171b", .kind = "glass"}}, {"paint", {.label = "Painted bands", .color = "#c2452e", .kind = "plastic"}}, {"wrap", {.label = "Cord", .color = "#d3c39a", .kind = "straw"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.014 * d.hand;
      rod(d.m("main"), d.sk, r, -0.1, 0.09, {.flat = 1.15});
      for (int i = 0; i < 7; i++) rod(d.m("wrap"), d.sk, r * 1.08, -0.07 + i * 0.019, -0.058 + i * 0.019, {.flat = 1.15});
      ball(d.m("main"), xf({0, -0.108, 0}, {0, 0, 0}, {r * 1.2, r * 0.9, r * 1.4}), d.sk, {.rows = 4, .cols = 8});
      cut(d.m("main"), d.sk, {{-0.014, 0.075}, {0.014, 0.075}, {0.034, 0.12}, {0.04, 0.35}, {0.042, 0.56}, {0.036, 0.585}, {-0.036, 0.585}, {-0.042, 0.56}, {-0.04, 0.35}, {-0.034, 0.12}}, 0.018, {.m = EDGE});
      for (const auto& [y, h] : Line{{0.135, 0.018}, {0.17, 0.008}, {0.545, 0.018}}) box(d.m("paint"), xf({0, y, 0}), {0.0194, h, 0.074}, d.sk);
      for (int i = 0; i < 4; i++) box(d.m("paint"), xf({0, 0.28 + i * 0.05, 0}, {45 * DEG, 0, 0}), {0.0192, 0.024, 0.024}, d.sk);
      // the blades: square flakes let into a groove down each edge
      for (int s : {-1, 1}) for (int i = 0; i < 7; i++) {
        if (d.worn >= 2 && (i + (s > 0 ? 0 : 3)) % 5 == 2) continue;
        const double y = 0.195 + i * 0.052;
        cut(d.m("blade"), d.sk, {{s * 0.034, y - 0.023}, {s * 0.056, y - 0.021}, {s * 0.061, y - 0.004}, {s * 0.058, y + 0.02}, {s * 0.034, y + 0.023}}, 0.005, {.m = EDGE});
      }
      sweep(d.m("wrap"), {Vec3(0, -0.1, 0), Vec3(0.012, -0.14, 0.02), Vec3(0, -0.18, 0.03), Vec3(-0.014, -0.14, 0.012), Vec3(0, -0.1, 0)}, 0.0028, d.sk, {.cols = 5});
    },
  });

  reg({
    .id = "khopesh",
    .label = "Khopesh",
    .about = "The sickle sword of the river kingdoms, cast in one piece of bronze: a straight shank and then a deep curve, its edge on the outside of it (+Z), 52 cm out past the thumb. `Slash`, `Attack`, beside a `shield`.",
    .kind = "weapon",
    .filed = filed("ancient nile mideast"),
    .channels = {{"blade", {.label = "Bronze", .color = "#b98a4a", .kind = "metal"}}, {"edge", {.label = "Edge", .color = "#e0bd80", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#2f2a28", .kind = "plastic"}}, {"trim", {.label = "Gold", .color = "#dcb04a", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.013 * d.hand;
      rod(d.m("grip"), d.sk, r, -0.08, 0.066, {.flat = 1.25});
      for (double y : {-0.05, -0.008, 0.034}) rod(d.m("trim"), d.sk, r * 1.07, y - 0.004, y + 0.004, {.flat = 1.25});
      ball(d.m("blade"), xf({0, -0.088, 0}, {0, 0, 0}, {0.014, 0.012, 0.022}), d.sk, {.rows = 4, .cols = 8});
      // the spine of it: up, back, and round forward; the blade is broad on the outside of the bend
      const Line mid{{0, 0.06}, {0, 0.17}, {-0.012, 0.21}, {-0.004, 0.27}, {0.03, 0.34}, {0.052, 0.41}, {0.05, 0.48}, {0.026, 0.535}};
      const double wide[] = {0.011, 0.011, 0.012, 0.018, 0.022, 0.022, 0.019, d.worn >= 3 ? 0.014 : 0.009};
      Line edge, back, lip;
      for (int i = 0; i < int(mid.size()); i++) {
        const auto& [z, y] = mid[i];
        const V2 a = mid[max(0, i - 1)], b = mid[min(int(mid.size()) - 1, i + 1)];
        const double far = hypot(b[0] - a[0], b[1] - a[1]), nz = (b[1] - a[1]) / far, ny = -(b[0] - a[0]) / far;
        edge.push_back({z + nz * wide[i], y + ny * wide[i]});
        back.push_back({z - nz * wide[i], y - ny * wide[i]});
        lip.push_back({z + nz * (wide[i] + 0.006), y + ny * (wide[i] + 0.006)});
      }
      cut(d.m("blade"), d.sk, joined({edge, reversed(back)}), 0.0072, {.m = EDGE});
      cut(d.m("edge"), d.sk, joined({{lip.begin() + 3, lip.end()}, reversed({edge.begin() + 3, edge.end()})}), 0.003, {.m = EDGE});
    },
  });

  reg({
    .id = "tomahawk",
    .label = "Tomahawk",
    .about = "A light axe for the hand or the air: a straight haft bound with hide and two feathers on a thong, a small iron head 34 cm out past the thumb, its edge to +Z and a spike behind. `Throw`, `Attack`.",
    .kind = "weapon",
    .filed = filed("renaissance-steam americas frontier | modern"),
    .channels = {{"handle", {.label = "Haft", .color = "#93693c", .kind = "plastic"}}, {"head", {.label = "Head", .color = "#50565c", .kind = "metal"}}, {"edge", {.label = "Edge", .color = "#b4bcc1", .kind = "metal"}}, {"wrap", {.label = "Hide", .color = "#a87a4c", .kind = "leather"}}, {"feather", {.label = "Feathers", .color = "#e8e2d2", .kind = "felt"}}, {"bead", {.label = "Beads", .color = "#2f7fb0", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0128 * d.hand, Y = 0.34;
      haft(d.m("handle"), d.sk, r, -0.1, Y + 0.04, {.swell = 1.1});
      for (int i = 0; i < 6; i++) box(d.m("wrap"), xf({0, 0.075 + i * 0.013, 0}, {0, 0, 0.1}), {r * 1.9, 0.01, r * 2.5}, d.sk);
      cut(d.m("head"), d.sk, {{-0.018, Y - 0.018}, {-0.018, Y + 0.018}, {0.018, Y + 0.018}, {0.05, Y + 0.026}, {0.05, Y - 0.032}, {0.018, Y - 0.018}}, 0.026, {.m = EDGE});
      cut(d.m("edge"), d.sk, {{0.048, Y + 0.027}, {0.083, Y + 0.036}, {0.09, Y + 0.002}, {0.088, Y - 0.03}, {0.08, Y - 0.05}, {0.048, Y - 0.033}}, 0.007, {.m = EDGE});
      sweep(d.m("head"), yz({{Y, -0.015}, {Y + 0.002, -0.045}, {Y - 0.006, -0.085}}), [](double f) { return 0.0095 * (1 - 0.9 * f); }, d.sk, {.cols = 5, .caps = true});
      // the thong and what hangs on it
      for (int i : {0, 1}) {
        const double z = i ? -0.01 : 0.012;
        if (d.worn >= 3 && i) continue;
        const Vec3 a(0.006, 0.07, z), b(0.022 + 0.01 * i, 0.03, z * 1.8), c(0.026 + 0.014 * i, -0.02, z * 2.2);
        sweep(d.m("wrap"), {a, b}, 0.0018, d.sk, {.cols = 4});
        ball(d.m("bead"), xf(b.toArray(), {0, 0, 0}, 0.0052), d.sk, {.rows = 4, .cols = 6});
        cut(d.m("feather"), d.sk, {{0, 0.01}, {0.009, -0.012}, {0.011, -0.05}, {0, -0.09}, {-0.01, -0.05}, {-0.008, -0.012}}, 0.0016, {.m = xf(c.toArray(), {0, 0.6 + i, 0.18})});
      }
    },
  });

  reg({
    .id = "chainblade",
    .label = "Chain blade",
    .about = "A sword that is a saw: an engine block with a guard over the fist, and 62 cm of bar with a toothed chain running round it, its teeth to +Z and -Z. `Slash`, `Attack`, `GreatSlash`.",
    .kind = "weapon",
    .filed = filed("scifi wasteland | horror"),
    .channels = {{"main", {.label = "Housing", .color = "#8a2a22", .kind = "metal"}}, {"bar", {.label = "Bar", .color = "#5b636a", .kind = "metal"}}, {"teeth", {.label = "Chain", .color = "#c2c9cd", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#1d1f22", .kind = "rubber"}}, {"glow", {.label = "Lamp", .color = "#ff9a3a", .kind = "glow"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0145 * d.hand;
      rod(d.m("grip"), d.sk, r, -0.1, 0.07, {.flat = 1.2});
      for (int i = 0; i < 5; i++) rod(d.m("grip"), d.sk, r * 1.09, -0.075 + i * 0.03, -0.065 + i * 0.03, {.flat = 1.2});
      // the housing over the thumb, the guard down before the fingers, a pipe out of its back
      cut(d.m("main"), d.sk, {{-0.06, 0.07}, {0.055, 0.07}, {0.06, 0.1}, {0.05, 0.185}, {-0.05, 0.185}, {-0.066, 0.13}}, 0.046, {.m = EDGE});
      sweep(d.m("main"), yz({{0.085, 0.05}, {0.05, 0.068}, {-0.06, 0.064}, {-0.098, 0.036}, {-0.102, 0}}), Girth(0.0125, 0.0045), d.sk, {.cols = 4, .caps = true, .up = DOWN});
      for (int i = 0; i < 3; i++) box(d.m("bar"), xf({0.0236, 0.105 + i * 0.02, -0.01}), {0.002, 0.008, 0.06}, d.sk);
      for (double dz : {0.0, 0.018}) sweep(d.m("bar"), {Vec3(-0.012, 0.12 + dz, -0.055), Vec3(-0.012, 0.125 + dz, -0.084), Vec3(-0.012, 0.155 + dz, -0.094)}, 0.0068, d.sk, {.cols = 7, .caps = true});
      ball(d.m(d.worn >= 3 ? "bar" : "glow"), xf({-0.0235, 0.15, 0.024}, {0, 0, 0}, {0.004, 0.008, 0.008}), d.sk, {.rows = 4, .cols = 8});
      // the bar and the chain round it
      const double W = 0.026, T = 0.72, B = 0.18;
      Line up, down;
      for (int i = 0; i < 13; i++) up.push_back({W, lerp(B, T, i / 12.0)}), down.push_back({-W, lerp(T, B, i / 12.0)});
      const Line loop = joined({up, arc(0, T, W, 15, 165, 6), down});
      cut(d.m("bar"), d.sk, joined({{{-W + 0.003, B}, {W - 0.003, B}}, arc(0, T, W - 0.003, 0, 180, 8)}), 0.009, {.m = EDGE});
      for (double y : {0.3, 0.42, 0.54}) box(d.m("main"), xf({0, y, 0}), {0.0105, 0.05, 0.014}, d.sk);
      for (int i = 0; i + 1 < int(loop.size()); i++) for (double f : {0.25, 0.75}) {
        if (d.worn >= 2 && i % 9 == 4) continue;
        const auto& [z0, y0] = loop[i];
        const auto& [z1, y1] = loop[i + 1];
        const double z = lerp(z0, z1, f), y = lerp(y0, y1, f), a = atan2(y1 - y0, z1 - z0);
        Line tooth;
        for (const auto& [p, q] : Line{{-0.009, -0.004}, {0.009, -0.004}, {0.006, 0.004}, {0.003, -0.012 + 0.02 * 1.05}, {-0.004, 0.003}}) tooth.push_back({z + p * cos(a) + q * sin(a), y + p * sin(a) - q * cos(a)});
        cut(d.m("teeth"), d.sk, tooth, 0.0062, {.m = EDGE});
      }
    },
  });

  reg({
    .id = "vibroknife",
    .label = "Vibro knife",
    .about = "A fighting knife with a cell in its hilt and an edge that hums: a ribbed grip, a stub of a guard and a clipped blade 23 cm out past the thumb with a lit line along its edge (+Z). `Stab`, `Slash`, `Attack`.",
    .kind = "weapon",
    .filed = filed("scifi"),
    .channels = {{"blade", {.label = "Blade", .color = "#6f7a84", .kind = "metal"}}, {"glow", {.label = "Edge", .color = "#5ad7ff", .kind = "glow"}}, {"grip", {.label = "Grip", .color = "#1f2329", .kind = "rubber"}}, {"trim", {.label = "Cell & guard", .color = "#aab2b8", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.013 * d.hand;
      rod(d.m("grip"), d.sk, r, -0.07, 0.056, {.flat = 1.3});
      for (int i = 0; i < 5; i++) rod(d.m("grip"), d.sk, r * 1.1, -0.056 + i * 0.022, -0.047 + i * 0.022, {.flat = 1.3});
      rod(d.m("trim"), d.sk, r * 1.02, -0.088, -0.068, {.flat = 1.3});
      box(d.m("glow"), xf({0, -0.0895, 0}), {0.008, 0.002, 0.016}, d.sk);
      box(d.m("trim"), xf({0, 0.063, 0.004}), {0.024, 0.016, 0.056}, d.sk);
      cut(d.m("blade"), d.sk, {{-0.014, 0.07}, {0.014, 0.07}, {0.0145, 0.21}, {0.006, 0.262}, {-0.004, 0.24}, {-0.014, 0.215}}, 0.0062, {.m = EDGE});
      cut(d.m("trim"), d.sk, {{-0.009, 0.08}, {-0.002, 0.08}, {-0.002, 0.18}, {-0.009, 0.195}}, 0.0076, {.m = EDGE});
      if (d.worn < 3) cut(d.m("glow"), d.sk, {{0.0135, 0.076}, {0.0172, 0.076}, {0.0176, 0.211}, {0.0075, 0.27}, {0.0055, 0.262}, {0.0142, 0.209}}, 0.0024, {.m = EDGE});
    },
  });
}
}  // namespace fx
