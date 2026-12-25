#include "ranged.h"

// What is shot with, age by age, in the two frames the clips have: the pistol's and the rifle's.

namespace fx::props {

void guard(Sink& sink, const Skin& sk) {
  sweep(sink, {{0, 0.034, 0.04}, {0, 0.004, 0.05}, {0, 0, 0.08}, {0, 0.014, 0.108}, {0, 0.034, 0.112}}, Girth(0.007, 0.003), sk, {.cols = 4, .up = Vec3(1, 0, 0)});
  box(sink, xf({0, 0.022, 0.072}, {-20 * DEG, 0, 0}), {0.006, 0.022, 0.006}, sk);
}

void arrow(Sink& shaft, Sink& fletch, Sink& point, const Skin& sk, const Mat4& at, double len, int worn) {
  cyl(shaft, at * xf({0, len / 2, 0}), 0.0055, 0.0055, len, sk, 5);
  cyl(shaft, at * xf({0, 0.004, 0}), 0.007, 0.007, 0.012, sk, 5);
  for (int i = 0; i < (worn >= 3 ? 2 : 3); i++) box(fletch, at * xf({0, 0.075, 0}, {0, (i / 3.0) * TAU + 0.5, 0}) * xf({0.011, 0, 0}, {0, 0, -0.12}), {0.016, 0.085, 0.0016}, sk);
  lathe(point, {{0.006, 0}, {0.013, 0.012}, {0.009, 0.03}, {0, 0.062}}, at * xf({0, len - 0.012, 0}), sk, {.cols = 4});
}

namespace {

/** What lies along the barrel: a lathe's own axis, turned to +Z. */
const V3 AHEAD{90 * DEG, 0, 0};
/** Where the tip of a limb goes at full draw: toward the other tip, and back. */
constexpr V2 BENT{0.085, 0.14};

/** The trigger guard of the pistols of later on: a flat loop under the body, `z` ahead of it more or less. */
void loop(Sink& sink, const Skin& sk, double z0, double z1, double z2, double z3) { sweep(sink, {{0, 0.03, z0}, {0, 0.004, z1}, {0, 0.012, z2}, {0, 0.034, z3}}, Girth(0.006, 0.003), sk, {.cols = 4, .up = Vec3(1, 0, 0)}); }

/** The points a long gun has for whoever asks. */
Spots longGun(const SpotsFor&) { return {{"muzzle", RIFLE.muzzle}, {"fore", RIFLE.fore}}; }
Spots handGun(const SpotsFor&) { return {{"muzzle", PISTOL.muzzle}}; }

/** One stave for all bows: `H` is half its length, `plain` the round stave of a longbow, `curl` how far the ears of a horseman's bow turn away. */
void bowOf(const char* id, const char* label, const char* about, const char* at, double H, bool plain, double curl = 0) {
  reg({
    .id = id,
    .label = label,
    .about = about,
    .kind = "weapon",
    .filed = filed(at),
    .channels = {{"main", {.label = "Limbs", .color = "#8a5a32", .kind = "plastic"}}, {"grip", {.label = "Grip", .color = "#4a3020", .kind = "leather"}}, {"trim", {.label = "Tips", .color = "#d8cba6", .kind = "plastic"}}, {"cord", {.label = "String", .color = "#e6dcc0", .kind = "straw"}}, {"arrow", {.label = "Arrow shaft", .color = "#c9a56c", .kind = "plastic"}}, {"fletch", {.label = "Feathers", .color = "#b8402e", .kind = "felt"}}, {"point", {.label = "Arrowhead", .color = "#8f979c", .kind = "metal"}}},
    .grip = "handle",
    .build = [=](const PropDraw& d) {
      const double B = BOW.brace, N = BOW.nock;
      const int n = curl ? 32 : 20;
      // (`curl`: the ears of a horseman's bow turn away from the string past four fifths of the limb)
      const auto bend = [&](double y) { const double u = abs(y) / H, e = max(0, (u - 0.72) / 0.28); return curl ? B * 1.06 * pow(min(u, 0.78) / 0.78, 1.35) - curl * e * e : B * pow(u, 1.7); };
      // the stave: thick and round in the fist, broad and flat down each limb, thin at the tips (a torn one is bound where it split)
      List<Vec3> stave;
      for (int i = 0; i <= n; i++) { const double y = -H + (2 * H * i) / n; stave.emplace_back(0, y, bend(y)); }
      sweep(d.m("main"), stave, [&](double f) {
        const double u = abs(2 * f - 1);
        return plain ? Girth(0.0128 - 0.0062 * u, 0.0135 * d.hand - 0.0068 * u) : Girth(0.0125 + 0.006 * sin(min(1, u * 2.2) * PI) - 0.0055 * u, 0.0125 * d.hand - 0.0075 * min(1, u * 1.6));
      }, d.sk, {.cols = 8, .caps = true, .up = Vec3(1, 0, 0)});
      rod(d.m("grip"), d.sk, 0.0152 * d.hand, -0.058, 0.058);
      for (int s : {-1, 1}) cyl(d.m("trim"), xf({0, s * (H - 0.012), bend(H - 0.012)}, {s * 0.36, 0, 0}), 0.0085, 0.0085, 0.034, d.sk, 6);
      if (d.worn >= 3) cyl(d.m("grip"), xf({0, 0.36, bend(0.36)}, {0.2, 0, 0}), 0.0175, 0.0175, 0.05, d.sk, 6);
      // the string from tip to tip through the nocking point, and the thread served round it there
      const auto ends = [&](int s) -> List<Vec3> {
        if (curl) return {{0, s * (H - 0.014), bend(H - 0.014) + 0.01}, {0, s * H * 0.86, bend(H * 0.86) + 0.012}, {0, s * H * 0.78, B + 0.012}};
        return {Vec3(0, s * (H - 0.016), B)};
      };
      List<Vec3> string = ends(-1);
      string.emplace_back(0, N, B);
      const List<Vec3> over = ends(1);
      string.insert(string.end(), over.rbegin(), over.rend());
      sweep(d.m("cord"), string, 0.0028, d.sk, {.cols = 4});
      cyl(d.m("cord"), xf({0, N, B}), 0.0042, 0.0042, 0.07, d.sk, 5);
      // the arrow on it, beside the stave over the fist, its head 62 cm out before the bow until it is drawn
      Sink& shaft = d.m("arrow");
      Sink& fletch = d.m("fletch");
      arrow(shaft, fletch, d.m("point"), d.sk, xf({-0.0185, N, B}, {-90 * DEG, 0, 0}), 0.78, d.worn);
    },
    .draws = PropDraws{
      .reach = BOW.reach,
      .nock = {0, BOW.nock, BOW.brace},
      .with = {"arrow", "fletch", "point"},
      .shift = [=](const Str& channel, const Vec3& p, Vec3& out) {
        const double N = BOW.nock, R = BOW.reach, s = sign(p.y);
        if (channel == "arrow" || channel == "fletch" || channel == "point") { out.set(0, 0, R); return; }
        // a limb bends from the grip out, as the square of how far out; the string is straight from each tip to the nock
        const bool string = channel == "cord" && abs(p.y) < H - 0.03;
        const double u = string ? 1 : pow(min(1, max(0, (abs(p.y) - 0.1) / (H - 0.1))), 2);
        const double w = string ? 1 - abs(p.y - N) / (p.y > N ? H - N : H + N) : 0;
        out.set(0, -s * BENT[0] * u * (1 - w), BENT[1] * u * (1 - w) + R * w);
      },
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"nock", {0, BOW.nock, BOW.brace}}}; },
  });
}

}  // namespace
}  // namespace fx::props

namespace fx {
void bring_props_ranged() {
  using namespace props;

  reg({
    .id = "shotgun",
    .label = "Shotgun",
    .about = "A pump-action shotgun: the wrist of its wooden stock in the fist, a fat barrel over a magazine tube, its muzzle where the `rifle` has its own, the ribbed slide where the other hand is. `AimRifle`, `FireRifle`, `Rack`.",
    .kind = "weapon",
    .filed = filed("modern wasteland"),
    .channels = {{"main", {.label = "Barrel & action", .color = "#2f3237", .kind = "metal"}}, {"wood", {.label = "Stock & slide", .color = "#6b452a", .kind = "plastic"}}, {"trim", {.label = "Tube & bead", .color = "#4a4f56", .kind = "metal"}}},
    .grip = "handle",
    .thick = FistGirth(0.03, 0.043),
    .build = [](const PropDraw& d) {
      // the stock in one piece: its wrist through the fist, the butt back and down; sawn short on a torn one
      box(d.m("wood"), xf({0, -0.012, -0.004}, {-22 * DEG, 0, 0}), {0.03 * d.hand, 0.096, 0.04}, d.sk);
      if (d.worn < 3) cut(d.m("wood"), d.sk, {{-0.06, 0.03}, {-0.06, 0.082}, {-0.2, 0.07}, {-0.34, 0.058}, {-0.34, -0.06}, {-0.3, -0.064}, {-0.16, -0.004}}, 0.036, {.m = EDGE});
      if (d.worn < 3) box(d.m("main"), xf({0, 0, -0.345}), {0.04, 0.124, 0.012}, d.sk);
      box(d.m("main"), xf({0, 0.064, 0.07}), {0.04, 0.062, 0.27}, d.sk);
      box(d.m("trim"), xf({-0.021, 0.064, 0.09}), {0.003, 0.03, 0.08}, d.sk);
      guard(d.m("trim"), d.sk);
      cyl(d.m("main"), xf({0, RIFLE.muzzle[1], 0.47}, AHEAD), 0.0125, 0.0135, 0.54, d.sk, 8);
      cyl(d.m("trim"), xf({0, 0.042, 0.42}, AHEAD), 0.0115, 0.0115, 0.44, d.sk, 8);
      box(d.m("trim"), xf({0, 0.056, 0.63}), {0.012, 0.03, 0.014}, d.sk);
      box(d.m("trim"), xf({0, 0.088, 0.725}), {0.005, 0.008, 0.008}, d.sk);
      // the slide the other hand works, ribbed
      cyl(d.m("wood"), xf({0, 0.042, RIFLE.fore[2]}, AHEAD), 0.022, 0.022, 0.17, d.sk, 8);
      for (int i = 0; i < 5; i++) cyl(d.m("main"), xf({0, 0.042, RIFLE.fore[2] - 0.064 + i * 0.032}, AHEAD), 0.0228, 0.0228, 0.006, d.sk, 8);
    },
    .spots = longGun,
  });

  reg({
    .id = "huntingrifle",
    .label = "Hunting rifle",
    .about = "A bolt-action rifle in a long wooden stock: its wrist in the fist, the bolt handle out to the right over the trigger, a long thin barrel with a blade sight, the muzzle where the `rifle` has its own. `AimRifle`, `FireRifle`.",
    .kind = "weapon",
    .filed = filed("steam-modern wasteland"),
    .channels = {{"main", {.label = "Barrel & bolt", .color = "#35383d", .kind = "metal"}}, {"wood", {.label = "Stock", .color = "#7a5230", .kind = "plastic"}}, {"trim", {.label = "Bands & sling", .color = "#8a7a55", .kind = "leather"}}},
    .grip = "handle",
    .thick = FistGirth(0.03, 0.043),
    .build = [](const PropDraw& d) {
      box(d.m("wood"), xf({0, -0.012, -0.004}, {-22 * DEG, 0, 0}), {0.03 * d.hand, 0.096, 0.04}, d.sk);
      // one piece of wood from the butt plate to two thirds up the barrel
      cut(d.m("wood"), d.sk, {{-0.06, 0.03}, {-0.06, 0.08}, {-0.2, 0.068}, {-0.34, 0.056}, {-0.34, -0.06}, {-0.3, -0.064}, {-0.16, -0.004}}, 0.036, {.m = EDGE});
      box(d.m("main"), xf({0, 0, -0.345}), {0.04, 0.122, 0.01}, d.sk);
      cut(d.m("wood"), d.sk, {{-0.07, 0.032}, {-0.07, 0.066}, {0.5, 0.062}, {0.52, 0.05}, {0.5, 0.034}, {0.14, 0.022}, {0.1, 0.03}}, 0.038, {.m = EDGE});
      guard(d.m("main"), d.sk);
      // the action with its bolt: a knob on a bent arm, to the wearer's right
      cyl(d.m("main"), xf({0, 0.076, 0.03}, AHEAD), 0.0135, 0.0135, 0.2, d.sk, 8);
      sweep(d.m("main"), {{0, 0.078, -0.02}, {-0.03, 0.07, -0.022}, {-0.045, 0.04, -0.026}}, 0.005, d.sk, {.cols = 5});
      cyl(d.m("main"), xf({-0.046, 0.034, -0.027}), 0.009, 0.009, 0.014, d.sk, 7);
      cyl(d.m("main"), xf({0, RIFLE.muzzle[1] + 0.006, 0.44}, AHEAD), 0.007, 0.0095, 0.62, d.sk, 8);
      box(d.m("main"), xf({0, 0.088, 0.73}), {0.004, 0.012, 0.012}, d.sk);
      box(d.m("main"), xf({0, 0.09, 0.14}), {0.014, 0.01, 0.012}, d.sk);
      for (double z : {0.26, 0.48}) box(d.m("trim"), xf({0, 0.056, z}), {0.041, 0.044, 0.014}, d.sk);
      // (a sling from the fore band to the butt, taken off one that is worn)
      if (d.worn < 2) sweep(d.m("trim"), {{0, 0.03, 0.46}, {0, -0.03, 0.2}, {0, -0.07, -0.06}, {0, -0.062, -0.27}}, Girth(0.002, 0.012), d.sk, {.cols = 4, .up = Vec3(1, 0, 0)});
    },
    .spots = longGun,
  });

  reg({
    .id = "sniperrifle",
    .label = "Sniper rifle",
    .about = "A heavy bolt-action rifle for the long shot: a straight stock with a raised cheek piece and a pistol grip in the fist, a box magazine before the trigger, a thick barrel with a slotted brake at the muzzle, a long telescopic sight on two rings over the action, and a bipod folded forward under the fore-end (a worn one has lost a leg of it, a torn one its sight's front cap). The muzzle where the `rifle` has its own. `AimProne`, `FireProne` and the other long-gun clips.",
    .kind = "weapon",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Barrel & action", .color = "#2e3136", .kind = "metal"}}, {"stock", {.label = "Stock", .color = "#59664f", .kind = "plastic"}}, {"trim", {.label = "Sight & bipod", .color = "#1c1e22", .kind = "metal"}}, {"lens", {.label = "Lens", .color = "#7fb6d9", .kind = "plastic"}}},
    .grip = "handle",
    .thick = FistGirth(0.03, 0.043),
    .build = [](const PropDraw& d) {
      box(d.m("stock"), xf({0, -0.014, -0.004}, {-18 * DEG, 0, 0}), {0.03 * d.hand, 0.1, 0.042}, d.sk);
      // the stock: straight back from the grip to a butt pad, a cheek piece raised on it, and the fore-end under the barrel
      cut(d.m("stock"), d.sk, {{-0.05, 0.03}, {-0.05, 0.078}, {-0.36, 0.078}, {-0.36, -0.05}, {-0.31, -0.054}, {-0.14, 0.004}}, 0.038, {.m = EDGE});
      box(d.m("stock"), xf({0, 0.09, -0.2}), {0.032, 0.022, 0.15}, d.sk);
      box(d.m("trim"), xf({0, 0.014, -0.366}), {0.04, 0.134, 0.014}, d.sk);
      cut(d.m("stock"), d.sk, {{-0.07, 0.03}, {-0.07, 0.066}, {0.46, 0.062}, {0.48, 0.048}, {0.46, 0.03}, {0.12, 0.022}}, 0.044, {.m = EDGE});
      guard(d.m("main"), d.sk);
      box(d.m("main"), xf({0, -0.014, 0.15}, {8 * DEG, 0, 0}), {0.026, 0.07, 0.05}, d.sk);
      // the action and its bolt, the heavy barrel and the brake with its slots
      cyl(d.m("main"), xf({0, 0.078, 0.03}, AHEAD), 0.0155, 0.0155, 0.22, d.sk, 8);
      sweep(d.m("main"), {{0, 0.08, -0.03}, {-0.032, 0.072, -0.032}, {-0.048, 0.04, -0.036}}, 0.0055, d.sk, {.cols = 5});
      cyl(d.m("main"), xf({-0.049, 0.034, -0.037}), 0.01, 0.01, 0.016, d.sk, 7);
      cyl(d.m("main"), xf({0, RIFLE.muzzle[1] + 0.006, 0.42}, AHEAD), 0.0105, 0.013, 0.58, d.sk, 8);
      cyl(d.m("main"), xf({0, RIFLE.muzzle[1] + 0.006, RIFLE.muzzle[2] - 0.035}, AHEAD), 0.0165, 0.0165, 0.07, d.sk, 8);
      for (double z : {-0.05, -0.03, -0.01}) box(d.m("trim"), xf({0, RIFLE.muzzle[1] + 0.006, RIFLE.muzzle[2] + z}), {0.035, 0.008, 0.008}, d.sk);
      // the sight: a tube swelling to a bell at each end, two rings, a turret on top and one at the side
      const double sy = 0.128;
      lathe(d.m("trim"), {{0, -0.15}, {0.016, -0.15}, {0.016, -0.1}, {0.0125, -0.085}, {0.0125, 0.06}, {0.021, 0.085}, {0.021, 0.17}, {0, 0.17}}, xf({0, sy, 0.04}, AHEAD), d.sk, {.cols = 10});
      lathe(d.m("lens"), {{0, 0}, {0.0185, 0}, {0.0185, 0.002}, {0, 0.002}}, xf({0, sy, 0.04 + (d.worn >= 3 ? 0.162 : 0.1705)}, AHEAD), d.sk, {.cols = 10});
      lathe(d.m("lens"), {{0, 0}, {0.0135, 0}, {0.0135, -0.002}, {0, -0.002}}, xf({0, sy, 0.04 - 0.1505}, AHEAD), d.sk, {.cols = 10});
      for (double z : {-0.04, 0.07}) box(d.m("main"), xf({0, sy - 0.022, z}), {0.03, 0.05, 0.016}, d.sk);
      cyl(d.m("trim"), xf({0, sy + 0.02, 0.016}), 0.0095, 0.0095, 0.018, d.sk, 8);
      cyl(d.m("trim"), xf({-0.02, sy, 0.016}, {0, 0, 90 * DEG}), 0.0095, 0.0095, 0.018, d.sk, 8);
      // the bipod: a block under the fore-end and two legs folded forward along the barrel, a foot on each
      box(d.m("trim"), xf({0, 0.024, 0.46}), {0.04, 0.02, 0.03}, d.sk);
      for (int s : {-1, 1}) {
        if (d.worn >= 2 && s > 0) continue;
        cyl(d.m("trim"), xf({s * 0.016, 0.018, 0.57}, AHEAD), 0.005, 0.005, 0.2, d.sk, 6);
        box(d.m("trim"), xf({s * 0.016, 0.016, 0.675}), {0.012, 0.012, 0.018}, d.sk);
      }
    },
    .spots = longGun,
  });

  reg({
    .id = "crossbow",
    .label = "Crossbow",
    .about = "A crossbow spanned and loaded: a wooden tiller held as a long gun is, a steel bow 62 cm wide across its end, the string back on the nut with a bolt before it, a stirrup at the nose. Its bolt leaves where the `rifle` has its muzzle. `AimRifle`, `FireRifle`.",
    .kind = "weapon",
    .filed = filed("medieval renaissance"),
    .channels = {{"main", {.label = "Tiller", .color = "#6b452a", .kind = "plastic"}}, {"metal", {.label = "Bow & fittings", .color = "#6f767c", .kind = "metal"}}, {"cord", {.label = "String & binding", .color = "#d8cba6", .kind = "straw"}}, {"bolt", {.label = "Bolt", .color = "#8a6a3c", .kind = "plastic"}}},
    .grip = "handle",
    .thick = FistGirth(0.03, 0.045),
    .wide = true,
    .build = [](const PropDraw& d) {
      const double Y = RIFLE.muzzle[1], WIDE = CROSSBOW.wide;
      box(d.m("main"), xf({0, -0.008, -0.004}, {-20 * DEG, 0, 0}), {0.03 * d.hand, 0.09, 0.04}, d.sk);
      cut(d.m("main"), d.sk, {{-0.06, 0.028}, {-0.06, Y}, {0.66, Y}, {0.66, 0.04}, {0.3, 0.022}, {0.12, 0.03}}, 0.04, {.m = EDGE});
      cut(d.m("main"), d.sk, {{-0.06, 0.028}, {-0.06, 0.07}, {-0.33, 0.06}, {-0.33, -0.03}, {-0.29, -0.034}, {-0.16, 0.0}}, 0.036, {.m = EDGE});
      // the long trigger bar under the tiller, the nut the string sits on
      sweep(d.m("metal"), {{0, 0.03, 0.1}, {0, 0.008, 0.07}, {0, -0.004, -0.02}}, Girth(0.006, 0.003), d.sk, {.cols = 4, .up = Vec3(1, 0, 0)});
      cyl(d.m("metal"), xf({0, Y + 0.002, 0.2}, {0, 0, 90 * DEG}), 0.014, 0.014, 0.03, d.sk, 8);
      // the bow, bent back by the string; bound to the tiller with cord. A torn one has shot its bolt and broken its string
      const int span = d.worn >= 3 ? 0 : 1;
      const double tipZ = 0.56 - 0.07 * span;
      for (int s : {-1, 1}) {
        List<Vec3> limb;
        for (double f : {0.0, 0.33, 0.66, 1.0}) limb.emplace_back(s * f * WIDE / 2, Y - 0.004, 0.64 - (0.64 - tipZ) * f * f);
        sweep(d.m("metal"), limb, [](double f) { return Girth(0.006 - 0.002 * f, 0.016 - 0.006 * f); }, d.sk, {.cols = 4, .caps = true, .up = Vec3(0, 1, 0)});
      }
      box(d.m("cord"), xf({0, Y - 0.006, 0.636}), {0.046, 0.05, 0.03}, d.sk);
      if (span) for (int s : {-1, 1}) sweep(d.m("cord"), {{s * WIDE / 2, Y + 0.002, tipZ}, {0, Y + 0.008, 0.21}}, 0.002, d.sk, {.cols = 4});
      sweep(d.m("metal"), {{-0.022, Y - 0.01, 0.652}, {-0.052, Y - 0.01, 0.69}, {-0.055, Y - 0.01, 0.75}, {0, Y - 0.01, CROSSBOW.foot}, {0.055, Y - 0.01, 0.75}, {0.052, Y - 0.01, 0.69}, {0.022, Y - 0.01, 0.652}}, 0.004, d.sk, {.cols = 5});
      if (span) {
        const ToSink K = d.part("bolt");
        cyl(K("bolt"), xf({0, Y + 0.008, 0.45}, AHEAD), 0.0045, 0.0045, 0.46, d.sk, 6);
        cyl(K("metal"), xf({0, Y + 0.008, 0.7}, AHEAD), 0.001, 0.007, 0.04, d.sk, 4);
        for (int a : {0, 90}) box(K("cord"), xf({0, Y + 0.008, 0.25}, {0, 0, a * DEG}), {0.02, 0.0015, 0.05}, d.sk);
      }
    },
    .moves = {
      {"bolt", {.about = "the bolt in its groove", .at = {0, RIFLE.muzzle[1] + 0.008, 0.45}, .hand = PropMove::InHand{.at = {0, RIFLE.muzzle[1] + 0.012, 0.34}, .up = {0, 0, 1}, .fwd = V3{0, -1, 0}}}},
      {"slack", {.about = "the string let go: 0 back on the nut, 1 straight across between the ends of the bow, which has gone forward", .at = {0, RIFLE.muzzle[1], 0.21}, .shift = [](const Str& channel, const Vec3& p, Vec3& out) {
        const double Y = RIFLE.muzzle[1], f = min(abs(p.x) / (CROSSBOW.wide / 2), 1.05);
        if (channel == "metal" && p.y > Y - 0.03) out.z = 0.07 * f * f;
        if (channel == "cord" && p.y > Y - 0.004 && p.z < 0.6) out.z = 0.07 + (1 - min(f, 1)) * 0.28;
      }}},
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"muzzle", RIFLE.muzzle}, {"fore", RIFLE.fore}, {"nose", {0, RIFLE.muzzle[1] - 0.01, CROSSBOW.foot}}}; },
  });

  reg({
    .id = "blaster",
    .label = "Blaster pistol",
    .about = "A beam pistol: a blocky body over the grip, a power cell under a short barrel ringed with cooling fins, a lens at the muzzle (where the `pistol` has its own) and a charge light on each side. `AimPistol`, `FirePistol`.",
    .kind = "weapon",
    .filed = filed("scifi"),
    .channels = {{"main", {.label = "Body", .color = "#c9ced3", .kind = "metal"}}, {"frame", {.label = "Grip & fins", .color = "#2e3238", .kind = "metal"}}, {"trim", {.label = "Panels", .color = "#d9742b", .kind = "plastic"}}, {"glow", {.label = "Lens & lights", .color = "#63e6ff", .kind = "glass"}}},
    .grip = "handle",
    .thick = FistGirth(0.026, 0.04),
    .build = [](const PropDraw& d) {
      const double Y = PISTOL.muzzle[1], Z = PISTOL.muzzle[2];
      box(d.m("frame"), xf({0, -0.012, -0.004}, {-14 * DEG, 0, 0}), {0.026 * d.hand, 0.108, 0.038}, d.sk);
      box(d.m("frame"), xf({0, -0.07, -0.018}, {-14 * DEG, 0, 0}), {0.03 * d.hand, 0.01, 0.046}, d.sk);
      loop(d.m("frame"), d.sk, 0.03, 0.04, 0.085, 0.088);
      // the body: a slab with a stepped back and a sight rail; a panel and a light each side
      cut(d.m("main"), d.sk, {{-0.05, 0.036}, {-0.05, 0.07}, {-0.03, 0.09}, {0.07, 0.09}, {0.09, 0.08}, {0.09, 0.036}}, 0.034, {.m = EDGE});
      box(d.m("frame"), xf({0, 0.094, 0.02}), {0.012, 0.008, 0.08}, d.sk);
      for (int s : {-1, 1}) {
        box(d.m("trim"), xf({s * 0.0175, 0.064, 0.0}), {0.002, 0.026, 0.06}, d.sk);
        if (d.worn < 3 || s > 0) box(d.m("glow"), xf({s * 0.0178, 0.064, 0.058}), {0.002, 0.012, 0.022}, d.sk);
      }
      box(d.m("frame"), xf({0, 0.03, 0.115}), {0.022, 0.026, 0.05}, d.sk);
      // the barrel and its fins, the lens
      cyl(d.m("main"), xf({0, Y, 0.12}, AHEAD), 0.011, 0.013, 0.07, d.sk, 8);
      for (int i = 0; i < 3; i++) cyl(d.m("frame"), xf({0, Y, 0.1 + i * 0.017}, AHEAD), 0.018, 0.018, 0.006, d.sk, 8);
      cyl(d.m("frame"), xf({0, Y, Z - 0.008}, AHEAD), 0.015, 0.012, 0.016, d.sk, 8);
      cyl(d.m("glow"), xf({0, Y, Z}, AHEAD), 0.009, 0.009, 0.004, d.sk, 8);
    },
    .spots = handGun,
  });

  reg({
    .id = "blastrifle",
    .label = "Blaster rifle",
    .about = "A beam rifle: a long slab-sided body with a power cell before the trigger, a shrouded barrel with a lens at its end (where the `rifle` has its muzzle), an open frame stock and a sight block on top. `AimRifle`, `FireRifle`, `Reload`.",
    .kind = "weapon",
    .filed = filed("scifi"),
    .channels = {{"main", {.label = "Body", .color = "#c9ced3", .kind = "metal"}}, {"frame", {.label = "Grip, stock & shroud", .color = "#2e3238", .kind = "metal"}}, {"trim", {.label = "Panels", .color = "#d9742b", .kind = "plastic"}}, {"glow", {.label = "Cell & lens", .color = "#63e6ff", .kind = "glass"}}},
    .grip = "handle",
    .thick = FistGirth(0.027, 0.04),
    .build = [](const PropDraw& d) {
      const double Y = RIFLE.muzzle[1], Z = RIFLE.muzzle[2];
      box(d.m("frame"), xf({0, -0.014, -0.004}, {-16 * DEG, 0, 0}), {0.027 * d.hand, 0.1, 0.038}, d.sk);
      guard(d.m("frame"), d.sk);
      cut(d.m("main"), d.sk, {{-0.09, 0.034}, {-0.09, 0.085}, {-0.05, 0.1}, {0.3, 0.1}, {0.34, 0.086}, {0.34, 0.04}, {0.14, 0.034}}, 0.04, {.m = EDGE});
      for (int s : {-1, 1}) box(d.m("trim"), xf({s * 0.0205, 0.072, 0.08}), {0.002, 0.022, 0.2}, d.sk);
      // the cell: it glows less as it is used up
      box(d.m("frame"), xf({0, 0.01, 0.2}), {0.034, 0.06, 0.07}, d.sk);
      for (int i = 0; i < (d.worn >= 3 ? 1 : d.worn >= 2 ? 2 : 3); i++) box(d.m("glow"), xf({0, -0.008 + i * 0.016, 0.2}), {0.036, 0.008, 0.05}, d.sk);
      // the fore-end the other hand has, the barrel in its shroud, the lens
      box(d.m("frame"), xf({0, 0.056, RIFLE.fore[2] + 0.06}), {0.044, 0.05, 0.2}, d.sk);
      cyl(d.m("main"), xf({0, Y, 0.6}, AHEAD), 0.012, 0.014, 0.24, d.sk, 8);
      for (int i = 0; i < 4; i++) cyl(d.m("frame"), xf({0, Y, 0.55 + i * 0.04}, AHEAD), 0.019, 0.019, 0.012, d.sk, 8);
      cyl(d.m("frame"), xf({0, Y, Z - 0.012}, AHEAD), 0.018, 0.015, 0.024, d.sk, 8);
      cyl(d.m("glow"), xf({0, Y, Z}, AHEAD), 0.011, 0.011, 0.004, d.sk, 8);
      // a sight block, and a stock that is a frame of two bars and a butt pad
      box(d.m("frame"), xf({0, 0.112, 0.06}), {0.022, 0.024, 0.09}, d.sk);
      box(d.m("glow"), xf({0, 0.114, 0.106}), {0.014, 0.014, 0.002}, d.sk);
      for (const auto& [y0, y1] : Line{{0.088, 0.08}, {0.04, -0.02}}) sweep(d.m("frame"), {{0, y0, -0.09}, {0, y1, -0.33}}, Girth(0.008, 0.012), d.sk, {.cols = 4, .up = Vec3(1, 0, 0)});
      box(d.m("frame"), xf({0, 0.03, -0.338}), {0.034, 0.13, 0.016}, d.sk);
    },
    .spots = longGun,
  });

  reg({
    .id = "flintlock",
    .label = "Flintlock pistol",
    .about = "A single-shot pistol of the age of sail: a curved wooden stock with a brass cap on its butt, the lock with its cock and pan on the right, a round barrel to where the `pistol` has its muzzle, a ramrod under it. `AimPistol`, `FirePistol`.",
    .kind = "weapon",
    .filed = filed("sail steam"),
    .channels = {{"wood", {.label = "Stock", .color = "#6b452a", .kind = "plastic"}}, {"main", {.label = "Barrel & lock", .color = "#4a4f56", .kind = "metal"}}, {"trim", {.label = "Brass", .color = "#b8923f", .kind = "metal"}}},
    .grip = "handle",
    .thick = FistGirth(0.026, 0.046),
    .build = [](const PropDraw& d) {
      const double Y = PISTOL.muzzle[1], Z = PISTOL.muzzle[2];
      sweep(d.m("wood"), {{0, -0.082, -0.03}, {0, -0.04, -0.016}, {0, 0.01, -0.002}, {0, 0.042, 0.03}, {0, 0.048, 0.11}}, [&](double f) { return Girth(0.013 * d.hand * (1.15 - 0.3 * f), 0.019 - 0.004 * f); }, d.sk, {.cols = 7, .caps = true, .up = Vec3(1, 0, 0)});
      ball(d.m("trim"), xf({0, -0.088, -0.032}, {0, 0, 0}, {0.017, 0.012, 0.021}), d.sk, {.rows = 4, .cols = 8});
      cyl(d.m("main"), xf({0, Y, (Z + 0.0) / 2 + 0.01}, AHEAD), 0.0075, 0.0095, Z - 0.02, d.sk, 8);
      cyl(d.m("trim"), xf({0, Y - 0.017, 0.105}, AHEAD), 0.003, 0.003, 0.1, d.sk, 5);
      sweep(d.m("trim"), {{0, 0.03, 0.02}, {0, 0.004, 0.03}, {0, 0, 0.055}, {0, 0.014, 0.075}, {0, 0.034, 0.078}}, Girth(0.006, 0.0026), d.sk, {.cols = 4, .up = Vec3(1, 0, 0)});
      // the lock, on the wearer's right: a plate, the cock with its flint (down on a worn one: it has been fired), the pan and its steel
      box(d.m("main"), xf({-0.0125, 0.05, 0.03}), {0.004, 0.022, 0.07}, d.sk);
      box(d.m("main"), xf({-0.016, 0.07, d.worn >= 2 ? 0.022 : 0.006}, {d.worn >= 2 ? 0.5 : -0.3, 0, 0}), {0.006, 0.034, 0.01}, d.sk);
      box(d.m("main"), xf({-0.016, 0.066, 0.05}, {0.25, 0, 0}), {0.006, 0.024, 0.008}, d.sk);
    },
    .spots = handGun,
  });

  reg({
    .id = "musket",
    .label = "Musket",
    .about = "A long smooth-bore musket: a wooden stock from the butt to the muzzle held by three brass bands, a flint lock on the right, a ramrod under the barrel, held as the `rifle` is with its muzzle a little further out. `AimRifle`, `FireRifle`.",
    .kind = "weapon",
    .filed = filed("renaissance-steam"),
    .channels = {{"wood", {.label = "Stock", .color = "#6b452a", .kind = "plastic"}}, {"main", {.label = "Barrel & lock", .color = "#4a4f56", .kind = "metal"}}, {"trim", {.label = "Brass", .color = "#b8923f", .kind = "metal"}}},
    .grip = "handle",
    .thick = FistGirth(0.03, 0.043),
    .build = [](const PropDraw& d) {
      const double Y = RIFLE.muzzle[1], END = 0.92;
      box(d.m("wood"), xf({0, -0.012, -0.004}, {-22 * DEG, 0, 0}), {0.03 * d.hand, 0.096, 0.04}, d.sk);
      cut(d.m("wood"), d.sk, {{-0.06, 0.03}, {-0.06, 0.08}, {-0.2, 0.066}, {-0.34, 0.05}, {-0.34, -0.07}, {-0.3, -0.074}, {-0.16, -0.006}}, 0.038, {.m = EDGE});
      box(d.m("trim"), xf({0, -0.01, -0.345}), {0.04, 0.124, 0.008}, d.sk);
      cut(d.m("wood"), d.sk, {{-0.07, 0.032}, {-0.07, Y - 0.004}, {END - 0.1, Y - 0.006}, {END - 0.1, Y - 0.03}, {0.14, 0.022}, {0.1, 0.03}}, 0.036, {.m = EDGE});
      guard(d.m("trim"), d.sk);
      cyl(d.m("main"), xf({0, Y + 0.004, 0.42}, AHEAD), 0.0085, 0.0115, END - 0.02 + 0.1, d.sk, 8);
      Sink& ramrod = d.part("ramrod")("trim");
      cyl(ramrod, xf({0, MUSKET.rod[1], MUSKET.rod[2]}, AHEAD), 0.0034, 0.0034, MUSKET.length, d.sk, 5);
      cyl(ramrod, xf({0, MUSKET.rod[1], MUSKET.rod[2] + MUSKET.length / 2 - 0.006}, AHEAD), 0.0062, 0.0042, 0.012, d.sk, 6);
      for (double z : d.worn >= 3 ? Doubles{0.3, 0.55} : Doubles{0.3, 0.55, 0.78}) box(d.m("trim"), xf({0, Y - 0.012, z}), {0.04, 0.046, 0.016}, d.sk);
      box(d.m("main"), xf({-0.02, 0.06, 0.03}), {0.004, 0.026, 0.11}, d.sk);
      box(d.m("main"), xf({-0.024, 0.086, -0.004}, {-0.3, 0, 0}), {0.006, 0.04, 0.012}, d.sk);
      box(d.m("main"), xf({-0.024, 0.08, 0.06}, {0.25, 0, 0}), {0.006, 0.028, 0.01}, d.sk);
    },
    .moves = {{"ramrod", {.about = "the ramrod: in its pipes under the barrel, or drawn all the way out ahead of them", .at = MUSKET.rod, .slide = V3{0, 0, 0.68}, .hand = PropMove::InHand{.at = {0, MUSKET.rod[1], MUSKET.hold}, .up = {0, 0, 1}, .fwd = V3{0, 1, 0}}}}},
    .spots = [](const SpotsFor&) -> Spots { return {{"muzzle", {0, RIFLE.muzzle[1] + 0.004, 0.94}}, {"fore", RIFLE.fore}, {"butt", {0, -0.01, MUSKET.butt}}}; },
  });

  reg({
    .id = "smg",
    .label = "Submachine gun",
    .about = "A short automatic gun: a tube of a body with a straight magazine down before the trigger, a perforated jacket round a stub of barrel, a folding wire stock, held as the `rifle` is but ending 50 cm ahead of the fist. `AimRifle`, `FireRifle`, `Reload`.",
    .kind = "weapon",
    .filed = filed("modern wasteland"),
    .channels = {{"main", {.label = "Body & barrel", .color = "#2f3237", .kind = "metal"}}, {"grip", {.label = "Grips", .color = "#4a3524", .kind = "plastic"}}, {"trim", {.label = "Magazine & stock", .color = "#4a4f56", .kind = "metal"}}},
    .grip = "handle",
    .thick = FistGirth(0.027, 0.04),
    .build = [](const PropDraw& d) {
      const double Y = RIFLE.muzzle[1];
      box(d.m("grip"), xf({0, -0.014, -0.004}, {-16 * DEG, 0, 0}), {0.027 * d.hand, 0.1, 0.038}, d.sk);
      guard(d.m("trim"), d.sk);
      cyl(d.m("main"), xf({0, Y, 0.1}, AHEAD), 0.021, 0.021, 0.36, d.sk, 10);
      box(d.m("main"), xf({0, 0.04, 0.09}), {0.03, 0.03, 0.2}, d.sk);
      box(d.m("main"), xf({-0.022, Y, 0.06}), {0.006, 0.012, 0.07}, d.sk);
      // the jacket with its holes, the muzzle; the magazine; the fore grip where the other hand is
      cyl(d.m("trim"), xf({0, Y, 0.37}, AHEAD), 0.0175, 0.0175, 0.19, d.sk, 10);
      for (int i = 0; i < 4; i++) for (int s : {-1, 1}) box(d.m("main"), xf({s * 0.0165, Y, 0.31 + i * 0.04}), {0.004, 0.012, 0.018}, d.sk);
      cyl(d.m("main"), xf({0, Y, 0.48}, AHEAD), 0.009, 0.009, 0.05, d.sk, 8);
      box(d.m("trim"), xf({0, -0.05, 0.2}), {0.022, 0.2, 0.036}, d.sk);
      box(d.m("grip"), xf({0, 0.03, RIFLE.fore[2]}), {0.034, 0.03, 0.12}, d.sk);
      box(d.m("trim"), xf({0, Y + 0.028, 0.46}), {0.004, 0.014, 0.008}, d.sk);
      box(d.m("trim"), xf({0, Y + 0.028, -0.05}), {0.016, 0.012, 0.01}, d.sk);
      // the wire stock, out to the shoulder (folded away under the body of a torn one)
      if (d.worn < 3) {
        for (int s : {-1, 1}) cyl(d.m("trim"), xf({s * 0.014, Y - 0.01, -0.2}, AHEAD), 0.004, 0.004, 0.26, d.sk, 5);
        box(d.m("trim"), xf({0, Y - 0.03, -0.335}), {0.036, 0.09, 0.008}, d.sk);
      }
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"muzzle", {0, RIFLE.muzzle[1], 0.505}}, {"fore", RIFLE.fore}}; },
  });

  bowOf("bow", "Bow", "A hunting bow of 1.44 m, braced: a leather grip in the fist, the limbs up and down the fist's own line, the string 16 cm from the grip to +Z, toward the one who draws it. The string is drawn (`PropDef.draws`): while an arrow is on it (`ClipProp.strung`, `Flexoid.propAt`) the nock goes where the other hand is, up to 60 cm back, the limbs bend, and the arrow lies on the fist; with no arrow on it the string is straight and there is no arrow. `Shoot`.", "prehistoric ancient medieval renaissance wasteland", BOW.half, false);
  bowOf("horsebow", "Horseman's bow", "A short bow of horn and sinew for the saddle, 1.2 m from tip to tip, its ends turned forward away from the string (which lies along them until it is drawn), braced and drawn as the `bow` is and by the same hands: the grip in the fist, the string 16 cm to +Z, the arrow its own. `Shoot`.", "ancient medieval renaissance steppe mideast eastasia", 0.6, false, 0.085);
  bowOf("longbow", "Longbow", "A war bow as tall as its archer, 1.84 m of plain round stave with horn at the tips, braced and drawn as the `bow` is and by the same hands: the grip in the fist, the string 16 cm to +Z, the arrow its own. `Shoot`.", "ancient medieval renaissance wasteland", 0.92, true);

  reg({
    .id = "arrow",
    .label = "Arrow",
    .about = "An arrow of 78 cm by itself, the fist round its shaft a hand from the feathers, its head out past the thumb: what is taken from a quiver or handed over. The arrow that is shot is the `bow`'s own.",
    .kind = "weapon",
    .filed = filed("prehistoric ancient medieval renaissance wasteland"),
    .channels = {{"main", {.label = "Shaft", .color = "#c9a56c", .kind = "plastic"}}, {"fletch", {.label = "Feathers", .color = "#b8402e", .kind = "felt"}}, {"point", {.label = "Head", .color = "#8f979c", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      Sink& shaft = d.m("main");
      Sink& fletch = d.m("fletch");
      arrow(shaft, fletch, d.m("point"), d.sk, xf({0, -0.2, 0}), 0.78, d.worn);
    },
  });

  reg({
    .id = "raygun",
    .label = "Ray pistol",
    .about = "A ray pistol of the rocket age: a round body like a bulb over the grip, a fin along its back, a long thin barrel through three rings to a lit emitter where the `pistol` has its muzzle. `AimPistol`, `FirePistol`.",
    .kind = "weapon",
    .filed = filed("scifi"),
    .channels = {{"main", {.label = "Body", .color = "#b8402e", .kind = "metal"}}, {"frame", {.label = "Grip & barrel", .color = "#c9ced3", .kind = "metal"}}, {"trim", {.label = "Rings & fin", .color = "#d9b04a", .kind = "metal"}}, {"glow", {.label = "Emitter", .color = "#9dff7a", .kind = "glow"}}},
    .grip = "handle",
    .thick = FistGirth(0.025, 0.038),
    .build = [](const PropDraw& d) {
      const double Y = PISTOL.muzzle[1], Z = PISTOL.muzzle[2];
      box(d.m("frame"), xf({0, -0.014, -0.006}, {-16 * DEG, 0, 0}), {0.025 * d.hand, 0.104, 0.036}, d.sk);
      loop(d.m("frame"), d.sk, 0.028, 0.038, 0.08, 0.084);
      // the bulb, the fin on its back, the barrel and its rings, the emitter (dark on a torn one)
      ball(d.m("main"), xf({0, Y, 0.012}, {0, 0, 0}, {0.03, 0.034, 0.058}), d.sk, {.rows = 6, .cols = 10});
      cut(d.m("trim"), d.sk, {{-0.05, Y + 0.02}, {-0.064, Y + 0.062}, {-0.02, Y + 0.046}, {0.02, Y + 0.03}}, 0.005, {.m = EDGE});
      cyl(d.m("frame"), xf({0, Y, 0.105}, AHEAD), 0.0065, 0.009, 0.1, d.sk, 7);
      for (int i = 0; i < 3; i++) cyl(d.m("trim"), xf({0, Y, 0.078 + i * 0.026}, AHEAD), 0.017 - i * 0.003, 0.017 - i * 0.003, 0.005, d.sk, 8);
      ball(d.m(d.worn >= 3 ? "frame" : "glow"), xf({0, Y, Z - 0.006}, {0, 0, 0}, 0.0105), d.sk, {.rows = 4, .cols = 8});
      if (d.worn >= 3) box(d.m("glow"), xf({0.0305, Y, 0.012}), {0.002, 0.008, 0.014}, d.sk);
    },
    .spots = handGun,
  });

  reg({
    .id = "plasmarifle",
    .label = "Plasma rifle",
    .about = "A heavy energy rifle held as a long gun is: a slab of a body with a lit cell in its side, a barrel of two rails with a coil between them, a shoulder brace, its bolt of plasma leaving where the `rifle` has its muzzle. `AimRifle`, `FireRifle`.",
    .kind = "weapon",
    .filed = filed("scifi"),
    .channels = {{"main", {.label = "Body", .color = "#4a5560", .kind = "metal"}}, {"frame", {.label = "Grip & brace", .color = "#1e2126", .kind = "plastic"}}, {"trim", {.label = "Rails & coil", .color = "#aab2b8", .kind = "metal"}}, {"glow", {.label = "Cell & muzzle", .color = "#ff8a3a", .kind = "glow"}}},
    .grip = "handle",
    .thick = FistGirth(0.03, 0.043),
    .build = [](const PropDraw& d) {
      const double Y = RIFLE.muzzle[1], Z = RIFLE.muzzle[2];
      box(d.m("frame"), xf({0, -0.012, -0.004}, {-18 * DEG, 0, 0}), {0.03 * d.hand, 0.1, 0.04}, d.sk);
      guard(d.m("frame"), d.sk);
      // the brace: a bar back to a padded plate
      box(d.m("frame"), xf({0, 0.05, -0.2}), {0.022, 0.022, 0.26}, d.sk);
      box(d.m("frame"), xf({0, 0.022, -0.335}), {0.04, 0.12, 0.022}, d.sk);
      // the body, stepped down toward the muzzle, with the cell in its side (gone dark and cracked on a torn one)
      cut(d.m("main"), d.sk, {{-0.09, 0.034}, {-0.09, 0.1}, {0.06, 0.112}, {0.2, 0.1}, {0.3, 0.092}, {0.3, 0.04}, {0.14, 0.026}}, 0.05, {.m = EDGE});
      for (int s : {-1, 1}) if (d.worn < 3 || s > 0) box(d.m("glow"), xf({s * 0.0255, 0.07, 0.03}), {0.002, 0.03, 0.11}, d.sk);
      for (int s : {-1, 1}) for (int i = 0; i < 4; i++) box(d.m("frame"), xf({s * 0.026, 0.07, -0.012 + i * 0.028}), {0.003, 0.034, 0.005}, d.sk);
      box(d.m("frame"), xf({0, 0.04, RIFLE.fore[2]}), {0.044, 0.03, 0.13}, d.sk);
      // two rails to the muzzle, the coil wound between them, the mouth lit
      for (double dy : {-0.016, 0.016}) box(d.m("trim"), xf({0, Y + dy, 0.5}), {0.018, 0.008, 0.42}, d.sk);
      for (int i = 0; i < 7; i++) cyl(d.m("trim"), xf({0, Y, 0.36 + i * 0.045}, AHEAD), 0.0115, 0.0115, 0.014, d.sk, 7);
      cyl(d.m("glow"), xf({0, Y, 0.5}, AHEAD), 0.006, 0.006, 0.4, d.sk, 6);
      box(d.m("main"), xf({0, Y, Z - 0.022}), {0.03, 0.048, 0.03}, d.sk);
      cyl(d.m("glow"), xf({0, Y, Z - 0.004}, AHEAD), 0.009, 0.009, 0.006, d.sk, 7);
    },
    .spots = longGun,
  });

  reg({
    .id = "harpoon",
    .label = "Harpoon",
    .about = "A hand harpoon 1.9 m long: a wooden shaft held a third of the way up, an iron shank in a socket with a head of one long barb, and a line made fast under the head, laid back down the shaft in three turns to a coil at the butt (gone from a torn one). `ThrowSpear`, `SpearThrust`, `Stab`.",
    .kind = "weapon",
    .filed = filed("prehistoric ancient medieval-machine wasteland"),
    .channels = {{"handle", {.label = "Shaft", .color = "#8a6b47", .kind = "plastic"}}, {"blade", {.label = "Shank & barb", .color = "#8d9499", .kind = "metal"}}, {"trim", {.label = "Line", .color = "#d8cba6", .kind = "straw"}}, {"grip", {.label = "Binding", .color = "#4a2f22", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0125 * d.hand;
      rod(d.m("handle"), d.sk, r, -0.6, 0.78, {.segs = 8});
      bound(d, "grip", "grip", r + 0.0012, -0.07, 0.07, 2);
      cyl(d.m("blade"), xf({0, 0.8, 0}), r + 0.003, 0.008, 0.1, d.sk, 8);
      sweep(d.m("blade"), {{0, 0.84, 0}, {0, 1.21, 0}}, 0.0062, d.sk, {.cols = 6, .caps = true});
      // the head: a point, and one long barb swept back on the side of the grip's -Z
      cut(d.m("blade"), d.sk, {{0, 1.36}, {0.024, 1.235}, {0.008, 1.2}, {-0.008, 1.2}, {-0.062, 1.08}, {-0.026, 1.24}}, 0.009, {.m = EDGE});
      // the line: round the shank under the head, down the shaft in three turns, a coil of it hung at the butt
      const double R = r + 0.0045;
      const int n = 36;
      List<Vec3> line;
      for (int i = 0; i <= n; i++) { const double f = double(i) / n; line.emplace_back(R * cos(f * 3 * TAU), 1.17 - 1.67 * f, R * sin(f * 3 * TAU)); }
      sweep(d.m("trim"), line, 0.0034, d.sk, {.cols = 4});
      cyl(d.m("trim"), xf({0, 1.17, 0}), 0.0105, 0.0105, 0.018, d.sk, 7);
      if (d.worn < 3) for (int i = 0; i < 3; i++) {
        const double rr = Doubles{0.062, 0.055, 0.066}[i];
        List<Vec3> coil;
        for (int k = 0; k < 14; k++) coil.emplace_back(rr * sin((k / 14.0) * TAU), -0.5 - rr * 0.9 + rr * cos((k / 14.0) * TAU), R + 0.004 + i * 0.007);
        sweep(d.m("trim"), coil, 0.0034, d.sk, {.closed = true, .cols = 4});
      }
    },
  });

  reg({
    .id = "stungun",
    .label = "Stun gun",
    .about = "A stun gun in the pistol's frame: a blocky body over the grip with a rail along its top, a cartridge of two darts at its front where the `pistol` has its muzzle, two bare prongs under it and a charge light at the back (dark on a torn one). `AimPistol`, `FirePistol`.",
    .kind = "weapon",
    .filed = filed("modern scifi"),
    .channels = {{"main", {.label = "Body", .color = "#e0b33a", .kind = "plastic"}}, {"frame", {.label = "Grip & cartridge", .color = "#25282c", .kind = "plastic"}}, {"trim", {.label = "Darts & prongs", .color = "#c9ced3", .kind = "metal"}}, {"glow", {.label = "Charge light", .color = "#7ad1ff", .kind = "glow"}}},
    .grip = "handle",
    .thick = FistGirth(0.027, 0.038),
    .build = [](const PropDraw& d) {
      const double Y = PISTOL.muzzle[1], Z = PISTOL.muzzle[2];
      box(d.m("frame"), xf({0, -0.014, -0.006}, {-16 * DEG, 0, 0}), {0.027 * d.hand, 0.104, 0.04}, d.sk);
      loop(d.m("frame"), d.sk, 0.028, 0.038, 0.08, 0.084);
      // the body, the rail on it, a dark panel each side; the cartridge is a block of its own at the front
      box(d.m("main"), xf({0, Y - 0.004, 0.045}), {0.034, 0.05, 0.16}, d.sk);
      box(d.m("frame"), xf({0, Y + 0.024, 0.05}), {0.018, 0.008, 0.14}, d.sk);
      for (int s : {-1, 1}) box(d.m("frame"), xf({s * 0.0172, Y - 0.006, 0.03}), {0.002, 0.026, 0.06}, d.sk);
      box(d.m("frame"), xf({0, Y - 0.004, Z - 0.022}), {0.038, 0.044, 0.04}, d.sk);
      for (int s : {-1, 1}) {
        cyl(d.m("trim"), xf({s * 0.009, Y + 0.004, Z - 0.004}, AHEAD), 0.0042, 0.0042, 0.008, d.sk, 6);
        cyl(d.m("trim"), xf({s * 0.014, Y - 0.02, Z + 0.002}, AHEAD), 0.0022, 0.0022, 0.014, d.sk, 5);
      }
      ball(d.m(d.worn >= 3 ? "frame" : "glow"), xf({0, Y + 0.008, -0.036}, {0, 0, 0}, {0.007, 0.007, 0.004}), d.sk, {.rows = 3, .cols = 6});
    },
    .spots = handGun,
  });

  reg({
    .id = "blowpipe",
    .label = "Blowpipe",
    .about = "A hunter's blowpipe: a straight tube of cane 1.4 m long, bound with cord in three places, a mouthpiece 9 cm out past the thumb and the pipe running on the other way through the fist, a tuft of down tied near its far end (the end split and shorter on a torn one). `BlowDart`.",
    .kind = "weapon",
    .filed = filed("prehistoric ancient wasteland | medieval-machine americas southseas"),
    .channels = {{"main", {.label = "Cane", .color = "#a8834a", .kind = "plastic"}}, {"trim", {.label = "Mouthpiece & bindings", .color = "#3a2a1c", .kind = "cloth"}}, {"tuft", {.label = "Down", .color = "#e6dcc0", .kind = "fur"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double r = 0.0115 * d.hand, far = d.worn >= 3 ? -1.14 : -1.31;
      rod(d.m("main"), d.sk, r, far, BLOWPIPE.mouth - 0.012, {.r1 = r * 1.08});
      lathe(d.m("trim"), {{r * 0.6, BLOWPIPE.mouth}, {r * 1.5, BLOWPIPE.mouth - 0.004}, {r * 1.25, BLOWPIPE.mouth - 0.028}, {r, BLOWPIPE.mouth - 0.03}}, xf({0, 0, 0}), d.sk, {.cols = 8});
      for (double y : {-0.12, -0.62, -1.08}) rod(d.m("trim"), d.sk, r * 1.2, y - 0.02, y + 0.02);
      if (d.worn < 2) ball(d.m("tuft"), xf({0, -1.11, r + 0.012}, {0, 0, 0}, {0.012, 0.03, 0.014}), d.sk, {.rows = 4, .cols = 6});
    },
  });
}
}  // namespace fx
