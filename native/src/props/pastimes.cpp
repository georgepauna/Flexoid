#include "pastimes.h"

#include "arms.h"
#include "ranged.h"

// The rest of the armoury, and what the days off are for: a shield one lives behind, a cane with a secret, guns for a
// whale and for a rhinoceros that has to be moved; a kite, a hoop, the pipes.

namespace fx::props {
namespace {

/** The same size all ways: a ball `r` thick where it is put. (`round` in TypeScript.) */
Mat4 sized(double r) { return xf({0, 0, 0}, {0, 0, 0}, {r, r, r}); }
/** A thing that hangs from the fist by what is over its top: built standing on its foot, `drop` under the fist. */
Mat4 under(double drop) { return xf({0, 0, drop}, {-90 * DEG, 0, 0}); }
/** Along the barrel of a gun: a lathe's own axis laid along +Z at height `y`. */
Mat4 bore(double y, double z = 0) { return xf({0, y, z}, {90 * DEG, 0, 0}); }

/** A long gun of the first kinds: a straight stock with a round barrel in it, the grip in the fist, its muzzle `end` ahead. */
void handgonne(Sink& stock, Sink& barrel, const Skin& sk, double hand, double end, double r) {
  const double Y = RIFLE.muzzle[1];
  box(stock, xf({0, -0.01, -0.004}, {-24 * DEG, 0, 0}), {0.03 * hand, 0.096, 0.04}, sk);
  cut(stock, sk, {{-0.06, 0.028}, {-0.06, Y + 0.004}, {-0.2, 0.062}, {-0.33, 0.034}, {-0.35, -0.052}, {-0.31, -0.07}, {-0.16, -0.004}}, 0.04, {.m = EDGE});
  cut(stock, sk, {{-0.07, 0.03}, {-0.07, Y - 0.002}, {end - 0.08, Y - 0.004}, {end - 0.08, Y - 0.03}, {0.14, 0.018}, {0.1, 0.028}}, 0.038, {.m = EDGE});
  lathe(barrel, {{0, -0.05}, {r * 1.3, -0.048}, {r * 1.34, 0.06}, {r * 1.02, 0.12}, {r, end - 0.03}, {r * 1.24, end - 0.022}, {r * 1.26, end}, {r * 0.6, end}, {r * 0.55, end - 0.05}, {0, end - 0.05}}, bore(Y), sk, {.cols = 14});
}

/** A long gun of today or later, the grip in the fist and a skeleton of a stock to the shoulder: what the four below have in common. */
void modernGrip(Sink& frame, Sink& grip, const Skin& sk, double hand) {
  const double Y = RIFLE.muzzle[1];
  box(grip, xf({0, -0.012, -0.004}, {-16 * DEG, 0, 0}), {0.028 * hand, 0.106, 0.038}, sk);
  guard(frame, sk);
  box(frame, xf({0, Y - 0.008, 0.05}), {0.036, 0.052, 0.24}, sk);
  sweep(frame, {{0, Y - 0.004, -0.06}, {0, Y - 0.012, -0.3}}, Girth(0.012, 0.012), sk, {.cols = 7, .caps = true});
  cut(grip, sk, {{-0.27, Y + 0.012}, {-0.335, Y + 0.004}, {-0.335, -0.066}, {-0.315, -0.066}, {-0.27, Y - 0.034}}, 0.032, {.m = EDGE});
}

/** The hinge of a pavise's stay: to the left and up from the grip. */
constexpr V2 STAY{0.1, 0.15};

/** `x` to a power, its sign kept: what squares a ball. */
double squared(double x, double p) { return sign(x) * pow(abs(x), p); }

}  // namespace
}  // namespace fx::props

namespace fx {
void bring_props_pastimes() {
  using namespace props;

  // ------------------------------------------------------------------------------------------------ arms

  reg({
    .id = "pavise",
    .label = "Pavise",
    .about = "A shield to stand behind while a crossbow is wound: painted boards 1.12 m high and 56 cm across with a ridge down the middle, a grip behind it for the fist and a stay that swings out (part `stay`) to stand it on the ground with. `PlantShield`, `AimBehind`, `TakeUpShield`; `ShieldGuard`, `ShieldBlock`.",
    .kind = "weapon",
    .filed = filed("medieval renaissance europe"),
    .channels = {{"main", {.label = "Face", .color = "#2f5a8a", .kind = "leather"}}, {"second", {.label = "Ridge & border", .color = "#d9c08a", .kind = "plastic"}}, {"wood", {.label = "Boards behind", .color = "#9a7646", .kind = "plastic"}}, {"strap", {.label = "Straps", .color = "#4a2f22", .kind = "leather"}}, {"metal", {.label = "Rivets", .color = "#8d9499", .kind = "metal"}}},
    .grip = "handle",
    .thick = 0.027,
    .build = [](const PropDraw& d) {
      const double Y1 = 0.5, Y0 = -0.62, W = 0.28, Z = 0.075 * d.hand;
      const auto at = [&](double x, double y, double o) { return Vec3(x, y, Z + 0.055 * exp(-pow(x / 0.055, 2)) - 0.42 * x * x + o); };
      const auto top = [&](double x) { return Y1 - 0.12 * pow(max(0, abs(x) / W - 0.45), 2); };
      const auto stiff = [&] { return d.sk; };
      // the board, before and behind; the ridge with a keel at the top; a border
      const auto face = [&](Sink& sink, double x0, double x1, double y0, const Fn<double(double x)>& y1, double o, bool back = false) {
        sheet(sink, 14, max(4, int(round((x1 - x0) * 60))), [&](double u, double v, Vec3& q) {
          const double x = lerp(back ? x1 : x0, back ? x0 : x1, u);
          q = at(x, lerp(y0, y1(x), v), o);
        }, stiff, Vec3(0, 0, back ? -1 : 1));
      };
      face(d.m("main"), -W, W, Y0, top, 0.006);
      face(d.m("wood"), -W, W, Y0, top, -0.006, true);
      face(d.m("second"), -0.034, 0.034, Y0 + 0.01, [&](double x) { return top(x) - 0.01; }, 0.0085);
      List<Vec3> rim;
      for (int i = 0; i < 13; i++) { const double x = lerp(-W, W, i / 12.0); rim.push_back(at(x, top(x), 0)); }
      rim.push_back(at(W, 0.1, 0)), rim.push_back(at(W, -0.3, 0));
      for (int i = 0; i < 13; i++) rim.push_back(at(lerp(W, -W, i / 12.0), Y0, 0));
      rim.push_back(at(-W, -0.3, 0)), rim.push_back(at(-W, 0.1, 0));
      sweep(d.m("second"), rim, Girth(0.0095, 0.0115), d.sk, {.closed = true, .cols = 6});
      // a painted charge that is nobody's: three bands slanting, both ways from the ridge
      for (int i = 0; i < 3; i++) for (int s : {1, -1}) if (!(d.worn >= 2 && i == 1 && s > 0)) sheet(d.m("second"), 6, 6, [&](double u, double v, Vec3& q) {
        const double x = s * lerp(0.045, W - 0.03, s > 0 ? u : 1 - u), y = 0.2 - i * 0.2 + (abs(x) - 0.05) * 0.55;
        q = at(x, y + lerp(-0.035, 0.035, v), 0.0078);
      }, stiff, Vec3(0, 0, 1));
      // the grip and what holds it; the stay, folded up behind
      rod(d.m("strap"), d.sk, 0.0135 * d.hand, -0.075, 0.075);
      for (int s : {1, -1}) sweep(d.m("strap"), {{0, s * 0.07, 0}, {0, s * 0.095, Z * 0.5}, {0, s * 0.11, Z + 0.03}}, Girth(0.017, 0.004), d.sk, {.cols = 6, .up = Vec3(0, 0, 1)});
      sweep(d.part("stay")("wood"), {at(STAY[0], STAY[1], -0.016), at(STAY[0], -0.6, -0.016)}, Girth(0.014, 0.009), d.sk, {.cols = 6, .caps = true});
      ball(d.m("metal"), xf(at(STAY[0], STAY[1], -0.014).toArray(), {0, 0, 0}, {0.02, 0.013, 0.016}), d.sk, {.rows = 4, .cols = 9});
      for (double y : {0.32, -0.16}) for (int s : {1, -1}) ball(d.m("metal"), xf(at(s * 0.16, y, 0.008).toArray(), {0, 0, 0}, {0.011, 0.011, 0.006}), d.sk, {.rows = 4, .cols = 9});
    },
    .moves = {{"stay", {.about = "the stay behind it, swung out to the ground", .at = {STAY[0], STAY[1], 0.059}, .turn = V3{22, 0, 0}}}},
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, -0.63, 0.05}}, {"up", {0, 1, 0}}}; },
  });

  reg({
    .id = "kukri",
    .label = "Bent knife",
    .about = "A broad knife from the hills that bends forward and is heavy past the bend, 31 cm of blade, a notch by the grip: as good for a branch as for the other thing. `Slash`, `Attack`, `Stab`; `Chop`.",
    .kind = "weapon",
    .filed = filed("medieval-modern southasia | wasteland fantasy"),
    .channels = {{"blade", {.label = "Blade", .color = "#b3babf", .kind = "metal"}}, {"edge", {.label = "Edge", .color = "#dfe5e8", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#3a2418", .kind = "plastic"}}, {"trim", {.label = "Collar & cap", .color = "#b8923f", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double g = 0.0135 * d.hand;
      sweep(d.m("grip"), {{0, -0.068, 0.006}, {0, -0.03, 0}, {0, 0.03, 0}, {0, 0.06, 0.002}}, [&](double f) { return Girth(g * (0.92 + 0.12 * sin(f * 9)), g * (1.12 + 0.16 * sin(f * 9))); }, d.sk, {.cols = 9, .caps = true, .up = Vec3(1, 0, 0)});
      for (double y : {-0.012, 0.012}) rod(d.m("trim"), d.sk, g * 1.13, y - 0.002, y + 0.002);
      lathe(d.m("trim"), {{0, -0.078}, {g * 1.25, -0.074}, {g * 1.3, -0.066}, {g * 1.05, -0.06}}, xf({0, 0, 0.004}), d.sk, {.cols = 10});
      box(d.m("trim"), xf({0, 0.064, 0.002}), {0.02, 0.01, 0.032}, d.sk);
      const double tip = d.worn >= 3 ? 0.33 : 0.372;
      const Line back = {{-0.012, 0.066}, {-0.014, 0.12}, {-0.006, 0.175}, {0.014, 0.24}, {0.034, 0.31}, {0.052, tip}};
      const Line front = {{0.066, 0.32}, {0.066, 0.27}, {0.054, 0.215}, {0.034, 0.165}, {0.02, 0.115}, {0.018, 0.092}, {0.01, 0.087}, {0.017, 0.082}, {0.016, 0.066}};
      cut(d.m("blade"), d.sk, joined({back, front}), 0.0062, {.m = EDGE});
      cut(d.m("edge"), d.sk, {{0.052, tip}, {0.068, 0.32}, {0.0685, 0.27}, {0.057, 0.212}, {0.037, 0.162}, {0.031, 0.166}, {0.049, 0.218}, {0.0585, 0.272}, {0.058, 0.316}}, 0.0036, {.m = EDGE});
    },
  });

  reg({
    .id = "swordcane",
    .label = "Sword cane",
    .about = "A black walking stick with a silver knob, and in it a thin blade 48 cm long, drawn: the knob and the upper stick are the hilt, the blade is out past the thumb. The rest of the stick stays in the other hand, or on the pavement. `Stab`, `Parry`, `Slash`.",
    .kind = "weapon",
    .filed = filed("sail-machine europe"),
    .channels = {{"main", {.label = "Stick", .color = "#1f1a18", .kind = "plastic"}}, {"trim", {.label = "Knob & collar", .color = "#c9ccd0", .kind = "metal"}}, {"blade", {.label = "Blade", .color = "#b9c0c4", .kind = "metal"}}},
    .grip = "handle",
    .thick = 0.025,
    .build = [](const PropDraw& d) {
      lathe(d.m("main"), {{0.0112, -0.1}, {0.012, 0}, {0.0118, 0.12}}, FLAT, d.sk, {.cols = 12});
      lathe(d.m("trim"), {{0, -0.145}, {0.013, -0.141}, {0.0195, -0.128}, {0.0195, -0.118}, {0.0125, -0.106}, {0.0135, -0.1}, {0.0125, -0.094}}, FLAT, d.sk, {.cols = 14});
      lathe(d.m("trim"), {{0.0122, 0.108}, {0.0138, 0.111}, {0.0138, 0.121}, {0.0122, 0.124}, {0, 0.124}}, FLAT, d.sk, {.cols = 14});
      const double end = d.worn >= 3 ? 0.5 : 0.6;
      sweep(d.m("blade"), {{0, 0.12, 0}, {0, end - 0.06, 0}, {0, end, 0}}, [](double f) { const double k = f < 0.9 ? 1 - 0.3 * f : (1 - f) * 7.3; return Girth(0.0034 * k, 0.0068 * k); }, d.sk, {.cols = 4, .caps = true, .up = Vec3(1, 0, 0)});
      if (d.worn >= 2) rod(d.m("main"), d.sk, 0.0072, 0.2, 0.203, {.segs = 6});
    },
  });

  reg({
    .id = "handdart",
    .label = "Throwing dart",
    .about = "A heavy dart 34 cm long with a lead weight and three feathers, thrown from the hand: five of them hung behind a shield once; the light ones went to the taverns. `ThrowSpear`, `Throw`, `Stab`.",
    .kind = "weapon",
    .filed = filed("ancient medieval | modern"),
    .channels = {{"main", {.label = "Shaft", .color = "#a5804f", .kind = "plastic"}}, {"metal", {.label = "Head", .color = "#8d9499", .kind = "metal"}}, {"lead", {.label = "Weight", .color = "#5b6167", .kind = "metal"}}, {"feather", {.label = "Feathers", .color = "#b5382e", .kind = "felt"}}},
    .grip = "handle",
    .thick = 0.018,
    .build = [](const PropDraw& d) {
      rod(d.m("main"), d.sk, 0.0068, -0.16, 0.05);
      lathe(d.m("lead"), {{0.0068, 0.03}, {0.0125, 0.046}, {0.0135, 0.062}, {0.009, 0.082}, {0.006, 0.088}}, FLAT, d.sk, {.cols = 12});
      rod(d.m("metal"), d.sk, 0.0045, 0.085, 0.14);
      lathe(d.m("metal"), {{0.0045, 0.14}, {0.0105, 0.146}, {0.0045, 0.172}, {0, 0.185}}, FLAT, d.sk, {.cols = 4});
      for (int i = 0; i < 3; i++) if (!(d.worn >= 2 && i == 2)) cut(d.m("feather"), d.sk, {{0.005, -0.155}, {0.024, -0.168}, {0.027, -0.12}, {0.02, -0.092}, {0.005, -0.078}}, 0.0016, {.m = xf({0, 0, 0}, {0, (i / 3.0) * TAU, 0})});
      lathe(d.m("main"), {{0.0068, -0.158}, {0.0085, -0.162}, {0.0085, -0.17}, {0, -0.172}}, FLAT, d.sk, {.cols = 8});
    },
  });

  reg({
    .id = "throwstar",
    .label = "Throwing star",
    .about = "A flat star of blackened steel with four ground points and a hole in the middle, 10 cm across, held by one point between thumb and finger. Most of them end in the door. `Throw`.",
    .kind = "weapon",
    .filed = filed("medieval renaissance eastasia | modern scifi"),
    .channels = {{"main", {.label = "Steel", .color = "#3a3f45", .kind = "metal"}}, {"edge", {.label = "Ground edges", .color = "#b9c0c4", .kind = "metal"}}},
    .grip = "item",
    .pinch = true,
    .build = [](const PropDraw& d) {
      const double R = 0.05, C = 0.046;
      const auto P = [&](int k, double r) -> V2 { const double a = (k / 8.0) * TAU + TAU / 4; return {r * cos(a), C + r * sin(a)}; };
      const int n = d.worn >= 3 ? 3 : 4;
      Line star;
      for (int k = 0; k < 8; k++) star.push_back(P(k, k % 2 ? 0.0185 : k / 2 >= n ? 0.028 : R));
      const Mat4 M = xf({0, 0, 0}, {0, 90 * DEG, 0});
      cut(d.m("main"), d.sk, star, 0.0032, {.m = M});
      for (int k = 0; k < 8; k += 2) {
        if (k / 2 >= n) continue;
        const V2 tip = P(k, R + 0.0004), a = P(k - 1 + 8, 0.0185), b = P(k + 1, 0.0185), c = P(k, 0.032);
        for (const V2& s : {a, b}) cut(d.m("edge"), d.sk, {tip, {lerp(tip[0], s[0], 0.92), lerp(tip[1], s[1], 0.92)}, {lerp(c[0], s[0], 0.45), lerp(c[1], s[1], 0.45)}}, 0.0038, {.m = M});
      }
      cyl(d.m("edge"), M * xf({0, C, 0}, {90 * DEG, 0, 0}), 0.0072, 0.0072, 0.0037, d.sk, 14);
      cyl(d.m("main"), M * xf({0, C, 0}, {90 * DEG, 0, 0}), 0.0052, 0.0052, 0.0042, d.sk, 12);
    },
  });

  reg({
    .id = "matchlock",
    .label = "Matchlock",
    .about = "The gun before there was a flint in it: a long heavy barrel in a plain stock and a crooked arm that holds a smouldering cord (`cock` brings it down into the pan). Held as the `rifle` is; it does not like rain, or powder, or its owner. `AimRifle`, `FireRifle`.",
    .kind = "weapon",
    .filed = filed("renaissance sail | medieval eastasia southasia"),
    .channels = {{"wood", {.label = "Stock", .color = "#7a5230", .kind = "plastic"}}, {"main", {.label = "Barrel & lock", .color = "#4a4f56", .kind = "metal"}}, {"trim", {.label = "Bands", .color = "#b8923f", .kind = "metal"}}, {"cord", {.label = "Match cord", .color = "#c9b48a", .kind = "straw"}}, {"glow", {.label = "Ember", .color = "#ff7a2a", .kind = "glow"}}},
    .grip = "handle",
    .thick = FistGirth(0.03, 0.043),
    .build = [](const PropDraw& d) {
      const double Y = RIFLE.muzzle[1], END = 0.96;
      Sink& wood = d.m("wood");
      handgonne(wood, d.m("main"), d.sk, d.hand, END, 0.0115);
      for (double z : {0.3, 0.56, 0.84}) box(d.m("trim"), xf({0, Y - 0.013, z}), {0.043, 0.042, 0.016}, d.sk);
      box(d.m("main"), xf({-0.0205, 0.052, 0.03}), {0.004, 0.026, 0.15}, d.sk);
      box(d.m("main"), xf({-0.026, Y + 0.004, 0.0}), {0.014, 0.008, 0.026}, d.sk);
      box(d.m("main"), xf({-0.026, Y + 0.014, -0.012}), {0.012, 0.014, 0.003}, d.sk);
      sweep(d.m("main"), {{0, 0.02, 0.05}, {0, -0.03, 0.038}, {0, -0.045, 0.01}}, 0.0034, d.sk, {.cols = 6, .caps = true});
      const ToSink K = d.part("cock");
      sweep(K("main"), {{-0.026, 0.058, 0.06}, {-0.027, 0.09, 0.078}, {-0.027, 0.118, 0.066}, {-0.027, 0.124, 0.046}}, [](double f) { return 0.0046 - 0.0014 * f; }, d.sk, {.cols = 7, .caps = true});
      if (d.worn < 3) {
        sweep(K("cord"), {{-0.027, 0.113, 0.028}, {-0.027, 0.124, 0.044}, {-0.029, 0.13, 0.066}, {-0.04, 0.11, 0.1}}, 0.0035, d.sk, {.cols = 6, .caps = true});
        ball(K("glow"), xf({-0.027, 0.111, 0.025}) * sized(0.0044), d.sk, {.rows = 5, .cols = 7});
      }
      List<Vec3> wound;
      for (int i = 0; i < 30; i++) { const double a = i * 0.72; wound.emplace_back(0.024 * cos(a), Y - 0.02 + 0.026 * sin(a), -0.13 - i * 0.0022); }
      sweep(d.m("cord"), wound, 0.0034, d.sk, {.cols = 5, .caps = true});
      box(d.m("trim"), xf({0, 0.0, -0.345}, {0.12, 0, 0}), {0.042, 0.11, 0.008}, d.sk);
    },
    .moves = {{"cock", {.about = "the crooked arm, down into the pan", .at = {-0.024, 0.058, 0.06}, .turn = V3{-38, 0, 0}}}},
    .spots = [](const SpotsFor&) -> Spots { return {{"muzzle", {0, RIFLE.muzzle[1], 0.96}}}; },
  });

  reg({
    .id = "handcannon",
    .label = "Hand cannon",
    .about = "A short bronze barrel as thick as an arm on the end of a pole, a hook under it to hang it over a wall by: the tail under the arm, and somebody else to touch it off. The first gun there was, and nobody was sure about it. `AimRifle`, `FireRifle`.",
    .kind = "weapon",
    .filed = filed("medieval renaissance"),
    .channels = {{"main", {.label = "Bronze", .color = "#9a7a3f", .kind = "metal"}}, {"wood", {.label = "Pole", .color = "#7a5230", .kind = "plastic"}}, {"metal", {.label = "Bands & hook", .color = "#3f464c", .kind = "metal"}}, {"dark", {.label = "Bore", .color = "#17130f", .kind = "felt"}}},
    .grip = "handle",
    .thick = 0.032,
    .build = [](const PropDraw& d) {
      const double Y = RIFLE.muzzle[1];
      box(d.m("wood"), xf({0, 0.0, 0.0}, {-14 * DEG, 0, 0}), {0.03 * d.hand, 0.11, 0.034}, d.sk);
      sweep(d.m("wood"), {{0, 0.03, -0.44}, {0, 0.052, -0.2}, {0, Y, 0.02}, {0, Y, 0.34}}, [](double f) { return 0.0195 + 0.003 * f; }, d.sk, {.cols = 10, .caps = true});
      lathe(d.m("main"), {{0.024, 0.28}, {0.036, 0.285}, {0.04, 0.3}, {0.036, 0.312}, {0.036, 0.42}, {0.04, 0.428}, {0.04, 0.444}, {0.033, 0.452}, {0.031, 0.62}, {0.04, 0.632}, {0.043, 0.65}, {0.04, 0.664}, {0.019, 0.664}, {0.0185, 0.56}}, bore(Y), d.sk, {.cols = 20});
      lathe(d.m("dark"), {{0.0186, 0.57}, {0, 0.565}}, bore(Y), d.sk, {.cols = 14});
      for (double z : {0.16, 0.24}) lathe(d.m("metal"), {{0.0225, z - 0.012}, {0.0265, z - 0.01}, {0.0265, z + 0.01}, {0.0225, z + 0.012}}, bore(Y), d.sk, {.cols = 14});
      if (d.worn < 3) cut(d.m("metal"), d.sk, {{0.35, Y - 0.03}, {0.4, Y - 0.03}, {0.39, Y - 0.1}, {0.37, Y - 0.112}, {0.358, Y - 0.1}}, 0.014, {.m = EDGE});
      cyl(d.m("dark"), xf({0, Y + 0.0362, 0.35}), 0.005, 0.005, 0.0012, d.sk, 9);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"muzzle", {0, RIFLE.muzzle[1], 0.664}}}; },
  });

  reg({
    .id = "pepperspray",
    .label = "Pepper spray",
    .about = "A small can with a flip-up guard over a red button, its nozzle ahead (+Z) over the forefinger: it lives in a coat pocket and is found there by surprise. `AimPistol`.",
    .kind = "weapon",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Can", .color = "#1f2226", .kind = "metal"}}, {"band", {.label = "Label", .color = "#d8b02c", .kind = "plastic"}}, {"button", {.label = "Button & flap", .color = "#c8241f", .kind = "plastic"}}},
    .grip = "handle",
    .thick = 0.036,
    .build = [](const PropDraw& d) {
      lathe(d.m("main"), {{0, -0.062}, {0.0155, -0.062}, {0.018, -0.058}, {0.018, 0.042}, {0.0145, 0.05}, {0.0125, 0.052}}, FLAT, d.sk, {.cols = 18});
      if (d.worn < 3) lathe(d.m("band"), {{0.0181, -0.044}, {0.0185, -0.043}, {0.0185, 0.022}, {0.0181, 0.023}}, FLAT, d.sk, {.cols = 18});
      lathe(d.m("main"), {{0.0125, 0.05}, {0.0155, 0.052}, {0.0155, 0.068}, {0.013, 0.071}, {0, 0.071}}, FLAT, d.sk, {.cols = 16});
      box(d.m("button"), xf({0, 0.074, 0.001}), {0.012, 0.008, 0.016}, d.sk);
      cyl(d.m("band"), xf({0, 0.062, 0.017}, {90 * DEG, 0, 0}), 0.0028, 0.0036, 0.006, d.sk, 8);
      if (d.worn < 2) box(d.m("button"), xf({0, 0.081, -0.012}, {-0.9, 0, 0}), {0.015, 0.0022, 0.022}, d.sk);
      for (int i = 0; i < 3; i++) box(d.m("main"), xf({0, -0.026 + i * 0.012, 0.0186}), {0.012 - i * 0.002, 0.003, 0.001}, d.sk);
    },
  });

  reg({
    .id = "tranqgun",
    .label = "Tranquilliser gun",
    .about = "A light air rifle with a gas cylinder under its barrel, a sight on top and a dart with a pink tuft half out of the breech: what moves a bear out of a kindergarten. Held as the `rifle` is. `AimRifle`, `FireRifle`, `Reload`.",
    .kind = "weapon",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Action", .color = "#3a4046", .kind = "metal"}}, {"wood", {.label = "Stock & grip", .color = "#4f6a52", .kind = "plastic"}}, {"gas", {.label = "Cylinder", .color = "#c9ced3", .kind = "metal"}}, {"dart", {.label = "Tuft", .color = "#e0508a", .kind = "fur"}}, {"glass", {.label = "Sight", .color = "#7fb0c0", .kind = "glass"}}},
    .grip = "handle",
    .thick = FistGirth(0.028, 0.04),
    .build = [](const PropDraw& d) {
      const double Y = RIFLE.muzzle[1], Z = RIFLE.muzzle[2];
      Sink& action = d.m("main");
      modernGrip(action, d.m("wood"), d.sk, d.hand);
      lathe(d.m("main"), {{0, 0.12}, {0.0125, 0.12}, {0.0125, Z}, {0.0085, Z}, {0.0082, Z - 0.04}, {0, Z - 0.04}}, bore(Y), d.sk, {.cols = 12});
      lathe(d.m("gas"), {{0, 0.17}, {0.012, 0.172}, {0.0155, 0.182}, {0.0155, 0.42}, {0.01, 0.44}, {0, 0.444}}, bore(Y - 0.032), d.sk, {.cols = 14});
      box(d.m("wood"), xf({0, Y - 0.05, 0.31}), {0.034, 0.022, 0.2}, d.sk);
      for (double z : {0.2, 0.43}) box(d.m("main"), xf({0, Y - 0.016, z}), {0.034, 0.05, 0.012}, d.sk);
      lathe(d.m("main"), {{0.0145, -0.05}, {0.017, -0.048}, {0.017, 0.0}, {0.0125, 0.02}, {0.0125, 0.09}, {0.018, 0.11}, {0.018, 0.14}, {0.0155, 0.14}}, bore(Y + 0.046), d.sk, {.cols = 14});
      lathe(d.m("glass"), {{0.0156, 0.134}, {0, 0.136}}, bore(Y + 0.046), d.sk, {.cols = 12});
      lathe(d.m("glass"), {{0, -0.046}, {0.0146, -0.044}}, bore(Y + 0.046), d.sk, {.cols = 12});
      for (double z : {0.02, 0.07}) box(d.m("main"), xf({0, Y + 0.026, z}), {0.012, 0.02, 0.012}, d.sk);
      if (d.worn < 2) ball(d.m("dart"), xf({-0.024, Y + 0.004, 0.07}, {0, 0, 0.2}, {0.012, 0.009, 0.013}), d.sk, {.rows = 5, .cols = 9});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"muzzle", RIFLE.muzzle}}; },
  });

  reg({
    .id = "harpoongun",
    .label = "Harpoon gun",
    .about = "An underwater gun: a pistol grip at the back of a long tube with two bands of rubber, a barbed spear out of its front to 1.05 m and a line on a reel under it. The hand on the grip, the other on the tube. `AimRifle`, `FireRifle`.",
    .kind = "weapon",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Tube", .color = "#2f3a44", .kind = "metal"}}, {"grip", {.label = "Grip & muzzle", .color = "#17191c", .kind = "rubber"}}, {"spear", {.label = "Spear", .color = "#c9ced3", .kind = "metal"}}, {"band", {.label = "Rubbers", .color = "#c8a02c", .kind = "rubber"}}, {"line", {.label = "Line & reel", .color = "#e06a2a", .kind = "straw"}}},
    .grip = "handle",
    .thick = FistGirth(0.028, 0.04),
    .build = [](const PropDraw& d) {
      const double Y = RIFLE.muzzle[1], END = 0.74;
      box(d.m("grip"), xf({0, -0.012, -0.004}, {-14 * DEG, 0, 0}), {0.028 * d.hand, 0.108, 0.038}, d.sk);
      guard(d.m("grip"), d.sk);
      box(d.m("grip"), xf({0, Y - 0.014, 0.02}), {0.032, 0.05, 0.14}, d.sk);
      sweep(d.m("grip"), {{0, Y - 0.01, -0.05}, {0, Y - 0.02, -0.14}}, [](double f) { return 0.016 - 0.003 * f; }, d.sk, {.cols = 9, .caps = true});
      lathe(d.m("main"), {{0, 0.08}, {0.0135, 0.08}, {0.0135, END - 0.05}, {0, END - 0.05}}, bore(Y), d.sk, {.cols = 14});
      box(d.m("grip"), xf({0, Y + 0.002, END - 0.03}), {0.05, 0.036, 0.06}, d.sk);
      const double tip = d.worn >= 3 ? 0.86 : 1.05;
      sweep(d.m("spear"), {{0, Y + 0.0205, 0.06}, {0, Y + 0.0205, tip}}, 0.0036, d.sk, {.cols = 7, .caps = true});
      if (d.worn < 3) {
        lathe(d.m("spear"), {{0.0036, tip}, {0.0062, tip + 0.006}, {0, tip + 0.04}}, bore(Y + 0.0205), d.sk, {.cols = 6});
        for (int s : {1, -1}) sweep(d.m("spear"), {{0, Y + 0.0205, tip - 0.002}, {s * 0.018, Y + 0.0205, tip - 0.05}}, [](double f) { return Girth(0.0018, 0.0036 * (1 - 0.5 * f)); }, d.sk, {.cols = 5, .caps = true, .up = Vec3(0, 1, 0)});
      }
      for (int s : {1, -1}) sweep(d.m("band"), {{s * 0.022, Y + 0.004, END - 0.03}, {s * 0.019, Y + 0.012, END - 0.2}, {s * 0.007, Y + 0.023, 0.3}, {0, Y + 0.026, 0.285}}, 0.0062, d.sk, {.cols = 8, .caps = true});
      // the reel under the tube, and the line up to the spear
      lathe(d.m("line"), {{0.012, -0.017}, {0.03, -0.015}, {0.03, 0.015}, {0.012, 0.017}}, xf({0, Y - 0.055, 0.2}, {0, 0, 90 * DEG}), d.sk, {.cols = 18});
      for (int s : {1, -1}) cyl(d.m("main"), xf({s * 0.019, Y - 0.055, 0.2}, {0, 0, 90 * DEG}), 0.037, 0.037, 0.003, d.sk, 18);
      box(d.m("main"), xf({0, Y - 0.028, 0.2}), {0.01, 0.03, 0.02}, d.sk);
      sweep(d.m("line"), {{0.004, Y - 0.026, 0.21}, {0.018, Y - 0.03, 0.4}, {0.03, Y - 0.018, 0.66}, {0.022, Y + 0.02, 0.78}, {0.003, Y + 0.022, 0.86}}, 0.0018, d.sk, {.cols = 5, .caps = true});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"muzzle", {0, RIFLE.muzzle[1] + 0.02, 1.05}}}; },
  });

  reg({
    .id = "netgun",
    .label = "Net gun",
    .about = "A square mouth as broad as a hand on a short gun, and in it a folded net with four weights that wait at its corners. It takes a dog, a drone or a goose, and nobody is the worse for it. `AimRifle`, `FireRifle`.",
    .kind = "weapon",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Body", .color = "#c8a02c", .kind = "plastic"}}, {"dark", {.label = "Grip & stock", .color = "#24272b", .kind = "rubber"}}, {"net", {.label = "Net", .color = "#dfe3e0", .kind = "straw"}}, {"metal", {.label = "Weights & cylinder", .color = "#8d9499", .kind = "metal"}}},
    .grip = "handle",
    .thick = FistGirth(0.028, 0.04),
    .build = [](const PropDraw& d) {
      const double Y = RIFLE.muzzle[1], Z1 = 0.62;
      const auto stiff = [&] { return d.sk; };
      Sink& body = d.m("main");
      modernGrip(body, d.m("dark"), d.sk, d.hand);
      lathe(d.m("metal"), {{0, 0.16}, {0.016, 0.162}, {0.021, 0.175}, {0.021, 0.36}, {0, 0.365}}, bore(Y - 0.01), d.sk, {.cols = 16});
      for (double z : {0.19, 0.33}) box(d.m("main"), xf({0, Y - 0.008, z}), {0.054, 0.054, 0.016}, d.sk);
      box(d.m("dark"), xf({0, Y - 0.046, 0.3}), {0.036, 0.022, 0.16}, d.sk);
      // the horn: four walls that open out
      const double w0 = 0.032, w1 = 0.088, z0 = 0.37;
      for (int k = 0; k < 4; k++) {
        const Mat4 Q = xf({0, Y - 0.006, 0}, {0, 0, (k / 4.0) * TAU});
        sheet(d.m("main"), 2, 6, [&](double u, double v, Vec3& q) {
          const double w = lerp(w0, w1, v), x = lerp(-w, w, u);
          q.set(x, w + 0.002, lerp(z0, Z1, v)).applyMatrix4(Q);
        }, stiff, Vec3(0, 1, 0).transformDirection(Q));
        sheet(d.m("dark"), 2, 6, [&](double u, double v, Vec3& q) {
          const double w = lerp(w0, w1, v) - 0.004, x = lerp(w, -w, u);
          q.set(x, w + 0.002, lerp(z0, Z1, v)).applyMatrix4(Q);
        }, stiff, Vec3(0, -1, 0).transformDirection(Q));
        sweep(d.m("dark"), through(Q, {{-w1, w1, Z1}, {w1, w1, Z1}}), 0.0042, d.sk, {.cols = 6, .caps = true});
        if (d.worn < 2 || k != 1) lathe(d.m("metal"), {{0, 0}, {0.0125, 0.002}, {0.0125, 0.03}, {0.006, 0.036}, {0, 0.037}}, Q * xf({w1 - 0.02, w1 - 0.02, Z1 - 0.026}, {90 * DEG, 0, 0}), d.sk, {.cols = 10});
      }
      if (d.worn < 3) for (int i = 0; i < 7; i++) for (int s : {0, 1}) {
        const double x = -0.06 + i * 0.02;
        List<Vec3> P;
        for (int k = 0; k < 8; k++) {
          const double f = k / 7.0, a = lerp(-0.062, 0.062, f), z = Z1 - 0.07 + 0.012 * sin(f * 9 + i * 2);
          P.push_back(s ? Vec3(a, Y - 0.006 + x, z) : Vec3(x, Y - 0.006 + a, z + 0.004));
        }
        sweep(d.m("net"), P, 0.0026, d.sk, {.cols = 5, .caps = true});
      }
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"muzzle", {0, RIFLE.muzzle[1], 0.62}}}; },
  });

  reg({
    .id = "needlegun",
    .label = "Needle gun",
    .about = "A thin pistol from later on with a glass magazine of a hundred steel needles over its barrel, which hardly makes a sound. The grip is where the `pistol` has it. `AimPistol`, `FirePistol`.",
    .kind = "weapon",
    .filed = filed("scifi"),
    .channels = {{"main", {.label = "Body", .color = "#d9dde0", .kind = "plastic"}}, {"grip", {.label = "Grip", .color = "#2a2f36", .kind = "rubber"}}, {"metal", {.label = "Barrel & needles", .color = "#8d9aa3", .kind = "metal"}}, {"glass", {.label = "Magazine", .color = "#bfe6ee", .kind = "glass", .opacity = 0.35}}, {"glow", {.label = "Charge", .color = "#4fe0c0", .kind = "glow"}}},
    .grip = "handle",
    .thick = FistGirth(0.026, 0.038),
    .build = [](const PropDraw& d) {
      const double Y = PISTOL.muzzle[1], Z = PISTOL.muzzle[2];
      box(d.m("grip"), xf({0, -0.014, -0.004}, {-16 * DEG, 0, 0}), {0.026 * d.hand, 0.108, 0.034}, d.sk);
      guard(d.m("main"), d.sk);
      cut(d.m("main"), d.sk, {{-0.052, 0.034}, {-0.062, 0.062}, {-0.03, 0.076}, {0.09, 0.07}, {0.12, 0.052}, {0.05, 0.032}}, 0.026, {.m = EDGE});
      lathe(d.m("metal"), {{0, 0.06}, {0.0062, 0.06}, {0.0062, Z - 0.02}, {0.0088, Z - 0.018}, {0.0088, Z}, {0.003, Z}, {0.0028, Z - 0.02}, {0, Z - 0.02}}, bore(Y - 0.004), d.sk, {.cols = 12});
      for (double z : {0.128, 0.138}) lathe(d.m("glow"), {{0.0064, z - 0.0016}, {0.0076, z}, {0.0064, z + 0.0016}}, bore(Y - 0.004), d.sk, {.cols = 12});
      lathe(d.m("glass"), {{0, -0.03}, {0.0125, -0.028}, {0.0135, -0.02}, {0.0135, 0.07}, {0, 0.074}}, bore(Y + 0.024), d.sk, {.cols = 16});
      const int n = d.worn >= 3 ? 3 : 9;
      for (int i = 0; i < n; i++) {
        const double a = i * 2.4, r = 0.0028 * sqrt(double(i)) + 0.001;
        sweep(d.m("metal"), {{r * cos(a), Y + 0.024 + r * sin(a), -0.022}, {r * cos(a), Y + 0.024 + r * sin(a), 0.062}}, 0.0011, d.sk, {.cols = 4, .caps = true});
      }
      for (double z : {-0.026, 0.066}) box(d.m("main"), xf({0, Y + 0.018, z}), {0.022, 0.026, 0.01}, d.sk);
      box(d.m("glow"), xf({-0.0135, 0.054, 0.02}), {0.0014, 0.006, 0.03}, d.sk);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"muzzle", PISTOL.muzzle}}; },
  });

  // ------------------------------------------------------------------------------------------------ what is holy

  reg({
    .id = "diviningrod",
    .label = "Divining rod",
    .about = "A forked hazel twig held by its two arms, the point ahead (+Z): the right arm is in this fist, the left one 26 cm to the left (+X). Over water it dips (`point`), and has never been wrong, since one digs until it is right. `Dowse`.",
    .kind = "tool",
    .filed = filed("medieval-machine europe | wasteland fantasy"),
    .channels = {{"main", {.label = "Bark", .color = "#7a5a38", .kind = "plastic"}}, {"cut", {.label = "Cut ends", .color = "#d8c090", .kind = "plastic"}}, {"leaf", {.label = "Leaf", .color = "#6f8a3f", .kind = "felt"}}},
    .grip = "handle",
    .thick = 0.018,
    .build = [](const PropDraw& d) {
      const double A = 0.26, C = A / 2;
      const ToSink K = d.part("point");
      for (int s : {0, 1}) {
        const double x = s ? A : 0, in = s ? -1 : 1;
        sweep(d.m("main"), {{x, -0.06, 0.002}, {x, 0, 0}, {x, 0.045, 0.006}, {x + in * 0.004, 0.058, 0.022}}, 0.0072, d.sk, {.cols = 8, .caps = true});
        sweep(K("main"), {{x + in * 0.003, 0.056, 0.02}, {x + in * 0.02, 0.062, 0.09}, {x + in * 0.085, 0.052, 0.24}, {C, 0.05, 0.34}}, [](double f) { return 0.0074 + 0.0008 * f; }, d.sk, {.cols = 8, .caps = true});
        ball(d.m("cut"), xf({x, -0.061, 0.002}, {0, 0, 0}, {0.0074, 0.0018, 0.0074}), d.sk, {.rows = 3, .cols = 8});
      }
      const double end = d.worn >= 3 ? 0.44 : 0.54;
      sweep(K("main"), {{C, 0.05, 0.325}, {C + 0.003, 0.052, 0.42}, {C - 0.002, 0.05, end}}, [](double f) { return 0.0098 - 0.0024 * f; }, d.sk, {.cols = 8, .caps = true});
      ball(K("cut"), xf({C - 0.002, 0.05, end}, {90 * DEG, 0, 0}, {0.0076, 0.0018, 0.0076}), d.sk, {.rows = 3, .cols = 8});
      ball(K("main"), xf({C + 0.009, 0.056, 0.45}) * sized(0.0062), d.sk, {.rows = 4, .cols = 7});
      if (d.worn < 2) cut(K("leaf"), d.sk, {{0, 0}, {0.012, 0.014}, {0.011, 0.032}, {0, 0.048}, {-0.011, 0.032}, {-0.012, 0.014}}, 0.0012, {.m = xf({C + 0.01, 0.058, 0.45}, {0.5, 0, -0.9})});
    },
    .moves = {{"point", {.about = "the fork, dipped to the ground", .at = {0.13, 0, 0.02}, .turn = V3{38, 0, 0}}}},
  });

  reg({
    .id = "crowncushion",
    .label = "Crown on a cushion",
    .about = "A velvet cushion with a tassel at each corner, 32 cm square, and a crown on it, borne on the open hand with the palm under its middle, before somebody who has practised kneeling. `CarryTray`, `Give`.",
    .kind = "token",
    .filed = filed("ancient medieval-steam | fantasy scifi"),
    .channels = {{"main", {.label = "Velvet", .color = "#7a1f3a", .kind = "felt"}}, {"gold", {.label = "Crown & cord", .color = "#d9a93a", .kind = "metal"}}, {"gem", {.label = "Stones", .color = "#2f7fd0", .kind = "glass"}}, {"fur", {.label = "Cap", .color = "#b8302a", .kind = "felt"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      // (up out of the palm is +Y from here on)
      const Mat4 C = onPalm() * xf({0, 0, 0.041}, {90 * DEG, 0, 0});
      const double W = 0.16;
      ball(d.m("main"), C * xf({0, 0, 0}, {0, 0, 0}, {W, 0.045, W}), d.sk, {.rows = 14, .cols = 32, .warp = [](Vec3& q) {
        const double p = 0.34;
        q.x = squared(q.x, p), q.z = squared(q.z, p);
        const double e = max(abs(q.x), abs(q.z));
        q.y *= 1 - 0.55 * pow(e, 6);
        const double c = min(abs(q.x), abs(q.z));
        q.x *= 0.92 + 0.1 * c * c, q.z *= 0.92 + 0.1 * c * c;
        if (q.y > 0) q.y *= 1 - 0.35 * exp(-(q.x * q.x + q.z * q.z) * 4);
      }});
      const double r = W * 0.985;
      List<Vec3> piping;
      for (int i = 0; i < 40; i++) {
        const double a = (i / 40.0) * TAU, c = cos(a), s = sin(a), k = 1 / pow(max(abs(c), abs(s)), 0.82);
        piping.push_back(Vec3(r * c * k * 0.965, 0, r * s * k * 0.965).applyMatrix4(C));
      }
      sweep(d.m("gold"), piping, 0.0042, d.sk, {.closed = true, .cols = 6});
      for (int sx : {1, -1}) for (int sz : {1, -1}) if (!(d.worn >= 2 && sx > 0 && sz > 0)) {
        const Mat4 T = C * xf({sx * r, -0.004, sz * r});
        ball(d.m("gold"), T * sized(0.0095), d.sk, {.rows = 6, .cols = 9});
        lathe(d.m("gold"), {{0, -0.054}, {0.0105, -0.054}, {0.008, -0.012}, {0.004, -0.004}}, T, d.sk, {.cols = 9});
      }
      // the crown: a band with points, a cap in it
      const Mat4 K = C * xf({0, 0.028, 0});
      const double R = 0.082;
      const int n = 8;
      lathe(d.m("gold"), {{R, 0}, {R + 0.004, 0.003}, {R + 0.002, 0.03}, {R + 0.005, 0.034}, {R - 0.003, 0.034}, {R - 0.003, 0.0}}, K, d.sk, {.cols = 36});
      ball(d.m("fur"), K * xf({0, 0.012, 0}, {0, 0, 0}, {R - 0.006, 0.06, R - 0.006}), d.sk, {.rows = 9, .cols = 22});
      for (int i = 0; i < n; i++) {
        if (d.worn >= 3 && i == 2) continue;
        const double a = (double(i) / n) * TAU, h = i % 2 ? 0.032 : 0.052;
        const Mat4 M = K * xf({0, 0, 0}, {0, a, 0}) * xf({0, 0.03, R + 0.001}, {0.06, 0, 0});
        cut(d.m("gold"), d.sk, {{-0.017, 0}, {0.017, 0}, {0.007, h * 0.55}, {0.0, h}, {-0.007, h * 0.55}}, 0.003, {.m = M});
        ball(d.m("gold"), M * xf({0, h + 0.004, 0}) * sized(0.0058), d.sk, {.rows = 5, .cols = 8});
        ball(d.m("gem"), K * xf({0, 0, 0}, {0, a, 0}) * xf({0, 0.016, R + 0.005}, {0, 0, 0}, {0.007, 0.0085, 0.004}), d.sk, {.rows = 5, .cols = 8});
      }
    },
  });

  reg({
    .id = "prayerwheel",
    .label = "Prayer wheel",
    .about = "A copper drum on a turned handle with a small weight on a chain that keeps it going round (`drum` turns): the words are rolled up inside it, and every turn says them once. The drum stands past the thumb. `Shake`, `Bless`; held and turned while walking.",
    .kind = "token",
    .filed = filed("medieval-modern eastasia southasia steppe"),
    .channels = {{"main", {.label = "Drum", .color = "#b5713a", .kind = "metal"}}, {"trim", {.label = "Bands & letters", .color = "#d9b45a", .kind = "metal"}}, {"wood", {.label = "Handle", .color = "#4a2f22", .kind = "plastic"}}, {"bead", {.label = "Coral", .color = "#c8402f", .kind = "plastic"}}},
    .grip = "handle",
    .thick = 0.026,
    .build = [](const PropDraw& d) {
      lathe(d.m("wood"), {{0, -0.12}, {0.012, -0.118}, {0.014, -0.1}, {0.0105, -0.08}, {0.0128, -0.05}, {0.0128, 0.045}, {0.0095, 0.07}, {0.012, 0.085}, {0.006, 0.09}}, FLAT, d.sk, {.cols = 12});
      rod(d.m("trim"), d.sk, 0.0035, 0.08, 0.235);
      const ToSink D = d.part("drum");
      const double R = 0.036;
      lathe(D("main"), {{0, 0.098}, {R - 0.003, 0.098}, {R, 0.101}, {R, 0.18}, {R - 0.003, 0.183}, {0, 0.183}}, FLAT, d.sk, {.cols = 24});
      for (double y : {0.106, 0.175}) lathe(D("trim"), {{R, y - 0.004}, {R + 0.0025, y - 0.002}, {R + 0.0025, y + 0.002}, {R, y + 0.004}}, FLAT, d.sk, {.cols = 24});
      lathe(D("trim"), {{R - 0.004, 0.183}, {0.026, 0.192}, {0.012, 0.204}, {0.007, 0.215}, {0, 0.217}}, FLAT, d.sk, {.cols = 18});
      ball(d.m("bead"), xf({0, 0.238, 0}) * sized(0.0085), d.sk, {.rows = 6, .cols = 9});
      for (int i = 0; i < 6; i++) {
        const Mat4 M = xf({0, 0, 0}, {0, (i / 6.0) * TAU, 0}) * xf({0, 0.141, R + 0.0006});
        for (const auto& [x, y, w, h] : List<V4>{{0, 0.012, 0.02, 0.0034}, {-0.0065, 0, 0.0034, 0.022}, {0.0045, 0.001, 0.0034, 0.02}, {0.001, -0.012, 0.014, 0.0034}, {0.0, 0.0195, 0.006, 0.003}}) box(D("trim"), M * xf({x, y, 0}), {w, h, 0.0018}, d.sk);
      }
      if (d.worn < 3) {
        sweep(D("trim"), {{R, 0.14, 0}, {R + 0.03, 0.136, 0.003}, {R + 0.064, 0.126, 0.008}}, 0.0017, d.sk, {.cols = 5});
        ball(D("bead"), xf({R + 0.071, 0.123, 0.009}) * sized(0.0098), d.sk, {.rows = 6, .cols = 9});
      }
    },
    .moves = {{"drum", {.about = "the drum with its weight, once round", .at = {0, 0.15, 0}, .turn = V3{0, 360, 0}}}},
  });

  reg({
    .id = "ramshorn",
    .label = "Ram's horn",
    .about = "A ram's horn, straightened by steam in its narrow half and left curved in the rest, 46 cm long with nothing on it: blown on a few days in the year and before a wall. Its narrow end is out past the thumb. `BlowHorn`.",
    .kind = "tool",
    .filed = filed("ancient medieval-modern mideast | prehistoric fantasy wasteland"),
    .channels = {{"main", {.label = "Horn", .color = "#a58a5f", .kind = "plastic"}}, {"dark", {.label = "Bands of the horn", .color = "#5a4630", .kind = "plastic"}}, {"tip", {.label = "Mouth end", .color = "#e2d3ab", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const List<Vec3> P = {{0, 0.092, 0}, {0, 0.03, 0.001}, {0, -0.05, 0}, {0.004, -0.13, -0.012}, {0.018, -0.2, -0.045}, {0.036, -0.238, -0.105}, {0.05, -0.226, -0.17}, {0.054, -0.19, -0.212}};
      const int last = int(P.size()) - 1;
      const double k = min(1.12, max(0.9, d.hand));
      const auto R = [&](double f) { const double r = lerp(0.0085, 0.0385, pow(f, 1.35)) * (f < 0.45 ? k : 1); return Girth(r * 0.8, r * 1.12); };
      sweep(d.m("main"), P, R, d.sk, {.cols = 12, .caps = true});
      lathe(d.m("tip"), {{0.005, 0.094}, {0.0088, 0.0925}, {0.009, 0.08}, {0.0082, 0.078}}, FLAT, d.sk, {.cols = 10});
      // rings of growth on the curved half
      for (int i = 0; i < (d.worn >= 3 ? 7 : 11); i++) {
        const double f = 0.42 + i * 0.05, u = f * last;
        const int a = int(floor(u));
        const Vec3& next = P[min(last, a + 1)];
        const Vec3 p = P[a].clone().lerp(next, u - a), off = (next - P[a]).normalize().multiplyScalar(0.0034);
        const Girth r = R(f);
        sweep(d.m("dark"), {p - off, p + off}, Girth(r.along * 1.05, r.across * 1.05), d.sk, {.cols = 12});
      }
      lathe(d.m("dark"), {{0.026, 0.002}, {0, -0.01}}, along(P[7], (P[7] - P[6]).normalize()), d.sk, {.cols = 14});
    },
  });

  // ------------------------------------------------------------------------------------------------ music and play

  reg({
    .id = "bagpipes",
    .label = "Bagpipes",
    .about = "A bag in a woollen cover under the left arm, a chanter down from it in both hands (this fist low on it, the other 8.5 cm above), a pipe up to the mouth and three drones over the left shoulder with a cord between them; made to the measure of whoever plays (`body`). `PlayBagpipes`.",
    .kind = "toy",
    .filed = filed("medieval-modern europe"),
    .channels = {{"main", {.label = "Bag", .color = "#2f5a4a", .kind = "cloth"}}, {"pipe", {.label = "Pipes", .color = "#1f1714", .kind = "plastic"}}, {"trim", {.label = "Rings", .color = "#ece4cf", .kind = "plastic"}}, {"cord", {.label = "Cord & fringe", .color = "#b5382e", .kind = "straw"}}},
    .grip = "handle",
    .thick = 0.022,
    .build = [](const PropDraw& d) {
      const double k = d.body;
      const auto at = [&](const V3& p) { return Vec3(p[0] * k, p[1] * k, p[2] * k); };
      const Vec3 B = at(BAGPIPES.bag), M = at(BAGPIPES.mouth);
      const auto pipe = [&](const List<Vec3>& pts, const Fn<double(double f)>& r) { sweep(d.m("pipe"), pts, [&](double f) { return r(f) * k; }, d.sk, {.cols = 10, .caps = true}); };
      const auto band = [&](const Vec3& a, const Vec3& b, double f, double r) {
        const Vec3 p = a.clone().lerp(b, f), way = (b - a).normalize();
        lathe(d.m("trim"), {{r * 0.7 * k, -0.007}, {r * k, -0.005}, {r * k, 0.005}, {r * 0.7 * k, 0.007}}, along(p, way), d.sk, {.cols = 12});
      };
      // the bag: a pear on its side, fat behind, its neck forward to the chanter
      ball(d.m("main"), xf(B.toArray(), {0.22, -0.32, 0.12}, {0.085 * k, 0.098 * k, 0.165 * k}), d.sk, {.rows = 16, .cols = 22, .warp = [](Vec3& q) {
        const double f = 1 - 0.46 * smoothstep(0, 1, q.z);
        q.x *= f, q.y *= f;
        q.multiplyScalar(1 + 0.018 * sin(q.z * 9 + q.x * 5));
      }});
      const Vec3 stock(0.01 * k, 0.155 * k, 0.006 * k);
      sweep(d.m("main"), {B + Vec3(-0.05, 0.01, 0.1) * k, {0.05 * k, 0.21 * k, -0.02 * k}, stock + Vec3(0.004, 0.02, -0.004)}, [&](double f) { return k * lerp(0.056, 0.02, f); }, d.sk, {.cols = 12, .caps = true});
      // the chanter, with its holes and its foot
      const Vec3 top = stock, foot(0, -0.2 * k, 0.006 * k);
      pipe({top, {0, 0.05 * k, 0}, foot}, [](double f) { return 0.0086 + 0.0022 * f; });
      band(top, foot, 0.02, 0.0155);
      band(top, foot, 0.985, 0.019);
      for (int i = 0; i < 7; i++) lathe(d.m("trim"), {{0.0026, 0}, {0, 0.0004}}, along(Vec3(0, (0.1 - i * 0.026) * k, 0.0102 * k), Vec3(0, 0, 1)), d.sk, {.cols = 7});
      // the pipe to the mouth
      const Vec3 s0 = B + Vec3(-0.045, 0.07, 0.05) * k;
      pipe({s0, s0.clone().lerp(M, 0.5).add(Vec3(0, 0.004, 0.004)), M}, [](double f) { return 0.0105 - 0.004 * f; });
      band(s0, M, 0.22, 0.0155);
      lathe(d.m("trim"), {{0.0068 * k, -0.03}, {0.0062 * k, -0.002}, {0.0072 * k, 0}, {0.003, 0}}, along(M, (M - s0).normalize()), d.sk, {.cols = 10});
      // the drones, back over the shoulder: one long, two short
      const Vec3 base = B + Vec3(0.012, 0.075, -0.04) * k;
      const auto root = [&](int i) { return base + Vec3(0.0 + i * 0.012, 0, i * -0.032) * k; };
      const auto way = [](int i) { return Vec3(0.1 + 0.14 * i, 0.94, -0.36 - 0.05 * i).normalize(); };
      for (int i = 0; i < 3; i++) {
        if (d.worn >= 3 && i == 2) continue;
        const double L = i ? 0.42 : 0.7;
        const Vec3 a = root(i), out = way(i), b = a.clone().addScaledVector(out, L * k);
        pipe({a, a.clone().lerp(b, 0.36)}, [] { return 0.0135; });
        pipe({a.clone().lerp(b, 0.34), b}, [] { return 0.0095; });
        for (double f : i ? Doubles{0.1, 0.36, 0.7} : Doubles{0.06, 0.3, 0.56, 0.62}) band(a, b, f, 0.0185);
        lathe(d.m("pipe"), {{0.0095 * k, -0.05}, {0.0165 * k, -0.03}, {0.019 * k, -0.01}, {0.016 * k, 0}, {0.006, 0}}, along(b, out), d.sk, {.cols = 12});
        lathe(d.m("trim"), {{0.0172 * k, -0.004}, {0.0195 * k, 0}, {0.017 * k, 0.005}, {0.007, 0.0052}}, along(b, out), d.sk, {.cols = 12});
      }
      // a cord slung from drone to drone, tassels
      const auto c = [&](int i, double f) { const double L = i ? 0.42 : 0.7; return root(i).addScaledVector(way(i), L * f * k); };
      const auto sag = [](const Vec3& a, const Vec3& b) { return a.clone().lerp(b, 0.5).add(Vec3(0, -0.06, 0.006)); };
      const Vec3 c0 = c(0, 0.45), c1 = c(1, 0.62), c2 = c(2, 0.62);
      if (d.worn < 3) {
        sweep(d.m("cord"), {c0, sag(c0, c1), c1, sag(c1, c2), c2}, 0.0036, d.sk, {.cols = 6, .caps = true});
        for (const Vec3& p : {c0, c2}) {
          sweep(d.m("cord"), {p, p + Vec3(0.004, -0.06, 0.012)}, 0.003, d.sk, {.cols = 5});
          lathe(d.m("cord"), {{0, -0.05}, {0.012, -0.05}, {0.0095, -0.01}, {0.004, 0}}, xf({p.x + 0.004, p.y - 0.058, p.z + 0.012}), d.sk, {.cols = 9});
        }
      }
    },
    .moves = {{"bag", {.about = "the bag, pressed by the elbow", .at = BAGPIPES.bag, .shift = [](const Str& ch, const Vec3& p, Vec3& out) {
      out.set(0, 0, 0);
      if (ch != "main") return;
      const double past = p.x - BAGPIPES.bag[0];
      if (past > 0) out.x = -0.32 * past;
    }}}},
    .spots = [](const SpotsFor& o) -> Spots {
      const double k = o.body;
      const V3& mouth = BAGPIPES.mouth;
      return {{"mouth", {mouth[0] * k, mouth[1] * k, mouth[2] * k}}, {"other", {0, BAGPIPES.other * k, 0}}};
    },
  });

  reg({
    .id = "accordion",
    .label = "Accordion",
    .about = "A squeeze-box before the chest: this hand at the keys of its right end, the other through the strap of its left end 30 cm to the left (+X), a bellows of twelve folds between them that opens 24 cm further (`bellows`). `PlayAccordion`.",
    .kind = "toy",
    .filed = filed("steam-modern europe | frontier wasteland"),
    .channels = {{"main", {.label = "Case", .color = "#a8242c", .kind = "plastic"}}, {"trim", {.label = "Metal", .color = "#d9b45a", .kind = "metal"}}, {"bellows", {.label = "Bellows", .color = "#23211f", .kind = "leather"}}, {"second", {.label = "Corners of the folds", .color = "#d8cfb8", .kind = "plastic"}}, {"key", {.label = "Keys", .color = "#f2eee0", .kind = "plastic"}}},
    .grip = "handle",
    .thick = 0.03,
    .wide = true,
    .build = [](const PropDraw& d) {
      // (its front is ahead, +Z; the hands are behind the ends: the case is before the fist)
      const double A = ACCORDION.apart, H = 0.15, D = 0.075, Z = 0.075, X0 = 0.03, X1 = 0.085, E0 = A - 0.1, E1 = A - 0.045;
      const auto corner = [&](Sink& sink, double x0, double x1, double h, double deep) {
        ball(sink, xf({(x0 + x1) / 2, 0, Z}, {0, 0, 0}, {(x1 - x0) / 2, h, deep}), d.sk, {.rows = 10, .cols = 24, .warp = [](Vec3& q) { q.x = squared(q.x, 0.22), q.y = squared(q.y, 0.3), q.z = squared(q.z, 0.3); }});
      };
      corner(d.m("main"), X0, X1, H, D);
      corner(d.m("main"), E0, E1, H, D);
      for (double x : {X0 + 0.02, E1 - 0.02}) for (double y : {-0.07, 0.0, 0.07}) {
        box(d.m("trim"), xf({x, y, Z + D + 0.0008}), {0.026, 0.042, 0.002}, d.sk);
        for (int i = 0; i < 3; i++) box(d.m("bellows"), xf({x, y + (i - 1) * 0.012, Z + D + 0.0022}), {0.02, 0.004, 0.001}, d.sk);
      }
      // the folds
      const int N = 12;
      for (int i = 0; i < N; i++) {
        const double x = lerp(X1, E0, (i + 0.5) / N), w = (E0 - X1) / N;
        const bool big = i % 2 == 0;
        box(d.m("bellows"), xf({x, 0, Z}), {w * 1.02, (H - (big ? 0.008 : 0.02)) * 2, (D - (big ? 0.006 : 0.018)) * 2}, d.sk);
        if (big && !(d.worn >= 2 && i == 4)) for (int sy : {1, -1}) for (int sz : {1, -1}) box(d.m("second"), xf({x, sy * (H - 0.012), Z + sz * (D - 0.009)}), {w * 0.7, 0.014, 0.012}, d.sk);
      }
      // keys on the right end, beside the fist; buttons on the left; straps
      for (int i = 0; i < 14; i++) if (!(d.worn >= 3 && i == 5)) {
        box(d.m("key"), xf({X0 - 0.016, lerp(H - 0.014, -H + 0.014, i / 13.0), Z + 0.03}), {0.034, 0.0185, 0.052}, d.sk);
        if (i != 2 && i != 6 && i != 9 && i != 13) box(d.m("bellows"), xf({X0 - 0.021, lerp(H - 0.014, -H + 0.014, (i + 0.5) / 13), Z + 0.016}), {0.036, 0.0095, 0.032}, d.sk);
      }
      rod(d.m("main"), d.sk, 0.012, -0.07, 0.07, {.segs = 8});
      for (double y : {-0.066, 0.066}) sweep(d.m("main"), {{0, y, 0}, {X0 + 0.004, y, 0.02}}, 0.0095, d.sk, {.cols = 7, .caps = true});
      for (int r = 0; r < 3; r++) for (int i = 0; i < 9; i++) ball(d.m("key"), xf({E1 + 0.001, lerp(0.09, -0.09, i / 8.0) + r * 0.006, Z + 0.036 - r * 0.02}) * sized(0.0062), d.sk, {.rows = 4, .cols = 7});
      sweep(d.m("bellows"), {{E1 - 0.002, 0.12, Z - 0.05}, {A + 0.022, 0.06, Z - 0.06}, {A + 0.026, 0, Z - 0.062}, {A + 0.022, -0.06, Z - 0.06}, {E1 - 0.002, -0.12, Z - 0.05}}, Girth(0.017, 0.003), d.sk, {.cols = 6, .caps = true, .up = Vec3(0, 0, 1)});
    },
    .moves = {{"bellows", {.about = "the left end, drawn out with the folds after it", .at = {ACCORDION.apart, 0, 0.02}, .shift = [](const Str&, const Vec3& p, Vec3& out) { out.set(ACCORDION.drawn * min(1, max(0, (p.x - 0.085) / (ACCORDION.apart - 0.1 - 0.085))), 0, 0); }}}},
    .spots = [](const SpotsFor&) -> Spots { return {{"other", {ACCORDION.apart, 0, 0}}}; },
  });

  reg({
    .id = "hoop",
    .label = "Hoop",
    .about = "A wooden hoop 76 cm across, held by its top in the fist, the rest of it hanging (+Z): bowled down a street with a stick, or round the middle in another century. `CarryHung`, `Throw`.",
    .kind = "toy",
    .filed = filed("ancient medieval-modern"),
    .channels = {{"main", {.label = "Hoop", .color = "#c08a4a", .kind = "plastic"}}, {"trim", {.label = "Bands", .color = "#b5382e", .kind = "plastic"}}},
    .grip = "handle",
    .thick = 0.026,
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double R = 0.38;
      const List<Vec3> C = yz(circle(0, R, R, 64));
      const int n = d.worn >= 3 ? 60 : 64;
      sweep(d.m("main"), {C.begin(), C.begin() + n}, Girth(0.0125, 0.0085), d.sk, {.closed = n == 64, .cols = 8, .caps = n < 64, .up = Vec3(1, 0, 0)});
      for (int i = 0; i < 8; i++) {
        const int k = i * 8 + 4;
        if (k < n) sweep(d.m("trim"), {C[(k + 63) % 64], C[k], C[(k + 1) % 64]}, Girth(0.0135, 0.0095), d.sk, {.cols = 8, .up = Vec3(1, 0, 0)});
      }
    },
  });

  reg({
    .id = "skippingrope",
    .label = "Skipping rope",
    .about = "Two turned handles and a rope between them that goes round and round (`rope` is one turn of it): this handle in the right fist with its rope's end out past the thumb, the other 84 cm to the left (-Y), and the rope from both under the feet and over the head of whoever skips, as tall as they are (`body`). `SkipRope`.",
    .kind = "toy",
    .filed = filed("sail-modern"),
    .channels = {{"main", {.label = "Handles", .color = "#b5382e", .kind = "plastic"}}, {"trim", {.label = "Rings", .color = "#ece4cf", .kind = "plastic"}}, {"rope", {.label = "Rope", .color = "#dccaa0", .kind = "straw"}}},
    .grip = "handle",
    .thick = 0.027,
    .build = [](const PropDraw& d) {
      const double k = d.body;
      // the line of the fists is Y, the knuckles ahead: the rope hangs along -X from it, which is down then
      const double A = SKIPROPE.apart * k, D = SKIPROPE.reach * k;
      const ToSink K = d.part("rope");
      for (int s : {0, 1}) {
        const Mat4 M = s ? xf({0, -A, 0}, {PI, 0, 0}) : Mat4();
        lathe(d.m("main"), {{0, -0.075}, {0.0115, -0.074}, {0.0145, -0.062}, {0.0118, -0.04}, {0.0135, 0}, {0.0125, 0.04}, {0.0095, 0.062}, {0.0098, 0.07}, {0, 0.071}}, M, d.sk, {.cols = 12});
        for (double y : {-0.052, 0.054}) lathe(d.m("trim"), {{0.011, y - 0.004}, {0.0145, y - 0.002}, {0.0145, y + 0.002}, {0.011, y + 0.004}}, M, d.sk, {.cols = 12});
      }
      // out from the handles, round in a wide bow, and flat along the ground
      const int n = 48;
      const double H = A / 2 + 0.07;
      List<Vec3> P;
      for (int i = 0; i <= n; i++) {
        const double a = (double(i) / n) * PI, c = cos(a), w = sin(a), out = 0.075 * k * sin(PI * min(1, w * 1.15));
        P.emplace_back(-D * pow(w, 0.62), -A / 2 + sign(c) * (H * pow(abs(c), 0.7) + out * min(1, abs(c) * 3)), 0);
      }
      sweep(K("rope"), P, d.worn >= 2 ? 0.0042 : 0.0048, d.sk, {.cols = 6, .caps = true});
    },
    .moves = {{"rope", {.about = "the rope, once round: from under the feet up behind, over the head and down before", .at = {0, 0, 0}, .turn = V3{0, -360, 0}}}},
  });

  reg({
    .id = "kite",
    .label = "Kite",
    .about = "A paper kite of two colours 80 cm high with a tail of bows, up in the wind on its line: a reel in the fist, the kite 2.25 m over it and 1.85 m ahead. For one that is really flown the line is the game's: this is one just let up. `FlyKite`.",
    .kind = "toy",
    .filed = filed("ancient medieval eastasia | sail-modern"),
    .channels = {{"main", {.label = "Paper", .color = "#d8402f", .kind = "cloth"}}, {"second", {.label = "Second colour", .color = "#f0c43a", .kind = "cloth"}}, {"wood", {.label = "Sticks & reel", .color = "#a5804f", .kind = "plastic"}}, {"line", {.label = "Line", .color = "#f2efe4", .kind = "straw", .ink = false}}},
    .grip = "handle",
    .thick = 0.026,
    .build = [](const PropDraw& d) {
      rod(d.m("wood"), d.sk, 0.0115, -0.085, 0.085);
      for (double y : {-0.052, 0.052}) box(d.m("wood"), xf({0, y, 0}), {0.034, 0.006, 0.034}, d.sk);
      for (int i = 0; i < 5; i++) rod(d.m("line"), d.sk, 0.0135 + 0.001 * sin(double(i)), -0.045 + i * 0.019, -0.031 + i * 0.019, {.segs = 10});
      const ToSink K = d.part("kite");
      const Vec3 O(0, 2.25, 1.85), n = O.clone().multiplyScalar(-1).normalize(), up = Vec3(0, 0.62, -0.78).normalize(), x = Vec3().crossVectors(up, n).normalize(), y = Vec3().crossVectors(n, x);
      const Mat4 M = Mat4().makeBasis(x, y, n).setPosition(O);
      const auto P = [&](double a, double b, double c = 0) { return Vec3(a, b, c).applyMatrix4(M); };
      sweep(K("line"), {{0, 0.03, 0.012}, {0, 0.62, 0.62}, {0, 1.4, 1.24}, P(0, -0.02, 0.13)}, 0.0014, d.sk, {.cols = 4});
      for (double b : {0.2, -0.3}) sweep(K("line"), {P(0, -0.02, 0.13), P(0, b, 0.006)}, 0.0012, d.sk, {.cols = 4});
      const Line q = {{0, 0.36}, {0.3, 0.1}, {0, -0.44}, {-0.3, 0.1}};
      for (int i = 0; i < 4; i++) {
        if (d.worn >= 3 && i == 1) continue;
        cut(K(i % 2 ? "second" : "main"), d.sk, {{0, 0.1}, q[i], q[(i + 1) % 4]}, 0.003, {.m = M});
      }
      sweep(K("wood"), {P(0, 0.37, -0.006), P(0, -0.45, -0.006)}, 0.0048, d.sk, {.cols = 6, .caps = true});
      sweep(K("wood"), {P(-0.31, 0.1, -0.006), P(0, 0.1, -0.026), P(0.31, 0.1, -0.006)}, 0.0044, d.sk, {.cols = 6, .caps = true});
      // (the tail hangs from the kite and drifts a little down the wind)
      List<Vec3> tail;
      for (int i = 0; i < 22; i++) { const double f = i / 21.0; tail.push_back(P(0.09 * sin(f * 9) * f, -0.44, -0.008).add(Vec3(0, -0.72 * f, 0.26 * f - 0.1 * f * f))); }
      sweep(K("line"), tail, 0.0026, d.sk, {.cols = 5, .caps = true});
      for (int i = 3; i < (d.worn >= 2 ? 12 : 21); i += 3) for (int s : {1, -1}) cut(K(i % 2 ? "second" : "main"), d.sk, {{0, 0}, {s * 0.045, 0.022}, {s * 0.045, -0.022}}, 0.003, {.m = Mat4().makeBasis(x, y, n).setPosition(tail[i])});
    },
    .moves = {{"kite", {.about = "the kite on its line, slipping to one side and dipping", .at = {0, 0.03, 0.012}, .turn = V3{5, 0, 9}}}},
  });

  reg({
    .id = "discus",
    .label = "Discus",
    .about = "A disc of wood with a bronze rim and a bronze heart, 22 cm across, flat against the palm with the last joints of the fingers over its edge. `Throw`; `Give`.",
    .kind = "toy",
    .filed = filed("ancient | modern scifi"),
    .channels = {{"main", {.label = "Wood", .color = "#8a5a34", .kind = "plastic"}}, {"metal", {.label = "Rim & heart", .color = "#b08a45", .kind = "metal"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 D = onPalm() * xf({0.0, 0.028, 0.0}, {90 * DEG, 0, 0});
      const double R = 0.11, T = 0.017;
      lathe(d.m("main"), {{0.028, 0.004}, {0.03, 0.002}, {R - 0.012, T * 0.42}, {R - 0.012, T * 1.58}, {0.03, T * 2 - 0.002}, {0.028, T * 2 - 0.004}}, D, d.sk, {.cols = 32});
      lathe(d.m("metal"), {{R - 0.014, T * 0.4}, {R - 0.003, T * 0.6}, {R, T}, {R - 0.003, T * 1.4}, {R - 0.014, T * 1.6}}, D, d.sk, {.cols = 32});
      lathe(d.m("metal"), {{0, 0}, {0.027, 0.001}, {0.0295, 0.004}, {0.0295, T * 2 - 0.004}, {0.027, T * 2 - 0.001}, {0, T * 2}}, D, d.sk, {.cols = 20});
      if (d.worn >= 2) box(d.m("metal"), D * xf({0.06, T * 1.78, 0.02}, {0, 0.6, 0}), {0.05, 0.0014, 0.002}, d.sk);
    },
  });

  reg({
    .id = "surfboard",
    .label = "Surfboard",
    .about = "A board of 1.9 m under the arm: the fingers are round its lower edge and it stands up from them on edge between the arm and the ribs (it hangs in the hand, +Z to the ground), its nose ahead (+Y), three fins behind. `CarryHung`; stood in the sand by the towel.",
    .kind = "load",
    .filed = filed("modern southseas | medieval scifi"),
    .channels = {{"main", {.label = "Board", .color = "#f2efe4", .kind = "plastic"}}, {"stripe", {.label = "Stripe", .color = "#e06a3a", .kind = "plastic"}}, {"dark", {.label = "Fins & pad", .color = "#2a3a44", .kind = "rubber"}}},
    .grip = "handle",
    .thick = 0.036,
    .hangs = true,
    .build = [](const PropDraw& d) {
      // (its breadth goes up from the hand, -Z; its deck is to the arm, its underside to the body, +X)
      const double k = d.body, L = 1.9, W = 0.235 * k, T = 0.026, X = 0.012;
      const auto half = [&](double f) { return W * pow(max(0.03, sin(PI * pow(min(1, 0.05 + f * 0.93), 0.86))), 0.6); };
      const auto deep = [&](double f) { return T * pow(max(0.1, sin(PI * min(1, 0.05 + f * 0.93))), 0.45); };
      const int n = 26;
      const auto at = [&](double f, double o = 0) { return Vec3(X + o + 0.05 * pow(max(0, f - 0.62), 2), lerp(-L * 0.44, L * 0.56, f), 0.016 - W); };
      List<Vec3> P;
      for (int i = 0; i <= n; i++) P.push_back(at(double(i) / n));
      sweep(d.m("main"), P, [&](double f) { return Girth(half(f), deep(f)); }, d.sk, {.cols = 16, .caps = true, .up = Vec3(1, 0, 0)});
      sweep(d.m("stripe"), {P.begin() + 1, P.begin() + n}, [&](double f) { return Girth(0.024, deep(0.04 + f * 0.92) + 0.0012); }, d.sk, {.cols = 8, .caps = true, .up = Vec3(1, 0, 0)});
      if (d.worn < 3) for (int s : {-1, 0, 1}) cut(d.m("dark"), d.sk, {{0, 0}, {0.1, 0}, {0.028, 0.085}, {-0.028, 0.105}}, 0.007, {.m = Mat4().makeBasis(Vec3(0, 1, 0), Vec3(1, 0, 0), Vec3(0, 0, -1)).setPosition(X + T * 0.62, -L * 0.44 + (s ? 0.24 : 0.12), 0.016 - W + s * 0.13 * k)});
      box(d.m("dark"), xf(at(0.2, -T * 0.94).toArray()), {0.005, 0.26, 0.24 * k}, d.sk);
    },
  });

  reg({
    .id = "stopwatch",
    .label = "Stopwatch",
    .about = "A round steel stopwatch in the palm with its face up, a crown and a button over its top under the thumb, a hand that runs (`hand` is a minute) and a cord round the wrist. `CheckWatch`, `PressButton`.",
    .kind = "device",
    .filed = filed("steam-modern"),
    .channels = {{"main", {.label = "Case", .color = "#c2c7cb", .kind = "metal"}}, {"face", {.label = "Dial", .color = "#f6f3e8"}}, {"lines", {.label = "Marks", .color = "#1d1a17"}}, {"hand", {.label = "Hand", .color = "#c8241f", .kind = "metal"}}, {"cord", {.label = "Cord", .color = "#24262a", .kind = "straw"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Vec3 C(0.0, 0.028, 0);
      const Mat4 D = xf(C.toArray(), {90 * DEG, 0, 0});
      const double R = 0.0265;
      const auto put = [&](double a, double r, double z) { return xf({C.x + r * sin(a), C.y + r * cos(a), z}, {0, 0, -a}); };
      lathe(d.m("main"), {{0, -0.006}, {R - 0.003, -0.006}, {R, -0.002}, {R, 0.009}, {R - 0.0025, 0.0125}, {R - 0.0035, 0.009}, {0, 0.009}}, D, d.sk, {.cols = 28});
      lathe(d.m("face"), {{R - 0.0036, 0.0098}, {0, 0.0098}}, D, d.sk, {.cols = 26});
      for (int i = 0; i < 12; i++) box(d.m("lines"), put((i / 12.0) * TAU, R - 0.0075, 0.0102), {i % 3 ? 0.0009 : 0.0018, i % 3 ? 0.0035 : 0.0055, 0.0006}, d.sk);
      lathe(d.m("lines"), {{0.0062, 0.0101}, {0.0068, 0.0104}, {0.0062, 0.0106}}, xf({C.x, C.y + 0.0105, 0}, {90 * DEG, 0, 0}), d.sk, {.cols = 14});
      const ToSink K = d.part("hand");
      box(K("hand"), xf({C.x, C.y + 0.007, 0.0112}), {0.0011, 0.022, 0.0007}, d.sk);
      cyl(K("hand"), xf({C.x, C.y, 0.0112}, {90 * DEG, 0, 0}), 0.0018, 0.0018, 0.0012, d.sk, 9);
      rod(d.m("main"), d.sk, 0.0038, C.y + R - 0.001, C.y + R + 0.008);
      rod(d.m("main"), d.sk, 0.0062, C.y + R + 0.007, C.y + R + 0.014);
      if (d.worn < 3) box(d.m("main"), put(0.72, R + 0.004, 0.002), {0.006, 0.01, 0.005}, d.sk);
      List<Vec3> eye;
      for (const auto& [x, y] : arc(C.x, C.y + R + 0.015, 0.008, -20, 200, 12)) eye.emplace_back(x, y, 0.001);
      sweep(d.m("main"), eye, 0.0015, d.sk, {.cols = 5});
      sweep(d.m("cord"), {{0, C.y + R + 0.022, 0.001}, {0.03, C.y + R + 0.012, 0.01}, {0.045, C.y - 0.01, 0.006}, {0.036, C.y - 0.06, -0.012}, {0.02, C.y - 0.09, -0.03}}, 0.0016, d.sk, {.cols = 5, .caps = true});
    },
    .moves = {{"hand", {.about = "the hand, once round", .at = {0.0, 0.028, 0.012}, .turn = V3{0, 0, -360}}}},
  });

  reg({
    .id = "puppet",
    .label = "String puppet",
    .about = "A small gentleman in a red coat on nine strings: a cross of wood in the fist, and he 52 cm under it (he hangs, +Z), with joints at the shoulders, hips and knees; one leg and one arm are drawn up when the cross is tipped (`step`). `Shake`, `Give`; `Bow` for the one who works him.",
    .kind = "toy",
    .filed = filed("medieval-modern | fantasy horror"),
    .channels = {{"main", {.label = "Coat", .color = "#b5302a", .kind = "cloth"}}, {"second", {.label = "Breeches", .color = "#2f3f5a", .kind = "cloth"}}, {"wood", {.label = "Wood", .color = "#e0b88a", .kind = "plastic"}}, {"dark", {.label = "Hat, shoes & eyes", .color = "#1f1a1c", .kind = "felt"}}, {"cord", {.label = "Strings", .color = "#ece6d6", .kind = "straw", .ink = false}}},
    .grip = "handle",
    .thick = 0.024,
    .hangs = true,
    .build = [](const PropDraw& d) {
      // he is built standing, 64 cm under the fist to his soles, his face to where the thumb points off (+Y)
      const Mat4 D = under(0.64) * xf({0, 0, 0}, {0, PI, 0});
      const ToSink S = d.part("step");
      const auto at = [&](double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(D); };
      const auto B = [&](Sink& sink, const V3& p, const V3& r) { ball(sink, D * xf(p, {0, 0, 0}, r), d.sk, {.rows = 8, .cols = 12}); };
      const auto L = [&](Sink& sink, const V3& a, const V3& b, double r0, Opt<double> r1 = {}) { sweep(sink, {at(a[0], a[1], a[2]), at(b[0], b[1], b[2])}, [&](double f) { return lerp(r0, orElse(r1, r0), f); }, d.sk, {.cols = 8, .caps = true}); };
      B(d.m("wood"), {0, 0.31, 0.004}, {0.026, 0.031, 0.027});
      B(d.m("wood"), {0, 0.308, 0.032}, {0.005, 0.005, 0.009});
      for (int s : {1, -1}) B(d.m("dark"), {s * 0.0105, 0.316, 0.0275}, {0.0038, 0.0045, 0.003});
      L(d.m("wood"), {0, 0.286, 0}, {0, 0.262, 0}, 0.0095);
      lathe(d.m("dark"), {{0.035, 0.328}, {0.036, 0.331}, {0.021, 0.334}, {0.0195, 0.368}, {0, 0.37}}, D, d.sk, {.cols = 16});
      lathe(d.m("main"), {{0, 0.268}, {0.021, 0.266}, {0.034, 0.254}, {0.031, 0.21}, {0.034, 0.18}, {0.044, 0.14}, {0.03, 0.142}, {0, 0.17}}, D * xf({0, 0, 0}, {0, 0, 0}, {1, 1, 0.72}), d.sk, {.cols = 16});
      for (int i = 0; i < 3; i++) B(d.m("wood"), {0, 0.245 - i * 0.018, 0.0245}, {0.003, 0.003, 0.002});
      // limbs of two pieces with a gap at the joint, those that lift are in `step`
      for (int s : {1, -1}) {
        const ToSink& leg = s > 0 ? S : d.m;
        const ToSink& arm = s < 0 ? S : d.m;
        L(leg("second"), {s * 0.0175, 0.158, 0}, {s * 0.019, 0.096, 0.002}, 0.0125, 0.0105);
        L(leg("wood"), {s * 0.019, 0.088, 0.002}, {s * 0.02, 0.022, 0}, 0.0075, 0.0065);
        B(leg("dark"), {s * 0.02, 0.012, 0.009}, {0.0105, 0.0095, 0.0195});
        L(arm("main"), {s * 0.036, 0.252, 0}, {s * 0.054, 0.206, 0.002}, 0.0105, 0.0092);
        if (!(d.worn >= 3 && s > 0)) {
          L(arm("main"), {s * 0.055, 0.2, 0.003}, {s * 0.056, 0.16, 0.012}, 0.0088, 0.0092);
          B(arm("wood"), {s * 0.056, 0.15, 0.015}, {0.0085, 0.0105, 0.0085});
        }
      }
      // the cross: one bar in the fist (it lies along it), one across it; and the strings
      rod(d.m("wood"), d.sk, 0.0115, -0.1, 0.12, {.segs = 8});
      sweep(d.m("wood"), {{-0.1, 0.085, 0.004}, {0.1, 0.085, 0.004}}, 0.0082, d.sk, {.cols = 7, .caps = true});
      const auto string = [&](const Vec3& a, const Vec3& b) { sweep(d.m("cord"), {a, a.clone().lerp(b, 0.5), b}, 0.0009, d.sk, {.cols = 4}); };
      for (int s : {1, -1}) {
        string({s * 0.096, 0.085, 0.01}, at(-s * 0.019, 0.094, 0.012));
        string({s * 0.05, 0.085, 0.01}, at(-s * 0.056, 0.158, 0.02));
        string({s * 0.006, 0.03, 0.012}, at(-s * 0.024, 0.326, 0));
      }
      string({0, -0.092, 0.01}, at(0, 0.18, -0.026));
    },
    .moves = {{"step", {.about = "his left leg and right arm, lifted", .at = {0.02, 0, 0.36}, .turn = V3{46, 0, 0}}}},
  });

  reg({
    .id = "stickmask",
    .label = "Mask on a stick",
    .about = "A half mask with gold round the eyes and a fan of feathers, on a rod held at its lower end: the mask stands 24 cm over the fist to one side, so that it comes before the face and goes away again when one is asked to dance. `Bless`, `HoldTorch`; `FanSelf`, half before the face.",
    .kind = "token",
    .filed = filed("renaissance-steam europe | modern fantasy horror"),
    .channels = {{"main", {.label = "Mask", .color = "#2f3a6a", .kind = "felt"}}, {"trim", {.label = "Gold", .color = "#d9b45a", .kind = "metal"}}, {"feather", {.label = "Feathers", .color = "#2f7f86", .kind = "felt"}}, {"wood", {.label = "Rod", .color = "#1f1a18", .kind = "plastic"}}, {"gem", {.label = "Stone", .color = "#d0304a", .kind = "glass"}}},
    .grip = "handle",
    .thick = 0.02,
    .build = [](const PropDraw& d) {
      rod(d.m("wood"), d.sk, 0.0062, -0.1, 0.235, {.segs = 9});
      for (double y : {-0.1, 0.06}) lathe(d.m("trim"), {{0, y - 0.006}, {0.0085, y - 0.004}, {0.0085, y + 0.004}, {0, y + 0.006}}, FLAT, d.sk, {.cols = 10});
      // the mask: a curved band with two eyes left out of it, built of strips over, under and between them
      const Vec3 C(0.066, 0.25, 0.006);
      const double W = 0.078;
      const auto at = [&](double x, double y, double o) { return Vec3(C.x + x, C.y + y, C.z + o - 2.6 * x * x); };
      const auto top = [](double x) { return 0.036 + 0.02 * smoothstep(0.02, 0.07, abs(x)) - 0.012 * exp(-pow(x / 0.014, 2)); };
      const auto low = [](double x) { return -0.036 + 0.03 * smoothstep(0.045, 0.078, abs(x)) + 0.02 * exp(-pow(x / 0.013, 2)); };
      const auto eye = [](double x) { const double off = (abs(x) - 0.034) / 0.0205; return off * off < 1 ? 0.0115 * sqrt(1 - off * off) : 0; };
      for (bool back : {false, true}) for (int half : {1, -1}) sheet(d.m("main"), 5, 40, [&](double u, double v, Vec3& q) {
        const double x = lerp(-W, W, back ? 1 - u : u), e = eye(x), a = half > 0 ? e : low(x), b = half > 0 ? top(x) : -e;
        q = at(x, lerp(a, b, v), back ? -0.0016 : 0.0016);
      }, [&] { return d.sk; }, Vec3(0, 0, back ? -1 : 1));
      for (int s : {1, -1}) {
        List<Vec3> hole;
        for (const auto& [a, b] : circle(0, 0, 1, 22)) hole.push_back(at(s * 0.034 + a * 0.021, b * 0.012, 0.002));
        sweep(d.m("trim"), hole, 0.0019, d.sk, {.closed = true, .cols = 5});
      }
      List<Vec3> over, below;
      for (int i = 0; i < 25; i++) {
        const double x = lerp(-W, W, i / 24.0);
        over.push_back(at(x, top(x), 0.001)), below.push_back(at(x, low(x), 0.001));
      }
      sweep(d.m("trim"), over, 0.0019, d.sk, {.cols = 5, .caps = true});
      sweep(d.m("trim"), below, 0.0019, d.sk, {.cols = 5, .caps = true});
      for (int i = 0; i < 7; i++) {
        if (d.worn >= 2 && (i == 1 || (d.worn >= 3 && i == 4))) continue;
        const double a = (i - 3) * 0.24, h = 0.125 - 0.012 * abs(i - 3);
        const Mat4 M = xf({C.x + 0.01 * (i - 3), C.y + 0.032, C.z - 0.0035 - 0.001 * abs(i - 3)}, {-0.08, 0, -a});
        cut(d.m("feather"), d.sk, {{-0.003, 0}, {0.003, 0}, {0.013, h * 0.45}, {0.0135, h * 0.75}, {0, h}, {-0.0135, h * 0.75}, {-0.013, h * 0.45}}, 0.0018, {.m = M});
        ball(d.m("trim"), M * xf({0, h * 0.76, 0.0012}, {0, 0, 0}, {0.0068, 0.0095, 0.0014}), d.sk, {.rows = 4, .cols = 9});
      }
      ball(d.m("gem"), xf(at(0, 0.03, 0.004).toArray(), {0, 0, 0}, {0.0068, 0.0092, 0.005}), d.sk, {.rows = 5, .cols = 9});
    },
  });

  // ------------------------------------------------------------------------------------------------ medicine and learning

  reg({
    .id = "leechjar",
    .label = "Leech jar",
    .about = "A white pharmacy jar with holes in its lid and a word round it in gold, and somebody dark who has found the way up to the rim: held round its foot. `Give`, `Take`, `Examine`.",
    .kind = "vessel",
    .filed = filed("medieval-steam europe | horror"),
    .channels = {{"main", {.label = "Glaze", .color = "#efece0", .kind = "plastic"}}, {"trim", {.label = "Gold & letters", .color = "#c99a3a", .kind = "metal"}}, {"dark", {.label = "Holes", .color = "#1d1a17", .kind = "felt"}}, {"leech", {.label = "Leech", .color = "#3a3024", .kind = "leather"}}},
    .grip = "handle",
    .thick = 0.058,
    .build = [](const PropDraw& d) {
      lathe(d.m("main"), {{0, -0.05}, {0.034, -0.05}, {0.036, -0.045}, {0.029, -0.036}, {0.029, 0.03}, {0.042, 0.055}, {0.05, 0.085}, {0.05, 0.12}, {0.044, 0.136}, {0.046, 0.142}, {0.041, 0.143}}, FLAT, d.sk, {.cols = 26});
      if (d.worn < 3) {
        lathe(d.m("main"), {{0.047, 0.142}, {0.047, 0.148}, {0.036, 0.158}, {0.012, 0.166}, {0.0085, 0.171}, {0.012, 0.179}, {0.008, 0.185}, {0, 0.186}}, FLAT, d.sk, {.cols = 26});
        for (int i = 0; i < 8; i++) {
          const double a = (i / 8.0) * TAU;
          lathe(d.m("dark"), {{0.0034, 0}, {0, 0.0006}}, along(Vec3(0.029 * cos(a), 0.1605, 0.029 * sin(a)), Vec3(0.42 * cos(a), 0.9, 0.42 * sin(a)).normalize()), d.sk, {.cols = 8});
        }
      }
      for (double y : {-0.042, 0.066, 0.13}) lathe(d.m("trim"), {{y > 0.1 ? 0.0462 : y > 0 ? 0.0462 : 0.0342, y - 0.002}, {y > 0.1 ? 0.0488 : y > 0 ? 0.0486 : 0.036, y}, {y > 0.1 ? 0.0452 : y > 0 ? 0.0482 : 0.033, y + 0.002}}, FLAT, d.sk, {.cols = 26});
      for (int i = 0; i < 7; i++) {
        const double a = 90 * DEG + (3 - i) * 0.19;
        box(d.m("trim"), xf({0.0502 * cos(a), 0.1, 0.0502 * sin(a)}, {0, 90 * DEG - a, 0}), {i % 3 ? 0.0034 : 0.0062, 0.016, 0.0014}, d.sk);
      }
      sweep(d.m("leech"), {{0.022, 0.092, 0.047}, {0.032, 0.115, 0.0405}, {0.03, 0.134, 0.0365}, {0.026, 0.148, 0.041}, {0.018, 0.155, 0.05}}, [](double f) { return 0.0058 * pow(sin(PI * (0.16 + 0.76 * f)), 0.7); }, d.sk, {.cols = 8, .caps = true});
    },
  });

  reg({
    .id = "bonesaw",
    .label = "Bone saw",
    .about = "A surgeon's saw: a turned ebony handle in the fist like that of a pistol, a deep steel frame and a fine blade 24 cm long out ahead (+Z), its teeth down. It was clean when they started. `Saw`.",
    .kind = "tool",
    .filed = filed("sail steam machine | horror wasteland"),
    .channels = {{"main", {.label = "Handle", .color = "#241c1a", .kind = "plastic"}}, {"metal", {.label = "Frame", .color = "#aab2b8", .kind = "metal"}}, {"blade", {.label = "Blade", .color = "#d3d9dc", .kind = "metal"}}, {"blood", {.label = "Stains", .color = "#7a1a18", .kind = "felt"}}},
    .grip = "handle",
    .thick = FistGirth(0.027, 0.034),
    .build = [](const PropDraw& d) {
      sweep(d.m("main"), {{0, -0.07, 0.024}, {0, -0.05, 0.004}, {0, -0.01, -0.002}, {0, 0.035, 0.002}, {0, 0.062, 0.03}}, [&](double f) { return Girth(0.0132 * d.hand * (1.1 - 0.15 * f), 0.017 * (1.08 - 0.12 * f)); }, d.sk, {.cols = 10, .caps = true, .up = Vec3(1, 0, 0)});
      lathe(d.m("metal"), {{0.0135, -0.012}, {0.0165, -0.006}, {0.0165, 0.006}, {0.012, 0.012}}, along(Vec3(0, 0.058, 0.036), Vec3(0, 0.3, 1).normalize()), d.sk, {.cols = 12});
      const double z0 = 0.05, z1 = 0.31, y0 = -0.012, y1 = 0.092;
      sweep(d.m("metal"), {{0, y0 - 0.004, z0}, {0, 0.05, z0 - 0.002}, {0, y1, z0 + 0.016}, {0, y1 + 0.008, (z0 + z1) / 2}, {0, y1 - 0.004, z1 - 0.012}, {0, 0.05, z1}, {0, y0 - 0.004, z1}}, Girth(0.0042, 0.0062), d.sk, {.cols = 7, .caps = true, .up = Vec3(1, 0, 0)});
      box(d.m("blade"), xf({0, y0 + 0.004, (z0 + z1) / 2}), {0.0014, 0.016, z1 - z0}, d.sk);
      for (int i = 0; i < 34; i++) if (!(d.worn >= 2 && i % 11 == 5)) cut(d.m("blade"), d.sk, {{z0 + 0.008 + i * 0.0072, y0 - 0.003}, {z0 + 0.0152 + i * 0.0072, y0 - 0.003}, {z0 + 0.0135 + i * 0.0072, y0 - 0.0085}}, 0.0014, {.m = EDGE});
      for (double z : {z0, z1}) cyl(d.m("metal"), xf({0, y0 + 0.004, z}, {0, 0, 90 * DEG}), 0.0078, 0.0078, 0.013, d.sk, 10);
      if (d.worn >= 1) for (const auto& [z, l] : Line{{0.12, 0.05}, {0.2, 0.03}}) box(d.m("blood"), xf({0, y0 + 0.001, z}), {0.002, 0.011, l}, d.sk);
    },
  });

  reg({
    .id = "armillary",
    .label = "Armillary sphere",
    .about = "The heavens in brass rings about a small earth, on a turned foot in the fist: a broad band with marks for the horizon, a meridian, two circles that turn (`heavens`), and an arrow through all of it, 24 cm across. `Examine`; `Give`, `Take`.",
    .kind = "token",
    .filed = filed("ancient medieval-steam | mideast eastasia fantasy"),
    .channels = {{"main", {.label = "Rings", .color = "#c99a3a", .kind = "metal"}}, {"dark", {.label = "Marks & foot", .color = "#4a2f1a", .kind = "plastic"}}, {"earth", {.label = "Earth", .color = "#3f6f9a", .kind = "plastic"}}},
    .grip = "handle",
    .thick = 0.032,
    .build = [](const PropDraw& d) {
      lathe(d.m("dark"), {{0, -0.075}, {0.044, -0.075}, {0.046, -0.068}, {0.02, -0.056}, {0.0145, -0.04}, {0.0165, 0}, {0.0135, 0.04}, {0.018, 0.07}, {0.0105, 0.09}, {0, 0.092}}, FLAT, d.sk, {.cols = 20});
      const Mat4 C = xf({0, 0.225, 0});
      const double R = 0.12;
      const auto ringOf = [&](Sink& sink, const Mat4& M, double r, double w, double t = 0.0022) { lathe(sink, {{r - t, -w}, {r + t, -w}, {r + t, w}, {r - t, w}, {r - t, -w}}, M, d.sk, {.cols = 44}); };
      // the horizon, borne by four arms; the meridian; the axis at a slant
      ringOf(d.m("main"), C, R + 0.006, 0.009);
      for (int i = 0; i < 24; i++) box(d.m("dark"), C * xf({0, 0, 0}, {0, (i / 24.0) * TAU, 0}) * xf({0, 0, R + 0.0086}), {0.002, i % 2 ? 0.008 : 0.013, 0.0012}, d.sk);
      for (int i = 0; i < 4; i++) {
        const double a = (i / 4.0) * TAU + 0.785;
        if (d.worn >= 3 && i == 1) continue;
        sweep(d.m("main"), {{0.008 * cos(a), 0.088, 0.008 * sin(a)}, {0.075 * cos(a), 0.118, 0.075 * sin(a)}, {(R + 0.006) * cos(a), 0.217, (R + 0.006) * sin(a)}}, 0.0032, d.sk, {.cols = 6, .caps = true});
      }
      const Mat4 tilt = C * xf({0, 0, 0}, {0, 0, 24 * DEG});
      ringOf(d.m("main"), tilt * xf({0, 0, 0}, {90 * DEG, 0, 0}), R, 0.0042);
      sweep(d.m("main"), through(tilt, {{0, -R - 0.03, 0}, {0, R + 0.032, 0}}), 0.0024, d.sk, {.cols = 6, .caps = true});
      lathe(d.m("main"), {{0.0095, 0}, {0, 0.026}}, tilt * xf({0, R + 0.03, 0}), d.sk, {.cols = 6});
      const ToSink H = d.part("heavens");
      ringOf(H("main"), tilt, R - 0.007, 0.0045);
      ringOf(H("main"), tilt * xf({0, 0, 0}, {23.5 * DEG, 0, 0}), R - 0.0135, 0.0095);
      ringOf(H("main"), tilt * xf({0, 0, 0}, {90 * DEG, 0, 60 * DEG}), R - 0.0195, 0.0028);
      for (int s : {1, -1}) ringOf(H("main"), tilt * xf({0, s * 0.07, 0}), 0.0795, 0.0026);
      ball(d.m("earth"), tilt * sized(0.0235), d.sk, {.rows = 10, .cols = 14});
    },
    .moves = {{"heavens", {.about = "the inner rings, once about the axis", .at = {0, 0.225, 0}, .turn = V3{0, 360, 0}}}},
  });

  reg({
    .id = "globe",
    .label = "Globe",
    .about = "A globe 28 cm across in a brass half ring on a turned foot, its lands from no map there is, a dragon where nobody has been; it turns on its axis (`ball`). It stands on a desk, its front to whoever sits there (-Z). `Point` for a finger.",
    .kind = "stand",
    .filed = filed("renaissance-modern | fantasy"),
    .channels = {{"main", {.label = "Seas", .color = "#5a8ea8", .kind = "plastic"}}, {"land", {.label = "Lands", .color = "#c9ab6a", .kind = "felt"}}, {"lines", {.label = "Lines", .color = "#3a4a50", .kind = "felt"}}, {"brass", {.label = "Ring", .color = "#c99a3a", .kind = "metal"}}, {"wood", {.label = "Foot", .color = "#5a3622", .kind = "plastic"}}},
    .grip = "item",
    .tall = 0.42,
    .build = [](const PropDraw& d) {
      const Mat4 O = xf({0, 0, 0.2});
      const double Y = 0.25, R = 0.14;
      lathe(d.m("wood"), {{0, 0}, {0.09, 0}, {0.094, 0.008}, {0.088, 0.018}, {0.04, 0.028}, {0.018, 0.045}, {0.021, 0.062}, {0.012, 0.078}, {0, 0.08}}, O, d.sk, {.cols = 26});
      const Mat4 C = O * xf({0, Y, 0}, {0, 0, 23 * DEG});
      List<Vec3> meridian;
      for (const auto& [a, b] : arc(0, 0, R + 0.014, -98, 98, 36)) meridian.push_back(Vec3(-a, b, 0).applyMatrix4(C));
      sweep(d.m("brass"), meridian, Girth(0.0068, 0.0026), d.sk, {.cols = 6, .caps = true, .up = Vec3(0, 0, 1)});
      sweep(d.m("brass"), {{0, 0.074, 0.2}, {-0.02, 0.086, 0.2}, {-0.052, 0.094, 0.2}}, 0.0068, d.sk, {.cols = 8, .caps = true});
      for (int s : {1, -1}) sweep(d.m("brass"), through(C, {{0, s * (R - 0.002), 0}, {0, s * (R + 0.02), 0}}), 0.0042, d.sk, {.cols = 7, .caps = true});
      const ToSink B = d.part("ball");
      ball(B("main"), C * sized(R), d.sk, {.rows = 22, .cols = 34});
      // lands: patches that lie on the ball, each of an outline of its own; lines round it
      const auto on = [&](double la, double lo, double r) { return Vec3(r * cos(la) * sin(lo), r * sin(la), r * cos(la) * cos(lo)).applyMatrix4(C); };
      const auto land = [&](double la0, double lo0, double a, double b, double s) {
        sheet(B("land"), 5, 26, [&](double u, double v, Vec3& q) {
          const double t = u * TAU, k = v * (1 + 0.22 * sin(t * 3 + s) + 0.13 * sin(t * 5 + s * 2));
          q = on(la0 + a * k * sin(t), lo0 + (b * k * cos(t)) / max(0.3, cos(la0)), R + 0.0016);
        }, [&] { return d.sk; }, on(la0, lo0, 1) - Vec3(0, 0, 0).applyMatrix4(C));
      };
      land(0.35, 3.4, 0.42, 0.55, 1);
      land(-0.45, 3.1, 0.34, 0.3, 3);
      land(0.6, 1.5, 0.3, 0.6, 5);
      land(-0.2, 1.4, 0.4, 0.34, 2);
      land(0.1, 5.0, 0.5, 0.36, 7);
      land(-0.7, 5.4, 0.2, 0.4, 4);
      land(0.95, 4.6, 0.18, 0.4, 6);
      land(-0.1, 0.2, 0.16, 0.2, 8);
      for (double la : {-0.41, 0.0, 0.41}) {
        List<Vec3> line;
        for (int i = 0; i < 48; i++) line.push_back(on(la, (i / 48.0) * TAU, R + 0.0006));
        sweep(B("lines"), line, 0.0011, d.sk, {.closed = true, .cols = 4});
      }
      for (int k = 0; k < 6; k++) {
        List<Vec3> line;
        for (int i = 0; i < 48; i++) {
          const double t = (i / 48.0) * TAU;
          line.push_back(Vec3(cos(t), sin(t), 0).applyAxisAngle(Vec3(0, 1, 0), (k / 6.0) * PI).multiplyScalar(R + 0.0006).applyMatrix4(C));
        }
        sweep(B("lines"), line, 0.0008, d.sk, {.closed = true, .cols = 4});
      }
      if (d.worn >= 2) ball(d.m("lines"), xf({0.05, Y + 0.1, 0.075}, {0, 0, 0}, {0.02, 0.012, 0.004}), d.sk, {.rows = 4, .cols = 8});
    },
    .moves = {{"ball", {.about = "the globe, once about its axis", .at = {0, 0.25, 0.2}, .turn = V3{0, 360, 0}}}},
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0}}, {"up", {0, 1, 0}}}; },
  });
}
}  // namespace fx
