#include "quest.h"

#include "arms.h"
#include "field.h"
#include "house.h"
#include "road.h"
#include "wind.h"

// What an adventure asks for that a house and a farm do not: a mage's things, a healer's, a purse, a stone to throw.

namespace fx::props {
namespace {

/** Strings from the nut at `y0` to the bridge at `y1` (`w0` and `w1` across), `z` off the face at the bridge, and on over it to the tail piece; `gone` is left out. */
void strings(Sink& sink, const Skin& sk, int n, double y0, double y1, double w0, double w1, double z0, double z, int gone = -1) {
  for (int i = 0; i < n; i++) {
    if (i == gone) continue;
    const double f = double(i) / (n - 1) - 0.5;
    sweep(sink, {{f * w0, y0, z0}, {f * w1, y1, z}, {f * w1, y1 - 0.012, z - 0.008}}, 0.0011, sk, {.cols = 3});
  }
}

/** Half an outline and the same corners on its other side, back from the last to the first. */
Line mirrored(const Line& half, const Line& between = {}) {
  Line other;
  for (const auto& [x, y] : half) other.push_back({-x, y});
  return joined({half, between, reversed(other)});
}

}  // namespace
}  // namespace fx::props

namespace fx {
void bring_props_quest() {
  using namespace props;

  reg({
    .id = "wand",
    .label = "Wand",
    .about = "A wand of turned wood 34 cm long with a bound grip and a small stone set at its tip, 27 cm out past the thumb. `WandCast`.",
    .kind = "tool",
    .filed = filed("medieval-machine fantasy"),
    .channels = {{"main", {.label = "Wood", .color = "#5a3a24", .kind = "plastic"}}, {"grip", {.label = "Binding", .color = "#2e2018", .kind = "leather"}}, {"trim", {.label = "Rings", .color = "#c9a44a", .kind = "metal"}}, {"glow", {.label = "Stone", .color = "#7fd6ff", .kind = "glass"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0085 * d.hand;
      // (a crooked one once it is worn: it has been sat on)
      const double bend = d.worn >= 2 ? 0.012 : 0.003;
      List<Vec3> pts;
      for (double y : {-0.07, 0.0, 0.07, 0.14, 0.2, 0.258}) pts.emplace_back(0, y, bend * sin((pts.size() / 5.0) * PI));
      sweep(d.m("main"), pts, [&](double f) { return r * (1.15 - 0.6 * f); }, d.sk, {.cols = 7, .caps = true});
      Sink& grip = d.m("grip");
      bound(grip, d.m("trim"), d.sk, r * 1.25, -0.06, 0.045, 2);
      ball(d.m("main"), xf({0, -0.076, 0}, {0, 0, 0}, {r * 1.5, r * 1.4, r * 1.5}), d.sk, {.rows = 4, .cols = 7});
      if (d.worn < 3) ball(d.m("glow"), xf({0, 0.27, 0}, {0, 0, 0}, {0.0085, 0.012, 0.0085}), d.sk, {.rows = 4, .cols = 6});
      collar(d.m("trim"), d.sk, r * 0.62, 0.252, 0.008);
    },
  });

  reg({
    .id = "wizardstaff",
    .label = "Wizard's staff",
    .about = "A gnarled staff 1.75 m long, held a little over half-way up, its head a claw of root round a crystal 85 cm above the fist. `HoldTorch` holds it up as a light; `SpearThrust` fights with it.",
    .kind = "tool",
    .filed = filed("medieval renaissance fantasy"),
    .channels = {{"main", {.label = "Wood", .color = "#6b4a2c", .kind = "plastic"}}, {"grip", {.label = "Binding", .color = "#3a2a1e", .kind = "leather"}}, {"trim", {.label = "Shoe", .color = "#6f767c", .kind = "metal"}}, {"glow", {.label = "Crystal", .color = "#7fd6ff", .kind = "glass"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.014 * d.hand;
      List<Vec3> pts;
      for (double y : {-0.9, -0.6, -0.3, 0.0, 0.3, 0.55, 0.76}) {
        const int i = int(pts.size());
        pts.push_back(Vec3(0.008 * sin(i * 1.9), y, 0.01 * sin(i * 1.3 + 1)).multiplyScalar(i == 3 ? 0 : 1).setY(y));
      }
      sweep(d.m("main"), pts, [&](double f) { return r * (0.95 + 0.25 * f); }, d.sk, {.cols = 8, .caps = true});
      bound(d.m("grip"), d.m("grip"), d.sk, r + 0.0015, -0.09, 0.09, 3);
      cyl(d.m("trim"), xf({0, -0.905, 0}), r * 0.7, r, 0.05, d.sk, 8);
      // three roots that close round the crystal; one has snapped off a staff that has been through it
      for (int i = 0; i < (d.worn >= 3 ? 2 : 3); i++) {
        const double a = (i / 3.0) * TAU + 0.4, cx = cos(a), cz = sin(a);
        sweep(d.m("main"), {{0, 0.74, 0}, {0.035 * cx, 0.79, 0.035 * cz}, {0.042 * cx, 0.85, 0.042 * cz}, {0.02 * cx, 0.905, 0.02 * cz}}, [](double f) { return 0.0085 - 0.004 * f; }, d.sk, {.cols = 5, .caps = true});
      }
      lathe(d.m("glow"), {{0, 0.8}, {0.02, 0.83}, {0.026, 0.86}, {0.014, 0.9}, {0, 0.915}}, FLAT, d.sk, {.cols = 6});
    },
  });

  reg({
    .id = "spellbook",
    .label = "Spell book",
    .about = "A thick old book bound in dark leather with metal corners and a clasp, open on the left hand as the `book` is: its spine on the palm, its pages to +Z, a drawn circle on one and close writing on the other. `Read` (preferred).",
    .kind = "writing",
    .filed = filed("medieval renaissance fantasy"),
    .channels = {{"main", {.label = "Cover", .color = "#3a2440", .kind = "leather"}}, {"paper", {.label = "Pages", .color = "#e6dcc0"}}, {"lines", {.label = "Writing & signs", .color = "#5a2b20", .kind = "felt"}}, {"trim", {.label = "Corners & clasp", .color = "#b8923f", .kind = "metal"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const double y = 0.03, z = -PALM * d.hand;
      for (int s : {-1, 1}) {
        const Mat4 half = xf({s * 0.002, y, z}, {0, s * -8 * DEG, 0});
        box(d.m("main"), half * xf({s * 0.08, 0, 0.003}), {0.16, 0.235, 0.006}, d.sk);
        box(d.m("paper"), half * xf({s * 0.075, 0, 0.016}), {0.148, 0.218, 0.02}, d.sk);
        for (int v : {-1, 1}) if (d.worn < 3 || v > 0) box(d.m("trim"), half * xf({s * 0.148, v * 0.105, 0.003}), {0.028, 0.028, 0.008}, d.sk);
        const Mat4 page = half * xf({s * 0.075, 0, 0.0264});
        if (s < 0) {
          // the sign: two rings and a star of three strokes
          for (double r : {0.045, 0.03}) lathe(d.m("lines"), {{r - 0.0022, 0}, {r + 0.0022, 0}}, page * xf({0, 0.025, 0}, {90 * DEG, 0, 0}), d.sk, {.cols = 14});
          for (int i = 0; i < 3; i++) box(d.m("lines"), page * xf({0, 0.025, 0}, {0, 0, i * 60 * DEG}), {0.056, 0.003, 0.0006}, d.sk);
          for (int i = 0; i < 2; i++) box(d.m("lines"), page * xf({0, -0.055 - i * 0.022, 0}), {0.1, 0.0035, 0.0006}, d.sk);
        } else for (int i = 0; i < 8; i++) box(d.m("lines"), page * xf({i == 7 ? -0.02 : 0, 0.085 - i * 0.024, 0}), {i == 7 ? 0.07 : 0.112, 0.0035, 0.0006}, d.sk);
      }
      box(d.m("main"), xf({0, y, z + 0.004}), {0.016, 0.235, 0.008}, d.sk);
      box(d.m("trim"), xf({0.166, y, z + 0.016}, {0, -8 * DEG, 0}), {0.012, 0.03, 0.02}, d.sk);
    },
  });

  reg({
    .id = "potion",
    .label = "Potion flask",
    .about = "A round-bellied glass flask with a short neck and a cork, held by the neck as the `bottle` is: its mouth 10 cm out past the thumb, what is in it a mesh of its own (`potion_glow`). `Swig` (preferred).",
    .kind = "vessel",
    .filed = filed("medieval renaissance fantasy"),
    .channels = {{"main", {.label = "Glass", .color = "#bfd6d0", .kind = "glass", .opacity = 0.45}}, {"glow", {.label = "Potion", .color = "#c0392b", .kind = "glass"}}, {"trim", {.label = "Cork & cord", .color = "#b08a56", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double M = BOTTLE.mouth, n = 0.0152 * clamp(d.hand, 0.9, 1.1);
      lathe(d.m("main"), {{0, -0.16}, {0.03, -0.158}, {0.055, -0.135}, {0.062, -0.105}, {0.052, -0.07}, {0.03, -0.048}, {n * 1.1, -0.03}, {n, 0.03}, {n, M - 0.014}, {n + 0.005, M - 0.012}, {n + 0.005, M}, {n - 0.003, M}}, Mat4(), d.sk, {.cols = 14});
      // (half drunk once it is worn, a dreg at torn)
      const double top = d.worn >= 3 ? -0.14 : d.worn >= 2 ? -0.11 : -0.075;
      lathe(d.m("glow"), {{0, -0.155}, {0.028, -0.153}, {0.051, -0.133}, {0.058, -0.105}, {0.058 - 0.012 * clamp((top + 0.105) / 0.035, 0, 1), top}, {0, top}}, Mat4(), d.sk, {.cols = 12});
      sweep(d.m("trim"), ring(M - 0.03, n + 0.002, 10), 0.0018, d.sk, {.closed = true, .cols = 4});
      if (d.worn < 2) cyl(d.m("trim"), xf({0, M + 0.006, 0}), n - 0.002, n + 0.001, 0.022, d.sk, 8);
    },
  });

  reg({
    .id = "stone",
    .label = "Stone",
    .about = "A rough stone that fills the hand, 8 cm across, held round in the fingers as the `ball` is. `Throw` (preferred), `Give`.",
    .kind = "weapon",
    .channels = {{"main", {.label = "Stone", .color = "#7d7f7c", .kind = "plastic"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      // a ball knocked out of round: every few degrees a flat
      ball(d.m("main"), xf({0.02, 0, 0.032}, {0.4, 0.3, 0.2}, {0.043, 0.034, 0.038}), d.sk, {.rows = 5, .cols = 7, .warp = [](Vec3& q) { q.multiplyScalar(1 / max(0.82, abs(q.x) * 1.05, abs(q.y) * 1.12, abs(q.z) * 1.02)); }});
    },
  });

  reg({
    .id = "grenade",
    .label = "Grenade",
    .about = "A grooved iron hand grenade with a lever down its side and a ring through its pin, held round in the fingers as the `ball` is. `Throw` (preferred).",
    .kind = "weapon",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Body", .color = "#4a5340", .kind = "metal"}}, {"trim", {.label = "Fuse & lever", .color = "#8d9499", .kind = "metal"}}, {"ring", {.label = "Pin ring", .color = "#c9c2a8", .kind = "metal"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 at = xf({0.02, 0, 0.034}, {0, 0, 0});
      lathe(d.m("main"), {{0, -0.045}, {0.02, -0.042}, {0.032, -0.024}, {0.034, 0}, {0.03, 0.026}, {0.016, 0.042}, {0, 0.044}}, at, d.sk, {.cols = 10, .warp = [](Vec3& q, double a) { if (int(round((a / TAU) * 20)) % 2) q.x *= 0.93, q.z *= 0.93; }});
      for (double y : {-0.02, 0.006}) lathe(d.m("trim"), {{0.0305, y - 0.002}, {0.0305, y + 0.002}}, at, d.sk, {.cols = 10});
      cyl(d.m("trim"), at * xf({0, 0.052, 0}), 0.011, 0.011, 0.02, d.sk, 8);
      sweep(d.m("trim"), through(at, xy({{0.01, 0.06}, {0.03, 0.05}, {0.039, 0.01}, {0.037, -0.02}})), Girth(0.0018, 0.007), d.sk, {.cols = 4, .caps = true, .up = Vec3(0, 0, 1)});
      // (the pin is out of one that is torn: not long now)
      if (d.worn < 3) lathe(d.m("ring"), {{0.011, -0.0015}, {0.014, 0}, {0.011, 0.0015}}, at * xf({-0.022, 0.056, 0}, {90 * DEG, 0, 0}), d.sk, {.cols = 10});
    },
  });

  reg({
    .id = "throwflask",
    .label = "Throwing flask",
    .about = "A flask for throwing: a ball of thin glass 7 cm across under a short waxed neck, a cord round it, held round in the fingers as the `ball` is; what is in it is a mesh of its own (`throwflask_glow`). `Throw` (preferred).",
    .kind = "weapon",
    .filed = filed("medieval renaissance fantasy"),
    .channels = {{"main", {.label = "Glass", .color = "#c4d8d0", .kind = "glass", .opacity = 0.45}}, {"glow", {.label = "What is in it", .color = "#7fae3a", .kind = "glass"}}, {"trim", {.label = "Wax & cord", .color = "#8a3b2a", .kind = "leather"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 at = xf({0.02, 0, 0.034});
      const double R = 0.035;
      const auto round = [](double r, double to, int n, const Line& more) {
        Line out;
        for (int i = 0; i <= n; i++) { const double a = lerp(-90, to, double(i) / n) * DEG; out.push_back({r * cos(a), r * sin(a)}); }
        return joined({out, more});
      };
      lathe(d.m("main"), round(R, 66, 7, {{0.013, 0.037}, {0.0125, 0.05}, {0.017, 0.053}, {0.016, 0.057}, {0.009, 0.057}}), at, d.sk, {.cols = 12});
      // (less in it the older it is)
      const double top = d.worn >= 3 ? -30 : d.worn >= 2 ? 0 : 34;
      lathe(d.m("glow"), round(R - 0.003, top, 6, {{0, (R - 0.003) * sin(top * DEG)}}), at, d.sk, {.cols = 10});
      // the cork under its cap of wax that has run down, and the cord round the neck
      lathe(d.m("trim"), {{0.0186, 0.046}, {0.0192, 0.056}, {0.0165, 0.065}, {0.008, 0.069}, {0, 0.07}}, at, d.sk, {.cols = 10, .warp = [](Vec3& q, double a) { if (q.y < 0.05) q.y -= 0.005 * (0.5 + 0.5 * sin(a * 3 + 1)); }});
      if (d.worn < 3) for (double y : {0.0375, 0.041}) lathe(d.m("trim"), {{0.0135, y - 0.002}, {0.0156, y}, {0.0135, y + 0.002}}, at, d.sk, {.cols = 9});
    },
  });

  reg({
    .id = "revolver",
    .label = "Revolver",
    .about = "A six-shot revolver with a wooden grip: the grip in the fist, the cylinder over the trigger and the barrel out ahead of the knuckles (+Z), its muzzle where the `pistol` has its own. `AimPistol`, `FirePistol` (preferred).",
    .kind = "weapon",
    .filed = filed("steam-modern wasteland"),
    .channels = {{"main", {.label = "Barrel & cylinder", .color = "#3a3d42", .kind = "metal"}}, {"frame", {.label = "Frame", .color = "#50545a", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#6b452a", .kind = "plastic"}}},
    .grip = "handle",
    .thick = FistGirth(0.026, 0.044),
    .build = [](const PropDraw& d) {
      const double k = d.hand;
      // a grip that curves back and swells at the butt, the frame over it
      sweep(d.m("grip"), yz({{0.03, 0.004}, {-0.01, -0.006}, {-0.05, -0.018}, {-0.075, -0.022}}), [&](double f) { return Girth(0.0125 * k * (1 + 0.25 * f), 0.018 * (1 + 0.2 * f)); }, d.sk, {.cols = 7, .caps = true, .up = Vec3(1, 0, 0)});
      box(d.m("frame"), xf({0, 0.05, 0.03}), {0.02, 0.044, 0.09}, d.sk);
      sweep(d.m("frame"), yz({{0.03, 0.03}, {0.006, 0.038}, {0, 0.06}, {0.012, 0.078}, {0.03, 0.08}}), Girth(0.006, 0.0028), d.sk, {.cols = 4, .up = Vec3(1, 0, 0)});
      box(d.m("main"), xf({0, 0.02, 0.05}, {-20 * DEG, 0, 0}), {0.006, 0.02, 0.006}, d.sk);
      // the cylinder, fluted; the barrel with a rib and a blade sight; the hammer spur
      cyl(d.m("main"), xf({0, 0.056, 0.045}, {90 * DEG, 0, 0}), 0.0205, 0.0205, 0.046, d.sk, 12);
      for (int i = 0; i < 6; i++) box(d.m("frame"), xf({0.019 * cos((i / 6.0) * TAU), 0.056 + 0.019 * sin((i / 6.0) * TAU), 0.05}), {0.006, 0.006, 0.03}, d.sk);
      cyl(d.m("main"), xf({0, 0.062, 0.118}, {90 * DEG, 0, 0}), 0.0085, 0.0085, 0.1, d.sk, 8);
      box(d.m("frame"), xf({0, 0.074, 0.112}), {0.005, 0.006, 0.09}, d.sk);
      box(d.m("frame"), xf({0, 0.081, 0.158}), {0.003, 0.008, 0.008}, d.sk);
      box(d.m("frame"), xf({0, 0.048, 0.118}), {0.006, 0.008, 0.07}, d.sk);
      box(d.m("frame"), xf({0, 0.078, -0.022}, {35 * DEG, 0, 0}), {0.007, 0.02, 0.008}, d.sk);
    },
  });

  reg({
    .id = "kiteshield",
    .label = "Kite shield",
    .about = "A long shield of planks faced with painted hide, round at the top and drawn down to a point, 1 m high: held by the bar behind its upper half, the board before the back of the hand (+Z), a cross painted on it. `ShieldGuard`, `ShieldBlock`.",
    .kind = "weapon",
    .filed = filed("medieval europe norse"),
    .channels = {{"main", {.label = "Field", .color = "#2f4a7a", .kind = "leather"}}, {"paint", {.label = "Charge", .color = "#e6e1d2", .kind = "plastic"}}, {"trim", {.label = "Rim", .color = "#8d9499", .kind = "metal"}}, {"metal", {.label = "Boss & bar", .color = "#8d9499", .kind = "metal"}}, {"handle", {.label = "Grip", .color = "#4a2f22", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double Z = 0.08 * d.hand, T = 0.012;
      // the outline, in the board's own plane: x across, y up; the fist is behind the upper third
      Line out;
      for (int i = 0; i <= 10; i++) out.push_back({0.27 * cos((i / 10.0) * PI), 0.12 + 0.2 * sin((i / 10.0) * PI)});
      out = joined({out, {{-0.25, -0.05}, {-0.17, -0.36}, {0, -0.68}, {0.17, -0.36}, {0.25, -0.05}}});
      const Mat4 face = xf({0, 0, Z + T / 2});
      cut(d.m("main"), d.sk, out, T, {.m = face});
      List<Vec3> rim;
      for (const auto& [x, y] : out) rim.emplace_back(x, y, Z + T / 2);
      sweep(d.m("trim"), rim, 0.008, d.sk, {.closed = true, .cols = 5});
      // the charge: a cross, its lower arm long; scraped half away on a shield that is torn
      box(d.m("paint"), xf({0, -0.12, Z + T + 0.001}), {0.07, d.worn >= 3 ? 0.4 : 0.74, 0.002}, d.sk);
      box(d.m("paint"), xf({0, 0.1, Z + T + 0.001}), {0.44, 0.07, 0.002}, d.sk);
      ball(d.m("metal"), xf({0, 0.1, Z + T}, {0, 0, 0}, {0.05, 0.05, 0.03}), d.sk, {.rows = 4, .cols = 8});
      Sink& handle = d.m("handle");
      bound(handle, d.m("metal"), d.sk, 0.0135 * d.hand, -0.06, 0.06, 2);
      for (int s : {-1, 1}) sweep(d.m("metal"), {{0, s * 0.06, 0}, {0, s * 0.1, Z - 0.004}, {0, s * 0.2, Z - 0.002}}, 0.008, d.sk, {.cols = 5, .caps = true});
    },
  });

  reg({
    .id = "firstaid",
    .label = "First aid kit",
    .about = "A hard case with a cross on both faces and two catches, 30 cm long, hung from the fist by the handle on its top: it hangs to +Z, 27 cm from the fist to its foot. `CarryHung` (preferred).",
    .kind = "load",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Case", .color = "#c9cfd2", .kind = "plastic"}}, {"paint", {.label = "Cross", .color = "#c0392b", .kind = "plastic"}}, {"metal", {.label = "Catches", .color = "#8d9499", .kind = "metal"}}, {"handle", {.label = "Grip", .color = "#2e3236", .kind = "plastic"}}},
    .grip = "handle",
    .thick = 0.025,
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double W = 0.1, H = 0.22, L = 0.3, DROP = H + 0.05;
      const Mat4 at = hung(DROP);
      const auto put = [&](const V3& p) { return at * xf(p); };
      box(d.m("main"), put({0, H / 2, 0}), {W, H, L}, d.sk);
      box(d.m("metal"), put({0, H * 0.72, 0}), {W + 0.004, 0.005, L + 0.004}, d.sk);
      for (int s : {-1, 1}) {
        if (d.worn < 3 || s > 0) {
          box(d.m("paint"), put({s * (W / 2 + 0.001), H * 0.4, 0}), {0.002, 0.11, 0.036}, d.sk);
          box(d.m("paint"), put({s * (W / 2 + 0.001), H * 0.4, 0}), {0.002, 0.036, 0.11}, d.sk);
        }
        box(d.m("metal"), put({W / 2 + 0.004, H * 0.72, s * 0.09}), {0.006, 0.03, 0.024}, d.sk);
      }
      Sink& handle = d.m("handle");
      grip(handle, d.m("metal"), d.sk, at, H, DROP, d.hand, 0.05);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0.27}}, {"up", {0, 0, -1}}}; },
  });

  /** The healer's case: how thick, high and long it is, its boards, and how far its foot is from the fist. */
  struct Case { double W = 0.12, H = 0.2, L = 0.28, t = 0.01, drop = 0.25; };
  static constexpr Case CASE;
  reg({
    .id = "healercase",
    .label = "Healer's case",
    .about = "A healer's case of leather over boards, 28 cm long, a sprig on its face, hung from the fist by the handle on its top: it hangs to +Z, 25 cm from the fist to its foot. Its face falls open to the ground (part `face`) on rolls of bandage, four small bottles and tongs. `CarryHung` (preferred).",
    .kind = "load",
    .filed = filed("medieval renaissance steam fantasy"),
    .channels = {{"main", {.label = "Leather", .color = "#7a4e2f", .kind = "leather"}}, {"trim", {.label = "Edges & straps", .color = "#4b2f20", .kind = "leather"}}, {"metal", {.label = "Clasps", .color = "#b9924a", .kind = "metal"}}, {"paint", {.label = "Sprig", .color = "#dfe3c8", .kind = "plastic"}}, {"inside", {.label = "Lining", .color = "#b7a27c", .kind = "cloth"}}, {"linen", {.label = "Bandages", .color = "#efe6d0", .kind = "cloth"}}, {"bottle", {.label = "Bottles", .color = "#4f7f78", .kind = "glass"}}, {"cork", {.label = "Corks", .color = "#b08a56", .kind = "plastic"}}, {"handle", {.label = "Grip", .color = "#4b2f20", .kind = "leather"}}},
    .grip = "handle",
    .thick = 0.025,
    .hangs = true,
    .build = [](const PropDraw& d) {
      const auto [W, H, L, t, drop] = CASE;
      const Mat4 at = hung(drop);
      const auto put = [&](const V3& p, const V3& r = {0, 0, 0}, const V3& s = {1, 1, 1}) { return at * xf(p, r, s); };
      const double deep = W / 2 - t;
      // the boards: back, foot, top and both ends, lined, with a shelf across
      box(d.m("main"), put({t / 2 - W / 2, H / 2, 0}), {t, H, L}, d.sk);
      box(d.m("main"), put({0, t / 2, 0}), {W, t, L}, d.sk);
      box(d.m("main"), put({0, H - 0.02, 0}), {W, 0.04, L}, d.sk);
      for (int s : {-1, 1}) box(d.m("main"), put({0, H / 2, s * (L / 2 - t / 2)}), {W, H, t}, d.sk);
      box(d.m("inside"), put({0.001 - deep, H / 2 - 0.012, 0}), {0.002, H - 0.05, L - 2 * t}, d.sk);
      box(d.m("inside"), put({-0.004, 0.094, 0}), {W - 2 * t, 0.006, L - 2 * t}, d.sk);
      // its edges, and two straps over the top and down the back
      for (int s : {-1, 1}) {
        for (double y : {0.004, H - 0.004}) box(d.m("trim"), put({0, y, s * (L / 2 - 0.004)}), {W + 0.005, 0.013, 0.013}, d.sk);
        box(d.m("trim"), put({-W / 2 - 0.0015, H / 2, s * 0.08}), {0.004, H + 0.004, 0.024}, d.sk);
        box(d.m("trim"), put({0, H + 0.001, s * 0.08}), {W + 0.007, 0.004, 0.024}, d.sk);
        box(d.m("trim"), put({W / 2 + 0.0015, H - 0.02, s * 0.08}), {0.004, 0.042, 0.024}, d.sk);
        box(d.m("metal"), put({W / 2 + 0.005, H - 0.036, s * 0.08}), {0.006, 0.016, 0.03}, d.sk);
      }
      // on the shelf rolls of bandage, under it the bottles; an old case has given some away
      const auto roll = [&](double y, double z, double r, double l) {
        cyl(d.m("linen"), put({0.004, y, z}, {90 * DEG, 0, 0}), r, r, l, d.sk, 10);
        cyl(d.m("inside"), put({0.004, y, z}, {90 * DEG, 0, 0}), r * 0.4, r * 0.4, l + 0.002, d.sk, 6);
      };
      roll(0.116, -0.086, 0.019, 0.06), roll(0.117, 0.078, 0.02, 0.066);
      if (d.worn < 2) roll(0.114, -0.006, 0.017, 0.056);
      struct Bottle { double z, h, r; };
      int i = 0;
      for (const auto& [z, h, r] : {Bottle{-0.093, 0.05, 0.019}, Bottle{-0.031, 0.042, 0.022}, Bottle{0.031, 0.054, 0.018}, Bottle{0.093, 0.045, 0.021}}) {
        if (d.worn >= 3 && i++ % 2) continue;
        lathe(d.m("bottle"), {{0, 0}, {r, 0.001}, {r, h - 0.012}, {0.009, h}, {0.0085, h + 0.01}, {0.011, h + 0.012}, {0, h + 0.012}}, put({0.008, t, z}), d.sk, {.cols = 8});
        cyl(d.m("cork"), put({0.008, t + h + 0.016, z}), 0.008, 0.007, 0.01, d.sk, 6);
      }
      // the face: a board on two hinges at its foot, the sprig outside, inside the tongs in their loops and one roll more
      const auto f = d.part("face");
      const double face = H - 0.044, mid = 0.004 + face / 2, x = W / 2 + 0.004;
      box(f("main"), put({x - 0.005, mid, 0}), {0.011, face, L - 0.004}, d.sk);
      for (int s : {-1, 1}) {
        box(f("trim"), put({x + 0.0015, mid, s * 0.08}), {0.004, face - 0.006, 0.024}, d.sk);
        box(f("trim"), put({x + 0.001, face - 0.004, s * (L / 2 - 0.01)}), {0.005, 0.02, 0.02}, d.sk);
        box(f("metal"), put({x + 0.002, 0.012, s * 0.045}), {0.005, 0.02, 0.016}, d.sk);
      }
      sweep(f("paint"), through(at, {Vec3(x + 0.002, 0.03, 0), Vec3(x + 0.002, 0.07, 0.004), Vec3(x + 0.002, 0.105, -0.002), Vec3(x + 0.002, 0.13, 0)}), 0.0026, d.sk, {.cols = 4, .caps = true});
      for (double y : {0.062, 0.09, 0.117}) for (int s : {-1, 1}) if (d.worn < 3 || y != 0.09) ball(f("paint"), put({x + 0.0015, y + 0.008, s * 0.017}, {s * -35 * DEG, 0, 0}, {0.002, 0.0062, 0.017}), d.sk, {.rows = 4, .cols = 8});
      ball(f("paint"), put({x + 0.0015, 0.138, 0}, {0, 0, 0}, {0.002, 0.014, 0.006}), d.sk, {.rows = 4, .cols = 8});
      box(f("inside"), put({x - 0.0112, mid, 0}), {0.002, face - 0.016, L - 0.03}, d.sk);
      for (double z : {-0.09, -0.03}) box(f("trim"), put({x - 0.015, 0.09, z}), {0.008, 0.02, 0.005}, d.sk);
      for (int s : {-1, 1}) {
        List<Vec3> way;
        for (const auto& [z, y] : Line{{-0.112, 0}, {-0.06, 0.007}, {-0.01, 0.003}, {0.018, 0.0008}}) way.push_back(Vec3(x - 0.0145, 0.09 + s * y, z).applyMatrix4(at));
        sweep(f("metal"), way, 0.0018, d.sk, {.cols = 4, .caps = true});
      }
      if (d.worn < 3) cyl(f("linen"), put({x - 0.021, 0.066, 0.078}, {90 * DEG, 0, 0}), 0.0105, 0.0105, 0.05, d.sk, 8);
      Sink& handle = d.m("handle");
      grip(handle, d.m("metal"), d.sk, at, H, drop, d.hand, 0.05);
    },
    .moves = {{"face", {.about = "the face of the case: shut, or fallen open to the ground", .at = {CASE.W / 2 + 0.004, 0, CASE.drop - 0.004}, .turn = V3{0, -90, 0}}}},
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, CASE.drop}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "purse",
    .label = "Coin purse",
    .about = "A small leather purse drawn shut with a cord, heavy with coin: it lies on the open fingers, its neck up. `Give`, `Take` (preferred).",
    .kind = "token",
    .filed = filed("prehistoric ancient medieval-steam wasteland"),
    .channels = {{"main", {.label = "Leather", .color = "#6b452a", .kind = "leather"}}, {"trim", {.label = "Cord", .color = "#c9a86a", .kind = "straw"}}},
    .grip = "item",
    .wide = true,
    .build = [](const PropDraw& d) {
      // (as the apple: what is handed over has its top along the grip's +X, which the giving hand holds upward)
      const Mat4 at = xf({-0.012, 0, 0.034}, {0, 0, -90 * DEG});
      lathe(d.m("main"), {{0, -0.008}, {0.03, -0.006}, {0.043, 0.012}, {0.04, 0.034}, {0.02, 0.052}, {0.012, 0.058}, {0.022, 0.074}, {0.016, 0.076}, {0, 0.064}}, at, d.sk, {.cols = 10, .warp = [](Vec3& q, double a) { if (q.y > 0.05) q.x *= 1 + 0.25 * sin(a * 5), q.z *= 1 + 0.25 * sin(a * 5); }});
      lathe(d.m("trim"), {{0.013, 0.054}, {0.016, 0.057}, {0.013, 0.06}}, at, d.sk, {.cols = 8});
      if (d.worn < 3) for (int s : {-1, 1}) sweep(d.m("trim"), through(at, {{0.014, 0.057, 0}, {0.03, 0.05, s * 0.012}, {0.036, 0.03, s * 0.016}}), 0.0016, d.sk, {.cols = 4, .caps = true});
    },
  });

  reg({
    .id = "banner",
    .label = "Banner",
    .about = "A standard on a pole 2.2 m long with a spear point: a cloth of two colours hangs from a cross bar, its lower edge cut in three tails. The fist has the pole 70 cm above its foot, and holds it up before the shoulder; the cloth moves in the wind (`blow`). `HoldTorch` (preferred), `BannerShoulder`; `BannerSet` stands it in the ground and `BannerTake` has it out again.",
    .kind = "tool",
    .filed = filed("ancient medieval-steam wasteland"),
    .channels = {{"handle", {.label = "Pole", .color = "#6e4a2a", .kind = "plastic"}}, {"main", {.label = "Field", .color = "#a3262a", .kind = "cloth"}}, {"paint", {.label = "Stripe", .color = "#e3c65a", .kind = "cloth"}}, {"trim", {.label = "Point & fittings", .color = "#b8923f", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.013 * d.hand, TOP = 1.42, W = 0.44, H = d.worn >= 3 ? 0.42 : 0.62;
      cyl(d.m("handle"), xf({0, (TOP - 0.7) / 2, 0}), r * 0.9, r, TOP + 0.7, d.sk, 8);
      cut(d.m("trim"), d.sk, {{0, TOP + 0.13}, {0.022, TOP + 0.05}, {0.008, TOP}, {-0.008, TOP}, {-0.022, TOP + 0.05}}, 0.005, {.m = xf({0, 0, 0})});
      collar(d.m("trim"), d.sk, r + 0.003, TOP - 0.01, 0.02);
      cyl(d.m("handle"), xf({0, TOP - 0.06, 0}, {0, 0, 90 * DEG}), 0.008, 0.008, W + 0.06, d.sk, 6);
      for (int s : {-1, 1}) ball(d.m("trim"), xf({s * (W / 2 + 0.035), TOP - 0.06, 0}, {0, 0, 0}, 0.012), d.sk, {.rows = 4, .cols = 6});
      // the cloth: hung before the pole in soft folds, a stripe down its middle, three tails (two on a torn one); in strips that go down
      // in steps, for the wind to have it (`wind.h`)
      const auto fold = [](double x) { return 0.027 + 0.012 * sin(x * 22); };
      const auto strip = [&](Sink& sink, double x0, double x1, double y0, double y1, int rows) {
        const double mx = (x0 + x1) / 2, a = atan2(fold(x1) - fold(x0), x1 - x0);
        List<Vec3> pts;
        for (int i = 0; i <= rows; i++) pts.push_back({mx, lerp(y1, y0, double(i) / rows), (fold(x0) + fold(x1)) / 2});
        sweep(sink, pts, Girth(0.0015, (x1 - x0) / 2 / cos(a) + 0.0008), d.sk, {.cols = 4, .caps = true, .up = {-sin(a), 0, cos(a)}});
      };
      const double y1 = BANNER.bar - 0.008, y0 = y1 - H, at[] = {-W / 2, -0.14, -0.06, 0.06, 0.14, W / 2}, w = W / 6 - 0.012;
      for (int i = 0; i < 5; i++) strip(d.m(i == 2 ? "paint" : "main"), at[i], at[i + 1], y0, y1, 6);
      if (d.worn < 3) strip(d.m("paint"), -w, w, y0 - 0.14, y0, 2);
      for (const double x : {-W / 3, W / 3}) strip(d.m("main"), x - w, x, y0 - 0.14, y0, 2), strip(d.m("main"), x, x + w, y0 - 0.14, y0, 2);
    },
    .moves = hanging({"main", "paint"}, BANNER.bar, BANNER.drop),
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, BANNER.in - BANNER.foot, 0}}, {"up", {0, 1, 0}}}; },
  });

  reg({
    .id = "binoculars",
    .label = "Binoculars",
    .about = "Field glasses of the old stepped kind: two wide barrels 11 cm apart with the big glasses at their far ends, the eyepieces set in towards each other, a bridge with a focus wheel between. The right fist is round the right barrel, the eyepieces 7 cm out past the thumb (+Y), the other barrel at +X and the bridge on the side of -Z, which is up when they are level. `Binoculars` brings them to the eyes in both hands.",
    .kind = "tool",
    .filed = filed("steam-modern scifi wasteland"),
    .channels = {{"main", {.label = "Body", .color = "#2b2e33", .kind = "metal"}}, {"wrap", {.label = "Grips", .color = "#3a2a1e", .kind = "leather"}}, {"trim", {.label = "Rings & wheel", .color = "#8d9399", .kind = "metal"}}, {"glass", {.label = "Glass", .color = "#9fd0da", .kind = "glass"}}},
    .grip = "handle",
    .wide = true,
    .build = [](const PropDraw& d) {
      const double E = BINOCULARS.eye, IN = BINOCULARS.inset, W = 0.11;
      for (int s : {0, 1}) {
        const double x = s * W, ex = s ? W - IN : IN;
        // the barrel that is held, the step in to the eyepiece, and the eyepiece with its cup
        lathe(d.m("main"), {{0.024, -0.092}, {0.029, -0.09}, {0.029, -0.078}, {0.027, -0.074}, {0.027, -0.004}, {0.024, 0.002}, {0, 0.004}}, xf({x, 0, 0}), d.sk, {.cols = 12});
        box(d.m("main"), xf({(x + ex) / 2, 0.004, 0}), {IN + 0.03, 0.016, 0.036}, d.sk);
        lathe(d.m("main"), {{0.019, 0.008}, {0.017, 0.012}, {0.015, E - 0.02}, {0.0185, E - 0.016}, {0.0185, E}, {0.012, E}}, xf({ex, 0, 0}), d.sk, {.cols = 10});
        lathe(d.m("trim"), {{0.0292, -0.08}, {0.0308, -0.079}, {0.0308, -0.073}, {0.0275, -0.072}}, xf({x, 0, 0}), d.sk, {.cols = 12});
        if (d.worn < 3) lathe(d.m("wrap"), {{0.0272, -0.066}, {0.0286, -0.064}, {0.0286, -0.012}, {0.0272, -0.01}}, xf({x, 0, 0}), d.sk, {.cols = 12});
        // (one big glass is gone from a pair that has been through too much)
        if (!(d.worn >= 3 && s)) cyl(d.m("glass"), xf({x, -0.088, 0}), 0.0245, 0.0245, 0.002, d.sk, 12);
        cyl(d.m("glass"), xf({ex, E - 0.003, 0}), 0.012, 0.012, 0.002, d.sk, 10);
      }
      // the bridge between the two, the hinge pin through it and the wheel that focuses them
      // (on the side that is up when they are at the eyes, the other barrel to the left: +Z)
      box(d.m("main"), xf({W / 2, -0.03, 0.004}), {W - 0.05, 0.02, 0.012}, d.sk);
      cyl(d.m("trim"), xf({W / 2, -0.02, 0.006}), 0.006, 0.006, 0.07, d.sk, 8);
      cyl(d.m("trim"), xf({W / 2, 0.022, 0.006}), 0.011, 0.011, 0.014, d.sk, 10);
    },
  });

  reg({
    .id = "compass",
    .label = "Compass",
    .about = "A brass pocket compass 6 cm across with its lid stood open, a needle over a marked card under the glass: it lies flat on the open palm, its face up. `ReadCompass` turns the body until the needle sits.",
    .kind = "tool",
    .filed = filed("renaissance-modern wasteland"),
    .channels = {{"main", {.label = "Case", .color = "#b98a35", .kind = "metal"}}, {"face", {.label = "Card", .color = "#ece4cf"}}, {"lines", {.label = "Marks", .color = "#1d1a17"}}, {"needle", {.label = "Needle", .color = "#b8322a", .kind = "metal"}}, {"glass", {.label = "Glass", .color = "#cfe0e0", .kind = "glass", .opacity = 0.3}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      // (a drum whose face is to +Z, out of the palm: the lathes are turned about that line)
      const Mat4 D = xf({0.012, 0, -0.006}, {90 * DEG, 0, 0});
      const double R = 0.03;
      const auto put = [&](const V3& p, const V3& r = {0, 0, 0}) { return D * xf(p, r); };
      lathe(d.m("main"), {{0, 0}, {R - 0.002, 0}, {R, 0.002}, {R, 0.014}, {R - 0.003, 0.0155}, {R - 0.003, 0.006}, {0, 0.006}}, D, d.sk, {.cols = 14});
      cyl(d.m("face"), put({0, 0.0066, 0}), R - 0.0035, R - 0.0035, 0.001, d.sk, 14);
      for (int i = 0; i < 8; i++) box(d.m("lines"), put({0, 0.0074, 0}, {0, (i * TAU) / 8, 0}) * xf({R - 0.008, 0, 0}), {i % 2 ? 0.004 : 0.007, 0.0006, 0.0014}, d.sk);
      // the needle: off north in one that has been knocked about
      box(d.m("needle"), put({0, 0.0092, 0}, {0, d.worn >= 2 ? 0.9 : 0.35, 0}), {0.004, 0.0008, 0.04}, d.sk);
      cyl(d.m("main"), put({0, 0.0094, 0}), 0.003, 0.003, 0.002, d.sk, 6);
      if (d.worn < 3) cyl(d.m("glass"), put({0, 0.0135, 0}), R - 0.0035, R - 0.0035, 0.0008, d.sk, 14);
      // the lid, stood open on its hinge at the side away from the wrist, and the ring it hangs by
      cyl(d.m("main"), put({R + 0.0035, 0.014 + R, 0}, {0, 0, 90 * DEG}), R, R, 0.003, d.sk, 14);
      cyl(d.m("main"), put({R + 0.001, 0.014, 0}, {90 * DEG, 0, 0}), 0.003, 0.003, 0.03, d.sk, 6);
      List<Vec3> hoop;
      for (int i = 0; i < 10; i++) hoop.push_back(Vec3(-R - 0.008 + 0.008 * cos((i / 10.0) * TAU), 0.008, 0.008 * sin((i / 10.0) * TAU)).applyMatrix4(D));
      sweep(d.m("main"), hoop, 0.0014, d.sk, {.closed = true, .cols = 4});
    },
  });

  reg({
    .id = "sunsymbol",
    .label = "Holy symbol",
    .about = "A rayed disc of brass on a short handle, a stone at its middle, its face to +Z and 13 cm out past the thumb: held up before a congregation, a grave or something that should not be there. `HoldTorch`.",
    .kind = "token",
    .filed = filed("ancient medieval renaissance"),
    .channels = {{"main", {.label = "Brass", .color = "#c9a44a", .kind = "metal"}}, {"handle", {.label = "Handle", .color = "#4a2f22", .kind = "leather"}}, {"glow", {.label = "Stone", .color = "#ffe9a0", .kind = "glass"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double g = 0.012 * d.hand, C = 0.135, R = 0.034;
      const Mat4 D = xf({0, C, 0}, {90 * DEG, 0, 0});
      lathe(d.m("handle"), {{0, -0.075}, {g * 0.9, -0.07}, {g, -0.03}, {g * 0.9, 0.03}, {g * 0.6, 0.05}}, Mat4(), d.sk, {.cols = 8});
      lathe(d.m("main"), {{g * 0.6, 0.048}, {g * 0.9, 0.052}, {0.005, 0.062}, {0.005, C - R}}, Mat4(), d.sk, {.cols = 8});
      lathe(d.m("main"), {{0, -0.005}, {R * 0.8, -0.005}, {R, 0}, {R * 0.8, 0.005}, {0.012, 0.007}}, D, d.sk, {.cols = 16});
      // the rays, long and short by turns (one broken off a symbol that has seen use)
      for (int i = 0; i < 12; i++) {
        if (d.worn >= 2 && i == 2) continue;
        const double a = (i / 12.0) * TAU, len = i % 2 ? 0.02 : 0.034;
        box(d.m("main"), xf({cos(a) * (R + len / 2), C + sin(a) * (R + len / 2), 0}, {0, 0, a - 90 * DEG}), {0.008, len, 0.004}, d.sk);
      }
      ball(d.m("glow"), xf({0, C, 0.006}, {0, 0, 0}, {0.012, 0.012, 0.006}), d.sk, {.rows = 4, .cols = 8});
    },
  });

  reg({
    .id = "skull",
    .label = "Skull",
    .about = "A human skull without its jaw, held up from below on the fist: its face to +Z and 10 cm out past the thumb, the sockets dark (a crack across the crown and teeth missing on an old one). `Examine`.",
    .kind = "token",
    .channels = {{"main", {.label = "Bone", .color = "#e3dcc4", .kind = "plastic"}}, {"dark", {.label = "Sockets", .color = "#1c1814", .kind = "felt"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double C = 0.105;
      // the brain case, the cheeks and the upper jaw under them
      ball(d.m("main"), xf({0, C + 0.012, -0.012}, {0, 0, 0}, {0.066, 0.064, 0.082}), d.sk, {.rows = 8, .cols = 12});
      ball(d.m("main"), xf({0, C - 0.03, 0.036}, {0, 0, 0}, {0.05, 0.04, 0.038}), d.sk, {.rows = 6, .cols = 10});
      box(d.m("main"), xf({0, C - 0.066, 0.05}), {0.05, 0.026, 0.034}, d.sk);
      for (int s : {-1, 1}) {
        ball(d.m("dark"), xf({s * 0.024, C - 0.012, 0.062}, {0, 0, 0}, {0.016, 0.015, 0.01}), d.sk, {.rows = 4, .cols = 8});
        ball(d.m("main"), xf({s * 0.047, C - 0.034, 0.03}, {0, 0, 0}, {0.01, 0.012, 0.03}), d.sk, {.rows = 3, .cols = 6});
      }
      ball(d.m("dark"), xf({0, C - 0.04, 0.073}, {0, 0, 0}, {0.007, 0.012, 0.005}), d.sk, {.rows = 3, .cols = 6});
      // the teeth: a row of them, with gaps on an old one
      for (int i = 0; i < 7; i++) if (!(d.worn >= 2 && (i == 1 || i == 4))) box(d.m("main"), xf({(i - 3) * 0.0068, C - 0.083, 0.063}), {0.0056, 0.01, 0.006}, d.sk);
      box(d.m("dark"), xf({0, C - 0.0765, 0.0672}), {0.046, 0.0016, 0.0012}, d.sk);
      if (d.worn >= 2) box(d.m("dark"), xf({0.014, C + 0.07, 0.02}, {0.5, 0.4, 0.3}), {0.0016, 0.012, 0.06}, d.sk);
    },
  });

  reg({
    .id = "chalice",
    .label = "Chalice",
    .about = "A wide cup of gilt metal on a knopped stem and a broad foot, four stones round the knop, held round its cup as the `goblet` is, its mouth up at the same height: an altar, a high table, a prize. `Drink`.",
    .kind = "vessel",
    .filed = filed("ancient medieval-sail"),
    .channels = {{"main", {.label = "Chalice", .color = "#d4b04a", .kind = "metal"}}, {"rim", {.label = "Bands", .color = "#8f6f24", .kind = "metal"}}, {"glow", {.label = "Stones", .color = "#b8203a", .kind = "glass"}}, {"drink", {.label = "Drink", .color = "#5a1626", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double k = clamp(d.hand, 0.88, 1.1);
      const Mat4 at = xf({0, 0, 0}, {0, 0, 0}, {k, 1, k});
      lathe(d.m("main"), {{0, -0.135}, {0.042, -0.135}, {0.04, -0.127}, {0.01, -0.112}, {0.007, -0.094}, {0.017, -0.082}, {0.007, -0.07}, {0.008, -0.05}, {0.024, -0.038}, {0.035, 0}, {0.042, 0.052}, {0.0395, 0.052}, {0.032, -0.026}, {0, -0.032}}, at, d.sk, {.cols = 14, .warp = warpIf(d.worn >= 3, [](Vec3& q, double a) { q.x *= 1 - 0.1 * max(0, cos(a - 1)); })});
      sweep(d.m("rim"), ring(0.053, 0.041 * k, 14), 0.0026, d.sk, {.closed = true, .cols = 5});
      sweep(d.m("rim"), ring(-0.128, 0.041 * k, 14), 0.003, d.sk, {.closed = true, .cols = 5});
      // the stones round the knop (one gone from a chalice that has been pawned and bought back)
      for (int i = 0; i < 4; i++) if (!(d.worn >= 2 && i == 1)) ball(d.m("glow"), xf({cos(i * 90 * DEG + 0.6) * 0.016 * k, -0.082, sin(i * 90 * DEG + 0.6) * 0.016 * k}, {0, 0, 0}, 0.0055), d.sk, {.rows = 4, .cols = 6});
      lathe(d.m("drink"), {{0.0375, 0.03}, {0, 0.03}}, at, d.sk, {.cols = 14});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, -0.135, 0}}, {"up", {0, 1, 0}}, {"mouth", {0, 0.053, 0}}}; },
  });

  reg({
    .id = "sceptre",
    .label = "Sceptre",
    .about = "A rod of office 60 cm long: a turned shaft with three bands, a pommel under the fist, and a great stone at its head in four claws under a bud of metal, 44 cm out past the thumb. `HoldTorch`.",
    .kind = "token",
    .filed = filed("ancient medieval-sail"),
    .channels = {{"main", {.label = "Shaft & claws", .color = "#d4b04a", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#5a1626", .kind = "cloth"}}, {"glow", {.label = "Stone", .color = "#3a6fd8", .kind = "glass"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double g = 0.011 * d.hand, H = 0.44;
      lathe(d.m("main"), {{0, -0.115}, {0.016, -0.105}, {0.016, -0.09}, {g * 0.8, -0.078}}, Mat4(), d.sk, {.cols = 8});
      lathe(d.m("grip"), {{g * 0.8, -0.078}, {g, -0.03}, {g * 0.9, 0.05}}, Mat4(), d.sk, {.cols = 8});
      lathe(d.m("main"), {{g * 0.9, 0.05}, {0.014, 0.058}, {0.008, 0.068}, {0.0075, H - 0.05}, {0.014, H - 0.04}, {0.019, H - 0.02}}, Mat4(), d.sk, {.cols = 8});
      for (double y : {0.16, 0.26}) collar(d.m("main"), d.sk, 0.0105, y, 0.012);
      ball(d.m("glow"), xf({0, H, 0}, {0, 0, 0}, {0.024, 0.027, 0.024}), d.sk, {.rows = 6, .cols = 8});
      // four claws up round the stone (three on one that has been dropped), and the bud over it
      for (int i = 0; i < 4; i++) {
        if (d.worn >= 2 && i == 3) continue;
        const double a = i * 90 * DEG + 0.4;
        box(d.m("main"), xf({cos(a) * 0.0235, H - 0.002, sin(a) * 0.0235}, {0, -a, 0.12}), {0.004, 0.04, 0.007}, d.sk);
      }
      if (d.worn < 3) lathe(d.m("main"), {{0.009, H + 0.024}, {0.012, H + 0.034}, {0.006, H + 0.048}, {0, H + 0.056}}, Mat4(), d.sk, {.cols = 8});
    },
  });

  reg({
    .id = "flag",
    .label = "Flag",
    .about = "A flag on a staff 1.7 m long with a ball at its top: a cloth 56 cm by 36 flying to one side in soft folds, a band of a second colour along its middle. The fist has the staff 55 cm above its foot and holds it up before the shoulder. `HoldTorch`.",
    .kind = "tool",
    .channels = {{"handle", {.label = "Staff", .color = "#6e4a2a", .kind = "plastic"}}, {"main", {.label = "Field", .color = "#2f5fa8", .kind = "cloth"}}, {"paint", {.label = "Band", .color = "#f0ead6", .kind = "cloth"}}, {"trim", {.label = "Ball", .color = "#b8923f", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.012 * d.hand, TOP = 1.15, W = d.worn >= 3 ? 0.4 : 0.56, H = 0.36;
      cyl(d.m("handle"), xf({0, (TOP - 0.55) / 2, 0}), r * 0.9, r, TOP + 0.55, d.sk, 8);
      ball(d.m("trim"), xf({0, TOP + 0.016, 0}, {0, 0, 0}, 0.02), d.sk, {.rows = 5, .cols = 8});
      // the cloth: in folds that deepen away from the staff, the far edge hanging a little
      const auto fold = [](double x) { return 0.05 * x * sin(x * 15); };
      const auto droop = [](double x) { return -0.16 * x * x; };
      const auto strip = [&](Sink& sink, double y0, double y1, double lift = 0) {
        const int n = 10;
        for (int i = 0; i < n; i++) {
          const double a = r + (W * i) / n, b = r + (W * (i + 1)) / n, mx = (a + b) / 2;
          // a torn flag has lost a bite out of its fly
          if (d.worn >= 3 && i == n - 1 && y0 < TOP - 0.2) continue;
          box(sink, xf({mx, (y0 + y1) / 2 + droop(mx), fold(mx) + lift}, {0, atan2(fold(a) - fold(b), b - a), atan2(droop(b) - droop(a), b - a)}), {b - a + 0.003, y1 - y0, 0.003}, d.sk);
        }
      };
      const double y1 = TOP - 0.01, y0 = y1 - H;
      strip(d.m("main"), y0, y1);
      for (int side : {-1, 1}) strip(d.m("paint"), y0 + H * 0.38, y1 - H * 0.38, side * 0.0022);
    },
  });

  reg({
    .id = "orb",
    .label = "Crystal ball",
    .about = "A ball of clear crystal 9 cm across in a low brass ring with three feet, on the open hand: a fortune teller's table, a wizard's shelf, the thing the thieves came for. `Give`, `Take`.",
    .kind = "token",
    .filed = filed("ancient medieval-machine"),
    .channels = {{"main", {.label = "Crystal", .color = "#a9d6ea", .kind = "glass"}}, {"trim", {.label = "Ring & feet", .color = "#b8923f", .kind = "metal"}}, {"glow", {.label = "What is in it", .color = "#f2f6ff", .kind = "glow"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 lie = onPalm();
      const double R = 0.045, H = R + 0.003;
      ball(d.m("main"), lie * xf({0, 0, H}, {0, 0, 0}, R), d.sk, {.rows = 8, .cols = 12});
      // the ring it sits in, flat on the palm, and its three feet
      List<Vec3> seat;
      for (const Vec3& p : ring(0, 0.031, 12)) seat.push_back(Vec3(p.x, p.z, 0.013).applyMatrix4(lie));
      sweep(d.m("trim"), seat, 0.004, d.sk, {.closed = true, .cols = 5});
      for (int i = 0; i < 3; i++) ball(d.m("trim"), lie * xf({cos(i * 120 * DEG) * 0.031, sin(i * 120 * DEG) * 0.031, 0.005}, {0, 0, 0}, 0.006), d.sk, {.rows = 4, .cols = 6});
      // what swims in it: a wisp near the top (a crack instead across one that was dropped)
      if (d.worn < 3) for (const auto& [dx, dy, s] : List<V3>{{0.012, 0.01, 0.011}, {-0.008, 0.016, 0.007}, {0.002, -0.014, 0.006}}) ball(d.m("glow"), lie * xf({dx, dy, H + R * 0.93}, {0, 0, 0}, {s, s * 0.6, 0.003}), d.sk, {.rows = 3, .cols = 6});
      else box(d.m("trim"), lie * xf({0, 0, H + R * 0.86}, {0, 0, 0.6}), {0.05, 0.0014, 0.006}, d.sk);
    },
  });

  reg({
    .id = "handcuffs",
    .label = "Handcuffs",
    .about = "A pair of steel handcuffs lying on the open hand: two rings, each with its lock, joined by three links of chain. `Cuff` (preferred), `Give`, `Take`.",
    .kind = "tool",
    .filed = filed("modern scifi"),
    .channels = {{"main", {.label = "Steel", .color = "#aab0b6", .kind = "metal"}}, {"trim", {.label = "Locks", .color = "#5d6166", .kind = "metal"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 lie = onPalm();
      const double R = 0.031, Z = 0.005;
      for (int s : {-1, 1}) {
        const double cy = s * 0.047;
        // one ring stands open on a pair that has been forced
        const bool forced = d.worn >= 3 && s > 0;
        List<Vec3> pts;
        for (const Vec3& p : ring(0, R, 14)) pts.push_back(Vec3(p.x, cy + p.z, Z).applyMatrix4(lie));
        if (forced) pts.resize(11);
        sweep(d.m("main"), pts, 0.0032, d.sk, {.closed = !forced, .cols = 5});
        box(d.m("trim"), lie * xf({0, cy - s * R, Z}), {0.024, 0.014, 0.009}, d.sk);
      }
      for (int i = -1; i <= 1; i++) {
        List<Vec3> link;
        for (const Vec3& p : ring(0, 0.0058, 6)) link.push_back((i == 0 ? Vec3(0, p.x * 1.4, Z + p.z) : Vec3(p.z, i * 0.0085 + p.x * 1.4, Z)).applyMatrix4(lie));
        sweep(d.m("main"), link, 0.0013, d.sk, {.closed = true, .cols = 4});
      }
    },
  });

  reg({
    .id = "dice",
    .label = "Dice",
    .about = "Two bone dice of 17 mm on the open hand, their pips drilled and blacked. `Throw`, `Give`, `Take`.",
    .kind = "token",
    .channels = {{"main", {.label = "Dice", .color = "#e8dfc8", .kind = "plastic"}}, {"trim", {.label = "Pips", .color = "#1d1b1a", .kind = "plastic"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 lie = onPalm();
      const double S = 0.017;
      const auto die = [&](double x, double y, double turn, const Line& top) {
        const Mat4 at = lie * xf({x, y, S / 2}, {0, 0, turn});
        box(d.m("main"), at, {S, S, S}, d.sk);
        for (const auto& [u, v] : top) cyl(d.m("trim"), at * xf({u * S * 0.27, v * S * 0.27, S / 2}, {90 * DEG, 0, 0}), 0.0016, 0.0016, 0.0008, d.sk, 6);
        // the faces that show from the side: a two and a one
        for (int s : {-1, 1}) cyl(d.m("trim"), at * xf({s * S * 0.25, -S / 2, s * S * 0.22}, {0, 0, 0}), 0.0016, 0.0016, 0.0008, d.sk, 6);
        cyl(d.m("trim"), at * xf({S / 2, 0, 0}, {0, 0, 90 * DEG}), 0.0016, 0.0016, 0.0008, d.sk, 6);
      };
      die(-0.012, 0.004, 0.3, {{-1, -1}, {0, 0}, {1, 1}, {-1, 1}, {1, -1}});
      // (an old pair has lost one of the two)
      if (d.worn < 3) die(0.014, -0.008, -0.5, {{-1, -1}, {0, 0}, {1, 1}});
    },
  });

  reg({
    .id = "pocketwatch",
    .label = "Pocket watch",
    .about = "A watch in a round gilt case on the open hand, its white dial up with two black hands, the winding crown and its ring towards the fingers and a few links of chain trailing to the wrist (the glass gone and one hand left when old). `Give`, `Take`.",
    .kind = "device",
    .filed = filed("sail-modern wasteland"),
    .channels = {{"main", {.label = "Case & chain", .color = "#c9a44a", .kind = "metal"}}, {"trim", {.label = "Dial", .color = "#f1ece0", .kind = "plastic"}}, {"hands", {.label = "Hands", .color = "#1d1b1a", .kind = "metal"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 lie = onPalm();
      const double R = 0.024;
      const auto up = [&](double x, double y, double z, double turn = 0) { return lie * xf({x, y, z}, {90 * DEG, 0, 0}) * xf({0, 0, 0}, {0, turn, 0}); };
      lathe(d.m("main"), {{0, 0}, {R - 0.003, 0}, {R, 0.003}, {R, 0.008}, {R - 0.002, 0.0105}, {R - 0.004, 0.0105}, {R - 0.004, 0.009}, {0, 0.009}}, up(0, 0, 0), d.sk, {.cols = 16});
      cyl(d.m("trim"), up(0, 0, 0.0092), R - 0.0045, R - 0.0045, 0.0008, d.sk, 14);
      // the hands at ten past ten, the crown and the ring the chain is on
      box(d.m("hands"), up(0, 0, 0.0102, 60 * DEG) * xf({0, 0, 0.006}), {0.0016, 0.0006, 0.012}, d.sk);
      if (d.worn < 3) box(d.m("hands"), up(0, 0, 0.0102, -60 * DEG) * xf({0, 0, 0.0085}), {0.0014, 0.0006, 0.017}, d.sk);
      cyl(d.m("main"), lie * xf({0, R + 0.004, 0.0055}), 0.0035, 0.0035, 0.008, d.sk, 8);
      List<Vec3> hoop;
      for (const Vec3& q : ring(0, 0.0065, 10)) hoop.push_back(Vec3(q.x, q.z + R + 0.014, 0.0055).applyMatrix4(lie));
      sweep(d.m("main"), hoop, 0.0011, d.sk, {.closed = true, .cols = 4});
      const List<Vec3> chain = through(lie, {{0.004, R + 0.02, 0.004}, {0.02, R + 0.012, 0.002}, {0.03, R - 0.012, 0.0016}, {0.032, -0.012, 0.0016}, {0.026, -0.036, 0.0016}, {0.012, -0.056, 0.0016}});
      sweep(d.m("main"), chain, 0.0014, d.sk, {.cols = 4, .caps = true});
    },
  });

  reg({
    .id = "cards",
    .label = "Deck of cards",
    .about = "A deck of playing cards squared up on the open hand, the top card turned a little and face up with one red pip (a thin and dog-eared deck when old). `Give`, `Take`.",
    .kind = "toy",
    .channels = {{"main", {.label = "Cards", .color = "#efe9d8", .kind = "plastic"}}, {"back", {.label = "Backs", .color = "#2f4a7a", .kind = "plastic"}}, {"trim", {.label = "Pip", .color = "#b02a2a", .kind = "plastic"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 lie = onPalm();
      const double W = 0.058, H = 0.088, T = d.worn >= 2 ? 0.009 : 0.016;
      box(d.m("main"), lie * xf({0, 0, T / 2}), {W, H, T}, d.sk);
      box(d.m("back"), lie * xf({0, 0, 0.0004}), {W + 0.0008, H + 0.0008, 0.0008}, d.sk);
      const Mat4 top = lie * xf({0.004, 0.003, T + 0.0006}, {0, 0, 0.22});
      box(d.m("main"), top, {W, H, 0.0008}, d.sk);
      // a diamond in the middle and a small one in two corners
      const auto pip = [&](double x, double y, double s) { box(d.m("trim"), top * xf({x, y, 0.0006}, {0, 0, 45 * DEG}), {s, s, 0.0004}, d.sk); };
      pip(0, 0, 0.013);
      pip(-W / 2 + 0.009, H / 2 - 0.011, 0.005);
      pip(W / 2 - 0.009, -H / 2 + 0.011, 0.005);
    },
  });

  reg({
    .id = "badge",
    .label = "Badge and papers",
    .about = "A leather wallet open on the hand: a metal shield with a boss in its upper half, a card with a few lines on it in the lower (the card gone when old). Shown at a door, a gate, a cordon. `Give`, `Take`.",
    .kind = "token",
    .filed = filed("steam-modern scifi wasteland"),
    .channels = {{"main", {.label = "Wallet", .color = "#2a2320", .kind = "leather"}}, {"metal", {.label = "Shield", .color = "#c9a44a", .kind = "metal"}}, {"trim", {.label = "Card", .color = "#e9e4d6", .kind = "plastic"}}, {"ink", {.label = "Print", .color = "#2f3a52", .kind = "plastic"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 lie = onPalm();
      const double W = 0.074, H = 0.118;
      box(d.m("main"), lie * xf({0, 0, 0.003}), {W, H, 0.006}, d.sk);
      // the fold across its middle
      box(d.m("main"), lie * xf({0, 0, 0.0066}), {W, 0.004, 0.0016}, d.sk);
      const Line sh = {{-0.021, 0.022}, {-0.008, 0.019}, {0, 0.026}, {0.008, 0.019}, {0.021, 0.022}, {0.021, 0.002}, {0.013, -0.016}, {0, -0.025}, {-0.013, -0.016}, {-0.021, 0.002}};
      cut(d.m("metal"), d.sk, sh, 0.003, {.m = lie * xf({0, 0.03, 0.0075})});
      cyl(d.m("metal"), lie * xf({0, 0.031, 0.0095}, {90 * DEG, 0, 0}), 0.008, 0.008, 0.002, d.sk, 10);
      if (d.worn < 3) {
        box(d.m("trim"), lie * xf({0, -0.03, 0.0064}), {W - 0.014, 0.04, 0.0008}, d.sk);
        box(d.m("ink"), lie * xf({-0.018, -0.03, 0.007}), {0.018, 0.024, 0.0004}, d.sk);
        for (double y : {-0.022, -0.03, -0.038}) box(d.m("ink"), lie * xf({0.012, y, 0.007}), {0.026, 0.0022, 0.0004}, d.sk);
      }
    },
  });

  reg({
    .id = "tray",
    .label = "Tray",
    .about = "A round serving tray 34 cm across, flat on the open hand with the palm under its middle: a rim, a bottle and two glasses standing on it (one glass when old, none when worn out). `CarryTray`.",
    .kind = "load",
    .channels = {{"main", {.label = "Tray", .color = "#b9bcc0", .kind = "metal"}}, {"glass", {.label = "Bottle & glasses", .color = "#5a8a6a", .kind = "glass"}}, {"trim", {.label = "Label & stopper", .color = "#e6dcc0"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 lie = onPalm();
      const double R = 0.17;
      const auto up = [&](double x, double y, double z) { return lie * xf({x, y, z}, {90 * DEG, 0, 0}); };
      lathe(d.m("main"), {{0, 0}, {R - 0.012, 0}, {R, 0.006}, {R + 0.004, 0.014}, {R + 0.001, 0.015}, {R - 0.004, 0.008}, {R - 0.014, 0.004}, {0, 0.004}}, up(0, 0, 0), d.sk, {.cols = 20});
      // a bottle off the middle, and the glasses beside it
      lathe(d.m("glass"), {{0, 0}, {0.03, 0}, {0.032, 0.01}, {0.032, 0.11}, {0.022, 0.14}, {0.011, 0.16}, {0.011, 0.2}, {0, 0.2}}, up(-0.05, 0.03, 0.004), d.sk, {.cols = 10});
      lathe(d.m("trim"), {{0.0328, 0.04}, {0.0335, 0.041}, {0.0335, 0.09}, {0.0328, 0.091}}, up(-0.05, 0.03, 0.004), d.sk, {.cols = 10});
      cyl(d.m("trim"), up(-0.05, 0.03, 0.208), 0.009, 0.008, 0.016, d.sk, 8);
      const auto glass = [&](double x, double y) { lathe(d.m("glass"), {{0, 0}, {0.022, 0}, {0.023, 0.003}, {0.004, 0.01}, {0.004, 0.05}, {0.026, 0.075}, {0.03, 0.11}, {0.028, 0.11}, {0.024, 0.078}, {0, 0.056}}, up(x, y, 0.004), d.sk, {.cols = 10}); };
      if (d.worn < 3) glass(0.06, 0.05);
      if (d.worn < 2) glass(0.045, -0.06);
    },
  });

  reg({
    .id = "horn",
    .label = "Signal horn",
    .about = "A horn to blow: the fist round it below the mouthpiece, which is 9 cm out past the thumb, the horn running on through the hand and curving up to a wide mouth bound with a metal ring (the ring gone and the mouth chipped when old). `BlowHorn`.",
    .kind = "tool",
    .filed = filed("prehistoric ancient medieval-steam wasteland"),
    .channels = {{"main", {.label = "Horn", .color = "#cdbf9c", .kind = "plastic"}}, {"trim", {.label = "Mouthpiece & rings", .color = "#b8923f", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double k = clamp(d.hand, 0.9, 1.1);
      const List<Vec3> line = yz({{0.075, 0}, {0.02, 0}, {-0.05, 0}, {-0.13, -0.018}, {-0.2, -0.065}, {-0.25, -0.14}, {-0.265, -0.2}});
      sweep(d.m("main"), line, [&](double f) { return (0.008 + 0.04 * pow(f, 1.7)) * (f < 0.4 ? k : 1); }, d.sk, {.cols = 10});
      sweep(d.m("trim"), yz({{0.092, 0}, {0.072, 0}}), [](double f) { return 0.0075 + 0.003 * (1 - f); }, d.sk, {.cols = 8, .caps = true});
      if (d.worn < 2) sweep(d.m("trim"), {line[6] + Vec3(0, 0.001, 0.006), line[6] + Vec3(0, -0.001, -0.004)}, 0.05, d.sk, {.cols = 12});
      if (d.worn < 3) sweep(d.m("trim"), yz({{-0.118, -0.012}, {-0.132, -0.02}}), 0.0225, d.sk, {.cols = 10});
    },
  });

  reg({
    .id = "pipe",
    .label = "Pipe",
    .about = "A wooden pipe to play, 34 cm long: the right fist low on it, the mouthpiece 20 cm out past the thumb, six finger holes down its front and a band at each end (cracked at the foot when old). `PlayPipe`.",
    .kind = "toy",
    .channels = {{"main", {.label = "Wood", .color = "#8a5a32"}}, {"trim", {.label = "Bands & holes", .color = "#2a1c12"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      lathe(d.m("main"), {{0, -0.14}, {0.012, -0.14}, {0.0105, -0.12}, {0.009, 0.16}, {0.0075, 0.185}, {0.0055, 0.2}, {0, 0.2}}, FLAT, d.sk, {.cols = 8});
      for (double y : d.worn >= 3 ? Doubles{0.158} : Doubles{-0.128, 0.158}) cyl(d.m("trim"), xf({0, y, 0}), 0.0118, 0.0118, 0.01, d.sk, 8);
      for (int i = 0; i < 6; i++) cyl(d.m("trim"), xf({0, -0.09 + i * 0.036 + (i > 2 ? 0.012 : 0), 0.0092}, {90 * DEG, 0, 0}), 0.003, 0.003, 0.0016, d.sk, 6);
    },
  });

  reg({
    .id = "handdrum",
    .label = "Hand drum",
    .about = "A shallow drum on a short handle for the left fist: a hoop 28 cm across and 6 cm deep standing above the fist (+Y), a skin laced over it and painted with a ring, its face to the grip's -X, which is towards the palm of a left hand, where the right hand beats it (the skin split when old). `Drum`.",
    .kind = "toy",
    .filed = filed("prehistoric ancient medieval-steam wasteland"),
    .channels = {{"main", {.label = "Hoop & handle", .color = "#7a4e2c", .kind = "plastic"}}, {"skin", {.label = "Skin", .color = "#e2d3ad", .kind = "leather"}}, {"trim", {.label = "Lacing & paint", .color = "#9a3324", .kind = "leather"}}},
    .grip = "handle",
    .wide = true,
    .build = [](const PropDraw& d) {
      const double R = HANDDRUM.r, k = clamp(d.hand, 0.9, 1.1);
      const Mat4 at = xf({0, HANDDRUM.mid, 0}, {0, 0, 90 * DEG});
      lathe(d.m("main"), {{R - 0.008, 0.028}, {R - 0.008, -0.03}, {R, -0.03}, {R, 0.012}}, at, d.sk, {.cols = 18});
      // the skin over the hoop and a little down its side; a split one has lost a piece at the edge
      const Opt<V2> split = arcIf(d.worn >= 3, {0.7, 6.0});
      lathe(d.m("skin"), {{R + 0.002, 0.01}, {R + 0.002, 0.027}, {R - 0.004, 0.031}, {0, 0.031}}, at, d.sk, {.cols = 18, .arc = split});
      lathe(d.m("skin"), {{0, 0.028}, {R - 0.008, 0.028}}, at, d.sk, {.cols = 18, .arc = split});
      lathe(d.m("trim"), {{R + 0.003, 0.004}, {R + 0.0065, 0.006}, {R + 0.0065, 0.014}, {R + 0.003, 0.016}}, at, d.sk, {.cols = 18});
      if (d.worn < 2) lathe(d.m("trim"), {{0.066, 0.0322}, {0.05, 0.0322}}, at, d.sk, {.cols = 14});
      for (int i = 0; i < 9; i++) {
        // the lacing: thongs from the edge of the skin back over the hoop
        const double a = (i / 9.0) * TAU + 0.2, c = cos(a), s = sin(a);
        sweep(d.m("trim"), {{-0.012, HANDDRUM.mid + (R + 0.004) * c, (R + 0.004) * s}, {0.03, HANDDRUM.mid + (R + 0.003) * cos(a + 0.18), (R + 0.003) * sin(a + 0.18)}}, 0.0022, d.sk, {.cols = 4});
      }
      sweep(d.m("main"), yz({{-0.055, 0}, {HANDDRUM.mid - R + 0.006, 0}}), [&](double f) { return 0.0125 * (f < 0.55 ? k : 1); }, d.sk, {.cols = 8, .caps = true});
    },
  });

  reg({
    .id = "scales",
    .label = "Hand scales",
    .about = "A merchant's balance to hold up: a stirrup in the fist, a beam 22 cm long under it and a shallow pan hung by three chains from each end, the pans 27 cm below the fist at the grip's +X and -X (a chain broken and its pan tipped when old). `Weigh`.",
    .kind = "tool",
    .filed = filed("ancient medieval-steam wasteland"),
    .channels = {{"main", {.label = "Beam & pans", .color = "#b8923f", .kind = "metal"}}, {"trim", {.label = "Chains", .color = "#6e5a2e", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double B = SCALES.beam, A = SCALES.arm, P = SCALES.pan;
      sweep(d.m("main"), yz({{0.035, 0}, {B, 0}}), 0.0045, d.sk, {.cols = 6, .caps = true});
      sweep(d.m("main"), xy({{-A, B}, {0, B}, {A, B}}), [](double f) { return 0.003 + 0.0035 * sin(PI * f); }, d.sk, {.cols = 6, .caps = true});
      for (int s : {-1, 1}) {
        const double x = s * A;
        const bool tipped = d.worn >= 3 && s > 0;
        lathe(d.m("main"), {{0, -0.012}, {0.03, -0.01}, {0.052, 0.001}, {0.049, 0.003}, {0.03, -0.006}, {0, -0.008}}, xf({x, P, 0}, {0, 0, tipped ? 0.5 : 0}), d.sk, {.cols = 12});
        for (int i = 0; i < 3; i++) {
          if (tipped && i == 0) continue;
          const double a = (i * TAU) / 3 + 0.5;
          sweep(d.m("trim"), {{x, B - 0.003, 0}, {x + 0.048 * cos(a), P + 0.002, 0.048 * sin(a)}}, 0.0017, d.sk, {.cols = 3});
        }
      }
    },
  });

  reg({
    .id = "fan",
    .label = "Folding fan",
    .about = "A folding fan held open: eleven thin sticks from a rivet at the top of the fist, and a paper leaf with a painted band spread over them in a wide arc 23 cm high, flat in the plane of the grip's +Y and +Z with its face to +X (a stick gone and the leaf torn away at one side when old). `FanSelf`.",
    .kind = "tool",
    .filed = filed("ancient medieval-modern"),
    .channels = {{"main", {.label = "Sticks", .color = "#3a2a1e", .kind = "plastic"}}, {"leaf", {.label = "Leaf", .color = "#e9dfc6", .kind = "cloth"}}, {"trim", {.label = "Painted band", .color = "#b33a32", .kind = "cloth"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double R0 = 0.1, R1 = 0.23, SPAN = 72 * DEG, PY = 0.03;
      const int N = 11;
      const auto at = [&](double r, double a, double w = 0) -> V2 { return {r * sin(a) + w * cos(a), PY + r * cos(a) - w * sin(a)}; };
      const auto sector = [&](double r0, double r1, double a0, double a1) {
        Line pts;
        for (int i = 0; i <= 12; i++) pts.push_back(at(r1, a0 + ((a1 - a0) * i) / 12));
        for (int i = 12; i >= 0; i--) pts.push_back(at(r0, a0 + ((a1 - a0) * i) / 12));
        return pts;
      };
      const double end = d.worn >= 3 ? SPAN * 0.5 : SPAN;
      cut(d.m("leaf"), d.sk, sector(R0, R1, -SPAN, end), 0.0016, {.m = EDGE});
      if (d.worn < 2) cut(d.m("trim"), d.sk, sector(R1 - 0.055, R1 - 0.03, -SPAN, end), 0.0024, {.m = EDGE});
      for (int i = 0; i < N; i++) {
        if (d.worn >= 3 && i == N - 3) continue;
        const bool outer = i == 0 || i == N - 1;
        const double a = -SPAN + (2 * SPAN * i) / (N - 1), r = outer ? R1 : R0 + 0.035, w = outer ? 0.0048 : 0.003;
        cut(d.m("main"), d.sk, {at(-0.03, a, -w), at(-0.03, a, w), at(r, a, w), at(r, a, -w)}, 0.002, {.z = -0.0018, .m = EDGE});
      }
      // the ends of the sticks in the fist, and the rivet they turn on
      rod(d.m("main"), d.sk, 0.0085, -0.06, PY - 0.02, {.flat = 0.6});
      ball(d.m("trim"), xf({0, PY, 0}, {0, 0, 0}, {0.0045, 0.005, 0.005}), d.sk, {.rows = 4, .cols = 6});
    },
  });

  reg({
    .id = "fiddle",
    .label = "Fiddle",
    .about = "A fiddle of four strings, 55 cm from scroll to tail: the left fist round its neck, the scroll and pegs out past the thumb (+Y), the waisted body down past the little finger with its end 42 cm away under the jaw, the belly and the strings to the knuckles (+Z) (a string gone when old). `Fiddle`, with the `fiddlebow`.",
    .kind = "tool",
    .filed = filed("renaissance-modern"),
    .channels = {{"main", {.label = "Body & neck", .color = "#7a4526", .kind = "plastic"}}, {"top", {.label = "Belly & bridge", .color = "#b9783c", .kind = "plastic"}}, {"trim", {.label = "Fingerboard & pegs", .color = "#241a16", .kind = "plastic"}}, {"string", {.label = "Strings", .color = "#d9d4c4", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const Line half = {{0.015, -0.09}, {0.055, -0.1}, {0.075, -0.14}, {0.072, -0.19}, {0.05, -0.225}, {0.048, -0.265}, {0.075, -0.295}, {0.095, -0.34}, {0.088, -0.39}, {0.05, -0.42}};
      const auto outline = [&](double k) {
        Line pts = mirrored(half);
        for (auto& [x, y] : pts) x = x * k, y = -0.255 + (y + 0.255) * (0.5 + k / 2);
        return pts;
      };
      cut(d.m("main"), d.sk, outline(1), 0.036, {.z = -0.009});
      cut(d.m("top"), d.sk, outline(0.9), 0.004, {.z = 0.0105});
      // the neck in the fist, the peg box and the scroll past it
      rod(d.m("main"), d.sk, 0.0115 * d.hand, -0.1, 0.06, {.z = -0.002, .flat = 0.85});
      box(d.m("main"), xf({0, 0.085, -0.004}), {0.02, 0.055, 0.022}, d.sk);
      cyl(d.m("main"), xf({0, 0.122, -0.008}, {0, 0, 90 * DEG}), 0.014, 0.014, 0.022, d.sk, 10);
      for (const auto& [x, y] : Line{{0.022, 0.07}, {-0.022, 0.083}, {0.022, 0.096}, {-0.022, 0.109}}) cyl(d.m("trim"), xf({x, y, -0.004}, {0, 0, 90 * DEG}), 0.0035, 0.005, 0.03, d.sk, 6);
      box(d.m("trim"), xf({0, -0.09, 0.0125}, {-0.02, 0, 0}), {0.024, 0.3, 0.006}, d.sk);
      box(d.m("trim"), xf({0, -0.375, 0.017}, {0.06, 0, 0}), {0.024, 0.085, 0.006}, d.sk);
      box(d.m("top"), xf({0, -0.3, 0.022}), {0.042, 0.004, 0.024}, d.sk);
      for (int i = 0; i < 4; i++) {
        if (d.worn >= 3 && i == 2) continue;
        const double x = (i - 1.5) * 0.0085;
        sweep(d.m("string"), {{x * 0.6, 0.058, 0.017}, {x, -0.3, 0.035}, {x * 0.8, -0.34, 0.022}}, 0.001, d.sk, {.cols = 3});
      }
    },
  });

  reg({
    .id = "lute",
    .label = "Lute",
    .about = "A lute played: the left fist round its neck, the pegbox cranked back past the thumb (+Y), the ribbed bowl down past the little finger with its end 60 cm away, the soundboard with its rose and the six strings to the knuckles (+Z) (a string gone when old). Held across the belly, the other hand on the strings 42 cm down from the fist. `PlayLute`.",
    .kind = "tool",
    .filed = filed("medieval-sail"),
    .channels = {{"main", {.label = "Bowl", .color = "#7a4a26", .kind = "plastic"}}, {"top", {.label = "Soundboard", .color = "#e0c48a", .kind = "plastic"}}, {"trim", {.label = "Neck, pegs & bridge", .color = "#2e2219", .kind = "plastic"}}, {"string", {.label = "Strings", .color = "#efe9d6", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double Y0 = -0.4, HW = 0.15, HL = 0.2, DEEP = 0.13;
      const auto taper = [](Vec3& q) {
        const double up = smoothstep(0.05, 1, q.y);
        q.x *= 1 - 0.68 * up;
        if (q.y > 0) q.y *= 1.3;
        return up;
      };
      // a half pear: narrow to the neck, flat where the soundboard goes, and its staves ridged
      const auto pear = [&](Vec3& q) {
        const double up = taper(q);
        if (q.z > 0) q.z *= 0.03;
        else q.z *= (1 - 0.5 * up) * (1 - 0.035 * cos(atan2(q.z, q.x) * 14));
      };
      ball(d.m("main"), xf({0, Y0, 0.004}, {0, 0, 0}, {HW, HL, DEEP}), d.sk, {.rows = 12, .cols = 28, .warp = pear});
      ball(d.m("top"), xf({0, Y0, 0.0065}, {0, 0, 0}, {HW - 0.004, HL - 0.004, 0.003}), d.sk, {.rows = 8, .cols = 20, .warp = [&](Vec3& q) { taper(q); }});
      // the rose, the bridge, and the neck in the fist with its pegbox cranked back
      ball(d.m("trim"), xf({0, -0.35, 0.0085}, {0, 0, 0}, {0.036, 0.036, 0.0025}), d.sk, {.rows = 3, .cols = 12});
      ball(d.m("top"), xf({0, -0.35, 0.0095}, {0, 0, 0}, {0.014, 0.014, 0.002}), d.sk, {.rows = 3, .cols = 8});
      box(d.m("trim"), xf({0, -0.52, 0.014}), {0.085, 0.012, 0.01}, d.sk);
      rod(d.m("trim"), d.sk, 0.0135 * d.hand, -0.165, 0.1, {.z = -0.002, .flat = 0.75});
      box(d.m("top"), xf({0, 0.1, 0.006}), {0.03, 0.005, 0.007}, d.sk);
      sweep(d.m("trim"), yz({{0.098, -0.004}, {0.13, -0.03}, {0.2, -0.1}}), [](double f) { return Girth(0.017 - 0.004 * f, 0.011); }, d.sk, {.cols = 6, .caps = true, .up = Vec3(1, 0, 0)});
      for (int i = 0; i < 6; i++) {
        const double s = i % 2 ? 1 : -1, f = 0.2 + 0.13 * i;
        cyl(d.m("trim"), xf({s * 0.024, 0.125 + 0.075 * f, -0.025 - 0.075 * f}, {0, 0, 90 * DEG}), 0.0035, 0.0055, 0.034, d.sk, 6);
      }
      strings(d.m("string"), d.sk, 6, 0.1, -0.52, 0.022, 0.06, 0.0105, 0.021, d.worn >= 3 ? 4 : -1);
    },
  });

  reg({
    .id = "guitar",
    .label = "Guitar",
    .about = "An acoustic guitar played: the left fist round its neck, the head and its six pegs past the thumb (+Y), the waisted body down past the little finger with its end 62 cm away, the top with its sound hole and the strings to the knuckles (+Z) (a string gone and the top scratched when old). Held across the belly as the `lute` is, the other hand on the strings 42 cm down from the fist. `PlayLute`.",
    .kind = "tool",
    .filed = filed("modern wasteland"),
    .channels = {{"main", {.label = "Sides & neck", .color = "#6a3b22", .kind = "plastic"}}, {"top", {.label = "Top", .color = "#d9a55c", .kind = "plastic"}}, {"trim", {.label = "Fingerboard, bridge & guard", .color = "#221a17", .kind = "plastic"}}, {"metal", {.label = "Pegs & frets", .color = "#c9ccd0", .kind = "metal"}}, {"string", {.label = "Strings", .color = "#e9e4d2", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      // the outline of half the body from the neck down: the upper bout, the waist, the lower bout
      const Line half = {{0.03, -0.14}, {0.1, -0.15}, {0.135, -0.19}, {0.14, -0.24}, {0.122, -0.29}, {0.118, -0.33}, {0.145, -0.39}, {0.182, -0.46}, {0.186, -0.53}, {0.16, -0.59}, {0.095, -0.62}};
      const auto outline = [&](double k) {
        Line pts = mirrored(half, {{0, -0.622}});
        for (auto& [x, y] : pts) x = x * k, y = -0.38 + (y + 0.38) * k;
        return pts;
      };
      cut(d.m("main"), d.sk, outline(1), 0.095, {.z = -0.045});
      cut(d.m("top"), d.sk, outline(0.975), 0.004, {.z = 0.004});
      // the sound hole in its ring, the guard under it, the bridge
      ball(d.m("trim"), xf({0, -0.3, 0.0065}, {0, 0, 0}, {0.052, 0.052, 0.0012}), d.sk, {.rows = 3, .cols = 14});
      ball(d.m("main"), xf({0, -0.3, 0.007}, {0, 0, 0}, {0.043, 0.043, 0.0014}), d.sk, {.rows = 3, .cols = 14});
      if (d.worn < 3) cut(d.m("trim"), d.sk, {{-0.05, -0.31}, {-0.1, -0.34}, {-0.115, -0.4}, {-0.07, -0.43}, {-0.045, -0.37}}, 0.002, {.z = 0.0075});
      box(d.m("trim"), xf({0, -0.5, 0.0095}), {0.15, 0.026, 0.008}, d.sk);
      box(d.m("top"), xf({0, -0.497, 0.0155}), {0.075, 0.004, 0.005}, d.sk);
      if (d.worn >= 2) for (const auto& [x, y, r] : List<V3>{{0.09, -0.52, 0.5}, {0.11, -0.44, -0.3}, {-0.06, -0.56, 0.9}}) box(d.m("main"), xf({x, y, 0.0062}, {0, 0, r}), {0.05, 0.003, 0.001}, d.sk);
      // the neck in the fist, the fingerboard with its frets on to the sound hole, and the head
      rod(d.m("main"), d.sk, 0.0145 * d.hand, -0.16, 0.13, {.z = -0.004, .flat = 0.8});
      box(d.m("main"), xf({0, -0.15, -0.03}), {0.04, 0.04, 0.06}, d.sk);
      box(d.m("trim"), xf({0, -0.06, 0.0085}), {0.046, 0.39, 0.006}, d.sk);
      for (int i = 0; i < 12; i++) box(d.m("metal"), xf({0, 0.125 - 0.38 * (1 - pow(0.5, (i + 1) / 12.0)) * 2, 0.012}), {0.046, 0.0022, 0.002}, d.sk);
      box(d.m("top"), xf({0, 0.133, 0.011}), {0.046, 0.005, 0.008}, d.sk);
      cut(d.m("main"), d.sk, {{-0.024, 0.13}, {0.024, 0.13}, {0.034, 0.16}, {0.032, 0.27}, {0.012, 0.285}, {-0.012, 0.285}, {-0.032, 0.27}, {-0.034, 0.16}}, 0.016, {.z = -0.008, .m = Mat4().makeRotationX(-0.16).setPosition(0, 0.002, 0.02)});
      for (int i = 0; i < 6; i++) {
        const double s = i < 3 ? 1 : -1, y = 0.175 + 0.038 * (i % 3);
        cyl(d.m("metal"), xf({s * 0.042, y, -0.012 - 0.16 * (y - 0.13)}, {0, 0, 90 * DEG}), 0.006, 0.004, 0.022, d.sk, 6);
      }
      strings(d.m("string"), d.sk, 6, 0.133, -0.497, 0.036, 0.056, 0.016, 0.019, d.worn >= 3 ? 1 : -1);
    },
  });

  reg({
    .id = "fiddlebow",
    .label = "Fiddle bow",
    .about = "The bow of a fiddle: a thin stick 66 cm long with the fist on its frog, the stick 60 cm out past the thumb (+Y) to a small head, and a ribbon of hair 1.6 cm off it to the palm side (+X), which is what lies on the strings. `Fiddle`.",
    .kind = "tool",
    .filed = filed("renaissance-modern"),
    .channels = {{"main", {.label = "Stick", .color = "#5a2f1c", .kind = "plastic"}}, {"trim", {.label = "Frog & head", .color = "#1e1814", .kind = "plastic"}}, {"hair", {.label = "Hair", .color = "#e6dfc8", .kind = "cloth"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double H = FIDDLE.hair;
      // (the stick bows towards its hair in the middle)
      List<Vec3> stick;
      for (int i = 0; i < 7; i++) stick.emplace_back(0.006 * sin((i / 6.0) * PI), -0.06 + 0.66 * (i / 6.0), 0);
      sweep(d.m("main"), stick, [](double f) { return 0.0048 - 0.0014 * f; }, d.sk, {.cols = 6, .caps = true});
      box(d.m("trim"), xf({H / 2, -0.005, 0}), {H + 0.004, 0.05, 0.013}, d.sk);
      box(d.m("trim"), xf({H / 2, 0.598, 0}), {H + 0.004, 0.02, 0.01}, d.sk);
      box(d.m("hair"), xf({H, 0.297, 0}), {0.0022, d.worn >= 3 ? 0.58 : 0.59, d.worn >= 3 ? 0.006 : 0.01}, d.sk);
    },
  });

  reg({
    .id = "whistle",
    .label = "Whistle",
    .about = "A pea whistle of plated brass on a cord: its barrel in the fist, the window on top, the flat mouthpiece 5 cm out past the thumb, the cord in a loop under the hand (a short frayed end on a torn one). `BlowWhistle`.",
    .kind = "tool",
    .filed = filed("steam-modern wasteland"),
    .channels = {{"main", {.label = "Whistle", .color = "#c9ced3", .kind = "metal"}}, {"dark", {.label = "Window", .color = "#17130f", .kind = "plastic"}}, {"trim", {.label = "Cord", .color = "#b8402e", .kind = "straw"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      // the barrel lies across the fist under the forefinger, the mouthpiece runs from it out past the thumb
      cyl(d.m("main"), xf({0, 0.006, 0.006}, {0, 0, 90 * DEG}), 0.0125, 0.0125, 0.02, d.sk, 10);
      box(d.m("main"), xf({0, 0.031, 0.012}), {0.017, WHISTLE - 0.006, 0.0085}, d.sk);
      box(d.m("dark"), xf({0, 0.021, 0.0166}), {0.011, 0.007, 0.002}, d.sk);
      box(d.m("dark"), xf({0, WHISTLE + 0.0086, 0.012}), {0.012, 0.0012, 0.004}, d.sk);
      // a ring under the barrel and the cord through it
      cyl(d.m("main"), xf({0, -0.009, 0.004}, {90 * DEG, 0, 0}), 0.005, 0.005, 0.003, d.sk, 6);
      const int n = d.worn >= 3 ? 4 : 14;
      List<Vec3> cord;
      for (int i = 0; i < n; i++) {
        const double a = (i / 14.0) * TAU;
        cord.emplace_back(0.05 * sin(a), -0.012 - 0.085 * (1 - cos(a)), 0.004 + 0.01 * sin(a * 2));
      }
      sweep(d.m("trim"), cord, 0.0022, d.sk, {.closed = d.worn < 3, .cols = 4});
    },
  });

  reg({
    .id = "tobaccopipe",
    .label = "Tobacco pipe",
    .about = "A briar pipe to smoke, 22 cm long: the fist on its stem, the bowl under the little finger and open to the knuckles (+Z) with an ember in it, the stem out past the thumb to a dark mouthpiece 12.5 cm away (cold, and its rim chipped, when old). `Smoke`.",
    .kind = "token",
    .filed = filed("sail-modern"),
    .channels = {{"main", {.label = "Bowl & stem", .color = "#6a3a22", .kind = "plastic"}}, {"trim", {.label = "Mouthpiece", .color = "#17130f", .kind = "plastic"}}, {"glow", {.label = "Ember", .color = "#ff8a3a", .kind = "glass"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const Mat4 up = xf({0, -0.07, 0}, {90 * DEG, 0, 0}, {1.3, 1.3, 1.3});
      const double rim = d.worn >= 3 ? 0.019 : 0.024;
      lathe(d.m("main"), {{0, -0.022}, {0.014, -0.02}, {0.019, -0.005}, {0.019, rim - 0.004}, {0.016, rim}, {0.013, rim - 0.002}, {0.012, 0.008}, {0, 0.006}}, up, d.sk, {.cols = 12});
      if (d.worn < 3) lathe(d.m("glow"), {{0, 0.0145}, {0.0125, 0.0125}}, up, d.sk, {.cols = 10});
      sweep(d.m("main"), yz({{-0.055, -0.016}, {0, -0.004}, {0.09, 0}}), [](double f) { return 0.0062 - 0.002 * f; }, d.sk, {.cols = 6});
      rod(d.m("trim"), d.sk, 0.0042, 0.086, TOBACCOPIPE, {.segs = 6, .flat = 0.7});
    },
  });

  reg({
    .id = "baton",
    .label = "Conductor's baton",
    .about = "A conductor's baton: a thin white stick with a cork grip in the fist, its tip 32 cm out past the thumb (bent when old). `Conduct`.",
    .kind = "tool",
    .filed = filed("steam-modern"),
    .channels = {{"main", {.label = "Stick", .color = "#efeadc", .kind = "plastic"}}, {"grip", {.label = "Cork grip", .color = "#b98b5a", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double bend = d.worn >= 3 ? 0.02 : 0;
      List<Vec3> stick;
      for (double y : {0.02, 0.12, 0.22, 0.32}) stick.emplace_back(0, y, bend * pow(stick.size() / 3.0, 2));
      sweep(d.m("main"), stick, [](double f) { return 0.0048 - 0.0022 * f; }, d.sk, {.cols = 6, .caps = true});
      lathe(d.m("grip"), {{0, -0.045}, {0.011 * d.hand, -0.036}, {0.0125 * d.hand, -0.01}, {0.009 * d.hand, 0.02}, {0.0045, 0.034}, {0, 0.036}}, FLAT, d.sk, {.cols = 8});
    },
  });

  reg({
    .id = "prayerbeads",
    .label = "Prayer beads",
    .about = "A string of prayer beads over the fingers of the fist: a loop of wooden beads that hangs to +Z, 23 cm from the fist to a larger bead and a tassel under it (a few beads gone from a worn string, the tassel from a torn one). `TellBeads`.",
    .kind = "tool",
    .filed = filed("ancient medieval-modern wasteland"),
    .channels = {{"main", {.label = "Beads", .color = "#6e4a2a", .kind = "plastic"}}, {"trim", {.label = "Great bead", .color = "#b08d4a", .kind = "metal"}}, {"cord", {.label = "Cord & tassel", .color = "#8a2f2a", .kind = "cloth"}}},
    .grip = "handle",
    .hangs = true,
    .build = [](const PropDraw& d) {
      // a loop in the plane of the fist's own axis, hanging from the fingers
      const int N = 26;
      List<Vec3> loop;
      for (int i = 0; i < N; i++) loop.emplace_back(0, 0.05 * sin((double(i) / N) * TAU), 0.115 - 0.115 * cos((double(i) / N) * TAU));
      sweep(d.m("cord"), loop, 0.0016, d.sk, {.closed = true, .cols = 4});
      for (int i = 2; i < N - 1; i++) {
        if (i == N / 2 || (d.worn >= 2 && (i == 6 || i == 7 || i == 19))) continue;
        ball(d.m("main"), xf({0, loop[i].y, loop[i].z}, {0, 0, 0}, 0.0068), d.sk, {.rows = 4, .cols = 6});
      }
      ball(d.m("trim"), xf({0, 0, 0.236}, {0, 0, 0}, {0.0105, 0.0105, 0.012}), d.sk, {.rows = 5, .cols = 8});
      if (d.worn < 3) lathe(d.m("cord"), {{0.0035, 0}, {0.007, 0.012}, {0.011, 0.06}, {0, 0.062}}, xf({0, 0, 0.246}, {90 * DEG, 0, 0}), d.sk, {.cols = 7});
    },
  });

  // ---- small finds: what is in the chest, the nest, the grave and the machine ----

  reg({
    .id = "gem",
    .label = "Gem",
    .about = "A cut jewel the size of a small egg, held round in the fingers as the `apple` is: a flat table, a crown of facets, a girdle and a point (a corner chipped off an old one). `Give`, `Take`.",
    .kind = "token",
    .channels = {{"main", {.label = "Stone", .color = "#c23a4a", .kind = "glass", .opacity = 0.86}}, {"glow", {.label = "Fire in it", .color = "#ff9aa8", .kind = "glow"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 at = xf({0.016, 0, 0.034}, {0, 0, -90 * DEG}, {1.5, 1.5, 1.5});
      lathe(d.m("main"), {{0, -0.028}, {0.024, 0.003}, {0.024, 0.007}, {0.015, 0.018}, {0, 0.018}}, at, d.sk, {.cols = 6, .warp = [&](Vec3& q) { if (d.worn >= 3 && q.x > 0.012 && q.y > 0) q.x = 0.012; }});
      // the light caught in the middle of it
      ball(d.m("glow"), at * xf({0, 0.002, 0}, {0, 0, 0}, {0.006, 0.006, 0.006}), d.sk, {.rows = 3, .cols = 5});
    },
  });

  reg({
    .id = "egg",
    .label = "Egg",
    .about = "A big speckled egg, 7 cm, held round in the fingers with its blunt end to the palm: from a nest, a coop or something that will want it back (cracked across when old). `Give`, `Take`, `Throw`.",
    .kind = "food",
    .channels = {{"main", {.label = "Shell", .color = "#e6dcc4", .kind = "plastic"}}, {"trim", {.label = "Speckles & crack", .color = "#7a5a3c", .kind = "plastic"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 at = xf({0.012, 0, 0.03}, {0, 0, -90 * DEG});
      lathe(d.m("main"), {{0, -0.031}, {0.014, -0.027}, {0.024, -0.014}, {0.026, 0}, {0.022, 0.016}, {0.013, 0.03}, {0, 0.036}}, at, d.sk, {.cols = 10});
      for (const auto& [a, y, r] : List<V3>{{0.4, 0.012, 0.0042}, {1.9, -0.006, 0.005}, {3.1, 0.018, 0.0036}, {4.2, -0.014, 0.0044}, {5.3, 0.004, 0.0038}, {2.6, -0.02, 0.003}}) {
        const double R = 0.0262 * sqrt(max(0.1, 1 - pow((y - 0.002) / 0.034, 2))) - 0.0012;
        ball(d.m("trim"), at * xf({R * cos(a), y, R * sin(a)}, {0, 0, 0}, {r, r, r}), d.sk, {.rows = 3, .cols = 5});
      }
      if (d.worn >= 3) {
        List<Vec3> crack;
        for (const auto& [a, y] : Line{{0.2, 0.02}, {0.6, 0.008}, {0.9, 0.014}, {1.3, 0.002}, {1.7, 0.01}}) crack.push_back(Vec3(0.0262 * cos(a), y, 0.0262 * sin(a)).applyMatrix4(at));
        sweep(d.m("trim"), crack, 0.0012, d.sk, {.cols = 3});
      }
    },
  });

  reg({
    .id = "bone",
    .label = "Bone",
    .about = "A long bone 24 cm from knob to knob, lying across the open hand: for a dog, a shaman, a stew, or the one who digs where he should not (one knob broken off an old one). `Give`, `Take`, `Throw`.",
    .kind = "token",
    .channels = {{"main", {.label = "Bone", .color = "#e3dac2", .kind = "plastic"}}, {"trim", {.label = "Joint lines & marrow", .color = "#8a6a52", .kind = "plastic"}}},
    .grip = "item",
    .wide = true,
    .build = [](const PropDraw& d) {
      const Mat4 at = xf({0.006, 0, 0.026});
      lathe(d.m("main"), {{0, -0.1}, {0.011, -0.1}, {0.008, -0.06}, {0.0075, 0}, {0.008, 0.06}, {0.011, 0.1}, {0, 0.1}}, at, d.sk, {.cols = 8});
      for (int s : {-1, 1}) {
        if (d.worn >= 3 && s > 0) continue;
        for (int side : {-1, 1}) ball(d.m("main"), at * xf({side * 0.008, s * 0.108, 0}, {0, 0, 0}, {0.012, 0.014, 0.012}), d.sk, {.rows = 5, .cols = 8});
      }
      // a dark line where each end was joined on, and the marrow where one has broken off
      for (int s : {-1, 1}) lathe(d.m("trim"), {{0.0088, s * 0.074 - 0.003}, {0.0112, s * 0.074}, {0.0088, s * 0.074 + 0.003}}, at, d.sk, {.cols = 8});
      if (d.worn >= 3) cyl(d.m("trim"), at * xf({0, 0.1005, 0}), 0.007, 0.007, 0.002, d.sk, 8);
    },
  });

  reg({
    .id = "powercell",
    .label = "Power cell",
    .about = "A power cell as long as a hand and as thick as a wrist, lying across the open palm: a ribbed casing between two metal caps, a contact stud on one and a strip of light down its side that says what is left in it (dark on a spent one). `Give`, `Take`.",
    .kind = "device",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Casing", .color = "#2f3a44", .kind = "plastic"}}, {"trim", {.label = "Caps & stud", .color = "#b9bdc4", .kind = "metal"}}, {"glow", {.label = "Charge", .color = "#7dffb0", .kind = "glow"}}, {"warn", {.label = "Band", .color = "#e0a020", .kind = "plastic"}}},
    .grip = "item",
    .wide = true,
    .build = [](const PropDraw& d) {
      const Mat4 at = xf({0.004, 0, 0.034});
      const double R = 0.024, H = 0.058;
      lathe(d.m("main"), {{0, -H}, {R, -H}, {R, H}, {0, H}}, at, d.sk, {.cols = 12});
      for (double y : {-0.026, 0.0, 0.026}) lathe(d.m("main"), {{R, y - 0.006}, {R + 0.0022, y - 0.004}, {R + 0.0022, y + 0.004}, {R, y + 0.006}}, at, d.sk, {.cols = 12});
      for (int s : {-1, 1}) lathe(d.m("trim"), {{0, s * (H + 0.006)}, {R - 0.004, s * (H + 0.006)}, {R + 0.0015, s * (H + 0.001)}, {R + 0.0015, s * (H - 0.008)}, {R, s * (H - 0.01)}}, at, d.sk, {.cols = 12, .flip = s > 0});
      cyl(d.m("trim"), at * xf({0, H + 0.011, 0}), 0.008, 0.008, 0.01, d.sk, 8);
      lathe(d.m("warn"), {{R + 0.0005, -0.044}, {R + 0.0012, -0.042}, {R + 0.0012, -0.036}, {R + 0.0005, -0.034}}, at, d.sk, {.cols = 12});
      // the strip faces up off the palm (+Z); three of its four bars are lit on one that has been used
      const int lit = d.worn >= 3 ? 0 : d.worn >= 2 ? 3 : 4;
      for (int i = 0; i < lit; i++) box(d.m("glow"), at * xf({0, -0.02 + i * 0.016, R + 0.0015}), {0.011, 0.011, 0.003}, d.sk);
    },
  });

  reg({
    .id = "tinderbox",
    .label = "Tinderbox",
    .about = "A round tin 7 cm across on the open hand, its lid on, a ring to lift it by and a dent or two: char cloth, a flint and a steel inside, and a fire wherever its owner stops (the lid gone from an old one, and the tinder showing). `Give`, `Take`.",
    .kind = "tool",
    .filed = filed("ancient medieval-steam wasteland"),
    .channels = {{"main", {.label = "Tin", .color = "#8a8f94", .kind = "metal"}}, {"trim", {.label = "Lid ring & rim", .color = "#b08d45", .kind = "metal"}}, {"tinder", {.label = "Tinder", .color = "#2a2420", .kind = "felt"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const Mat4 lie = onPalm() * xf({0, 0, 0}, {90 * DEG, 0, 0});
      const double R = 0.035;
      lathe(d.m("main"), {{0, 0}, {R - 0.002, 0}, {R, 0.002}, {R, 0.022}, {R - 0.0025, 0.022}, {R - 0.0025, 0.004}, {0, 0.004}}, lie, d.sk, {.cols = 16});
      lathe(d.m("trim"), {{R - 0.003, 0.02}, {R + 0.0012, 0.02}, {R + 0.0012, 0.024}, {R - 0.003, 0.024}}, lie, d.sk, {.cols = 16});
      // a corner of char cloth caught under the lid; all of it, where the lid has gone
      if (d.worn >= 3) {
        cyl(d.m("tinder"), lie * xf({0, 0.014, 0}), R - 0.003, R - 0.003, 0.012, d.sk, 12);
        return;
      }
      ball(d.m("tinder"), lie * xf({R + 0.002, 0.019, 0.006}, {0, 0, 0}, {0.006, 0.0035, 0.009}), d.sk, {.rows = 3, .cols = 6});
      lathe(d.m("main"), {{R + 0.0018, 0.019}, {R + 0.0018, 0.03}, {R - 0.004, 0.033}, {0, 0.034}}, lie, d.sk, {.cols = 16});
      List<Vec3> lift;
      for (int i = 0; i < 9; i++) lift.push_back(Vec3(0.011 * cos((i / 8.0) * PI), 0.034 + 0.01 * sin((i / 8.0) * PI), 0).applyMatrix4(lie));
      sweep(d.m("trim"), lift, 0.0017, d.sk, {.cols = 4, .caps = true});
    },
  });
}
}  // namespace fx
