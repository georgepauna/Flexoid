#include "standing.h"

// What stands where a clip works at it and is in no hand: the bellows of `Pump`, the anvil of `Forge`, the cart of
// `Push`, the socket of `SwapCell`. Each at the place its clip names (`ClipInfo.world`), at the size it was posed for.

namespace fx::props {
namespace {

/** The boards from above: how far out from the middle line they are, `u` 0 at the hinge to 1 at the smith's end. */
double pear(double u) { return lerp(0.055, 0.24, sin(min(u / 0.72, 1) * PI * 0.5)) * sqrt(max(0, 1 - pow(max(0, (u - 0.72) / 0.28), 2.4))); }
constexpr double LONG = 1.0;
/** Round the edge of the boards, 0..1: from the smith's end down one side to the hinge and back up the other. */
V2 rim(double u, double out) {
  const double s = u < 0.5 ? 1 : -1, f = u < 0.5 ? 1 - 2 * u : 2 * u - 1;
  // (evenly round the blunt end too: more of the steps where it turns)
  const double k = 1 - pow(1 - f, 1.7);
  return {s * (pear(k) + out * (k > 0.02 ? 1 : 0.4)), BELLOWS.hinge + k * (LONG + (k > 0.98 ? out : 0))};
}
/** How far the upper board has gone up at the end of the pole's way: how far it is open, and how far the strap has lifted it. */
struct Rise { double open, lift; };
const Rise& RISE() {
  static const Rise rise = [] {
    const auto& [pivot, bar, up, way, back, hinge, low, shut] = BELLOWS;
    const double d = -back * cos(up * DEG) - hinge, lift = back * (sin(up * DEG) + sin((way - up) * DEG)), y0 = d * tan(shut * DEG);
    return Rise{atan2(y0 + lift, d), lift};
  }();
  return rise;
}
/** The way of `breath`: the upper board and the leather under it, laid open by the pole. */
void breath(const Str& channel, const Vec3& p, Vec3& out) {
  const double hinge = BELLOWS.hinge, low = BELLOWS.low, shut = BELLOWS.shut, back = BELLOWS.back, up = BELLOWS.up, d = p.z - hinge;
  if (channel == "metal") {
    if (abs(p.x) < 0.045 && p.y > 0.6 && p.y < 1 && abs(p.z + back * cos(up * DEG)) < 0.05) out.y = RISE().lift;
    return;
  }
  if (channel != "main" && channel != "leather") return;
  const double open = RISE().open, gap = d * tan(shut * DEG) + 0.012, k = clamp((p.y - low) / max(gap, 0.012), 0, 1), over = max(0, p.y - low - gap), a = open - shut * DEG;
  if (p.y < low - 0.001 || d < 0.05) return;
  // (round the hinge, and what is part of the way up goes part of the way)
  out.y = k * (d * (tan(open) - tan(shut * DEG)) * cos(open));
  out.z = -k * d * (1 - cos(a)) - over * sin(a);
}

void wheels(const ToSink& m, const Skin& sk, double z, double k, double half) {
  const double r = MINECART.wheel * k;
  cyl(m("metal"), xf({0, r, z}, {0, 0, 90 * DEG}), 0.02 * k, 0.02 * k, 2 * half + 0.1 * k, sk, 8);
  for (int s : {-1, 1}) {
    // a rim with a flange on the inside, a hub, and eight spokes
    lathe(m("metal"), {{r * 0.8, -0.022 * k}, {r * 1.12, -0.022 * k}, {r * 1.12, -0.01 * k}, {r, -0.006 * k}, {r * 0.985, 0.026 * k}, {r * 0.8, 0.026 * k}, {r * 0.8, -0.022 * k}}, xf({s * half, r, z}, {0, 0, -s * 90 * DEG}), sk, {.cols = 20});
    cyl(m("metal"), xf({s * (half + 0.004), r, z}, {0, 0, 90 * DEG}), 0.042 * k, 0.042 * k, 0.06 * k, sk, 8);
    for (int i = 0; i < 4; i++) box(m("metal"), xf({s * half, r, z}, {i * 45 * DEG, 0, 0}), {0.018 * k, r * 1.66, 0.022 * k}, sk);
  }
}

/** A plank between four corners (two along its foot, two along its head), its thickness inwards. */
void plank(Sink& sink, const Skin& sk, const Vec3& a, const Vec3& b, const Vec3& c, const Vec3& d, const Vec3& t) {
  const std::array<Vec3, 4> P = {a, b, d, c}, I = {a + t, b + t, d + t, c + t};
  const auto face = [&](const std::array<Vec3, 4>& q, const Vec3& hint) {
    sheet(sink, 1, 1, [&](double u, double v, Vec3& o) { o.copy(q[0]).lerp(q[1], u).lerp(q[3].clone().lerp(q[2], u), v); }, [&] { return sk; }, hint);
  };
  face(P, -t);
  face(I, t);
  for (int i = 0; i < 4; i++) {
    const int j = (i + 1) % 4;
    face({P[i], P[j], I[j], I[i]}, (P[i] + P[j]) * 0.5 - (P[0] + P[2]) * 0.5);
  }
}

}  // namespace
}  // namespace fx::props

namespace fx {
void bring_props_standing() {
  using namespace props;

  reg({
    .id = "bellows",
    .label = "Bellows",
    .about = "The great bellows of a forge on a frame: two pear-shaped boards a metre long with pleated leather between them, an iron nozzle away from the smith, and over them a pole on a post with a bar across its end, 1.3 m up. It stands on the floor and is worked, not held: the pole is a part, `pole`, and the leather and the upper board another, `breath`, both 0 with the pole up and 1 with it down (`propPart`). `Pump`.",
    .kind = "stand",
    .filed = filed("ancient medieval-steam"),
    .channels = {{"frame", {.label = "Frame & pole", .color = "#6b4a2e", .kind = "plastic"}}, {"main", {.label = "Boards", .color = "#8a6238", .kind = "plastic"}}, {"leather", {.label = "Leather", .color = "#5a3522", .kind = "leather"}}, {"metal", {.label = "Nozzle, bolts & strap", .color = "#43484d", .kind = "metal"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const double pivot = BELLOWS.pivot, bar = BELLOWS.bar, up = BELLOWS.up, back = BELLOWS.back, hinge = BELLOWS.hinge, low = BELLOWS.low, shut = BELLOWS.shut, T = 0.024;
      const auto sk = [&] { return d.sk; };
      // two posts, a foot along the floor under each and a brace up it, a rail across their heads and two under the boards
      for (int s : {-1, 1}) {
        box(d.m("frame"), xf({s * 0.31, 0.59, -0.02}), {0.07, 1.18, 0.08}, d.sk);
        box(d.m("frame"), xf({s * 0.31, 0.035, -0.45}), {0.08, 0.07, 1.16}, d.sk);
        box(d.m("frame"), xf({s * 0.31, 0.25, -0.98}), {0.06, 0.5, 0.07}, d.sk);
        box(d.m("frame"), xf({s * 0.31, 0.27, -0.2}, {-34 * DEG, 0, 0}), {0.045, 0.5, 0.05}, d.sk);
      }
      box(d.m("frame"), xf({0, 1.2, -0.02}), {0.78, 0.07, 0.1}, d.sk);
      for (double z : {-0.98, -0.14}) box(d.m("frame"), xf({0, low - T - 0.03, z}), {0.68, 0.055, 0.075}, d.sk);
      // the bolt the pole turns on
      cyl(d.m("metal"), xf({0, pivot, 0}, {0, 0, 90 * DEG}), 0.013, 0.013, 0.74, d.sk, 8);
      for (int s : {-1, 1}) cyl(d.m("metal"), xf({s * 0.36, pivot, 0}, {0, 0, 90 * DEG}), 0.028, 0.028, 0.014, d.sk, 8);

      // the boards: the lower one on its rails, the upper one laid open by its few degrees
      const double slope = tan(shut * DEG);
      const auto top = [&](double z) { return low + (z - hinge) * slope; };
      const auto outward = [](const Vec3& p) { return Vec3(p.x, 0, p.z + 0.45); };
      const auto board = [&](const auto& y, double t, double out) {
        for (const auto& [lift, hint] : Line{{t, 1}, {0, -1}})
          sheet(d.m("main"), 1, 26, [&, lift = lift](double u, double k, Vec3& o) { const auto [x, z] = rim(u, out); o.set(x * k, y(z) + lift, lerp(-0.45, z, k)); }, sk, Vec3(0, hint, 0), true);
        sheet(d.m("main"), 1, 26, [&](double u, double k, Vec3& o) { const auto [x, z] = rim(u, out); o.set(x, y(z) + t * k, z); }, sk, outward, true);
      };
      board([&](double) { return low - T; }, T, 0.018);
      board([&](double z) { return top(z) + 0.012; }, T, 0.018);
      for (const auto& [z, w] : Line{{-0.24, 0.4}, {-0.62, 0.36}}) box(d.m("main"), xf({0, top(z) + T + 0.022, z}, {-shut * DEG, 0, 0}), {w, 0.02, 0.07}, d.sk);
      // the leather between them, in pleats that stand out where it is folded; one that has seen too much is patched
      const int N = 6;
      sheet(d.m("leather"), N, 30, [&](double u, double k, Vec3& o) {
        const auto [x, z] = rim(u, 0);
        const double out = int(round(k * N)) % 2 ? 0.026 : -0.006, y0 = low, y1 = top(z) + 0.012, l = either(hypot(x, z + 0.45), 1);
        o.set(x + (out * x) / l, lerp(y0, y1, k), z + (out * (z + 0.45)) / l);
      }, sk, outward, true);
      if (d.worn >= 2) box(d.m("leather"), xf({0.247, low + 0.03, -0.36}), {0.012, 0.045, 0.12}, d.sk);
      // studs along the edge of the boards, and the nozzle
      for (int i = 0; i < 22; i++) {
        const auto [x, z] = rim((i + 0.5) / 22, 0.019);
        if (z < hinge + 0.08) continue;
        ball(d.m("metal"), xf({x, low - T / 2, z}, {0, 0, 0}, 0.0065), d.sk, {.rows = 3, .cols = 5});
      }
      lathe(d.m("metal"), {{0.06, 0}, {0.05, 0.06}, {0.026, 0.2}, {0.026, 0.36}, {0.032, 0.37}, {0.032, 0.385}, {0.018, 0.385}}, xf({0, low + 0.012, hinge + 0.03}, {-97 * DEG, 0, 0}), d.sk, {.cols = 10});
      box(d.m("main"), xf({0, low + 0.008, hinge + 0.02}), {0.16, 0.09, 0.1}, d.sk);

      // the strap from the back end of the pole to the upper board
      const double a = up * DEG, zb = -back * cos(a), yb = pivot - back * sin(a);
      for (int s : {-1, 1}) box(d.m("metal"), xf({s * 0.03, (yb + top(zb) + 0.05) / 2, zb}), {0.006, yb - top(zb) - 0.03, 0.022}, d.sk);
      cyl(d.m("metal"), xf({0, yb, zb}, {0, 0, 90 * DEG}), 0.009, 0.009, 0.076, d.sk, 6);
      box(d.m("metal"), xf({0, top(zb) + 0.055, zb}), {0.08, 0.02, 0.05}, d.sk);

      // the pole on its bolt, and the bar across its end
      const ToSink pole = d.part("pole");
      const auto at = [&](double r) { return Vec3(0, pivot + r * sin(a), r * cos(a)); };
      const Vec3 end = at(bar);
      sweep(pole("frame"), {at(-back - 0.05), at(-back), at(-0.1), at(0.1), at(bar - 0.1), at(bar + 0.025)}, [](double f) { return 0.028 - 0.007 * f; }, d.sk, {.cols = 7, .caps = true});
      sweep(pole("frame"), {Vec3(-0.215, end.y, end.z), Vec3(0, end.y, end.z), Vec3(0.215, end.y, end.z)}, 0.0145, d.sk, {.cols = 7, .caps = true});
      box(pole("metal"), xf({0, pivot, 0}, {-a, 0, 0}), {0.07, 0.075, 0.09}, d.sk);
      for (int s : {-1, 1}) box(pole("metal"), xf({s * 0.03, end.y, end.z}, {-a, 0, 0}), {0.012, 0.036, 0.036}, d.sk);
    },
    .moves = {
      {"pole", {.about = "the pole on its post: up at rest, its bar 1.3 m up; borne down to 0.78 m at the end of its way", .at = {0, BELLOWS.pivot, 0}, .turn = V3{BELLOWS.way, 0, 0}}},
      {"breath", {.about = "the upper board and the leather under it: shut at rest, open with the pole down", .at = {0, BELLOWS.low, BELLOWS.hinge}, .shift = breath}},
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, 0}}, {"up", {0, 1, 0}}, {"bar", {0, BELLOWS.pivot + BELLOWS.bar * sin(BELLOWS.up * DEG), BELLOWS.bar * cos(BELLOWS.up * DEG)}}, {"nozzle", {0, BELLOWS.low + 0.05, BELLOWS.hinge - 0.35}}}; },
  });

  reg({
    .id = "anvil",
    .label = "Anvil",
    .about = "A smith's anvil on a block cut from a trunk, an iron band round it: a face 11 cm by 34, a step and a horn to one side, a square heel to the other. It stands and is worked at: its origin is the middle of its face and it is as high as it is told (`tall`: 0.76 m in `Forge`, less for a low one). `Forge`.",
    .kind = "stand",
    .filed = filed("ancient medieval-steam wasteland"),
    .channels = {{"main", {.label = "Iron", .color = "#4b5157", .kind = "metal"}}, {"face", {.label = "Face & horn", .color = "#8b9299", .kind = "metal"}}, {"wood", {.label = "Block", .color = "#7a5838", .kind = "plastic"}}, {"trim", {.label = "Band & spikes", .color = "#33373b", .kind = "metal"}}},
    .grip = "item",
    .tall = 0.76,
    .build = [](const PropDraw& d) {
      const double H = d.tall, D = min(0.215, H - 0.03);
      // the body in one piece from the side: the heel, the waist and the foot
      cut(d.m("main"), d.sk, {{-0.17, -0.008}, {-0.17, -0.045}, {-0.075, -0.085}, {-0.062, -0.13}, {-0.115, -D + 0.035}, {-0.135, -D}, {0.125, -D}, {0.105, -D + 0.035}, {0.055, -0.13}, {0.07, -0.085}, {0.13, -0.05}, {0.16, -0.03}, {0.16, -0.008}}, 0.1);
      box(d.m("main"), xf({-0.005, -D + 0.017, 0}), {0.25, 0.034, 0.15}, d.sk);
      // the face, let in, with its two holes; an old one is chipped along its edge
      box(d.m("face"), xf({-0.02, -0.008, 0}), {0.31, 0.016, 0.112}, d.sk);
      box(d.m("main"), xf({0.148, -0.02, 0}), {0.05, 0.016, 0.1}, d.sk);
      box(d.m("trim"), xf({-0.14, 0.0004, 0.022}), {0.018, 0.0016, 0.018}, d.sk);
      cyl(d.m("trim"), xf({-0.112, 0.0004, -0.024}), 0.007, 0.007, 0.0016, d.sk, 8);
      if (d.worn >= 2) for (const auto& [x, z] : Line{{0.05, 0.055}, {-0.03, 0.056}, {0.09, -0.055}}) box(d.m("trim"), xf({x, -0.002, z}, {0.5, 0.3, 0}), {0.024, 0.007, 0.009}, d.sk);
      // the horn: round underneath, up a little to its point
      sweep(d.m("face"), xy({{0.15, -0.042}, {0.2, -0.038}, {0.27, -0.028}, {0.34, -0.014}, {0.365, -0.008}}), [](double f) { return Girth(lerp(0.044, 0.004, f * f), lerp(0.032, 0.004, f)); }, d.sk, {.cols = 10, .caps = true, .up = Vec3(0, 1, 0)});
      // the block it is let into, and four spikes that hold it there
      const double h = max(H - D, 0.01);
      if (h > 0.03) {
        lathe(d.m("wood"), {{0, 0}, {0.155, 0}, {0.168, -0.012}, {0.166, -h * 0.55}, {0.182, -h}, {0, -h}}, xf({0, -D, 0}), d.sk, {.cols = 13, .warp = [](Vec3& p, double a) {
          const double k = 1 + 0.022 * sin(3 * a + 1) + 0.012 * sin(7 * a);
          p.multiplyScalar(k);
          p.setY(p.y / k);
        }});
        if (h > 0.2) lathe(d.m("trim"), {{0.172, 0.016}, {0.177, 0.014}, {0.177, -0.014}, {0.172, -0.016}}, xf({0, -D - 0.09, 0}), d.sk, {.cols = 16});
        // (rings of the wood, and a split in one that has stood a long time)
        for (double r : {0.05, 0.095}) lathe(d.m("trim"), {{r, 0.0008}, {r + 0.0022, 0.0012}, {r + 0.0044, 0.0008}}, xf({0.02, -D, 0.01}), d.sk, {.cols = 14});
      }
      for (const auto& [x, z] : Line{{-0.115, 0.082}, {0.105, 0.082}, {-0.115, -0.082}, {0.105, -0.082}}) box(d.m("trim"), xf({x, -D + 0.012, z}, {0, 0.6, 0}), {0.018, 0.034, 0.012}, d.sk);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"face", {0, 0, 0}}, {"horn", {0.3, -0.02, 0}}}; },
  });

  reg({
    .id = "minecart",
    .label = "Mine cart",
    .about = "A cart of the mines: a tub of planks bound with iron, wider at the top, on a frame with four spoked wheels, heaped with ore. It stands on the floor with the middle of its back end at the origin, long to +Z, as high as it is told (`tall`: 1.08 m for the hands of `Push`, and with whoever pushes), the rest of it to match. Its wheels are parts, `back` and `front`, that go round. `Push`, and it goes along.",
    .kind = "stand",
    .filed = filed("medieval-steam wasteland"),
    .channels = {{"main", {.label = "Planks", .color = "#7b5a3a", .kind = "plastic"}}, {"metal", {.label = "Iron", .color = "#43474c", .kind = "metal"}}, {"ore", {.label = "Ore", .color = "#5d5650", .kind = "felt"}}, {"vein", {.label = "What is in it", .color = "#c98b3a", .kind = "metal"}}},
    .grip = "item",
    .tall = MINECART.tall,
    .build = [](const PropDraw& d) {
      const double k = d.tall / MINECART.tall, L = MINECART.length * k, low = 0.36 * k, H = d.tall, W0 = 0.25 * k, W1 = 0.36 * k, T = 0.026 * k, in = 0.055 * k;
      // the tub's four walls, leaning out: two ends and two sides, each of three planks
      const auto side = [&](double y) { return lerp(W0, W1, (y - low) / (H - low)); };
      const auto end = [&](double y) { return lerp(in, 0, (y - low) / (H - low)); };
      for (int i = 0; i < 3; i++) {
        const double y0 = lerp(low, H, i / 3.0) + 0.003 * k, y1 = lerp(low, H, (i + 1) / 3.0) - 0.003 * k;
        if (d.worn >= 3 && i == 2) {
          // (a plank stove in at one corner of an old one)
          box(d.m("main"), xf({side((y0 + y1) / 2) - 0.03 * k, (y0 + y1) / 2 - 0.02 * k, L * 0.62}, {0.05, 0.06, -0.2}), {T, (y1 - y0) * 0.96, L * 0.6}, d.sk);
        }
        for (int s : {-1, 1}) {
          if (!(d.worn >= 3 && i == 2 && s > 0)) plank(d.m("main"), d.sk, {s * side(y0), y0, end(y0)}, {s * side(y0), y0, L - end(y0)}, {s * side(y1), y1, end(y1)}, {s * side(y1), y1, L - end(y1)}, {-s * T, 0, 0});
          const auto z = [&](double y) { return s < 0 ? end(y) : L - end(y); };
          plank(d.m("main"), d.sk, {-side(y0), y0, z(y0)}, {side(y0), y0, z(y0)}, {-side(y1), y1, z(y1)}, {side(y1), y1, z(y1)}, {0, 0, -s * T});
        }
      }
      box(d.m("main"), xf({0, low + T / 2, L / 2}), {2 * W0, T, L - 2 * in}, d.sk);
      // iron: a band round the top edge, straps down the walls, corners
      const auto strap = [&](double x0, double z0, double x1, double z1, double w) {
        sweep(d.m("metal"), {Vec3(x0, low, z0), Vec3(x1, H + 0.004 * k, z1)}, Girth(w * k, 0.006 * k), d.sk, {.cols = 4, .caps = true, .up = abs(x0) > W0 - 1e-6 && z0 > in && z0 < L - in ? Vec3(0, 0, 1) : Vec3(1, 0, 0)});
      };
      for (int s : {-1, 1}) {
        for (double z : {0.3, 0.7}) strap(s * W0, L * z, s * W1, L * z, 0.024);
        for (int z : {0, 1}) strap(s * 0.14 * k, z ? L - in : in, s * 0.14 * k, z ? L : 0, 0.022);
        for (int z : {0, 1}) sweep(d.m("metal"), {Vec3(s * W0, low, z ? L - in : in), Vec3(s * W1, H, z ? L : 0)}, 0.017 * k, d.sk, {.cols = 5, .caps = true});
      }
      const std::array<Vec3, 4> corners = {Vec3(-W1, H, 0), Vec3(W1, H, 0), Vec3(W1, H, L), Vec3(-W1, H, L)};
      List<Vec3> edge;
      for (int i = 0; i < 4; i++) edge.push_back(corners[i]), edge.push_back(corners[i].clone().lerp(corners[(i + 1) % 4], 0.5));
      sweep(d.m("metal"), edge, 0.015 * k, d.sk, {.closed = true, .cols = 5});
      // the frame it stands on: two beams, a buffer at each end, a hook and a ring
      for (int s : {-1, 1}) {
        box(d.m("main"), xf({s * 0.19 * k, 0.305 * k, L / 2}), {0.075 * k, 0.11 * k, L - 0.02 * k}, d.sk);
        for (double z : MINECART.axles) box(d.m("metal"), xf({s * 0.19 * k, 0.2 * k, z * k}), {0.05 * k, 0.14 * k, 0.1 * k}, d.sk);
      }
      for (double z : {0.03, L / k - 0.03}) box(d.m("main"), xf({0, 0.305 * k, z * k}), {0.5 * k, 0.1 * k, 0.06 * k}, d.sk);
      lathe(d.m("metal"), {{0.03 * k, -0.006 * k}, {0.042 * k, 0}, {0.03 * k, 0.006 * k}, {0.018 * k, 0}, {0.03 * k, -0.006 * k}}, xf({0, 0.27 * k, -0.02 * k}, {70 * DEG, 0, 0}), d.sk, {.cols = 10});
      // the load: a heap of lumps, some of them with what is dug for in them
      sheet(d.m("ore"), 5, 14, [&](double u, double v, Vec3& o) {
        const double a = u * TAU, r = 1 - v;
        o.set(cos(a) * r * (W1 - 0.04 * k), H - 0.05 * k + 0.12 * k * (1 - r * r) + 0.012 * k * sin(5 * a + 9 * v), L / 2 + sin(a) * r * (L / 2 - 0.05 * k));
      }, [&] { return d.sk; }, Vec3(0, 1, 0), true);
      for (int i = 0; i < 17; i++) {
        const double a = i * 2.4, r = sqrt((i + 0.5) / 17) * 0.84, x = cos(a) * r * (W1 - 0.06 * k), z = L / 2 + sin(a) * r * (L / 2 - 0.08 * k), s = (0.052 + 0.022 * sin(i * 5.1)) * k;
        ball(d.m(i % 5 == 1 ? "vein" : "ore"), xf({x, H - 0.03 * k + 0.12 * k * (1 - r * r), z}, {double(i), 2.0 * i, 0.7 * i}, {s, s * 0.76, s * 0.9}), d.sk, {.rows = 3, .cols = 5});
      }
      wheels(d.part("back"), d.sk, MINECART.axles[0] * k, k, 0.27 * k);
      wheels(d.part("front"), d.sk, MINECART.axles[1] * k, k, 0.27 * k);
    },
    .moves = {
      {"back", {.about = "the two wheels at its back end, on their axle: round once and stopped an eighth short", .at = {0, MINECART.wheel, MINECART.axles[0]}, .turn = V3{315, 0, 0}}},
      {"front", {.about = "the two in front", .at = {0, MINECART.wheel, MINECART.axles[1]}, .turn = V3{315, 0, 0}}},
    },
  });

  reg({
    .id = "cellport",
    .label = "Cell socket",
    .about = "The socket of a machine for one power cell: a steel box on a wall with a cradle in its face, two spring clips and a lamp over it. Its origin is where the cell lies in it (the grip point of a hand that has just pushed it home), its face to -Z, the wall behind it. A part, `lamp`, is not there until it is lit. `SwapCell`.",
    .kind = "device",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Box", .color = "#5f6b74", .kind = "metal"}}, {"dark", {.label = "Cradle", .color = "#23282d", .kind = "plastic"}}, {"trim", {.label = "Clips & bolts", .color = "#b9bdc4", .kind = "metal"}}, {"warn", {.label = "Stripe", .color = "#e0a02a", .kind = "plastic"}}, {"glow", {.label = "Lamp", .color = "#7dffb0", .kind = "glow"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const double F = 0.026, D = 0.12;
      // a box with a hollow across it: four sides of a frame round the cradle, and the back
      for (int s : {-1, 1}) {
        box(d.m("main"), xf({0, s * 0.095, F + D / 2}), {0.24, 0.12, D}, d.sk);
        box(d.m("main"), xf({s * 0.105, 0, F + D / 2}), {0.03, 0.075, D}, d.sk);
      }
      box(d.m("dark"), xf({0, 0, F + D - 0.02}), {0.19, 0.08, 0.03}, d.sk);
      box(d.m("dark"), xf({0, -0.034, F + 0.05}), {0.18, 0.006, 0.09}, d.sk);
      for (int s : {-1, 1}) {
        box(d.m("trim"), xf({s * 0.045, 0.032, F + 0.012}, {0.35, 0, 0}), {0.018, 0.008, 0.05}, d.sk);
        for (double y : {-0.14, 0.14}) cyl(d.m("trim"), xf({s * 0.1, y, F - 0.002}, {90 * DEG, 0, 0}), 0.0075, 0.0075, 0.006, d.sk, 6);
      }
      for (int i = 0; i < (d.worn >= 2 ? 3 : 5); i++) box(d.m("warn"), xf({-0.075 + i * 0.026, -0.098, F - 0.0008}, {0, 0, 0.6}), {0.011, 0.034, 0.002}, d.sk);
      cyl(d.m("trim"), xf({0.07, 0.092, F - 0.001}, {90 * DEG, 0, 0}), 0.016, 0.018, 0.008, d.sk, 10);
      sweep(d.m("dark"), {Vec3(-0.06, 0.155, F + 0.06), Vec3(-0.06, 0.25, F + 0.07), Vec3(-0.09, 0.34, F + D - 0.01), Vec3(-0.1, 0.52, F + D)}, 0.011, d.sk, {.cols = 6});
      ball(d.part("lamp")("glow"), xf({0.07, 0.092, F - 0.005}, {0, 0, 0}, {0.0115, 0.0115, 0.008}), d.sk, {.rows = 4, .cols = 8});
    },
    .moves = {{"lamp", {.about = "the lamp: lit, or not there", .at = {0.07, 0.092, 0.02}, .loose = true}}},
  });

  reg({
    .id = "linen",
    .label = "Linen to fold",
    .about = "A towel, a shirt laid flat, a small sheet, spread out on a table: from its middle, +Z away from who folds it. Its left half turns over on to the right one (`leftfar`, `leftnear`), and then the near half, double by then, on to the far one (`flap`, which takes the place of `near` and `leftnear`). `Fold`.",
    .kind = "stand",
    .filed = filed("ancient medieval-modern modern"),
    .channels = {{"main", {.label = "Cloth", .color = "#d9d2c0"}}, {"stripe", {.label = "Stripes", .color = "#4a6a8a"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      const double W = LINEN.wide, D = LINEN.deep, T = LINEN.thick;
      // a quarter of it: soft at its two hems, which are not quite straight, and with the last creases still in it; squared off
      // where it goes on into the next, so that no line shows there while it lies open
      const auto lie = [](double x, double z) { return 0.0026 * sin(x * 23 + z * 9) * cos(z * 17 - x * 6) + 0.0012 * sin(x * 51 - z * 33); };
      const auto quarter = [&](const ToSink& g, int x, int z, double y) {
        const auto face = [&](const char* ch, double a, double b, int k, int nu) {
          sheet(g(ch), nu, 9, [&](double u, double v, Vec3& out) {
            const double f = lerp(a, b, u), X = x * f * (W / 2 + 0.005 * sin(v * 8 + z)), Z = z * v * (D / 2 + 0.005 * sin(f * 9 + 2 * x));
            const double soft = sqrt((1 - pow(clamp((f - 0.95) / 0.05, 0, 1), 2)) * (1 - pow(clamp((v - 0.94) / 0.06, 0, 1), 2)));
            out.set(X, y + T / 2 + lie(X, Z) + k * (T / 2) * soft, Z);
          }, [&] { return d.sk; }, Vec3(0, k, 0));
        };
        for (int k : {1, -1}) {
          face("main", 0, 0.72, k, 7);
          face("stripe", 0.72, 0.8, k, 1);
          face("main", 0.8, 0.83, k, 1);
          face("stripe", 0.83, 0.86, k, 1);
          face("main", 0.86, 1, k, 5);
        }
      };
      quarter(d.m, -1, 1, 0);
      quarter(d.part("near"), -1, -1, 0);
      quarter(d.part("leftfar"), 1, 1, 0);
      quarter(d.part("leftnear"), 1, -1, 0);
      const ToSink flap = d.part("flap");
      quarter(flap, -1, -1, 0);
      quarter(flap, -1, -1, T);
    },
    .moves = {
      {"leftfar", {.about = "the left half, over on to the right one: the far end of it", .at = {0, LINEN.thick, 0}, .turn = V3{0, 0, 179.9}}},
      {"leftnear", {.about = "the near end of the left half", .at = {0, LINEN.thick, 0}, .turn = V3{0, 0, 179.9}}},
      {"near", {.about = "the near end of the right half, where it lies", .at = {0, LINEN.thick, 0}}},
      {"flap", {.about = "the near half, double: over on to the far one", .at = {0, 2 * LINEN.thick, 0}, .turn = V3{179.9, 0, 0}, .loose = true}},
    },
  });
}
}  // namespace fx
