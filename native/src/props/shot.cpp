#include "shot.h"

#include "arms.h"
#include "field.h"
#include "ranged.h"

// The rest of what is thrown and shot: an axe for the air, a bottle of fire, a gun with a mouth like a trumpet, a tube
// for the shoulder, fire out of a hose, a flare for the sky, and a rifle that has no powder in it.

namespace fx {
void bring_props_shot() {
  using namespace props;

  reg({
    .id = "throwaxe",
    .label = "Throwing axe",
    .about = "A short axe made to be thrown: a haft that swells to its foot and a head that rises to its point, 32 cm out past the thumb, its curved edge to +Z. `Throw`, `Attack`.",
    .kind = "weapon",
    .filed = filed("ancient medieval norse europe | wasteland"),
    .channels = {{"handle", {.label = "Haft", .color = "#8a5f36", .kind = "plastic"}}, {"head", {.label = "Head", .color = "#4b5157", .kind = "metal"}}, {"edge", {.label = "Edge", .color = "#b4bcc1", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      haft(d.m("handle"), d.sk, 0.0132 * d.hand, -0.09, 0.345, {.swell = 1.3});
      // the head goes up from the eye to a high point, and its edge back down: it bites whichever way it lands
      cut(d.m("head"), d.sk, {{-0.022, 0.29}, {-0.024, 0.335}, {0.02, 0.34}, {0.06, 0.372}, {0.092, 0.415}, {0.096, 0.34}, {0.08, 0.302}, {0.05, 0.3}, {0.02, 0.292}}, 0.021, {.m = EDGE});
      cut(d.m("edge"), d.sk, {{0.089, 0.417}, {0.104, 0.426}, {0.117, 0.38}, {d.worn >= 2 ? 0.108 : 0.114, 0.335}, {0.093, 0.29}, {0.078, 0.301}, {0.095, 0.34}}, 0.0065, {.m = EDGE});
    },
  });

  reg({
    .id = "firebottle",
    .label = "Fire bottle",
    .about = "A bottle of petrol with a burning rag stuffed in its neck, held round its body: the neck and the flame past the thumb (`firebottle_glow`: hide it for one that is not lit yet), 24 cm of glass. `Throw`; `Give`, `Take`.",
    .kind = "weapon",
    .filed = filed("machine modern wasteland"),
    .channels = {{"main", {.label = "Glass", .color = "#5a4a24", .kind = "glass"}}, {"fuel", {.label = "Petrol", .color = "#b98a3a", .kind = "glass"}}, {"rag", {.label = "Rag", .color = "#cfc6b2", .kind = "cloth"}}, {"glow", {.label = "Flame", .color = "#ff9a2e", .kind = "glow"}}},
    .grip = "handle",
    .thick = 0.062,
    .build = [](const PropDraw& d) {
      const double r = 0.031 * d.hand;
      lathe(d.m("main"), {{0, -0.098}, {r * 0.84, -0.1}, {r, -0.09}, {r, 0.03}, {r * 0.82, 0.062}, {0.0145, 0.088}, {0.0125, 0.125}, {0.016, 0.127}, {0.016, 0.136}, {0.011, 0.137}}, FLAT, d.sk, {.cols = 16});
      lathe(d.m("fuel"), {{r + 0.0004, -0.088}, {r + 0.0004, -0.01}}, FLAT, d.sk, {.cols = 16});
      // the rag: a wad out of the neck, an end that hangs, and what burns on it
      ball(d.m("rag"), xf({0, 0.144, 0}, {0, 0, 0}, {0.0145, 0.014, 0.0145}), d.sk, {.rows = 5, .cols = 8});
      sweep(d.m("rag"), {Vec3(0.004, 0.145, 0.004), Vec3(0.018, 0.15, 0.012), Vec3(0.027, 0.125, 0.018), Vec3(0.028, 0.09, 0.02)}, [](double f) { return Girth(0.0105 + 0.004 * f, 0.0022); }, d.sk, {.cols = 4, .caps = true});
      struct Lick { double x, y, z, h, w; };
      if (d.worn < 3) for (const Lick& l : {Lick{0, 0.15, 0, 0.09, 0.017}, Lick{0.02, 0.146, 0.01, 0.055, 0.011}, Lick{-0.01, 0.15, -0.006, 0.05, 0.01}})
        lathe(d.m("glow"), {{0.002, l.y}, {l.w, l.y + l.h * 0.24}, {l.w * 0.7, l.y + l.h * 0.55}, {0, l.y + l.h}}, xf({l.x, 0, l.z}), d.sk, {.cols = 7, .warp = [l](Vec3& q) { q.x += 0.12 * pow(q.y - l.y, 2) * 8; }});
    },
  });

  reg({
    .id = "blunderbuss",
    .label = "Blunderbuss",
    .about = "A short flintlock gun with a brass barrel that opens like a trumpet, held as a long gun is: the wide mouth where the `rifle` has its muzzle. `AimRifle`, `FireRifle`, `AimKneel`.",
    .kind = "weapon",
    .filed = filed("renaissance-steam sail"),
    .channels = {{"wood", {.label = "Stock", .color = "#6b3f22", .kind = "plastic"}}, {"main", {.label = "Barrel", .color = "#c09a4a", .kind = "metal"}}, {"trim", {.label = "Lock & iron", .color = "#6a7177", .kind = "metal"}}},
    .grip = "handle",
    .thick = FistGirth(0.03, 0.043),
    .build = [](const PropDraw& d) {
      const double Y = RIFLE.muzzle[1], END = RIFLE.muzzle[2];
      box(d.m("wood"), xf({0, -0.012, -0.004}, {-22 * DEG, 0, 0}), {0.03 * d.hand, 0.096, 0.04}, d.sk);
      cut(d.m("wood"), d.sk, {{-0.06, 0.03}, {-0.06, 0.08}, {-0.2, 0.068}, {-0.34, 0.052}, {-0.34, -0.075}, {-0.3, -0.078}, {-0.16, -0.008}}, 0.04, {.m = EDGE});
      box(d.m("main"), xf({0, -0.01, -0.345}), {0.042, 0.13, 0.008}, d.sk);
      cut(d.m("wood"), d.sk, {{-0.07, 0.032}, {-0.07, Y - 0.002}, {0.5, Y - 0.006}, {0.52, Y - 0.026}, {0.14, 0.018}, {0.1, 0.03}}, 0.04, {.m = EDGE});
      guard(d.m("main"), d.sk);
      // the barrel, eight-sided at the breech, then round and out to the bell; dark down inside it
      cyl(d.m("main"), xf({0, Y + 0.004, 0.06}, {90 * DEG, 0, 0}), 0.0185, 0.02, 0.24, d.sk, 8);
      lathe(d.m("main"), {{0.0165, 0.17}, {0.015, 0.4}, {0.017, 0.56}, {0.026, 0.66}, {d.worn >= 2 ? 0.045 : 0.049, END}, {0.045, END + 0.002}, {0.022, 0.66}, {0.01, 0.6}, {0, 0.6}}, xf({0, Y + 0.004, 0}, {90 * DEG, 0, 0}), d.sk, {.cols = 16});
      for (double z : {0.2, 0.46}) box(d.m("main"), xf({0, Y - 0.006, z}), {0.044, 0.044, 0.014}, d.sk);
      // the lock on the wearer's right: plate, cock, pan and steel
      box(d.m("trim"), xf({-0.0215, 0.06, 0.03}), {0.004, 0.028, 0.11}, d.sk);
      box(d.m("trim"), xf({-0.026, 0.088, -0.002}, {-0.3, 0, 0}), {0.006, 0.042, 0.012}, d.sk);
      box(d.m("trim"), xf({-0.026, 0.082, 0.06}, {0.25, 0, 0}), {0.006, 0.03, 0.01}, d.sk);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"muzzle", {0, RIFLE.muzzle[1] + 0.004, RIFLE.muzzle[2]}}, {"fore", RIFLE.fore}}; },
  });

  reg({
    .id = "rocketlauncher",
    .label = "Rocket launcher",
    .about = "A tube a metre long for the shoulder: a trigger grip in the right fist under it and a second grip for the other hand 17 cm ahead, the tube 11.5 cm over the fist, a pad for the shoulder behind, a sight on its left side, the nose of the rocket out of its front (part `rocket`, which `ShoulderFire` sends off) and a flared vent behind. `ShoulderFire`.",
    .kind = "weapon",
    .filed = filed("machine modern scifi wasteland"),
    .channels = {{"main", {.label = "Tube", .color = "#5a6246", .kind = "metal"}}, {"frame", {.label = "Grips & sight", .color = "#23262a", .kind = "plastic"}}, {"trim", {.label = "Bands", .color = "#8b8f86", .kind = "metal"}}, {"rocket", {.label = "Rocket", .color = "#7a7f52", .kind = "metal"}}, {"warn", {.label = "Marks", .color = "#e0b53a", .kind = "plastic"}}, {"glass", {.label = "Glass", .color = "#7fa6b5", .kind = "glass"}}},
    .grip = "handle",
    .thick = FistGirth(0.029, 0.03),
    .build = [](const PropDraw& d) {
      const double Y = LAUNCHER.up, A = LAUNCHER.ahead, B = LAUNCHER.behind;
      const Mat4 at = xf({0, Y, 0}, {90 * DEG, 0, 0});
      for (const auto& [z, k] : Line{{0, 1}, {LAUNCHER.fore[2], 0.95}}) {
        Line grip;
        for (const auto& [a, b] : Line{{-0.018, -0.062}, {0.012, -0.066}, {0.018, 0.06}, {-0.014, 0.06}}) grip.push_back({a * d.hand * k + z - (b < 0 ? 0.006 : 0), b});
        cut(d.m("frame"), d.sk, grip, 0.029 * d.hand * k, {.m = EDGE});
      }
      box(d.m("frame"), xf({0, 0.066, 0.075}), {0.03, 0.02, 0.26}, d.sk);
      guard(d.m("frame"), d.sk);
      // the tube: open at both ends, a flare at the back, bands and marks on it
      lathe(d.m("main"), {{0.036, A}, {0.0425, A}, {0.0425, B + 0.12}, {0.06, B}, {0.055, B}, {0.036, B + 0.12}, {0.036, A}}, at, d.sk, {.cols = 20});
      for (double z : {A - 0.02, 0.24, -0.08, -0.36, B + 0.13}) lathe(d.m("trim"), {{0.0425, z - 0.012}, {0.047, z - 0.01}, {0.047, z + 0.01}, {0.0425, z + 0.012}}, at, d.sk, {.cols = 20});
      for (double z : {0.3, 0.33}) if (d.worn < 2 || z > 0.31) lathe(d.m("warn"), {{0.0428, z}, {0.0434, z + 0.001}, {0.0434, z + 0.013}, {0.0428, z + 0.014}}, at, d.sk, {.cols = 20});
      // the pad over the shoulder, the sight on the left where the eye is
      List<Vec3> pad;
      for (const auto& [x, y] : arc(0, 0, 0.055, 215, 325, 8)) pad.emplace_back(x, Y + y, LAUNCHER.rest[2]);
      sweep(d.m("frame"), pad, Girth(0.055, 0.011), d.sk, {.cols = 4, .caps = true, .up = Vec3(0, 0, 1)});
      box(d.m("frame"), xf({0.056, Y + 0.012, 0.03}), {0.03, 0.02, 0.05}, d.sk);
      box(d.m("frame"), xf({0.078, Y + 0.036, 0.02}), {0.034, 0.05, 0.13}, d.sk);
      for (const auto& [z, s] : Line{{0.0855, 1}, {-0.0455, 0.8}}) cyl(d.m("glass"), xf({0.078, Y + 0.038, z}, {90 * DEG, 0, 0}), 0.0135 * s, 0.0135 * s, 0.002, d.sk, 12);
      // the rocket's nose, bellied, a ring and a fuse on it
      const ToSink rocket = d.part("rocket");
      lathe(rocket("rocket"), {{0.03, A - 0.05}, {0.035, A - 0.02}, {0.052, A + 0.05}, {0.053, A + 0.09}, {0.036, A + 0.18}, {0.014, A + 0.235}, {0.012, A + 0.262}, {0, A + 0.268}}, at, d.sk, {.cols = 18});
      lathe(rocket("warn"), {{0.0535, A + 0.066}, {0.0545, A + 0.068}, {0.0545, A + 0.082}, {0.0535, A + 0.084}}, at, d.sk, {.cols = 18});
    },
    .moves = {{"rocket", {.about = "the rocket in the tube: gone once it is fired", .at = {0, LAUNCHER.up, LAUNCHER.ahead}, .slide = V3{0, 0, 0}, .loose = true}}},
    .spots = [](const SpotsFor&) -> Spots { return {{"muzzle", {0, LAUNCHER.up, LAUNCHER.ahead}}, {"fore", LAUNCHER.fore}, {"butt", LAUNCHER.rest}, {"tail", {0, LAUNCHER.up, LAUNCHER.behind}}}; },
  });

  reg({
    .id = "flamethrower",
    .label = "Flamethrower",
    .about = "The lance of a flamethrower, held as the branch of a fire hose is: a fist round its handle and the other hand on it 27 cm ahead, a pilot light under its mouth 62 cm out past the thumb (`flamethrower_glow`), a valve wheel, and an end of armoured hose behind the fist for a tank on the back. `Hose`.",
    .kind = "weapon",
    .filed = filed("machine scifi wasteland"),
    .channels = {{"main", {.label = "Lance", .color = "#4c5148", .kind = "metal"}}, {"grip", {.label = "Grips", .color = "#1f2226", .kind = "rubber"}}, {"brass", {.label = "Fittings", .color = "#b08d45", .kind = "metal"}}, {"hose", {.label = "Hose", .color = "#6b6f72", .kind = "metal"}}, {"glow", {.label = "Pilot light", .color = "#5ab4ff", .kind = "glow"}}},
    .grip = "handle",
    .thick = 0.037,
    .build = [](const PropDraw& d) {
      rod(d.m("grip"), d.sk, 0.0185 * d.hand, -0.08, 0.075, {.segs = 10});
      for (int i = 0; i < 5; i++) rod(d.m("grip"), d.sk, 0.0198 * d.hand, -0.062 + i * 0.026, -0.052 + i * 0.026, {.segs = 10});
      rod(d.m("main"), d.sk, 0.017, 0.07, 0.52, {.segs = 10});
      lathe(d.m("brass"), {{0.017, 0.085}, {0.026, 0.09}, {0.03, 0.11}, {0.03, 0.15}, {0.026, 0.17}, {0.017, 0.175}}, FLAT, d.sk, {.cols = 12});
      // the valve wheel at its side, a trigger under the front hand's place
      cyl(d.m("brass"), xf({-0.04, 0.13, 0}, {0, 0, 90 * DEG}), 0.0055, 0.0055, 0.03, d.sk, 6);
      List<Vec3> wheel;
      for (int i = 0; i < 12; i++) wheel.emplace_back(-0.055, 0.13 + 0.024 * cos((i / 12.0) * TAU), 0.024 * sin((i / 12.0) * TAU));
      sweep(d.m("brass"), wheel, 0.004, d.sk, {.closed = true, .cols = 5});
      for (double a : {0, 90}) box(d.m("brass"), xf({-0.055, 0.13, 0}, {a * DEG, 0, 0}), {0.004, 0.046, 0.005}, d.sk);
      rod(d.m("grip"), d.sk, 0.0225, 0.225, 0.335, {.segs = 10});
      // the mouth: a pierced jacket and a second thin pipe for the pilot light under it
      lathe(d.m("main"), {{0.017, 0.46}, {0.027, 0.475}, {0.027, 0.6}, {0.022, 0.605}, {0.022, 0.5}, {0, 0.5}}, FLAT, d.sk, {.cols = 12});
      for (int i = 0; i < 6; i++) for (double y : {0.505, 0.545}) box(d.m("grip"), xf({0.0272 * cos(i * TAU / 6), y + (i % 2) * 0.02, 0.0272 * sin(i * TAU / 6)}, {0, i * -TAU / 6, 0}), {0.0014, 0.02, 0.009}, d.sk);
      sweep(d.m("brass"), yz({{0.17, 0.026}, {0.3, 0.031}, {0.57, 0.036}, {0.6, 0.034}}), 0.0045, d.sk, {.cols = 6, .caps = true});
      if (d.worn < 3) lathe(d.m("glow"), {{0.003, 0.6}, {0.0075, 0.612}, {0.004, 0.628}, {0, 0.645}}, xf({0, 0, 0.034}), d.sk, {.cols = 7});
      sweep(d.m("hose"), {Vec3(0, -0.078, 0), Vec3(0, -0.14, 0), Vec3(0.004, -0.23, -0.04), Vec3(0.008, -0.3, -0.12), Vec3(0.01, -0.34, -0.2)}, 0.0145, d.sk, {.cols = 8, .caps = true});
      for (int i = 0; i < 7; i++) rod(d.m("hose"), d.sk, 0.0165, -0.09 - i * 0.012, -0.084 - i * 0.012);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"muzzle", {0, 0.605, 0}}}; },
  });

  reg({
    .id = "flaregun",
    .label = "Flare gun",
    .about = "A signal pistol with one wide barrel that breaks open, bright so that it is found in a wreck: the grip in the fist and the muzzle where the `pistol` has its own. `AimPistol`, `FirePistol`.",
    .kind = "weapon",
    .filed = filed("machine-scifi wasteland"),
    .channels = {{"main", {.label = "Body", .color = "#d8542a", .kind = "plastic"}}, {"frame", {.label = "Grip", .color = "#2a2d31", .kind = "plastic"}}, {"trim", {.label = "Barrel & pins", .color = "#c2a35a", .kind = "metal"}}},
    .grip = "handle",
    .thick = FistGirth(0.027, 0.038),
    .build = [](const PropDraw& d) {
      const double Y = PISTOL.muzzle[1], Z = PISTOL.muzzle[2];
      const Mat4 bore = xf({0, Y, 0}, {90 * DEG, 0, 0});
      box(d.m("frame"), xf({0, -0.014, -0.006}, {-16 * DEG, 0, 0}), {0.027 * d.hand, 0.104, 0.038}, d.sk);
      guard(d.m("main"), d.sk);
      cut(d.m("main"), d.sk, {{-0.045, 0.03}, {-0.045, 0.074}, {-0.02, 0.09}, {0.04, 0.09}, {0.05, 0.034}}, 0.032, {.m = EDGE});
      lathe(d.m("main"), {{0.0235, 0.03}, {0.0235, 0.12}, {0.026, 0.125}, {0.026, Z}, {0.0185, Z}, {0.0175, 0.09}, {0, 0.09}}, bore, d.sk, {.cols = 14});
      lathe(d.m("trim"), {{0.0262, Z - 0.012}, {0.0275, Z - 0.01}, {0.0275, Z - 0.002}, {0.0262, Z}}, bore, d.sk, {.cols = 14});
      cyl(d.m("trim"), xf({0, 0.044, 0.044}, {0, 0, 90 * DEG}), 0.0055, 0.0055, 0.036, d.sk, 8);
      box(d.m("frame"), xf({0, 0.093, -0.036}, {30 * DEG, 0, 0}), {0.01, 0.022, 0.01}, d.sk);
      box(d.m("frame"), xf({0, 0.0955, 0.12}), {0.004, 0.007, 0.012}, d.sk);
      if (d.worn < 2) box(d.m("trim"), xf({0.0165, 0.06, 0.002}), {0.0012, 0.016, 0.044}, d.sk);
      sweep(d.m("trim"), yz({{-0.064, -0.02}, {-0.08, -0.028}, {-0.074, -0.04}, {-0.058, -0.034}}), 0.0022, d.sk, {.cols = 5, .caps = true});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"muzzle", PISTOL.muzzle}}; },
  });

  reg({
    .id = "railgun",
    .label = "Rail gun",
    .about = "A long gun that throws a dart between two charged rails: an open frame with lit coils clamped along it, a bank of capacitors under the breech and a shoulder plate, held as a long gun is, its muzzle where the `rifle`'s is. `AimRifle`, `FireRifle`, `AimKneel`, `AimProne`.",
    .kind = "weapon",
    .filed = filed("scifi"),
    .channels = {{"main", {.label = "Rails", .color = "#aab2b8", .kind = "metal"}}, {"frame", {.label = "Frame", .color = "#2a3038", .kind = "plastic"}}, {"coil", {.label = "Clamps", .color = "#5b6b7a", .kind = "metal"}}, {"glow", {.label = "Charge", .color = "#7a9cff", .kind = "glow"}}},
    .grip = "handle",
    .thick = FistGirth(0.03, 0.043),
    .build = [](const PropDraw& d) {
      const double Y = RIFLE.muzzle[1], Z = RIFLE.muzzle[2];
      box(d.m("frame"), xf({0, -0.012, -0.004}, {-18 * DEG, 0, 0}), {0.03 * d.hand, 0.1, 0.04}, d.sk);
      guard(d.m("frame"), d.sk);
      cut(d.m("frame"), d.sk, {{-0.34, -0.05}, {-0.34, 0.09}, {-0.31, 0.098}, {-0.1, 0.1}, {-0.1, 0.05}, {-0.26, 0.034}, {-0.31, -0.05}}, 0.034, {.m = EDGE});
      cut(d.m("frame"), d.sk, {{-0.11, 0.032}, {-0.11, 0.112}, {0.16, 0.118}, {0.24, 0.1}, {0.24, 0.036}, {0.14, 0.03}}, 0.05, {.m = EDGE});
      // the bank under the breech: five cells, lit while there is a charge in them
      for (int i = 0; i < 5; i++) {
        cyl(d.m("coil"), xf({0, 0.1285, -0.06 + i * 0.042}, {0, 0, 90 * DEG}), 0.0165, 0.0165, 0.046, d.sk, 10);
        if (d.worn < 3 || i % 2) for (int s : {-1, 1}) cyl(d.m("glow"), xf({s * 0.0235, 0.1285, -0.06 + i * 0.042}, {0, 0, 90 * DEG}), 0.0105, 0.0105, 0.0016, d.sk, 10);
      }
      box(d.m("frame"), xf({0, 0.036, RIFLE.fore[2]}), {0.044, 0.03, 0.14}, d.sk);
      // the rails, a gap of light between them, five clamps that hold them apart
      for (int s : {-1, 1}) {
        Line rail;
        for (const auto& [z, y] : Line{{0.2, -0.007}, {Z - 0.02, -0.007}, {Z, -0.003}, {Z, 0.004}, {0.24, 0.0085}, {0.2, 0.0085}}) rail.push_back({z, Y + s * (0.0185 + y * s)});
        cut(d.m("main"), d.sk, rail, 0.024, {.m = EDGE});
      }
      if (d.worn < 3) box(d.m("glow"), xf({0, Y, 0.47}), {0.006, 0.01, 0.5}, d.sk);
      for (int i = 0; i < 5; i++) {
        const double z = 0.3 + i * 0.088;
        cut(d.m("coil"), d.sk, {{-0.032, -0.022}, {-0.022, -0.036}, {0.022, -0.036}, {0.032, -0.022}, {0.032, 0.022}, {0.022, 0.036}, {-0.022, 0.036}, {-0.032, 0.022}}, 0.02, {.m = xf({0, Y, z})});
        for (int s : {-1, 1}) box(d.m("glow"), xf({s * 0.0325, Y, z}), {0.0015, 0.018, 0.006}, d.sk);
      }
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"muzzle", RIFLE.muzzle}, {"fore", RIFLE.fore}}; },
  });
}
}  // namespace fx
