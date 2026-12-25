#include "arms.h"

#include "field.h"

// Arms: what blows are struck and shots are fired with. Each is a generic archetype of its kind.
// (the two-handed ones are held as `Smash` has a haft: both fists together at its end)

namespace fx::props {

void bound(Sink& grip, Sink& wire, const Skin& sk, double r, double y0, double y1, int n) {
  rod(grip, sk, r, y0, y1);
  for (int i = 0; i < n; i++) cyl(wire, xf({0, y0 + ((y1 - y0) * (i + 0.5)) / n, 0}), r + 0.0018, r + 0.0018, 0.005, sk, 8);
}

namespace {
/** An outline up one edge and down the other. */
Line blade(Line edge, const V2& point, const Doubles& ys, const Of<double(double)>& back) {
  edge.push_back(point);
  for (size_t i = ys.size(); i-- > 0;) edge.push_back({back(ys[i]), ys[i]});
  return edge;
}
using Five = std::array<double, 5>;
}  // namespace
}  // namespace fx::props

namespace fx {
void bring_props_arms() {
  using namespace props;

  reg({
    .id = "sword",
    .label = "Sword",
    .about = "A straight one-handed sword with a cross guard: the hilt in the fist, 73 cm of blade out past the thumb, its edges to the grip's +Z and -Z. `Attack`, `Slash`, `Stab`.",
    .kind = "weapon",
    .filed = filed("ancient medieval renaissance wasteland"),
    .channels = {{"blade", {.label = "Blade", .color = "#c3cace", .kind = "metal"}}, {"fuller", {.label = "Fuller", .color = "#7d868c", .kind = "metal"}}, {"hilt", {.label = "Guard & pommel", .color = "#a8873f", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#4a2f22", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0135 * d.hand, nick = d.worn >= 2 ? 0.005 : 0;
      bound(d, "grip", "hilt", r, -0.085, 0.068);
      ball(d.m("hilt"), xf({0, -0.103, 0}, {0, 0, 0}, {0.019, 0.021, 0.025}), d.sk, {.rows = 5, .cols = 8});
      // the cross: a bar along the edges' way, thicker at the middle and knobbed at its ends
      box(d.m("hilt"), xf({0, 0.079, 0}), {0.024, 0.02, 0.07}, d.sk);
      for (int s : {-1, 1}) {
        box(d.m("hilt"), xf({0, 0.079, s * 0.062}), {0.017, 0.015, 0.06}, d.sk);
        ball(d.m("hilt"), xf({0, 0.079, s * 0.094}, {0, 0, 0}, {0.012, 0.012, 0.012}), d.sk, {.rows = 4, .cols = 6});
      }
      // the blade, tapering to its point, a notch in one edge when it has seen work; and the fuller down its middle
      cut(d.m("blade"), d.sk, {{-0.026, 0.089}, {0.026, 0.089}, {0.024, 0.4}, {0.024 - nick, 0.43}, {0.023, 0.46}, {0.019, 0.72}, {0, 0.815}, {-0.019, 0.72}}, 0.0075, {.m = EDGE});
      cut(d.m("fuller"), d.sk, {{-0.0065, 0.089}, {0.0065, 0.089}, {0.0045, 0.56}, {0, 0.6}, {-0.0045, 0.56}}, 0.0095, {.m = EDGE});
    },
  });

  reg({
    .id = "club",
    .label = "Club",
    .about = "A wooden club, thick at its head and bound with two iron bands: 52 cm out past the thumb. What is to hand when there is no sword. `Attack`.",
    .kind = "weapon",
    .channels = {{"main", {.label = "Wood", .color = "#8a6238", .kind = "plastic"}}, {"trim", {.label = "Bands & studs", .color = "#4c5157", .kind = "metal"}}, {"grip", {.label = "Binding", .color = "#3f2c20", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.014 * d.hand;
      const auto R = [&](double y) { return r + 0.03 * pow(max(0.0, (y - 0.06) / 0.46), 1.4); };
      const Doubles ys = {-0.1, -0.02, 0.08, 0.2, 0.32, 0.42, 0.5, 0.525};
      // (a little crooked, as a branch is)
      List<Vec3> branch;
      for (double y : ys) branch.emplace_back(0.006 * sin(y * 9), y, 0.01 * sin(y * 6));
      sweep(d.m("main"), branch, [&](double f) { return R(ys[0] + f * (ys.back() - ys[0])) * (f > 0.96 ? 0.8 : 1); }, d.sk, {.cols = 8, .caps = true});
      bound(d, "grip", "grip", r + 0.0012, -0.085, 0.06, 5);
      ball(d.m("main"), xf({0, -0.105, 0}, {0, 0, 0}, {r * 1.35, r, r * 1.35}), d.sk, {.rows = 4, .cols = 8});
      for (double y : {0.33, 0.46}) {
        collar(d.m("trim"), d.sk, R(y) + 0.003, y, 0.022);
        if (d.worn < 3 || y < 0.4) for (int k = 0; k < 4; k++) ball(d.m("trim"), xf({(R(y) + 0.004) * cos(k * 90 * DEG + y * 9), y, (R(y) + 0.004) * sin(k * 90 * DEG + y * 9) * 1.1}, {0, 0, 0}, 0.0075), d.sk, {.rows = 3, .cols = 5});
      }
    },
  });

  reg({
    .id = "maul",
    .label = "Maul",
    .about = "A two-handed war maul: a long haft with an iron-bound block of a head 82 cm out past the thumb, its faces to the grip's +Z and -Z. The other hand is on the haft beside the fist. `Smash`.",
    .kind = "weapon",
    .filed = filed("medieval renaissance wasteland"),
    .channels = {{"handle", {.label = "Haft", .color = "#8a6238", .kind = "plastic"}}, {"head", {.label = "Head", .color = "#565b61", .kind = "metal"}}, {"trim", {.label = "Bands & faces", .color = "#9aa1a6", .kind = "metal"}}, {"grip", {.label = "Binding", .color = "#3f2c20", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0165 * d.hand;
      haft(d.m("handle"), d.sk, r, -0.13, 0.9, {.swell = 1.2});
      bound(d, "grip", "grip", r * 1.04, -0.1, 0.17, 8);
      // the head: a block with chamfered ends, a band either side of the eye, a bright face at each end
      box(d.m("head"), xf({0, 0.82, 0}), {0.11, 0.13, 0.2}, d.sk);
      for (int s : {-1, 1}) {
        box(d.m("trim"), xf({0, 0.82, s * 0.055}), {0.118, 0.138, 0.022}, d.sk);
        box(d.m("trim"), xf({0, 0.82, s * 0.11}, {0, 0, d.worn >= 2 && s > 0 ? 4 * DEG : 0}), {0.095, 0.115, 0.03}, d.sk);
      }
      collar(d.m("trim"), d.sk, r + 0.004, 0.745, 0.02);
      ball(d.m("trim"), xf({0, 0.895, 0}, {0, 0, 0}, {0.02, 0.014, 0.022}), d.sk, {.rows = 4, .cols = 8});
    },
  });

  reg({
    .id = "pistol",
    .label = "Pistol",
    .about = "A self-loading pistol: the grip in the fist, the slide over it with its muzzle 16 cm ahead of the knuckles (+Z), sights on top. The other hand closes over the fist. `AimPistol`, `FirePistol`.",
    .kind = "weapon",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Slide", .color = "#2f3237", .kind = "metal"}}, {"frame", {.label = "Frame", .color = "#3d4148", .kind = "metal"}}, {"grip", {.label = "Grip plates", .color = "#5a3d28", .kind = "plastic"}}},
    .grip = "handle",
    .thick = FistGirth(0.029, 0.042),
    .build = [](const PropDraw& d) {
      const double k = d.hand;
      // the grip, raked back a little, with a plate either side; the frame along under the slide, a guard round the trigger
      box(d.m("frame"), xf({0, -0.012, -0.004}, {-12 * DEG, 0, 0}), {0.024 * k, 0.108, 0.036}, d.sk);
      for (int s : {-1, 1}) box(d.m("grip"), xf({s * 0.0125 * k, -0.016, -0.005}, {-12 * DEG, 0, 0}), {0.004, 0.08, 0.029}, d.sk);
      box(d.m("frame"), xf({0, 0.04, 0.062}), {0.024, 0.018, 0.165}, d.sk);
      sweep(d.m("frame"), yz({{0.03, 0.03}, {0.006, 0.038}, {0, 0.06}, {0.012, 0.08}, {0.032, 0.084}}), Girth(0.006, 0.0028), d.sk, {.cols = 4, .up = Vec3(1, 0, 0)});
      box(d.m("main"), xf({0, 0.02, 0.05}, {-20 * DEG, 0, 0}), {0.006, 0.02, 0.006}, d.sk);
      // the slide, with its grooves at the back, an ejection port and the sights
      box(d.m("main"), xf({0, 0.064, 0.058}), {0.027, 0.03, 0.2}, d.sk);
      for (int i = 0; i < 4; i++) box(d.m("frame"), xf({0, 0.064, -0.03 + i * 0.009}), {0.029, 0.022, 0.0035}, d.sk);
      box(d.m("frame"), xf({-0.0125, 0.07, 0.07}), {0.004, 0.012, 0.036}, d.sk);
      box(d.m("frame"), xf({0, 0.082, -0.03}), {0.016, 0.007, 0.01}, d.sk);
      box(d.m("frame"), xf({0, 0.082, 0.146}), {0.005, 0.007, 0.008}, d.sk);
      cyl(d.m("frame"), xf({0, 0.066, 0.158}, {90 * DEG, 0, 0}), 0.0078, 0.0078, 0.012, d.sk, 8);
      // the hammer, and the foot of the magazine under the grip
      box(d.m("main"), xf({0, 0.062, -0.046}, {25 * DEG, 0, 0}), {0.008, 0.016, 0.009}, d.sk);
      box(d.m("main"), xf({0, -0.07, -0.016}, {-12 * DEG, 0, 0}), {0.026 * k, 0.008, 0.04}, d.sk);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"muzzle", PISTOL.muzzle}}; },
  });

  reg({
    .id = "rifle",
    .label = "Rifle",
    .about = "A self-loading rifle with a box magazine and a wooden stock: the pistol grip in the fist, the stock back to the shoulder (-Z), the muzzle 74 cm ahead of the knuckles; the other hand under the fore-end. `AimRifle`, `FireRifle`, `Reload`.",
    .kind = "weapon",
    .filed = filed("modern wasteland"),
    .channels = {{"main", {.label = "Action & barrel", .color = "#2f3237", .kind = "metal"}}, {"wood", {.label = "Stock & fore-end", .color = "#7a5230", .kind = "plastic"}}, {"trim", {.label = "Magazine & sights", .color = "#4a4f56", .kind = "metal"}}},
    .grip = "handle",
    .thick = FistGirth(0.027, 0.04),
    .build = [](const PropDraw& d) {
      // the grip in the fist, raked; the receiver over it, the barrel out of it with a gas tube above and a sight at the muzzle
      box(d.m("wood"), xf({0, -0.014, -0.004}, {-16 * DEG, 0, 0}), {0.027 * d.hand, 0.1, 0.038}, d.sk);
      box(d.m("main"), xf({0, 0.062, 0.1}), {0.038, 0.058, 0.36}, d.sk);
      box(d.m("trim"), xf({0, 0.096, 0.02}), {0.03, 0.012, 0.15}, d.sk);
      cyl(d.m("main"), xf({0, 0.07, 0.51}, {90 * DEG, 0, 0}), 0.0095, 0.0105, 0.46, d.sk, 8);
      cyl(d.m("main"), xf({0, 0.093, 0.41}, {90 * DEG, 0, 0}), 0.006, 0.006, 0.24, d.sk, 6);
      cyl(d.m("trim"), xf({0, 0.07, 0.725}, {90 * DEG, 0, 0}), 0.0135, 0.0135, 0.045, d.sk, 8);
      box(d.m("trim"), xf({0, 0.096, 0.665}), {0.008, 0.034, 0.012}, d.sk);
      box(d.m("trim"), xf({0, 0.103, -0.035}), {0.02, 0.016, 0.014}, d.sk);
      // the fore-end the other hand has, with its vents
      box(d.m("wood"), xf({0, 0.058, 0.39}), {0.044, 0.05, 0.2}, d.sk);
      for (int i = 0; i < 3; i++) box(d.m("main"), xf({0, 0.07, 0.335 + i * 0.05}), {0.047, 0.01, 0.028}, d.sk);
      // the magazine, curved forward, ahead of the trigger guard
      sweep(d.m("trim"), yz({{0.035, 0.2}, {-0.03, 0.208}, {-0.09, 0.232}, {-0.125, 0.255}}), Girth(0.012, 0.03), d.sk, {.cols = 4, .caps = true, .up = Vec3(1, 0, 0)});
      sweep(d.m("trim"), yz({{0.034, 0.04}, {0.004, 0.05}, {0, 0.08}, {0.014, 0.108}, {0.034, 0.112}}), Girth(0.007, 0.003), d.sk, {.cols = 4, .up = Vec3(1, 0, 0)});
      // the stock, down a little from the line of the barrel to the shoulder, with a butt plate; a worn one is taped
      cut(d.m("wood"), d.sk, {{-0.08, 0.035}, {-0.08, 0.088}, {-0.2, 0.082}, {-0.335, 0.074}, {-0.335, -0.035}, {-0.3, -0.04}, {-0.17, 0.012}}, 0.034, {.m = EDGE});
      box(d.m("main"), xf({0, 0.02, -0.34}), {0.038, 0.118, 0.012}, d.sk);
      if (d.worn >= 2) box(d.m("trim"), xf({0, 0.045, -0.2}), {0.037, 0.082, 0.04}, d.sk);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"muzzle", RIFLE.muzzle}, {"fore", RIFLE.fore}}; },
  });

  reg({
    .id = "hatchet",
    .label = "Hatchet",
    .about = "A one-handed axe with a bearded head 30 cm out past the thumb, its edge to the grip's +Z: a tool at the woodpile and a weapon in a fight. `Attack` (preferred).",
    .kind = "weapon",
    .channels = {{"handle", {.label = "Haft", .color = "#a9783f", .kind = "plastic"}}, {"head", {.label = "Head", .color = "#4c5157", .kind = "metal"}}, {"edge", {.label = "Edge", .color = "#c9d0d4", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      haft(d.m("handle"), d.sk, 0.0138 * d.hand, -0.1, 0.36, {.bow = 0.008});
      cut(d.m("head"), d.sk, {{-0.03, 0.285}, {-0.03, 0.335}, {0.018, 0.338}, {0.06, 0.352}, {0.082, 0.36}, {0.082, 0.23}, {0.06, 0.262}, {0.018, 0.285}}, 0.028, {.m = EDGE});
      cut(d.m("edge"), d.sk, {{0.08, 0.362}, {0.098, 0.352}, {0.106, 0.31}, {0.106 - (d.worn >= 2 ? 0.005 : 0), 0.285}, {0.103, 0.255}, {0.092, 0.226}, {0.08, 0.224}}, 0.01, {.m = EDGE});
    },
  });

  reg({
    .id = "mace",
    .label = "Mace",
    .about = "A flanged mace: an iron head of six flanges 46 cm out past the thumb on a banded wooden haft, a lanyard ring at its butt. `Attack` (preferred).",
    .kind = "weapon",
    .filed = filed("ancient medieval renaissance"),
    .channels = {{"handle", {.label = "Haft", .color = "#6e4a2a", .kind = "plastic"}}, {"head", {.label = "Head", .color = "#565b61", .kind = "metal"}}, {"trim", {.label = "Bands", .color = "#9aa1a6", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#3f2c20", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0135 * d.hand;
      rod(d.m("handle"), d.sk, r * 0.92, 0.06, 0.42);
      bound(d, "grip", "trim", r, -0.09, 0.065, 3);
      ball(d.m("trim"), xf({0, -0.1, 0}, {0, 0, 0}, {0.018, 0.012, 0.018}), d.sk, {.rows = 4, .cols = 8});
      for (double y : {0.2, 0.39}) collar(d.m("trim"), d.sk, r + 0.003, y, 0.018);
      // the head: a core, six flanges standing out of it (one bent on a mace that has done its work), a spike on top
      cyl(d.m("head"), xf({0, 0.47, 0}), 0.02, 0.022, 0.11, d.sk, 8);
      for (int k = 0; k < 6; k++) cut(d.m("head"), d.sk, {{0.012, 0.415}, {0.04, 0.44}, {0.052, 0.475}, {0.04, 0.51}, {0.012, 0.525}}, 0.008, {.m = xf({0, 0, 0}, {0, k * 60 * DEG + (d.worn >= 2 && k == 2 ? 0.25 : 0), 0})});
      cyl(d.m("trim"), xf({0, 0.545, 0}), 0.002, 0.011, 0.04, d.sk, 6);
    },
  });

  reg({
    .id = "truncheon",
    .label = "Truncheon",
    .about = "A turned wooden truncheon of 42 cm with a ribbed grip and a wrist cord. `Attack` (preferred).",
    .kind = "weapon",
    .filed = filed("steam-modern wasteland"),
    .channels = {{"main", {.label = "Stick", .color = "#3a2a22", .kind = "plastic"}}, {"grip", {.label = "Grip & cord", .color = "#1f1814", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0135 * d.hand;
      sweep(d.m("main"), yz({{-0.1, 0}, {-0.05, 0}, {0.08, 0}, {0.2, 0}, {0.3, 0}, {0.335, 0}}), [&](double f) { return r * (f < 0.5 ? 1 : 1 + 0.5 * (f - 0.5)) * (f > 0.97 ? 0.7 : 1); }, d.sk, {.cols = 8, .caps = true});
      bound(d, "grip", "grip", r + 0.001, -0.085, 0.06, 6);
      collar(d.m("grip"), d.sk, r + 0.006, 0.07, 0.012);
      sweep(d.m("grip"), {Vec3(0, -0.095, 0), Vec3(0.02, -0.14, 0.01), Vec3(0, -0.19, 0.02), Vec3(-0.02, -0.14, 0.01), Vec3(0, -0.095, 0)}, 0.0022, d.sk, {.cols = 4});
    },
  });

  reg({
    .id = "dagger",
    .label = "Dagger",
    .about = "A double-edged dagger with a short cross: 24 cm of blade out past the thumb, its edges to the grip's +Z and -Z. `Stab`, `Slash`, `Attack` (preferred).",
    .kind = "weapon",
    .filed = filed("ancient medieval-sail wasteland"),
    .channels = {{"blade", {.label = "Blade", .color = "#c3cace", .kind = "metal"}}, {"hilt", {.label = "Guard & pommel", .color = "#8d9399", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#3f2c20", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0125 * d.hand;
      bound(d, "grip", "hilt", r, -0.07, 0.058, 3);
      ball(d.m("hilt"), xf({0, -0.083, 0}, {0, 0, 0}, {0.015, 0.014, 0.019}), d.sk, {.rows = 4, .cols = 8});
      box(d.m("hilt"), xf({0, 0.066, 0}), {0.02, 0.014, 0.085}, d.sk);
      cut(d.m("blade"), d.sk, {{-0.019, 0.073}, {0.019, 0.073}, {0.016, 0.22}, {d.worn >= 3 ? 0.008 : 0, d.worn >= 3 ? 0.275 : 0.31}, {-0.016, 0.22}}, 0.0065, {.m = EDGE});
      cut(d.m("hilt"), d.sk, {{-0.004, 0.073}, {0.004, 0.073}, {0.002, 0.24}, {-0.002, 0.24}}, 0.0085, {.m = EDGE});
    },
  });

  reg({
    .id = "sabre",
    .label = "Sabre",
    .about = "A curved single-edged sabre with a knuckle bow: 78 cm of blade out past the thumb, its edge to the grip's +Z, its point swept back. `Slash`, `Attack`, `Stab` (preferred).",
    .kind = "weapon",
    .filed = filed("sail-machine"),
    .channels = {{"blade", {.label = "Blade", .color = "#c3cace", .kind = "metal"}}, {"hilt", {.label = "Guard", .color = "#b79a54", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#241a15", .kind = "leather"}}},
    .grip = "handle",
    .thick = 0.03,
    .build = [](const PropDraw& d) {
      const double r = 0.013 * d.hand;
      const auto back = [](double y) { return -0.012 - 0.07 * pow((y - 0.09) / 0.78, 2); };
      bound(d, "grip", "hilt", r, -0.08, 0.07, 5);
      // the bow, from the cross round the knuckles to the pommel
      sweep(d.m("hilt"), yz({{0.078, -0.03}, {0.08, 0.03}, {0.06, 0.052}, {-0.03, 0.055}, {-0.075, 0.035}, {-0.092, 0.006}}), Girth(0.008, 0.004), d.sk, {.cols = 4, .up = Vec3(1, 0, 0)});
      ball(d.m("hilt"), xf({0, -0.092, -0.002}, {0, 0, 0}, {0.016, 0.014, 0.02}), d.sk, {.rows = 4, .cols = 8});
      // the blade: back and edge both curve away from the edge's side, to a point on the back
      const Doubles ys = {0.085, 0.25, 0.42, 0.58, 0.72, 0.8};
      Line edge;
      for (int i = 0; i < 6; i++) edge.push_back({back(ys[i]) + 0.034 - 0.006 * (i / 5.0) - (d.worn >= 2 && i == 2 ? 0.004 : 0), ys[i]});
      cut(d.m("blade"), d.sk, blade(edge, {back(0.87), 0.87}, ys, back), 0.0065, {.m = EDGE});
    },
  });

  reg({
    .id = "machete",
    .label = "Machete",
    .about = "A broad machete, heavy towards its tip: 47 cm of blade out past the thumb, its edge to the grip's +Z. For brush, and for a fight. `Slash`, `Attack` (preferred).",
    .kind = "weapon",
    .filed = filed("modern wasteland"),
    .channels = {{"blade", {.label = "Blade", .color = "#8d9399", .kind = "metal"}}, {"edge", {.label = "Edge", .color = "#c9d0d4", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#2b2e33", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.013 * d.hand;
      box(d.m("grip"), xf({0, -0.012, 0.002}), {0.024 * d.hand, 0.15, 0.034}, d.sk);
      for (double y : {-0.06, -0.01, 0.04}) cyl(d.m("edge"), xf({0, y, 0.002}, {0, 0, 90 * DEG}), 0.0045, 0.0045, 0.027 * d.hand, d.sk, 6);
      box(d.m("grip"), xf({0, -0.092, 0.008}), {r * 2, 0.014, 0.046}, d.sk);
      cut(d.m("blade"), d.sk, {{-0.016, 0.062}, {0.016, 0.062}, {0.024, 0.2}, {0.036, 0.4}, {0.034, 0.5}, {0.006, 0.535}, {-0.02, 0.5}, {-0.018, 0.2}}, 0.005, {.m = EDGE});
      cut(d.m("edge"), d.sk, {{0.016, 0.062}, {0.024, 0.2}, {0.036, 0.4}, {0.034, 0.5}, {0.006, 0.535}, {0.012, 0.495}, {0.026, 0.4 - (d.worn >= 2 ? 0.02 : 0)}, {0.015, 0.2}, {0.009, 0.062}}, 0.0058, {.m = EDGE});
    },
  });

  reg({
    .id = "greatsword",
    .label = "Greatsword",
    .about = "A two-handed sword: a long grip for both fists, a wide cross, 1.05 m of blade out past the thumb with its edges to the grip's +Z and -Z. `GreatSlash`, `Smash` (preferred).",
    .kind = "weapon",
    .filed = filed("medieval renaissance europe"),
    .channels = {{"blade", {.label = "Blade", .color = "#c3cace", .kind = "metal"}}, {"fuller", {.label = "Fuller", .color = "#7d868c", .kind = "metal"}}, {"hilt", {.label = "Guard & pommel", .color = "#8d9399", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#4a2f22", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.014 * d.hand;
      bound(d, "grip", "hilt", r, -0.11, 0.17, 7);
      lathe(d.m("hilt"), {{0, -0.16}, {0.016, -0.156}, {0.026, -0.136}, {0.016, -0.114}, {0, -0.11}}, xf({0, 0, 0}, {0, 0, 0}, {0.8, 1, 1}), d.sk, {.cols = 8});
      box(d.m("hilt"), xf({0, 0.182, 0}), {0.026, 0.022, 0.09}, d.sk);
      for (int s : {-1, 1}) {
        box(d.m("hilt"), xf({0, 0.182 + 0.004, s * 0.095}, {s * -6 * DEG, 0, 0}), {0.018, 0.016, 0.11}, d.sk);
        ball(d.m("hilt"), xf({0, 0.19, s * 0.15}, {0, 0, 0}, 0.013), d.sk, {.rows = 4, .cols = 6});
      }
      cut(d.m("blade"), d.sk, {{-0.03, 0.193}, {0.03, 0.193}, {0.028, 0.7}, {0.028 - (d.worn >= 2 ? 0.006 : 0), 0.74}, {0.027, 0.78}, {0.022, 1.13}, {0, 1.24}, {-0.022, 1.13}}, 0.0085, {.m = EDGE});
      cut(d.m("fuller"), d.sk, {{-0.008, 0.193}, {0.008, 0.193}, {0.005, 0.86}, {0, 0.9}, {-0.005, 0.86}}, 0.0105, {.m = EDGE});
    },
  });

  reg({
    .id = "greataxe",
    .label = "Great axe",
    .about = "A two-handed war axe: one broad crescent blade 78 cm out past the thumb, its edge to the grip's +Z, a spike behind it and langets down the haft. `Smash` (preferred).",
    .kind = "weapon",
    .filed = filed("medieval europe norse | wasteland"),
    .channels = {{"handle", {.label = "Haft", .color = "#6e4a2a", .kind = "plastic"}}, {"head", {.label = "Head", .color = "#565b61", .kind = "metal"}}, {"edge", {.label = "Edge", .color = "#c9d0d4", .kind = "metal"}}, {"grip", {.label = "Binding", .color = "#3f2c20", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.016 * d.hand;
      haft(d.m("handle"), d.sk, r, -0.13, 0.9, {.swell = 1.2});
      bound(d, "grip", "grip", r * 1.04, -0.1, 0.17, 8);
      for (int s : {-1, 1}) box(d.m("head"), xf({s * (r * 0.82 + 0.001), 0.62, 0}), {0.004, 0.2, 0.016}, d.sk);
      cut(d.m("head"), d.sk, {{-0.03, 0.74}, {-0.03, 0.82}, {-0.09, 0.78}, {-0.03, 0.76}, {0.03, 0.75}, {0.1, 0.68}, {0.15, 0.62}, {0.15, 0.94}, {0.1, 0.88}, {0.03, 0.83}}, 0.03, {.m = EDGE});
      cut(d.m("edge"), d.sk, {{0.148, 0.615}, {0.172, 0.66}, {0.186, 0.74}, {0.188 - (d.worn >= 2 ? 0.008 : 0), 0.79}, {0.184, 0.84}, {0.17, 0.905}, {0.148, 0.945}}, 0.011, {.m = EDGE});
      ball(d.m("head"), xf({0, 0.905, 0}, {0, 0, 0}, {0.02, 0.012, 0.022}), d.sk, {.rows = 4, .cols = 8});
    },
  });

  reg({
    .id = "bat",
    .label = "Bat",
    .about = "A turned wooden bat of 80 cm, thick towards its end, with a taped grip and a knob: swung with both hands. `Bat`, `Smash` (preferred), `Attack`.",
    .kind = "weapon",
    .filed = filed("modern wasteland"),
    .channels = {{"main", {.label = "Wood", .color = "#c9a56a", .kind = "plastic"}}, {"grip", {.label = "Tape", .color = "#2b2e33", .kind = "felt"}}, {"trim", {.label = "Ring & nails", .color = "#8d9399", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.013 * d.hand;
      const auto R = [&](double y) { return r + 0.02 * pow(min(1.0, max(0.0, (y - 0.12) / 0.4)), 1.3); };
      sweep(d.m("main"), yz({{-0.1, 0}, {0.0, 0}, {0.14, 0}, {0.3, 0}, {0.45, 0}, {0.6, 0}, {0.675, 0}, {0.7, 0}}), [&](double f) { return R(-0.1 + 0.8 * f) * (f > 0.97 ? 0.75 : 1); }, d.sk, {.cols = 8, .caps = true});
      ball(d.m("main"), xf({0, -0.105, 0}, {0, 0, 0}, {r * 1.5, r * 0.7, r * 1.5}), d.sk, {.rows = 4, .cols = 8});
      bound(d, "grip", "grip", r + 0.001, -0.09, 0.16, 9);
      collar(d.m("trim"), d.sk, R(0.2) + 0.0015, 0.2, 0.012);
      // a bat of the wasteland has nails through its end
      if (d.worn >= 3) for (int k = 0; k < 5; k++) cyl(d.m("trim"), xf({0, 0.5 + 0.035 * k, 0}, {0, k * 1.3, 90 * DEG}), 0.0025, 0.004, 0.11, d.sk, 5);
    },
  });

  reg({
    .id = "spear",
    .label = "Spear",
    .about = "A spear 2.2 m long: an ash shaft held a third of the way up, a leaf blade on a socket 1.5 m out past the thumb, an iron shoe on its butt. `SpearThrust` (preferred), `Stab`.",
    .kind = "weapon",
    .filed = filed("prehistoric ancient medieval renaissance wasteland"),
    .channels = {{"handle", {.label = "Shaft", .color = "#8a6b47", .kind = "plastic"}}, {"blade", {.label = "Blade", .color = "#c3cace", .kind = "metal"}}, {"trim", {.label = "Socket & shoe", .color = "#6f767c", .kind = "metal"}}, {"grip", {.label = "Binding", .color = "#4a2f22", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0125 * d.hand;
      rod(d.m("handle"), d.sk, r, -0.62, 1.2, {.r1 = r * 0.9, .segs = 8});
      bound(d, "grip", "trim", r + 0.0012, -0.08, 0.56, 2);
      cyl(d.m("trim"), xf({0, -0.65, 0}), 0.004, r + 0.002, 0.07, d.sk, 8);
      cyl(d.m("trim"), xf({0, 1.215, 0}), r + 0.003, r * 0.8, 0.09, d.sk, 8);
      collar(d.m("trim"), d.sk, r + 0.004, 1.175, 0.012);
      // the leaf: a rib down its middle, the point a little blunted on one that has seen work
      const double tip = d.worn >= 2 ? 1.49 : 1.51;
      cut(d.m("blade"), d.sk, {{0, tip}, {0.022, 1.42}, {0.03, 1.36}, {0.022, 1.29}, {0.008, 1.255}, {-0.008, 1.255}, {-0.022, 1.29}, {-0.03, 1.36}, {-0.022, 1.42}}, 0.005, {.m = EDGE});
      rod(d.m("blade"), d.sk, 0.005, 1.25, 1.46, {.r1 = 0.0015, .segs = 6});
    },
  });

  reg({
    .id = "hideshield",
    .label = "Hide shield",
    .about = "A tall oval shield of stiff hide, 1 m high and 47 cm across, in the beast's own patches: a stick down its back through two loops, held in the fist, its top standing out over the rim with a tuft of fur (gone from `ragged`), and two rows of lighter strips laced down the middle. `ShieldGuard`, `ShieldBlock`, `ShieldBash`.",
    .kind = "weapon",
    .filed = filed("prehistoric ancient | medieval-steam africa southseas"),
    .channels = {{"main", {.label = "Hide", .color = "#d9cdb4", .kind = "leather"}}, {"paint", {.label = "Patches", .color = "#3f2a1e", .kind = "leather"}}, {"trim", {.label = "Laced strips", .color = "#8a5a38", .kind = "leather"}}, {"handle", {.label = "Stick", .color = "#6b4a2e", .kind = "plastic"}}, {"fur", {.label = "Tuft", .color = "#2a2019", .kind = "fur"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double R = 0.38, SX = 0.62, SY = 1.3, Z = 0.05 * d.hand, r = 0.0125 * d.hand;
      // a round, shallow dish drawn out into an oval, its hollow toward the fist
      const Mat4 at = xf({0, 0, Z}, {90 * DEG, 0, 0}, {SX, 1, SY});
      lathe(d.m("main"), {{0, 0.016}, {R * 0.7, 0.01}, {R, 0}, {R, 0.006}, {R * 0.7, 0.018}, {0, 0.024}}, at, d.sk, {.cols = 22});
      const auto face = [&](double x, double y) { return Z + 0.006 + 0.018 * (1 - min(1.0, pow(x / (R * SX), 2) + pow(y / (R * SY), 2))); };
      // the patches of the hide, as they fell
      for (const auto& [x, y, a, b, t] : List<Five>{{-0.11, 0.2, 0.075, 0.12, 0.4}, {0.12, 0.02, 0.06, 0.1, -0.3}, {-0.1, -0.24, 0.07, 0.09, 0.2}, {0.1, -0.3, 0.045, 0.07, 0.5}, {0.1, 0.3, 0.04, 0.06, -0.5}}) ball(d.m("paint"), xf({x, y, face(x, y) - 0.0025}, {0, 0, t}, {a, b, 0.0045}), d.sk, {.rows = 4, .cols = 10});
      // strips laced through slits either side of the stick
      for (int s : {-1, 1})
        for (int i = 0; i < 11; i++)
          if (d.worn < 3 || (i + (s > 0 ? 1 : 0)) % 3) box(d.m("trim"), xf({s * 0.03, -0.35 + i * 0.07, face(0.03, -0.35 + i * 0.07) + 0.0005}), {0.03, 0.02, 0.004}, d.sk);
      // the stick: through the fist, tied to the hide above and below it
      rod(d.m("handle"), d.sk, r, -0.53, 0.64, {.r1 = r * 0.8, .segs = 8});
      for (double y : {-0.4, 0.4}) sweep(d.m("trim"), {Vec3(-0.03, y, Z + 0.006), Vec3(0, y, -r - 0.003), Vec3(0.03, y, Z + 0.006)}, Girth(0.003, 0.012), d.sk, {.cols = 4, .caps = true, .up = Vec3(0, 1, 0)});
      if (d.worn < 2) ball(d.m("fur"), xf({0, 0.67, 0}, {0, 0, 0}, {0.034, 0.06, 0.034}), d.sk, {.rows = 6, .cols = 8});
    },
  });

  reg({
    .id = "signshield",
    .label = "Road-sign shield",
    .about = "An eight-sided road sign off its post, 60 cm across, carried as a shield: painted sheet with a pale border and a blank bar where the word was, a length of pipe bolted across its back for the fist. Scraped to the metal from `ragged`, holed at `torn`. `ShieldGuard`, `ShieldBlock`, `ShieldBash`.",
    .kind = "weapon",
    .filed = filed("modern wasteland"),
    .channels = {{"main", {.label = "Paint", .color = "#b5382e", .kind = "metal"}}, {"border", {.label = "Border & bar", .color = "#e6e2d8", .kind = "metal"}}, {"back", {.label = "Bare metal & bolts", .color = "#8a8d90", .kind = "metal"}}, {"grip", {.label = "Pipe & tape", .color = "#2b2d30", .kind = "rubber"}}},
    .grip = "handle",
    .thick = 0.026,
    .build = [](const PropDraw& d) {
      const double R = 0.31, Z = 0.05 * d.hand, r = 0.013 * d.hand;
      // (a lathe of eight sides, turned to stand on a flat)
      const Mat4 at = xf({0, 0, Z}, {90 * DEG, 0, 0}) * xf({0, 0, 0}, {0, 22.5 * DEG, 0});
      lathe(d.m("back"), {{0, 0}, {R, 0}, {R, 0.004}, {0, 0.004}}, at, d.sk, {.cols = 8});
      lathe(d.m("main"), {{0, 0.004}, {R * 0.985, 0.004}, {R * 0.985, 0.0058}, {0, 0.0058}}, at, d.sk, {.cols = 8});
      lathe(d.m("border"), {{R * 0.84, 0.0058}, {R * 0.95, 0.0058}, {R * 0.95, 0.0072}, {R * 0.84, 0.0072}}, at, d.sk, {.cols = 8});
      box(d.m("border"), xf({0, 0, Z + 0.0064}), {0.36, 0.1, 0.0016}, d.sk);
      // the pipe through the fist, a bracket to the sheet above and below it, the bolt heads showing in front
      rod(d.m("grip"), d.sk, r, -0.12, 0.12, {.segs = 8});
      for (double y : {-0.105, 0.105}) {
        box(d.m("back"), xf({0, y, Z / 2}), {0.03, 0.012, Z}, d.sk);
        cyl(d.m("back"), xf({0, y, Z + 0.008}, {90 * DEG, 0, 0}), 0.009, 0.009, 0.004, d.sk, 6);
      }
      // where it has been dragged and hit: paint gone to the metal, and holes through it
      if (d.worn >= 2) for (const auto& [x, y, a, b, t] : List<Five>{{-0.13, 0.14, 0.06, 0.02, 0.5}, {0.15, -0.1, 0.05, 0.018, -0.4}, {0.02, -0.2, 0.07, 0.016, 0.1}, {0.14, 0.17, 0.03, 0.03, 0}}) ball(d.m("back"), xf({x, y, Z + 0.0062}, {0, 0, t}, {a, b, 0.0022}), d.sk, {.rows = 3, .cols = 8});
      if (d.worn >= 3) for (const auto& [x, y] : Line{{-0.08, -0.1}, {0.1, 0.07}, {-0.16, 0.02}}) cyl(d.m("grip"), xf({x, y, Z + 0.0068}, {90 * DEG, 0, 0}), 0.011, 0.011, 0.0022, d.sk, 7);
    },
  });

  reg({
    .id = "stabspear",
    .label = "Stabbing spear",
    .about = "A short spear for one hand, 1.2 m long: a stout shaft held at its middle and a long broad blade a third of its length, bound on with hide (the point blunted from `ragged`). Kept in the fist and thrust, not thrown. `Stab`, beside a shield in `ShieldGuard`.",
    .kind = "weapon",
    .filed = filed("prehistoric ancient | medieval-steam africa"),
    .channels = {{"handle", {.label = "Shaft", .color = "#7a5636", .kind = "plastic"}}, {"blade", {.label = "Blade", .color = "#aeb4b6", .kind = "metal"}}, {"grip", {.label = "Binding", .color = "#3f2a1e", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0125 * d.hand, tip = d.worn >= 2 ? 0.8 : 0.83;
      rod(d.m("handle"), d.sk, r, -0.38, 0.45, {.r1 = r * 0.85, .segs = 8});
      ball(d.m("handle"), xf({0, -0.385, 0}, {0, 0, 0}, {r * 1.45, 0.022, r * 1.45}), d.sk, {.rows = 4, .cols = 8});
      cyl(d.m("grip"), xf({0, 0.43, 0}), r * 0.9 + 0.0025, r * 0.9 + 0.0025, 0.09, d.sk, 8);
      cut(d.m("blade"), d.sk, {{0, tip}, {0.02, 0.74}, {0.034, 0.62}, {0.03, 0.53}, {0.01, 0.465}, {-0.01, 0.465}, {-0.03, 0.53}, {-0.034, 0.62}, {-0.02, 0.74}}, 0.006, {.m = EDGE});
      rod(d.m("blade"), d.sk, 0.0055, 0.47, 0.78, {.r1 = 0.0015, .segs = 6});
    },
  });

  reg({
    .id = "staff",
    .label = "Quarterstaff",
    .about = "A quarterstaff 1.9 m long, shod with iron at both ends and bound where the hands go, held a third of the way up. `StaffStrike`, `SpearThrust`.",
    .kind = "weapon",
    .filed = filed("prehistoric ancient medieval-steam wasteland"),
    .channels = {{"handle", {.label = "Staff", .color = "#7a5a38", .kind = "plastic"}}, {"trim", {.label = "Shoes", .color = "#6f767c", .kind = "metal"}}, {"grip", {.label = "Binding", .color = "#4a2f22", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0135 * d.hand;
      rod(d.m("handle"), d.sk, r, -0.6, 1.3, {.segs = 8});
      bound(d, "grip", "trim", r + 0.0012, -0.08, 0.56, 2);
      for (double y : {-0.57, 1.27}) cyl(d.m("trim"), xf({0, y, 0}), r + 0.002, r + 0.002, 0.07, d.sk, 8);
      if (d.worn < 3) for (double y : {-0.5, 1.2}) collar(d.m("trim"), d.sk, r + 0.003, y, 0.01);
    },
  });

  reg({
    .id = "shield",
    .label = "Round shield",
    .about = "A round shield of planks 76 cm across, rimmed in hide with an iron boss, painted in quarters: held by the bar behind the boss, the board before the back of the hand (+Z). `ShieldGuard` (preferred), `ShieldBlock`.",
    .kind = "weapon",
    .filed = filed("ancient wasteland | medieval europe norse"),
    .channels = {{"main", {.label = "Board", .color = "#8a6b47", .kind = "plastic"}}, {"paint", {.label = "Quarters", .color = "#9c3b2e", .kind = "plastic"}}, {"trim", {.label = "Rim", .color = "#4a3020", .kind = "leather"}}, {"metal", {.label = "Boss & bar", .color = "#8d9499", .kind = "metal"}}, {"handle", {.label = "Grip", .color = "#3f2c20", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double R = 0.38, Z = 0.078 * d.hand, T = 0.014, r = 0.0135 * d.hand;  // the board clear of the back of the hand
      // turned to face the way the knuckles do: the lathe's axis along +Z
      const Mat4 at = xf({0, 0, Z}, {90 * DEG, 0, 0});
      lathe(d.m("main"), {{0, 0}, {R, 0}, {R, T}, {0, T + 0.01}}, at, d.sk, {.cols = 20});
      lathe(d.m("trim"), {{R - 0.016, -0.003}, {R + 0.006, -0.003}, {R + 0.006, T + 0.004}, {R - 0.016, T + 0.004}}, at, d.sk, {.cols = 20});
      // two quarters painted, the others left as the wood is; the paint is worn off one of them on a shield that is torn
      for (int q : d.worn >= 3 ? List<int>{0} : List<int>{0, 2}) lathe(d.m("paint"), {{0.09, T + 0.0088}, {R - 0.016, T + 0.0025}, {R - 0.016, T}, {0.09, T}}, at, d.sk, {.cols = 5, .arc = V2{(q * TAU) / 4, ((q + 1) * TAU) / 4}});
      lathe(d.m("metal"), {{0.1, T + 0.008}, {0.098, T + 0.014}, {0.075, T + 0.02}, {0.06, T + 0.05}, {0.03, T + 0.066}, {0, T + 0.07}}, at, d.sk, {.cols = 10});
      for (int k = 0; k < 6; k++) ball(d.m("metal"), at * xf({0.088 * cos(k * 60 * DEG), T + 0.014, 0.088 * sin(k * 60 * DEG)}, {0, 0, 0}, {0.007, 0.006, 0.007}), d.sk, {.rows = 3, .cols = 5});
      // behind: an iron bar from rim to rim, stood off the board where the fist goes round it
      bound(d, "handle", "metal", r, -0.06, 0.06, 2);
      for (int s : {-1, 1}) {
        sweep(d.m("metal"), yz({{s * 0.06, 0}, {s * 0.1, Z - 0.006}, {s * (R - 0.03), Z - 0.004}}), 0.008, d.sk, {.cols = 5, .caps = true});
        if (d.worn < 2 || s > 0) ball(d.m("metal"), xf({0, s * (R - 0.05), Z - 0.004}, {0, 0, 0}, {0.012, 0.012, 0.008}), d.sk, {.rows = 3, .cols = 6});
      }
    },
  });

  reg({
    .id = "katana",
    .label = "Curved long sword",
    .about = "A long single-edged sword with a gentle curve, a small round guard and a grip long enough for two hands, bound in crossed cord: the hilt in the fist, 72 cm of blade out past the thumb, its edge to the grip's +Z. `Attack`, `Slash`, `Stab`.",
    .kind = "weapon",
    .filed = filed("medieval-steam eastasia"),
    .channels = {{"blade", {.label = "Blade", .color = "#cfd5d8", .kind = "metal"}}, {"fuller", {.label = "Temper line", .color = "#9aa3a8", .kind = "metal"}}, {"hilt", {.label = "Guard & cap", .color = "#3a3326", .kind = "metal"}}, {"grip", {.label = "Grip binding", .color = "#23262e", .kind = "cloth"}}, {"trim", {.label = "Grip under the cord", .color = "#e6e1d2", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.013 * d.hand;
      rod(d.m("trim"), d.sk, r * 0.92, -0.11, 0.14, {.flat = 1.25});
      for (int i = 0; i < 8; i++) cyl(d.m("grip"), xf({0, -0.1 + i * 0.031, 0}, {0, 0, (i % 2 ? 1 : -1) * 0.5}, {1, 1, 1.25}), r + 0.001, r + 0.001, 0.014, d.sk, 8);
      cyl(d.m("hilt"), xf({0, -0.118, 0}, {0, 0, 0}, {1, 1, 1.25}), r + 0.0015, r + 0.0015, 0.018, d.sk, 8);
      cyl(d.m("hilt"), xf({0, 0.147, 0}), 0.036, 0.036, 0.006, d.sk, 12);
      cyl(d.m("hilt"), xf({0, 0.158, 0}, {0, 0, 0}, {0.6, 1, 1.5}), 0.011, 0.011, 0.016, d.sk, 8);
      // the blade: the back curves away from the edge, the point is cut off at a slant; a chip out of the edge of a worn one
      const double nick = d.worn >= 2 ? 0.004 : 0;
      cut(d.m("blade"), d.sk, {{-0.013, 0.166}, {0.015, 0.166}, {0.014, 0.4}, {0.008 - nick, 0.5}, {0.006, 0.6}, {-0.01, 0.78}, {-0.034, 0.885}, {-0.04, 0.84}, {-0.032, 0.72}, {-0.02, 0.5}, {-0.014, 0.3}}, 0.0065, {.m = EDGE});
      cut(d.m("fuller"), d.sk, {{0.006, 0.17}, {0.0155, 0.17}, {0.0145, 0.4}, {0.0065, 0.6}, {-0.0095, 0.78}, {-0.03, 0.87}, {-0.016, 0.76}, {-0.002, 0.6}, {0.006, 0.4}}, 0.0072, {.m = EDGE});
    },
  });

  reg({
    .id = "rapier",
    .label = "Rapier",
    .about = "A long thin thrusting sword with a cup over the hand, two long quillons and a knuckle bow: the hilt in the fist, 95 cm of blade out past the thumb. `Stab` (preferred), `Attack`, `Slash`.",
    .kind = "weapon",
    .filed = filed("renaissance sail europe"),
    .channels = {{"blade", {.label = "Blade", .color = "#c9cfd3", .kind = "metal"}}, {"hilt", {.label = "Cup, bow & pommel", .color = "#b8923f", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#2e2018", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.012 * d.hand;
      bound(d, "grip", "hilt", r, -0.075, 0.06, 5);
      ball(d.m("hilt"), xf({0, -0.095, 0}, {0, 0, 0}, {0.017, 0.022, 0.017}), d.sk, {.rows = 5, .cols = 8});
      // the cup: half a ball, open to the hand; the quillons across it, the bow from the cup round to the pommel
      lathe(d.m("hilt"), {{0.004, 0.1}, {0.03, 0.094}, {0.048, 0.078}, {0.054, 0.06}, {0.05, 0.06}, {0.044, 0.075}, {0.028, 0.088}, {0.004, 0.092}}, xf({0, 0, 0}), d.sk, {.cols = 12});
      rod(d.m("hilt"), d.sk, 0.0045, -0.11, 0.11, {.segs = 6});
      cyl(d.m("hilt"), xf({0, 0.068, 0}, {90 * DEG, 0, 0}), 0.0045, 0.0045, d.worn >= 3 ? 0.14 : 0.2, d.sk, 6);
      sweep(d.m("hilt"), yz({{0.062, 0.05}, {0.03, 0.066}, {-0.04, 0.062}, {-0.09, 0.03}, {-0.1, 0.012}}), 0.0036, d.sk, {.cols = 5});
      cut(d.m("blade"), d.sk, {{-0.009, 0.1}, {0.009, 0.1}, {0.006, 0.6}, {0, 1.045}, {-0.006, 0.6}}, 0.005, {.m = EDGE});
      rod(d.m("blade"), d.sk, 0.0034, 0.1, 0.9, {.r1 = 0.001, .segs = 4});
    },
  });

  reg({
    .id = "warhammer",
    .label = "War hammer",
    .about = "A horseman's hammer: a small square iron face with a long beak behind it and a spike on top, 50 cm out past the thumb on a haft plated with iron strips. `Attack` (preferred).",
    .kind = "weapon",
    .filed = filed("medieval renaissance europe"),
    .channels = {{"handle", {.label = "Haft", .color = "#5a3d28", .kind = "plastic"}}, {"head", {.label = "Head", .color = "#565b61", .kind = "metal"}}, {"trim", {.label = "Strips & bands", .color = "#9aa1a6", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#2e2018", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0135 * d.hand;
      rod(d.m("handle"), d.sk, r * 0.92, 0.06, 0.47);
      bound(d, "grip", "trim", r, -0.09, 0.065, 3);
      ball(d.m("trim"), xf({0, -0.1, 0}, {0, 0, 0}, {0.018, 0.012, 0.018}), d.sk, {.rows = 4, .cols = 8});
      for (int s : {-1, 1}) box(d.m("trim"), xf({s * r * 0.9, 0.34, 0}), {0.004, 0.24, 0.012}, d.sk);
      // the head: a block on the haft, the face to +Z on a short neck, the beak to -Z, a spike over all
      box(d.m("head"), xf({0, 0.5, 0}), {0.036, 0.05, 0.04}, d.sk);
      box(d.m("head"), xf({0, 0.5, 0.036}), {0.024, 0.03, 0.036}, d.sk);
      box(d.m("head"), xf({0, 0.5, 0.062}), {0.042, 0.042, 0.02}, d.sk);
      cut(d.m("head"), d.sk, {{-0.018, 0.52}, {-0.018, 0.48}, {d.worn >= 2 ? -0.1 : -0.13, 0.468}, {-0.06, 0.508}}, 0.016, {.m = EDGE});
      cyl(d.m("head"), xf({0, 0.56, 0}), 0.002, 0.011, 0.07, d.sk, 6);
    },
  });

  reg({
    .id = "halberd",
    .label = "Halberd",
    .about = "A halberd 2.3 m long: an axe blade, a hook behind it and a long spike above, on a shaft plated with iron strips and held a third of the way up as the `spear` is. `SpearThrust` (preferred), `Stab`.",
    .kind = "weapon",
    .filed = filed("medieval renaissance europe"),
    .channels = {{"handle", {.label = "Shaft", .color = "#6e4a2a", .kind = "plastic"}}, {"blade", {.label = "Head", .color = "#c3cace", .kind = "metal"}}, {"trim", {.label = "Strips & shoe", .color = "#6f767c", .kind = "metal"}}, {"grip", {.label = "Binding", .color = "#4a2f22", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.014 * d.hand;
      rod(d.m("handle"), d.sk, r, -0.62, 1.3, {.segs = 8});
      bound(d, "grip", "trim", r + 0.0012, -0.08, 0.56, 2);
      cyl(d.m("trim"), xf({0, -0.65, 0}), 0.004, r + 0.002, 0.07, d.sk, 8);
      for (int s : {-1, 1}) box(d.m("trim"), xf({s * r * 0.92, 1.1, 0}), {0.004, 0.36, 0.012}, d.sk);
      // the head, all in one plane: the axe to +Z with a curved edge, the hook to -Z, the spike straight on
      cut(d.m("blade"), d.sk, {{0.012, 1.4}, {0.06, 1.46}, {0.13, 1.47}, {0.15, 1.4}, {0.155, 1.32}, {0.13, 1.25}, {0.06, 1.26}, {0.012, 1.3}}, 0.007, {.m = EDGE});
      cut(d.m("blade"), d.sk, {{-0.012, 1.4}, {-0.012, 1.33}, {-0.06, 1.34}, {d.worn >= 2 ? -0.085 : -0.11, 1.29}, {-0.07, 1.385}}, 0.007, {.m = EDGE});
      cut(d.m("blade"), d.sk, {{-0.014, 1.3}, {0.014, 1.3}, {0.016, 1.45}, {0, 1.68}, {-0.016, 1.45}}, 0.008, {.m = EDGE});
      collar(d.m("trim"), d.sk, r + 0.004, 1.285, 0.02);
    },
  });

  reg({
    .id = "cutlass",
    .label = "Cutlass",
    .about = "A short heavy sea sword: 58 cm of broad blade out past the thumb, a little curved, its edge to the grip's +Z, and a solid shell of a guard round the fist. A sailor, a pirate, a boarding party. `Slash`, `Attack`, `Stab` (preferred).",
    .kind = "weapon",
    .filed = filed("sail steam europe"),
    .channels = {{"blade", {.label = "Blade", .color = "#bfc6ca", .kind = "metal"}}, {"hilt", {.label = "Shell guard", .color = "#3a3d42", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#4a3020", .kind = "leather"}}},
    .grip = "handle",
    .thick = 0.03,
    .build = [](const PropDraw& d) {
      const double r = 0.013 * d.hand;
      const auto back = [](double y) { return -0.014 - 0.045 * pow((y - 0.09) / 0.58, 2); };
      bound(d, "grip", "grip", r, -0.08, 0.07, 4);
      // the shell: a dished plate before the knuckles from the cross down to the pommel (dented on a torn one)
      cut(d.m("hilt"), d.sk, {{-0.03, 0.074}, {0.05, 0.08}, {0.066, 0.05}, {0.07, -0.02}, {0.056, -0.07}, {0.02, -0.094}, {-0.012, -0.09}, {0.03, -0.06}, {0.044, -0.02}, {0.04, 0.04}, {0.02, 0.062}, {-0.03, 0.062}}, d.worn >= 3 ? 0.05 : 0.062, {.m = EDGE});
      ball(d.m("hilt"), xf({0, -0.092, -0.002}, {0, 0, 0}, {0.016, 0.014, 0.018}), d.sk, {.rows = 4, .cols = 8});
      const Doubles ys = {0.085, 0.2, 0.34, 0.47, 0.57};
      Line edge;
      for (int i = 0; i < 5; i++) edge.push_back({back(ys[i]) + 0.046 + 0.004 * sin((i / 4.0) * PI) - (d.worn >= 2 && i == 2 ? 0.005 : 0), ys[i]});
      cut(d.m("blade"), d.sk, blade(edge, {back(0.67) + 0.012, 0.665}, ys, back), 0.0075, {.m = EDGE});
      // the fuller, as a line of the guard's colour down the flat
      for (int s : {-1, 1}) box(d.m("hilt"), xf({s * 0.004, 0.3, -0.012}, {0.07, 0, 0}), {0.0012, 0.34, 0.005}, d.sk);
    },
  });

  reg({
    .id = "scimitar",
    .label = "Scimitar",
    .about = "A long deeply curved sabre of the east: 80 cm of blade out past the thumb, narrow at the cross and broadening towards a clipped point, its edge to the grip's +Z, a straight cross and a hooked pommel. `Slash`, `Attack` (preferred).",
    .kind = "weapon",
    .filed = filed("medieval-steam mideast southasia"),
    .channels = {{"blade", {.label = "Blade", .color = "#c9d0d3", .kind = "metal"}}, {"hilt", {.label = "Cross & pommel", .color = "#c9a44a", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#2a1e3a", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0128 * d.hand;
      const auto back = [](double y) { return -0.012 - 0.15 * pow(max(0.0, (y - 0.09) / 0.8), 2.2); };
      bound(d, "grip", "hilt", r, -0.075, 0.07, 3);
      // a straight cross with a langet up the blade, and the pommel hooked to the edge's side
      box(d.m("hilt"), xf({0, 0.078, 0.004}), {0.02, 0.012, 0.13}, d.sk);
      box(d.m("hilt"), xf({0, 0.105, 0.004}), {0.012, 0.05, 0.02}, d.sk);
      sweep(d.m("hilt"), yz({{-0.07, 0}, {-0.092, 0.006}, {-0.1, 0.03}}), [&](double f) { return r * (1.15 - 0.3 * f); }, d.sk, {.cols = 7, .caps = true});
      const Doubles ys = {0.085, 0.24, 0.42, 0.58, 0.72, 0.8, 0.86}, wide = {0.026, 0.029, 0.034, 0.042, 0.05, 0.05, 0.03};
      Line edge;
      for (int i = 0; i < 7; i++) edge.push_back({back(ys[i]) + wide[i] - (d.worn >= 2 && i == 3 ? 0.005 : 0), ys[i]});
      cut(d.m("blade"), d.sk, blade(edge, {back(0.9) + 0.004, 0.9}, ys, back), 0.006, {.m = EDGE});
    },
  });

  reg({
    .id = "throwknife",
    .label = "Throwing knife",
    .about = "A small knife made to be thrown, all of one piece of steel: a leaf of a blade 13 cm out past the thumb, a flat grip wound with cord, a ring at its end. `Throw`, `Stab`, `Attack` (preferred).",
    .kind = "weapon",
    .channels = {{"blade", {.label = "Steel", .color = "#aeb6bb", .kind = "metal"}}, {"grip", {.label = "Cord", .color = "#7a2f2a", .kind = "straw"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      cut(d.m("blade"), d.sk, {{-0.006, -0.06}, {0.006, -0.06}, {0.007, 0.05}, {0.018, 0.09}, {0.012, 0.15}, {0, d.worn >= 3 ? 0.165 : 0.185}, {-0.012, 0.15}, {-0.018, 0.09}, {-0.007, 0.05}}, 0.004, {.m = EDGE});
      for (int i = 0; i < 6; i++) box(d.m("grip"), xf({0, -0.05 + i * 0.017, 0}, {0, 0, 0.25}), {0.0075 * d.hand, 0.011, 0.017 * d.hand}, d.sk);
      List<Vec3> eye;
      for (int i = 0; i < 10; i++) eye.emplace_back(0, -0.075 + 0.014 * cos((i / 10.0) * TAU), 0.014 * sin((i / 10.0) * TAU));
      sweep(d.m("blade"), eye, 0.003, d.sk, {.closed = true, .cols = 4});
    },
  });

  reg({
    .id = "arcblade",
    .label = "Arc blade",
    .about = "A cutting arc carried in a frame: a dark alloy spine 62 cm out past the thumb with an emitter at its root and one at its tip, and a blade of light strung between them along the edge, to the grip's +Z. The light is a mesh of its own (`arcblade_glow`): hide it for one that is off. `Slash`, `Attack`, `Stab` (preferred).",
    .kind = "weapon",
    .filed = filed("scifi"),
    .channels = {{"main", {.label = "Spine", .color = "#2b2f36", .kind = "metal"}}, {"trim", {.label = "Emitters & guard", .color = "#8f979c", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#1b1d21", .kind = "plastic"}}, {"glow", {.label = "Arc", .color = "#7df0ff", .kind = "glow"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0135 * d.hand;
      rod(d.m("grip"), d.sk, r, -0.085, 0.065, {.flat = 1.2});
      for (int i = 0; i < 4; i++) collar(d.m("trim"), d.sk, r + 0.0015, -0.06 + i * 0.034, 0.006);
      box(d.m("trim"), xf({0, 0.078, 0.006}), {0.03, 0.022, 0.07}, d.sk);
      // the spine: a bar along the back with three ribs reaching toward the edge, cut away between them
      cut(d.m("main"), d.sk, {{-0.022, 0.09}, {-0.006, 0.09}, {-0.004, 0.2}, {0.006, 0.215}, {-0.004, 0.23}, {-0.004, 0.36}, {0.006, 0.375}, {-0.004, 0.39}, {-0.004, 0.52}, {0.008, 0.56}, {0.012, 0.64}, {-0.004, 0.71}, {-0.022, 0.66}}, 0.011, {.m = EDGE});
      // the two emitters and the arc between them, a little bowed; a torn one flickers out half way
      box(d.m("trim"), xf({0, 0.108, 0.014}), {0.02, 0.03, 0.026}, d.sk);
      box(d.m("trim"), xf({0, 0.655, 0.016}, {0.25, 0, 0}), {0.018, 0.026, 0.02}, d.sk);
      const double top = d.worn >= 3 ? 0.4 : 0.648;
      cut(d.m("glow"), d.sk, {{0.012, 0.12}, {0.03, 0.14}, {0.036, 0.36}, {0.033, min(top, 0.58)}, {0.02, top}, {0.012, top}}, 0.005, {.m = EDGE});
    },
  });

  reg({
    .id = "shockbaton",
    .label = "Shock baton",
    .about = "A guard's baton of 50 cm with a ribbed grip and a hand stop, its striking end ringed with three contact bands and two prongs, lit while it is charged (`shockbaton_glow`, a mesh of its own). `Attack` (preferred).",
    .kind = "weapon",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Stick", .color = "#22252a", .kind = "plastic"}}, {"grip", {.label = "Grip", .color = "#15171a", .kind = "plastic"}}, {"trim", {.label = "Contacts", .color = "#9aa1a6", .kind = "metal"}}, {"glow", {.label = "Charge", .color = "#8ad8ff", .kind = "glow"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0138 * d.hand;
      rod(d.m("main"), d.sk, 0.0125, 0.06, 0.4);
      bound(d, "grip", "grip", r, -0.09, 0.06, 7);
      collar(d.m("main"), d.sk, r + 0.009, 0.068, 0.012);
      for (double y : {0.3, 0.335, 0.37}) collar(d.m("trim"), d.sk, 0.0145, y, 0.012);
      if (d.worn < 3) collar(d.m("glow"), d.sk, 0.0135, 0.3175, 0.014);
      collar(d.m("glow"), d.sk, 0.0135, 0.3525, 0.014);
      for (int s : {-1, 1}) box(d.m("trim"), xf({0, 0.415, s * 0.007}), {0.004, 0.034, 0.004}, d.sk);
      box(d.m("glow"), xf({0, 0.426, 0}), {0.003, 0.006, 0.012}, d.sk);
    },
  });

  reg({
    .id = "riotshield",
    .label = "Riot shield",
    .about = "A tall shield of clear polymer, 95 cm by 54, bowed round the body, in a dark frame with a plain band across it: held by the bar behind its middle, the sheet before the back of the hand (+Z). Crazed from `ragged`, a corner broken off at `torn`. `ShieldGuard`, `ShieldBlock`.",
    .kind = "weapon",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Sheet", .color = "#9fb6c4", .kind = "glass"}}, {"trim", {.label = "Frame & cracks", .color = "#23262b", .kind = "plastic"}}, {"paint", {.label = "Band", .color = "#e6e1d2", .kind = "plastic"}}, {"metal", {.label = "Bar & bolts", .color = "#8d9499", .kind = "metal"}}, {"handle", {.label = "Grip", .color = "#23262b", .kind = "rubber"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double Z = 0.085 * d.hand, W = 0.27, H0 = -0.5, H1 = 0.45, T = 0.008, BOW = 0.06;
      const int N = 8;
      // bowed about the upright axis, the edges back towards the bearer: a piece of a wide tube whose axis is behind them
      const double R = (W * W + BOW * BOW) / (2 * BOW), A = asin(W / R);
      const Mat4 at = xf({0, 0, Z + BOW - R});
      const auto zAt = [&](double x) { return Z + BOW - R + sqrt(R * R - x * x); };
      const auto topAt = [&](double x) { return d.worn >= 3 && x > 0 ? H1 - 0.22 : H1; };
      for (const auto& [a0, a1, top] : d.worn >= 3 ? List<V3>{{-A, 0, H1 - 0.22}, {0, A, H1}} : List<V3>{{-A, A, H1}}) lathe(d.m("main"), {{R, H0}, {R + T, H0}, {R + T, top}, {R, top}}, at, d.sk, {.cols = 12, .arc = V2{90 * DEG + a0, 90 * DEG + a1}});
      lathe(d.m("paint"), {{R + T, 0.1}, {R + T + 0.002, 0.1}, {R + T + 0.002, 0.18}, {R + T, 0.18}}, at, d.sk, {.cols = 12, .arc = V2{90 * DEG - A * 0.94, 90 * DEG + A * 0.94}});
      List<Vec3> rim;
      for (int i = 0; i <= N; i++) rim.emplace_back(-W + (i * 2 * W) / N, H0, 0);
      for (int i = N; i >= 0; i--) rim.emplace_back(-W + (i * 2 * W) / N, topAt(-W + (i * 2 * W) / N + 1e-6), 0);
      for (Vec3& p : rim) p.z = zAt(p.x) + T / 2;
      sweep(d.m("trim"), rim, 0.009, d.sk, {.closed = true, .cols = 5});
      if (d.worn >= 2) for (const auto& [ax, ay, bx, by] : List<V4>{{-0.2, -0.3, -0.08, -0.12}, {-0.08, -0.12, 0.01, -0.1}, {0.01, -0.1, 0.1, 0.05}, {-0.08, -0.12, -0.11, 0.02}}) sweep(d.m("trim"), {Vec3(ax, ay, zAt(ax) + T + 0.003), Vec3(bx, by, zAt(bx) + T + 0.003)}, 0.0022, d.sk, {.cols = 3, .caps = true});
      // behind: the bar the fist goes round, bolted through the sheet above and below it
      bound(d, "handle", "metal", 0.0135 * d.hand, -0.06, 0.06, 2);
      for (int s : {-1, 1}) {
        sweep(d.m("metal"), yz({{s * 0.06, 0}, {s * 0.1, Z + BOW - 0.012}, {s * 0.2, Z + BOW - 0.006}}), 0.008, d.sk, {.cols = 5, .caps = true});
        ball(d.m("metal"), xf({0, s * 0.2, Z + BOW + T / 2 + 0.002}, {0, 0, 0}, {0.011, 0.011, 0.006}), d.sk, {.rows = 3, .cols = 6});
      }
    },
  });
}
}  // namespace fx
