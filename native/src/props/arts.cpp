#include "arts.h"

#include "arms.h"

// Music, games and sport: what is shaken, plucked and blown beside the pipes and drums of quest.cpp, and what is played with
// or won.

namespace fx {
void bring_props_arts() {
  using namespace props;

  reg({
    .id = "tambourine",
    .label = "Tambourine",
    .about = "A shallow hoop 23 cm across with a skin over one side and five pairs of brass jingles let into it, held by its rim: the hoop stands out from the knuckles (+Z), its skin to -X. `Shake`.",
    .kind = "toy",
    .filed = filed("ancient medieval-modern"),
    .channels = {{"main", {.label = "Hoop", .color = "#a5673a", .kind = "plastic"}}, {"skin", {.label = "Skin", .color = "#e6d8b8", .kind = "leather"}}, {"metal", {.label = "Jingles", .color = "#d3b04e", .kind = "metal"}}, {"paint", {.label = "Painting", .color = "#b0382e", .kind = "leather"}}},
    .grip = "handle",
    .thick = 0.024,
    .build = [](const PropDraw& d) {
      const double R = 0.115, W = 0.021;
      const Mat4 at = xf({0, 0, R}, {0, 0, 90 * DEG});
      // the hoop in runs, with a slot between each where a pair of jingles is
      for (int i = 0; i < 5; i++) for (const auto& [a, b, lo, hi] : List<V4>{{0.17, 1, -W, W}, {0, 0.17, -W, -W * 0.5}, {0, 0.17, W * 0.5, W}}) {
        const double a0 = ((i + a + 0.415) / 5) * TAU, a1 = ((i + b + 0.415) / 5) * TAU;
        const int n = 6;
        for (int k = 0; k < n; k++) {
          const double q = lerp(a0, a1, (k + 0.5) / n);
          box(d.m("main"), at * xf({R * cos(q), (lo + hi) / 2, R * sin(q)}, {0, -q, 0}), {0.007, hi - lo, ((a1 - a0) / n) * R + 0.0014}, d.sk);
        }
      }
      const double P = W + 0.0038;
      if (d.worn < 3) {
        lathe(d.m("skin"), {{R + 0.0045, W - 0.007}, {R + 0.0045, W + 0.001}, {R - 0.004, W + 0.003}, {0, W + 0.003}, {0, W + 0.001}, {R - 0.005, W}}, at, d.sk, {.cols = 26});
        lathe(d.m("paint"), {{0.088, P}, {0.083, P}}, at, d.sk, {.cols = 26});
        for (int i = 0; i < 8; i++) box(d.m("paint"), at * xf({0.045 * cos(i * TAU / 8), P, 0.045 * sin(i * TAU / 8)}, {0, i * -TAU / 8, 0}), {0.03, 0.0008, 0.008}, d.sk);
        lathe(d.m("paint"), {{0.018, P}, {0, P}}, at, d.sk, {.cols = 12});
      }
      for (int i = 0; i < 5; i++) {
        if (d.worn >= 2 && i == 3) continue;
        const double q = ((i + 0.5) / 5) * TAU;
        const Vec3 c = Vec3(R * cos(q), 0, R * sin(q)).applyMatrix4(at);
        for (int s : {-1, 1}) lathe(d.m("metal"), {{0, 0.0014}, {0.005, 0.0016}, {0.0155, 0}, {0.0155, -0.0008}, {0.005, 0.0006}, {0, 0.0004}}, xf({c.x + s * 0.0042, c.y, c.z}, {0, 0, 90 * DEG + s * 0.12}), d.sk, {.cols = 12});
      }
    },
  });

  reg({
    .id = "smallharp",
    .label = "Small harp",
    .about = "A harp for the lap or the arm, 62 cm high: its curved pillar in the left fist, the neck over it with a row of pegs, the sound box slanting away towards the palm (-Z) and twelve strings between. `Strum`.",
    .kind = "toy",
    .filed = filed("ancient medieval-machine norse europe africa nile | fantasy"),
    .channels = {{"main", {.label = "Wood", .color = "#8a5530", .kind = "plastic"}}, {"box", {.label = "Sound box", .color = "#b9824a", .kind = "plastic"}}, {"trim", {.label = "Pegs", .color = "#d8d0b8", .kind = "metal"}}, {"string", {.label = "Strings", .color = "#efe6cc", .kind = "plastic", .ink = false}}, {"gold", {.label = "Carving", .color = "#c9a040", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.012 * d.hand;
      const Vec3 foot(0, -0.36, -0.05), top(0, 0.2, -0.02), far(0, 0.1, -0.29);
      // the pillar bows out ahead and carries a carved head; the neck dips and rises; the box runs from the foot to the far end of the neck
      sweep(d.m("main"), {foot, Vec3(0, -0.2, 0.004), Vec3(0, -0.05, 0), Vec3(0, 0.06, 0), Vec3(0, 0.15, 0.004), top}, [&](double f) { return r * (1.12 - 0.2 * sin(PI * f)); }, d.sk, {.cols = 9, .caps = true});
      sweep(d.m("main"), {top + Vec3(0, 0.005, 0.02), Vec3(0, 0.165, -0.08), Vec3(0, 0.115, -0.16), Vec3(0, 0.1, -0.23), far}, Girth(0.0125, 0.0155), d.sk, {.cols = 8, .caps = true});
      const Vec3 beast = top + Vec3(0, 0.018, 0.026);
      ball(d.m("gold"), xf(beast.toArray(), {0.5, 0, 0}, {0.016, 0.018, 0.026}), d.sk, {.rows = 6, .cols = 9});
      cut(d.m("gold"), d.sk, {{0, 0.01}, {0.012, 0.03}, {0.004, 0.042}, {-0.012, 0.02}}, 0.006, {.m = xf({0, beast.y, beast.z - 0.01}) * EDGE});
      const Vec3 dir = (far - foot).normalize(), nrm = Vec3(0, dir.z, -dir.y).negate();
      const double L = far.distanceTo(foot);
      const auto on = [&](double f, double o = 0) { return foot.clone().addScaledVector(dir, f * L).addScaledVector(nrm, o); };
      sweep(d.m("box"), {on(0, -0.012), on(0.06, -0.018), on(0.5, -0.016), on(0.94, -0.012), on(1, -0.008)}, [](double f) { return Girth(lerp(0.062, 0.03, f) * (f < 0.03 ? 0.7 : 1), lerp(0.034, 0.018, f)); }, d.sk, {.cols = 10, .caps = true, .up = nrm});
      for (double f : {0.28, 0.62}) for (double x : {-0.022, 0.022}) lathe(d.m("main"), {{0.0085, 0}, {0, 0.0006}}, along(on(f, 0.0175 - 0.01 * f) + Vec3(x * (1.2 - f * 0.6), 0, 0), nrm), d.sk, {.cols = 10});
      for (int i = 0; i < 12; i++) {
        if (d.worn >= 2 && (i == 4 || (d.worn >= 3 && i % 5 == 0))) continue;
        const double f = i / 11.0, nz = lerp(-0.04, -0.27, f), ny = nz > -0.16 ? lerp(0.155, 0.108, (nz + 0.04) / -0.12) : lerp(0.108, 0.098, (nz + 0.16) / -0.11);
        sweep(d.m("string"), {on(lerp(0.16, 0.93, f), 0.014), Vec3(0.006, ny, nz)}, 0.0011, d.sk, {.cols = 3});
        cyl(d.m("trim"), xf({0.008, ny, nz}, {0, 0, 90 * DEG}), 0.0034, 0.0034, 0.026, d.sk, 6);
      }
      for (double y : {-0.12, 0.09}) rod(d.m("gold"), d.sk, r * 1.22, y - 0.006, y + 0.006, {.segs = 9});
    },
  });

  reg({
    .id = "trumpet",
    .label = "Trumpet",
    .about = "A brass trumpet with three valves: the right fist round the valves with its fingers over their tops, the mouthpiece 23 cm behind it (-Z) and the bell 30 cm ahead (+Z), the tube 6 cm over the fist. `PlayTrumpet`.",
    .kind = "toy",
    .filed = filed("steam-modern"),
    .channels = {{"main", {.label = "Brass", .color = "#d9ad48", .kind = "metal"}}, {"trim", {.label = "Valves & mouthpiece", .color = "#d5dade", .kind = "metal"}}, {"dark", {.label = "Finger rings", .color = "#8f6f2c", .kind = "metal"}}},
    .grip = "handle",
    .thick = FistGirth(0.021, 0.064),
    .build = [](const PropDraw& d) {
      const double y = TRUMPET.mouth[1], mz = TRUMPET.mouth[2];
      const auto tube = [&](const List<Vec3>& pts) { sweep(d.m("main"), pts, 0.0062, d.sk, {.cols = 7, .caps = true}); };
      // the valves, side by side along Z through the fist, their caps and the finger buttons over them
      for (int i = 0; i < 3; i++) {
        const double z = std::array{-0.022, 0.0, 0.022}[i], stuck = d.worn >= 2 && i == 1 ? 0.012 : 0;
        cyl(d.m("main"), xf({0, 0.002, z}), 0.0102, 0.0102, 0.108, d.sk, 10);
        for (double e : {0.058, -0.054}) cyl(d.m("trim"), xf({0, e, z}), 0.0112, 0.0112, 0.008, d.sk, 10);
        rod(d.m("trim"), d.sk, 0.0032, 0.06, 0.078 - stuck, {.z = z});
        cyl(d.m("trim"), xf({0, 0.08 - stuck, z}), 0.0078, 0.0078, 0.004, d.sk, 10);
      }
      // the lead pipe from the mouthpiece, round the bow ahead and back into the valves; the bell's own tube back round behind and out ahead
      tube({Vec3(0.012, y, mz + 0.045), Vec3(0.014, y, -0.08), Vec3(0.014, y, 0.1), Vec3(0.014, y - 0.012, 0.142), Vec3(0.014, y - 0.045, 0.15), Vec3(0.014, 0.0, 0.142), Vec3(0.012, -0.012, 0.1), Vec3(0.006, -0.014, 0.03)});
      tube({Vec3(-0.004, -0.014, -0.028), Vec3(-0.012, -0.014, -0.1), Vec3(-0.014, 0.0, -0.142), Vec3(-0.014, y - 0.03, -0.15), Vec3(-0.014, y - 0.006, -0.138), Vec3(-0.013, y + 0.002, -0.1), Vec3(-0.006, y + 0.004, 0.06)});
      sweep(d.m("trim"), {Vec3(0, y, mz), Vec3(0.004, y, mz + 0.03), Vec3(0.012, y, mz + 0.05)}, [](double f) { return 0.0058 - 0.0016 * sin(PI * f); }, d.sk, {.cols = 8});
      lathe(d.m("trim"), {{0.005, 0.03}, {0.0068, 0.014}, {0.0124, 0.004}, {0.0132, 0}, {0.0105, -0.0012}, {0.003, 0.009}}, along(Vec3(0, y, mz), Vec3(0, 0, 1)), d.sk, {.cols = 12});
      const double dent = d.worn >= 3 ? 0.007 : 0;
      lathe(d.m("main"), {{0.0062, 0.04}, {0.0074, 0.12}, {0.011, 0.19}, {0.019, 0.24}, {0.034, 0.275}, {0.061, 0.302}, {0.063, 0.304}, {0.061, 0.306}, {0.032, 0.279}, {0.012, 0.215}, {0, 0.18}}, along(Vec3(-0.004, y + 0.004, 0), Vec3(0, 0, 1)), d.sk, {.cols = 20, .warp = [dent](Vec3& q, double a, int i) { if (i > 4 && i < 9) q.x += dent * max(0, cos(a - 1)); }});
      for (double z : {-0.06, 0.066}) sweep(d.m("main"), {Vec3(0.014, y, z), Vec3(-0.012, y + 0.003, z)}, 0.003, d.sk, {.cols = 5});
      sweep(d.m("main"), {Vec3(0.014, y, 0.104), Vec3(0.013, -0.012, 0.1)}, 0.0075, d.sk, {.cols = 7, .up = Vec3(0, 0, 1)});  // what the left hand is round
      List<Vec3> hoop;
      for (const auto& [z, q] : arc(0, y - 0.017, 0.012, 20, 330, 12)) hoop.emplace_back(0.014, q, z + 0.104);
      sweep(d.m("dark"), hoop, 0.0024, d.sk, {.cols = 5});
      sweep(d.m("dark"), {Vec3(0.0, y + 0.006, 0.03), Vec3(-0.004, y + 0.02, 0.034), Vec3(-0.004, y + 0.02, 0.05)}, 0.0026, d.sk, {.cols = 5, .caps = true});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"mouth", TRUMPET.mouth}, {"other", TRUMPET.other}}; },
  });

  reg({
    .id = "panpipes",
    .label = "Pan pipes",
    .about = "Ten reeds from long to short, bound side by side with cord between two slats: the right hand has the longer end between its thumb and its flat fingers, the raft going on past the knuckles (+Z) to the other hand, 15 cm on, its open mouths 5 cm over the hands (+Y) and its near side to +X. `PlayPanpipes` slides it along the lips.",
    .kind = "toy",
    .filed = filed("ancient medieval-modern mediterranean americas europe eastasia | fantasy"),
    .channels = {{"main", {.label = "Reeds", .color = "#c9a45e", .kind = "straw"}}, {"slat", {.label = "Slats", .color = "#7a5230", .kind = "plastic"}}, {"trim", {.label = "Cord", .color = "#a8382e", .kind = "cloth"}}},
    .grip = "handle",
    .thick = 0.02,
    .wide = true,
    .build = [](const PropDraw& d) {
      const int N = 10;
      const double W = 2 * PANPIPES.half;
      for (int i = 0; i < N; i++) {
        const double k = i / (N - 1.0), z = k * W, L = lerp(0.17, 0.065, k) - (d.worn >= 3 && i == 3 ? 0.04 : 0), r = 0.0084 - 0.0012 * (double(i) / N);
        cyl(d.m("main"), xf({0, 0.05 - L / 2, z}), r, r, L, d.sk, 8);
        lathe(d.m("slat"), {{r * 0.66, 0.0506}, {0, 0.0502}}, xf({0, 0, z}), d.sk, {.cols = 8});
        if (L > 0.1) cyl(d.m("main"), xf({0, 0.05 - L * 0.62, z}), r * 1.12, r * 1.12, 0.0036, d.sk, 8);
      }
      for (int s : {-1, 1}) for (const auto& [y, tilt] : Line{{0.018, 0}, {-0.012, 0.1}}) box(d.m("slat"), xf({s * 0.0094, y + tilt * 0.1, W / 2}, {-tilt, 0, 0}), {0.0036, 0.0095, W + 0.018}, d.sk);
      for (int i = 0; i < 5; i++) if (d.worn < 2 || i != 2) for (int s : {-1, 1}) box(d.m("trim"), xf({s * 0.0116, 0.018, 0.008 + i * 0.034}, {-0.55, 0, 0}), {0.0022, 0.02, 0.0028}, d.sk);
      for (double e : {-0.0088, W + 0.0088}) sweep(d.m("trim"), {Vec3(0.012, 0.02, e), Vec3(0, 0.02, e + sign(e) * 0.003), Vec3(-0.012, 0.02, e)}, 0.0024, d.sk, {.cols = 4});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"mouth", PANPIPES.mouth}, {"other", {0, 0, 2 * PANPIPES.half}}}; },
  });

  reg({
    .id = "boneflute",
    .label = "Bone flute",
    .about = "A flute cut from the wing bone of a great bird, 34 cm long with five holes: held as the `pipe` is, its notched mouth 20 cm out past the thumb. The first music there is. `PlayPipe`.",
    .kind = "toy",
    .filed = filed("prehistoric ancient | norse steppe americas fantasy"),
    .channels = {{"main", {.label = "Bone", .color = "#e2d8bd", .kind = "plastic"}}, {"dark", {.label = "Holes & cuts", .color = "#4a3a2a", .kind = "felt"}}, {"wrap", {.label = "Sinew", .color = "#a5743f", .kind = "straw"}}},
    .grip = "handle",
    .thick = 0.0176,
    .build = [](const PropDraw& d) {
      sweep(d.m("main"), yz({{-0.14, -0.004}, {-0.06, 0.001}, {0.04, 0.002}, {0.13, 0.0}, {0.2, -0.002}}), [](double f) { const double k = 1 + 0.3 * pow(abs(2 * f - 1), 3); return Girth(0.0088 * k, 0.0078 * k); }, d.sk, {.cols = 9, .caps = true});
      for (int i = 0; i < 5; i++) lathe(d.m("dark"), {{0.0033, 0}, {0, 0.0004}}, along(Vec3(0, -0.07 + i * 0.034 + (i > 2 ? 0.01 : 0), 0.0096), Vec3(0, 0, 1)), d.sk, {.cols = 7});
      cut(d.m("dark"), d.sk, {{-0.004, 0}, {0.004, 0}, {0.0026, -0.009}, {-0.0026, -0.009}}, 0.001, {.m = xf({0, 0.2015, 0.0088})});
      lathe(d.m("dark"), {{0.0052, 0.2012}, {0, 0.2008}}, FLAT, d.sk, {.cols = 8});
      for (double y : d.worn >= 2 ? Doubles{0.15} : Doubles{-0.122, -0.115, 0.15, 0.157}) rod(d.m("wrap"), d.sk, 0.0106, y - 0.003, y + 0.003);
      for (int i = 0; i < 6; i++) box(d.m("dark"), xf({0, 0.098 + i * 0.006, 0.0088}, {0, 0, i % 2 ? 0.5 : -0.5}), {0.008, 0.001, 0.0012}, d.sk);
    },
  });

  reg({
    .id = "conch",
    .label = "Conch",
    .about = "A great spiral shell with its point cut off to blow through: the fist round it with its fingers in the lip, the mouth end 9 cm out past the thumb, the wide pink opening to +Z. `BlowHorn`.",
    .kind = "toy",
    .filed = filed("prehistoric ancient medieval-steam southseas americas southasia eastasia | fantasy"),
    .channels = {{"main", {.label = "Shell", .color = "#e6cfae", .kind = "plastic"}}, {"lip", {.label = "Mouth", .color = "#e59a86", .kind = "plastic"}}, {"band", {.label = "Bands", .color = "#a5683c", .kind = "plastic"}}, {"trim", {.label = "Mouthpiece & cord", .color = "#c9a040", .kind = "metal"}}},
    .grip = "handle",
    .thick = FistGirth(0.06, 0.048),
    .wide = true,
    .build = [](const PropDraw& d) {
      // turned about Y: the spire above the fist, a shoulder with knobs, the body narrowing to a canal under the hand
      const auto knob = [](Vec3& q, double a, int i) {
        if (i == 4 || i == 5) {
          const double k = 1 + 0.16 * pow(max(0, cos(a * 7)), 2);
          q.x *= k, q.z *= k;
        }
        const double w = 1 + 0.05 * sin(a + i * 1.1);
        q.x *= w, q.z *= w;
      };
      lathe(d.m("main"), {{0.0085, 0.078}, {0.014, 0.068}, {0.013, 0.063}, {0.026, 0.05}, {0.05, 0.026}, {0.055, 0.014}, {0.048, -0.006}, {0.036, -0.05}, {0.022, -0.098}, {0.012, -0.135}, {0, -0.142}}, xf({0, 0, 0.012}), d.sk, {.cols = 21, .warp = knob});
      for (const auto& [y, r] : Line{{0.004, 0.0535}, {-0.022, 0.0445}, {-0.046, 0.0378}}) lathe(d.m("band"), {{r - 0.002, y + 0.005}, {r + 0.0012, y}, {r - 0.003, y - 0.005}}, xf({0, 0, 0.012}), d.sk, {.cols = 21});
      // the lip, a leaf thrown open to the front and one side, pink within
      const List<Vec3> edge = {{0.02, 0.034, 0.038}, {0.03, 0.022, 0.066}, {0.034, -0.008, 0.078}, {0.032, -0.05, 0.07}, {0.026, -0.094, 0.048}, {0.012, -0.128, 0.026}};
      const List<Vec3> root = {{0.004, 0.03, 0.04}, {-0.002, 0.016, 0.054}, {-0.004, -0.012, 0.05}, {-0.004, -0.05, 0.042}, {0, -0.092, 0.03}, {0.004, -0.126, 0.02}};
      const Vec3 out(0.62, 0, -0.78);
      const auto leaf = [&](const char* ch, double off, double k) {
        List<Vec3> mid;
        for (int i = 0; i < 6; i++) mid.push_back((edge[i] + root[i]).multiplyScalar(0.5).addScaledVector(out, off));
        sweep(d.m(ch), mid, [&, k](double f) {
          const int i = min(4, int(floor(f * 5)));
          const double g = f * 5 - i;
          return Girth(0.0024, k * lerp(edge[i].distanceTo(root[i]), edge[i + 1].distanceTo(root[i + 1]), g) * 0.5);
        }, d.sk, {.cols = 8, .caps = true, .up = out});
      };
      leaf("main", 0.0022, 1.06);
      leaf("lip", -0.0012, 0.95);
      lathe(d.m("trim"), {{0.0092, 0.07}, {0.0098, 0.086}, {0.0118, 0.092}, {0.0078, 0.093}, {0.0045, 0.082}}, xf({0, 0, 0.006}), d.sk, {.cols = 10});
      if (d.worn < 2) sweep(d.m("trim"), {Vec3(0.01, 0.072, 0), Vec3(-0.02, 0.058, -0.028), Vec3(-0.034, 0.03, -0.046), Vec3(-0.034, -0.02, -0.05), Vec3(-0.024, -0.07, -0.036), Vec3(-0.008, -0.11, -0.012), Vec3(0.0, -0.13, 0.006)}, 0.0022, d.sk, {.cols = 4});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"mouth", {0, 0.093, 0.004}}}; },
  });

  reg({
    .id = "chesspiece",
    .label = "Chess piece",
    .about = "The knight of a chess set, 9 cm tall, held by its neck between thumb and forefinger, its foot down (-Y) and its muzzle to +Z. Its square is a spot of it (`foot`). `Give`, `Take`.",
    .kind = "toy",
    .filed = filed("medieval-modern"),
    .channels = {{"main", {.label = "Piece", .color = "#e6d9b8", .kind = "plastic"}}, {"trim", {.label = "Turned rings", .color = "#b08d55", .kind = "plastic"}}, {"felt", {.label = "Felt", .color = "#3f6b4a", .kind = "felt"}}},
    .grip = "item",
    .pinch = true,
    .build = [](const PropDraw& d) {
      const double B = -0.058;
      lathe(d.m("main"), {{0.0165, B + 0.002}, {0.0175, B + 0.007}, {0.013, B + 0.014}, {0.0095, B + 0.02}, {0.0105, B + 0.026}, {0.007, B + 0.03}, {0, B + 0.03}}, FLAT, d.sk, {.cols = 14});
      lathe(d.m("felt"), {{0.0155, B + 0.002}, {0.0155, B}, {0, B}}, FLAT, d.sk, {.cols = 14});
      lathe(d.m("trim"), {{0.0172, B + 0.008}, {0.0158, B + 0.0095}, {0.0172, B + 0.011}}, FLAT, d.sk, {.cols = 14});
      const Line ear = d.worn >= 3 ? Line{} : Line{{0.0015, B + 0.084}};
      cut(d.m("main"), d.sk, joined({{{-0.009, B + 0.029}, {0.0075, B + 0.029}, {0.0055, B + 0.038}, {0.0028, B + 0.046}, {0.0105, B + 0.045}, {0.0165, B + 0.05}, {0.0145, B + 0.059}, {0.007, B + 0.069}, {0.0025, B + 0.077}}, ear, {{-0.003, B + 0.077}, {-0.0098, B + 0.069}, {-0.0125, B + 0.054}, {-0.0115, B + 0.04}}}), 0.0115, {.m = EDGE});
      for (int s : {-1, 1}) {
        ball(d.m("trim"), xf({s * 0.0058, B + 0.0625, 0.0048}, {0, 0, 0}, {0.001, 0.0016, 0.0016}), d.sk, {.rows = 3, .cols = 5});
        for (int i = 0; i < 4; i++) box(d.m("trim"), xf({s * 0.0058, B + 0.042 + i * 0.0085, -0.008 - 0.0012 * sin(i)}, {0.5, 0, 0}), {0.0008, 0.0055, 0.0014}, d.sk);
      }
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, -0.058, 0}}}; },
  });

  reg({
    .id = "tennisracket",
    .label = "Tennis racket",
    .about = "A racket 66 cm long with a bound grip in the fist: the middle of its strings 43 cm out past the thumb, its face to +Z, which is what meets the ball. `Serve`; `Attack`.",
    .kind = "toy",
    .filed = filed("machine modern scifi"),
    .channels = {{"main", {.label = "Frame", .color = "#b8342c", .kind = "plastic"}}, {"grip", {.label = "Grip", .color = "#24262b", .kind = "leather"}}, {"string", {.label = "Strings", .color = "#f0ead2", .kind = "plastic", .ink = false}}, {"trim", {.label = "Trim", .color = "#e8e8e4", .kind = "plastic"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0145 * d.hand, M = RACKET.mid, A = RACKET.a, B = RACKET.b;
      List<Vec3> hoop, band;
      for (const auto& [x, y] : circle(0, 0, 1, 28)) hoop.emplace_back(A * x, M + B * y, 0);
      bound(d, "grip", "trim", r, -0.085, 0.075, 5);
      lathe(d.m("trim"), {{0, -0.094}, {r * 1.3, -0.092}, {r * 1.24, -0.08}, {r, -0.076}}, FLAT, d.sk, {.cols = 8});
      sweep(d.m("main"), hoop, Girth(0.0056, 0.0105), d.sk, {.closed = true, .cols = 6, .up = Vec3(0, 0, 1)});
      const Vec3 mid(0, M, 0);
      for (int i = 3; i < 12; i++) band.push_back((hoop[i] - mid).multiplyScalar(1.046).add(mid));
      sweep(d.m("trim"), band, Girth(0.0014, 0.006), d.sk, {.cols = 4, .caps = true, .up = Vec3(0, 0, 1)});
      for (int s : {-1, 1}) sweep(d.m("main"), {Vec3(s * 0.006, 0.07, 0), Vec3(s * 0.014, 0.15, 0), Vec3(s * 0.045, 0.24, 0), Vec3(s * 0.085, 0.305, 0)}, [](double f) { return Girth(0.0068 - 0.001 * f, 0.0105); }, d.sk, {.cols = 6, .caps = true, .up = Vec3(0, 0, 1)});
      for (int i = -5; i <= 5; i++) {
        const double x = i * 0.0215, h = B * sqrt(1 - pow(x / A, 2)) - 0.003;
        if (d.worn < 3 || i != 1) sweep(d.m("string"), {Vec3(x, M - h, 0), Vec3(x, M + h, 0)}, 0.0011, d.sk, {.cols = 3});
      }
      for (int i = -6; i <= 6; i++) {
        const double y = i * 0.0235, w = A * sqrt(1 - pow(y / B, 2)) - 0.003;
        if (d.worn < 2 || i != -2) sweep(d.m("string"), {Vec3(-w, M + y, 0.0006), Vec3(w, M + y, 0.0006)}, 0.0011, d.sk, {.cols = 3});
      }
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"face", {0, RACKET.mid, 0}}}; },
  });

  reg({
    .id = "golfclub",
    .label = "Golf club",
    .about = "An iron, 1.03 m long, swung with both hands: the lower fist here, the other on the grip above it (-Y), the head 86 cm out past the thumb with its toe to +X and its face to +Z, which is where the ball goes. `Swing`; `Attack`.",
    .kind = "toy",
    .filed = filed("steam-modern"),
    .channels = {{"main", {.label = "Shaft", .color = "#b9bfc4", .kind = "metal"}}, {"head", {.label = "Head", .color = "#8f979d", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#24262b", .kind = "rubber"}}, {"trim", {.label = "Ferrule", .color = "#b8342c", .kind = "plastic"}}},
    .grip = "handle",
    .thick = 0.025,
    .build = [](const PropDraw& d) {
      const double L = GOLFCLUB, k = min(1.1, max(0.9, d.hand));
      lathe(d.m("grip"), {{0, -0.17}, {0.0148 * k, -0.168}, {0.0138 * k, -0.155}, {0.0095, 0.095}, {0.0072, 0.1}}, FLAT, d.sk, {.cols = 8});
      sweep(d.m("main"), yz({{0.09, 0}, {0.5, d.worn >= 3 ? 0.012 : 0}, {L - 0.045, 0}}), [](double f) { return 0.0062 - 0.0016 * f; }, d.sk, {.cols = 7});
      rod(d.m("trim"), d.sk, 0.0066, L - 0.09, L - 0.062);
      rod(d.m("head"), d.sk, 0.0068, L - 0.064, L + 0.004);
      // the blade: broad at the toe, leaned back so that the ball rises, lines across its face
      const Mat4 o = xf({0, L, 0}, {0.38, 0, 0});
      cut(d.m("head"), d.sk, {{-0.008, -0.012}, {0.02, -0.018}, {0.062, -0.036}, {0.074, -0.03}, {0.078, 0.006}, {0.07, 0.022}, {0.02, 0.022}, {-0.006, 0.016}}, 0.0085, {.m = o});
      cut(d.m("head"), d.sk, {{-0.004, 0.008}, {0.072, 0.008}, {0.07, 0.023}, {0.018, 0.023}, {-0.006, 0.017}}, 0.017, {.m = o * xf({0, 0, -0.003})});
      for (int i = 0; i < 5; i++) box(d.m("trim"), o * xf({0.036, -0.018 + i * 0.007, 0.0044}), {0.04, 0.0013, 0.0006}, d.sk);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"face", {0.036, GOLFCLUB, 0.005}}}; },
  });

  reg({
    .id = "hockeystick",
    .label = "Hockey stick",
    .about = "A long flat stick of laminated wood with a taped blade at its foot, played with both hands: the lower fist here, the other near the top of it, 40 cm on (-Y), the blade 88 cm out past the thumb and lying to +X, its face to +Z. `Swing`, `Attack`.",
    .kind = "toy",
    .filed = filed("machine modern scifi wasteland"),
    .channels = {{"main", {.label = "Wood", .color = "#c9a56a", .kind = "plastic"}}, {"tape", {.label = "Tape", .color = "#22252a", .kind = "cloth"}}, {"trim", {.label = "Stripes", .color = "#2f5fa8", .kind = "plastic"}}},
    .grip = "handle",
    .thick = 0.025,
    .build = [](const PropDraw& d) {
      const double L = 0.86;
      box(d.m("main"), xf({0, (L - 0.44) / 2, 0}), {0.0235, L + 0.44, 0.0165}, d.sk);
      for (int i = 0; i < 6; i++) box(d.m("tape"), xf({0, -0.425 + i * 0.024, 0}), {0.0255, 0.02, 0.0185}, d.sk);
      for (double y : {0.3, 0.34, 0.38}) box(d.m("trim"), xf({0, y, 0}), {0.0245, 0.02, 0.0175}, d.sk);
      // the blade bends out of the shaft and is a little hollow to the side it plays with
      sweep(d.m("main"), {Vec3(0, L - 0.03, 0), Vec3(0.006, L + 0.02, 0), Vec3(0.05, L + 0.034, 0.002), Vec3(0.13, L + 0.03, 0.007), Vec3(d.worn >= 3 ? 0.2 : 0.26, L + 0.02, 0.018)}, [](double f) { return Girth(lerp(0.016, 0.036, min(1, f * 1.8)), 0.0062); }, d.sk, {.cols = 6, .caps = true, .up = Vec3(0, 1, 0)});
      for (int i = 0; i < (d.worn >= 2 ? 4 : 7); i++) {
        const double x = 0.07 + i * 0.026;
        box(d.m("tape"), xf({x, L + 0.031 - 0.00035 * i * i, 0.003 + x * x * 0.2}, {0, -0.05 - 0.02 * i, -0.02}), {0.0225, 0.075, 0.0142}, d.sk);
      }
    },
  });

  reg({
    .id = "foil",
    .label = "Fencing foil",
    .about = "A fencer's practice sword: a square slender blade 88 cm out past the thumb with a button on its point, a round guard and a cord-bound grip. `Lunge`, `Stab`, `Attack`.",
    .kind = "weapon",
    .filed = filed("sail-modern"),
    .channels = {{"blade", {.label = "Blade", .color = "#c3cad0", .kind = "metal"}}, {"guard", {.label = "Guard", .color = "#aeb5bb", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#ded6c2", .kind = "cloth"}}, {"trim", {.label = "Pad & button", .color = "#b8342c", .kind = "felt"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0115 * d.hand, E = d.worn >= 3 ? 0.62 : 0.88;
      bound(d, "grip", "guard", r, -0.075, 0.052, 6);
      lathe(d.m("guard"), {{0, -0.1}, {0.011, -0.097}, {0.0128, -0.086}, {r * 0.9, -0.074}}, FLAT, d.sk, {.cols = 9});
      lathe(d.m("guard"), {{0, 0.063}, {0.03, 0.062}, {0.046, 0.055}, {0.0555, 0.044}, {0.057, 0.045}, {0.047, 0.0575}, {0.03, 0.0655}, {0, 0.0665}}, FLAT, d.sk, {.cols = 20});
      lathe(d.m("trim"), {{0.042, 0.054}, {0.03, 0.058}, {r, 0.0585}, {r, 0.055}, {0.036, 0.053}}, FLAT, d.sk, {.cols = 16});
      sweep(d.m("blade"), yz({{0.064, 0}, {0.3, 0.001}, {0.6 * (E / 0.88), 0.004}, {E, 0.001}}), [](double f) { return 0.0048 - 0.0028 * f; }, d.sk, {.cols = 4, .caps = true});
      if (d.worn < 3) ball(d.m("trim"), xf({0, E, 0.001}, {0, 0, 0}, {0.0042, 0.0055, 0.0042}), d.sk, {.rows = 4, .cols = 7});
    },
  });

  reg({
    .id = "barbell",
    .label = "Barbell",
    .about = "A steel bar 1.66 m long with a big and a small plate at each end, in both fists: the right one here with the bar going on past its thumb (+Y) to the other, 56 cm on. `PressBar` puts it up overhead.",
    .kind = "load",
    .filed = filed("machine modern scifi"),
    .channels = {{"main", {.label = "Bar", .color = "#b5bcc2", .kind = "metal"}}, {"plate", {.label = "Plates", .color = "#2b2e33", .kind = "rubber"}}, {"trim", {.label = "Small plates", .color = "#b8342c", .kind = "rubber"}}, {"collar", {.label = "Collars", .color = "#8f979d", .kind = "metal"}}},
    .grip = "handle",
    .thick = 0.0284,
    .build = [](const PropDraw& d) {
      const double C = BARBELL.apart / 2, H = BARBELL.length / 2;
      rod(d.m("main"), d.sk, 0.0138, C - H, C + H, {.segs = 10});
      for (int s : {-1, 1}) {
        const auto y = [&](double in) { return C + s * (H - in); };
        cyl(d.m("collar"), xf({0, y(0.14), 0}), 0.023, 0.023, 0.27, d.sk, 12);
        cyl(d.m("collar"), xf({0, y(0.275), 0}), 0.034, 0.034, 0.016, d.sk, 14);
        lathe(d.m("plate"), {{0.024, -0.021}, {0.05, -0.021}, {0.056, -0.014}, {0.14, -0.014}, {0.148, -0.022}, {0.176, -0.022}, {0.18, -0.016}, {0.18, 0.016}, {0.176, 0.022}, {0.148, 0.022}, {0.14, 0.014}, {0.056, 0.014}, {0.05, 0.021}, {0.024, 0.021}}, xf({0, y(0.243), 0}), d.sk, {.cols = 26});
        lathe(d.m("trim"), {{0.024, -0.016}, {0.1, -0.016}, {0.106, -0.01}, {0.106, 0.01}, {0.1, 0.016}, {0.024, 0.016}}, xf({0, y(0.203), 0}), d.sk, {.cols = 22});
        cyl(d.m("collar"), xf({0, y(0.176), 0}), 0.032, 0.032, 0.018, d.sk, 10);
        sweep(d.m("collar"), {Vec3(0.03, y(0.176), 0), Vec3(0.052, y(0.176), 0.012)}, 0.005, d.sk, {.cols = 5, .caps = true});
      }
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"other", {0, BARBELL.apart, 0}}}; },
  });

  reg({
    .id = "trophy",
    .label = "Trophy",
    .about = "A tall gilt cup with two handles and a lid with a star on it, on a dark foot with a plate for the names: held round its stem, 31 cm in all, its foot 11 cm under the fist. `Toast` lifts it to the crowd; `Give`, `Take`.",
    .kind = "token",
    .filed = filed("steam-modern scifi"),
    .channels = {{"main", {.label = "Gilt", .color = "#dcb04a", .kind = "metal"}}, {"foot", {.label = "Foot", .color = "#3a2a22", .kind = "plastic"}}, {"plate", {.label = "Plate", .color = "#d9dde0", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0125 * d.hand;
      lathe(d.m("foot"), {{0, -0.115}, {0.044, -0.115}, {0.044, -0.078}, {0.038, -0.072}, {0, -0.072}}, FLAT, d.sk, {.cols = 16});
      box(d.m("plate"), xf({0, -0.096, 0.0425}), {0.036, 0.018, 0.004}, d.sk);
      lathe(d.m("main"), {{0.034, -0.072}, {0.03, -0.066}, {r * 1.2, -0.052}, {r, -0.04}, {r, 0.036}, {r * 1.5, 0.044}, {r * 1.1, 0.052}, {0.026, 0.064}, {0.046, 0.09}, {0.053, 0.125}, {0.05, 0.142}, {0.054, 0.146}, {0.05, 0.149}, {0, 0.149}}, FLAT, d.sk, {.cols = 18});
      for (int s : {-1, 1}) if (d.worn < 3 || s > 0) sweep(d.m("main"), {Vec3(s * 0.05, 0.132, 0), Vec3(s * 0.076, 0.14, 0), Vec3(s * 0.088, 0.118, 0), Vec3(s * 0.076, 0.088, 0), Vec3(s * 0.05, 0.078, 0), Vec3(s * 0.038, 0.078, 0)}, [](double f) { return 0.005 - 0.0016 * abs(2 * f - 1); }, d.sk, {.cols = 6, .caps = true});
      if (d.worn < 2) {
        lathe(d.m("main"), {{0.051, 0.148}, {0.044, 0.158}, {0.02, 0.17}, {0.007, 0.174}, {0.0055, 0.182}, {0, 0.182}}, FLAT, d.sk, {.cols = 18});
        Line star;
        for (int i = 0; i < 10; i++) {
          const double a = (i / 10.0) * TAU + PI / 2, q = i % 2 ? 0.0065 : 0.0152;
          star.push_back({q * cos(a), 0.194 + q * sin(a)});
        }
        cut(d.m("main"), d.sk, star, 0.005);
      }
      for (int i = 0; i < 12; i++) {
        const double a = (i / 12.0) * TAU;
        ball(d.m("main"), xf({0.0385 * cos(a), 0.0795, 0.0385 * sin(a)}, {0, -a, 0}, {0.004, 0.0105, 0.0052}), d.sk, {.rows = 4, .cols = 6});
      }
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, -0.115, 0}}}; },
  });
}
}  // namespace fx
