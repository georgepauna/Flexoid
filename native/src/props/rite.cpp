#include "rite.h"

#include "arms.h"
#include "house.h"
#include "quest.h"

// What rites are done with: smoke and offerings, what the future is read from, what is carried before kings and gods, and
// what is shaken, beaten and blown for them.

namespace fx::props {
namespace {

/** Ten flat stones with a sign on each: where each lies on the cloth (x, z, turn). */
constexpr V3 CAST[] = {{-0.12, 0.05, 0.3}, {-0.05, 0.1, 1.2}, {0.03, 0.06, 2.4}, {0.11, 0.09, 0.8}, {0.14, -0.02, 2.0}, {0.05, -0.03, 0.1}, {-0.03, 0.0, 1.7}, {-0.1, -0.05, 2.8}, {0.0, -0.1, 0.9}, {0.09, -0.11, 1.5}};
/** The sign on a stone, as strokes {x, y, long, turn} in a square of 1. */
const List<V4> SIGNS[] = {
  {{0, 0, 0.9, 90}, {0.16, 0.18, 0.45, 35}, {0.16, -0.08, 0.45, 35}},
  {{-0.18, 0, 0.9, 90}, {0.18, 0, 0.9, 90}, {0, 0, 0.5, -38}},
  {{0, 0, 0.9, 90}, {0, 0.28, 0.5, 40}, {0, 0.28, 0.5, -40}},
  {{-0.12, 0.16, 0.5, 45}, {-0.12, -0.16, 0.5, -45}, {0.16, 0, 0.8, 90}},
  {{0, 0, 0.8, 52}, {0, 0, 0.8, -52}},
};
void stone(const ToSink& m, const Skin& sk, const Mat4& at, int i) {
  ball(m("stone"), at * xf({0, 0.0052, 0}, {0, 0, 0}, {0.0145 + 0.0015 * (i % 3), 0.0052, 0.0185 - 0.0012 * (i % 2)}), sk, {.rows = 5, .cols = 9});
  for (const auto& [x, y, l, a] : SIGNS[i % std::size(SIGNS)]) box(m("sign"), at * xf({x * 0.018, 0.0101, -y * 0.018}, {0, a * DEG, 0}), {l * 0.018, 0.0012, 0.0024}, sk);
}
/** A star of eight points, every other one long, with its middle at `y`: `r0` in its hollows, `r1` and `r2` at its points. */
Line star(double y, double r0, double r1, double r2, double from) {
  Line out;
  for (int i = 0; i < 16; i++) {
    const double a = (i / 16.0) * TAU + from, r = i % 2 ? r0 : i % 4 ? r1 : r2;
    out.push_back({r * cos(a), y + r * sin(a)});
  }
  return out;
}

}  // namespace
}  // namespace fx::props

namespace fx {
void bring_props_rite() {
  using namespace props;

  reg({
    .id = "censer",
    .label = "Censer",
    .about = "A pierced brass bowl of glowing incense under a tall pierced lid, hung on three chains from a ring in the fist: its foot 62 cm from the fist to +Z, along the chains. What glows in it is a mesh of its own (`censer_glow`). It is a part (`swing`, 40 degrees ahead at 1 and as far back at -1) that goes to and fro in the fist, which `SwingCenser` does.",
    .kind = "tool",
    .filed = filed("ancient medieval-machine europe mideast | fantasy"),
    .channels = {{"main", {.label = "Brass", .color = "#c09a4a", .kind = "metal"}}, {"trim", {.label = "Chains", .color = "#8f7436", .kind = "metal"}}, {"dark", {.label = "Piercings", .color = "#2a1c12", .kind = "metal"}}, {"glow", {.label = "Embers", .color = "#ff7a2a", .kind = "glow"}}},
    .grip = "handle",
    .hangs = true,
    .build = [](const PropDraw& d) {
      const Mat4 at = hung(CENSER);
      const double H = CENSER;
      const auto q = [&](double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(at); };
      rod(d.m("main"), d.sk, 0.0085 * d.hand, -0.045, 0.045);
      // the ring it hangs by, the small cap the chains meet at
      const ToSink s = d.part("swing");
      List<Vec3> loop;
      for (const auto& [x, y] : arc(0, 0, 0.034, 200, 340, 8)) loop.push_back(q(0, H + y + 0.01, x * 1.3));
      sweep(s("main"), loop, 0.0048, d.sk, {.cols = 6, .caps = true});
      lathe(s("main"), {{0, H - 0.03}, {0.008, H - 0.034}, {0.03, H - 0.05}, {0.031, H - 0.055}, {0, H - 0.055}}, at, d.sk, {.cols = 12});
      // the bowl on its foot, and the lid: a dome, a drum with windows, a point
      lathe(s("main"), {{0, 0.004}, {0.034, 0}, {0.036, 0.008}, {0.016, 0.018}, {0.018, 0.026}, {0.046, 0.04}, {0.06, 0.07}, {0.06, 0.088}, {0.064, 0.09}, {0.064, 0.096}, {0.057, 0.098}}, at, d.sk, {.cols = 18});
      lathe(s("main"), {{0.06, 0.099}, {0.056, 0.12}, {0.044, 0.142}, {0.034, 0.15}, {0.034, 0.178}, {0.038, 0.18}, {0.038, 0.186}, {0.03, 0.19}, {0.012, 0.222}, {0.007, 0.226}, {0.009, 0.234}, {0, 0.244}}, at, d.sk, {.cols = 18});
      for (int i = 0; i < 6; i++) {
        const double a = (i / 6.0) * TAU + 0.26;
        box(s(i % 2 ? "glow" : "dark"), at * xf({0.0535 * cos(a), 0.121, 0.0535 * sin(a)}, {0, -a, 0.55}), {0.003, 0.018, 0.011}, d.sk);
        box(s(i % 2 ? "dark" : "glow"), at * xf({0.0342 * cos(a), 0.164, 0.0342 * sin(a)}, {0, -a, 0}), {0.002, 0.018, 0.009}, d.sk);
      }
      // three chains from the rim to the cap, one from the lid
      const auto chain = [&](const Vec3& a, const Vec3& b) {
        const int n = 16;
        for (int i = 0; i < n; i++) {
          if (d.worn >= 3 && i == 6) continue;
          const Vec3 c = a.clone().lerp(b, (i + 0.5) / n);
          lathe(s("trim"), {{0.0034, -0.0016}, {0.0056, 0}, {0.0034, 0.0016}, {0.0018, 0}, {0.0034, -0.0016}}, along(c, b - a) * xf({0, 0, 0}, {90 * DEG, i % 2 ? 90 * DEG : 0, 0}, {1, 1, 1.7}), d.sk, {.cols = 7});
        }
      };
      for (int i = 0; i < 3; i++) {
        const double a = (i / 3.0) * TAU;
        chain(q(0.06 * cos(a), 0.092, 0.06 * sin(a)), q(0.028 * cos(a), H - 0.054, 0.028 * sin(a)));
      }
      chain(q(0, 0.24, 0), q(0, H - 0.055, 0));
    },
    .moves = {{"swing", {.about = "the bowl on its chains, ahead and back", .at = {0, 0, 0}, .turn = V3{0, -40, 0}}}},
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, CENSER}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "offeringbowl",
    .label = "Bowl of offerings",
    .about = "A footed bowl of beaten metal on the open hand, heaped with fruit, flowers and coins (`offeringbowl_gift`: hide it for an empty bowl): 16 cm across. `Give`, `Take`, `HoldItem`.",
    .kind = "vessel",
    .filed = filed("ancient medieval-modern"),
    .channels = {{"main", {.label = "Bowl", .color = "#b08a45", .kind = "metal"}}, {"gift", {.label = "Fruit", .color = "#c4502e", .kind = "plastic"}}, {"bloom", {.label = "Flowers", .color = "#f0b13a", .kind = "cloth"}}, {"coin", {.label = "Coins", .color = "#d9c06a", .kind = "metal"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 at = onPalm() * xf({0, 0.012, 0}, {90 * DEG, 0, 0});
      const double R = 0.08;
      lathe(d.m("main"), {{0, 0.004}, {0.036, 0}, {0.034, 0.008}, {0.02, 0.016}, {0.028, 0.024}, {0.062, 0.04}, {R, 0.062}, {R + 0.004, 0.064}, {R, 0.067}, {0.06, 0.048}, {0, 0.034}}, at, d.sk, {.cols = 22, .warp = [](Vec3& q, double a, int i) { if (i > 4 && i < 9) q.y += 0.0024 * cos(a * 11); }});
      for (int i = 0; i < 7; i++) {
        const double a = i * 0.9, r = i ? 0.044 : 0, y = i ? 0.066 : 0.084, k = 0.0215 + 0.003 * (i % 2);
        ball(d.m("gift"), at * xf({r * cos(a), y, r * sin(a)}, {double(i), 0, 0.4}), d.sk, {.rows = 6, .cols = 8, .warp = [k](Vec3& q) { q.multiplyScalar(k); }});
      }
      for (int i = 0; i < 6; i++) {
        const double a = i * 1.05 + 0.5;
        const Vec3 c(0.054 * cos(a), 0.078 + 0.006 * (i % 2), 0.054 * sin(a));
        for (int k = 0; k < 5; k++) ball(d.m("bloom"), at * xf({c.x + 0.0085 * cos(k * TAU / 5), c.y, c.z + 0.0085 * sin(k * TAU / 5)}, {0, 0, 0}, {0.0068, 0.0034, 0.0068}), d.sk, {.rows = 3, .cols = 6});
        ball(d.m("coin"), at * xf({c.x, c.y + 0.002, c.z}, {0, 0, 0}, {0.0045, 0.0036, 0.0045}), d.sk, {.rows = 3, .cols = 6});
      }
      if (d.worn < 3) for (int i = 0; i < 4; i++) cyl(d.m("coin"), at * xf({0.066 * cos(i * 1.6 + 0.2), 0.0675, 0.066 * sin(i * 1.6 + 0.2)}, {0.25 * sin(i), 0, 0.3 * cos(i)}), 0.0115, 0.0115, 0.0022, d.sk, 12);
    },
  });

  reg({
    .id = "incense",
    .label = "Incense sticks",
    .about = "Three thin sticks of incense held together by their red ends in the fist, their tips glowing 27 cm out past the thumb (`incense_glow`). `Bless`, `Pray`; `Give`.",
    .kind = "tool",
    .filed = filed("ancient medieval-modern eastasia southasia nile mideast"),
    .channels = {{"main", {.label = "Incense", .color = "#6e4a34", .kind = "plastic"}}, {"stick", {.label = "Sticks", .color = "#b5382e", .kind = "plastic"}}, {"glow", {.label = "Tips", .color = "#ff7a2a", .kind = "glow"}}, {"ash", {.label = "Ash", .color = "#b9b3a8", .kind = "felt"}}},
    .grip = "handle",
    .thick = 0.012,
    .build = [](const PropDraw& d) {
      const Line feet = {{-0.0028, 0.0016}, {0.0028, 0.0016}, {0, -0.0032}};
      for (int i = 0; i < 3; i++) {
        const auto& [x, z] = feet[i];
        const double L = (d.worn >= 2 ? 0.17 : 0.27) - i * 0.018;
        const Vec3 tip(x * 9, L, z * 9), a(x, -0.06, z);
        const auto p = [&](double f) { return a.clone().lerp(tip, f); };
        sweep(d.m("stick"), {p(0), p(0.42)}, 0.0021, d.sk, {.cols = 5, .caps = true});
        sweep(d.m("main"), {p(0.4), p(0.94)}, 0.0032, d.sk, {.cols = 5, .caps = true});
        sweep(d.m("ash"), {p(0.935), p(0.98)}, 0.0031, d.sk, {.cols = 5, .caps = true});
        ball(d.m("glow"), xf(p(0.985).toArray(), {0, 0, 0}, 0.0036), d.sk, {.rows = 4, .cols = 6});
      }
    },
  });

  reg({
    .id = "ritualknife",
    .label = "Ritual knife",
    .about = "A knife that is not for bread: a waved double-edged blade 25 cm out past the thumb with signs cut down it, a crescent of a guard, a stone in the pommel. `Bless`, `Stab`, `Slash`.",
    .kind = "weapon",
    .filed = filed("ancient medieval-machine | fantasy horror"),
    .channels = {{"blade", {.label = "Blade", .color = "#9aa3aa", .kind = "metal"}}, {"glow", {.label = "Signs & stone", .color = "#b0342e", .kind = "glow"}}, {"hilt", {.label = "Hilt", .color = "#c2a050", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#241a22", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0118 * d.hand, L = 0.29;
      const auto wave = [](double y) { return 0.0075 * sin((y - 0.07) * 58); };
      const int n = 22;
      const auto side = [&](int s) {
        Line out;
        for (int i = 0; i <= n; i++) {
          const double f = double(i) / n, y = lerp(0.075, L, f);
          out.push_back({wave(y) * (1 - 0.6 * f) + s * 0.0165 * (1 - pow(f, 2.2)), y});
        }
        return out;
      };
      bound(d, "grip", "hilt", r, -0.06, 0.056, 4);
      sweep(d.m("hilt"), through(EDGE, xy(arc(0, 0.118, 0.056, 212, 328, 9))), [](double f) { return Girth(0.0075, 0.0062 - 0.003 * abs(2 * f - 1)); }, d.sk, {.cols = 6, .caps = true});
      Line back = reversed(side(-1));
      back.erase(back.begin());
      cut(d.m("blade"), d.sk, joined({side(1), back}), 0.0052, {.m = EDGE});
      if (d.worn < 3) for (int i = 0; i < 6; i++) {
        const double y = 0.1 + i * 0.024, z = wave(y) * 0.8;
        const List<V4> strokes = {{0.0072, 0.0018, 0, 0.7}, {0.0018, 0.011, 0, 0}, {0.0056, 0.0018, 0.005, -0.6}};
        for (int j = i % 2; j < 3; j++) {
          const auto& [w, h, dy, a] = strokes[j];
          box(d.m("glow"), xf({0, y + dy, z}, {a, 0, 0}), {0.0062, h, w}, d.sk);
        }
      }
      lathe(d.m("hilt"), {{0, -0.094}, {0.012, -0.09}, {0.016, -0.078}, {0.012, -0.066}, {0, -0.062}}, FLAT, d.sk, {.cols = 10});
      for (int s : {-1, 1}) ball(d.m("glow"), xf({s * 0.0125, -0.078, 0}, {0, 0, 0}, {0.0065, 0.0075, 0.0075}), d.sk, {.rows = 4, .cols = 8});
    },
  });

  reg({
    .id = "runestones",
    .label = "Rune stones",
    .about = "A handful of flat river stones with a sign cut in each, on the open hand: what is cast on the `runecloth` to be read. `CastLots`; `Give`, `Take`.",
    .kind = "token",
    .filed = filed("ancient medieval norse europe | fantasy"),
    .channels = {{"stone", {.label = "Stones", .color = "#8d8a80", .kind = "plastic"}}, {"sign", {.label = "Signs", .color = "#7a1f1a", .kind = "plastic"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 o = onPalm() * xf({0, 0, 0}, {90 * DEG, 0, 0});
      int i = 0;
      for (const auto& [x, y, z, t, l] : List<std::array<double, 5>>{{-0.022, 0, 0.016, 0.3, 0.1}, {0.012, 0, 0.024, 1.4, -0.12}, {0.026, 0.001, -0.008, 2.3, 0.05}, {-0.012, 0.001, -0.02, 0.9, 0.14}, {0.004, 0.0095, 0.002, 1.9, -0.16}, {-0.006, 0.0165, -0.006, 0.4, 0.2}})
        stone(d.m, d.sk, o * xf({x, y, -z}, {l, t, l * 0.7}), i++);
    },
  });

  reg({
    .id = "runecloth",
    .label = "Casting cloth",
    .about = "A square of cloth 44 cm across with a ring worked on it, laid on the ground or a table before whoever casts the `runestones`; the stones as they have fallen are a part of its own (part `cast`, not shown until they are thrown). `CastLots`.",
    .kind = "stand",
    .filed = filed("ancient medieval norse europe | fantasy"),
    .channels = {{"main", {.label = "Cloth", .color = "#4a2434", .kind = "cloth"}}, {"band", {.label = "Embroidery", .color = "#d3b15a", .kind = "cloth"}}, {"stone", {.label = "Stones", .color = "#8d8a80", .kind = "plastic"}}, {"sign", {.label = "Signs", .color = "#7a1f1a", .kind = "plastic"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const double S = 0.22;
      cut(d.m("main"), d.sk, {{-S, -S + 0.01}, {-S * 0.4, -S}, {S * 0.5, -S + 0.006}, {S, -S}, {S - 0.006, 0.02}, {S, S}, {0.02, S - 0.008}, {-S, S}, {-S + 0.008, 0}}, 0.0036, {.m = xf({0, 0.002, 0}, {90 * DEG, 0, 0})});
      for (double r : {0.165, 0.185}) sweep(d.m("band"), ring(0.0042, r, 30), Girth(0.0022, 0.0008), d.sk, {.closed = true, .cols = 4});
      for (int i = 0; i < 8; i++) {
        const double a = (i / 8.0) * TAU;
        box(d.m("band"), xf({0.175 * cos(a), 0.0044, 0.175 * sin(a)}, {0, 45 * DEG - a, 0}), {0.009, 0.0012, 0.009}, d.sk);
      }
      if (d.worn < 2) for (int i = 0; i < 24; i++) for (int s : {-1, 1}) box(d.m("band"), xf({lerp(-S + 0.01, S - 0.01, i / 23.0), 0.002, s * (S + 0.006)}), {0.002, 0.002, 0.016}, d.sk);
      const ToSink c = d.part("cast");
      int i = 0;
      for (const auto& [x, z, t] : CAST) stone(c, d.sk, xf({x, 0.004, z}, {0, t, 0}), i++);
    },
    .moves = {{"cast", {.about = "the stones, where they have fallen", .at = {0, 0, 0}, .slide = V3{0, 0, 0}, .loose = true}}},
  });

  reg({
    .id = "fatecards",
    .label = "Fortune cards",
    .about = "Three long picture cards fanned on the open hand, a sun, a tower and a moon on them, the backs of the rest of the deck under them. `Deal`, `Give`, `Take`.",
    .kind = "toy",
    .filed = filed("renaissance-modern | fantasy"),
    .channels = {{"main", {.label = "Cards", .color = "#ece2c8", .kind = "plastic"}}, {"back", {.label = "Backs", .color = "#27305c", .kind = "plastic"}}, {"gold", {.label = "Gold", .color = "#d3a83c", .kind = "metal"}}, {"ink", {.label = "Pictures", .color = "#7a2f3a", .kind = "plastic"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 lie = onPalm();
      const double W = 0.062, H = 0.112, z = 0.0006;
      box(d.m("back"), lie * xf({0, 0.008, 0.005}), {W, H, d.worn >= 2 ? 0.006 : 0.01}, d.sk);
      for (int k = 0; k < 3; k++) {
        const Mat4 o = lie * xf({(k - 1) * 0.026, 0.02 - 0.006 * abs(k - 1), 0.0112 + k * 0.0011}, {0, 0, (1 - k) * 0.24});
        box(d.m("main"), o, {W, H, 0.0009}, d.sk);
        for (int s : {-1, 1}) {
          box(d.m("gold"), o * xf({s * (W / 2 - 0.004), 0, z}), {0.0013, H - 0.008, 0.0004}, d.sk);
          box(d.m("gold"), o * xf({0, s * (H / 2 - 0.004), z}), {W - 0.008, 0.0013, 0.0004}, d.sk);
        }
        box(d.m("ink"), o * xf({0, -H / 2 + 0.011, z}), {W * 0.5, 0.0036, 0.0004}, d.sk);
        if (k == 0) {
          cyl(d.m("gold"), o * xf({0, 0.012, z}, {90 * DEG, 0, 0}) * xf(), 0.0105, 0.0105, 0.0008, d.sk, 14);
          for (int i = 0; i < 8; i++) box(d.m("gold"), o * xf({0.017 * cos(i * TAU / 8), 0.012 + 0.017 * sin(i * TAU / 8), z}, {0, 0, i * TAU / 8}), {0.008, 0.0022, 0.0006}, d.sk);
          for (int s : {-1, 1}) box(d.m("ink"), o * xf({s * 0.01, -0.024, z}), {0.006, 0.024, 0.0006}, d.sk);
        }
        if (k == 1) {
          cut(d.m("ink"), d.sk, {{-0.011, -0.036}, {0.011, -0.036}, {0.0085, 0.018}, {0.0125, 0.02}, {0.0125, 0.03}, {0.006, 0.03}, {0.006, 0.025}, {-0.006, 0.025}, {-0.006, 0.03}, {-0.0125, 0.03}, {-0.0125, 0.02}, {-0.0085, 0.018}}, 0.0007, {.m = o * xf({0, 0, z})});
          cut(d.m("gold"), d.sk, {{0.022, 0.044}, {0.012, 0.03}, {0.017, 0.029}, {0.009, 0.014}, {0.021, 0.031}, {0.0165, 0.032}}, 0.0008, {.m = o * xf({0, 0, z + 0.0003})});
        }
        if (k == 2) {
          cut(d.m("gold"), d.sk, joined({arc(0, 0.014, 0.0145, 60, 300, 12), arc(0.006, 0.014, 0.0125, 285, 75, 10)}), 0.0007, {.m = o * xf({0, 0, z})});
          for (const auto& [x, y] : Line{{-0.016, -0.02}, {0.014, -0.012}, {0.004, -0.034}}) box(d.m("ink"), o * xf({x, y, z}, {0, 0, 45 * DEG}), {0.0058, 0.0058, 0.0006}, d.sk);
        }
      }
    },
  });

  reg({
    .id = "stateorb",
    .label = "Orb of state",
    .about = "A golden globe 9 cm across with a jewelled band round it and another over its top, and a rayed star standing on that, on the open hand: carried before a throne beside the `sceptre`. `Give`, `Take`, `HoldItem`.",
    .kind = "token",
    .filed = filed("medieval-steam europe | fantasy"),
    .channels = {{"main", {.label = "Gold", .color = "#d6ae48", .kind = "metal"}}, {"gem", {.label = "Stones", .color = "#a8263a", .kind = "glass"}}, {"pearl", {.label = "Pearls", .color = "#f0ece0", .kind = "plastic"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const double R = 0.046;
      const Mat4 at = onPalm() * xf({0, 0.008, R}, {90 * DEG, 0, 0});
      ball(d.m("main"), at * xf({0, 0, 0}, {0, 0, 0}, R), d.sk, {.rows = 10, .cols = 16});
      lathe(d.m("main"), {{R - 0.001, -0.006}, {R + 0.0022, -0.006}, {R + 0.0022, 0.006}, {R - 0.001, 0.006}}, at, d.sk, {.cols = 20});
      sweep(d.m("main"), through(at, xy(arc(0, 0, R + 0.0008, 6, 174, 14))), Girth(0.0055, 0.0018), d.sk, {.cols = 4, .up = Vec3(0, 0, 1).transformDirection(at)});
      for (int i = 0; i < 12; i++) {
        const double a = (i / 12.0) * TAU + 0.2;
        ball(d.m(i % 2 ? "pearl" : "gem"), at * xf({(R + 0.0028) * cos(a), 0, (R + 0.0028) * sin(a)}, {0, 0, 0}, i % 2 ? 0.003 : 0.0042), d.sk, {.rows = 4, .cols = 6});
      }
      for (double a : {30, 60, 120, 150}) ball(d.m("pearl"), at * xf({(R + 0.003) * cos(a * DEG), (R + 0.003) * sin(a * DEG), 0}, {0, 0, 0}, 0.003), d.sk, {.rows = 4, .cols = 6});
      // what stands on it: a stem, a star of eight points and a stone in its middle
      lathe(d.m("main"), {{0.009, R}, {0.005, R + 0.006}, {0.0032, R + 0.012}, {0, R + 0.012}}, at, d.sk, {.cols = 8});
      const double S = R + 0.028;
      if (d.worn < 3) {
        cut(d.m("main"), d.sk, star(S, 0.0068, 0.0125, 0.019, PI / 2), 0.0044, {.m = at});
        for (int s : {-1, 1}) ball(d.m("gem"), at * xf({0, S, s * 0.0024}, {0, 0, 0}, {0.0048, 0.0048, 0.0028}), d.sk, {.rows = 4, .cols = 8});
      }
    },
  });

  reg({
    .id = "crookofoffice",
    .label = "Crook of office",
    .about = "A short shepherd's crook banded in blue and gold, 48 cm of it, held by its foot: its hook 40 cm out past the thumb and turned to +Z. A king of the river kingdoms has it in one hand and the `flailofoffice` in the other. `HoldRegalia`; `Bless`.",
    .kind = "token",
    .filed = filed("ancient nile | fantasy"),
    .channels = {{"main", {.label = "Gold", .color = "#d9ae44", .kind = "metal"}}, {"band", {.label = "Blue bands", .color = "#24407c", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0112 * d.hand;
      const List<Vec3> line = yz({{-0.09, 0}, {0.06, 0}, {0.2, 0}, {0.3, -0.004}, {0.36, 0.004}, {0.395, 0.03}, {0.39, 0.065}, {0.355, 0.082}, {0.33, 0.092}, {0.325, 0.112}});
      sweep(d.m("main"), line, [&](double f) { return r * (1.02 - 0.18 * f); }, d.sk, {.cols = 9, .caps = true});
      for (int i = 0; i < 11; i++) {
        const double y = -0.082 + i * 0.034;
        if (y > -0.055 && y < 0.05) continue;
        rod(d.m("band"), d.sk, r * 1.07, y - 0.009, y + 0.009, {.z = y > 0.26 ? -0.003 : 0, .segs = 9});
      }
      for (int p : {5, 7}) sweep(d.m("band"), {line[p].clone().lerp(line[p + 1], 0.2), line[p].clone().lerp(line[p + 1], 0.75)}, r * 0.95, d.sk, {.cols = 9});
    },
  });

  reg({
    .id = "flailofoffice",
    .label = "Flail of office",
    .about = "A short staff with three beaded strands on it, banded in blue and gold: the staff 40 cm, the strands falling from its head 30 cm out past the thumb back over the shoulder (to -Z). With the `crookofoffice`: `HoldRegalia`.",
    .kind = "token",
    .filed = filed("ancient nile | fantasy"),
    .channels = {{"main", {.label = "Gold", .color = "#d9ae44", .kind = "metal"}}, {"band", {.label = "Blue bands", .color = "#24407c", .kind = "plastic"}}, {"bead", {.label = "Red beads", .color = "#a8322f", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0108 * d.hand;
      rod(d.m("main"), d.sk, r, -0.09, 0.31, {.r1 = r * 0.92, .segs = 9});
      for (int i = 0; i < 11; i++) {
        const double y = -0.082 + i * 0.034;
        if (y > -0.055 && y < 0.05) continue;
        rod(d.m("band"), d.sk, r * 1.07, y - 0.009, y + 0.009, {.segs = 9});
      }
      lathe(d.m("main"), {{r, 0.3}, {r * 1.5, 0.308}, {r * 1.5, 0.322}, {0, 0.33}}, FLAT, d.sk, {.cols = 10});
      // three strands from under the head: long beads by turns, a drop at the end of each
      for (int i = 0; i < (d.worn >= 3 ? 2 : 3); i++) {
        const double x = std::array{-0.018, 0.0, 0.018}[i];
        const auto p = [&](double f) { return Vec3(x * (0.5 + f), 0.312 - 0.02 * f - 0.2 * f * f, -0.012 - 0.1 * sin(f * 1.25)); };
        for (int k = 0; k < 7; k++) {
          const Vec3 a = p(k / 7.0 + 0.01), b = p((k + 1) / 7.0 - 0.012);
          sweep(d.m(std::array{"main", "band", "bead"}[k % 3]), {a, a.clone().lerp(b, 0.5), b}, [](double f) { return 0.0036 + 0.0022 * sin(PI * f); }, d.sk, {.cols = 6, .caps = true});
        }
        lathe(d.m("main"), {{0, 0.004}, {0.003, 0}, {0.0068, -0.018}, {0.0045, -0.026}, {0, -0.029}}, xf(p(1).toArray()), d.sk, {.cols = 7});
      }
    },
  });

  reg({
    .id = "heraldtrumpet",
    .label = "Herald's trumpet",
    .about = "A straight silver trumpet 1.15 m long with a fringed banner hung under it: the fist round it just under the mouthpiece, which is 9 cm out past the thumb, the tube running on through the hand (-Y) to its bell. `BlowHorn`.",
    .kind = "tool",
    .filed = filed("ancient medieval-steam europe mideast | fantasy"),
    .channels = {{"main", {.label = "Silver", .color = "#c9ced3", .kind = "metal"}}, {"trim", {.label = "Gilding", .color = "#d3a83c", .kind = "metal"}}, {"cloth", {.label = "Banner", .color = "#8a1f2c", .kind = "cloth"}}, {"band", {.label = "Device", .color = "#e2c063", .kind = "cloth"}}},
    .grip = "handle",
    .thick = 0.0168,
    .build = [](const PropDraw& d) {
      const double E = -1.06;
      lathe(d.m("main"), {{0.0065, 0.096}, {0.0125, 0.096}, {0.013, 0.09}, {0.006, 0.076}, {0.0066, 0.05}}, FLAT, d.sk, {.cols = 10});
      rod(d.m("main"), d.sk, 0.0088 * d.hand, -0.07, 0.055, {.segs = 10});
      lathe(d.m("main"), {{0.0076, -0.06}, {0.0082, -0.7}, {0.0115, -0.86}, {0.021, -0.96}, {0.04, -1.03}, {d.worn >= 2 ? 0.054 : 0.058, E}, {0.054, E}, {0.018, -0.95}, {0, -0.9}}, FLAT, d.sk, {.cols = 16});
      for (double y : {-0.09, -0.36, -0.66}) {
        rod(d.m("trim"), d.sk, 0.0125, y - 0.012, y + 0.012, {.segs = 10});
        ball(d.m("trim"), xf({0, y, 0}, {0, 0, 0}, {0.0165, 0.009, 0.0165}), d.sk, {.rows = 5, .cols = 10});
      }
      lathe(d.m("trim"), {{0.055, E + 0.004}, {0.061, E}, {0.055, E - 0.003}}, FLAT, d.sk, {.cols = 16});
      // the banner under it (+Z is down when it is blown level): two ties, a cloth with a device and a fringe
      const double y0 = -0.62, y1 = -0.17, D = d.worn >= 3 ? 0.24 : 0.32;
      for (double y : {y0 + 0.02, y1 - 0.02}) sweep(d.m("trim"), yz({{y, 0.006}, {y, 0.026}}), 0.0022, d.sk, {.cols = 5});
      const int n = 8;
      for (int i = 0; i < n; i++) {
        const double a = lerp(y0, y1, double(i) / n), b = lerp(y0, y1, (i + 1.0) / n), w = 0.006 * sin(i * 1.6);
        box(d.m("cloth"), xf({w, (a + b) / 2, 0.024 + D / 2}, {0, 0, 0.02 * cos(i * 1.6)}), {0.0028, b - a + 0.002, D}, d.sk);
        box(d.m("band"), xf({w, (a + b) / 2, 0.024 + D + 0.008}), {0.0032, (b - a) * 0.82, 0.016}, d.sk);
      }
      const Mat4 o = xf({0, (y0 + y1) / 2, 0.024 + D * 0.5});
      for (int s : {-1, 1}) cut(d.m("band"), d.sk, star(0, 0.034, 0.056, 0.082, 0), 0.0012, {.m = o * xf({s * 0.0085, 0, 0}) * EDGE});
      box(d.m("trim"), xf({0, (y0 + y1) / 2, 0.022}), {0.0068, y1 - y0 + 0.02, 0.0068}, d.sk);
    },
  });

  reg({
    .id = "laurelwreath",
    .label = "Laurel wreath",
    .about = "A wreath of green leaves on a bent twig, open at the front, with a ribbon at the back, laid on the open hand: 21 cm across. What is set on the head of whoever has won. `Give`, `Take`.",
    .kind = "token",
    .filed = filed("ancient mediterranean | renaissance-modern"),
    .channels = {{"main", {.label = "Leaves", .color = "#4f7a3a", .kind = "cloth"}}, {"dark", {.label = "Under leaves", .color = "#35582c", .kind = "cloth"}}, {"twig", {.label = "Twig", .color = "#6b4a2c", .kind = "plastic"}}, {"berry", {.label = "Berries", .color = "#c2a03a", .kind = "metal"}}, {"ribbon", {.label = "Ribbon", .color = "#8a1f2c", .kind = "cloth"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 o = onPalm() * xf({0, 0.045, 0.012});
      const double R = 0.09;
      const auto p = [&](double a, double r, double z = 0) { return Vec3(r * sin(a), -r * cos(a) * 1.08, z).applyMatrix4(o); };
      for (int s : {-1, 1}) {
        List<Vec3> twig;
        for (int i = 0; i < 12; i++) twig.push_back(p(s * (0.06 + i * 0.262), R));
        sweep(d.m("twig"), twig, [](double f) { return 0.0036 - 0.002 * f; }, d.sk, {.cols = 5, .caps = true});
        const int n = 13;
        for (int i = 0; i < n; i++) for (int e : {-1, 1}) {
          if (d.worn >= 3 && (i * 2 + (e > 0 ? 1 : 0)) % 5 == 2) continue;
          // a pair of leaves at each knot, folded along their middle, lying up over the twig towards its tip
          const double k = double(i) / n, a = s * (0.2 + k * 2.72), L = 0.04 - 0.008 * k;
          const Vec3 c = p(a, R + e * 0.004, 0.003), t = p(a + s * 0.05, R + e * 0.004, 0.003).sub(c).normalize(), out = p(a, R + 0.1).sub(p(a, R)).normalize(), nrm = Vec3(0, 0, 1).transformDirection(o);
          const Vec3 way = t.clone().multiplyScalar(0.8).addScaledVector(out, e * 0.62).addScaledVector(nrm, 0.22 + 0.1 * (i % 2)).normalize();
          sweep(d.m(i % 3 == 1 ? "dark" : "main"), {c, c.clone().addScaledVector(way, L * 0.3), c.clone().addScaledVector(way, L * 0.65), c.clone().addScaledVector(way, L)}, [](double f) { return Girth(0.0092 * sin(PI * (0.12 + 0.86 * f)) + 0.0005, 0.0009); }, d.sk, {.cols = 4, .caps = true, .up = way.clone().cross(nrm).normalize()});
          if (e > 0 && i % 4 == 2) ball(d.m("berry"), xf(c.clone().addScaledVector(nrm, 0.007).toArray(), {0, 0, 0}, 0.0042), d.sk, {.rows = 4, .cols = 6});
        }
      }
      for (int s : {-1, 1}) {
        ball(d.m("ribbon"), o * xf({s * 0.013, -R * 1.1, 0.006}, {0, 0, s * 0.4}, {0.014, 0.007, 0.006}), d.sk, {.rows = 5, .cols = 8});
        box(d.m("ribbon"), o * xf({s * 0.012, -R * 1.1 - 0.026, 0.003}, {0, 0, s * 0.3}), {0.011, 0.05, 0.0016}, d.sk);
      }
    },
  });

  reg({
    .id = "spiritdrum",
    .label = "Spirit drum",
    .about = "A shallow frame drum held from behind by a cross of thongs with a short handle: a painted skin 36 cm across with a sun, beasts and people on it, iron rings and feathers on its rim, its face to the grip's -X as the `handdrum`'s is. `Drum`.",
    .kind = "toy",
    .filed = filed("prehistoric ancient medieval-steam norse steppe americas africa | fantasy"),
    .channels = {{"main", {.label = "Hoop", .color = "#7a5532", .kind = "plastic"}}, {"skin", {.label = "Skin", .color = "#d9c49a", .kind = "leather"}}, {"paint", {.label = "Painting", .color = "#8a2f22", .kind = "leather"}}, {"metal", {.label = "Rings", .color = "#7d868c", .kind = "metal"}}, {"feather", {.label = "Feathers", .color = "#e8e2d2", .kind = "felt"}}},
    .grip = "handle",
    .wide = true,
    .build = [](const PropDraw& d) {
      const double R = 0.18, Y = HANDDRUM.mid, k = max(0.9, min(1.1, d.hand));
      const Mat4 at = xf({0, Y, 0}, {0, 0, 90 * DEG});
      lathe(d.m("main"), {{R - 0.008, 0.028}, {R - 0.008, -0.034}, {R, -0.034}, {R, 0.012}}, at, d.sk, {.cols = 26});
      lathe(d.m("skin"), {{R + 0.002, 0.006}, {R + 0.002, 0.027}, {R - 0.004, 0.031}, {0, 0.031}}, at, d.sk, {.cols = 26});
      lathe(d.m("skin"), {{0, 0.028}, {R - 0.008, 0.028}}, at, d.sk, {.cols = 26});
      // the painting: a ring, a sun with rays, small figures round it
      const double P = 0.0322;
      lathe(d.m("paint"), {{0.156, P}, {0.149, P}}, at, d.sk, {.cols = 26});
      lathe(d.m("paint"), {{0.034, P}, {0, P + 0.0002}}, at, d.sk, {.cols = 14});
      for (int i = 0; i < 12; i++) box(d.m("paint"), at * xf({0.05 * cos(i * TAU / 12), P, 0.05 * sin(i * TAU / 12)}, {0, -(i * TAU / 12), 0}), {0.018, 0.0008, 0.0042}, d.sk);
      if (d.worn < 3) for (int i = 0; i < 6; i++) {
        const double a = (i / 6.0) * TAU + 0.26;
        const Mat4 here = at * xf({0.106 * cos(a), P, 0.106 * sin(a)}, {0, -a, 0});
        const auto q = [&](double x, double z, double l, double w, double t = 0) { box(d.m("paint"), here * xf({x, 0, z}, {0, t, 0}), {l, 0.0008, w}, d.sk); };
        if (i % 2) {
          q(0, 0, 0.0055, 0.036);
          for (double z : {-0.014, -0.006, 0.008, 0.015}) q(-0.0105, z, 0.017, 0.003);
          q(0.011, 0.018, 0.02, 0.003, 0.5);
          q(0.013, 0.012, 0.018, 0.0028, -0.3);
        } else {
          q(0.002, 0, 0.022, 0.0042);
          q(0.019, 0, 0.009, 0.009);
          q(0.006, 0, 0.0034, 0.028);
          for (int s : {-1, 1}) q(-0.0165, s * 0.006, 0.019, 0.0034, s * 0.45);
        }
      }
      // the handle: up through the fist, and the cross of thongs behind the skin
      sweep(d.m("main"), {Vec3(0.012, -0.055, 0), Vec3(0.012, Y - R + 0.004, 0)}, [&](double g) { return 0.0125 * (g < 0.55 ? k : 1); }, d.sk, {.cols = 8, .caps = true});
      for (double a : {45, 135}) {
        List<Vec3> thong;
        for (double s : {-1, 0, 1}) thong.emplace_back(0.018 - 0.006 * abs(s), Y + s * (R - 0.008) * cos(a * DEG), s * (R - 0.008) * sin(a * DEG));
        sweep(d.m("skin"), thong, 0.0036, d.sk, {.cols = 5});
      }
      for (int i = 0; i < 4; i++) {
        const double a = (62 + i * 28) * DEG * (i % 2 ? 1 : -1);
        List<Vec3> link;
        for (int j = 0; j < 12; j++) link.emplace_back(0.016 + 0.008 * cos(j * TAU / 12), Y + (R + 0.012) * cos(a) + 0.011 * sin(j * TAU / 12) * cos(a), (R + 0.012) * sin(a) + 0.011 * sin(j * TAU / 12) * sin(a));
        sweep(d.m("metal"), link, 0.002, d.sk, {.closed = true, .cols = 5});
      }
      for (double z : {-0.15, 0.15}) if (d.worn < 2 || z > 0) for (int e : {0, 1})
        cut(d.m("feather"), d.sk, {{0, 0.004}, {0.0105, -0.02}, {0.012, -0.07}, {0, -0.115}, {-0.011, -0.07}, {-0.009, -0.02}}, 0.0016, {.m = xf({0.01 + 0.006 * e, Y - 0.12, z * (1 + 0.06 * e)}, {0, 90 * DEG, 0.12 * (e ? 1 : -1)})});
    },
  });

  reg({
    .id = "rattle",
    .label = "Gourd rattle",
    .about = "A dried gourd full of seeds on a stick bound with cord, painted in rings, three feathers under it: its middle 17 cm out past the thumb, 12 cm across. `Shake`.",
    .kind = "toy",
    .filed = filed("prehistoric ancient medieval-steam americas africa southseas | fantasy"),
    .channels = {{"main", {.label = "Gourd", .color = "#c08a4a", .kind = "plastic"}}, {"paint", {.label = "Paint", .color = "#7a2a1f", .kind = "plastic"}}, {"stick", {.label = "Stick", .color = "#6b4a2c", .kind = "plastic"}}, {"wrap", {.label = "Cord", .color = "#d3c39a", .kind = "straw"}}, {"feather", {.label = "Feathers", .color = "#e8e2d2", .kind = "felt"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.012 * d.hand, C = 0.17;
      rod(d.m("stick"), d.sk, r, -0.085, 0.1, {.r1 = r * 0.9});
      for (int i = 0; i < 8; i++) rod(d.m("wrap"), d.sk, r * 1.08, -0.055 + i * 0.014, -0.045 + i * 0.014);
      lathe(d.m("main"), {{0.011, 0.095}, {0.02, 0.106}, {0.046, 0.13}, {0.06, C}, {0.054, 0.2}, {0.03, 0.226}, {0.01, 0.234}, {0, 0.246}}, FLAT, d.sk, {.cols = 16});
      for (const auto& [y, q] : Line{{0.14, 0.0525}, {0.2, 0.0548}}) lathe(d.m("paint"), {{q - 0.001, y - 0.004}, {q + 0.0012, y}, {q - 0.001, y + 0.004}}, FLAT, d.sk, {.cols = 16});
      for (int i = 0; i < 8; i++) {
        const double a = (i / 8.0) * TAU;
        box(d.m("paint"), xf({0.0602 * cos(a), C + 0.001, 0.0602 * sin(a)}, {45 * DEG, -a, 0}), {0.003, 0.014, 0.014}, d.sk);
      }
      rod(d.m("stick"), d.sk, r * 0.6, 0.232, 0.262);
      for (int i = 0; i < (d.worn >= 2 ? 1 : 3); i++) cut(d.m("feather"), d.sk, {{0, 0.006}, {0.0085, -0.014}, {0.0095, -0.052}, {0, -0.084}, {-0.009, -0.052}, {-0.0075, -0.014}}, 0.0015, {.m = xf({0.016 * cos(i * 1.1 + 0.2), 0.088, 0.016 * sin(i * 1.1 + 0.2)}, {0.24 * sin(i), i * 0.9, 0.34})});
    },
  });

  reg({
    .id = "featherfan",
    .label = "Feather fan",
    .about = "A fan of long plumes set in a carved half moon on a handle, flat in the plane of the grip as the `fan` is: 36 cm out past the thumb and as wide. `FanSelf`; borne behind a throne on a longer pole, `BearStandard`.",
    .kind = "tool",
    .filed = filed("ancient medieval-steam nile southasia africa americas southseas | fantasy"),
    .channels = {{"main", {.label = "Plumes", .color = "#efe8d8", .kind = "felt"}}, {"tip", {.label = "Tips", .color = "#c2542e", .kind = "felt"}}, {"handle", {.label = "Handle", .color = "#c9a040", .kind = "metal"}}, {"gem", {.label = "Inlay", .color = "#1f5a7c", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.011 * d.hand, C = 0.12;
      const int N = 11;
      rod(d.m("handle"), d.sk, r, -0.095, 0.085, {.segs = 9});
      ball(d.m("handle"), xf({0, -0.1, 0}, {0, 0, 0}, {r * 1.4, r * 1.3, r * 1.4}), d.sk, {.rows = 5, .cols = 8});
      cut(d.m("handle"), d.sk, joined({{{-0.012, 0.07}, {0.012, 0.07}, {0.02, C - 0.02}}, arc(0, C, 0.052, -8, 188, 12), {{-0.02, C - 0.02}}}), 0.014, {.m = EDGE});
      for (double a : {30, 60, 90, 120, 150}) for (int s : {-1, 1}) ball(d.m("gem"), xf({s * 0.0072, C + 0.034 * sin(a * DEG), 0.034 * cos(a * DEG)}, {0, 0, 0}, {0.002, 0.006, 0.006}), d.sk, {.rows = 3, .cols = 7});
      for (int i = 0; i < N; i++) {
        if (d.worn >= 3 && i % 4 == 2) continue;
        const double a = lerp(-78, 78, i / (N - 1.0)) * DEG, L = 0.235 - 0.03 * abs(i / (N - 1.0) - 0.5) * 2;
        const Mat4 o = xf({0.0018 * (i % 2 ? 1 : -1), C, 0}, {a, 0, 0});
        cut(d.m("main"), d.sk, {{-0.004, 0.04}, {0.004, 0.04}, {0.019, 0.085}, {0.026, L - 0.05}, {0.022, L - 0.018}, {-0.022, L - 0.018}, {-0.026, L - 0.05}, {-0.019, 0.085}}, 0.0022, {.m = o * EDGE});
        cut(d.m("tip"), d.sk, {{-0.0235, L - 0.032}, {0.0235, L - 0.032}, {0.02, L - 0.008}, {0.009, L + 0.004}, {-0.009, L + 0.004}, {-0.02, L - 0.008}}, 0.0028, {.m = o * EDGE});
        box(d.m("handle"), o * xf({0, L * 0.52, 0}), {0.0032, L * 0.8, 0.0024}, d.sk);
      }
    },
  });

  reg({
    .id = "totemstaff",
    .label = "Totem staff",
    .about = "A staff as tall as its bearer, held a third of the way up as the `staff` is: carved at its top into a bird over a bear over a grinning face, painted, with a crest of feathers and two rattling hoof bells. `BearStandard`, `StaffStrike`, `SpearGuard`.",
    .kind = "token",
    .filed = filed("prehistoric ancient medieval-steam americas africa southseas | fantasy"),
    .channels = {{"main", {.label = "Wood", .color = "#7a5532", .kind = "plastic"}}, {"red", {.label = "Red", .color = "#a8382a", .kind = "plastic"}}, {"dark", {.label = "Black", .color = "#1f1c1a", .kind = "plastic"}}, {"pale", {.label = "White", .color = "#e6dcc4", .kind = "plastic"}}, {"feather", {.label = "Feathers", .color = "#d3c9b2", .kind = "felt"}}, {"wrap", {.label = "Hide", .color = "#8a5f3a", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0142 * d.hand, B = 0.82;
      rod(d.m("main"), d.sk, r, -0.64, B, {.r1 = r * 1.18, .segs = 9});
      for (int i = 0; i < 6; i++) rod(d.m("wrap"), d.sk, r * 1.1, -0.06 + i * 0.02, -0.047 + i * 0.02, {.segs = 9});
      for (int i = 0; i < 6; i++) rod(d.m("wrap"), d.sk, r * 1.12, 0.4 + i * 0.02, 0.413 + i * 0.02, {.segs = 9});
      // three heads one over the other, each a block carved to a face that looks to +Z
      const auto block = [&](double y, double h, double w, const char* c) { lathe(d.m(c), {{w * 0.8, y}, {w, y + 0.008}, {w * 1.04, y + h * 0.5}, {w, y + h - 0.008}, {w * 0.8, y + h}}, xf({0, 0, 0}, {0, 45 * DEG, 0}), d.sk, {.cols = 8}); };
      block(B, 0.1, 0.034, "main");
      block(B + 0.1, 0.11, 0.036, "red");
      block(B + 0.21, 0.1, 0.031, "main");
      const auto eyes = [&](double y, double x, double z, double s) {
        for (int q : {-1, 1}) {
          ball(d.m("pale"), xf({q * x, y, z}, {0, 0, 0}, {s, s * 0.8, s * 0.5}), d.sk, {.rows = 4, .cols = 8});
          ball(d.m("dark"), xf({q * x, y, z + s * 0.36}, {0, 0, 0}, {s * 0.5, s * 0.5, s * 0.3}), d.sk, {.rows = 4, .cols = 6});
        }
      };
      // the face at the foot: a wide mouth full of teeth; the bear: a snout and ears; the bird: a beak and wings
      eyes(B + 0.07, 0.0145, 0.03, 0.0095);
      box(d.m("dark"), xf({0, B + 0.026, 0.031}), {0.042, 0.02, 0.008}, d.sk);
      for (int i = 0; i < 5; i++) box(d.m("pale"), xf({-0.016 + i * 0.008, B + 0.026 + (i % 2 ? 0.004 : -0.004), 0.034}), {0.006, 0.009, 0.006}, d.sk);
      cut(d.m("red"), d.sk, {{-0.006, 0.0}, {0.006, 0}, {0.0035, 0.02}, {-0.0035, 0.02}}, 0.012, {.m = xf({0, B + 0.044, 0.034})});
      eyes(B + 0.176, 0.015, 0.031, 0.0085);
      ball(d.m("main"), xf({0, B + 0.145, 0.036}, {0, 0, 0}, {0.018, 0.016, 0.022}), d.sk, {.rows = 6, .cols = 8});
      ball(d.m("dark"), xf({0, B + 0.152, 0.056}, {0, 0, 0}, {0.008, 0.006, 0.005}), d.sk, {.rows = 4, .cols = 6});
      for (int s : {-1, 1}) {
        ball(d.m("red"), xf({s * 0.03, B + 0.206, 0.006}, {0, 0, 0}, {0.011, 0.013, 0.007}), d.sk, {.rows = 5, .cols = 7});
        Line wing;
        for (const auto& [x, y] : Line{{0, 0.03}, {0.05, 0.05}, {0.085, 0.03}, {0.078, -0.01}, {0.05, -0.03}, {0, -0.024}}) wing.push_back({s * x, y});
        cut(d.m("main"), d.sk, wing, 0.01, {.m = xf({s * 0.024, B + 0.245, -0.006})});
        for (int i = 0; i < 3; i++) box(d.m(i % 2 ? "dark" : "pale"), xf({s * (0.052 + i * 0.018), B + 0.25, -0.0006}, {0, 0, s * 0.2}), {0.0075, 0.05, 0.003}, d.sk);
      }
      eyes(B + 0.282, 0.0125, 0.027, 0.0085);
      cut(d.m("pale"), d.sk, {{0.02, 0.012}, {0.05, 0.004}, {0.075, -0.018}, {0.05, -0.014}, {0.02, -0.012}}, 0.014, {.m = xf({0, B + 0.262, 0}) * EDGE});
      for (int i = -2; i <= 2; i++) if (d.worn < 2 || i % 2) cut(d.m("feather"), d.sk, {{-0.004, 0}, {0.004, 0}, {0.012, 0.05}, {0.01, 0.12}, {0, 0.15}, {-0.01, 0.12}, {-0.012, 0.05}}, 0.002, {.m = xf({i * 0.008, B + 0.305, -0.006}, {-0.18, 0, i * -0.2})});
      for (int s : {-1, 1}) {
        sweep(d.m("wrap"), {Vec3(s * r, B - 0.02, 0), Vec3(s * 0.036, B - 0.03, 0.004), Vec3(s * 0.04, B - 0.1, 0.004)}, 0.0022, d.sk, {.cols = 4});
        lathe(d.m("dark"), {{0, 0.004}, {0.006, 0}, {0.013, -0.03}, {0.009, -0.032}, {0, -0.012}}, xf({s * 0.04, B - 0.1, 0.004}), d.sk, {.cols = 7});
      }
    },
  });
}
}  // namespace fx
