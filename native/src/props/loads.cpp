#include "loads.h"

#include "house.h"

// What is carried and is no bag: loads for the arms, the belly and the shoulder, in the frames the sacks have, so that
// the clips drawn with a sack carry these too (`CarryArms`, `Carry`, `CarryShoulder`, `CarryHung`).

namespace fx::props {
namespace {

/** A loop of cord to lift a load by: up from `half` either side of its top at `top` to the fist at the origin; before and after it, the way the cord goes on. */
List<Vec3> loop(double half, double top, int n = 8, List<Vec3> before = {}, const List<Vec3>& after = {}) {
  for (int i = 0; i <= n; i++) before.emplace_back(half * cos((double(i) / n) * PI), top * (1 - sin((double(i) / n) * PI)), 0);
  before.insert(before.end(), after.begin(), after.end());
  return before;
}
/** A cord round a bundle at a height. */
List<Vec3> tie(double r, double y) {
  List<Vec3> out;
  for (int i = 0; i < 12; i++) out.emplace_back(r * cos((i / 12.0) * TAU), y, r * sin((i / 12.0) * TAU));
  return out;
}
/** The frame of what lies on a shoulder: +Y from the fist back over the top of it, `half` its thickness over it, its broad face level. */
Mat4 shouldered(const SackLines& lies, double half) {
  const auto& crest = lies.crest;
  const Vec3 y = lies.D(crest[0], crest[1] + half + 0.004, crest[2]).normalize(), x = y.clone().cross(Vec3(0, 1, 0).transformDirection(lies.G)).normalize(), z = x.clone().cross(y);
  return Mat4().makeBasis(x, y, z);
}

constexpr struct { double w = 0.36, h = 0.32, d = 0.24, top = 0.045; } PARCEL;
constexpr struct { double w = 0.44, h = 0.27, d = 0.21, top = 0.05; int folds = 3; } BLANKET;
constexpr struct { double h = 0.52, top = 0.05; } FAGGOT;
constexpr struct { double r = 0.165, drop = 0.35; } COIL;

}  // namespace
}  // namespace fx::props

namespace fx {
void bring_props_loads() {
  using namespace props;

  reg({
    .id = "parcel",
    .label = "Parcel",
    .about = "A parcel in brown paper tied with string, 36 cm wide, 32 high and 24 deep, a label on its face. Its grip point is the loop of its string, the parcel below it along -Y: it hangs from a fist by the loop, stands on its foot, and is carried in both arms against the belly as the tied sack is, borne on the chest (`CarryArms`).",
    .kind = "load",
    .channels = {{"main", {.label = "Paper", .color = "#b08a5a", .kind = "felt"}}, {"trim", {.label = "String", .color = "#e6dcc0", .kind = "straw"}}, {"paint", {.label = "Label & stamps", .color = "#efe8d6", .kind = "felt"}}},
    .grip = "handle",
    .thick = 0.01,
    .build = [](const PropDraw& d) {
      const double W = PARCEL.w, H = PARCEL.h, D = PARCEL.d, T = PARCEL.top, cy = -T - H / 2;
      box(d.m("main"), xf({0, cy, 0}), {W, H, D}, d.sk);
      // the folds of the paper at each end, and a corner stove in on one that is torn
      for (int s : {-1, 1}) box(d.m("main"), xf({s * (W / 2 + 0.002), cy, 0}, {45 * DEG, 0, 0}), {0.004, H * 0.5, H * 0.5}, d.sk);
      if (d.worn >= 3) box(d.m("trim"), xf({W / 2 - 0.03, -T - 0.02, D / 2 - 0.03}, {0.4, 0.5, 0.3}), {0.07, 0.05, 0.07}, d.sk);
      // the string: once round the long way, twice round the short way, knotted on top under the loop
      box(d.m("trim"), xf({0, cy, 0}), {W + 0.008, H + 0.008, 0.008}, d.sk);
      for (double x : {-0.09, 0.09}) box(d.m("trim"), xf({x, cy, 0}), {0.008, H + 0.008, D + 0.008}, d.sk);
      sweep(d.m("trim"), loop(0.09, T), 0.0045, d.sk, {.cols = 5});
      box(d.m("trim"), xf({0, -T + 0.005, 0}, {0, 0.6, 0}), {0.022, 0.012, 0.016}, d.sk);
      // a label with its lines of address, and two stamps in the corner (a worn one has lost them)
      box(d.m("paint"), xf({-0.035, cy + 0.01, D / 2 + 0.001}, {0, 0, -0.06}), {0.15, 0.09, 0.002}, d.sk);
      int line = 0;
      for (double len : {0.1, 0.085, 0.06}) box(d.m("main"), xf({-0.045 + len / 2 - 0.045, cy + 0.03 - line++ * 0.022, D / 2 + 0.0022}, {0, 0, -0.06}), {len, 0.006, 0.001}, d.sk);
      if (d.worn < 2) for (int i : {0, 1}) box(d.m("paint"), xf({W / 2 - 0.045 - i * 0.04, -T - 0.045, D / 2 + 0.001}), {0.032, 0.04, 0.002}, d.sk);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, -PARCEL.top - PARCEL.h, 0}}, {"up", {0, 1, 0}}, {"middle", {0, -PARCEL.top - PARCEL.h / 2, 0}}}; },
  });

  reg({
    .id = "blanket",
    .label = "Blanket",
    .about = "A thick wool blanket folded and held by two carrying straps with a handle between them: 44 cm wide, 27 high and 21 thick, three fat folds with round backs, stripes woven across both ends and a fringe at the open edge (a worn one has a corner hanging out of the straps, a torn one a patch). In the frame the parcel has: it hangs from a fist by the handle, stands on its foot, and is carried in both arms against the belly (`CarryArms`).",
    .kind = "load",
    .channels = {{"main", {.label = "Wool", .color = "#b9a98a", .kind = "felt"}}, {"band", {.label = "Stripes", .color = "#8a3a2e", .kind = "felt"}}, {"trim", {.label = "Straps", .color = "#5a3d26", .kind = "leather"}}},
    .grip = "handle",
    .thick = 0.014,
    .build = [](const PropDraw& d) {
      const int N = BLANKET.folds;
      const double W = BLANKET.w, H = BLANKET.h, D = BLANKET.d, T = BLANKET.top, cy = -T - H / 2, t = D / N, r = t / 2 - 0.004;
      // each fold a slab with a round back at its top and its foot, where the cloth turns, the folds a little out of line
      for (int i = 0; i < N; i++) {
        const double z = -D / 2 + t * (i + 0.5), dx = (i - 1) * 0.012, h = H - 2 * r - (i % 2) * 0.014, y0 = -T - H + r;
        box(d.m("main"), xf({dx, y0 + h / 2, z}), {W, h, 2 * r}, d.sk);
        for (double y : {y0, y0 + h}) cyl(d.m("main"), xf({dx, y, z}, {0, 0, 90 * DEG}), r, r, W, d.sk, 10);
        // the stripes near both ends, a broad one and a narrow, round every fold
        for (int s : {-1, 1}) for (int k : {0, 1}) {
          const double x = dx + s * (W / 2 - 0.045 - k * 0.042), sw = k ? 0.014 : 0.034;
          box(d.m("band"), xf({x, y0 + h / 2, z}), {sw, h, 2 * r + 0.003}, d.sk);
          for (double y : {y0, y0 + h}) cyl(d.m("band"), xf({x, y, z}, {0, 0, 90 * DEG}), r + 0.0015, r + 0.0015, sw, d.sk, 10);
        }
      }
      // the fringe of the open edge, along the top of the front fold
      for (int i = 0; i < 14; i++) box(d.m("main"), xf({-W / 2 + 0.025 + (i / 13.0) * (W - 0.05) + 0.012, -T - 0.014 - 0.02, D / 2 + 0.004}, {0, 0, ((i * 7) % 5 - 2) * 0.08}), {0.007, 0.04, 0.005}, d.sk);
      // a corner that has slipped out of the straps and hangs
      if (d.worn >= 2) box(d.m("main"), xf({0, -T - H + 0.07, D / 2 + 0.008}, {0.1, 0, 0.25}), {0.12, 0.13, 0.012}, d.sk);
      if (d.worn >= 3) box(d.m("band"), xf({0.02, cy - 0.03, D / 2 - 0.002}, {0, 0, 0.2}), {0.09, 0.07, 0.006}, d.sk);
      // two straps round it with a buckle each, and the handle from one to the other
      for (double x : {-0.1, 0.1}) {
        box(d.m("trim"), xf({x, cy, 0}), {0.03, H + 0.008, D + 0.012}, d.sk);
        box(d.m("trim"), xf({x, cy + 0.05, D / 2 + 0.009}), {0.044, 0.034, 0.007}, d.sk);
      }
      sweep(d.m("trim"), loop(0.065, T, 8, {Vec3(0.1, -T + 0.004, 0)}, {Vec3(-0.1, -T + 0.004, 0)}), 0.008, d.sk, {.cols = 6});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, -BLANKET.top - BLANKET.h, 0}}, {"up", {0, 1, 0}}, {"middle", {0, -BLANKET.top - BLANKET.h / 2, 0}}}; },
  });

  reg({
    .id = "firewood",
    .label = "Firewood",
    .about = "An armful of split logs bound with two cords, half a metre long and 30 cm across, stood on end. Its grip point is the loop of its upper cord, the logs below it along -Y: it hangs from a fist by the loop, stands on its foot, and is carried in both arms against the belly as the tied sack is, borne on the chest (`CarryArms`).",
    .kind = "load",
    .channels = {{"main", {.label = "Bark", .color = "#6b4a30", .kind = "felt"}}, {"cut", {.label = "Split wood", .color = "#d9b98a", .kind = "plastic"}}, {"trim", {.label = "Cord", .color = "#8a7a55", .kind = "straw"}}},
    .grip = "handle",
    .thick = 0.01,
    .build = [](const PropDraw& d) {
      const double H = FAGGOT.h, T = FAGGOT.top;
      // one log in the middle and six round it, each a little longer or shorter and turned its own way; a worn bundle is two short
      List<V4> logs = {{0, 0, 0.052, 0}};
      for (int i = 0; i < 6; i++) logs.push_back({0.1 * cos((i / 6.0) * TAU + 0.3), 0.1 * sin((i / 6.0) * TAU + 0.3), 0.038 + 0.005 * ((i * 7) % 3), ((i * 5) % 4) * 0.028});
      for (int i = 0; i < 7; i++) {
        if (d.worn >= 2 && (i == 2 || (d.worn >= 3 && i == 5))) continue;
        const auto& [x, z, r, less] = logs[i];
        const double len = H - less - (i % 2) * 0.014;
        const Mat4 at = xf({x, -T - H + len / 2, z}, {(i % 2 ? 0.035 : -0.03) * (i ? 1 : 0), -atan2(z, x) + (i % 3 - 1) * 0.5, (i % 3 - 1) * 0.035});
        cyl(d.m("main"), at, r, r * 1.04, len, d.sk, 6);
        // the split faces: a pale end at the top and the foot, and a pale flat down the side that was the heart of the tree
        for (int s : {-1, 1}) cyl(d.m("cut"), at * xf({0, s * (len / 2 + 0.001), 0}), r * 0.9, r * 0.9, 0.004, d.sk, 6);
        if (i) box(d.m("cut"), at * xf({r * 0.8, 0, 0}), {0.016, len - 0.012, r * 1.3}, d.sk);
      }
      for (double y : {-T - 0.1, -T - H + 0.11}) sweep(d.m("trim"), tie(0.15, y), 0.0055, d.sk, {.closed = true, .cols = 5});
      // the loop to lift it by, from the upper cord at either side
      sweep(d.m("trim"), loop(0.045, T, 6, {Vec3(0.15, -T - 0.1, 0), Vec3(0.1, -T - 0.03, 0)}, {Vec3(-0.1, -T - 0.03, 0), Vec3(-0.15, -T - 0.1, 0)}), 0.0045, d.sk, {.cols = 5});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, -FAGGOT.top - FAGGOT.h, 0}}, {"up", {0, 1, 0}}, {"middle", {0, -FAGGOT.top - FAGGOT.h / 2, 0}}}; },
  });

  reg({
    .id = "crate",
    .label = "Crate",
    .about = "A nailed crate of rough boards with a batten up each corner, carried against the belly with a palm flat on each end: 26 cm between the palms, 24 high and 36 deep for a body of the usual size, and made to the measure of the body that carries it (`body`). Its grip point is the middle of its top, the crate below it along -Y. Borne on the chest in `Carry` (ask for it with `prefer`).",
    .kind = "load",
    .channels = {{"main", {.label = "Boards", .color = "#a8824f", .kind = "plastic"}}, {"trim", {.label = "Battens", .color = "#7d5d38", .kind = "plastic"}}, {"paint", {.label = "Stencil", .color = "#3a3128", .kind = "felt"}}, {"metal", {.label = "Nails", .color = "#5a5d61", .kind = "metal"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const int n = 3;
      const double k = d.body, W = CRATE.w * k, H = CRATE.h * k, D = CRATE.d * k, T = 0.012 * k, gap = 0.006 * k, bh = (H - (n - 1) * gap) / n;
      // three boards a face with a gap between them (a torn one has lost one from its front), a solid floor and lid
      for (int i = 0; i < n; i++) {
        const double y = -H + bh / 2 + i * (bh + gap);
        for (int s : {-1, 1}) {
          box(d.m("main"), xf({s * (W / 2 - T / 2), y, 0}), {T, bh, D}, d.sk);
          if (d.worn < 3 || s < 0 || i != 1) box(d.m("main"), xf({0, y, s * (D / 2 - T / 2)}), {W - 2 * T, bh, T}, d.sk);
        }
      }
      box(d.m("main"), xf({0, -H + T / 2, 0}), {W - 2 * T, T, D - 2 * T}, d.sk);
      for (int z : {-1, 0, 1}) box(d.m("main"), xf({0, -T / 2, z * (D / 3)}), {W, T, D / 3 - gap}, d.sk);
      // a batten up each corner of the front and the back, one across the lid at each end, and the nails that hold them
      for (int sx : {-1, 1}) for (int sz : {-1, 1}) {
        box(d.m("trim"), xf({sx * (W / 2 - 0.02 * k), -H / 2, sz * (D / 2 + T / 2)}), {0.04 * k, H, T}, d.sk);
        for (int i = 0; i < n; i++) cyl(d.m("metal"), xf({sx * (W / 2 - 0.02 * k), -H + bh / 2 + i * (bh + gap), sz * (D / 2 + T)}, {90 * DEG, 0, 0}), 0.0045 * k, 0.0045 * k, 0.004, d.sk, 6);
      }
      for (int sz : {-1, 1}) box(d.m("trim"), xf({0, T / 2, sz * (D / 2 - 0.03 * k)}), {W, T, 0.045 * k}, d.sk);
      // what is stencilled on its front: a bar, and an arrow for the way up (worn off an old one)
      if (d.worn < 2) box(d.m("paint"), xf({0, -H + bh * 1.5 + gap, D / 2 + 0.001}), {W * 0.34, bh * 0.3, 0.002}, d.sk);
      box(d.m("paint"), xf({0, -H + bh * 2.5 + 2 * gap, D / 2 + 0.001}), {0.012 * k, bh * 0.6, 0.002}, d.sk);
      for (int s : {-1, 1}) box(d.m("paint"), xf({s * 0.012 * k, -H + bh * 2.5 + 2 * gap + bh * 0.2, D / 2 + 0.001}, {0, 0, s * 0.7}), {0.01 * k, bh * 0.3, 0.002}, d.sk);
    },
    .spots = [](const SpotsFor& o) -> Spots { return {{"foot", {0, -CRATE.h * o.body, 0}}, {"up", {0, 1, 0}}, {"middle", {0, (-CRATE.h * o.body) / 2, 0}}}; },
  });

  reg({
    .id = "timber",
    .label = "Timber",
    .about = "A length of squared timber, 1.9 m of it, carried on a shoulder: the fist round it in front of the collarbone, where the slung `sack` has its neck, and the timber back over the top of the shoulder along +Y, a little more of it behind than before. Where it lies goes with the size of the body it is made for (`body`). `CarryShoulder`.",
    .kind = "load",
    .channels = {{"main", {.label = "Timber", .color = "#c9a56c", .kind = "plastic"}}, {"cut", {.label = "End grain", .color = "#e3cfa2", .kind = "plastic"}}, {"paint", {.label = "Marks", .color = "#b8402e", .kind = "felt"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double W = 0.05 * d.hand, T = 0.036 * d.hand, LEN = 1.9, BACK = 1.02, mid = BACK - LEN / 2;
      // from the fist back over the top of the shoulder, lying on it; its broad face level
      const Mat4 at = shouldered(sackLines(d.body), T / 2);
      const auto put = [&](const V3& p) { return at * xf(p); };
      box(d.m("main"), put({0, mid, 0}), {W, LEN, T}, d.sk);
      for (int s : {-1, 1}) box(d.m("cut"), put({0, mid + s * (LEN / 2 + 0.0005), 0}), {W * 0.92, 0.003, T * 0.9}, d.sk);
      // the yard's mark near each end, a split up from the back end of one that is worn, and a notch out of a torn one
      for (int s : {-1, 1}) box(d.m("paint"), put({0, mid + s * (LEN / 2 - 0.09), 0}), {W + 0.002, 0.03, T + 0.002}, d.sk);
      if (d.worn >= 2) box(d.m("cut"), put({W * 0.12, BACK - 0.11, 0}), {0.004, 0.22, T + 0.002}, d.sk);
      if (d.worn >= 3) box(d.m("cut"), put({W / 2 - 0.006, mid + 0.3, 0}), {0.014, 0.07, T + 0.003}, d.sk);
    },
  });

  reg({
    .id = "ladder",
    .label = "Ladder",
    .about = "A wooden ladder of nine rungs, 2.6 m long, carried on a shoulder: one rail lies on the shoulder with the fist round it in front of the collarbone, as the `timber` does, and the other is out beyond the shoulder at the same height; rather more of it behind than before. Where it lies goes with the size of the body it is made for (`body`). `CarryShoulder`.",
    .kind = "load",
    .channels = {{"main", {.label = "Rails", .color = "#c2a06a", .kind = "plastic"}}, {"rung", {.label = "Rungs", .color = "#a8824e", .kind = "plastic"}}, {"paint", {.label = "Marks", .color = "#b8402e", .kind = "felt"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double W = 0.026 * d.hand, T = 0.05 * d.hand, LEN = 2.6, BACK = 1.4, OUT = 0.36, mid = BACK - LEN / 2;
      // the frame the timber has: along the rail from the fist back over the shoulder, and level across to the other rail
      const Mat4 at = shouldered(sackLines(d.body), T / 2);
      const auto put = [&](const V3& p, const V3& r = {0, 0, 0}) { return at * xf(p, r); };
      for (double o : {0.0, -OUT}) {
        box(d.m("main"), put({o, mid, 0}), {W, LEN, T}, d.sk);
        box(d.m("paint"), put({o, mid - LEN / 2 + 0.05, 0}), {W + 0.002, 0.1, T + 0.002}, d.sk);
      }
      // nine rungs, 28 cm apart; a worn ladder has one mended with a batten, a torn one has lost one
      for (int i = 0; i < 9; i++) {
        const double y = mid + (i - 4) * 0.28;
        if (d.worn >= 3 && i == 6) continue;
        if (d.worn >= 2 && i == 2) box(d.m("rung"), put({-OUT / 2, y, 0.006}), {OUT, 0.03, 0.012}, d.sk);
        else cyl(d.m("rung"), put({-OUT / 2, y, 0}, {0, 0, 90 * DEG}), 0.013, 0.013, OUT + W, d.sk, 6);
      }
    },
  });

  reg({
    .id = "bindle",
    .label = "Bundle on a stick",
    .about = "All somebody owns, tied up in a cloth and carried on a stick over the shoulder: the fist round the stick in front of the collarbone, the stick back over the top of the shoulder along +Y and the bundle hanging from its end behind (a patch on the cloth when worn, the stick cracked when old). Where it lies goes with the size of the body it is made for (`body`). `CarryShoulder`.",
    .kind = "load",
    .filed = filed("ancient medieval-modern wasteland"),
    .channels = {{"handle", {.label = "Stick", .color = "#8a6b47", .kind = "plastic"}}, {"main", {.label = "Cloth", .color = "#b2452f", .kind = "cloth"}}, {"spot", {.label = "Spots & patch", .color = "#ece4d0", .kind = "cloth"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const double R = 0.011 * d.hand, LEN = 1.05, BACK = 0.74;
      const Mat4 at = shouldered(sackLines(d.body), R);
      const auto put = [&](const V3& p, const Size3& s = 1) { return at * xf(p, {0, 0, 0}, s); };
      cyl(d.m("handle"), put({0, BACK - LEN / 2, 0}), R, R * 0.85, LEN, d.sk, 7);
      if (d.worn >= 3) box(d.m("handle"), put({0, BACK - 0.5, R}), {0.004, 0.12, 0.004}, d.sk);
      // the bundle: a full round of cloth under the end of the stick, its four corners knotted over it
      const V3 B = {0, BACK - 0.09, -0.13};
      ball(d.m("main"), put(B, {0.13, 0.125, 0.115}), d.sk, {.rows = 8, .cols = 12, .warp = [](Vec3& q) { if (q.z > 0.3) q.x *= 1 - 0.5 * (q.z - 0.3), q.y *= 1 - 0.5 * (q.z - 0.3); }});
      ball(d.m("main"), put({0, BACK - 0.09, 0.012}, {0.03, 0.035, 0.028}), d.sk, {.rows = 5, .cols = 8});
      for (const auto& [dx, dy] : Line{{1, 0.6}, {-1, 0.6}, {0.7, -1}, {-0.7, -1}}) {
        List<Vec3> corner;
        for (const auto& [px, py, pz] : List<V3>{{0, 0, 0.02}, {0.03 * dx, 0.03 * dy, 0.05}, {0.06 * dx, 0.06 * dy, 0.03}}) corner.push_back(Vec3(px, BACK - 0.09 + py, pz).applyMatrix4(at));
        sweep(d.m("main"), corner, [](double f) { return 0.012 * (1 - 0.6 * f); }, d.sk, {.cols = 5, .caps = true});
      }
      for (const auto& [a, h] : Line{{0.4, -0.02}, {1.9, 0.03}, {3.2, -0.04}, {4.6, 0.02}, {5.6, -0.05}}) ball(d.m("spot"), put({B[0] + 0.118 * cos(a), B[1] + 0.112 * sin(a), B[2] + h}, 0.02), d.sk, {.rows = 4, .cols = 6});
      if (d.worn >= 2) box(d.m("spot"), put({0.1, B[1] - 0.05, B[2] - 0.03}), {0.05, 0.05, 0.06}, d.sk);
    },
  });

  reg({
    .id = "carrypole",
    .label = "Carrying pole",
    .about = "A bowed pole over one shoulder with a pail of water roped under each end, its top on the shoulder and as much of it before as behind: the fist round it in front of the collarbone, as the `timber` has it, and the pails hanging plumb at knee height, one ahead and one behind. The water is a mesh of its own (`carrypole_water`): hide it for empty pails. Where it lies goes with the size of the body it is made for (`body`). `CarryShoulder`.",
    .kind = "load",
    .filed = filed("prehistoric ancient medieval-machine wasteland"),
    .channels = {{"handle", {.label = "Pole", .color = "#a8824e", .kind = "plastic"}}, {"main", {.label = "Staves", .color = "#9a6f3f", .kind = "plastic"}}, {"trim", {.label = "Hoops", .color = "#4a4f55", .kind = "metal"}}, {"rope", {.label = "Ropes", .color = "#cdb98a", .kind = "straw"}}, {"water", {.label = "Water", .color = "#6f9fb8", .kind = "glass", .opacity = 0.75}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      const SackLines lies = sackLines(d.body);
      const double R = 0.016 * d.hand, LEN = 1.36, S = 0.8, E = 0.03, TILT = -12 * DEG;
      // a bow with its top on the shoulder: the front of it comes down through the fist, the back goes down behind as far
      const Vec3 c = lies.D(lies.crest[0], lies.crest[1] + R + 0.004, lies.crest[2]), y = c.clone().normalize(), lean = Vec3(0, 1, 0).transformDirection(lies.G), x = y.clone().cross(lean).normalize();
      // (plumb as the one who carries it stands: the fist of `CarryShoulder` is tipped back from the frame the sack is drawn in)
      const Vec3 up = lean.clone().applyAxisAngle(x, TILT), back = y.clone().addScaledVector(up, -y.dot(up)).normalize();
      const double far = c.length(), fall = (y.dot(up) * far) / (hyp(far, E) - E), run = sqrt(1 - fall * fall);
      List<Vec3> line;
      for (int i = 0; i < 17; i++) {
        const double s = (i / 8.0 - 1) * (LEN / 2);
        line.push_back(c.clone().addScaledVector(back, s * run).addScaledVector(up, -fall * (hyp(s, E) - E)));
      }
      sweep(d.m("handle"), line, [&](double f) { return R * (1 - 0.3 * abs(2 * f - 1)); }, d.sk, {.cols = 8, .caps = true});
      if (d.worn >= 3) sweep(d.m("rope"), {line[11], line[12]}, R + 0.004, d.sk, {.cols = 8});
      // a pail plumb under each end: a notch and a turn of rope on the pole, three cords down to the rim
      const Vec3 side = up.clone().cross(x).normalize();
      const double H = PAIL.h * S, RIM = PAIL.r1 * S, DROP = 0.42;
      for (bool hind : {false, true}) {
        const Vec3 top = line[hind ? 15 : 1], foot = top.clone().addScaledVector(up, -(DROP + H)), knot = top.clone().addScaledVector(up, -0.16);
        const Mat4 plumb = Mat4().makeBasis(x, up, side);
        box(d.m("rope"), plumb.clone().setPosition(top), {2 * R + 0.004, 2 * R + 0.004, 0.018}, d.sk);
        pail(d.m, d.sk, plumb.clone().setPosition(foot), hind ? d.worn : 0, S);
        sweep(d.m("rope"), {top, knot}, 0.006, d.sk, {.cols = 5});
        ball(d.m("rope"), xf(knot.toArray(), {0, 0, 0}, {0.012, 0.012, 0.012}), d.sk, {.rows = 4, .cols = 6});
        for (int i = 0; i < 3; i++) {
          const double a = (i / 3.0) * TAU + 0.5;
          sweep(d.m("rope"), {knot, foot.clone().addScaledVector(up, H - 0.012).addScaledVector(x, RIM * cos(a)).addScaledVector(side, RIM * sin(a))}, 0.004, d.sk, {.cols = 4});
        }
      }
    },
  });

  reg({
    .id = "wheelbarrow",
    .label = "Wheelbarrow",
    .about = "A wheelbarrow, lifted by its handles and wheeled: this fist on the right handle with the thumb forward, the other handle 56 cm to the left (the grip's +X); the shafts run on from the fists (+Y) down to one wheel 1.27 m ahead, with a tub of earth on them and two legs under it that clear the ground while it is carried. With the fists 0.62 m up and the shafts sloping 19.7° down, the wheel is on the ground. `Barrow` (preferred).",
    .kind = "load",
    .filed = filed("ancient medieval-modern wasteland"),
    .channels = {{"main", {.label = "Tub", .color = "#4f7a4a", .kind = "metal"}}, {"frame", {.label = "Shafts & legs", .color = "#9a7646", .kind = "plastic"}}, {"wheel", {.label = "Tyre", .color = "#2a2a2c", .kind = "rubber"}}, {"metal", {.label = "Rim & fittings", .color = "#8d9399", .kind = "metal"}}, {"load", {.label = "Load", .color = "#5a4332", .kind = "felt"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      // drawn along the shafts: {to the left, square up from the shafts, along them} is the grip's {x, -z, y}
      const auto F = [](double x, double n, double s) { return Vec3(x, s, -n); };
      const double A = BARROW.apart, cx = A / 2, AX = 1.275;
      for (int k : {1, -1}) {
        const double x = k > 0 ? 0 : A;
        sweep(d.m("frame"), {F(x, 0, -0.1), F(x, 0, 0.32), F(cx - k * 0.075, 0, AX + 0.02)}, 0.017, d.sk, {.cols = 6, .caps = true});
        sweep(d.m("wheel"), {F(x, 0, -0.105), F(x, 0, 0.06)}, 0.02, d.sk, {.cols = 6, .caps = true});
        // a leg under the tub, straight down as the barrow is carried, braced back to the shaft
        const double sx = x + k * 0.07;
        sweep(d.m("frame"), {F(sx, -0.01, 0.52), F(sx, -0.32, 0.63)}, 0.014, d.sk, {.cols = 5, .caps = true});
        sweep(d.m("frame"), {F(sx, -0.24, 0.6), F(sx + k * 0.02, -0.01, 0.82)}, 0.01, d.sk, {.cols = 5, .caps = true});
      }
      sweep(d.m("frame"), {F(0.07, -0.31, 0.63), F(A - 0.07, -0.31, 0.63)}, 0.011, d.sk, {.cols = 5, .caps = true});
      // the wheel: a tyre on a rim, an axle through the ends of the shafts
      const Mat4 across = xf({cx, AX, 0}, {0, 0, 90 * DEG});
      cyl(d.m("wheel"), across, 0.19, 0.19, 0.055, d.sk, 18);
      cyl(d.m("metal"), across, 0.125, 0.125, 0.062, d.sk, 14);
      cyl(d.m("metal"), across, 0.022, 0.022, 0.2, d.sk, 8);
      // the tub: a floor on the shafts, sides that lean out, a front that leans forward (dented in when it is old)
      box(d.m("main"), xf({cx, 0.76, -0.035}), {0.4, 0.56, 0.02}, d.sk);
      for (int k : {1, -1}) box(d.m("main"), xf({cx + k * 0.245, 0.76, -0.14}, {0, k * 20 * DEG, 0}), {0.018, 0.6, 0.24}, d.sk);
      box(d.m("main"), xf({cx, 1.1, -0.15}, {-28 * DEG, 0, 0}), {0.5, 0.018, 0.27}, d.sk);
      box(d.m("main"), xf({cx, 0.47, -0.13}, {12 * DEG, 0, 0}), {0.5, 0.018, 0.2}, d.sk);
      for (int k : {1, -1}) cyl(d.m("metal"), xf({cx + k * 0.292, 0.76, -0.255}), 0.011, 0.011, 0.62, d.sk, 6);
      if (d.worn < 3) ball(d.m("load"), xf({cx, 0.78, -0.2}, {0, 0, 0}, {0.21, 0.27, d.worn >= 2 ? 0.07 : 0.11}), d.sk, {.rows = 6, .cols = 10});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"second", {BARROW.apart, 0, 0}}}; },
  });

  reg({
    .id = "bicycle",
    .label = "Bicycle",
    .about = "A bicycle, sat on and ridden: this fist on the right grip of its bar with the knuckles forward (+Z) and the other grip 42 cm to the left (+Y); the ground is 1.02 m under the bar (+X). A diamond frame, two spoked wheels 68 cm across, a saddle 0.95 m up, a chainwheel at the bracket; its cranks are not drawn, the feet go round where they would be. `Cycle` (preferred).",
    .kind = "load",
    .filed = filed("modern wasteland"),
    .channels = {{"main", {.label = "Frame", .color = "#b8322c", .kind = "metal"}}, {"wheel", {.label = "Tyres", .color = "#26262a", .kind = "rubber"}}, {"metal", {.label = "Rims, spokes & bar", .color = "#aeb4ba", .kind = "metal"}}, {"trim", {.label = "Saddle & grips", .color = "#3a2a22", .kind = "leather"}}},
    .grip = "handle",
    .build = [](const PropDraw& d) {
      // drawn in the rider's world, {to the left, up, forward} from the ground under the hips: the grip's {y, -x, z} from the right fist
      const double BY = BIKE.bar[1], BZ = BIKE.bar[2], HX = BIKE.apart / 2, R = 0.34, PY = BIKE.bracket[1], PZ = BIKE.bracket[2];
      const auto W = [&](double x, double y, double z) { return Vec3(BY - y, x + HX, z - BZ); };
      const auto across = [&](double x, double y, double z) { return xf({BY - y, x + HX, z - BZ}); };
      const auto tube = [&](const char* ch, const Vec3& a, const Vec3& b, double r = 0.016) { sweep(d.m(ch), {a, b}, r, d.sk, {.cols = 6, .caps = true}); };
      const V2 REAR = {0.34, -0.36}, FRONT = {0.34, 0.76};
      for (const auto& [y, z] : {REAR, FRONT}) {
        const auto rim = [&, y = y, z = z](double r) {
          List<Vec3> out;
          for (int i = 0; i < 21; i++) out.push_back(W(0, y + r * sin((i / 20.0) * TAU), z + r * cos((i / 20.0) * TAU)));
          return out;
        };
        sweep(d.m("wheel"), rim(R - 0.017), 0.017, d.sk, {.cols = 6});
        sweep(d.m("metal"), rim(R - 0.04), 0.008, d.sk, {.cols = 5});
        for (int i = 0; i < (d.worn >= 3 ? 7 : 10); i++) {
          const double a = (i / 10.0) * TAU + 0.2;
          tube("metal", W(i % 2 ? 0.02 : -0.02, y, z), W(0, y + (R - 0.04) * sin(a), z + (R - 0.04) * cos(a)), 0.003);
        }
        cyl(d.m("metal"), across(0, y, z), 0.018, 0.018, 0.1, d.sk, 8);
      }
      // the frame: seat tube, top tube, down tube, head tube; stays to the back wheel and a fork to the front one
      const Vec3 seat = W(0, 0.88, -0.07), head = W(0, 0.93, 0.44), neck = W(0, 0.76, 0.5), bb = W(0, PY, PZ);
      tube("main", bb, seat, 0.017);
      tube("main", W(0, 0.84, -0.06), W(0, 0.9, 0.45));
      tube("main", neck, bb, 0.019);
      tube("main", head, neck, 0.021);
      for (int k : {1, -1}) {
        tube("main", bb, W(k * 0.05, REAR[0], REAR[1]), 0.011);
        tube("main", W(0, 0.84, -0.06), W(k * 0.05, REAR[0], REAR[1]), 0.009);
        sweep(d.m("main"), {neck, W(k * 0.05, 0.62, 0.56), W(k * 0.05, FRONT[0], FRONT[1])}, 0.011, d.sk, {.cols = 6, .caps = true});
      }
      cyl(d.m("main"), across(0, PY, PZ), 0.026, 0.026, 0.075, d.sk, 8);
      cyl(d.m("metal"), across(-0.048, PY, PZ), 0.095, 0.095, 0.006, d.sk, 16);
      // the post and the saddle, the stem and the bar with a grip at each end
      tube("metal", seat, W(0, 0.93, -0.08), 0.012);
      ball(d.m("trim"), xf({BY - 0.935, HX, -0.03 - BZ}, {0, 0, 0}, {0.022, 0.07, 0.14}), d.sk, {.rows = 5, .cols = 8});
      sweep(d.m("metal"), {head, W(0, 0.99, 0.43), W(0, BY, BZ)}, 0.012, d.sk, {.cols = 6, .caps = true});
      cyl(d.m("metal"), across(0, BY, BZ), 0.011, 0.011, BIKE.apart - 0.1, d.sk, 8);
      for (int k : {1, -1}) cyl(d.m("trim"), across(k * HX, BY, BZ), 0.016, 0.016, 0.12, d.sk, 8);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"second", {0, BIKE.apart, 0}}}; },
  });

  reg({
    .id = "ropecoil",
    .label = "Coil of rope",
    .about = "A coil of hemp rope, 36 cm across, hung from the fist by its top with a few turns whipped round it there and an end hanging: it hangs to +Z, its foot 35 cm from the fist, the coil in the plane of the fist and the arm. `CarryHung`.",
    .kind = "load",
    .channels = {{"main", {.label = "Rope", .color = "#c2a878", .kind = "straw"}}, {"trim", {.label = "Whipping", .color = "#8a6f45", .kind = "straw"}}},
    .grip = "handle",
    .thick = 0.035,
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double R = COIL.r, DROP = COIL.drop, cy = DROP - R - 0.008;
      const Mat4 at = hung(DROP);
      // six turns, each a little off the last: side by side through the fist, spread where they hang
      for (int i = 0; i < (d.worn >= 3 ? 4 : 6); i++) {
        const double dx = ((i % 3) - 1) * 0.013 * d.hand, dr = (i / 3 - 0.5) * 0.026;
        List<Vec3> pts;
        for (int j = 0; j < 20; j++) {
          const double a = (j / 20.0) * TAU, low = 0.5 - 0.5 * cos(a - PI / 2);
          pts.push_back(Vec3(dx * (1 + 1.2 * low) + 0.006 * sin(3 * a + i), cy + (R + dr * low) * sin(a) - 0.012 * low * (i % 2), (R + dr * low) * cos(a)).applyMatrix4(at));
        }
        sweep(d.m("main"), pts, 0.011, d.sk, {.closed = true, .cols = 5});
      }
      // the whipping either side of the fist, and the end that hangs from it (frayed out on a worn one)
      for (int s : {-1, 1}) cyl(d.m("trim"), xf({0, s * 0.062, 0.012}), 0.022 * d.hand, 0.022 * d.hand, 0.03, d.sk, 8);
      sweep(d.m("main"), through(at, {{0, DROP - 0.012, 0.075}, {0.022, DROP - 0.09, 0.085}, {0.026, DROP - 0.2, 0.08}}), 0.0085, d.sk, {.cols = 5, .caps = true});
      if (d.worn >= 2) for (int s : {-1, 0, 1}) sweep(d.m("trim"), through(at, {{0.026, DROP - 0.2, 0.08}, {0.026 + s * 0.012, DROP - 0.235, 0.08 + s * 0.008}}), 0.003, d.sk, {.cols = 4});
      else cyl(d.m("trim"), at * xf({0.026, DROP - 0.2, 0.08}), 0.0105, 0.0105, 0.022, d.sk, 6);
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, COIL.drop}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "cablecoil",
    .label = "Coil of cable",
    .about = "A coil of sheathed cable, 33 cm across, held by its top where two ties bind it, a plug on each of its ends: it hangs to +Z, its foot 35 cm from the fist. `CarryHung`.",
    .kind = "load",
    .filed = filed("modern scifi wasteland"),
    .channels = {{"main", {.label = "Cable", .color = "#26282c", .kind = "rubber"}}, {"trim", {.label = "Ties & plugs", .color = "#d9a52a", .kind = "plastic"}}},
    .grip = "handle",
    .thick = 0.035,
    .hangs = true,
    .build = [](const PropDraw& d) {
      const double R = COIL.r, DROP = COIL.drop, cy = DROP - R - 0.008;
      const Mat4 at = hung(DROP);
      for (int i = 0; i < (d.worn >= 3 ? 5 : 8); i++) {
        const double dx = ((i % 4) - 1.5) * 0.0085 * d.hand, dr = (i / 4 - 0.5) * 0.02;
        List<Vec3> pts;
        for (int j = 0; j < 20; j++) {
          const double a = (j / 20.0) * TAU, low = 0.5 - 0.5 * cos(a - PI / 2);
          pts.push_back(Vec3(dx * (1 + 0.8 * low) + 0.004 * sin(3 * a + i), cy + (R + dr * low) * sin(a) - 0.008 * low * (i % 2), (R + dr * low) * cos(a)).applyMatrix4(at));
        }
        sweep(d.m("main"), pts, 0.007, d.sk, {.closed = true, .cols = 5});
      }
      for (int s : {-1, 1}) cyl(d.m("trim"), xf({0, s * 0.058, 0.01}), 0.021 * d.hand, 0.021 * d.hand, 0.014, d.sk, 8);
      // the two ends, each with its plug (one plug cut off a coil that is worn)
      for (int s : {-1, 1}) {
        if (d.worn >= 2 && s < 0) continue;
        sweep(d.m("main"), through(at, {{s * 0.012, DROP - 0.02, 0.07}, {s * 0.03, DROP - 0.1, 0.085}, {s * 0.034, DROP - 0.17, 0.08}}), 0.007, d.sk, {.cols = 5, .caps = true});
        cyl(d.m("trim"), at * xf({s * 0.034, DROP - 0.19, 0.08}), 0.011, 0.0125, 0.045, d.sk, 6);
      }
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, 0, COIL.drop}}, {"up", {0, 0, -1}}}; },
  });

  reg({
    .id = "brick",
    .label = "Brick",
    .about = "A fired clay brick, 21 cm long, lying along the open hand with a smear of old mortar on its upper face (broken short when it is worn). `Give`, `Take`, `Throw`.",
    .kind = "load",
    .filed = filed("ancient medieval-modern wasteland"),
    .channels = {{"main", {.label = "Clay", .color = "#a5523a", .kind = "plastic"}}, {"trim", {.label = "Mortar", .color = "#b9b3a6", .kind = "felt"}}},
    .grip = "item",
    .build = [](const PropDraw& d) {
      // long way along the fingers, flat on the palm
      const Mat4 lie = onPalm().setPosition(0.02, 0, 0.03);
      const double L = d.worn >= 2 ? 0.17 : 0.21;
      box(d.m("main"), lie * xf({0, (L - 0.21) / 2, 0}), {0.1, L, 0.065}, d.sk);
      box(d.m("trim"), lie * xf({0.01, -0.02, 0.033}, {0, 0, 0.2}), {0.06, 0.1, 0.003}, d.sk);
      box(d.m("trim"), lie * xf({-0.0505, -0.01, 0}), {0.003, 0.12, 0.04}, d.sk);
    },
  });

  reg({
    .id = "kindling",
    .label = "Faggot of sticks",
    .about = "A faggot of brushwood to light a fire with: thirty thin sticks half a metre long stood on end, bound with two green withies, a few twigs standing out of the top (fewer sticks on a worn one). In the frame the firewood has: it hangs from a fist by its loop, stands on its foot, and is carried in both arms against the belly (`CarryArms`).",
    .kind = "load",
    .channels = {{"main", {.label = "Sticks", .color = "#7a5a3a", .kind = "felt"}}, {"cut", {.label = "Cut ends", .color = "#d9b98a", .kind = "plastic"}}, {"trim", {.label = "Withies", .color = "#5c6b3a", .kind = "straw"}}},
    .grip = "handle",
    .thick = 0.01,
    .build = [](const PropDraw& d) {
      const double H = FAGGOT.h, T = FAGGOT.top;
      // one stick in the middle and three rings round it, each its own length, thickness and lean
      int i = 0;
      for (const auto& [out, count] : Line{{0, 1}, {0.042, 6}, {0.084, 10}, {0.124, 13}}) for (int k = 0; k < count; k++, i++) {
        if (d.worn >= 2 && i % (d.worn >= 3 ? 4 : 7) == 3) continue;
        const double a = (k / count) * TAU + out * 21, r = 0.0125 + 0.004 * ((i * 7) % 3), len = H - ((i * 5) % 4) * 0.03;
        const Mat4 at = xf({out * cos(a), -T - H + len / 2, out * sin(a)}, {((i % 3) - 1) * 0.035, a, (((i * 3) % 5) - 2) * 0.018});
        cyl(d.m("main"), at, r * 0.75, r, len, d.sk, 5);
        for (int s : {-1, 1}) cyl(d.m("cut"), at * xf({0, s * (len / 2 + 0.001), 0}), r * (s > 0 ? 0.66 : 0.88), r * (s > 0 ? 0.66 : 0.88), 0.003, d.sk, 5);
        // a twig forks off every fifth stick near its top
        if (i % 5 == 1) sweep(d.m("main"), through(at, {{r * 0.5, len / 2 - 0.12, 0}, {0.035, len / 2 - 0.03, 0.01}, {0.05, len / 2 + 0.05, 0.02}}), 0.0042, d.sk, {.cols = 4, .caps = true});
      }
      for (double y : {-T - 0.11, -T - H + 0.12}) sweep(d.m("trim"), tie(0.146, y), 0.006, d.sk, {.closed = true, .cols = 5});
      sweep(d.m("trim"), loop(0.045, T, 6, {Vec3(0.146, -T - 0.11, 0), Vec3(0.1, -T - 0.03, 0)}, {Vec3(-0.1, -T - 0.03, 0), Vec3(-0.146, -T - 0.11, 0)}), 0.0045, d.sk, {.cols = 5});
    },
    .spots = [](const SpotsFor&) -> Spots { return {{"foot", {0, -FAGGOT.top - FAGGOT.h, 0}}, {"up", {0, 1, 0}}, {"middle", {0, -FAGGOT.top - FAGGOT.h / 2, 0}}}; },
  });
}
}  // namespace fx
