// Historical and fantasy wear: padded jacks and mail, doublets and wrap robes, breeches, hose and kilts, period hats and
// helmets, masks, shoulder pieces, and the things an adventurer hangs from the hip and the back.
#include "historic.h"

#include "../anim/pose.h"
#include "../body/body.h"
#include "../carry.h"
#include "../config.h"
#include "../core/prims.h"
#include "../props/index.h"
#include "back.h"
#include "boots.h"
#include "bottoms.h"
#include "capes.h"
#include "drape.h"
#include "gear.h"
#include "glasses.h"
#include "hair.h"
#include "hats.h"
#include "lie.h"
#include "neck.h"
#include "pockets.h"
#include "tops.h"
#include "util.h"

namespace fx::parts {

using anim::curve;
using body::faceInfo;
using gear::on, gear::strap, gear::Y;
using hair::stand;
using hats::gapOf;
using neck::fringe, neck::strip;
using tops::Fit;

// ---- what other files use of this one --------------------------------------------------

Pt onSkirt(Ctx& c, const SkirtOpts& o, double theta, double y, double lift) {
  const Tube& torso = c.t.torso;
  const double widest = torso.m("hips"), hipsY = torso.sOf(widest);
  const double hem = o.hem - (o.hemFn ? o.hemFn(theta) : 0);
  const double t = max(torso.tOf(y), widest);
  Vec3 p, n;
  torso.surf(t, theta, p, n);
  const double below = smoothstep(o.top, hem, y);
  const double grow = 1 + o.flare * below + max(0, hipsY - y) * 0.12;
  double gap = o.offset + o.extra + lift + o.bloom * smoothstep(0, 0.07, o.top - y);
  if (o.pleats) {
    const double ph = (theta * o.pleats) / TAU;
    gap += o.pleatDepth * below * (o.sharp ? pow(max(0, ph - floor(ph + 1e-6)), 1.3) : 0.5 + 0.5 * cos(theta * o.pleats));
  }
  double x = p.x * grow + n.x * gap, z = p.z * grow + n.z * gap;
  const double r = either(hyp(x, z), 1e-6), cx = x / r, cz = z / r;
  const double need = outsideThighs(c, o)(cx, cz, y), more = o.extra + lift;
  if (need && need + more > r) x = cx * (need + more), z = cz * (need + more);
  return {Vec3(x, y, z), Vec3(n.x, 0, n.z).normalize()};
}

Yoke yokeOn(Ctx& c, double over) {
  const double gap = topGap(c) + over;
  return {[torso = &c.t.torso, gap, clear = shoulderClear(c, gap)](double t, double theta, double extra) {
    Vec3 out, n;
    torso->surf(t, theta, out, n);
    return clear(out.addScaledVector(n, gap + extra), extra);
  }, gap};
}

Ease faceGap(Ctx& c, double base, double spreadBy) {
  return [&c, base, spreadBy](double th, double t) {
    Vec3 p, n;
    c.t.head.surf(t, th, p, n);
    const double y = c.t.head.sOf(t);
    return base + max(noseAt(c, y, p.x / spreadBy), lipsAt(c, y, p.x / spreadBy));
  };
}

double armGapH(Ctx& c, bool fore) {
  double g = armGap(c, fore);
  const PartDef* top = c.wears("top");
  if (!top) return g;
  const double base = c.has("top", "outer") ? LAYER.outer : LAYER.top;
  if (c.has("top", "longsleeve")) g = max(g, base + 0.007);
  if (!fore) {
    if (top->id == "doublet") g = max(g, base + 0.02);
    if (top->id == "peasant") g = max(g, LAYER.top + 0.008);
  } else if (top->id == "kimono") g = max(g, base + 0.014);
  return g;
}

BeltAt hipHang(Ctx& c, const Str& channel, double dropAt, double drop) {
  const double y = c.d.hipY + 0.072;
  if (!c.has("belt")) return belt(c, channel, {.y = y, .width = 0.024, .drop = drop, .dropAt = dropAt, .thick = 0.004});
  return {[torso = &c.t.torso, gap = waistGap(c), y](double th, double lift, double dy) {
    const double t = torso->tOf(y + dy);
    return on(*torso, t, th, gap(th, t) + 0.015 + lift);
  }};
}

namespace {
/** How far from the middle of the body the skirts worn stand out at a height, a finger's breadth of their folds left out; 0 without one. */
double offSkirts(Ctx& c, double th, double y) {
  const Tube& torso = c.t.torso;
  const double hips = torso.sOf(torso.m("hips"));
  double r = 0;
  for (const Hung& worn : c.skirts()) {
    const SkirtOpts& o = worn.shape;
    if (y > o.top || y < o.hem - 0.02) continue;
    const double below = smoothstep(o.top, o.hem, y);
    const Vec3 q = torso.pos(max(torso.tOf(y), torso.m("hips")), th);
    const double fold = 0.7 * (o.pleats ? o.pleatDepth : 0) * below + 0.002;
    // (the cloth where it really is, held off the thighs and the seat: the line of the hips alone runs under it halfway down)
    const Vec3 cloth = onSkirt(c, o.with({.pleats = 0.0}), th, y).p;
    r = max(r, hyp(q.x, q.z) * (1 + o.flare * below + 0.12 * max(0, hips - y)) + o.offset + fold, hyp(cloth.x, cloth.z) + fold);
  }
  return r;
}
}  // namespace

Pt hung(Ctx& c, const BeltAt& at, double th, double dy, double lift) {
  const double skirted = c.has("top", "skirted") ? 0.02 * smoothstep(0, -0.08, dy) : 0;
  // the hips stop a little way down: below that it hangs straight, off whichever is wider, belt line or hip
  const Pt a = at(th, lift, 0), b = at(th, lift, max(dy, -0.055));
  const Pt& base = hyp(b.p.x, b.p.z) > hyp(a.p.x, a.p.z) ? b : a;
  const Vec3 n = a.n.clone().setY(0).normalize();
  return {Vec3(base.p.x, a.p.y + dy, base.p.z).addScaledVector(n, max(skirted, offSkirts(c, th, a.p.y + dy - 0.03) - hyp(base.p.x, base.p.z))), n};
}

Vec3 overSkirts(Ctx& c, const Vec3& p, double off) {
  Vec3 out = p;
  const double r = hyp(p.x, p.z), need = offSkirts(c, atan2(p.z, p.x), p.y);
  if (need && need + off > r) out.x *= (need + off) / r, out.z *= (need + off) / r;
  return out;
}

Pt hanger(Ctx& c, const Str& channel, const BeltAt& at, double th, double halfW) {
  const Pt a = at(th, 0.0015, 0.02), b = at(th, 0.0045, 0), d = at(th, 0.0015, -0.022);
  const Vec3 across = Vec3().crossVectors(Y, b.n).normalize();
  sweep(c.m(channel), {a.p, b.p, d.p}, Girth(halfW, 0.0022), hipSkin(c, b.p), {.cols = 4, .caps = true, .up = across});
  return d;
}

void dropStrap(Ctx& c, const Str& channel, const Vec3& a, const Vec3& b, const Vec3& out, const SkinAlong& skin, double halfW) {
  const Vec3 across = Vec3().crossVectors(b.clone().sub(a), out).normalize();
  sweep(c.m(channel), {a, a.clone().lerp(b, 0.5).addScaledVector(out, 0.004), b}, Girth(halfW, 0.002), skin, {.cols = 4, .up = across});
}

namespace {

struct SheathOpts {
  /** Mouth of the sheath, direction it points, and out from the body. */
  Vec3 top, dir, out;
  /** Its length and half-width. */
  double len = 0, w = 0;
  /** Grip length and half-length of the guard. */
  double grip = 0, guard = 0;
  Skin skin;
  /** Leave the blade out (an empty sheath) or the tip fitting off. */
  bool empty = false, noChape = false;
  /** The carry point this sheath is, on the bone it hangs from: the blade is then the thing kept there. */
  Str keep = {};
  Bone bone = Hips;
  /** It is the left hand's: the blade faces the other way in it. */
  bool left = false;
};
/** Points for hanging it, and across the flat of the blade. */
struct Sheathed { Vec3 mouth, band, wide; };

/** A blade in its sheath: leather with a metal mouth, band and tip, and the hilt standing out of it. */
Sheathed sheathed(Ctx& c, const Str& sheath, const Str& metal, const Str& grip, const SheathOpts& o) {
  const Vec3& dir = o.dir;
  const double len = o.len, w = o.w;
  const Skin& skin = o.skin;
  // the flat of the blade lies against the body
  const Vec3 wide = Vec3().crossVectors(dir, o.out).normalize();
  const auto P = [&](double d, double lift = 0) { return o.top.clone().addScaledVector(dir, d).addScaledVector(o.out, lift); };
  const double th = w * 0.42;
  // with the blade out the mouth is open: the leather starts a little way down, and its end is the floor one looks in at
  const bool open = o.empty || (!o.keep.empty() && !c.home(o.keep));
  const double deep = open ? len * 0.06 : 0;
  sweep(c.m(sheath), {P(deep), P(len * 0.5), P(len)}, [&](double f) { return Girth(w * (1 - 0.5 * f), th * (1 - 0.3 * f)); }, skin, {.cols = 8, .caps = true, .up = wide});
  if (open) {
    // the collar, turned over its rim and down the inside
    Vec3 flat = o.out.clone().addScaledVector(dir, -o.out.dot(dir)).normalize();
    const Mat4 M = Mat4().makeBasis(wide.clone().multiplyScalar(-w * 1.12), dir.clone().negate(), flat.multiplyScalar(th * 1.25)).setPosition(P(0));
    lathe(c.m(metal), {{1, -len * 0.07}, {1, 0.002}, {0.94, 0.0045}, {0.87, 0.002}, {0.85, -deep}}, M, skin, {.cols = 8});
  } else sweep(c.m(metal), {P(-0.002), P(len * 0.07)}, Girth(w * 1.12, th * 1.25), skin, {.cols = 8, .caps = true, .up = wide});
  const double bandAt = len * 0.3;
  sweep(c.m(metal), {P(bandAt - 0.009), P(bandAt + 0.009)}, Girth(w * 0.94, th * 1.2), skin, {.cols = 8, .caps = true, .up = wide});
  if (!o.noChape) sweep(c.m(metal), {P(len * 0.88), P(len * 0.96), P(len + 0.012)}, [&](double f) { return Girth(w * (0.62 - 0.4 * f), th * (0.85 - 0.3 * f)); }, skin, {.cols = 8, .caps = true, .up = wide});
  const auto hilt = [&] {
    const Vec3 g = P(-0.012);
    sweep(c.m(metal), {g.clone().addScaledVector(wide, -o.guard), g, g.clone().addScaledVector(wide, o.guard)}, [&](double f) { return Girth(th * 0.9, th * (0.75 + 0.5 * abs(2 * f - 1))); }, skin, {.cols = 6, .caps = true, .up = dir});
    sweep(c.m(grip), {P(-0.018), P(-0.018 - o.grip * 0.5), P(-0.018 - o.grip)}, [&](double f) { return Girth(w * (0.44 + 0.08 * sin(PI * f))); }, skin, {.cols = 8});
    const Vec3 pm = P(-0.018 - o.grip - w * 0.45);
    ball(c.m(metal), Mat4().makeScale(w * 0.72, w * 0.72, w * 0.72).setPosition(pm), skin, {.rows = 5, .cols = 8});
    // the blade is only ever seen out of its sheath: a diamond section, slim enough to go back in
    constexpr double taper[] = {1, 0.86, 0.66, 0.08};
    if (!c.alone.empty()) sweep(c.m(metal), {P(-0.008), P(len * 0.45), P(len * 0.82), P(len * 0.95)}, [&](double f) { return Girth(w * 0.76 * taper[toInt(round(f * 3))], th * (0.34 - 0.14 * f)); }, skin, {.cols = 4, .caps = true, .up = wide});
  };
  if (!o.keep.empty()) c.keep(o.keep, {.bone = o.bone, .at = P(-0.018 - o.grip / 2), .y = dir, .z = o.left ? wide.clone().negate() : wide, .pull = {0, -len, 0}}, o.empty ? Fn<void(const Mat4&)>() : Fn<void(const Mat4&)>(hilt));
  else if (!o.empty) hilt();
  return {P(len * 0.035, th), P(bandAt, th), wide};
}

}  // namespace

namespace {

List<Cover> all(const Cover& one, const List<Cover>& more = {}, const List<Cover>& last = {}) {
  List<Cover> covers{one};
  covers.insert(covers.end(), more.begin(), more.end());
  covers.insert(covers.end(), last.begin(), last.end());
  return covers;
}

/** A flat tape lying on a tube along a path of (t, theta): collar bands, bindings, straps. */
List<Pt> tape(Ctx& c, const Str& channel, const AnyTube& tube, const Path& path, const Over& off, const Of<double(double f)>& halfW, double thick = 0.003, int n = 10) {
  const Tube& tb = tube.in(c);
  List<Pt> pts;
  List<Skin> skins;
  for (int i = 0; i <= n; i++) {
    const auto [t, th] = path(double(i) / n);
    pts.push_back(on(tb, t, th, off(th, t)));
    skins.push_back(skinAt(tb, t));
  }
  ribbon(c.m(channel), pts, halfW, thick, [&](const Vec3& p) {
    int best = 0;
    double bd = INF;
    for (int i = 0; i <= n; i++) {
      const double d = pts[i].p.distanceToSquared(p);
      if (d < bd) bd = d, best = i;
    }
    return skins[best];
  });
  return pts;
}

/** What a blade or claws leave behind: a few parallel pen strokes. */
void gashes(Ctx& c, const Str& ink, const AnyTube& tube, const Over& off, double t, double theta, double len, double lean, int count = 3) {
  const Tube& tb = tube.in(c);
  List<Stroke> list;
  for (int i = 0; i < count; i++) {
    const double a = theta + (i - (count - 1) / 2.0) * 0.1, l = (len * (0.7 + 0.3 * cos(i * 2.3))) / tb.length;
    list.push_back({t + l / 2, t - l / 2, a - lean / 2, a + lean / 2});
  }
  strokes(c, ink, tb, [&](double th, double tt) { return off(th, tt) + 0.0008; }, list, {.width = 0.0034});
}

struct KnotOpts { double size = 1, len = 0.16; Bone bone = Hips; };
/** A cloth knot with two hanging tails, on the torso. */
void knotAndTails(Ctx& c, const Str& channel, double t, double theta, double off, const KnotOpts& o = {}) {
  const Tube& torso = c.t.torso;
  const double k = o.size;
  const Pt at = on(torso, t, theta, off);
  ball(c.m(channel), facing(at.p, at.n, {0.022 * k, 0.026 * k, 0.014 * k}), skinAt(torso, t), {.rows = 5, .cols = 8, .warp = [](Vec3& q) { q.multiplyScalar(1 / max(abs(q.x), abs(q.y), 0.72)); }});
  const Vec3 side = Vec3().crossVectors(Y, at.n).normalize();
  for (const double s : {-1, 1}) {
    const double l = o.len * (s > 0 ? 0.78 : 1);
    List<Vec3> pts;
    for (const double f : {0.0, 0.33, 0.66, 1.0}) pts.push_back(at.p.clone().addScaledVector(side, s * (0.012 + 0.02 * f) * k).add(Vec3(0, -l * f, 0)).addScaledVector(at.n, 0.004 + 0.012 * f));
    sweep(c.m(channel), pts, Girth(0.0035, 0.017 * k), c.rigid(o.bone), {.cols = 6, .caps = true, .up = at.n});
  }
}

// ---- tops ------------------------------------------------------------------------------

void onTheBody() {
  registerPart({
    .id = "gambeson",
    .slot = "top",
    .filed = filed("medieval renaissance europe"),
    .label = "Gambeson",
    .tags = {"outer", "skirted", "longsleeve", "thicksleeves"},
    .channels = {
      {"main", {.label = "Quilted linen", .color = "#b9a57c"}},
      {"trim", {.label = "Collar, cuffs & edging", .color = "#6f3b2a"}},
      {"strap", {.label = "Belt & straps", .color = "#4a3524", .kind = "leather"}},
      {"metal", {.label = "Buckles", .color = "#b5ad98", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length;
      const double O = LAYER.outer + 0.0015;
      const double waist = t.m("waist", -0.035), yoke = t.m("chest", 0.045);
      // diamond quilting: each diamond is a shallow pillow between two families of stitched lines
      const double K = 6, M = (PI * L) / 0.1;
      const auto quilt = [=](double th, double tt) { return 0.0034 * abs(sin(K * th + M * tt) * sin(K * th - M * tt)) * (1 - smoothstep(yoke - 0.02 / L, yoke, tt)); };
      const Fit fit = [=](double th, double tt) { return O + quilt(th, tt); };
      const Line neck = [n = t.m("neckBase", -0.006)] { return n; };
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); }, {}, 34, 48);
      List<Stroke> lines;
      const double dth = (M * (yoke - waist)) / K;
      for (int i = 0; i < 2 * K; i++) {
        const double a = (i * PI - M * waist) / K, b = (i * PI + M * waist) / K;
        lines.push_back({waist + 0.004 / L, yoke, a, a - dth});
        lines.push_back({waist + 0.004 / L, yoke, b, b + dth});
      }
      strokes(c, "ink", "torso", O + 0.0011, lines, {.width = 0.0017, .taper = false, .n = 8});
      // the yoke is stitched in straight channels
      for (const double centre : {FRONT, BACK}) {
        strokes(c, "ink", "torso", O + 0.0008, {{yoke, yoke, centre - 1.0, centre + 1.0}}, {.width = 0.002, .taper = false, .n = 12});
        torsoStrokes(c, "ink", O + 0.0008, {{yoke, t.m("collar", 0.0), 0.3, 0.3}, {yoke, t.m("shoulder", 0.012), 0.6, 0.62}}, {.width = 0.0016, .taper = false}, centre);
      }
      // standing collar, open at the throat
      if (!c.torn()) c.loft("trim", "torso", {.from = t.m("neckBase", -0.016), .to = t.m("neckBase", 0.036), .steps = 5, .theta = V2{FRONT + 0.16, FRONT + TAU - 0.16}, .offset = [=](double k) { return lerp(O - 0.001, 0.0115, k) + 0.003 * sin(PI * k); }, .lipEnd = 0.006});
      // closed down the front with buckled straps
      ridge(c, "trim", "torso", waist, t.m("neckBase", -0.012), FRONT, 0.05, O + 0.001, 0.0022, 30);
      const int gone = c.ragged() ? toInt(floor(c.rand(1) * 4)) : -1;
      for (int i = 0; i < 4; i++) {
        const double tt = lerp(t.m("waist", 0.035), t.m("chest", 0.075), i / 3.0), hw = 0.011 / L;
        if (i == gone || (c.torn() && i == (gone + 2) % 4)) {
          // the strap has lost its buckle and hangs from its stitching
          patch(c, "strap", "torso", tt - hw, tt + hw, FRONT + 0.05, FRONT + 0.22, O + 0.003, 0.003, 3);
          piping(c, "strap", "torso", [&](double f) { return V2{tt - (0.006 + 0.05 * f) / L, FRONT + 0.06 - 0.03 * f}; }, [&](double, double t2) { return O + 0.006 + 0.01 * smoothstep(tt, tt - 0.05 / L, t2); }, 0.006, 4, 4);
          continue;
        }
        patch(c, "strap", "torso", tt - hw, tt + hw, FRONT - 0.24, FRONT + 0.22, O + 0.003, 0.003, 3);
        const Pt b = on(t, tt, FRONT - 0.12, O + 0.0068);
        boots::buckle(c.m("metal"), b.p, b.n, Vec3(1, 0, 0), 0.0105, 0.014, skinAt(t, tt), 0.002);
      }
      // sleeves quilted lengthwise
      const double wrist = arm.m("wrist", -0.012);
      const Fit sl = fitted(c, O - 0.003, {.tight = 0.003, .slack = 0.005, .folds = 0.004});
      fittedSleeves(c, "main", wrist, sl, {.ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        List<Stroke> down;
        for (const double a : {45, 135, 225, 315}) down.push_back({arm.m("shoulder", 0.045), wrist - 0.05 / AL, a * DEG, a * DEG});
        strokes(c, "ink", c.tube("arm", side), [&](double th, double tt) { return sl(th, tt) + 0.0006; }, down, {.width = 0.0014, .taper = false, .n = 12});
      });
      if (!c.ragged()) cuffs(c, "trim", wrist, sl(0, wrist) - 0.001, 0.04, 0.005);
      // the skirt: stiff padded channels, split at the front
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.115, .offset = O, .flare = 0.04, .pleats = 12, .pleatDepth = 0.007, .theta = V2{FRONT + 0.07, FRONT + TAU - 0.07}, .rows = 12, .cols = 48, .stiff = 0.05, .bloom = 0.009});
      skirt(c, "main", shape);
      if (!c.ragged()) skirt(c, "trim", shape.with({.range = V2{10 / 12.0, 1}, .extra = 0.003}));
      skirtLines(c, "ink", shape, spread(FRONT + 0.07 + TAU / 24, FRONT + TAU - 0.07 - TAU / 24, 11), {2 / 12.0, c.ragged() ? 1 : 10 / 12.0}, 0.006);
      // belt with a long tail
      const double b0 = t.m("waist", -0.062), b1 = t.m("waist", -0.014);
      band(c, "strap", "torso", b0, b1, O + 0.004, 0.006);
      plateBuckle(c, "metal", on(t, (b0 + b1) / 2, FRONT, O + 0.0105), 0.052, 0.05);
      piping(c, "strap", "torso", [&](double f) { return V2{(b0 + b1) / 2 - (0.11 * f) / L, FRONT - 0.2 - 0.07 * f}; }, [&](double, double tt) { return O + 0.012 + 0.016 * smoothstep((b0 + b1) / 2, b0 - 0.08 / L, tt); }, [](double f) { return 0.0075 * (1 - 0.45 * f); }, 6, 4);
      if (c.torn()) {
        // slashed open: the wadding shows
        gashes(c, "ink", "torso", O + 0.003, t.m("chest", -0.03), FRONT - 0.55, 0.11, 0.3);
        gashes(c, "ink", c.t.armR, [&](double th, double tt) { return sl(th, tt) + 0.001; }, arm.m("bicep", 0.03), 70 * DEG, 0.07, 0.5, 2);
      }
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.035), c.t.torso.m("collar", -0.02)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "doublet",
    .slot = "top",
    .filed = filed("renaissance europe"),
    .label = "Doublet",
    .tags = {"outer", "longsleeve", "thicksleeves"},
    .channels = {
      {"main", {.label = "Doublet", .color = "#7a2330", .kind = "felt"}},
      {"slash", {.label = "Slashes & frills", .color = "#e8dcc0"}},
      {"trim", {.label = "Piping, wings & collar", .color = "#2b1d20", .kind = "leather"}},
      {"buttons", {.label = "Buttons", .color = "#d2b56a", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length;
      const double O = LAYER.outer - 0.001;
      const Fit fit = [=] { return O; };
      const double hem = t.m("belt", -0.022);
      const Line neck = [n = t.m("neckBase", -0.008)] { return n; };
      bodice(c, "main", hem, neck, O, {}, 30);
      bodyLines(c, "ink", fit, hem + 0.016 / L, {.front = 0.4});
      strokes(c, "ink", "torso", fit, {{hem + 0.02 / L, t.m("shoulder", -0.05), BACK, BACK}}, {.width = 0.0018, .taper = false});
      // a panelled front: piped seams either side of the buttons
      for (const double s : {1, -1}) piping(c, "trim", "torso", [&](double f) { return V2{lerp(hem + 0.012 / L, t.m("collar", 0.0), f), FRONT + s * lerp(0.2, 0.62, pow(f, 1.6))}; }, O + 0.0006, 0.0032, 12, 5);
      constexpr int nb = 7;
      for (int i = 0; i < nb; i++) {
        // a hard life costs buttons
        if (c.ragged() && c.rand(10 + i) < (c.torn() ? 0.45 : 0.25)) continue;
        const double tt = lerp(hem + 0.03 / L, t.m("neckBase", -0.035), double(i) / (nb - 1));
        const Pt b = on(t, tt, FRONT, O + 0.0012);
        ball(c.m("buttons"), facing(b.p, b.n, {0.0075, 0.0075, 0.0045}), skinAt(t, tt), {.rows = 4, .cols = 8});
      }
      // slashes over the chest, showing the lining
      for (const double s : {1, -1}) for (int i = 0; i < 3; i++) {
        const double a = FRONT + s * (0.3 + 0.17 * i), t0 = t.m("chest", -0.035 + 0.012 * i);
        c.loft("slash", "torso", {.from = t0, .to = t0 + 0.075 / L, .cols = 4, .steps = 5, .theta = V2{a - 0.05, a + 0.05}, .offset = [=](double k, double th) { return O - 0.002 + 0.0045 * pow(max(0, sin(PI * k) * cos(((th - a) / 0.05) * (PI / 2))), 0.5); }});
      }
      // a waist seam, and a short skirt of stiff tabs below it
      band(c, "trim", "torso", hem - 0.002 / L, hem + 0.014 / L, O + 0.0005, 0.003);
      const SkirtOpts tabs{.top = t.sOf(hem) + 0.006, .hem = c.d.hipY - 0.03, .offset = O - 0.002, .flare = 0.1, .pleats = 10, .pleatDepth = 0.012, .sharp = true, .rows = 5, .cols = 50, .stiff = 0.3, .bloom = 0.01, .blend = V2{0.09, -0.02}, .clear = 0.045};
      skirt(c, "main", tabs);
      if (!c.ragged()) skirt(c, "trim", tabs.with({.range = V2{0.8, 1}, .extra = 0.0025}));
      // standing collar with a frill at its edge
      c.loft("trim", "torso", {.from = t.m("neckBase", -0.018), .to = t.m("neckBase", 0.03), .steps = 5, .theta = V2{FRONT + 0.1, FRONT + TAU - 0.1}, .offset = [=](double k) { return lerp(O - 0.001, 0.0105, k) + 0.0025 * sin(PI * k); }, .lipEnd = 0.005});
      if (!c.ragged()) c.loft("slash", "torso", {.from = t.m("neckBase", 0.022), .to = t.m("neckBase", 0.044), .cols = 48, .steps = 3, .offset = [](double k, double th) { return 0.009 + 0.012 * k + 0.004 * k * cos(th * 16); }, .lipEnd = 0.004});
      // sleeves: a shoulder wing, a puffed and paned upper arm, a close forearm
      const double wrist = arm.m("wrist", -0.012);
      const Fit sl = fitted(c, O - 0.004, {.tight = 0.0035, .slack = 0.004, .folds = 0.0035});
      fittedSleeves(c, "main", wrist, sl, {.ink = "ink", .neck = neck});
      const double s0 = arm.m("shoulder", 0.04), s1 = arm.m("elbow", -0.045);
      const auto puff = [](double k) { return 0.003 + 0.013 * pow(sin(PI * clamp(k, 0, 1)), 0.6); };
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        c.loft("slash", tube, {.from = s0, .to = s1, .steps = 8, .offset = [=](double k, double th, double tt) { return sl(th, tt) + puff(k); }});
        constexpr int N = 6;
        constexpr double w = (TAU / N) * 0.39;
        for (int i = 0; i < N; i++) {
          const double a = ((i + 0.5) / N) * TAU;
          c.loft("main", tube, {
            .from = s0 - 0.004 / AL,
            .to = s1 + 0.004 / AL,
            .cols = 4,
            .steps = 8,
            .theta = V2{a - w, a + w},
            .offset = [=](double k, double th, double tt) { return sl(th, tt) + puff(k) - 0.003 + 0.009 * pow(max(0, cos(((th - a) / w) * (PI / 2))), 0.45) * (0.45 + 0.55 * sin(PI * k)); },
          });
        }
        band(c, "trim", tube, s1 - 0.006 / AL, s1 + 0.016 / AL, sl(0, s1) + 0.002, 0.0045);
        // the wing stands over the armhole seam
        c.loft("trim", tube, {
          .from = arm.m("shoulder", -0.004),
          .to = arm.m("shoulder", 0.046),
          .cols = 16,
          .steps = 5,
          .theta = V2{-50 * DEG, 230 * DEG},
          .offset = [=](double k, double th, double tt) { return sl(th, tt) + 0.003 + (0.014 + 0.003 * cos(th * 9)) * sqrt(max(0, sin(PI * k))) * smoothstep(-50 * DEG, 5 * DEG, th) * smoothstep(230 * DEG, 175 * DEG, th); },
        });
        if (!c.ragged()) {
          band(c, "trim", tube, wrist - 0.03 / AL, wrist + 0.003 / AL, sl(0, wrist) - 0.001, 0.0045);
          c.loft("slash", tube, {.from = wrist - 0.004 / AL, .to = wrist + 0.024 / AL, .cols = 24, .steps = 3, .offset = [](double k, double th) { return 0.006 + 0.012 * k + 0.004 * k * cos(th * 9); }, .lipEnd = 0.003});
        }
      });
      if (c.torn()) gashes(c, "ink", "torso", O + 0.001, t.m("ribs", 0.02), FRONT + 0.75, 0.09, 0.3);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("belt", -0.022), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "hauberk",
    .slot = "top",
    .filed = filed("medieval europe norse"),
    .label = "Hauberk & tabard",
    .tags = {"outer", "skirted", "ease", "longsleeve", "thicksleeves"},
    .channels = {
      {"mail", {.label = "Mail", .color = "#8d949c", .kind = "mail"}},
      {"tabard", {.label = "Tabard", .color = "#8a1f2b"}},
      {"stripe", {.label = "Stripe & border", .color = "#e3c65a"}},
      {"under", {.label = "Padded sleeves", .color = "#6a5a44"}},
      {"leather", {.label = "Belt & edging", .color = "#4a3524", .kind = "leather"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length;
      const Dims& d = c.d;
      const double O = LAYER.outer - 0.003;
      const Fit fit = [O, ease = torsoEase(c)](double th, double tt) { return O + ease(th, tt); };
      const double waist = t.m("waist", -0.03);
      const Line neck = neckline(c, 0.004);
      underBriefs(c, "under");
      bodice(c, "mail", waist, neck, [=](double, double th, double tt) { return fit(th, tt); });
      // the mail stands up round the neck
      c.loft("mail", "torso", {.from = [=](double th) { return neck(th) - 0.014 / L; }, .to = t.m("neckBase", 0.03), .steps = 5, .offset = [=](double k) { return lerp(O, 0.0125, pow(k, 0.7)) + 0.002 * sin(PI * k); }, .lipEnd = 0.006});
      // mail to the elbow over padded sleeves
      const double wrist = arm.m("wrist", -0.012), end = arm.m("elbow", -0.035);
      const Fit sl = fitted(c, O - 0.003, {.tight = 0.002, .slack = 0});
      fittedSleeves(c, "mail", end, sl, {.lip = 0.008, .neck = neck});
      const Fit us = fitted(c, LAYER.top - 0.002, {.tight = 0.002, .slack = 0.005, .folds = 0.0035});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        band(c, "leather", tube, end - 0.018 / AL, end + 0.002 / AL, sl(0, end) + 0.0005, 0.0028);
        c.loft("under", tube, {.from = end - 0.04 / AL, .to = wrist, .rows = finer(arm, arm.m("elbow"), 24), .offset = [=](double, double th, double tt) { return us(th, tt); }, .lipEnd = 0.006});
        joint(c, "ink", tube, arm.m("elbow"), 0, us, {.count = 3, .reach = 0.035, .arc = 1.2});
        List<Stroke> down, links;
        for (const double a : {60, 180, 300}) down.push_back({arm.m("elbow", 0.05), wrist - 0.045 / AL, a * DEG, a * DEG});
        strokes(c, "ink", tube, [&](double th, double tt) { return us(th, tt) + 0.0005; }, down, {.width = 0.0014, .taper = false, .n = 8});
        // rows of links, drawn where the mail turns away from the light
        for (const double ds : {0.06, 0.1, 0.14}) links.push_back({arm.m("shoulder", ds), arm.m("shoulder", ds + 0.004), 200 * DEG, 340 * DEG});
        strokes(c, "ink", tube, [&](double th, double tt) { return sl(th, tt) + 0.0008; }, links, {.width = 0.002});
      });
      if (!c.ragged()) cuffs(c, "under", wrist, us(0, wrist) - 0.0005, 0.03, 0.0035);
      // the skirt of the mail ends in points
      const SkirtOpts mail = hipLength({.top = t.sOf(waist), .hem = d.hipY - 0.19, .offset = O, .flare = 0.03, .hemFn = [](double th) { return 0.03 * abs(mod((th * 8) / TAU, 1) * 2 - 1); }, .rows = 14, .cols = 48, .bloom = 0.009});
      skirt(c, "mail", mail);
      for (const double v : {0.3, 0.56, 0.8}) skirt(c, "ink", mail.with({.theta = V2{BACK - 1.9 + v, BACK - 0.5 + v}, .range = V2{v, v + 0.012}, .extra = 0.0012, .lip = 0.0}));
      for (const double v : {0.42, 0.68}) skirt(c, "ink", mail.with({.theta = V2{BACK + 0.6 - v, BACK + 1.8 - v}, .range = V2{v, v + 0.012}, .extra = 0.0012, .lip = 0.0}));
      // tabard: a panel front and back, joined over the shoulders
      const double W = 0.7, T = 0.0045;
      const double strapT = t.m("collar", 0.012);
      const Line top = [=](double th) { return neck(th) - 0.005 / L; };
      const auto edge = [=](double th, double centre) { return 1 - smoothstep(0.86, 1, abs(angDiff(th, centre)) / W); };
      const HemFn worn = c.ragged() ? HemFn([](double th) { return -0.05 * noise1(th * 7 + 3) - 0.03 * noise1(th * 19); }) : HemFn();
      for (const double centre : {FRONT, BACK}) {
        c.loft("tabard", "torso", {.from = [=] { return waist - 0.01 / L; }, .to = top, .rows = 24, .cols = 14, .theta = V2{centre - W, centre + W}, .offset = [=](double, double th, double tt) { return fit(th, tt) + T * edge(th, centre); }});
        c.loft("stripe", "torso", {.from = [=] { return waist - 0.01 / L; }, .to = top, .rows = 24, .cols = 4, .theta = V2{centre - 0.15, centre + 0.15}, .offset = [=](double, double th, double tt) { return fit(th, tt) + T + 0.0013; }});
        // torn right off at the back when it has seen too many fights
        if (centre == BACK && c.torn()) continue;
        const SkirtOpts panel = mail.with({.hem = d.hipY - 0.13, .theta = V2{centre - W, centre + W}, .hemFn = worn, .cols = 14.0, .extra = T + 0.001});
        skirt(c, "tabard", panel);
        skirt(c, "stripe", panel.with({.theta = V2{centre - 0.15, centre + 0.15}, .cols = 4.0, .extra = T + 0.0024, .lip = 0.0}));
        if (!c.ragged()) skirt(c, "stripe", panel.with({.range = V2{12 / 14.0, 1}, .extra = T + 0.0024}));
      }
      c.loft("tabard", "torso", {.from = strapT, .to = top, .rows = 5, .cols = 40, .offset = [=](double, double th, double tt) { return fit(th, tt) + T; }, .lipStart = 0.004, .lipEnd = 0.004});
      // belted over everything
      const double b0 = t.m("waist", -0.058), b1 = t.m("waist", -0.012);
      const auto over = [=](double th, double tt) { return fit(th, tt) + 0.002 + (T + 0.001) * max(edge(th, FRONT), edge(th, BACK)); };
      c.loft("leather", "torso", {.from = b0, .to = b1, .cols = 44, .steps = 5, .offset = [=](double k, double th, double tt) { return over(th, tt) + 0.0055 * sqrt(max(0, sin(PI * k))); }});
      plateBuckle(c, "mail", on(t, (b0 + b1) / 2, FRONT, over(FRONT, b0) + 0.006), 0.05, 0.048);
      piping(c, "leather", "torso", [&](double f) { return V2{(b0 + b1) / 2 - (0.12 * f) / L, FRONT + 0.2 + 0.06 * f}; }, [&](double, double tt) { return over(FRONT, b0) + 0.008 + 0.016 * smoothstep((b0 + b1) / 2, b0 - 0.08 / L, tt); }, [](double f) { return 0.0075 * (1 - 0.45 * f); }, 6, 4);
      if (c.torn()) gashes(c, "ink", "torso", [&](double th, double tt) { return fit(th, tt) + T + 0.002; }, t.m("chest", -0.02), FRONT - 0.4, 0.12, 0.35);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.02)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "peasant",
    .slot = "top",
    .filed = filed("medieval-sail europe"),
    .label = "Laced shirt & jerkin",
    .tags = {"outer", "open", "ease", "halfsleeves"},
    .variants = rolled({"outer", "open", "ease", "halfsleeves"}),
    .channels = {
      {"main", {.label = "Shirt", .color = "#d8ceb6"}},
      {"jerkin", {.label = "Jerkin", .color = "#6b4a2e", .kind = "leather"}},
      {"lace", {.label = "Laces", .color = "#2f2118", .kind = "leather"}},
      {"cord", {.label = "Rope belt", .color = "#a8905e", .kind = "straw"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length;
      const Ease ease = torsoEase(c);
      const double S = LAYER.top - 0.003;
      const double hem = t.m("hips", -0.01);
      // a loose shirt with a wide neck; its tail hangs out below the jerkin
      const Fit shirt = [=, belt = t.m("belt", 0.02)](double th, double tt) { return S + ease(th, tt) + 0.007 * (1 - smoothstep(hem, belt, tt)) * (0.7 + 0.3 * cos(th * 7)); };
      const Line neck = [t = &t](double th) { return t->m("neckBase", -0.03 - 0.04 * near(th, FRONT, 1.25)); };
      bodice(c, "main", hem, neck, [=](double, double th, double tt) { return shirt(th, tt); }, {}, 30, 36);
      collarTrim(c, "main", neck, S, 0.011);
      // the neck slit, laced
      const double n0 = neck(FRONT);
      strokes(c, "ink", "torso", S + 0.0006, {{n0 - 0.004 / L, n0 - 0.075 / L, FRONT - 0.07, FRONT}, {n0 - 0.004 / L, n0 - 0.075 / L, FRONT + 0.07, FRONT}}, {.width = 0.0022, .taper = false, .n = 4});
      List<Stroke> lace;
      for (int i = 0; i < 3; i++) {
        if (c.torn() && i == 0) continue;
        const double f = 0.12 + i * 0.26, w = 0.1 * (1 - f * 0.7);
        const double hi = n0 - (0.075 * f) / L, lo = n0 - (0.075 * (f + 0.2)) / L;
        lace.push_back({hi, lo, FRONT - w, FRONT + w});
        lace.push_back({hi, lo, FRONT + w, FRONT - w});
      }
      strokes(c, "lace", "torso", S + 0.002, lace, {.width = 0.0016, .taper = false, .n = 3});
      // sleeves pushed up and turned once below the elbow; or rolled fat to above it, for work
      const bool up = c.variant == "rolled";
      const double end = up ? rolledTo(c) : arm.m("elbow", 0.045);
      const Fit sl = fitted(c, LAYER.top + 0.001, {.tight = 0.001, .slack = up ? 0.007 : 0.009, .folds = 0.005});
      fittedSleeves(c, "main", end, sl, {.lip = 0.008, .ink = "ink", .neck = neck});
      if (up) sleeveRolls(c, "main", "ink", end, sl(0, end), 1.3);
      else if (!c.ragged()) c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        band(c, "main", tube, end - 0.04 / AL, end + 0.004 / AL, sl(0, end) + 0.001, 0.0085);
        strokes(c, "ink", tube, sl(0, end) + 0.0085, {{end - 0.03 / AL, end - 0.012 / AL, 20 * DEG, 150 * DEG}, {end - 0.01 / AL, end - 0.028 / AL, 190 * DEG, 330 * DEG}}, {.width = 0.002});
      });
      // a sleeveless leather jerkin, laced loosely across the front
      const double J = LAYER.outer - 0.001;
      const double gap = 0.2;
      const double jhem = t.m("belt", -0.012);
      const Line line = [t = &t](double th) {
        double dd = mod(abs(th - FRONT), TAU);
        if (dd > PI) dd = TAU - dd;
        return t->m("collar", 0.01 - 0.13 * (near(th, 0, 1.0) + near(th, PI, 1.0)) - 0.17 * max(0, 1 - dd / 0.75) - 0.014 * near(th, BACK, 0.9));
      };
      const Ease proud = [=, c0 = t.m("chest", -0.02), c1 = t.m("chest", 0.05)](double th, double tt) { return ease(th, tt) + 0.008 * (near(th, 0, 1.25) + near(th, PI, 1.25)) * smoothstep(c0, c1, tt); };
      const Fit jfit = [=](double th, double tt) { return J + proud(th, tt); };
      bodice(c, "jerkin", jhem, line, [=](double, double th, double tt) { return jfit(th, tt); }, V2{FRONT + gap, FRONT + TAU - gap}, 32);
      frontEdges(c, "jerkin", jhem, line, gap, J, S, proud, 32);
      bodyLines(c, "ink", jfit, jhem, {.front = gap + 0.06, .armpit = false});
      strokes(c, "ink", "torso", jfit, {{jhem + 0.01 / L, t.m("shoulder", -0.03), BACK, BACK}}, {.width = 0.0018, .taper = false});
      List<Stroke> cross;
      const double lt0 = t.m("waist", -0.005), lt1 = t.m("chest", -0.045);
      const int snapped = c.ragged() ? 1 + toInt(floor(c.rand(2) * 2)) : -1;
      for (int i = 0; i < 4; i++) {
        if (i == snapped) continue;
        const double a = lerp(lt0, lt1, i / 4.0), b = lerp(lt0, lt1, (i + 1) / 4.0);
        cross.push_back({a, b, FRONT - gap - 0.03, FRONT + gap + 0.03});
        cross.push_back({a, b, FRONT + gap + 0.03, FRONT - gap - 0.03});
      }
      strokes(c, "lace", "torso", [&](double th, double tt) { return jfit(th, tt) + 0.0016; }, cross, {.width = 0.002, .taper = false, .n = 5});
      // a rope belt, knotted on the hip, over the jerkin
      const double r0 = t.m("belt", 0.038);
      for (const double dy : {0.0, 0.011}) band(c, "cord", "torso", r0 + (dy - 0.006) / L, r0 + (dy + 0.006) / L, 0, 0, {.cols = 36, .offset = [=](double k, double th, double tt) { return jfit(th, tt) + 0.0015 + 0.0055 * sqrt(max(0, sin(PI * k))); }});
      knotAndTails(c, "cord", r0 + 0.004 / L, FRONT - 0.55, J + ease(FRONT - 0.55, r0) + 0.008, {.size = 0.62, .len = 0.15});
      if (c.torn()) gashes(c, "ink", "torso", [&](double th, double tt) { return jfit(th, tt) + 0.0005; }, t.m("ribs", 0.0), FRONT + 0.7, 0.1, 0.3);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", -0.01), c.t.torso.m("collar", -0.085)), armCover(c.variant == "rolled" ? rolledTo(c) : c.t.armL.m("elbow", 0.045))); },
  });

  registerPart({
    .id = "smock",
    .slot = "top",
    .filed = filed("medieval-steam europe"),
    .label = "Smock",
    .tags = {"skirted", "ease", "longsleeve"},
    .channels = {{"main", {.label = "Linen", .color = "#b7b39c"}}, {"trim", {.label = "Collar, cuffs & smocking", .color = "#8f8b72"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length;
      const double S = LAYER.top + 0.001;
      const double waist = t.m("waist", -0.02);
      // a wide overshirt pulled on over the head: it hangs from the shoulders and is never belted
      const Fit fit = [=, ease = torsoEase(c), chest = t.m("chest", -0.02)](double th, double tt) { return S + ease(th, tt) + 0.004 * (1 - smoothstep(waist, chest, tt)) * (0.6 + 0.4 * cos(th * 6)); };
      const Line neck = [t = &t](double th) { return t->m("neckBase", -0.012 - 0.022 * near(th, FRONT, 1.0)); };
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); }, {}, 30, 36);
      collarTrim(c, "trim", neck, S, 0.022);
      // the fullness is gathered into a stitched panel on the breast and between the shoulders
      const double p1 = neck(FRONT) - 0.012 / L, p0 = p1 - 0.085 / L;
      const double W = 0.36;
      for (const auto& [mid, w, lo] : {V3{FRONT, W, p0}, V3{BACK, W * 1.25, p1 - 0.06 / L}}) {
        c.loft("trim", "torso", {.from = lo, .to = p1, .cols = 12, .steps = 3, .theta = V2{mid - w, mid + w}, .offset = [=](double, double th, double tt) { return fit(th, tt) + 0.0016; }, .lipStart = 0.002});
        List<Stroke> zig;
        constexpr int n = 6;
        for (int r = 0; r < 3; r++) {
          const double a = lerp(lo, p1, (r + 0.2) / 3), b = lerp(lo, p1, (r + 0.8) / 3);
          for (int i = 0; i < n; i++) {
            const double th0 = mid - w + ((2 * w) / n) * i, th1 = th0 + (2 * w) / n;
            zig.push_back(i % 2 ? Stroke{a, b, th0, th1} : Stroke{b, a, th0, th1});
          }
        }
        strokes(c, "ink", "torso", [&](double th, double tt) { return fit(th, tt) + 0.0024; }, zig, {.width = 0.0012, .taper = false, .n = 3});
      }
      bodyLines(c, "ink", fit, waist, {.armpit = true});
      // it falls to above the knee in soft folds; a ragged one has lost its hem, a torn one a corner
      const double hem = c.d.hipY - c.d.legU + 0.075;
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = hem, .offset = S, .flare = 0.16, .pleats = 7, .pleatDepth = 0.016, .hemFn = c.torn() ? HemFn([](double th) { return 0.09 * near(th, FRONT - 0.9, 0.7); }) : HemFn(), .cols = 44, .bloom = 0.006, .clear = 0.028});
      skirt(c, "main", shape);
      if (!c.ragged()) skirt(c, "trim", shape.with({.range = V2{0.95, 1}, .extra = 0.002}));
      skirtLines(c, "ink", shape, pleatLines(shape), {0.12, 0.9});
      // full sleeves gathered into a band at the wrist
      const double end = arm.m("wrist", -0.014);
      const Fit sl = fitted(c, S, {.tight = 0, .slack = 0.012, .folds = 0.006});
      fittedSleeves(c, "main", end, sl, {.lip = 0.007, .ink = "ink", .neck = neck});
      cuffs(c, "trim", end, sl(0, end) - 0.004, 0.034, 0.003);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.04)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.014))); },
  });

  registerPart({
    .id = "kimono",
    .slot = "top",
    .filed = filed("medieval-machine eastasia"),
    .label = "Wrap robe",
    .tags = {"outer", "skirted", "longsleeve", "thicksleeves"},
    .channels = {
      {"main", {.label = "Robe", .color = "#33475c"}},
      {"trim", {.label = "Collar band & hems", .color = "#1b2531"}},
      {"sash", {.label = "Sash", .color = "#8c2f3f"}},
      {"under", {.label = "Under-robe", .color = "#e6dfcd"}},
      {"cord", {.label = "Sash cord", .color = "#d2b56a"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length;
      const double O = LAYER.outer - 0.003;
      const Fit fit = [=] { return O; };
      const double waist = t.m("waist", -0.035);
      const Line neck = vneck(c, 0.13, 0.56), inner = vneck(c, 0.085, 0.46);
      underBriefs(c, "main");
      // the robe beneath shows in the V of the neck
      bodice(c, "under", neck(FRONT) - 0.03 / L, inner, O - 0.007, V2{FRONT - 0.5, FRONT + 0.5}, 12, 12);
      collarTrim(c, "under", inner, O - 0.006, 0.02);
      bodice(c, "main", waist, neck, O, {}, 30);
      // the broad collar band runs on past the V and across to the sash: wrapped left over right
      collarTrim(c, "trim", neck, O, 0.03);
      const double wrap = FRONT + 0.62;
      const double v0 = neck(FRONT) - 0.012 / L;
      tape(c, "trim", "torso", [&](double f) { return V2{lerp(v0, waist + 0.02 / L, f), lerp(FRONT + 0.02, wrap, f)}; }, O + 0.0008, 0.0135, 0.0035, 10);
      torsoStrokes(c, "ink", fit, {{waist + 0.03 / L, t.m("chest", 0.07), PI / 2, PI / 2}}, {.width = 0.0018, .taper = false});
      torsoStrokes(c, "ink", fit, {
        {t.m("chest", 0.085), t.m("chest", 0.045), 1.38, 0.8},
        {t.m("waist", 0.075), t.m("waist", 0.04), 1.3, 0.62},
      });
      strokes(c, "ink", "torso", fit, {{t.m("waist", 0.11), t.m("waist", 0.045), FRONT - 0.9, FRONT - 0.25}}, {.width = 0.0028});
      torsoStrokes(c, "ink", fit, {{t.m("chest", 0.08), t.m("chest", 0.04), 1.35, 0.7}, {t.m("waist", 0.08), t.m("waist", 0.04), 1.3, 0.45}}, {}, BACK);
      strokes(c, "ink", "torso", fit, {{waist + 0.03 / L, t.m("shoulder", -0.02), BACK, BACK}}, {.width = 0.0018, .taper = false});
      // the skirt of the jacket, to the top of the thigh
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.14, .offset = O, .flare = 0.05, .pleats = 5, .pleatDepth = 0.008, .rows = 14, .cols = 44, .stiff = 0.12, .bloom = 0.012});
      skirt(c, "main", shape);
      if (!c.ragged()) skirt(c, "trim", shape.with({.range = V2{12 / 14.0, 1}, .extra = 0.0028}));
      skirt(c, "trim", shape.with({.theta = V2{wrap - 0.05, wrap + 0.05}, .cols = 2.0, .range = V2{0, c.ragged() ? 1 : 12 / 14.0}, .extra = 0.0026, .lip = 0.0}));
      skirtLines(c, "ink", shape, {0, PI, BACK - 0.5, BACK + 0.5}, {3 / 14.0, 12 / 14.0}, 0.007);
      // a broad sash wound twice, a cord tied over it, and a flat knot at the back
      const double s0 = t.m("waist", -0.06), s1 = t.m("waist", 0.032);
      band(c, "sash", "torso", s0, s1, O + 0.0005, 0.0075);
      strokes(c, "ink", "torso", O + 0.0082, {{lerp(s0, s1, 0.56), lerp(s0, s1, 0.5), FRONT - 1.3, FRONT + 1.1}, {lerp(s0, s1, 0.45), lerp(s0, s1, 0.52), BACK - 1.2, BACK + 1.2}}, {.width = 0.0016, .taper = false, .n = 12});
      const double sm = (s0 + s1) / 2;
      band(c, "cord", "torso", sm - 0.006 / L, sm + 0.006 / L, O + 0.0078, 0.0045, {.cols = 36});
      const Pt kn = on(t, sm, FRONT, O + 0.014);
      ball(c.m("cord"), facing(kn.p, kn.n, {0.014, 0.011, 0.008}), skinAt(t, sm), {.rows = 5, .cols = 8});
      for (const double s : {1, -1}) piping(c, "cord", "torso", [&](double f) { return V2{sm - (0.004 + 0.05 * f) / L, FRONT + s * (0.04 + 0.05 * f)}; }, O + 0.0125, [](double f) { return f > 0.8 ? 0.0052 : 0.003; }, 5, 5);
      const Pt bk = on(t, sm, BACK, O + 0.008);
      slab(c.m("sash"), bk, Y, 0.15, 0.1, 0.034, skinAt(t, sm), {.square = 0.8, .rows = 8, .cols = 16});
      slab(c.m("sash"), {bk.p.clone().addScaledVector(bk.n, 0.026), bk.n}, Y, 0.045, 0.112, 0.016, skinAt(t, sm), {.square = 0.78});
      // wide sleeves that hang in a deep square below the forearm
      const double end = arm.m("wrist", -0.07), b0 = arm.m("shoulder", 0.07);
      const Fit wide = [=](double th, double tt) {
        const double k = pow(smoothstep(b0, end, tt), 0.7);
        return O - 0.006 + 0.014 * k + 0.085 * k * pow(near(th, 250 * DEG, 1.3), 1.2);
      };
      fittedSleeves(c, "main", end, wide, {.lip = 0.008, .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        if (!c.ragged()) c.loft("trim", tube, {.from = end - 0.032 / AL, .to = end + 0.002 / AL, .steps = 3, .offset = [=](double, double th, double tt) { return wide(th, min(tt, end)) + 0.003; }});
        strokes(c, "ink", tube, wide, {{arm.m("shoulder", 0.016), arm.m("shoulder", 0.016), 0, TAU}}, {.width = 0.002, .taper = false, .n = 16});
        strokes(c, "ink", tube, wide, {
          {arm.m("bicep", 0.0), end - 0.05 / AL, 232 * DEG, 248 * DEG},
          {arm.m("elbow", -0.02), end - 0.045 / AL, 300 * DEG, 285 * DEG},
          {arm.m("bicep", 0.03), arm.m("elbow", 0.07), 185 * DEG, 205 * DEG},
          {arm.m("shoulder", 0.035), arm.m("shoulder", 0.08), 290 * DEG, 370 * DEG},
        }, {.width = 0.003});
      });
      if (c.torn()) gashes(c, "ink", "torso", O + 0.001, t.m("chest", -0.03), FRONT - 0.6, 0.11, 0.3);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.035), c.t.torso.m("collar", -0.11)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.07))); },
  });
}

// ---- bottoms ---------------------------------------------------------------------------

/** Where a stocking leg stops: inside a shoe if there is one, otherwise footless, just above the bare ankle. */
double stockingEnd(Ctx& c) {
  const PartDef* shoes = c.wears("boots");
  return shoes && shoes->id != "sandals" ? 1 : c.t.legL.m("ankle", -0.034);
}
void stockingEdge(Ctx& c, const Str& channel, const Tube& tube, double off) {
  const double e = stockingEnd(c);
  if (e < 1) band(c, channel, tube, e - 0.012 / tube.length, e + 0.002 / tube.length, off, 0.0022, {.steps = 3});
}

double breechesEnd(const Ctx& c) { return c.t.legL.m("knee", 0.062); }
/** How each stocking is doing: up, slumped round the ankle, or gone. */
enum class Stocking : uint8_t { Up, Down, Gone };
Stocking stockingState(const Ctx& c, double sgn) { return c.torn() && sgn > 0 ? Stocking::Gone : c.ragged() && sgn < 0 ? Stocking::Down : Stocking::Up; }

double trousersEnd(const Ctx& c) { return c.t.legL.m("ankle", -0.03); }
double hoseEnd(Ctx& c, double sgn) { return c.ragged() && sgn < 0 ? c.t.legL.m("calf", 0.05) : stockingEnd(c); }
/** Half the height of the hole in a torn pair of hose, and the length of the legs of a breechclout. */
constexpr double HOLE = 0.036, CLOUT = 0.1;

/** A broad waistband and a buttoned fall front. */
void fallFront(Ctx& c, const Str& buttons, double top, double B) {
  band(c, "band", "torso", top - 0.036, top + 0.002, B, 0.0038);
  rivets(c, buttons, "torso", top - 0.052, {FRONT - 0.3, FRONT + 0.3}, B + 0.0015, 0.005);
  rivets(c, buttons, "torso", top - 0.018, {FRONT}, B + 0.005, 0.0052);
  for (const double s : {1, -1}) strokes(c, "ink", "torso", B + 0.0005, {{top - 0.04, top * 0.42, FRONT + s * 0.36, FRONT + s * 0.2}}, {.width = 0.0016, .taper = false});
  strokes(c, "ink", "torso", B + 0.0005, {{top - 0.04, top * 0.35, BACK, BACK}}, {.width = 0.0017, .taper = false});
  for (const double s : {1, -1}) strokes(c, "ink", "torso", B + 0.0005, {{top * 0.36, top * 0.5, FRONT + s * 0.12, FRONT + s * 0.75}, {top * 0.3, top * 0.36, FRONT + s * 0.2, FRONT + s * 0.6}});
}

void onTheLegs() {
  registerPart({
    .id = "breeches",
    .slot = "bottom",
    .filed = filed("renaissance-steam europe"),
    .label = "Knee breeches",
    .tags = {"trousers", "full"},
    .channels = {
      {"main", {.label = "Cloth", .color = "#5b4a3a"}},
      {"band", {.label = "Waistband & knee bands", .color = "#2e2622"}},
      {"stocking", {.label = "Stockings", .color = "#d9d2c0", .kind = "knit"}},
      {"buckle", {.label = "Buckles & buttons", .color = "#c9b37a", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const double B = LAYER.bottom + 0.001;
      const Tube& leg = c.t.legL;
      const double L = leg.length;
      const double top = seat(c, "main", B), end = breechesEnd(c);
      // full in the thigh, gathered into a band below the knee
      const Ease off = [=, fold = creases(leg, leg.m("knee"), BACK, 0.003)](double th, double t) {
        const double k = clamp(t / end, 0, 1), full = pow(max(0, sin(PI * pow(k, 0.8))), 0.7);
        return B + full * (0.011 + 0.003 * sin(th * 4 + k * 5)) + (t > 0 ? fold(th, t) : 0);
      };
      trouserLegs(c, "main", end, [=](double, double th, double t) { return off(th, t); }, 0.004, finer(leg, leg.m("knee"), 28, 0.12));
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double o = outer(sgn);
        band(c, "band", tube, end - 0.028 / L, end + 0.004 / L, B + 0.0008, 0.003);
        // the band buckles on the outside of the knee, under a short row of buttons
        const double a = FRONT - sgn * (FRONT - 0.5);
        const bool lost = c.ragged() && sgn > 0;
        if (!lost) {
          const Pt b = on(tube, end - 0.012 / L, a, B + 0.0052);
          boots::buckle(c.m("buckle"), b.p, b.n, Vec3().crossVectors(Y, b.n).normalize(), 0.0095, 0.013, skinAt(tube, end), 0.0019);
        }
        for (int i = 0; i < 3; i++) {
          if (c.torn() && i == 1) continue;
          rivets(c, "buckle", tube, end - (0.043 + 0.024 * i) / L, {o}, [&](double th, double t) { return off(th, t) + 0.0012; }, 0.0042);
        }
        // gathers running up out of the band
        List<Stroke> list;
        for (int i = 0; i < 9; i++) {
          const double g = (i + 0.5) * (TAU / 9);
          list.push_back({end - 0.03 / L, end - (0.062 + 0.02 * (i % 3)) / L, g, g + 0.05 * (i % 2 ? 1 : -1)});
        }
        strokes(c, "ink", tube, off, list, {.width = 0.0022});
        legLines(c, "ink", tube, sgn, off, end);
        joint(c, "ink", tube, leg.m("knee", -0.005), BACK, off, {.count = 2, .reach = 0.03, .arc = 1.1});
        // stockings
        const Stocking state = stockingState(c, sgn);
        if (state == Stocking::Gone) return;
        const bool down = state == Stocking::Down;
        const double S = LAYER.under + 0.0012;
        const double from = down ? leg.m("ankle", -0.1) : end - 0.008 / L;
        c.loft("stocking", tube, {.from = from, .to = stockingEnd(c), .rows = 20, .offset = S});
        if (down) {
          // slipped down into a roll round the ankle
          band(c, "stocking", tube, from - 0.006 / L, from + 0.022 / L, S, 0.0065, {.steps = 5});
          band(c, "stocking", tube, from + 0.02 / L, from + 0.042 / L, S, 0.004, {.steps = 4});
          strokes(c, "ink", tube, S + 0.0045, {{from + 0.021 / L, from + 0.021 / L, 0.4, TAU - 0.6}}, {.width = 0.0016, .n = 12});
        } else strokes(c, "ink", tube, S + 0.0004, {{end + 0.01 / L, leg.m("ankle", -0.03), BACK, BACK}}, {.width = 0.0013, .taper = false, .n = 10});
        stockingEdge(c, "stocking", tube, S);
      });
      fallFront(c, "buckle", top, B);
    },
    .covers = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double end = breechesEnd(c);
      List<Cover> out{seatCover(c, c.t.torso.m("belt", 0.035))};
      c.sides([&](Side side, double sgn, SideBone) {
        const Stocking state = stockingState(c, sgn);
        const double stop = stockingEnd(c) - 0.016 / leg.length;
        const Str tube = Str("leg") + letter(side);
        if (state == Stocking::Up) out.push_back({tube, 0, stop});
        else {
          out.push_back({tube, 0, end - 0.02});
          if (state == Stocking::Down) out.push_back({tube, leg.m("ankle", -0.08), stop});
        }
      });
      return out;
    },
  });

  registerPart({
    .id = "trousers",
    .slot = "bottom",
    .filed = filed("medieval-machine"),
    .label = "Work trousers",
    .tags = {"trousers"},
    .channels = {
      {"main", {.label = "Homespun", .color = "#6f5d48"}},
      {"band", {.label = "Waistband & hems", .color = "#54463a"}},
      {"buttons", {.label = "Buttons", .color = "#cbbd9e", .kind = "plastic"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const double B = LAYER.bottom + 0.001;
      const Tube& leg = c.t.legL;
      const double L = leg.length;
      const double top = seat(c, "main", B), end = trousersEnd(c);
      const double knee = leg.m("knee", 0.01);
      // homespun, cut loose and straight: room in the thigh, a bag at the knee, the cloth standing off the shin
      const Ease off = [=, fold = creases(leg, knee, BACK, 0.0035)](double th, double t) {
        const double k = clamp(t / end, 0, 1);
        const double bag = 0.004 * near(th, FRONT, 1.1) * smoothstep(0.34, 0.5, k) * (1 - smoothstep(0.52, 0.7, k));
        return B + 0.007 * smoothstep(0.05, 0.3, k) + bag + 0.0016 * sin(th * 3 + k * 7) * smoothstep(0.2, 0.5, k) + (t > 0 ? fold(th, t) : 0);
      };
      trouserLegs(c, "main", end, [=](double, double th, double t) { return off(th, t); }, 0.006, finer(leg, knee, 26, 0.14));
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        // a felled seam down the outside, and the hem turned up twice (let down and fraying once it is ragged)
        ridge(c, "main", tube, leg.m("hip", 0.03), end, outer(sgn), 0.07, [=](double, double th, double t) { return off(th, t); }, 0.0018, 26);
        if (!c.ragged()) {
          band(c, "band", tube, end - 0.052 / L, end + 0.002 / L, off(0, end) + 0.0004, 0.0036);
          strokes(c, "ink", tube, off(0, end) + 0.0042, {{end - 0.026 / L, end - 0.026 / L, 0.3, TAU - 0.3}}, {.width = 0.0013, .taper = false, .n = 14});
        }
        legLines(c, "ink", tube, sgn, off, end, {.stack = false});
        joint(c, "ink", tube, leg.m("knee", -0.005), BACK, off, {.count = 2, .reach = 0.03, .arc = 1.1});
      });
      fallFront(c, "buttons", top, B);
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(trousersEnd(c))); },
  });

  registerPart({
    .id = "hitched",
    .slot = "bottom",
    .filed = filed("medieval-steam europe"),
    .label = "Long skirt, hitched up",
    .frame = "feminine",
    .channels = {{"main", {.label = "Fabric", .color = "#6e4a3c"}}, {"band", {.label = "Waistband & hem", .color = "#cdbf9c"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& torso = c.t.torso;
      underBriefs(c, "main");
      const double top = torso.m("belt", 0.035);
      const bool slip = c.has("top", "skirted");
      const Opt<double> flare = slip ? slipFlare(c, 0.13, 0.3) : 0.38;
      if (!flare) return;
      // caught up at the left hip and tucked into the waistband, out of the mud and out of the way of the work
      constexpr double AT = FRONT - 0.85;
      const SkirtOpts shape = ownThigh({
        .top = torso.sOf(top),
        .hem = 0.13,
        .offset = LAYER.bottom,
        .flare = *flare,
        .pleats = 7,
        .pleatDepth = slip ? 0.012 : 0.03,
        .hemFn = [](double th) { return -(0.43 * pow(near(th, AT, 1.3), 1.25)); },
        .cols = 56,
        .clear = slip ? Opt<double>(0.006) : std::nullopt,
      });
      skirt(c, "main", shape);
      if (!c.ragged()) skirt(c, "band", shape.with({.range = V2{0.94, 1}, .extra = 0.003}));
      band(c, "band", "torso", top - 0.04, top + 0.004, LAYER.bottom, 0.0045);
      // the folds that run up to the tuck
      skirtLines(c, "ink", shape, {AT - 0.5, AT - 0.17, AT + 0.17, AT + 0.5}, {0.05, 0.7}, 0.008);
      if (slip) return;
      // the wad of cloth pushed up under the band, and its end hanging over
      const Pt at = on(torso, top - 0.026, AT, LAYER.bottom + 0.008);
      const Skin sk = skinAt(torso, top - 0.026);
      slab(c.m("main"), at, Y, 0.062, 0.034, 0.02, sk, {.square = 0.62, .rows = 5, .cols = 10});
      const Pt lo = on(torso, top - 0.085, AT + 0.05, LAYER.bottom + 0.012);
      sweep(c.m("main"), {at.p.clone().addScaledVector(at.n, 0.012), lo.p, lo.p.clone().add(Vec3(0.004, -0.045, 0)).addScaledVector(lo.n, 0.006)}, [](double f) { return Girth(0.006 * (1 - 0.5 * f), 0.024 * (1 - 0.45 * f)); }, sk, {.cols = 6, .caps = true, .up = at.n});
    },
    .covers = underBriefsCovers,
  });

  registerPart({
    .id = "hose",
    .slot = "bottom",
    .filed = filed("medieval renaissance europe"),
    .label = "Parti-coloured hose",
    .channels = {
      {"left", {.label = "Left leg", .color = "#8c2f2a", .kind = "knit"}},
      {"right", {.label = "Right leg", .color = "#d2b04c", .kind = "knit"}},
      {"band", {.label = "Waistband", .color = "#2e2622", .kind = "leather"}},
      {"lace", {.label = "Points", .color = "#e2d8c0"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const double H = LAYER.under + 0.0026;
      const Tube &torso = c.t.torso, &leg = c.t.legL;
      const double L = leg.length;
      const double top = torso.m("belt", 0.035);
      // each half in its own colour, joined down the middle
      c.loft("left", "torso", {.from = 0, .to = top, .rows = 60, .cols = 14, .theta = V2{-FRONT, FRONT}, .offset = H, .lipEnd = 0.006});
      c.loft("right", "torso", {.from = 0, .to = top, .rows = 60, .cols = 14, .theta = V2{FRONT, BACK}, .offset = H, .lipEnd = 0.006});
      const double knee = leg.m("knee");
      const Ease off = [H, fold = creases(leg, knee, BACK, 0.0022)](double th, double t) { return H + (t > 0 ? fold(th, t) : 0); };
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const Str ch = sgn > 0 ? "left" : "right";
        const double end = hoseEnd(c, sgn);
        const auto rows = finer(leg, knee, 26, 0.12);
        const auto offset = [=](double, double th, double t) { return off(th, t); };
        // worn right through at one knee
        const bool hole = c.torn() && sgn > 0;
        constexpr double w = 0.62;
        const auto lens = [=](double th) { return hole ? (HOLE / L) * sqrt(max(0, 1 - pow(angDiff(th, FRONT) / w, 2))) : 0; };
        // cut off raggedly below the other
        const bool cut = c.ragged() && sgn < 0;
        const auto edge = [=](double th) { return cut ? end + (0.014 * sin(th * 5 + 1) + 0.008 * sin(th * 11)) / L : end; };
        if (hole) {
          c.loft(ch, tube, {.from = 0, .to = [=](double th) { return knee - lens(th); }, .rows = rows, .cols = 20, .offset = offset});
          c.loft(ch, tube, {.from = [=](double th) { return knee + lens(th); }, .to = edge, .rows = rows, .cols = 20, .offset = offset});
          piping(c, "ink", tube, [&](double f) { return V2{knee + (HOLE / L) * sin(TAU * f), FRONT + w * cos(TAU * f)}; }, H + 0.0002, 0.0017, 18, 4);
        } else c.loft(ch, tube, {.from = 0, .to = edge, .rows = rows, .offset = offset, .lipEnd = cut ? 0.003 : 0});
        if (cut) strokes(c, "ink", tube, H + 0.0006, {{end - 0.02 / L, end - 0.045 / L, FRONT - 0.5, FRONT - 0.3}, {end - 0.015 / L, end - 0.05 / L, BACK + 0.4, BACK + 0.2}}, {.width = 0.002});
        else stockingEdge(c, ch, tube, H);
        legLines(c, "ink", tube, sgn, off, min(end, leg.m("ankle", -0.02)), {.knee = !hole, .seam = false});
        strokes(c, "ink", tube, H + 0.0005, {{leg.m("hip", 0.06), min(end, leg.m("ankle", -0.03)) - 0.01 / L, BACK, BACK}}, {.width = 0.0013, .taper = false, .n = 14});
      });
      // the seam between the halves, a narrow belt, and the laces ("points") that tie the hose up
      strokes(c, "ink", "torso", H + 0.0006, {{top - 0.03, top * 0.2, FRONT, FRONT}, {top - 0.03, top * 0.2, BACK, BACK}}, {.width = 0.0018, .taper = false, .n = 12});
      for (const double s : {1, -1}) strokes(c, "ink", "torso", H + 0.0005, {{top - 0.03, top * 0.45, FRONT + s * 0.3, FRONT + s * 0.08}}, {.width = 0.0014, .taper = false});
      band(c, "band", "torso", top - 0.026, top + 0.002, H, 0.0034);
      const double TL = torso.length;
      constexpr double points[] = {FRONT - 0.55, FRONT + 0.55, 0.15, PI - 0.15, BACK - 0.5, BACK + 0.5};
      for (int i = 0; i < 6; i++) {
        if (c.ragged() && i == 1) continue;
        const double a = points[i];
        rivets(c, "lace", "torso", top - 0.012, {a - 0.03, a + 0.03}, H + 0.0036, 0.003);
        for (const double s : {1, -1}) piping(c, "lace", "torso", [&](double f) { return V2{top - 0.014 - (0.045 * f) / TL / 1.4, a + s * (0.012 + 0.03 * f * (1 - 0.4 * f))}; }, H + 0.004, 0.0019, 4, 4);
      }
    },
    .covers = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      List<Cover> out{seatCover(c, c.t.torso.m("belt", 0.035))};
      c.sides([&](Side side, double sgn, SideBone) {
        const double end = hoseEnd(c, sgn), stop = end - (c.ragged() && sgn < 0 ? 0.035 : 0.016) / leg.length;
        const Str tube = Str("leg") + letter(side);
        if (c.torn() && sgn > 0) {
          out.push_back({tube, 0, leg.m("knee", -HOLE - 0.012)});
          out.push_back({tube, leg.m("knee", HOLE + 0.012), stop});
        } else out.push_back({tube, 0, stop});
      });
      return out;
    },
  });

  registerPart({
    .id = "kilt",
    .slot = "bottom",
    .filed = filed("medieval-steam europe"),
    .label = "War kilt",
    .channels = {
      {"main", {.label = "Wool", .color = "#3f5a45"}},
      {"stripe", {.label = "Stripes & edging", .color = "#b8a04a"}},
      {"belt", {.label = "Belt & straps", .color = "#3a2a1e", .kind = "leather"}},
      {"pouch", {.label = "Pouch", .color = "#6b5335", .kind = "leather"}},
      {"metal", {.label = "Buckle & pin", .color = "#b5ad98", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& torso = c.t.torso;
      const Dims& d = c.d;
      underBriefs(c, "main");
      const double top = torso.m("belt", 0.035), y0 = torso.sOf(top);
      // under a coat, robe or mail skirt it lies flat
      const bool slip = c.has("top", "skirted");
      const double B = LAYER.bottom + 0.001;
      constexpr double R = 12;
      const HemFn fray = [&c](double th) { return c.ragged() ? -0.012 - 0.014 * noise1(th * 9 + 3) - (c.torn() ? 0.07 * pow(near(th, BACK + 1.1, 0.55), 2) : 0) : 0; };
      constexpr double w = 0.58;
      const SkirtOpts shape{
        .top = y0,
        .hem = d.hipY - d.legU + 0.045,
        .offset = B,
        .flare = slip ? 0.04 : 0.24,
        .pleats = 18,
        .pleatDepth = slip ? 0.003 : 0.013,
        .sharp = !slip,
        .theta = V2{FRONT + w - 0.1, FRONT + TAU - w + 0.1},
        .hemFn = fray,
        .rows = R,
        .cols = 64,
        .clear = slip ? Opt<double>(0.006) : std::nullopt,
      };
      const SkirtOpts apron = shape.with({.pleats = 0.0, .theta = V2{FRONT - w, FRONT + w}, .cols = 14.0, .extra = slip ? 0.002 : 0.0075});
      skirt(c, "main", shape);
      skirt(c, "main", apron);
      // two woven stripes above the hem
      for (const auto& [a, b] : {V2{8, 9}, V2{10, 10.5}}) {
        skirt(c, "stripe", shape.with({.rows = R * 2, .range = V2{a / R, b / R}, .extra = 0.0012, .lip = 0.0}));
        skirt(c, "stripe", apron.with({.rows = R * 2, .range = V2{a / R, b / R}, .extra = apron.extra + 0.0012, .lip = 0.0}));
      }
      if (!slip) {
        List<double> lines;
        for (const double p : pleatLines(shape)) {
          const double a = p < FRONT + w ? p + TAU : p;
          if (a > FRONT + w + 0.03 && a < FRONT + TAU - w - 0.03) lines.push_back(a);
        }
        skirtLines(c, "ink", shape, lines, {2 / R, 11 / R}, 0.006);
      }
      // the bound edge of the apron, with its pin
      const double e = FRONT + w - 0.05;
      skirt(c, "stripe", apron.with({.theta = V2{e - 0.045, e + 0.045}, .cols = 2.0, .range = V2{1 / R, 1}, .extra = apron.extra + 0.0015, .lip = 0.0}));
      skirtLines(c, "ink", apron, {FRONT - w + 0.03}, {1 / R, 11 / R}, 0.006);
      if (!c.ragged()) {
        const Pt pin = onSkirt(c, apron, e - 0.14, shape.hem + 0.075, 0.003);
        const Skin sk = mixSkin({{Hips, 0.3}, {LeftUpperLeg, 0.7}});
        sweep(c.m("metal"), {pin.p.clone().add(Vec3(0, 0.03, 0)), pin.p.clone().add(Vec3(0, -0.028, 0))}, [](double f) { return 0.0042 * (1 - 0.7 * f); }, sk, {.cols = 5, .caps = true});
        stud(c.m("metal"), pin.p.clone().add(Vec3(0, 0.03, 0)), pin.n, 0.0105, sk, 0.005);
      }
      // a broad belt
      const double b0 = top - 0.052;
      band(c, "belt", "torso", b0, top + 0.004, B + 0.002, 0.005, {.cols = 40});
      const double bm = (b0 + top) / 2;
      plateBuckle(c, "metal", on(torso, bm, FRONT, B + 0.0075), 0.054, 0.05);
      for (const double a : {FRONT - 0.42, FRONT + 0.42, 0.0, PI, BACK - 0.5, BACK + 0.5}) rivets(c, "metal", "torso", bm, {a}, B + 0.0072, 0.0046);
      if (slip) return;
      // the pouch hangs in front on two straps
      const double py = y0 - 0.15;
      const Pt at = onSkirt(c, apron, FRONT, py, 0.006);
      const Skin sk = mixSkin({{Hips, 0.6}, {LeftUpperLeg, 0.2}, {RightUpperLeg, 0.2}});
      const Skin hips = c.rigid(Hips);
      slab(c.m("pouch"), at, Y, 0.1, 0.1, 0.038, sk, {.square = 0.62, .taper = -0.22, .rows = 8, .cols = 14});
      const Pt lid{at.p.clone().add(Vec3(0, 0.03, 0)).addScaledVector(at.n, 0.033), at.n};
      slab(c.m("belt"), lid, Y, 0.104, 0.05, 0.008, sk, {.square = 0.7, .taper = 0.25, .rows = 5, .cols = 12});
      stud(c.m("metal"), lid.p.clone().add(Vec3(0, -0.012, 0)).addScaledVector(at.n, 0.008), at.n, 0.0068, sk, 0.004);
      for (int i = -1; i <= 1; i++) {
        // three tassels
        const Vec3 q = at.p.clone().add(Vec3(i * 0.027, -0.03, 0)).addScaledVector(at.n, 0.037);
        sweep(c.m("stripe"), {q, q.clone().add(Vec3(0, -0.03, 0))}, [](double f) { return 0.0035 + 0.003 * f; }, sk, {.cols = 5, .caps = true});
      }
      for (const double s : {1, -1}) {
        const Pt a = on(torso, b0 + 0.004, FRONT + s * 0.2, B + 0.008);
        const Vec3 b = at.p.clone().add(Vec3(s * 0.036, 0.046, 0)).addScaledVector(at.n, 0.012);
        sweep(c.m("belt"), {a.p, a.p.clone().lerp(b, 0.5).addScaledVector(at.n, 0.004), b}, Girth(0.0075, 0.002), [&](const Vec3&, double f) { return f < 0.5 ? hips : sk; }, {.cols = 4, .up = at.n});
      }
    },
    .covers = underBriefsCovers,
  });

  registerPart({
    .id = "loincloth",
    .slot = "bottom",
    .filed = filed("prehistoric ancient | medieval-sail americas africa southseas"),
    .label = "Loincloth",
    .channels = {
      {"main", {.label = "Cloth panels", .color = "#7a4a32"}},
      {"trim", {.label = "Borders", .color = "#c9a86a"}},
      {"fur", {.label = "Fur", .color = "#5a4636", .kind = "fur"}},
      {"cord", {.label = "Belt cord", .color = "#2e2219", .kind = "leather"}},
      {"bone", {.label = "Toggle & beads", .color = "#e0d6bd", .kind = "plastic"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube &torso = c.t.torso, &leg = c.t.legL;
      const Dims& d = c.d;
      const double U = LAYER.under + 0.001;
      // a breechclout wound between the legs
      seat(c, "main", U, 0);
      trouserLegs(c, "main", leg.m("hip", CLOUT), U, 0.004);
      const double top = torso.m("belt", 0.012), y0 = torso.sOf(top);
      constexpr double R = 12, wf = 0.44, wb = 0.52;
      const auto rough = [&c](double th, double amp) { return c.ragged() ? -amp * (0.5 + 0.5 * noise1(th * 13 + 2)) : 0; };
      const SkirtOpts front{
        .top = y0,
        .hem = d.hipY - (c.torn() ? 0.2 : 0.3),
        .offset = U + 0.006,
        .flare = 0.02,
        .theta = V2{FRONT - wf, FRONT + wf},
        .hemFn = [=](double th) { return -0.05 * pow(abs(angDiff(th, FRONT)) / wf, 2) + rough(th, 0.05); },
        .rows = R,
        .cols = 14,
        .stiff = 0.3,
        .lip = 0.004,
        .clear = 0.02,
      };
      const SkirtOpts back{
        .top = y0,
        .hem = d.hipY - 0.27,
        .offset = U + 0.006,
        .flare = 0.04,
        .theta = V2{BACK - wb, BACK + wb},
        .hemFn = [=](double th) { return -0.04 * pow(abs(angDiff(th, BACK)) / wb, 2) + rough(th, 0.04); },
        .rows = R,
        .cols = 16,
        .stiff = 0.3,
        .lip = 0.004,
        .clear = 0.02,
      };
      const auto panel = [&](const SkirtOpts& o, double w, double centre) {
        skirt(c, "main", o);
        if (!c.ragged()) skirt(c, "trim", o.with({.range = V2{10 / R, 1}, .extra = 0.0018}));
        // bound edges and a line of pattern
        for (const double s : {1, -1}) skirt(c, "trim", o.with({.theta = V2{centre + s * w - 0.05, centre + s * w + 0.05}, .cols = 2.0, .range = V2{1 / R, c.ragged() ? 9 / R : 10 / R}, .extra = 0.0016, .lip = 0.0}));
        skirt(c, "ink", o.with({.theta = V2{centre - w + 0.14, centre + w - 0.14}, .rows = R * 2, .cols = 6.0, .range = V2{8 / R, 8.5 / R}, .extra = 0.0014, .lip = 0.0}));
        skirtLines(c, "ink", o, {centre - 0.14, centre + 0.17}, {2 / R, 7 / R}, 0.008);
      };
      panel(front, wf, FRONT);
      panel(back, wb, BACK);
      // a strip of fur over each hip, and a doubled cord to hold it all up
      for (const double centre : {0.0, PI}) {
        constexpr double hw = 0.62;
        skirt(c, "fur", {
          .top = y0 + 0.004,
          .hem = d.hipY - 0.045,
          .offset = U + 0.004,
          .flare = 0.03,
          .pleats = 40,
          .pleatDepth = 0.006,
          .theta = V2{centre - hw, centre + hw},
          .hemFn = [=](double th) { return -0.07 * pow(abs(angDiff(th, centre)) / hw, 2) + 0.012 * noise1(th * 17); },
          .rows = 7,
          .cols = 14,
          .stiff = 0.6,
          .lip = 0.004,
          .clear = 0.014,
        });
      }
      const double TL = torso.length;
      for (const double dy : {0.004, -0.008}) band(c, "cord", "torso", top + (dy - 0.005) / TL, top + (dy + 0.005) / TL, U + 0.0085, 0.004, {.cols = 36});
      // a bone toggle at the front, with beads on the cord ends
      const Pt tg = on(torso, top - 0.002 / TL, FRONT + 0.34, U + 0.016);
      sweep(c.m("bone"), {tg.p.clone().add(Vec3(-0.004, 0.022, 0)), tg.p, tg.p.clone().add(Vec3(0.004, -0.022, 0))}, [](double f) { return 0.0052 - 0.002 * abs(f - 0.5); }, skinAt(torso, top), {.cols = 6, .caps = true});
      for (const auto& [dx, len] : {V2{0.012, 0.085}, V2{-0.008, 0.06}}) {
        const Vec3 a = tg.p.clone().add(Vec3(dx * 0.4, -0.006, 0.002)), b = a.clone().add(Vec3(dx, -len, 0.006));
        sweep(c.m("cord"), {a, a.clone().lerp(b, 0.5).add(Vec3(0, 0, 0.004)), b}, 0.0024, c.rigid(Hips), {.cols = 4});
        ball(c.m("bone"), xf({b.x, b.y - 0.006, b.z}, {0, 0, 0}, {0.0062, 0.0085, 0.0062}), c.rigid(Hips), {.rows = 4, .cols = 6});
      }
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt")), legCover(c.t.legL.m("hip", CLOUT))); },
  });
}

// ---- boots -----------------------------------------------------------------------------

const BootSpec BUCKLED{.off = 0.008, .top = 0.052, .shaftOff = [](double k) { return SHAFT + 0.002 * (1 - k); }, .throat = 0.03, .sole = 0.008, .margin = 0.003, .heel = 0.022, .crisp = 0.28, .toe = Toe::Cap};
const BootSpec CLOGS{.off = 0.0125, .top = 0.006, .shaftOff = SHAFT + 0.004, .throat = 0.02, .sole = 0.019, .margin = 0.0006, .heel = 0.01, .crisp = 0.7, .toe = Toe::Cap};
const BootSpec LOWSHOES{.off = 0.0072, .top = 0.03, .shaftOff = [](double k) { return SHAFT + 0.0015 * (1 - k); }, .throat = 0.03, .sole = 0.0055, .margin = 0.002, .heel = 0.006, .crisp = 0.45, .toe = Toe::Round};
BootSpec bucketSpec(const Ctx& c) {
  return {.off = 0.008, .top = c.d.legL - 0.1, .shaftOff = [](double k) { return SHAFT + 0.004 * (1 - k); }, .throat = 0.03, .sole = 0.01, .margin = 0.003, .heel = 0.03, .crisp = 0.24, .toe = Toe::Round};
}
BootSpec wrapSpec(Ctx& c, double sgn) {
  const double g = c.has("bottom", "bulky") ? LAYER.boot + 0.006 : c.has("bottom", "trousers") ? LAYER.boot + 0.0015 : 0.0062;
  return {
    .off = 0.0045,
    .top = c.torn() && sgn < 0 ? 0.085 : min(0.27, c.d.legL - 0.13),
    .topFn = [=](double th) { return 0.012 * sin(th * 2 + sgn) + 0.006 * sin(th * 5); },
    .shaftOff = g,
    .fit = g,
    .throat = 0.012,
    .sole = 0.0065,
    .margin = 0.0015,
    .crisp = 0.4,
    .toe = Toe::Round,
  };
}

void onTheFeet() {
  registerPart({
    .id = "buckettops",
    .slot = "boots",
    .filed = filed("renaissance sail europe"),
    .label = "Bucket-top boots",
    .about = "A horseman's boots of soft heavy leather with a high heel: the top stands out from the leg in a wide funnel below the knee, lined in a paler leather, and a broad spur leather lies over the instep. A cavalier, a musketeer, a highwayman (one top fallen in on itself when torn).",
    .walks = {"guard", "gentry", "rogue", "traveller"},
    .tags = {"tall"},
    .channels = {
      {"main", {.label = "Leather", .color = "#4a3524", .kind = "leather"}},
      {"cuff", {.label = "Funnel top", .color = "#5a4230", .kind = "leather"}},
      {"lining", {.label = "Lining", .color = "#b89a6a", .kind = "leather"}},
      {"sole", {.label = "Sole & heel", .color = "#221b17", .kind = "leather"}},
      {"strap", {.label = "Spur leather", .color = "#33251a", .kind = "leather"}},
      {"buckle", {.label = "Buckle", .color = "#b9a25a", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const BootSpec s = bucketSpec(c);
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, s);
        const Tube& leg = sh.leg;
        upper(sh, "main");
        sole(sh, "sole");
        welt(sh, "sole");
        heelLines(sh, "strap", {0.3, 0.6}, 0.001);
        shaft(sh, "main");
        // the funnel: out from the leg more and more to its lip, the lining showing inside it
        const double wide = c.torn() && sgn > 0 ? 0.012 : 0.042, from = leg.m("ankle", -s.top - 0.012), to = leg.m("ankle", -s.top + 0.13);
        const auto flare = [=](double k) { return 0.004 + wide * pow(1 - min(1, k), 1.5); };
        shaft(sh, "cuff", flare, {.from = from, .to = to, .steps = 8, .lipStart = 0.004, .lipEnd = 0.008});
        shaft(sh, "lining", [=](double k) { return flare(k) - 0.004; }, {.from = from, .to = leg.m("ankle", -s.top + 0.03), .steps = 3, .lipStart = 0, .lipEnd = 0});
        heelCounter(sh, "main", 0.0, -0.04, 0.0018);
        for (const double a : {1, -1}) seam(sh, "main", [&](double f) { return V2{sh.fz(lerp(0.02, 0.082, f)), (90 - a * lerp(86, 0, f * f)) * DEG}; }, 0.0003, 0.0013, 8);
        // the spur leather: a broad butterfly over the instep, and a strap under the foot
        shaftBand(sh, "strap", 0.02, 0.07, 0.0016, 0.003, {.steps = 4});
        Vec3 nrm;
        const Vec3 at = onShaft(sh, leg.m("ankle", -0.045), sh.ang(60 * DEG), 0.006, &nrm);
        boots::buckle(c.m("buckle"), at, nrm, Vec3(0, 1, 0), 0.011, 0.02, skinAt(leg, leg.m("ankle", -0.045)), 0.0016);
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, bucketSpec(c)); },
  });

  registerPart({
    .id = "buckled",
    .slot = "boots",
    .filed = filed("renaissance-steam europe"),
    .label = "Buckled shoes",
    .channels = {
      {"main", {.label = "Leather", .color = "#2b2320", .kind = "leather"}},
      {"cuff", {.label = "Cuff & tongue", .color = "#5d4630", .kind = "leather"}},
      {"sole", {.label = "Sole & heel", .color = "#1b1614", .kind = "leather"}},
      {"buckle", {.label = "Buckles", .color = "#c9b37a", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const BootSpec& s = BUCKLED;
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, s);
        const Tube& leg = sh.leg;
        const double ft = sh.ft;
        upper(sh, "main");
        sole(sh, "sole");
        welt(sh, "sole", 0.0026);
        heelLines(sh, "cuff", {0.45}, 0.001);
        shaft(sh, "main");
        // the top turns down in a deep cuff
        const bool worn = c.torn() && sgn < 0;
        if (!worn) shaft(sh, "cuff", [](double k) { return 0.0045 + 0.0055 * sin(PI * min(1, k * 1.2)); }, {.from = leg.m("ankle", -s.top - 0.005), .to = leg.m("ankle", -s.top + 0.034), .steps = 6, .lipStart = 0.007, .lipEnd = 0.008});
        heelCounter(sh, "main", 0.0, -0.04, 0.0018);
        for (const double a : {1, -1}) seam(sh, "main", [&](double f) { return V2{sh.fz(lerp(0.02, 0.085, f)), (90 - a * lerp(86, 10, f * f)) * DEG}; }, 0.0003, 0.0013, 8);
        // a long tongue stands up behind a strap and a big square buckle
        const Junction J = junction(sh);
        const double zB = J.z + 0.02 * ft;
        tongue(sh, "cuff", zB + 0.03 * ft, J.h + 0.048, 0.021, 0.0024, 0.012);
        shell(sh, "main", 0.0034, {.from = sh.foot.tOf(zB - 0.011 * ft), .to = sh.foot.tOf(zB + 0.011 * ft), .rows = 3, .cols = 12, .theta = UNDER, .lipStart = 0.002, .lipEnd = 0.002});
        if (c.ragged() && sgn < 0) return;
        const LaceRow row = footRow(sh, zB, 0.02, 0.0062);
        boots::buckle(c.m("buckle"), row.m, row.n, Vec3(1, 0, 0), 0.021 * ft, 0.0165 * ft, row.skin, 0.003);
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, BUCKLED); },
  });

  registerPart({
    .id = "clogs",
    .slot = "boots",
    .filed = filed("medieval-machine europe"),
    .label = "Clogs",
    .channels = {{"main", {.label = "Wood", .color = "#b9925c", .kind = "plastic"}}, {"band", {.label = "Instep strap", .color = "#4a3524", .kind = "leather"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, CLOGS);
        const double ft = sh.ft;
        // cut from one block: the thick shell and its sole are the same wood
        upper(sh, "main");
        sole(sh, "main");
        shaft(sh, "main");
        collar(sh, "main", 0.0055, 0.001);
        heelLines(sh, "ink", {0.5}, 0.0012);
        // a line cut round the toe, and the strap nailed over the instep
        seam(sh, "ink", [&](double f) { return V2{sh.fz(0.128), lerp(-10, 190, f) * DEG}; }, 0.0008, 0.0014, 12);
        const double zB = junction(sh).z + 0.034 * ft;
        if (c.torn() && sgn < 0) return;
        shell(sh, "band", 0.0028, {.from = sh.foot.tOf(zB - 0.013 * ft), .to = sh.foot.tOf(zB + 0.013 * ft), .rows = 3, .cols = 12, .theta = UNDER, .lipStart = 0.002, .lipEnd = 0.002});
        const LaceRow row = footRow(sh, zB, 0.034, 0.0034);
        for (const Vec3& e : {row.a, row.b}) stud(c.m("ink"), e, row.n, 0.0032 * ft, row.skin);
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, CLOGS); },
  });

  registerPart({
    .id = "lowshoes",
    .slot = "boots",
    .filed = filed("medieval-machine"),
    .label = "Low work shoes",
    .channels = {{"main", {.label = "Leather", .color = "#5a4230", .kind = "leather"}}, {"sole", {.label = "Sole", .color = "#2a211b", .kind = "leather"}}, {"laces", {.label = "Thong", .color = "#c2a878", .kind = "leather"}}},
    .build = [](Ctx& c) {
      const BootSpec& s = LOWSHOES;
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, s);
        const double ft = sh.ft;
        upper(sh, "main");
        sole(sh, "sole");
        welt(sh, "sole", 0.002);
        shaft(sh, "main");
        collar(sh, "main", 0.0032, 0.0004);
        heelCounter(sh, "main", -0.03, -0.05, 0.0016);
        // sewn up the side, the two flaps drawn together over the instep by a thong
        for (const double a : {1, -1}) seam(sh, "main", [&](double f) { return V2{sh.fz(lerp(0.03, 0.1, f)), (90 - a * lerp(86, 22, sqrt(f))) * DEG}; }, 0.0003, 0.0013, 7);
        const double zFront = 0.092 * ft;
        tongue(sh, "main", zFront + 0.006 * ft, s.top + 0.004, 0.0105, 0.0006, 0.003);
        if (c.torn() && sgn > 0) return;
        lacing(c, "laces", "", laceRows(sh, zFront, s.top - 0.012, 0.0125, 0.0155 * ft), {.r = 0.0017, .lift = 0.003, .bow = c.ragged() ? 0 : 0.016});
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, LOWSHOES); },
  });

  registerPart({
    .id = "wrapped",
    .slot = "boots",
    .filed = filed("prehistoric ancient medieval-steam"),
    .label = "Foot wraps",
    .channels = {
      {"main", {.label = "Wraps", .color = "#b9a98a"}},
      {"sole", {.label = "Sole", .color = "#4a3a2a", .kind = "leather"}},
      {"cord", {.label = "Cord", .color = "#5a3f28", .kind = "leather"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, SideBone) {
        const BootSpec s = wrapSpec(c, sgn);
        const Shoe sh = shoe(c, side, sgn, s);
        const Tube& leg = sh.leg;
        const double L = leg.length;
        upper(sh, "main");
        sole(sh, "sole");
        // strips of cloth wound up the shin, each turn overlapping the last
        constexpr double pitch = 0.034;
        const auto lap = [leg = &leg, sgn](double th, double t) {
          const double f = leg->sOf(t) / pitch + (sgn * th) / TAU;
          return 0.0034 * (f - floor(f));
        };
        const double close = leg.m("ankle", -0.055);
        shaft(sh, "main", [=](double, double th, double t) { return lap(th, t); }, {.rows = [=](double t) { return t > close ? 64 : 40; }, .cols = 18});
        const double sTop = leg.sOf(sh.top), sBot = leg.sOf(leg.m("ankle", -0.03));
        for (double i = ceil(sTop / pitch) + 1; i <= floor(sBot / pitch) - 1; i++) {
          // one inked edge for every turn
          List<Vec3> pts;
          List<Skin> skins;
          for (int j = 0; j <= 16; j++) {
            const double th = (j / 16.0) * TAU, t = leg.tOf((i - (sgn * th) / TAU) * pitch - 0.0005);
            pts.push_back(onShaft(sh, t, th, 0.0036));
            skins.push_back(skinAt(leg, t));
          }
          sweep(c.m("ink"), pts, 0.0011, byIndex(skins), {.cols = 3});
        }
        // and round the foot
        for (const double z : {0.045, 0.085, 0.125}) seam(sh, "ink", [&](double f) { return V2{sh.fz(z + 0.02 * (f - 0.5) * sgn), lerp(-30, 210, f) * DEG}; }, 0.0005, 0.0012, 10);
        for (const auto& [z0, z1] : {V2{0.055, 0.078}, V2{0.1, 0.12}}) shell(sh, "main", 0.0026, {.from = sh.fz(z0), .to = sh.fz(z1), .rows = 3, .cols = 12, .theta = UNDER, .lipStart = 0.002, .lipEnd = 0.002});
        // bound with a cord crossed up the shin and knotted below the top
        const double hK = s.top - 0.035;
        for (const double dir : {1, -1}) {
          List<Vec3> pts;
          List<Skin> skins;
          const int turns = toInt(max(1, round((hK - 0.03) / 0.075))), n = turns * 12;
          for (int j = 0; j <= n; j++) {
            const double f = double(j) / n, t = leg.m("ankle", -lerp(0.03, hK, f)), th = FRONT + dir * f * turns * TAU;
            pts.push_back(onShaft(sh, t, th, lap(th, t) + 0.0022));
            skins.push_back(skinAt(leg, t));
          }
          sweep(c.m("cord"), pts, 0.0021, byIndex(skins), {.cols = 4});
        }
        const double tK = leg.m("ankle", -hK);
        const Skin& lb = c.rigid(sh.legBone);
        const Vec3 knot = onShaft(sh, tK, FRONT, 0.006);
        ball(c.m("cord"), facing(knot, Vec3(0, 0, 1), {0.006, 0.0075, 0.0045}), lb, {.rows = 3, .cols = 6});
        for (const auto& [dx, dy] : {V2{0.012, 0.04}, V2{-0.01, 0.028}}) {
          const Vec3 end = knot.clone().add(Vec3(dx * sgn, -dy, 0.008));
          sweep(c.m("cord"), {knot, knot.clone().lerp(end, 0.5).add(Vec3(0, 0.004, 0.006)), end}, 0.0019, lb, {.cols = 4, .caps = true});
        }
        if (c.ragged()) {
          // a loose end has come unwound and trails behind
          const Vec3 a = onShaft(sh, sh.top + 0.02 / L, BACK - sgn * 0.5, 0.004), b = a.clone().add(Vec3(sgn * 0.012, -0.075, -0.028));
          sweep(c.m("main"), {a, a.clone().lerp(b, 0.45).add(Vec3(0, 0.004, -0.014)), b}, Girth(0.012, 0.0016), lb, {.cols = 4, .caps = true, .up = Vec3(0, 0, -1)});
        }
      });
    },
    .covers = [](Ctx& c) {
      List<Cover> out;
      c.sides([&](Side side, double sgn, SideBone) {
        out.push_back({Str("foot") + letter(side), 0, 1});
        out.push_back({Str("leg") + letter(side), c.t.legL.m("ankle", -wrapSpec(c, sgn).top + 0.03), 1});
      });
      return out;
    },
  });
}

// ---- hats ------------------------------------------------------------------------------

/** A point in a hat's band units (see `bandFrame`), in metres. */
Vec3 inBand(const Mat4& m, double a, double r, double y) { return Vec3(cos(a) * r, y, sin(a) * r).applyMatrix4(m); }

/** Short dashes in rows: the links of mail, drawn. */
void mailRows(Ctx& c, const Str& ink, const AnyTube& tube, const Over& off, double t0, double t1, int rows, int per, V2 theta = {0, TAU}) {
  List<Stroke> list;
  for (int r = 0; r < rows; r++) {
    const double t = lerp(t0, t1, (r + 0.5) / rows);
    for (int j = 0; j < per; j++) {
      const double a = theta[0] + ((theta[1] - theta[0]) * (j + (r % 2 ? 0.5 : 0))) / per;
      const double w = ((theta[1] - theta[0]) / per) * 0.5;
      if (a + w > theta[1]) continue;
      list.push_back({t, t, a, a + w});
    }
  }
  strokes(c, ink, tube, off, list, {.width = 0.0014, .taper = false, .n = 4});
}

void onTheHead() {
  registerPart({
    .id = "tricorn",
    .slot = "hat",
    .filed = filed("sail europe"),
    .label = "Tricorn",
    .channels = {
      {"main", {.label = "Felt", .color = "#2b2623", .kind = "felt"}},
      {"trim", {.label = "Binding", .color = "#c2a14a"}},
      {"cockade", {.label = "Cockade", .color = "#8e1f28"}},
      {"feather", {.label = "Feather", .color = "#e6dfcf", .kind = "fur"}},
      {"button", {.label = "Button", .color = "#c9b37a", .kind = "metal"}},
    },
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const double GAP = gapOf(c, lineOf(c));
      const Mat4 m = bandFrame(c, lineOf(c), GAP, {.tilt = -5});
      const Skin& hd = c.rigid(Head);
      constexpr double R1 = 1.9;
      // three sides pinned up against the crown: a point over the brow and one behind each ear
      const auto cock = [torn = c.torn()](Vec3& p, double a) {
        const double r = hyp(p.x, p.z), k = clamp((r - 1) / (R1 - 1), 0, 1.15);
        double fold = pow(0.5 + 0.5 * cos(3 * (a - 30 * DEG)), 0.75);
        // a side that has come unpinned sags
        if (torn) fold *= 1 - 0.8 * near(a, 150 * DEG, 1.0);
        const double rr = r * (1 - 0.36 * fold * k) * (1 + 0.14 * (1 - fold) * k);
        p.x = cos(a) * rr;
        p.z = sin(a) * rr;
        p.y += 0.112 * fold * pow(k, 1.15) - 0.014 * (1 - fold) * k * max(0, sin(a));
      };
      brim(c, m, {.r1 = R1, .y = [] { return 0.004; }, .n = 9, .warp = cock, .edge = c.ragged() ? "" : "trim", .sweat = "main", .cols = 54});
      lathe(c.m("main"), {{1.022, 0.004}, {1.0, 0.04}, {0.96, 0.076}, {0.82, 0.1}, {0.5, 0.113}, {0, 0.116}}, m, hd, {.cols = 32});
      // a cockade on the left, with a button and a curled feather
      const auto at = [&](double a, double r, double lift = 0) {
        Vec3 p(cos(a) * r, 0.004, sin(a) * r);
        cock(p, a);
        p.y += lift;
        return p.applyMatrix4(m);
      };
      constexpr double a0 = 32 * DEG;
      const Vec3 pos = at(a0, 1.62, 0.004), out = Vec3(cos(a0), 0.3, sin(a0)).normalize();
      const Vec3 ck = pos.clone().addScaledVector(out, 0.006 * hs);
      lathe(c.m("cockade"), {{0, 0.5}, {0.45, 0.62}, {0.8, 0.3}, {1, 0.42}, {1.08, 0}, {0, 0}}, stand(ck, out, {0.024 * hs, 0.012 * hs, 0.024 * hs}), hd, {
        .cols = 20,
        .warp = [](Vec3& p, double a) {
          const double s = 1 + 0.09 * cos(a * 10);
          p.x *= s;
          p.z *= s;
        },
      });
      ball(c.m("button"), stand(ck.clone().addScaledVector(out, 0.0075 * hs), out, {0.007 * hs, 0.004 * hs, 0.007 * hs}), hd, {.rows = 4, .cols = 8});
      if (c.torn()) return;
      const int n = c.ragged() ? 4 : 9;
      List<Vec3> pts;
      for (int i = 0; i <= n; i++) {
        const double f = i / 9.0, a = a0 - f * 1.5;
        pts.push_back(at(a, 1.56 + 0.06 * f, 0.01 + 0.05 * sin(f * 2.2) - 0.03 * f * f).addScaledVector(Vec3(cos(a), 0, sin(a)), (0.008 + 0.03 * f) * hs));
      }
      sweep(c.m("feather"), pts, [&](double f) { return Girth((0.004 + 0.015 * pow(sin(PI * min(1, f * 0.9 + 0.08)), 0.6)) * hs, 0.0045 * hs); }, hd, {.cols = 8, .caps = true, .up = Vec3(0, 1, 0)});
    },
  });

  registerPart({
    .id = "turban",
    .slot = "hat",
    .filed = filed("ancient medieval-machine mideast southasia"),
    .label = "Turban",
    .channels = {
      {"main", {.label = "Wound cloth", .color = "#cdb98f"}},
      {"cap", {.label = "Cap, tail & plume", .color = "#7a2f2a"}},
      {"jewel", {.label = "Jewel", .color = "#2f8a7a", .kind = "glass"}},
      {"metal", {.label = "Brooch", .color = "#c9a94e", .kind = "metal"}},
      {"ink", INK},
    },
    .hat = HatDef{.line = 0.66, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double line = lineOf(c);
      const double g = gapOf(c, line - 0.07);
      const double from = line - 0.075, T1 = lerp(from, 1, 0.93);
      constexpr int N = 6;
      const auto kOf = [=](double t) { return clamp((t - from) / (T1 - from), 0, 1); };
      const auto front = [](double th) { return 1 - abs(angDiff(th, FRONT)) / PI; };
      // the turns climb to a peak above the brow, each lying over the one before
      const auto phase = [=](double th, double t) { return kOf(t) * N - 1.5 * pow(front(th), 1.5); };
      const auto roll = [=](double t) { return 0.034 * hs * (0.3 + 0.7 * pow(sin(PI * pow(kOf(t), 0.62)), 0.9)); };
      const double LAP = 0.0065 * hs;
      c.loft("main", "head", {
        .from = from,
        .to = T1,
        .rows = 40,
        .cols = 44,
        .offset = [=](double, double th, double t) {
          const double ph = phase(th, t);
          return g + roll(t) + LAP * (ph - floor(ph));
        },
        .lipStart = 0.01,
        .lipEnd = 0.014,
      });
      dome(c, "cap", lerp(from, 1, 0.8), g + 0.004, {}, 28, 6);
      List<Stroke> list;
      for (int i = 0; i < N - 1; i++) {
        // the edge of each turn, drawn in short runs so it follows the curve of the wrap
        const auto tAt = [&](double f) { return from + ((T1 - from) * (i + 1.5 * pow(f, 1.5))) / N; };
        for (const double s : {1, -1}) for (int j = 0; j < 6; j++) {
          const double f0 = 1 - j / 6.0, f1 = 1 - (j + 1) / 6.0;
          if (tAt(f0) > T1 - 0.01) continue;
          list.push_back({tAt(f0) - 0.002, tAt(f1) - 0.002, FRONT + s * (1 - f0) * PI, FRONT + s * (1 - f1) * PI});
        }
      }
      strokes(c, "ink", "head", [&](double, double t) { return g + roll(t) + LAP + 0.0008; }, list, {.width = 0.0016 * hs, .taper = false, .n = 4});
      // the end of the cloth hangs behind one ear
      const Pt tailAt = onHead(c, from + 0.05, BACK + 0.75, (g + roll(from + 0.05)) / hs);
      const double len = (c.ragged() ? 0.2 : 0.15) * hs;
      List<Vec3> tp, pl;
      for (int i = 0; i <= 5; i++) {
        const double f = i / 5.0;
        tp.push_back(tailAt.p.clone().add(Vec3(0.012 * hs * f, -len * f - 0.01 * hs, -0.012 * hs * sin(f * 2.5))));
      }
      sweep(c.m("cap"), tp, [&](double f) { return Girth((0.016 + 0.012 * f) * hs, 0.0035 * hs); }, [&](const Vec3& p) { return hangSkin(c, p.y); }, {.cols = 6, .caps = true, .up = Vec3(0.73, 0, 0.68)});
      if (c.ragged()) return;
      // a jewelled brooch over the brow, holding a short plume
      const double tb = from + (T1 - from) * 0.3;
      const Pt b = onHead(c, tb, FRONT, (g + roll(tb) + LAP) / hs + 0.002);
      const Vec3 up(0, 1, 0);
      lathe(c.m("metal"), {{0, 0}, {1.25, 0}, {1.3, 0.5}, {1.0, 0.8}, {0, 0.6}}, stand(b.p, b.n, {0.013 * hs, 0.005 * hs, 0.016 * hs}, up), hd, {.cols = 12});
      ball(c.m("jewel"), stand(b.p.clone().addScaledVector(b.n, 0.003 * hs), b.n, {0.0095 * hs, 0.006 * hs, 0.012 * hs}, up), hd, {.rows = 5, .cols = 8});
      for (int i = 0; i <= 5; i++) {
        const double f = i / 5.0;
        pl.push_back(b.p.clone().add(Vec3(0, (0.012 + 0.085 * f) * hs, (0.006 + 0.012 * sin(f * 2.4) - 0.03 * f * f) * hs)));
      }
      sweep(c.m("cap"), pl, [&](double f) { return Girth((0.004 + 0.014 * pow(sin(PI * min(1, f + 0.12)), 0.7)) * hs, 0.004 * hs); }, hd, {.cols = 6, .caps = true, .up = Vec3(1, 0, 0)});
    },
  });

  registerPart({
    .id = "kerchief",
    .slot = "hat",
    .filed = filed("ancient | medieval-machine europe"),
    .label = "Kerchief",
    .frame = "feminine",
    .channels = {{"main", {.label = "Linen", .color = "#e6dfcc"}}, {"trim", {.label = "Folded edge", .color = "#cfc6ae"}}, {"hair", {.label = "Hair at the brow", .color = "@hair", .kind = "hair"}}, {"ink", INK}},
    .hat = HatDef{.hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const double hs = d.hs;
      const Tube& head = c.t.head;
      const Skin& hd = c.rigid(Head);
      const auto hl = hairline(c, {.front = 0.76, .temple = 0.735, .burn = 0.47, .ear = 0.58, .behind = 0.34, .nape = 0.2});
      // worn back off the brow so the hair shows, down in front of the ears and tied under the chin
      const double tF = head.m("hairline") + 0.075;
      const Line face = [edge = curve({{0, tF}, {24, tF - 0.012}, {46, tF - 0.085}, {60, 0.5}, {67, 0.3}, {70, 0.15}, {75, 0.03}, {180, 0}})](double th) { return edge(fromFront(th)); };
      // the cloth stands off the skull by the hair gathered under it, most behind
      const auto full = [=](double th, double t) { return (0.0075 + 0.012 * smoothstep(70, 150, fromFront(th)) * smoothstep(0.12, 0.5, t) * smoothstep(1, 0.8, t)) * hs; };
      const auto fold = [=](double th, double t) { return 0.0016 * hs * sin(th * 7 + t * 21) * smoothstep(0.72, 0.4, t); };
      c.loft("main", "head", {.from = face, .to = 1, .rows = 20, .cols = 44, .offset = [=](double, double th, double t) { return full(th, t) + fold(th, t); }, .lipStart = 0.006});
      // the doubled edge round the face
      constexpr double W = 73 * DEG;
      c.loft("trim", "head", {.from = [=](double th) { return face(th) + 0.004; }, .to = [=](double th) { return face(th) + 0.04; }, .cols = 36, .steps = 2, .theta = V2{FRONT - W, FRONT + W}, .offset = [=](double, double th, double t) { return full(th, t) + 0.0016 * hs; }});
      if (c.wears("hair")) {
        // hair parted in the middle, drawn back under the cloth
        constexpr double A = 56 * DEG;
        c.loft("hair", "head", {
          .from = [&c, hl](double th) { return T(c, hl(th)) + 0.012 * near(th, FRONT, 0.16); },
          .to = [=](double th) { return face(th) + 0.03; },
          .cols = 28,
          .steps = 4,
          .theta = V2{FRONT - A, FRONT + A},
          .offset = [=](double k) { return (0.003 + 0.0035 * sqrt(max(0, sin(PI * min(1, k * 0.8 + 0.1))))) * hs; },
          .lipStart = 0.003,
        });
      }
      // under the jaw to a knot below the chin, the two ends hanging short
      c.loft("main", "head", {.from = 0, .to = [](double th) { return lerp(0.042, 0.15, smoothstep(34, 70, fromFront(th))); }, .rows = 4, .cols = 20, .theta = V2{FRONT - 71 * DEG, FRONT + 71 * DEG}, .offset = 0.0055 * hs, .lipEnd = 0.004});
      const Pt chin = onHead(c, 0.012, FRONT, 0);
      const Vec3 kp = chin.p.clone().add(Vec3(0, -0.006 * hs, 0.004 * hs));
      ball(c.m("main"), stand(kp, Vec3(0, 1, 0), {0.012 * hs, 0.009 * hs, 0.009 * hs}), hd, {.rows = 5, .cols = 9});
      const double len = c.torn() ? 0.35 : c.ragged() ? 0.7 : 1;
      for (const double sgn : {1, -1}) {
        List<Vec3> pts{kp};
        for (const double f : {0.2, 0.55, 1.0}) pts.push_back(kp.clone().add(Vec3(sgn * (0.006 + 0.016 * f) * hs, -(0.008 + 0.034 * f * len) * hs * (sgn > 0 ? 1 : 0.82), (0.004 - 0.008 * f) * hs)));
        sweep(c.m("main"), pts, [&](double f) { return Girth(0.0016 * hs, (0.005 + 0.007 * f) * hs); }, hd, {.cols = 5, .caps = true, .up = Vec3(0, 0, 1)});
      }
      // behind, the cloth falls off the head in a point over the nape
      const double yChin = head.sOf(0.03) + 0.012 * hs, yPoint = d.shoulderY + (c.torn() ? 0.06 : 0.018);
      const auto point = [=, ragged = c.ragged()](double a) { return lerp(yChin, yPoint, clamp((a - 104) / 76, 0, 1)) + (ragged ? 0.008 * noise1(a * 0.21) : 0); };
      // it comes out from under the cap without a step, and hangs in flutes
      const auto flute = [](double a) { return 0.0045 * abs(sin((180 - a) * DEG * 4.5)) * smoothstep(96, 122, a); };
      curtain(c, "main", {.a0 = 72, .top = 0.62, .bottom = point, .gap = [=](double a) { return 0.0085 + 0.012 * smoothstep(70, 150, a) + flute(a); }, .thick = 0.0045, .gapTop = 0.004, .join = 0.43, .hang = 0.42, .curl = 0.28, .rows = 8, .cols = 40});
      // folds drawn from the crown to the knot at the jaw and down the point
      List<Stroke> list;
      for (const double sgn : {1, -1}) {
        list.push_back({0.86, 0.5, FRONT + sgn * 62 * DEG, FRONT + sgn * 84 * DEG});
        list.push_back({0.7, 0.3, FRONT + sgn * 84 * DEG, FRONT + sgn * 96 * DEG});
        list.push_back({0.84, 0.56, FRONT + sgn * 128 * DEG, FRONT + sgn * 150 * DEG});
      }
      list.push_back({0.93, 0.6, BACK - 0.03, BACK + 0.05});
      strokes(c, "ink", "head", [&](double th, double t) { return full(th, t) + fold(th, t) + 0.0009; }, list, {.width = 0.0015 * hs, .n = 6});
    },
  });

  registerPart({
    .id = "coif",
    .slot = "hat",
    .filed = filed("medieval europe norse"),
    .label = "Mail coif",
    .tags = {"wound"},
    .channels = {{"main", {.label = "Mail", .color = "#8d949b", .kind = "mail"}}, {"trim", {.label = "Edging", .color = "#4a3524", .kind = "leather"}}, {"pad", {.label = "Arming cap", .color = "#b9a57c"}}, {"ink", INK}},
    .hat = HatDef{.hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const double hs = d.hs;
      const Tube &head = c.t.head, &t = c.t.torso;
      const double L = t.length;
      const Skin& hd = c.rigid(Head);
      constexpr double gap = 0.0095;
      const double b = head.m("brow") + 0.05;
      // open round the face: over the brow, down past the cheeks and under the chin
      const Line face = [edge = curve({{0, b}, {20, b - 0.006}, {34, b - 0.07}, {46, 0.4}, {55, 0.25}, {63, 0.11}, {72, 0.02}, {180, 0}})](double th) { return edge(fromFront(th)); };
      c.loft("pad", "head", {.from = [=](double th) { return face(th) - 0.012; }, .to = [=](double th) { return face(th) + 0.06; }, .rows = 4, .cols = 40, .theta = V2{FRONT - 78 * DEG, FRONT + 78 * DEG}, .offset = gap - 0.0045, .lipStart = 0.004});
      c.loft("main", "head", {.from = face, .to = 1, .rows = 22, .cols = 44, .offset = gap, .lipStart = 0.005});
      const Line chin = [](double th) { return lerp(0.1, 0.17, smoothstep(30, 62, fromFront(th))); };
      c.loft("main", "head", {.from = 0, .to = chin, .rows = 6, .cols = 18, .theta = V2{FRONT - 64 * DEG, FRONT + 64 * DEG}, .offset = gap, .lipEnd = 0.005});
      // a rolled leather edge round the opening
      List<Vec3> rim, jaw;
      for (int i = 0; i <= 28; i++) {
        const double th = FRONT + lerp(-70, 70, i / 28.0) * DEG;
        rim.push_back(onHead(c, face(th), th, (gap + 0.001) / hs).p);
      }
      sweep(c.m("trim"), rim, 0.0036 * hs, hd, {.cols = 5, .caps = true});
      for (int i = 0; i <= 12; i++) {
        const double th = FRONT + lerp(-62, 62, i / 12.0) * DEG;
        jaw.push_back(onHead(c, chin(th), th, (gap + 0.001) / hs).p);
      }
      sweep(c.m("trim"), jaw, 0.0032 * hs, hd, {.cols = 5, .caps = true});
      mailRows(c, "ink", "head", gap + 0.0006, 0.3, 0.92, 6, 9, {FRONT + 1.35, FRONT + TAU - 1.35});
      mailRows(c, "ink", "head", gap + 0.0006, b + 0.06, 0.94, 2, 5, {FRONT - 1.2, FRONT + 1.2});
      // the throat, and a mantle over the shoulders cut in points
      const Yoke y = yokeOn(c, 0.009);
      c.loft("main", "torso", {.from = t.m("neckBase", -0.012), .to = 1, .rows = 12, .cols = 26, .offset = [&c, t = &t, gap = y.gap](double k, double th, double tt) { return lerp(gap, 0.011, min(1, k * 2.5)) + napeAt(c, th, t->sOf(tt)); }});
      // the mail drapes from the head onto the shoulders at the sides and behind
      curtain(c, "main", {.a0 = 60, .top = 0.3, .bottom = [y1 = d.shoulderY + 0.046] { return y1; }, .gap = [=](double a) { return (gap + 0.0012 + 0.014 * smoothstep(100, 165, a)) / hs; }, .thick = 0.005, .hang = 0.2, .rows = 6, .cols = 30});
      constexpr int teeth = 9;
      const double bite = c.torn() ? FRONT + 0.9 : -9;
      const Line low = [=, t = &t, shoulderY = d.shoulderY, &c](double th) {
        const double side = abs(cos(th)), dag = c.ragged() ? 0.012 * noise1(th * 9) : 0.005 * cos(th * teeth * 2);
        return t->tOf(shoulderY - 0.012 + 0.03 * smoothstep(0.35, 1, side) - 0.062 * near(th, FRONT, 0.9) - 0.044 * near(th, BACK, 0.9) - dag + 0.05 * near(th, bite, 0.4));
      };
      const double tNeck = t.m("neckBase", 0.012);
      c.loft("main", "torso", {.from = low, .to = tNeck, .cols = teeth * 4, .steps = 7, .lipStart = 0.006, .warp = [y](Vec3& p, double k, double th, double tt) { p = y.at(tt, th, -0.003 * k); }});
      if (!c.ragged()) c.loft("trim", "torso", {.from = low, .to = [=](double th) { return low(th) + 0.014 / L; }, .cols = teeth * 4, .steps = 2, .warp = [y](Vec3& p, double, double th, double tt) { p = y.at(tt, th, 0.0016); }});
      for (const double centre : {FRONT, BACK}) mailRows(c, "ink", "torso", y.gap + 0.001, t.tOf(d.shoulderY - 0.035), t.tOf(d.shoulderY + 0.02), 2, 5, {centre - 0.55, centre + 0.55});
    },
  });

  registerPart({
    .id = "kettle",
    .slot = "hat",
    .filed = filed("medieval renaissance europe"),
    .label = "Kettle helmet",
    .channels = {
      {"main", {.label = "Steel", .color = "#8f969d", .kind = "metal"}},
      {"trim", {.label = "Rim, bands & rivets", .color = "#5d6166", .kind = "metal"}},
      {"strap", {.label = "Chin strap & lining", .color = "#4a3524", .kind = "leather"}},
      {"ink", INK},
    },
    .hat = HatDef{.line = 0.7, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double line = lineOf(c);
      const double g = gapOf(c, line - 0.03) + 0.002;
      const Mat4 m = bandFrame(c, line - 0.01, g, {.tilt = -4});
      // a battered one has taken a blow on the crown
      const auto dent = [ragged = c.ragged()](Vec3& p, double a) {
        if (!ragged) return;
        const double w = near(a, 20 * DEG, 0.7) * smoothstep(0.05, 0.12, p.y);
        p.y -= 0.018 * w;
        p.x *= 1 - 0.07 * w;
      };
      const List<V2> prof{{1.03, 0.0}, {1.035, 0.03}, {1.0, 0.064}, {0.88, 0.096}, {0.62, 0.121}, {0.32, 0.134}, {0, 0.138}};
      lathe(c.m("main"), prof, m, hd, {.cols = 36, .warp = dent});
      // a broad brim sloping down all round
      const auto bend = [torn = c.torn()](Vec3& p, double a) {
        const double k = clamp((hyp(p.x, p.z) - 1) / 0.7, 0, 1);
        if (torn) p.y -= 0.05 * k * k * near(a, 205 * DEG, 0.6);
      };
      brim(c, m, {.r1 = 1.7, .y = [](double r) { return 0.004 - 0.062 * pow(max(0, r - 1) / 0.7, 1.25); }, .thick = 0.004, .n = 7, .warp = bend, .edge = "trim", .sweat = "strap", .cols = 44});
      lathe(c.m("trim"), {{1.034, 0.003}, {1.052, 0.006}, {1.05, 0.03}, {1.03, 0.033}}, m, hd, {.cols = 36});
      for (int i = 0; i < 14; i++) ball(c.m("trim"), Mat4().makeScale(0.0045 * hs, 0.0045 * hs, 0.0045 * hs).setPosition(inBand(m, ((i + 0.5) / 14) * TAU, 1.056, 0.018)), hd, {.rows = 3, .cols = 6});
      // bands over the crown, front to back and side to side
      const int last = static_cast<int>(prof.size()) - 1;
      for (const double a : {FRONT, 0.0}) {
        List<Vec3> pts;
        for (int i = 1; i <= last; i++) {
          Vec3 q(cos(a) * (prof[i][0] + 0.012), prof[i][1] + 0.002, sin(a) * (prof[i][0] + 0.012));
          dent(q, a);
          pts.push_back(q.applyMatrix4(m));
        }
        for (int i = last - 1; i >= 1; i--) {
          Vec3 q(-cos(a) * (prof[i][0] + 0.012), prof[i][1] + 0.002, -sin(a) * (prof[i][0] + 0.012));
          dent(q, a + PI);
          pts.push_back(q.applyMatrix4(m));
        }
        sweep(c.m("trim"), pts, Girth(0.011 * hs, 0.003 * hs), hd, {.cols = 6, .up = a == FRONT ? Vec3(1, 0, 0) : Vec3(0, 0, 1)});
      }
      if (c.ragged()) strokes(c, "ink", "head", g + 0.02, {{0.86, 0.8, 0.2, 0.5}, {0.84, 0.79, 0.34, 0.56}}, {.width = 0.002});
      // chin strap: a broken one hangs from one side
      const Fit off = [](double th) { return 0.004 + 0.002 * near(th, FRONT, 0.5); };
      if (!c.torn()) tape(c, "strap", "head", [&](double f) { return V2{lerp(line - 0.03, 0.045, pow(sin(PI * f), 0.75)), lerp(8, 172, f) * DEG}; }, off, 0.0065 * hs, 0.0028, 18);
      else tape(c, "strap", "head", [&](double f) { return V2{lerp(line - 0.03, 0.14, f), lerp(8, 24, f) * DEG}; }, off, 0.0065 * hs, 0.0028, 8);
    },
  });

  registerPart({
    .id = "circlet",
    .slot = "hat",
    .filed = filed("ancient medieval renaissance"),
    .label = "Circlet",
    .channels = {{"main", {.label = "Metal", .color = "#c9a94e", .kind = "metal"}}, {"gem", {.label = "Gem", .color = "#3a7fb8", .kind = "glass"}}, {"accent", {.label = "Small stones", .color = "#e6e1d2", .kind = "glass"}}},
    .hat = HatDef{.hair = "keep", .band = V2{-0.06, 0}},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double t0 = c.t.head.m("hatLine") - 0.03;
      const auto over = [&c](double th, double t) { return hairOffsetAt(c, t, th) + 0.002; };
      // a broken one has lost a length of its band behind one ear
      const V2 span = c.torn() ? V2{BACK + 1.25 - TAU, BACK + 0.55} : V2{0, TAU};
      // the band dips to a point over the brow
      const auto dip = [](double th) { return 0.045 * pow(near(th, FRONT, 0.55), 1.6); };
      c.loft("main", "head", {.from = [=](double th) { return t0 - dip(th); }, .to = [=](double th) { return t0 + 0.028 - dip(th) * 0.55; }, .cols = 48, .steps = 3, .theta = span, .offset = [=](double k, double th, double t) { return over(th, t) + 0.0028 * sqrt(max(0, sin(PI * k))); }});
      // two fine wires twined round it
      for (const double s : {1, -1}) {
        List<Vec3> pts;
        constexpr int n = 64;
        for (int i = 0; i <= n; i++) {
          const double th = lerp(span[0], span[1], double(i) / n);
          const double tt = t0 + 0.014 - dip(th) * 0.8 + s * 0.022 * sin(th * 9) * (1 - near(th, FRONT, 0.4));
          pts.push_back(onHead(c, tt, th, (over(th, tt) + 0.003) / hs).p);
        }
        sweep(c.m("main"), pts, 0.0017 * hs, hd, {.closed = !c.torn(), .cols = 4});
      }
      const Pt f = onHead(c, t0 - 0.03, FRONT, (over(FRONT, t0 - 0.03) + 0.004) / hs);
      const Vec3 up(0, 1, 0);
      lathe(c.m("main"), {{0, 0}, {1.3, 0}, {1.36, 0.5}, {1.0, 0.85}, {0, 0.6}}, stand(f.p, f.n, {0.0085 * hs, 0.0045 * hs, 0.012 * hs}, up), hd, {.cols = 12});
      if (!c.ragged()) ball(c.m("gem"), stand(f.p.clone().addScaledVector(f.n, 0.003 * hs), f.n, {0.0075 * hs, 0.006 * hs, 0.011 * hs}, up), hd, {.rows = 5, .cols = 8});
      for (const double s : {1, -1}) for (const double da : {0.34, 0.62}) {
        const double th = FRONT + s * da;
        if (c.torn() && s < 0 && da > 0.5) continue;
        const double tt = t0 + 0.014 - dip(th) * 0.8;
        const Pt q = onHead(c, tt, th, (over(th, tt) + 0.0045) / hs);
        ball(c.m("accent"), stand(q.p, q.n, {0.0042 * hs, 0.0035 * hs, 0.0042 * hs}, up), hd, {.rows = 3, .cols = 6});
      }
    },
  });

  registerPart({
    .id = "feathered",
    .slot = "hat",
    .filed = filed("medieval renaissance europe"),
    .label = "Feathered cap",
    .channels = {{"main", {.label = "Felt", .color = "#3f6a3a", .kind = "felt"}}, {"band", {.label = "Band & lining", .color = "#2c2118", .kind = "leather"}}, {"feather", {.label = "Feather", .color = "#b5382c", .kind = "fur"}}, {"ink", INK}},
    .hat = HatDef{.line = 0.7, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double GAP = gapOf(c, lineOf(c));
      const Mat4 m = bandFrame(c, lineOf(c), GAP, {.tilt = -7, .roll = 3});
      constexpr double R1 = 1.62;
      // the brim is turned up behind and drawn out into a long point over the brow
      const auto peak = [](Vec3& p, double a) {
        const double r = hyp(p.x, p.z), k = clamp((r - 1) / (R1 - 1), 0, 1.15);
        const double f = pow(near(a, FRONT, 1.5), 1.4);
        const double rr = r * (1 + 0.5 * f * f * k) * (1 - 0.3 * (1 - f) * k);
        p.x = cos(a) * rr * (1 - 0.22 * f * k);
        p.z = sin(a) * rr;
        p.y += 0.085 * (1 - f) * pow(k, 1.1) - 0.02 * f * k;
      };
      brim(c, m, {.r1 = R1, .y = [] { return 0.004; }, .n = 8, .warp = peak, .sweat = "band", .cols = 48});
      // a soft crown with a crease from front to back, a little crushed when it has seen better days
      constexpr double H = 0.128;
      lathe(c.m("main"), {{1.022, 0.004}, {1.0, 0.045}, {0.95, 0.085}, {0.8, 0.113}, {0.5, H}, {0, H + 0.004}}, m, hd, {
        .cols = 36,
        .warp = [ragged = c.ragged()](Vec3& p, double a) {
          const double k = clamp(p.y / H, 0, 1);
          p.x *= 1 - 0.18 * k * k;
          p.z += 0.12 * k * k;
          p.y -= 0.014 * smoothstep(0.75, 1, k) * exp(-pow(p.x / 0.25, 2));
          if (ragged) p.y -= 0.03 * k * near(a, 200 * DEG, 0.9);
        },
      });
      lathe(c.m("band"), {{1.026, 0.005}, {1.04, 0.008}, {1.022, 0.03}, {1.008, 0.031}}, m, hd, {.cols = 36});
      if (c.torn()) return;
      // one long feather, raked back from the band
      const int n = c.ragged() ? 5 : 10;
      constexpr double a0 = 15 * DEG;
      const Vec3 base = inBand(m, a0, 1.07, 0.02);
      List<Vec3> pts, quill;
      for (int i = 0; i <= n; i++) {
        const double f = i / 10.0;
        pts.push_back(base.clone().add(Vec3((0.012 + 0.02 * f) * hs, (0.02 + 0.2 * f - 0.07 * f * f) * hs, (-0.19 * f - 0.05 * f * f) * hs)));
        quill.push_back(pts.back().clone().add(Vec3(0.0042 * hs, 0, 0)));
      }
      sweep(c.m("feather"), pts, [&](double f) { return Girth((0.004 + 0.021 * pow(sin(PI * min(1, f * 0.88 + 0.1)), 0.55)) * hs, 0.0035 * hs); }, hd, {.cols = 8, .caps = true, .up = Vec3(0, 1, 0.35).normalize()});
      sweep(c.m("ink"), quill, 0.0011 * hs, hd, {.cols = 3});
    },
  });
}

// ---- masks -----------------------------------------------------------------------------

/** A cord or ribbon round the back of the head between two angles, lying on the hair, with room for the ears. Returns how far it stands off. */
Fit headTie(Ctx& c, const Str& channel, double t, double th0, double th1, double halfT, double extra = 0.002) {
  const double U = c.d.hh / 0.235;
  const Fit over = [&c, U, extra](double th, double tt) { return max(hairOffsetAt(c, tt, th), 0.012 * U * (near(th, 0, 0.32) + near(th, PI, 0.32)) * smoothstep(0.62, 0.5, tt)) + extra; };
  c.loft(channel, "head", {.from = t - halfT, .to = t + halfT, .cols = 30, .steps = 3, .theta = V2{th0, th1}, .offset = [=](double k, double th, double tt) { return over(th, tt) + 0.0018 * sqrt(max(0, sin(PI * k))); }});
  return over;
}

/** A knot at the back of the head with two tails. */
void headKnot(Ctx& c, const Str& channel, double t, double off, double len) {
  const double hs = c.d.hs;
  const Skin& hd = c.rigid(Head);
  const Pt k = onHead(c, t, BACK, 0);
  const Vec3 kp = k.p.clone().addScaledVector(k.n, off + 0.004 * hs);
  ball(c.m(channel), stand(kp, k.n, {0.009 * hs, 0.008 * hs, 0.01 * hs}), hd, {.rows = 5, .cols = 8});
  for (const double sgn : {1, -1}) {
    List<Vec3> pts{kp};
    for (const double f : {0.2, 0.5, 1.0}) pts.push_back(kp.clone().add(Vec3(sgn * (0.005 + 0.02 * f) * hs, -len * f * hs * (sgn > 0 ? 1 : 0.8), -(0.003 + 0.01 * f) * hs)));
    sweep(c.m(channel), pts, [&](double f) { return Girth(0.0014 * hs, (0.004 + 0.005 * f) * hs); }, hd, {.cols = 5, .caps = true, .up = Vec3(0, 0, 1)});
  }
}

void onTheFace() {
  registerPart({
    .id = "plague",
    .slot = "mask",
    .filed = filed("renaissance sail europe"),
    .label = "Beaked mask",
    .tags = {"rigid", "eyes"},
    .channels = {
      {"main", {.label = "Leather", .color = "#3b2f27", .kind = "leather"}},
      {"lens", {.label = "Lenses", .color = "#9fc4b4", .kind = "glass", .opacity = 0.8}},
      {"rim", {.label = "Rims & rivets", .color = "#b08d45", .kind = "metal"}},
      {"strap", {.label = "Straps", .color = "#241c17", .kind = "leather"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Tube& head = c.t.head;
      const Skin& hd = c.rigid(Head);
      const body::FaceInfo f = faceInfo(c);
      const double U = c.d.hh / 0.235;
      const double tEye = head.tOf(f.eyeL.y), tBrow = head.m("brow");
      constexpr double W = 76 * DEG;
      const Fit gap = faceGap(c, 0.0075 * U, 2.2);
      const auto a = [](double th) { return abs(angDiff(th, FRONT)) / W; };
      // the face piece: brow to chin, cheek to cheek
      c.loft("main", "head", {
        .from = [=](double th) { return 0.03 + 0.2 * pow(a(th), 2.5); },
        .to = [=](double th) { return tBrow + 0.09 - 0.07 * pow(a(th), 3); },
        .rows = 18,
        .cols = 30,
        .theta = V2{FRONT - W, FRONT + W},
        .offset = [=](double, double th, double t) { return gap(th, t); },
        .lipStart = 0.005,
        .lipEnd = 0.005,
      });
      // the beak: long, curved down, stitched along the top
      Vec3 p, n;
      head.surf(head.m("nose"), FRONT, p, n);
      const Vec3 base(0, f.nose.y - 0.004 * U, p.z - 0.004 * U);
      const auto at = [&](double k) { return base.clone().add(Vec3(0, -(0.01 * k + 0.07 * k * k) * U, (0.165 * k - 0.02 * k * k) * U)); };
      const auto ry = [&](double k) { return (0.034 * pow(1 - k, 0.75) + 0.0035) * U; };
      const auto rx = [&](double k) { return (0.03 * pow(1 - k, 0.85) + 0.003) * U; };
      constexpr int N = 12;
      List<Vec3> path, along;
      for (int i = 0; i <= N; i++) path.push_back(at(double(i) / N));
      sweep(c.m("main"), path, [&](double k) { return Girth(ry(k), rx(k)); }, hd, {.cols = 14, .caps = true, .up = Vec3(0, 1, 0)});
      const auto top = [&](double k, double lift = 0.0006) { return at(k).add(Vec3(0, ry(k) + lift * U, 0)); };
      for (int i = 1; i <= N; i++) along.push_back(top(double(i) / N));
      sweep(c.m("ink"), along, 0.0012 * U, hd, {.cols = 3});
      for (int i = 2; i < N; i++) {
        // cross stitches
        const double k = (i + 0.5) / N, w = rx(k) * 0.42;
        const Vec3 q = top(k, 0.0008);
        sweep(c.m("ink"), {q.clone().add(Vec3(-w, -w * 0.25, 0)), q, q.clone().add(Vec3(w, -w * 0.25, 0))}, 0.001 * U, hd, {.cols = 3});
      }
      for (const double s : {1, -1}) {
        // rivets round the root of the beak, and air holes down each side
        for (const double ang : {-50, 0, 50}) {
          constexpr double k = 0.07;
          const Vec3 q = at(k).add(Vec3(s * cos(ang * DEG) * rx(k), sin(ang * DEG) * ry(k), 0));
          stud(c.m("rim"), q, Vec3(s * cos(ang * DEG), sin(ang * DEG), 0.2).normalize(), 0.0034 * U, hd);
        }
        for (const double k : {0.36, 0.46, 0.56}) {
          const Vec3 q = at(k).add(Vec3(s * rx(k) * 0.97, -ry(k) * 0.2, 0));
          stud(c.m("ink"), q, Vec3(s, -0.2, 0.1).normalize(), 0.003 * U, hd, 0.0008 * U);
        }
      }
      // round glass eyes in brass rims, on short leather cups
      const glasses::Fit ft = fit(c, {.wrap = 10, .tilt = 4, .out = 0.007});
      const double R = 0.0205 * U;
      for (const double s : {1, -1}) {
        const Mat4 m = ft.M(s);
        const auto P = [&](double r, double y) { return V2{r * R, y * U}; };
        lathe(c.m("main"), {P(1.2, -0.016), P(1.24, -0.004), P(1.14, 0.001)}, m, hd, {.cols = 18});
        lathe(c.m("rim"), {P(0.84, 0.0005), P(1.16, 0), P(1.2, 0.004), P(1.08, 0.0068), P(0.86, 0.0055)}, m, hd, {.cols = 18});
        const bool broken = c.torn() && s < 0;
        if (!broken) lathe(c.m("lens"), {P(0, 0.0012), P(0.6, 0.0014), P(0.88, 0.0022), P(0.6, 0.0042), P(0, 0.0048)}, m, hd, {.cols = 18});
        if (c.ragged() && s > 0) {
          // a cracked lens
          const auto q = [&](double u, double v) { return ft.P(s, u * R, v * R, 0.0056 * U); };
          sweep(c.m("ink"), {q(-0.7, 0.5), q(-0.1, 0.1), q(0.15, -0.3), q(0.6, -0.6)}, 0.0009 * U, hd, {.cols = 3});
          sweep(c.m("ink"), {q(-0.1, 0.1), q(0.5, 0.45)}, 0.0008 * U, hd, {.cols = 3});
        }
      }
      // straps: round the back of the head, and over the crown when no hat is in the way
      const Fit over = headTie(c, "strap", tEye + 0.01, FRONT + W - 0.06, FRONT + TAU - W + 0.06, 0.03);
      const Pt bk = onHead(c, tEye + 0.01, BACK, 0);
      boots::buckle(c.m("rim"), bk.p.clone().addScaledVector(bk.n, over(BACK, tEye + 0.01) + 0.004), bk.n, Vec3(1, 0, 0), 0.009 * hs, 0.011 * hs, hd, 0.0016);
      if (!c.has("hat")) {
        // (tight over the hair, which it presses down on the top)
        List<Vec3> pts;
        for (int i = 0; i <= 24; i++) {
          const bool behind = i > 12;
          const double k = behind ? (i - 12) / 12.0 : i / 12.0, th = behind ? BACK : FRONT, t = behind ? lerp(0.999, tEye + 0.03, k) : lerp(tBrow + 0.07, 0.999, k);
          const double hair = overHair(c, t, th, 0.2);
          const Pt o = onHead(c, t, th, 0);
          pts.push_back(o.p.clone().addScaledVector(o.n, max(i ? 0 : 0.0075 * U, min(hair, lerp(hair, 0.007 * hs, 0.75 * smoothstep(0.7, 0.95, t))) + 0.0025)));
        }
        for (int k = 0; k < 2; k++) for (int i = 1; i < 24; i++) pts[i].multiplyScalar(0.5).addScaledVector(pts[i - 1], 0.25).addScaledVector(pts[i + 1], 0.25);
        sweep(c.m("strap"), pts, Girth(0.0075 * hs, 0.002 * hs), hd, {.cols = 6, .up = Vec3(1, 0, 0)});
      }
      if (c.torn()) for (const double k : {0.62, 0.7, 0.78}) sweep(c.m("ink"), {at(k).add(Vec3(rx(k) * 0.5, ry(k) * 0.95, 0)), at(k + 0.06).add(Vec3(rx(k) * 1.02, -ry(k) * 0.1, 0))}, 0.0012 * U, hd, {.cols = 3});
    },
  });

  registerPart({
    .id = "veil",
    .slot = "mask",
    .filed = filed("ancient medieval-machine mideast southasia"),
    .label = "Face veil",
    .tags = {"drape"},
    .channels = {{"main", {.label = "Cloth", .color = "#7a2f2a"}}, {"trim", {.label = "Border & ties", .color = "#c9a94e"}}, {"beads", {.label = "Coins", .color = "#c9b37a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Tube& head = c.t.head;
      const Skin& hd = c.rigid(Head);
      const double U = c.d.hh / 0.235;
      const double tNose = lerp(head.m("nose"), head.m("eyes"), 0.6), tBand = earTopT(c) + 0.03;
      constexpr double W = 84 * DEG;
      const auto ang = [](double th) { return abs(angDiff(th, FRONT)); };
      // the top edge crosses the bridge of the nose and climbs in front of each ear to the ties
      const Line top = [=](double th) { return lerp(tNose, tBand, pow(smoothstep(46 * DEG, W, ang(th)), 1.4)); };
      const Fit nose = faceGap(c, (c.wears("beard") ? 0.016 : 0.0062) * U, 2.6);
      const Fit gap = [=, tMouth = head.m("mouth")](double th, double t) {
        const double lips = 0.0045 * U * near(th, FRONT, 0.6) * exp(-pow((t - tMouth) / 0.07, 2));
        return nose(th, t) + lips;
      };
      constexpr double tHang = 0.15;
      const auto drop = [=, &c](double th) { return (0.03 + 0.085 * pow(near(th, FRONT, 1.15), 1.5)) * hs * (c.torn() ? 1 - 0.8 * near(th, FRONT - 0.95, 0.7) : 1) + (c.ragged() ? 0.014 * hs * noise1(th * 11 + 4) : 0); };
      // below the jaw the cloth leaves the face and hangs in a point
      const auto place = [=, head = &head](Vec3& p, double th, double t, double extra = 0) {
        if (t >= tHang) return;
        const double k = (tHang - t) / tHang;
        Vec3 q, n;
        head->surf(tHang, th, q, n);
        p.copy(q).addScaledVector(n, gap(th, tHang) + extra + 0.004 * hs * k);
        p.y -= drop(th) * k;
      };
      c.loft("main", "head", {
        .from = 0,
        .to = top,
        .rows = 18,
        .cols = 32,
        .theta = V2{FRONT - W, FRONT + W},
        .offset = [=](double, double th, double t) { return gap(th, t); },
        .lipEnd = 0.004,
        .warp = [=](Vec3& p, double, double th, double t) { place(p, th, t); },
      });
      c.loft("trim", "head", {.from = [=](double th) { return top(th) - 0.04; }, .to = top, .rows = 2, .cols = 32, .theta = V2{FRONT - W, FRONT + W}, .offset = [=](double, double th, double t) { return gap(th, t) + 0.0013; }});
      // ties round the back of the head, knotted
      const Fit over = headTie(c, "trim", tBand, FRONT + W - 0.05, FRONT + TAU - W + 0.05, 0.013);
      headKnot(c, "trim", tBand, over(BACK, tBand), 0.11);
      // the hem, with a row of small coins
      List<Vec3> hem;
      constexpr int M = 20;
      for (int i = 0; i <= M; i++) {
        Vec3 p;
        place(p, FRONT + lerp(-W, W, double(i) / M), 0, 0.0008);
        hem.push_back(p);
      }
      if (!c.ragged()) {
        sweep(c.m("trim"), hem, 0.0022 * hs, hd, {.cols = 4, .caps = true});
        for (int i = 3; i <= M - 3; i += 2) {
          const Vec3 nrm = Vec3(hem[i].x, 0, hem[i].z - c.d.headZ).normalize();
          ball(c.m("beads"), facing(hem[i].clone().add(Vec3(0, -0.0085 * hs, 0)).addScaledVector(nrm, 0.001), nrm, {0.0058 * hs, 0.0058 * hs, 0.0014 * hs}), hd, {.rows = 3, .cols = 8});
        }
      }
      // folds running down from the nose and the cheeks
      List<Stroke> list;
      for (const double s : {1, -1}) {
        list.push_back({tNose - 0.05, tHang + 0.03, FRONT + s * 0.2, FRONT + s * 0.34});
        list.push_back({tNose - 0.02, tHang + 0.06, FRONT + s * 0.62, FRONT + s * 0.56});
        list.push_back({tBand - 0.1, tHang + 0.1, FRONT + s * 1.08, FRONT + s * 0.98});
      }
      strokes(c, "ink", "head", [&](double th, double t) { return gap(th, t) + 0.0007; }, list, {.width = 0.0022});
    },
  });

  registerPart({
    .id = "domino",
    .slot = "mask",
    .filed = filed("renaissance sail europe"),
    .label = "Domino mask",
    .channels = {
      {"main", {.label = "Mask", .color = "#1e1b26", .kind = "leather"}},
      {"trim", {.label = "Edging", .color = "#c9a94e", .kind = "metal"}},
      {"ribbon", {.label = "Ribbon", .color = "#5a1f28"}},
      {"gem", {.label = "Gem", .color = "#b8323a", .kind = "glass"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& head = c.t.head;
      const Skin& hd = c.rigid(Head);
      const body::FaceInfo f = faceInfo(c);
      const double U = c.d.hh / 0.235;
      const double tEye = head.tOf(f.eyeL.y), de = FRONT - thetaAtX(c, tEye, f.eyeL.x);
      const double W = min(78 * DEG, de * 2.3);
      const Fit gap = faceGap(c, 0.0042 * U, 1.7);
      const auto ang = [](double th) { return abs(angDiff(th, FRONT)); };
      // almond eye holes
      const double hw = max(0.2, de * 0.56);
      constexpr double H = 0.034;
      const auto hole = [=](double th) {
        const double x = (ang(th) - de) / hw;
        return x * x < 1 ? H * sqrt(1 - x * x) : 0;
      };
      // the outline: swept up to a point beyond each eye, notched over the nose, chipped when it has been through a fight
      const auto up = [=](double th) { return pow(smoothstep(0.5 * W, W, ang(th)), 1.5); };
      const Line top = [=, &c](double th) { return tEye + 0.105 - 0.03 * up(th) - (c.torn() ? 0.05 * near(th, FRONT + 0.5 * W, 0.16) : 0); };
      const Line bottom = [=](double th) { return tEye - 0.082 + 0.05 * near(th, FRONT, 0.2) + 0.13 * up(th); };
      LoftOpts o{.rows = 5, .cols = 44, .theta = V2{FRONT - W, FRONT + W}, .offset = [=](double, double th, double t) { return gap(th, t); }, .lipStart = 0.003, .lipEnd = 0.003};
      o.from = [=](double th) { return tEye + hole(th); };
      o.to = top;
      c.loft("main", "head", o);
      o.from = bottom;
      o.to = [=](double th) { return tEye - hole(th); };
      c.loft("main", "head", o);
      const Fit off = [=](double th, double t) { return gap(th, t) + 0.0006; };
      piping(c, "trim", "head", [&](double k) { return V2{top(FRONT + lerp(-W, W, k)), FRONT + lerp(-W, W, k)}; }, off, 0.0017 * U, 30, 4);
      piping(c, "trim", "head", [&](double k) { return V2{bottom(FRONT + lerp(-W, W, k)), FRONT + lerp(-W, W, k)}; }, off, 0.0017 * U, 30, 4);
      for (const double s : {1, -1}) piping(c, "trim", "head", [&](double k) { return V2{tEye + H * sin(TAU * k), FRONT + s * (de + hw * cos(TAU * k))}; }, off, 0.0014 * U, 20, 4);
      // a ribbon tied behind the head
      const double tR = tEye + 0.045;
      const Fit over = headTie(c, "ribbon", tR, FRONT + W - 0.05, FRONT + TAU - W + 0.05, 0.016);
      headKnot(c, "ribbon", tR, over(BACK, tR), c.ragged() ? 0.05 : 0.09);
      // a jewel between the brows
      const Pt g = onHead(c, tEye + 0.08, FRONT, 0);
      const Vec3 gp = g.p.clone().addScaledVector(g.n, gap(FRONT, tEye + 0.08) + 0.001), upv(0, 1, 0);
      lathe(c.m("trim"), {{0, 0}, {1.3, 0}, {1.34, 0.5}, {1.0, 0.85}, {0, 0.6}}, stand(gp, g.n, {0.0052 * U, 0.003 * U, 0.007 * U}, upv), hd, {.cols = 10});
      if (!c.ragged()) ball(c.m("gem"), stand(gp.clone().addScaledVector(g.n, 0.002 * U), g.n, {0.0046 * U, 0.004 * U, 0.0064 * U}, upv), hd, {.rows = 4, .cols = 8});
      if (c.torn()) strokes(c, "ink", "head", [&](double th, double t) { return gap(th, t) + 0.001; }, {{tEye + 0.1, tEye + 0.045, FRONT + 0.5 * W, FRONT + 0.42 * W}, {tEye + 0.07, tEye + 0.05, FRONT + 0.46 * W, FRONT + 0.62 * W}}, {.width = 0.0016});
    },
  });
}

// ---- shoulders -------------------------------------------------------------------------

Skin sideSkin(Side side, double arm = 0.6) {
  const Str pre = leftRight(side);
  return mixSkin({{boneOf(pre + "Deltoid"), arm}, {boneOf(pre + "Shoulder"), 1 - arm}});
}

/** A strap across the chest and one across the back, joining a pair of shoulder pieces. */
void crossStraps(Ctx& c, const Str& channel, const Str& metal, double y) {
  const double gap = topGap(c) + 0.003;
  for (const auto& [a0, a1] : {V2{24, 156}, V2{204, 336}}) {
    List<Pt> pts;
    for (int i = 0; i <= 12; i++) pts.push_back(onTorso(c, lerp(a0, a1, i / 12.0) * DEG, y - 0.012 * sin((PI * i) / 12), gap));
    ribbon(c.m(channel), pts, 0.011, 0.0034, c.rigid(Chest));
    if (a0 < 180) {
      const Pt& b = pts[8];
      boots::buckle(c.m(metal), b.p.clone().addScaledVector(b.n, 0.004), b.n, pts[9].p.clone().sub(pts[7].p).normalize(), 0.011, 0.014, c.rigid(Chest), 0.002);
    }
  }
}

void onTheShoulders() {
  registerPart({
    .id = "pauldrons",
    .slot = "shoulders",
    .filed = filed("ancient | medieval renaissance europe"),
    .label = "Pauldrons",
    .channels = {{"main", {.label = "Plate", .color = "#8b9299", .kind = "metal"}}, {"trim", {.label = "Edges & rivets", .color = "#a8873f", .kind = "metal"}}, {"strap", {.label = "Straps", .color = "#3b2b1f", .kind = "leather"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const Tube& arm = c.t.armL;
      const double A = armGapH(c) + 0.012, r = arm.ring(arm.m("shoulder")).r[2], R = r + A + 0.014;
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const Skin mix = sideSkin(side);
        // the cop: a broad dome with a keel over the top and a rolled edge
        const Mat4 m = xf({sgn * (d.shX + 0.004), d.shoulderY + 0.014, 0}, {0, 0, -sgn * 0.3}, {R * 1.2, R * 1.0, R * 1.3});
        const auto cop = [](Vec3& q) {
          if (q.y < 0) q.y *= 0.35;
          q.y += 0.13 * max(0, 1 - abs(q.x) * 3.2) * max(0, q.y);
        };
        ball(c.m("main"), m, mix, {.rows = 10, .cols = 18, .warp = cop});
        List<Vec3> rim;
        for (int i = 0; i < 20; i++) rim.push_back(Vec3(cos((i / 20.0) * TAU) * 1.01, 0.02, sin((i / 20.0) * TAU) * 1.01).applyMatrix4(m));
        sweep(c.m("trim"), rim, 0.0048, mix, {.closed = true, .cols = 5});
        for (const double a : {-55, 0, 55}) {
          Vec3 q = Vec3(sgn * 0.5, 0.62, sin(a * DEG) * 0.72).normalize();
          const Vec3 nrm = q.clone().applyAxisAngle(Vec3(0, 0, 1), -sgn * 0.3);
          cop(q);
          stud(c.m("trim"), q.applyMatrix4(m), nrm, 0.0055, mix, 0.0035);
        }
        // lames down the upper arm, each under the last; a torn set has lost the lower ones on one side
        const int count = c.torn() && sgn < 0 ? 1 : 3;
        for (int i = 0; i < count; i++) {
          const double f0 = 0.026 + 0.04 * i, base = A + 0.008 - 0.0035 * i;
          const V2 th{-52 * DEG, 232 * DEG};
          c.loft("main", tube, {.from = arm.m("shoulder", f0), .to = arm.m("shoulder", f0 + 0.062), .cols = 16, .steps = 4, .theta = th, .offset = [=](double k) { return base + 0.008 * k * k; }, .lipStart = 0.006, .lipEnd = 0.007});
          c.loft("trim", tube, {.from = arm.m("shoulder", f0 + 0.052), .to = arm.m("shoulder", f0 + 0.063), .cols = 16, .steps = 2, .theta = th, .offset = [=](double k) { return base + 0.008 * pow(lerp(0.84, 1, k), 2) + 0.002; }});
          rivets(c, "trim", tube, arm.m("shoulder", f0 + 0.03), {20 * DEG, 160 * DEG}, base + 0.004, 0.004);
        }
        // a strap round the arm holds the lowest lame
        if (count > 1) strap(c, "strap", tube, arm.m("shoulder", 0.115), arm.m("shoulder", 0.133), A - 0.006, 0.003);
        if (c.ragged()) strokes(c, "ink", tube, A + 0.016, {{arm.m("shoulder", 0.035), arm.m("shoulder", 0.07), 60 * DEG, 100 * DEG}, {arm.m("shoulder", 0.04), arm.m("shoulder", 0.065), 80 * DEG, 125 * DEG}}, {.width = 0.002});
      });
      crossStraps(c, "strap", "trim", d.shoulderY - 0.05);
    },
  });

  registerPart({
    .id = "mantle",
    .slot = "shoulders",
    .filed = filed("prehistoric ancient | medieval norse steppe"),
    .label = "Fur mantle",
    .channels = {
      {"fur", {.label = "Fur", .color = "#6b5a48", .kind = "fur"}},
      {"hide", {.label = "Hide & cord", .color = "#3a2a1e", .kind = "leather"}},
      {"clasp", {.label = "Clasp", .color = "#b5ad98", .kind = "metal"}},
      {"claw", {.label = "Claws", .color = "#e0d6bd", .kind = "plastic"}},
    },
    .build = [](Ctx& c) {
      // a pelt laid round the neck, deep over the chest and the shoulder blades and out over the point of each shoulder,
      // in one piece (a torn one has lost what lay over the right)
      const double gap = topGap(c) + 0.007;
      const Drape dr = drape(c, gap, max(gap, armGapH(c) + 0.005), 0.098);
      const auto reach = [shag = c.ragged() ? 0.02 : 0.012, torn = c.torn()](double phi) {
        const double side = abs(cos(phi));
        return 0.19 + 0.012 * side + 0.022 * near(phi, FRONT, 0.8) + 0.01 * near(phi, BACK, 1) + shag * noise1(phi * 13 + 1) - (torn ? 0.085 * near(phi, PI + 0.25, 0.75) : 0);
      };
      const auto pile = [](double phi, double k) { return (0.017 + 0.007 * noise1(phi * 8 + k * 5)) * pow(max(0, sin(PI * min(1, k * 0.86 + 0.1))), 0.5); };
      drapeSheet(c, "fur", dr, [] { return 0; }, reach, pile, {.rows = 13, .cols = 72, .lip = 0.012});
      drapeSheet(c, "hide", dr, [=](double phi) { return reach(phi) - 0.03; }, [=](double phi) { return reach(phi) + 0.006; }, [] { return 0.001; }, {.rows = 2, .cols = 72, .lip = 0});
      // clasped at the throat with a ring, two cord ends and a claw on each
      const Pt at{dr.at(FRONT, reach(FRONT) - 0.034, 0.013), dr.normal(FRONT, reach(FRONT) - 0.034)};
      const Skin& ch = c.rigid(Chest);
      List<Vec3> ring;
      const Mat4 fm = facing(at.p, at.n, 1);
      for (int i = 0; i < 12; i++) ring.push_back(Vec3(cos((i / 12.0) * TAU) * 0.017, sin((i / 12.0) * TAU) * 0.017, 0).applyMatrix4(fm));
      sweep(c.m("clasp"), ring, 0.0042, ch, {.closed = true, .cols = 5});
      sweep(c.m("clasp"), {Vec3(-0.02, 0.004, 0.002).applyMatrix4(fm), Vec3(0.022, -0.004, 0.006).applyMatrix4(fm)}, 0.0028, ch, {.cols = 4, .caps = true});
      for (const auto& [s, len] : {V2{-1, 0.075}, V2{1, 0.055}}) {
        if (c.ragged() && s > 0) continue;
        const Vec3 a = at.p.clone().add(Vec3(s * 0.012, -0.014, 0)), b = a.clone().add(Vec3(s * 0.018, -len, 0.004));
        sweep(c.m("hide"), {a, a.clone().lerp(b, 0.5).add(Vec3(0, 0, 0.005)), b}, 0.0026, ch, {.cols = 4});
        sweep(c.m("claw"), {b.clone().add(Vec3(0, 0.004, 0)), b.clone().add(Vec3(s * 0.004, -0.014, 0.002)), b.clone().add(Vec3(s * 0.012, -0.028, -0.002))}, [](double f) { return 0.005 * (1 - 0.85 * f); }, ch, {.cols = 6, .caps = true});
      }
    },
  });

  registerPart({
    .id = "epaulettes",
    .slot = "shoulders",
    .filed = filed("sail steam europe"),
    .label = "Epaulettes",
    .channels = {
      {"main", {.label = "Lace", .color = "#c9a94e", .kind = "metal"}},
      {"board", {.label = "Strap", .color = "#7a1f2a"}},
      {"fringe", {.label = "Fringe", .color = "#d9bf62"}},
      {"button", {.label = "Buttons", .color = "#e0cf8a", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const Tube& arm = c.t.armL;
      const double AL = arm.length;
      const double g = armGapH(c) + 0.002;
      constexpr double UP = 90 * DEG;
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double t0 = arm.m("shoulder", -0.055), tE = arm.m("shoulder", 0.006);
        constexpr double hw = 0.4;
        // the strap lies along the top of the shoulder, buttoned by the collar
        patch(c, "board", tube, t0, tE, UP - hw, UP + hw, g, 0.0042, 4);
        const Pt b = on(tube, t0 + 0.013 / AL, UP, g + 0.0045);
        stud(c.m("button"), b.p, b.n, 0.0065, skinAt(tube, t0), 0.004);
        // a torn one has lost everything but the strap
        if (c.torn() && sgn < 0) return;
        patch(c, "main", tube, t0 + 0.026 / AL, tE, UP - hw * 0.5, UP + hw * 0.5, g + 0.0042, 0.0022, 3);
        // the crescent at the point of the shoulder, with a rolled edge and the fringe hanging from it
        constexpr double w = 0.86;
        patch(c, "main", tube, tE - 0.014 / AL, tE + 0.03 / AL, UP - w, UP + w, g + 0.002, 0.0085, 5);
        const auto edge = [&](double f) { return V2{tE + (0.031 - 0.03 * pow(abs(2 * f - 1), 4)) / AL, UP + lerp(-w - 0.03, w + 0.03, f)}; };
        piping(c, "main", tube, edge, g + 0.0075, 0.0056, 12, 6);
        constexpr int n = 12;
        for (int j = 0; j < n; j++) {
          if (c.ragged() && (j == 2 || j == 7 || j == 8)) continue;
          const V2 root = edge((j + 0.5) / n);
          const double len = (0.04 + 0.005 * cos(j * 2.4)) / AL;
          piping(c, "fringe", tube, [&](double f) { return V2{root[0] + 0.004 / AL + len * f, root[1] + 0.16 * (root[1] - UP) * f}; }, g + 0.004, [](double f) { return 0.0044 * (1 - 0.2 * f); }, 3, 5);
        }
      });
    },
  });
}

// ---- hip -------------------------------------------------------------------------------

/** Bottle outlines, as [radius, height] from the bottom up to the lip; the last entry is where the cork sits. */
const List<List<V2>> FLASKS = [] {
  List<List<V2>> all{
    {{0, -0.026}, {0.017, -0.024}, {0.025, -0.01}, {0.024, 0.005}, {0.013, 0.019}, {0.0085, 0.025}, {0.0085, 0.039}, {0.011, 0.041}, {0.011, 0.044}},
    {{0, -0.027}, {0.022, -0.027}, {0.0245, -0.021}, {0.0095, 0.019}, {0.008, 0.038}, {0.0105, 0.04}, {0.0105, 0.043}},
    {{0, -0.03}, {0.0115, -0.028}, {0.0135, -0.02}, {0.0135, 0.028}, {0.015, 0.03}, {0.015, 0.033}},
  };
  for (List<V2>& flask : all) for (auto& [r, y] : flask) r *= 1.22, y *= 1.22;
  return all;
}();

/** A steel ring that stands out of a leather frog and is open to the outside: what a haft hangs in by its head, or by its grip. */
void openRing(Ctx& c, const Str& channel, const Vec3& at, const Vec3& side, const Vec3& out, double r, const Skin& skin) {
  List<Vec3> ring;
  for (int i = 0; i <= 10; i++) {
    const double a = (0.31 + (i / 10.0) * 0.88) * TAU;
    ring.push_back(at.clone().addScaledVector(side, cos(a) * r).addScaledVector(out, sin(a) * r * 1.15));
  }
  sweep(c.m(channel), ring, 0.0026, skin, {.cols = 5, .caps = true});
}
/** How big a hand's things are made for this body (`drawProp`). */
double handed(const Ctx& c) { return c.d.handLen / (0.172 * 1.27); }

void onTheHip() {
  registerPart({
    .id = "scabbard",
    .slot = "hip",
    .filed = filed("ancient medieval-steam"),
    .label = "Sword & scabbard",
    .keeps = {{"hipL", "sword"}},
    .channels = {
      {"strap", {.label = "Belt & hangers", .color = "#3b2b1f", .kind = "leather"}},
      {"scabbard", {.label = "Scabbard", .color = "#5a2e22", .kind = "leather"}},
      {"metal", {.label = "Fittings & hilt", .color = "#b5ad98", .kind = "metal"}},
      {"grip", {.label = "Grip", .color = "#241c18", .kind = "leather"}},
    },
    .build = [](Ctx& c) {
      const BeltAt at = hipHang(c, "strap", 0, 0.04);
      const double s = clamp(c.d.hipY / 0.93, 0.78, 1.25);
      // forward of the left hip, where the other hand reaches the hilt and the arm on this side hangs clear of it, and raked back so the point clears the heel
      const Pt top = hung(c, at, 20 * DEG, -0.06, 0.024);
      const Vec3 dir = Vec3(0.1, -0.84, -0.53).normalize(), out = Vec3(1, 0.05, 0.1).normalize();
      // all of it on the bone a hand tilts it by, as the sword's carry point is: it hangs with the hips, and a scabbard that swung with the thigh would leave its sword behind
      const Skin& sk = c.rigid(LeftHipGear);
      const Sheathed h = sheathed(c, "scabbard", "metal", "grip", {.top = top.p, .dir = dir, .out = out, .len = 0.6 * s, .w = 0.026, .grip = 0.1, .guard = 0.075, .skin = sk, .empty = c.torn(), .noChape = c.ragged(), .keep = "hipL", .bone = LeftHipGear});
      // two hangers from the belt, one to the mouth and one to the band
      const Pt a = hanger(c, "strap", at, 40 * DEG);
      const Pt b = hanger(c, "strap", at, -14 * DEG);
      const Skin& hips = c.rigid(Hips);
      const auto half = [&](const Vec3&, double f) { return f < 0.5 ? hips : sk; };
      dropStrap(c, "strap", a.p, h.mouth, out, half);
      if (!c.torn()) dropStrap(c, "strap", b.p, h.band, out, half);
      // the back hanger has snapped
      else dropStrap(c, "strap", b.p, b.p.clone().add(Vec3(0.004, -0.07, -0.01)), b.n, hips);
    },
  });

  registerPart({
    .id = "dagger",
    .slot = "hip",
    .filed = filed("ancient medieval-sail"),
    .label = "Dagger",
    .keeps = {{"hipR", "dagger"}},
    .channels = {
      {"strap", {.label = "Belt & frog", .color = "#3b2b1f", .kind = "leather"}},
      {"sheath", {.label = "Sheath", .color = "#4a3524", .kind = "leather"}},
      {"metal", {.label = "Fittings & hilt", .color = "#b08d45", .kind = "metal"}},
      {"grip", {.label = "Grip", .color = "#1f1a17", .kind = "leather"}},
    },
    .build = [](Ctx& c) {
      constexpr double right = PI;
      const BeltAt at = hipHang(c, "strap", right, 0.02);
      // on the right hip, handle forward
      constexpr double th = right - 52 * DEG;
      const Pt top = hung(c, at, th, -0.03, 0.016);
      const Vec3 dir = Vec3(-0.08, -0.9, -0.42).normalize(), out = top.n.clone().setY(0).normalize();
      const Skin& sk = c.rigid(Hips);
      const Sheathed h = sheathed(c, "sheath", "metal", "grip", {.top = top.p, .dir = dir, .out = out, .len = 0.23, .w = 0.019, .grip = 0.075, .guard = 0.04, .skin = sk, .empty = c.torn(), .noChape = c.ragged(), .keep = "hipR"});
      const Pt a = hanger(c, "strap", at, th + 0.02, 0.012);
      dropStrap(c, "strap", a.p, h.mouth, out, sk, 0.011);
      // a frog round the sheath
      sweep(c.m("strap"), {h.band.clone().addScaledVector(h.wide, -0.017), h.band.clone().addScaledVector(out, 0.003), h.band.clone().addScaledVector(h.wide, 0.017)}, Girth(0.009, 0.002), sk, {.cols = 4, .up = dir});
    },
  });

  registerPart({
    .id = "daggers",
    .slot = "hip",
    .filed = filed("ancient medieval-sail fantasy"),
    .label = "Two daggers",
    .keeps = {{"hipL", "dagger"}, {"hipR", "dagger"}},
    .channels = {
      {"strap", {.label = "Belt & frogs", .color = "#33261c", .kind = "leather"}},
      {"sheath", {.label = "Sheaths", .color = "#4a2a26", .kind = "leather"}},
      {"metal", {.label = "Fittings & hilts", .color = "#a9adb2", .kind = "metal"}},
      {"grip", {.label = "Grips", .color = "#1f1a17", .kind = "leather"}},
    },
    .build = [](Ctx& c) {
      const BeltAt at = hipHang(c, "strap", PI / 2, 0.012);
      const Skin& sk = c.rigid(Hips);
      // one to a hip, each hung for the hand of its own side as the single one is
      for (const double s : {-1.0, 1.0}) {
        const bool right = s < 0;
        const double th = right ? PI - 52 * DEG : 52 * DEG;
        const Pt top = hung(c, at, th, -0.03, 0.016);
        const Vec3 dir = Vec3(0.08 * s, -0.9, -0.42).normalize(), out = top.n.clone().setY(0).normalize();
        // (a torn pair has lost the one of the left hand)
        const Sheathed h = sheathed(c, "sheath", "metal", "grip", {.top = top.p, .dir = dir, .out = out, .len = 0.23, .w = 0.019, .grip = 0.075, .guard = 0.04, .skin = sk, .empty = c.torn() && !right, .noChape = c.ragged() && right, .keep = right ? "hipR" : "hipL", .left = !right});
        const Pt a = hanger(c, "strap", at, th - 0.02 * s, 0.012);
        dropStrap(c, "strap", a.p, h.mouth, out, sk, 0.011);
        sweep(c.m("strap"), {h.band.clone().addScaledVector(h.wide, -0.017), h.band.clone().addScaledVector(out, 0.003), h.band.clone().addScaledVector(h.wide, 0.017)}, Girth(0.009, 0.002), sk, {.cols = 4, .up = dir});
      }
    },
  });

  registerPart({
    .id = "hatchet",
    .slot = "hip",
    .filed = filed("ancient medieval-sail wasteland"),
    .label = "Axe in a belt ring",
    .keeps = {{"hipR", "axe"}},
    .channels = {
      {"strap", {.label = "Belt & frog", .color = "#3b2b1f", .kind = "leather"}},
      {"ring", {.label = "Ring", .color = "#8f9296", .kind = "metal"}},
      {"handle", {.label = "Haft", .color = "#8a6238", .kind = "plastic"}},
      {"head", {.label = "Head", .color = "#565b61", .kind = "metal"}},
      {"edge", {.label = "Edge", .color = "#c9d0d4", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const BeltAt at = hipHang(c, "strap", PI, 0.02);
      constexpr double th = 222 * DEG;
      const Skin &held = c.rigid(Hips), &sk = c.rigid(RightHipGear);
      // behind the hip, where a swinging arm passes clear of it: a frog on the belt with a ring standing out of it, the axe in it by its head
      const Pt a = hanger(c, "strap", at, th, 0.017);
      const Vec3 out = a.n.clone().setY(0).normalize(), side = Vec3().crossVectors(Y, out);
      const Vec3 top = hung(c, at, th, -0.032, 0.03).p;
      const Vec3 lug = top.clone().addScaledVector(out, -0.017);
      dropStrap(c, "strap", a.p, lug, out, held, 0.017);
      openRing(c, "ring", top, side, out, 0.0165, held);
      const Vec3 z = side.clone().multiplyScalar(side.z > 0 ? 1 : -1);
      if (c.torn()) {
        c.keep("hipR", {.bone = RightHipGear, .at = top.clone().add(Vec3(0, -0.187, 0)), .y = Y, .z = z, .pull = {0, 0.012, 0}});
        return;
      }
      // it hangs plumb but for what the hip under it pushes it out; its edge to the front, as a fist that lies on it from outside has it
      const double lean = max(0, atan2(hung(c, at, th, -0.2, 0.016).p.sub(top).dot(out), 0.154));
      const Vec3 up = Vec3(0, cos(lean), 0).addScaledVector(out, -sin(lean));
      const double off = Vec3().crossVectors(up, z).dot(out) > 0 ? 1 : -1;
      // taken some way up its haft, which is as low as a short arm gets
      constexpr double choke = 0.13;
      c.keep("hipR", {.bone = RightHipGear, .at = top.clone().addScaledVector(up, choke - 0.272), .y = up, .z = z, .pull = {0.05 * off, 0.02, 0}}, [&](const Mat4& m) {
        props::drawProp("hatchet", m.clone().multiply(Mat4().makeTranslation(0, -choke, 0)), sk, [&](const Str& ch) -> Sink& { return c.m(ch); }, {.hand = handed(c), .worn = c.ragged() ? 2 : 1});
      });
    },
  });

  registerPart({
    .id = "mace",
    .slot = "hip",
    .filed = filed("ancient medieval renaissance"),
    .label = "Mace at the hip",
    .keeps = {{"hipL", "mace"}},
    .channels = {
      {"strap", {.label = "Belt & hanger", .color = "#3b2b1f", .kind = "leather"}},
      {"ring", {.label = "Ring", .color = "#9a9da3", .kind = "metal"}},
      {"handle", {.label = "Haft", .color = "#5e4027", .kind = "plastic"}},
      {"head", {.label = "Head", .color = "#565b61", .kind = "metal"}},
      {"trim", {.label = "Bands", .color = "#9aa1a6", .kind = "metal"}},
      {"grip", {.label = "Grip", .color = "#3f2c20", .kind = "leather"}},
    },
    .build = [](Ctx& c) {
      const BeltAt at = hipHang(c, "strap", 0, 0.03);
      const Skin &hips = c.rigid(Hips), &sk = c.rigid(LeftHipGear);
      // head down at the left hip, where a sword would be and drawn as one: its grip stands in a ring that is open to the outside
      const Pt top = hung(c, at, 22 * DEG, -0.06, 0.034);
      Vec3 dir = Vec3(0.13, -0.9, -0.4).normalize();
      const Vec3 out = Vec3(1, 0.05, 0.1).normalize();
      // (and further out over a hip that is wider below)
      double wider = 0;
      for (const double down : {0.1, 0.18, 0.28}) {
        const Vec3 p = top.p.clone().addScaledVector(dir, down);
        const double a = atan2(p.z, p.x);
        const Vec3 q = hung(c, at, a, p.y - at(a, 0, 0).p.y, 0.02).p;
        wider = max(wider, (hyp(q.x, q.z) - hyp(p.x, p.z)) / down);
      }
      dir.setX(dir.x + wider).normalize();
      const Vec3 wide = Vec3().crossVectors(dir, out).normalize(), flat = Vec3().crossVectors(wide, dir).normalize();
      openRing(c, "ring", top.p, wide, flat, 0.0185, sk);
      const auto half = [&](const Vec3&, double f) { return f < 0.5 ? hips : sk; };
      for (const V2& way : {V2{40, -1}, V2{4, 1}}) {
        const Pt a = hanger(c, "strap", at, way[0] * DEG);
        dropStrap(c, "strap", a.p, top.p.clone().addScaledVector(wide, 0.0185 * way[1] * (wide.z > 0 ? -1 : 1)).addScaledVector(flat, -0.006), out, half);
      }
      const auto drawn = [&](const Mat4& m) { props::drawProp("mace", m, sk, [&](const Str& ch) -> Sink& { return c.m(ch); }, {.hand = handed(c), .worn = c.ragged() ? 2 : 1}); };
      c.keep("hipL", {.bone = LeftHipGear, .at = top.p.clone().addScaledVector(dir, -0.082), .y = dir, .z = wide, .pull = {0.05 * sign(Vec3().crossVectors(dir, wide).dot(out)), -0.05, 0}}, c.torn() ? Fn<void(const Mat4&)>() : Fn<void(const Mat4&)>(drawn));
    },
  });

  registerPart({
    .id = "pouches",
    .slot = "hip",
    .filed = filed("prehistoric medieval-steam wasteland"),
    .label = "Purse & satchel",
    .keeps = {{"pouchR", ITEM}},
    .channels = {
      {"strap", {.label = "Belt & loops", .color = "#3b2b1f", .kind = "leather"}},
      {"pouch", {.label = "Satchel", .color = "#6b5335", .kind = "leather"}},
      {"flap", {.label = "Flap", .color = "#4a3524", .kind = "leather"}},
      {"purse", {.label = "Coin purse", .color = "#7a2f2a"}},
      {"metal", {.label = "Clasp & coins", .color = "#c9b37a", .kind = "metal"}},
      {"cord", {.label = "Drawstring", .color = "#d9c7a0"}},
    },
    .build = [](Ctx& c) {
      constexpr double right = PI;
      const BeltAt at = hipHang(c, "strap", right, 0.025);
      // a satchel behind the right hip
      constexpr double ts = right + 22 * DEG;
      for (const double da : {-0.11, 0.11}) hanger(c, "strap", at, ts + da, 0.008);
      const Pt a = hung(c, at, ts, -0.062, 0.002);
      pouch(c, "pouch", "flap", "metal", a, Y, 0.092, 0.096, 0.036, hipSkin(c, a.p));
      beltPouch(c, a, 0.096, 0.036);
      // and a purse on its drawstring in front of it: gone, when a cutpurse has been by
      constexpr double tp = right - 58 * DEG;
      const Pt hook = hanger(c, "strap", at, tp, 0.006);
      const Skin& hips = c.rigid(RightBelt);
      const auto cord = belted(c, RightBelt, hook.p.y);
      const Pt p = hung(c, at, tp, -0.105, 0.022);
      const Vec3 neck = p.p.clone().add(Vec3(0, 0.03, 0));
      for (const double s : {1, -1}) {
        const Vec3 from = hook.p.clone().add(Vec3(0, 0.006, 0)).addScaledVector(hook.n, 0.002);
        const Vec3 to = c.torn() ? from.clone().add(Vec3(s * 0.006, -0.03 - 0.012 * s, 0.004)) : neck.clone().add(Vec3(s * 0.006, 0, 0));
        sweep(c.m("cord"), {from, from.clone().lerp(to, 0.5).addScaledVector(hook.n, 0.003 * s), to}, 0.0018, cord, {.cols = 4, .caps = true});
      }
      if (c.torn()) return;
      ball(c.m("purse"), Mat4().makeScale(0.03, 0.034, 0.027).setPosition(p.p), hips, {
        .rows = 7,
        .cols = 12,
        .warp = [](Vec3& q) {
          // drawn in at the neck, heavy at the bottom
          const double k = smoothstep(0.2, 1, q.y);
          q.x *= 1 - 0.62 * k + 0.05 * cos(atan2(q.z, q.x) * 6) * k;
          q.z *= 1 - 0.62 * k;
          if (q.y < 0) q.y *= 0.9;
        },
      });
      // the gathered top above the drawstring
      lathe(c.m("purse"), {{0.0105, 0}, {0.017, 0.012}, {0.014, 0.013}, {0.007, 0.002}}, Mat4().makeTranslation(neck), hips, {.cols = 10});
      lathe(c.m("cord"), {{0.011, -0.003}, {0.0135, -0.001}, {0.011, 0.002}}, Mat4().makeTranslation(neck), hips, {.cols = 10});
      if (!c.ragged()) {
        // one coin has worked its way out
        const Vec3 q = p.p.clone().add(Vec3(-0.012, -0.03, 0.004)).addScaledVector(p.n, 0.012);
        ball(c.m("metal"), facing(q, p.n, {0.0085, 0.0085, 0.0016}), hips, {.rows = 3, .cols = 10});
      }
    },
  });

  registerPart({
    .id = "sporran",
    .slot = "hip",
    .filed = filed("medieval-machine europe"),
    .label = "Sporran",
    .about = "A pouch worn in front below the belt, where a kilt has no pocket: stiff leather under a rounded flap with a stud, hung on two short straps, three tassels down its face (one gone from a ragged one, all from a torn). With the kilt, or over any skirt or tunic that lacks a pocket.",
    .walks = {"guard", "traveller", "townsfolk", "gentry", "performer"},
    .keeps = {{"pouchR", ITEM}},
    .channels = {
      {"strap", {.label = "Belt & straps", .color = "#3b2b1f", .kind = "leather"}},
      {"pouch", {.label = "Pouch", .color = "#5a4230", .kind = "leather"}},
      {"flap", {.label = "Flap", .color = "#3f2c20", .kind = "leather"}},
      {"metal", {.label = "Stud & tassel caps", .color = "#c2c6cc", .kind = "metal"}},
      {"tassel", {.label = "Tassels", .color = "#d8d2c4", .kind = "fur"}},
    },
    .build = [](Ctx& c) {
      const BeltAt at = hipHang(c, "strap", FRONT, 0.03);
      for (const double da : {-0.14, 0.14}) hanger(c, "strap", at, FRONT + da, 0.007);
      const Pt a = hung(c, at, FRONT, -0.105, 0.004);
      // it hangs in front of the body, and lies in the lap of who sits
      const Skin& sk = c.rigid(BeltFront);
      pouch(c, "pouch", "flap", "metal", a, Y, 0.12, 0.11, 0.04, sk);
      // on the middle of the body, and the right hand's to go to
      beltPouch(c, a, 0.11, 0.04, {.side = Side::R});
      if (c.torn()) return;
      for (int s = -1; s <= (c.ragged() ? 0 : 1); s++) {
        const Vec3 p = a.p.clone().add(Vec3(s * 0.03, -0.026 - (s ? 0 : 0.008), 0)).addScaledVector(a.n, 0.043);
        ball(c.m("metal"), Mat4().makeScale(0.0075, 0.0075, 0.0075).setPosition(p.x, p.y + 0.02, p.z), sk, {.rows = 4, .cols = 8});
        ball(c.m("tassel"), Mat4().makeScale(0.0085, 0.022, 0.0085).setPosition(p), sk, {.rows = 5, .cols = 8});
      }
    },
  });

  registerPart({
    .id = "potions",
    .slot = "hip",
    .filed = filed("medieval renaissance fantasy"),
    .label = "Potion flasks",
    .keeps = {{"hipL", "flask"}},
    .channels = {
      {"strap", {.label = "Belt & loops", .color = "#3b2b1f", .kind = "leather"}},
      {"glass", {.label = "Glass", .color = "#d6e6e2", .kind = "glass", .opacity = 0.38}},
      {"red", {.label = "First potion", .color = "#e0352b", .kind = "glow"}},
      {"green", {.label = "Second potion", .color = "#58c24a", .kind = "glow"}},
      {"blue", {.label = "Third potion", .color = "#4a8fe8", .kind = "glow"}},
      {"cork", {.label = "Corks", .color = "#b08a5a", .kind = "plastic"}},
    },
    .build = [](Ctx& c) {
      const BeltAt at = hipHang(c, "strap", 50 * DEG, 0.03);
      // the first of them is the hindmost, which a hand that hangs is nearest to: that one is taken, and is on the bone a hand finds things on, beside the thigh. The others are before it and lie on the lap of one who sits
      const Skin& belt = c.rigid(Hips);
      constexpr const char* liquids[] = {"red", "green", "blue"};
      constexpr double full[] = {0.52, 0.62, 0.7};
      for (int i = 0; i < 3; i++) {
        const double th = (26 + 24 * i) * DEG;
        const Skin& hips = c.rigid(i ? LeftBelt : LeftHipGear);
        const List<V2>& prof = FLASKS[i];
        const int n = static_cast<int>(prof.size());
        const V2 lip = prof[n - 1];
        const Pt hook = hanger(c, "strap", at, th, 0.006);
        const Vec3 p = hung(c, at, th, -0.03 - lip[1] - 0.012, 0.03).p;
        const Mat4 m = Mat4().makeTranslation(p);
        const double neckY = prof[n - 3][1] + 0.004, neckR = prof[n - 3][0];
        // the loop round the neck of the flask, and its strap up to the belt
        lathe(c.m("strap"), {{neckR + 0.0008, neckY}, {neckR + 0.0038, neckY}, {neckR + 0.0038, neckY + 0.008}, {neckR + 0.0008, neckY + 0.008}}, m, hips, {.cols = 10});
        const Vec3 out = hook.n.clone().setY(0).normalize();
        const auto cord = belted(c, LeftBelt, hook.p.y);
        dropStrap(c, "strap", hook.p, p.clone().add(Vec3(0, neckY + 0.004, 0)).addScaledVector(out, -neckR - 0.002), out, [&](const Vec3& q, double f) { return i ? cord(q) : f < 0.5 ? belt : hips; }, 0.005);
        // a torn set has lost its last flask: only the loop is left
        if (c.torn() && i == 2) continue;
        const auto flask = [&] {
          List<V2> glass = prof;
          glass.push_back({0, lip[1]});
          lathe(c.m("glass"), glass, m, hips, {.cols = 14});
          lathe(c.m("cork"), {{lip[0] * 0.8, lip[1] - 0.004}, {lip[0] * 0.92, lip[1] + 0.009}, {0, lip[1] + 0.0095}}, m, hips, {.cols = 8});
          if (c.ragged() && i == 1) return;
          // the potion: the same outline, a little smaller, up to the shoulder of the bottle
          const double fill = lerp(prof[0][1], lip[1], full[i]);
          List<V2> liquid;
          for (int j = 0; j < n; j++) {
            const auto [r, y] = prof[j];
            if (y >= fill) {
              const auto [r0, y0] = prof[j - 1];
              liquid.push_back({lerp(r0, r, (fill - y0) / (y - y0)) * 0.84, fill});
              break;
            }
            liquid.push_back({r * 0.84, j == 0 ? y + 0.002 : y});
          }
          liquid.push_back({0, fill});
          lathe(c.m(liquids[i]), liquid, m, hips, {.cols = 12});
        };
        if (i) {
          flask();
          continue;
        }
        // held by its belly, its mouth up past the thumb, and pulled out of its loop sideways: down, a straight arm has no way left to go
        const Vec3 away = p.clone().setY(0).normalize(), fwd = Vec3().crossVectors(Y, away), z = fwd.clone().multiplyScalar(fwd.z > 0 ? 1 : -1);
        const double off = Vec3().crossVectors(Y, z).dot(away) > 0 ? 1 : -1;
        c.keep("hipL", {.bone = LeftHipGear, .at = p.clone().add(Vec3(0, -0.008, 0)), .y = Y, .z = z, .pull = {0.03 * off, 0.015, 0}}, [&](const Mat4&) { flask(); });
      }
    },
  });

  registerPart({
    .id = "lantern",
    .slot = "hip",
    .filed = filed("ancient medieval-steam wasteland"),
    .label = "Lantern",
    .channels = {
      {"strap", {.label = "Belt & loop", .color = "#3b2b1f", .kind = "leather"}},
      {"metal", {.label = "Frame", .color = "#4f4a42", .kind = "metal"}},
      {"glass", {.label = "Panes", .color = "#f0dea0", .kind = "glass", .opacity = 0.4}},
      {"glow", {.label = "Flame", .color = "#ffc24a", .kind = "glow"}},
    },
    .build = [](Ctx& c) {
      constexpr double right = PI;
      const BeltAt at = hipHang(c, "strap", right, 0.02);
      // (before the hip, where the hand swings past it)
      constexpr double th = right - 42 * DEG;
      const Pt hook = hanger(c, "strap", at, th, 0.007);
      const Skin& hips = c.rigid(RightBelt);
      constexpr double R = 0.033, H = 0.084;
      const Vec3 p = hung(c, at, th, -0.062 - H, R + 0.014).p;
      const Mat4 m = Mat4().makeTranslation(p).multiply(Mat4().makeRotationY(atan2(hook.n.x, hook.n.z) + PI / 4));
      // a square frame: base, four posts and a peaked roof with a vent
      lathe(c.m("metal"), {{0, 0}, {R * 1.12, 0}, {R * 1.12, 0.006}, {R * 0.9, 0.009}, {0, 0.009}}, m, hips, {.cols = 4});
      lathe(c.m("metal"), {{R * 0.9, H - 0.004}, {R * 1.16, H - 0.003}, {R * 1.12, H + 0.003}, {R * 0.42, H + 0.022}, {R * 0.42, H + 0.03}, {R * 0.55, H + 0.032}, {0, H + 0.036}}, m, hips, {.cols = 4, .warp = c.ragged() ? Warp([](Vec3& q) { q.y += 0.28 * q.x; }) : Warp()});
      for (int i = 0; i < 4; i++) {
        const double a = (i / 4.0) * TAU, x = cos(a) * R * 0.98, z = sin(a) * R * 0.98;
        sweep(c.m("metal"), {Vec3(x, 0.006, z).applyMatrix4(m), Vec3(x, H - 0.002, z).applyMatrix4(m)}, 0.0028, hips, {.cols = 4});
      }
      if (!c.torn()) {
        lathe(c.m("glass"), {{R * 0.9, 0.008}, {R * 0.9, H - 0.003}}, m, hips, {.cols = 4});
        // a candle stub and its flame
        lathe(c.m("metal"), {{0.006, 0.009}, {0.006, 0.02}, {0, 0.02}}, m, hips, {.cols = 6});
        ball(c.m("glow"), Mat4().makeScale(0.0095, 0.018, 0.0095).setPosition(p.x, p.y + 0.04, p.z), hips, {.rows = 6, .cols = 8, .warp = [](Vec3& q) { if (q.y > 0) q.x *= 1 - 0.6 * q.y, q.z *= 1 - 0.6 * q.y; }});
      }
      // a ring on the roof, hooked to the belt loop
      const Vec3 ringC = Vec3(0, H + 0.046, 0).applyMatrix4(m), across = Vec3().crossVectors(Y, hook.n).normalize();
      List<Vec3> ring;
      for (int i = 0; i < 10; i++) ring.push_back(ringC.clone().addScaledVector(across, cos((i / 10.0) * TAU) * 0.011).add(Vec3(0, sin((i / 10.0) * TAU) * 0.011, 0)));
      sweep(c.m("metal"), ring, 0.0022, hips, {.closed = true, .cols = 4});
      sweep(c.m("metal"), {hook.p.clone().addScaledVector(hook.n, 0.002), hook.p.clone().lerp(ringC, 0.6).addScaledVector(hook.n, 0.004), ringC.clone().add(Vec3(0, 0.01, 0))}, 0.0024, belted(c, RightBelt, hook.p.y), {.cols = 4, .caps = true});
    },
  });

  registerPart({
    .id = "horn",
    .slot = "hip",
    .filed = filed("prehistoric ancient | medieval norse"),
    .label = "Drinking horn",
    .channels = {
      {"strap", {.label = "Belt & loops", .color = "#3b2b1f", .kind = "leather"}},
      {"horn", {.label = "Horn", .color = "#d8cdb4", .kind = "plastic"}},
      {"metal", {.label = "Rim, band & tip", .color = "#b08d45", .kind = "metal"}},
      {"cord", {.label = "Cord", .color = "#2e2219", .kind = "leather"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      constexpr double right = PI;
      const BeltAt at = hipHang(c, "strap", right, 0.025);
      const Skin& hips = c.rigid(RightBelt);
      constexpr double th = right - 26 * DEG;
      // slung at the right hip, mouth up and forward, the point curling down behind
      const Pt mouth = hung(c, at, th, -0.05, 0.036);
      const Vec3 out = mouth.n.clone().setY(0).normalize();
      const double end = c.torn() ? 0.74 : 1;
      const auto r = [](double f) { return 0.028 * pow(max(0, 1 - f), 0.85) + 0.0045; };
      const auto axis = [&](double f) { return overSkirts(c, mouth.p.clone().add(Vec3(0, -0.2 * sin(f * 1.35) + 0.02 * f, 0.02 - 0.05 * f - 0.17 * f * f)).addScaledVector(out, 0.012 * f), r(f) + 0.003); };
      List<Vec3> pts;
      constexpr int N = 12;
      for (int i = 0; i <= N; i++) pts.push_back(axis((double(i) / N) * end));
      sweep(c.m("horn"), pts, [&](double f) { return r(f * end); }, hips, {.cols = 10, .caps = true});
      const auto cuff = [&](double f0, double f1, double grow) { sweep(c.m("metal"), {axis(f0), axis((f0 + f1) / 2), axis(f1)}, [&](double f) { return r(lerp(f0, f1, f)) + grow; }, hips, {.cols = 10, .caps = true}); };
      cuff(-0.01, 0.07, 0.0022);
      cuff(0.46, 0.53, 0.002);
      if (!c.torn()) cuff(0.9, 1.02, 0.0016);
      // the hollow of the mouth
      const Vec3 d0 = axis(0).sub(axis(0.05)).normalize();
      ball(c.m("ink"), facing(axis(-0.012), d0, {r(0) * 0.86, r(0) * 0.86, 0.002}), hips, {.rows = 3, .cols = 10});
      // hung from the belt by a cord at the rim and one at the band
      const Pt h1 = hanger(c, "strap", at, th - 0.16, 0.006);
      const Pt h2 = hanger(c, "strap", at, th + 0.3, 0.006);
      for (const auto& [h, f] : {std::pair(h1.p, 0.03), std::pair(h2.p, 0.5)}) {
        const Vec3 to = axis(f).add(Vec3(0, r(f) + 0.002, 0));
        sweep(c.m("cord"), {h, h.clone().lerp(to, 0.5).addScaledVector(out, 0.004), to}, 0.0022, belted(c, RightBelt, h.y), {.cols = 4});
      }
      if (c.ragged()) {
        // cracked along its length
        const auto side = [&](double f) { return axis(f).addScaledVector(out, r(f) + 0.0006); };
        sweep(c.m("ink"), {side(0.12), side(0.22).add(Vec3(0, 0.004, 0)), side(0.34), side(0.42).add(Vec3(0, -0.004, 0))}, 0.0011, hips, {.cols = 3});
      }
    },
  });
}

// ---- back ------------------------------------------------------------------------------

const ChannelDef BACK_STRAP{.label = "Strap", .color = "#3d2716", .kind = "leather"}, BACK_BUCKLE{.label = "Buckle", .color = "#b08d57", .kind = "metal"};
constexpr Vec3 BACKN(0, 0, -1);

/** Points of a slung frame, where they are on the body. */
List<Vec3> along(const Mat4& M, const List<V3>& pts) {
  List<Vec3> out;
  for (const V3& p : pts) out.push_back(Vec3(p).applyMatrix4(M));
  return out;
}

/**
 * How a long thing across the back lies where the seat or the skirts over it stand further out than the back does: leant out at
 * its foot by what that takes, about the place `y` along it where it rests on the shoulder blades. `lo`: where along it its foot
 * is; `thick`: from its middle to its back. Gives the place and the lean (radians), which is none where there is room.
 */
struct Leant { Mat4 M; double lean; };
Leant leant(Ctx& c, const Mat4& M, double lo, double y, double thick) {
  const auto& torso = c.t.torso;
  const double hips = torso.m("hips"), low = c.d.hipY - 0.16, gap = topGap(c);
  // (the chest has the thing, and in `Idle` the hips swing out under it by a hand's breadth, and the cloth with them)
  const auto room = [&](double h) { return thick + 0.072 * smoothstep(c.d.spineY, c.d.hipY, h); };
  const auto at = [&](double a) { return M.clone().multiply(xf({0, y, 0}, {a, 0, 0})).multiply(xf({0, -y, 0})); };
  double lean = 0;
  for (int i = 1; i <= 12; i++) {
    const double along = lerp(y, lo, i / 12.0);
    for (int k = 0; k < 3; k++) {
      const Vec3 p = Vec3(0, along, 0).applyMatrix4(at(lean));
      const double th = atan2(p.z, p.x);
      const Vec3 body = p.y > low ? torso.pos(max(torso.tOf(p.y), hips), th) : Vec3(0, 0, 0);
      const double need = max(p.y > low ? hyp(body.x, body.z) + gap : 0.0, offSkirts(c, th, p.y)) + room(p.y);
      if (hyp(p.x, p.z) >= need - 1e-4 || need <= abs(p.x)) break;
      lean += asin(min(0.5, (sqrt(need * need - p.x * p.x) + p.z) / (y - along)));
    }
  }
  lean = min(lean, 0.35);
  return {lean > 0 ? at(lean) : M, lean};
}

/**
 * Two short straps on the one across the body that tie down what lies along the back (`at`: where along it, and half the width they
 * go round; `deep`: from the back to over the thing, in the frame it lies in). With the thing gone they hang open from the strap.
 */
void tied(Ctx& c, const Str& id, const Fn<Pt(double th)>& strap, const Mat4& M, const List<V2>& at, const V2& deep, const Skin& skin) {
  for (size_t i = 0; i < at.size(); i++) {
    const auto [y, w] = at[i];
    if (c.home(id)) {
      sweep(c.m("strap"), along(M, {{-w, y, deep[0]}, {-w, y, deep[1] + 0.012}, {0, y, deep[1]}, {w, y, deep[1] + 0.012}, {w, y, deep[0]}}), Girth(0.009, 0.002), skin, {.cols = 4, .caps = true, .up = Vec3(0, 1, 0).transformDirection(M)});
      continue;
    }
    const Pt p = strap((i ? -112 : -70) * DEG);
    const Vec3 end = p.p.clone().addScaledVector(p.n, 0.004).add(Vec3(0.012, -0.085, 0));
    sweep(c.m("strap"), {p.p, p.p.clone().addScaledVector(p.n, 0.008).add(Vec3(0, -0.02, 0)), end}, Girth(0.009, 0.002), skin, {.cols = 4, .caps = true, .up = Vec3(1, 0, 0)});
  }
}

void onTheBack() {
  registerPart({
    .id = "bedroll",
    .slot = "back",
    .filed = filed("prehistoric ancient medieval-machine"),
    .label = "Bedroll & tin cup",
    .channels = {{"main", {.label = "Blanket", .color = "#6f7d4f"}}, {"stripe", {.label = "Stripes", .color = "#c9b37a"}}, {"strap", BACK_STRAP}, {"buckle", BACK_BUCKLE}, {"cup", {.label = "Cup", .color = "#9aa3a8", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Skin& chest = c.rigid(Chest);
      baldric(c, "strap", "buckle", 0.017);
      const double k = backScale(c);
      constexpr double R = 0.062;
      const double L = 0.2 * k;
      // rolled tight and carried across the shoulder blades; a worn-out one sags at one end
      const Mat4 M = xf({0, c.d.chestY + 0.035, -(back::stand(c) + R * 0.86)}, {0, 0, 90 * DEG + (c.torn() ? 0.16 : 0.04)});
      const Mat4 squash = M.clone().multiply(xf({0, 0, 0}, {0, 0, 0}, {1, 1, 0.9}));
      const auto lump = [=](Vec3& p, double a) {
        // not a machined cylinder: lumpy, and pinched under the straps
        const double n = 1 + 0.035 * noise1(p.y * 31 + a * 2.2) - 0.07 * exp(-pow((abs(p.y) - L * 0.55) / 0.014, 2));
        p.x *= n;
        p.z *= n;
      };
      lathe(c.m("main"), {{0, -L}, {R * 0.55, -L}, {R * 0.93, -L + 0.008}, {R, -L + 0.03}, {R, -L * 0.5}, {R, 0}, {R, L * 0.5}, {R, L - 0.03}, {R * 0.93, L - 0.008}, {R * 0.55, L}, {0, L}}, squash, chest, {.cols = 18, .warp = lump});
      // woven stripes near each end, and the spiral of the roll on the end faces
      for (const double s : {1, -1}) {
        for (const double y : {0.74, 0.86}) lathe(c.m("stripe"), {{R + 0.0006, s * L * y - 0.006}, {R + 0.0022, s * L * y - 0.004}, {R + 0.0022, s * L * y + 0.004}, {R + 0.0006, s * L * y + 0.006}}, squash, chest, {.cols = 18, .warp = lump});
        List<Vec3> sp;
        for (int i = 0; i <= 26; i++) {
          const double a = (i / 26.0) * TAU * 2.4, r = R * (0.12 + 0.68 * (i / 26.0));
          sp.push_back(Vec3(cos(a) * r, s * (L + 0.0012), sin(a) * r * 0.9).applyMatrix4(M));
        }
        sweep(c.m("ink"), sp, 0.0013, chest, {.cols = 3});
      }
      // two straps with buckles hold it shut
      for (const double s : {1, -1}) {
        if (c.torn() && s > 0) continue;
        const double y = s * L * 0.55;
        lathe(c.m("strap"), {{R * 0.93, y - 0.012}, {R * 0.955, y - 0.01}, {R * 0.955, y + 0.01}, {R * 0.93, y + 0.012}}, squash, chest, {.cols = 18});
        const Vec3 b = Vec3(0, y, -R * 0.9 * 0.955).applyMatrix4(M);
        boots::buckle(c.m("buckle"), b, BACKN, Vec3(0, 1, 0), 0.012, 0.014, chest, 0.0022);
      }
      if (c.ragged()) return;
      // a tin cup swings from the lower strap
      const Vec3 hook = Vec3(R * 0.5, -L * 0.55, -R * 0.75).applyMatrix4(M), cup = hook.clone().add(Vec3(0, -0.105, -0.012));
      const Mat4 cm = Mat4().makeTranslation(cup).multiply(Mat4().makeRotationZ(0.14));
      const Skin cupSkin = mixSkin({{Chest, 0.75}, {Spine, 0.25}});
      lathe(c.m("cup"), {{0, 0}, {0.027, 0}, {0.03, 0.004}, {0.031, 0.058}, {0.033, 0.06}, {0.0305, 0.062}, {0.0285, 0.056}, {0.0275, 0.008}, {0, 0.008}}, cm, cupSkin, {.cols = 12});
      sweep(c.m("cup"), along(cm, {{0.031, 0.05, 0}, {0.046, 0.046, 0}, {0.05, 0.03, 0}, {0.044, 0.015, 0}, {0.031, 0.012, 0}}), Girth(0.005, 0.0018), cupSkin, {.cols = 4, .up = Vec3(0, 0, 1)});
      sweep(c.m("strap"), {hook, hook.clone().lerp(cup, 0.5).add(Vec3(0.012, 0.02, -0.004)), Vec3(0.048, 0.04, 0).applyMatrix4(cm)}, 0.0026, cupSkin, {.cols = 4});
    },
  });

  registerPart({
    .id = "bow",
    .slot = "back",
    .filed = filed("prehistoric ancient medieval renaissance"),
    .label = "Longbow",
    .channels = {
      {"main", {.label = "Stave", .color = "#8a5a2c", .kind = "plastic"}},
      {"grip", {.label = "Grip", .color = "#2e2219", .kind = "leather"}},
      {"tips", {.label = "Nocks", .color = "#e2d6b8", .kind = "plastic"}},
      {"string", {.label = "String", .color = "#e8e2d2"}},
      {"strap", BACK_STRAP},
      {"buckle", BACK_BUCKLE},
    },
    .build = [](Ctx& c) {
      const Skin& chest = c.rigid(Chest);
      baldric(c, "strap", "buckle");
      const double k = clamp(c.d.shoulderY / 1.45, 0.8, 1.2), H = 0.62 * k;
      const Mat4 M = slung(c, 0.022, -0.02, -32 * DEG, -0.01);
      // a D-shaped stave: belly towards the string, thickest at the grip
      const auto bend = [&](double y) { return 0.13 * k * (1 - pow(y / H, 2)); };
      const auto stave = [&](std::initializer_list<double> ys) {
        List<Vec3> pts;
        for (const double y : ys) pts.push_back(Vec3(bend(y), y, 0).applyMatrix4(M));
        return pts;
      };
      List<Vec3> pts;
      constexpr int n = 20;
      for (int i = 0; i <= n; i++) {
        const double y = lerp(-H, H, double(i) / n);
        pts.push_back(Vec3(bend(y), y, 0).applyMatrix4(M));
      }
      sweep(c.m("main"), pts, [](double f) { return 0.0095 + 0.0085 * pow(1 - abs(2 * f - 1), 0.7); }, chest, {.cols = 8, .caps = true});
      sweep(c.m("grip"), stave({-0.06, -0.02, 0.02, 0.06}), 0.0205, chest, {.cols = 8});
      for (const double s : {1, -1}) {
        List<Vec3> tip;
        for (const double f : {0.93, 0.97, 1.015}) tip.push_back(Vec3(bend(s * H * f) - 0.004 * (f - 0.93) * 10, s * H * f, 0).applyMatrix4(M));
        sweep(c.m("tips"), tip, [](double f) { return 0.0085 - 0.003 * f; }, chest, {.cols = 6, .caps = true});
        // a binding where the limb leaves the grip
        sweep(c.m("grip"), stave({s * H * 0.3, s * H * 0.33}), 0.0135, chest, {.cols = 6});
      }
      const V2 a{bend(H * 0.97), H * 0.97}, b{bend(-H * 0.97), -H * 0.97};
      if (!c.torn()) sweep(c.m("string"), along(M, {{a[0], a[1], 0}, {0, 0, 0}, {b[0], b[1], 0}}), 0.0017, chest, {.cols = 4});
      else {
        // snapped: an end curls off each nock
        sweep(c.m("string"), along(M, {{a[0], a[1], 0}, {-0.03, a[1] - 0.1, -0.008}, {0.02, a[1] - 0.2, -0.014}, {-0.01, a[1] - 0.27, -0.006}}), 0.0017, chest, {.cols = 4, .caps = true});
        sweep(c.m("string"), along(M, {{b[0], b[1], 0}, {-0.02, b[1] - 0.05, -0.01}, {0.012, b[1] - 0.1, -0.012}}), 0.0017, chest, {.cols = 4, .caps = true});
      }
    },
  });

  registerPart({
    .id = "staff",
    .slot = "back",
    .filed = filed("prehistoric ancient medieval renaissance fantasy"),
    .label = "Crystal staff",
    .keeps = {{"backR", "staff"}},
    .channels = {
      {"main", {.label = "Wood", .color = "#5a4030", .kind = "plastic"}},
      {"wrap", {.label = "Bindings", .color = "#8a2f2a"}},
      {"metal", {.label = "Claws & ferrule", .color = "#b08d45", .kind = "metal"}},
      {"crystal", {.label = "Crystal", .color = "#62e0ff", .kind = "glow"}},
      {"strap", BACK_STRAP},
      {"buckle", BACK_BUCKLE},
    },
    .build = [](Ctx& c) {
      const Skin& chest = c.rigid(Chest);
      const auto bal = baldric(c, "strap", "buckle");
      const double k = clamp(c.d.shoulderY / 1.45, 0.8, 1.2), lo = -0.78 * k, hi = 0.52 * k;
      // over the left shoulder, its foot behind the right hip: a hand that hangs has it a third of the way up, as it is held
      const Leant how = leant(c, slung(c, 0.032, 0.02, -30 * DEG, 0), lo, 0.1 * k, 0.02);
      const Mat4 M = how.M;
      const double lean = how.lean;
      tied(c, "backR", bal, M, {{0.1 * k, 0.022}, {-0.2 * k, 0.022}}, {0.02 + 0.3 * k * sin(lean), -0.021}, chest);
      c.keep("backR", {.bone = BackGear, .at = Vec3(0, -0.34 * k, 0).applyMatrix4(M), .y = Vec3(0, 1, 0).transformDirection(M), .z = lean > 0 ? Vec3(0, 0, -1).transformDirection(M) : BACKN, .pull = {0, 0, 0.07}}, [&](const Mat4&) {
        const Skin& gear = c.rigid(BackGear);
        // a gnarled shaft, crooked like the branch it was
        const auto wob = [](double y) { return 0.012 * sin(y * 9) + 0.006 * sin(y * 23 + 1); };
        const auto P = [&](double x, double y, double z = 0) { return Vec3(wob(y) + x, y, z).applyMatrix4(M); };
        List<Vec3> pts;
        constexpr int n = 22;
        for (int i = 0; i <= n; i++) pts.push_back(P(0, lerp(lo, hi, double(i) / n)));
        sweep(c.m("main"), pts, [](double f) { return 0.0125 + 0.006 * f + 0.002 * sin(f * 40); }, gear, {.cols = 8, .caps = true});
        sweep(c.m("metal"), {P(0, lo - 0.012), P(0, lo + 0.05)}, [](double f) { return 0.012 + 0.004 * f; }, gear, {.cols = 8, .caps = true});
        for (const double y : {-0.12, -0.02, 0.3}) sweep(c.m("wrap"), {P(0, y * k - 0.02), P(0, y * k + 0.02)}, 0.0195, gear, {.cols = 8});
        // the head: three claws grown round a crystal
        const double top = hi + 0.01, cy = top + 0.07;
        for (int i = 0; i < 3; i++) {
          if (c.ragged() && i == 1) continue;
          const double a = (i / 3.0) * TAU + 0.5, cx = cos(a), cz = sin(a) * 0.8;
          sweep(c.m("metal"), {P(cx * 0.01, top - 0.03, cz * 0.01), P(cx * 0.045, top + 0.02, cz * 0.045), P(cx * 0.055, cy, cz * 0.055), P(cx * 0.032, cy + 0.058, cz * 0.032)}, [](double f) { return 0.0085 * (1 - 0.72 * f); }, gear, {.cols = 6, .caps = true});
        }
        sweep(c.m("metal"), {P(0, top - 0.04), P(0, top - 0.005)}, 0.021, gear, {.cols = 8, .caps = true});
        if (c.torn()) return;
        // an eight-sided crystal, long and pointed
        lathe(c.m("crystal"), {{0, -0.055}, {0.022, -0.02}, {0.029, 0.01}, {0.02, 0.05}, {0, 0.085}}, M.clone().multiply(xf({wob(cy), cy, 0}, {0, 0.3, 0.1})), gear, {.cols = 6});
      });
    },
  });

  registerPart({
    .id = "crossbow",
    .slot = "back",
    .filed = filed("medieval renaissance"),
    .label = "Crossbow",
    .keeps = {{"backR", "crossbow"}},
    .channels = {
      {"main", {.label = "Tiller", .color = "#6b452a", .kind = "plastic"}},
      {"metal", {.label = "Bow & fittings", .color = "#6f767c", .kind = "metal"}},
      {"cord", {.label = "String & binding", .color = "#d8cba6", .kind = "straw"}},
      {"strap", BACK_STRAP},
      {"buckle", BACK_BUCKLE},
    },
    .build = [](Ctx& c) {
      const Skin &chest = c.rigid(Chest), &gear = c.rigid(BackGear);
      const auto bal = baldric(c, "strap", "buckle");
      // nose down, its butt over the right shoulder, the groove against the back so that the grip stands out for the hand: a light one, four fifths of what stands on a wall
      const double k = 0.82 * clamp(c.d.shoulderY / 1.45, 0.8, 1.15), hold = 0.2 * k;
      const Mat4 M = slung(c, 0.02 + 0.09 * k, 0.03, 30 * DEG, -0.085);
      tied(c, "backR", bal, M, {{hold - 0.13 * k, 0.026}, {hold - 0.42 * k, 0.026}}, {0.09 * k, 0.016 * k}, chest);
      c.keep("backR", {.bone = BackGear, .at = Vec3(0, hold, 0).applyMatrix4(M), .y = Vec3(0, 0, 1), .z = Vec3(0, -1, 0).transformDirection(M), .pull = {0, -0.06, -0.14 * k}}, [&](const Mat4& m) {
        // (nobody carries one with a bolt on the string)
        props::drawProp("crossbow", m.clone().multiply(Mat4().makeScale(k, k, k)), gear, [&](const Str& ch) -> Sink& { return c.m(ch); }, {.hand = handed(c), .worn = c.torn() ? 3 : c.ragged() ? 2 : 1, .without = "bolt"});
      });
    },
  });

  registerPart({
    .id = "lute",
    .slot = "back",
    .filed = filed("ancient medieval renaissance"),
    .label = "Lute",
    .channels = {
      {"main", {.label = "Bowl", .color = "#7a4a26", .kind = "plastic"}},
      {"top", {.label = "Soundboard", .color = "#e0c48a", .kind = "plastic"}},
      {"neck", {.label = "Neck & pegs", .color = "#2e2219", .kind = "plastic"}},
      {"string", {.label = "Strings", .color = "#efe9d6", .kind = "metal"}},
      {"strap", {.label = "Strap", .color = "#8a2f2a"}},
      {"buckle", BACK_BUCKLE},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Skin& chest = c.rigid(Chest);
      baldric(c, "strap", "buckle", 0.018);
      const double k = backScale(c);
      // carried face out, neck up over the left shoulder
      const Mat4 M = slung(c, 0.075, -0.07, -34 * DEG, -0.02).multiply(xf({0, 0, 0}, {0, 0, 0}, k));
      const Vec3 aside = Vec3(1, 0, 0).transformDirection(M);
      // the bowl: a half pear, ribbed
      ball(c.m("main"), M.clone().multiply(xf({0, 0, 0}, {0, 0, 0}, {0.135, 0.19, 0.085})), chest, {
        .rows = 10,
        .cols = 18,
        .warp = [](Vec3& q) {
          // narrow towards the neck, and cut flat where the soundboard goes
          const double up = smoothstep(-0.2, 1, q.y);
          q.x *= 1 - 0.62 * up;
          q.z *= 1 - 0.45 * up;
          if (q.z < 0) q.z *= 0.06;
          q.y = q.y > 0 ? q.y * 1.25 : q.y;
        },
      });
      for (int i = 1; i < 6; i++) {
        // staves of the bowl, inked
        const double a = (i / 6.0) * PI;
        List<Vec3> pts;
        for (int j = 0; j <= 8; j++) {
          const double v = lerp(-0.9, 0.95, j / 8.0), r = sqrt(max(0, 1 - v * v)), up = smoothstep(-0.2, 1, v);
          pts.push_back(Vec3(cos(a) * r * 0.135 * (1 - 0.62 * up), (v > 0 ? v * 1.25 : v) * 0.19, (sin(a) * r * 0.085 * (1 - 0.45 * up)) + 0.0012).applyMatrix4(M));
        }
        sweep(c.m("ink"), pts, 0.0011, chest, {.cols = 3});
      }
      // soundboard with its rose, and the bridge
      ball(c.m("top"), M.clone().multiply(xf({0, 0, -0.004}, {0, 0, 0}, {0.132, 0.187, 0.004})), chest, {
        .rows = 8,
        .cols = 18,
        .warp = [](Vec3& q) {
          const double up = smoothstep(-0.2, 1, q.y);
          q.x *= 1 - 0.62 * up;
          q.y = q.y > 0 ? q.y * 1.25 : q.y;
        },
      });
      ball(c.m("ink"), M.clone().multiply(xf({0, 0.035, -0.0075}, {0, 0, 0}, {0.034, 0.034, 0.0016})), chest, {.rows = 3, .cols = 12});
      box(c.m("neck"), M.clone().multiply(xf({0, -0.105, -0.011})), {0.085, 0.012, 0.008}, chest);
      // neck, and the pegbox cranked back
      sweep(c.m("neck"), along(M, {{0, 0.2, -0.004}, {0, 0.33, -0.004}, {0, 0.45, -0.004}}), Girth(0.021, 0.0095), chest, {.cols = 6, .up = aside});
      sweep(c.m("neck"), along(M, {{0, 0.445, -0.004}, {0, 0.5, 0.03}, {0, 0.545, 0.072}}), [](double f) { return Girth(0.021 - 0.006 * f, 0.009); }, chest, {.cols = 6, .caps = true, .up = aside});
      for (int i = 0; i < 3; i++) {
        const double f = 0.25 + 0.27 * i, y = lerp(0.455, 0.54, f), z = lerp(0.004, 0.068, f);
        sweep(c.m("neck"), along(M, {{-0.04, y, z}, {0.04, y, z}}), 0.0042, chest, {.cols = 5, .caps = true});
      }
      // four courses of strings: a hard-used lute has lost some, and one curls loose
      for (int i = 0; i < 4; i++) {
        const double x = lerp(-0.027, 0.027, i / 3.0);
        if (c.torn() && i == 1) {
          sweep(c.m("string"), along(M, {{x, -0.105, -0.017}, {x - 0.02, -0.03, -0.045}, {x + 0.015, 0.02, -0.06}, {x + 0.03, -0.01, -0.05}}), 0.0011, chest, {.cols = 3, .caps = true});
          continue;
        }
        if (c.ragged() && i == 2) continue;
        sweep(c.m("string"), along(M, {{x, -0.105, -0.017}, {x * 0.5, 0.445, -0.0145}}), 0.0011, chest, {.cols = 3});
      }
    },
  });

  registerPart({
    .id = "axe",
    .slot = "back",
    .filed = filed("medieval europe norse"),
    .label = "Battle axe",
    .channels = {
      {"main", {.label = "Haft", .color = "#5a4030", .kind = "plastic"}},
      {"blade", {.label = "Head", .color = "#6f757c", .kind = "metal"}},
      {"edge", {.label = "Edge", .color = "#cfd4d8", .kind = "metal"}},
      {"wrap", {.label = "Grip wrap", .color = "#2e2219", .kind = "leather"}},
      {"strap", BACK_STRAP},
      {"buckle", BACK_BUCKLE},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Skin& chest = c.rigid(Chest);
      baldric(c, "strap", "buckle");
      const double k = clamp(c.d.shoulderY / 1.45, 0.82, 1.2);
      const Mat4 M = slung(c, 0.026, 0.0, 34 * DEG, 0.01);
      const Vec3 aside = Vec3(1, 0, 0).transformDirection(M);
      const double lo = -0.6 * k, hi = 0.44 * k;
      sweep(c.m("main"), along(M, {{0, lo, 0}, {0.004, (lo + hi) / 2, 0}, {0, hi + 0.05, 0}}), [](double f) { return Girth(0.017 - 0.002 * f, 0.0135); }, chest, {.cols = 8, .caps = true, .up = aside});
      for (const auto& [y0, y1] : {V2{lo + 0.05, lo + 0.22}, V2{-0.06, 0.04}}) sweep(c.m("wrap"), along(M, {{0.002, y0, 0}, {0.003, y1, 0}}), Girth(0.0195, 0.016), chest, {.cols = 8, .up = aside});
      ball(c.m("blade"), M.clone().multiply(xf({0, lo - 0.008, 0}, {0, 0, 0}, {0.021, 0.018, 0.018})), chest, {.rows = 5, .cols = 8});
      // the head: a socket, a bearded blade to one side and a spike to the other
      sweep(c.m("blade"), along(M, {{0, hi - 0.075, 0}, {0, hi + 0.035, 0}}), Girth(0.024, 0.02), chest, {.cols = 8, .caps = true, .up = aside});
      const double B = 0.2 * k;
      // the outline of the blade in the plane of the back; u: socket to edge, v: bottom to top of the blade at that reach
      const auto profile = [&](double u, double v) {
        const double flare = pow(u, 1.5), top = hi + 0.02 + 0.085 * flare, bot = hi - 0.055 - 0.16 * flare * (1 - 0.25 * u);
        // the cutting edge is a curve, not a straight line
        const double y = lerp(bot, top, v), bulge = 0.03 * sin(PI * v) * u;
        return Vec3(0.018 + B * u + bulge, y, 0);
      };
      const auto all = [&] { return chest; };
      for (const double s : {1, -1}) {
        const Vec3 way = Vec3(0, 0, s).transformDirection(M);
        sheet(c.m("blade"), 8, 6, [&](double u, double v, Vec3& out) {
          const Vec3 q = profile(min(u, 0.88), v);
          out.set(q.x, q.y, s * 0.0085 * (1 - min(u, 0.88) * 0.85)).applyMatrix4(M);
        }, all, way);
        sheet(c.m("edge"), 8, 2, [&](double u, double v, Vec3& out) {
          const Vec3 q = profile(lerp(0.88, 1, u), v);
          out.set(q.x, q.y, s * 0.0085 * (1 - 0.88 * 0.85) * (1 - u)).applyMatrix4(M);
        }, all, way);
      }
      // close the top and bottom of the blade
      for (const double v : {0, 1}) {
        List<Vec3> rim;
        for (const double u : {0.0, 0.3, 0.6, 0.88}) rim.push_back(profile(u, v).applyMatrix4(M));
        sweep(c.m("blade"), rim, [](double f) { return 0.0088 * (1 - f * 0.75) + 0.001; }, chest, {.cols = 5, .caps = true});
      }
      sweep(c.m("blade"), along(M, {{-0.018, hi - 0.02, 0}, {-0.06, hi - 0.012, 0}, {-0.1, hi + 0.005, 0}}), [](double f) { return Girth(0.02 * (1 - 0.85 * f), 0.008 * (1 - 0.6 * f)); }, chest, {.cols = 6, .caps = true, .up = Vec3(0, 1, 0).transformDirection(M)});
      if (c.ragged()) {
        // notched and scored by use
        for (const auto& [v, len] : {V2{0.3, 0.05}, V2{0.62, 0.035}, V2{0.8, 0.06}}) {
          const Vec3 a = profile(1, v), b = profile(1 - len / B, v + 0.03);
          for (const double s : {1, -1}) sweep(c.m("ink"), {a.clone().setZ(s * 0.002).applyMatrix4(M), b.clone().setZ(s * 0.004).applyMatrix4(M)}, [](double f) { return 0.0022 * (1 - f) + 0.0005; }, chest, {.cols = 3, .caps = true});
        }
      }
    },
  });
}

// ---- neck ------------------------------------------------------------------------------

/** A point on the chest, lying on whatever top is worn. */
Pt chestAt(Ctx& c, double t, double theta, double gap) {
  Pt at;
  c.t.torso.surf(t, theta, at.p, at.n);
  const double loose = gap >= topLayer(c) || !c.has("top", "open") ? topEase(c)(theta, t) : 0;
  at.p.addScaledVector(at.n, gap + loose);
  return at;
}

void roundTheNeck() {
  registerPart({
    .id = "amulet",
    .slot = "neck",
    .filed = filed("prehistoric ancient medieval-machine"),
    .label = "Amulet",
    .channels = {
      {"cord", {.label = "Cord", .color = "#2e2219", .kind = "leather"}},
      {"main", {.label = "Setting", .color = "#c9a44a", .kind = "metal"}},
      {"gem", {.label = "Stone", .color = "#7af0c0", .kind = "glow"}},
      {"beads", {.label = "Beads", .color = "#b8452f", .kind = "plastic"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Loop l = loop(c, {.low = c.d.shoulderY - 0.075, .r = 0.0036, .heavy = 12});
      const Vec3 low = l.pts[l.low];
      const Drop h = drop(c, low, 0.075, 0.005);
      drawLoop(c, "cord", l, 0.0026, 5);
      const Skin s = hangs(c, low);
      const Vec3& n = h.n;
      const Vec3 cen = low.clone().addScaledVector(h.down, 0.037);
      const Mat4 M = facing(cen, n);
      const auto P = [&](double x, double y, double z = 0) { return Vec3(x, y, z).applyMatrix4(M); };
      // a heavy disc with a raised rim, a bail, and three points like a setting sun
      ball(c.m("main"), facing(cen, n, {0.027, 0.027, 0.0055}), s, {.rows = 4, .cols = 14});
      List<Vec3> rim;
      for (int i = 0; i < 14; i++) rim.push_back(P(cos((i / 14.0) * TAU) * 0.026, sin((i / 14.0) * TAU) * 0.026, 0.003));
      sweep(c.m("main"), rim, 0.0042, s, {.closed = true, .cols = 5});
      sweep(c.m("main"), {P(0, 0.026, 0), P(0, 0.036, 0.001)}, 0.0046, s, {.cols = 5, .caps = true});
      for (const double a : {-0.6, 0.0, 0.6}) sweep(c.m("main"), {P(sin(a) * 0.027, -cos(a) * 0.027, 0.001), P(sin(a) * 0.045, -cos(a) * 0.045, 0)}, [](double f) { return 0.005 * (1 - 0.8 * f); }, s, {.cols = 4, .caps = true});
      // the stone is gone from a torn one: an empty socket
      if (c.torn()) ball(c.m("ink"), facing(P(0, 0, 0.0045), n, {0.014, 0.014, 0.0016}), s, {.rows = 3, .cols = 10});
      else ball(c.m("gem"), facing(P(0, 0, 0.004), n, {0.0155, 0.0155, 0.0095}), s, {.rows = 4, .cols = 6});
      if (c.ragged()) return;
      // beads threaded on the cord either side
      for (const int side : {1, -1}) {
        for (int i = 0; i < 2; i++) {
          const Vec3& b = l.pts[l.low + side * (4 + 2 * i)];
          ball(c.m("beads"), Mat4().makeScale(0.0062, 0.0062, 0.0062).setPosition(b), hangs(c, b), {.rows = 4, .cols = 6});
        }
      }
    },
  });

  registerPart({
    .id = "chain",
    .slot = "neck",
    .filed = filed("ancient medieval-sail"),
    .label = "Chain of office",
    .channels = {
      {"main", {.label = "Links", .color = "#c9a44a", .kind = "metal"}},
      {"plate", {.label = "Seal", .color = "#dcc06a", .kind = "metal"}},
      {"gem", {.label = "Enamel", .color = "#8a2030", .kind = "plastic"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      // worn wide and low: pinned on the shoulders over whatever collar there is, and in a bow down to the breastbone and between the shoulder blades
      const Loop l = loop(c, {.low = c.d.shoulderY - 0.085, .r = 0.0045, .heavy = 10, .n = 48, .pin = 0.6 * c.d.shX});
      const int N = static_cast<int>(l.pts.size());
      const auto skinOf = [&](const Vec3& p) { return hangs(c, p); };
      // the fine chain the plaques are linked by, which shows where one is lost
      sweep(c.m("main"), l.pts, 0.0021, skinOf, {.closed = true, .cols = 4});
      // links laid at even steps along it, starting either side of the seal
      List<double> len{0};
      for (int i = 1; i <= N; i++) len.push_back(len[i - 1] + l.pts[i % N].distanceTo(l.pts[i - 1]));
      const double around = len[N];
      struct Place { Pt q; Vec3 tan; };
      const auto at = [&](double d) {
        const double dd = mod(mod(d, around) + around, around);
        int i = 0;
        while (len[i + 1] < dd) i++;
        const int j = (i + 1) % N;
        const double f = (dd - len[i]) / max(1e-6, len[i + 1] - len[i]);
        return Place{{l.pts[i].clone().lerp(l.pts[j], f), l.out[i].clone().lerp(l.out[j], f).normalize()}, l.pts[j].clone().sub(l.pts[i]).normalize()};
      };
      // (the front, where the seal hangs)
      const double d0 = len[l.low];
      const int count = 2 * toInt(round(around / 0.044));
      const double step = around / count;
      for (int k = 0; k < count; k++) {
        const Place link = at(d0 + (k + 0.5) * step);
        const Pt& q = link.q;
        const Skin s = skinOf(q.p);
        if (k % 2) ball(c.m("main"), facing(q.p.clone().addScaledVector(q.n, 0.002), q.n, {0.0074, 0.0074, 0.0052}), s, {.rows = 3, .cols = 6});
        else if (!(c.torn() && k % 10 == 4) && !(c.ragged() && k % 14 == 8)) slab(c.m("main"), q, link.tan, 0.0205, 0.0245, 0.0052, s, {.square = 0.84, .rows = 3, .cols = 6});
      }
      // the seal: a heavy disc with bosses round its rim, an enamelled field and a star on it
      const Pt low = at(d0).q;
      const Skin s = skinOf(low.p);
      const Drop h = drop(c, low.p, 0.08, 0.006);
      const Vec3& n = h.n;
      const Vec3 cen = low.p.clone().addScaledVector(h.down, 0.044);
      const Mat4 M = facing(cen, n);
      const auto P = [&](double x, double y, double z = 0) { return Vec3(x, y, z).applyMatrix4(M); };
      sweep(c.m("plate"), {low.p.clone().addScaledVector(low.n, 0.002), P(0, 0.032, 0.001)}, 0.0038, s, {.cols = 5, .caps = true});
      ball(c.m("plate"), facing(cen, n, {0.036, 0.036, 0.0062}), s, {.rows = 4, .cols = 16});
      for (int i = 0; i < 8; i++) {
        if (c.ragged() && (i == 2 || i == 5)) continue;
        const double a = ((i + 0.5) / 8) * TAU;
        ball(c.m("plate"), facing(P(cos(a) * 0.033, sin(a) * 0.033, 0.0038), n, {0.0066, 0.0066, 0.0046}), s, {.rows = 3, .cols = 6});
      }
      if (c.torn()) {
        // the enamel has gone from its bed
        ball(c.m("ink"), facing(P(0, 0, 0.0052), n, {0.024, 0.024, 0.0014}), s, {.rows = 3, .cols = 12});
        return;
      }
      ball(c.m("gem"), facing(P(0, 0, 0.005), n, {0.025, 0.025, 0.0038}), s, {.rows = 3, .cols = 12});
      for (const double a : {0.0, 0.5}) ball(c.m("plate"), facing(P(0, 0, 0.0078), n).multiply(xf({0, 0, 0}, {0, 0, a * PI}, {0.0195, 0.0054, 0.0028})), s, {.rows = 3, .cols = 6, .warp = [](Vec3& q) { q.y *= 1 - 0.85 * abs(q.x); }});
    },
  });

  registerPart({
    .id = "jabot",
    .slot = "neck",
    .filed = filed("sail europe"),
    .label = "Lace jabot",
    .channels = {
      {"main", {.label = "Lace", .color = "#f2ecdc"}},
      {"band", {.label = "Neck band", .color = "#e3dac4"}},
      {"pin", {.label = "Pin", .color = "#c9a44a", .kind = "metal"}},
      {"gem", {.label = "Stone", .color = "#b02a3a", .kind = "plastic"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const bool lowneck = c.has("top", "lowneck"), torn = c.torn();
      const double g = max(frontLayer(c), topLayer(c) * (lowneck ? 0 : 1)) + 0.003;
      // a band wound twice round the neck
      band(c, "band", "torso", t.m("neckBase", 0.004), t.m("neckBase", 0.036), (lowneck || !c.wears("top") ? 0.002 : topLayer(c)) + 0.002, 0.004);
      // tiers of gathered lace falling down the chest, each over the one below
      const int tiers = torn ? 1 : c.ragged() ? 2 : 3;
      for (int i = tiers - 1; i >= 0; i--) {
        const double top = t.m("neckBase", 0.012 - 0.043 * i), len = (0.062 + 0.006 * i) / L, w = 0.3 - 0.035 * i;
        const auto frill = [=](double th) { return 0.5 + 0.5 * cos((th - FRONT) * (30 - 3 * i) + i * 1.3); };
        c.loft("main", "torso", {
          .from = [=, &c](double th) { return top - len * (1 - 0.3 * pow(abs(th - FRONT) / w, 2) + 0.05 * frill(th) + (c.torn() ? 0.2 * noise1(th * 23) : 0)); },
          .to = top,
          .cols = 28,
          .steps = 5,
          .theta = V2{FRONT - w, FRONT + w},
          .offset = [=](double k, double th) { return g + 0.004 + 0.0065 * (2 - i) * 0.5 + (0.004 + 0.011 * (1 - k)) * frill(th) * (1 - 0.6 * k) + 0.004 * (1 - k); },
          .lipStart = 0.002,
        });
        // the gathers, inked
        for (const double dth : {-0.62, -0.3, 0.0, 0.3, 0.62}) {
          const double th = FRONT + dth * w;
          strokes(c, "ink", t, g + 0.0115 + 0.0033 * (2 - i), {{top - len * 0.25, top - len * 0.8, th, th + dth * 0.03}}, {.width = 0.0011});
        }
      }
      if (torn) return;
      const Pt at = chestAt(c, t.m("neckBase", 0.004), FRONT, g + 0.017);
      const Skin s = skinAt(t, t.m("neckBase"));
      ball(c.m("pin"), facing(at.p, at.n, {0.0125, 0.0155, 0.005}), s, {.rows = 4, .cols = 10});
      ball(c.m("gem"), facing(at.p.clone().addScaledVector(at.n, 0.003), at.n, {0.0075, 0.0098, 0.0052}), s, {.rows = 4, .cols = 6});
    },
  });

  registerPart({
    .id = "gorget",
    .slot = "neck",
    .filed = filed("renaissance sail europe"),
    .label = "Gorget",
    .channels = {
      {"main", {.label = "Plate", .color = "#8d9299", .kind = "metal"}},
      {"trim", {.label = "Rolled edges", .color = "#b08d45", .kind = "metal"}},
      {"rivets", {.label = "Rivets", .color = "#d6d2c4", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube* t = &c.t.torso;
      const double L = t->length, g = topGap(c) + 0.007;
      const ShoulderClear clear = shoulderClear(c, g);
      // a plate collar: low over the breastbone and the nape, high under the chin
      const auto lower = [=](double th) { return t->m("neckBase", -0.036 - 0.04 * pow(abs(sin(th)), 2.4)); };
      const double upper = t->m("neckMid", 0.012);
      const auto off = [=, &c](double k, double th) { return lerp(g, 0.011, smoothstep(0.15, 0.75, k)) + 0.004 * pow(max(0, sin(th)), 8) * (1 - k) + (c.ragged() ? -0.004 * exp(-pow(angDiff(th, FRONT + 0.5) / 0.14, 2) - pow((k - 0.35) / 0.2, 2)) : 0); };
      c.loft("main", "torso", {.from = lower, .to = upper, .cols = 30, .steps = 9, .offset = off, .warp = [=](Vec3& p) { clear(p); }});
      // rolled edges top and bottom, and a lame line between collar and yoke
      piping(c, "trim", *t, [&](double f) { return V2{upper, f * TAU}; }, 0.0115, 0.0048, 30, 6);
      if (!c.torn()) piping(c, "trim", *t, [&](double f) { return V2{lower(f * TAU) + 0.002 / L, f * TAU}; }, g + 0.001, 0.0048, 36, 6);
      piping(c, "ink", *t, [&](double f) { return V2{lerp(lower(f * TAU), upper, 0.52), f * TAU}; }, lerp(g, 0.011, 0.5) + 0.0036, 0.0012, 30, 3);
      const int n = c.torn() ? 5 : 8;
      for (int i = 0; i < n; i++) {
        const double th = FRONT + ((i + 0.5) / 8 - 0.5) * TAU, tt = lerp(lower(th), upper, 0.22);
        Vec3 p, normal;
        t->surf(tt, th, p, normal);
        p.addScaledVector(normal, off(0.22, th) + 0.0015);
        clear(p);
        stud(c.m("rivets"), p, normal, 0.0048, skinAt(*t, tt), 0.003);
      }
      // a cut across the plate
      if (c.torn()) strokes(c, "ink", *t, g + 0.004, {{lerp(lower(FRONT - 0.5), upper, 0.15), lerp(lower(FRONT - 0.3), upper, 0.6), FRONT - 0.62, FRONT - 0.2}}, {.width = 0.0019});
    },
  });

  registerPart({
    .id = "torc",
    .slot = "neck",
    .filed = filed("ancient | medieval norse"),
    .label = "Torc",
    .channels = {
      {"main", {.label = "Twisted ring", .color = "#c9a44a", .kind = "metal"}},
      {"ends", {.label = "Terminals", .color = "#e0c060", .kind = "metal"}},
      {"gem", {.label = "Inlay", .color = "#2a6a8a", .kind = "plastic"}},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      constexpr double r = 0.0068;
      const bool lowneck = c.has("top", "lowneck"), bare = !c.wears("top") || lowneck || c.has("top", "open");
      const double gB = (bare ? 0.002 : topLayer(c)) + r, gF = (c.wears("top") && !lowneck ? frontLayer(c) : 0.002) + r;
      // a heavy ring of twisted rods, open at the throat; it rests on the collar bones
      constexpr double open = 0.3;
      constexpr int n = 28;
      const double lost = c.torn() ? 0.1 : 0;
      List<Vec3> pts;
      List<Skin> skins;
      for (int i = 0; i <= n; i++) {
        const double th = FRONT + lerp(open, TAU - open - lost * TAU, double(i) / n);
        const double front = pow(max(0, cos(th - FRONT)), 2);
        const double tt = t.m("neckBase", 0.006 - 0.02 * front);
        pts.push_back(chestAt(c, tt, th, lerp(gB, gF, smoothstep(0.1, 0.6, front))).p);
        skins.push_back(skinAt(t, tt));
      }
      sweep(c.m("main"), pts, [&](double f) { return r * (1 + 0.16 * sin(f * 150)); }, [&](const Vec3&, double f) { return skins[toInt(round(f * n))]; }, {.cols = 7});
      for (const int i : {0, n}) {
        // the terminals; a ragged one has lost the second
        if (c.ragged() && i == n) continue;
        const Vec3 dir = pts[i].clone().sub(pts[i == 0 ? 1 : n - 1]).normalize();
        const Vec3 p = pts[i].clone().addScaledVector(dir, 0.008);
        ball(c.m("ends"), facing(p, dir, {0.0125, 0.0125, 0.0115}), skins[i], {.rows = 5, .cols = 8});
        ball(c.m("gem"), facing(p.clone().addScaledVector(dir, 0.0085), dir, {0.0066, 0.0066, 0.0045}), skins[i], {.rows = 3, .cols = 6});
        sweep(c.m("ends"), {pts[i].clone().addScaledVector(dir, -0.012), pts[i].clone().addScaledVector(dir, -0.004)}, r * 1.3, skins[i], {.cols = 7});
      }
    },
  });
}

// ---- cape and belts --------------------------------------------------------------------

void overTheShoulders() {
  registerPart({
    .id = "furcloak",
    .slot = "cape",
    .filed = filed("prehistoric | medieval renaissance norse steppe"),
    .label = "Fur-collared cloak",
    .channels = {
      {"main", {.label = "Wool", .color = "#3d4a3a"}},
      {"lining", {.label = "Lining", .color = "#2a2622"}},
      {"fur", {.label = "Fur collar", .color = "#6b5a48", .kind = "fur"}},
      {"clasp", {.label = "Clasps & chain", .color = "#b5ad98", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      Fn<double(double)> hem;
      if (c.torn()) hem = [](double a) { return 0.72 + 0.2 * noise1(a * 7 + 3) + 0.1 * noise1(a * 23); };
      else if (c.ragged()) hem = [](double a) { return 0.95 + 0.05 * noise1(a * 19); };
      const Cloak k = cloak(c, "main", "lining", {.hemY = c.d.ankleY + c.d.legL * 0.32, .hemW = 0.36, .folds = 3, .foldDepth = 0.03, .lean = 0.085, .hemFn = hem, .ink = "ink"});
      // a shaggy pelt lies round the shoulders, deepest at the back
      const auto pile = [](double th, double kk) { return 0.027 + 0.01 * noise1(th * 9 + kk * 5) + 0.006 * noise1(th * 31); };
      c.loft("fur", "torso", {
        .from = [=, edge = k.edge](double th) { return edge(th) - (0.022 + 0.02 * max(0, -sin(th))) / L; },
        .to = t.m("neckBase", 0.022),
        .cols = 30,
        .steps = 7,
        .warp = [=, yoke = k.yoke](Vec3& p, double kk, double th, double tt) { p = yoke(tt, th, pile(th, kk) * pow(max(0, sin(PI * kk)), 0.45) - 0.004); },
      });
      // tufts along its lower edge
      for (int i = 0; i < 22; i++) {
        if (c.torn() && i % 4 == 1) continue;
        const double th = (i / 22.0) * TAU + 0.1, tt = k.edge(th) - (0.014 + 0.02 * max(0, -sin(th))) / L;
        const Vec3 a = k.yoke(tt, th, 0.014), b = k.yoke(tt - 0.03 / L, th + 0.05, 0.004);
        sweep(c.m("fur"), {a, a.clone().lerp(b, 0.6), b}, [](double f) { return 0.012 * (1 - 0.8 * f); }, skinAt(t, tt), {.cols = 5, .caps = true});
      }
      // two round clasps on the chest and a chain between them
      const Skin& chest = c.rigid(Chest);
      List<Vec3> ends;
      for (const double s : {1, -1}) {
        const double th = FRONT + s * 0.5, tt = k.edge(th) + 0.004 / L;
        const Vec3 p = k.yoke(tt, th, 0.03);
        Vec3 on, n;
        t.surf(tt, th, on, n);
        ball(c.m("clasp"), facing(p, n, {0.019, 0.019, 0.007}), chest, {.rows = 4, .cols = 10});
        ends.push_back(p.clone().addScaledVector(n, 0.004));
      }
      if (c.torn()) return;
      const Vec3 mid = ends[0].clone().lerp(ends[1], 0.5).add(Vec3(0, -0.022, 0.012)), sag(0, -0.006, 0);
      sweep(c.m("clasp"), {ends[0], ends[0].clone().lerp(mid, 0.6).add(sag), mid, ends[1].clone().lerp(mid, 0.6).add(sag), ends[1]}, [](double f) { return 0.0036 + 0.001 * sin(f * 60); }, chest, {.cols = 5});
    },
  });

  registerPart({
    .id = "shawl",
    .slot = "cape",
    .filed = filed("ancient medieval-modern wasteland"),
    .label = "Shawl",
    .frame = "feminine",
    .channels = {{"main", {.label = "Wool", .color = "#8a4a3c", .kind = "knit"}}, {"trim", {.label = "Border & fringe", .color = "#d9c9a3", .kind = "knit"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const bool ragged = c.ragged(), torn = c.torn();
      // a square folded cornerwise: round the shoulders, a point down the back, the ends knotted on the breast
      const auto cut = [=](double a) { return 1 - 0.8 * pow(abs(a), 1.15) - (torn ? 0.16 * smoothstep(0.1, 0.6, a) : 0) - (ragged ? 0.03 * noise1(a * 9 + 2) : 0); };
      const Cloak k = cloak(c, "main", "main", {.hemY = c.d.hipY + 0.1, .hemW = 0.21, .folds = 2, .foldDepth = 0.01, .lean = 0.03, .hemFn = cut, .cols = 22, .ink = "ink", .noYoke = true});
      const auto skinOf = [byHeight = capeSkin(c)](const Vec3& p) { return byHeight(p.y); };
      // a woven border inside the two edges, and the fringe hanging from them
      sheet(c.m("trim"), 2, c.n(32), [&](double u, double v, Vec3& out) { out = k.point(u * 1.9 - 0.95, lerp(0.8, 0.9, v), -0.0014); }, skinOf, Vec3(0, 0, -1));
      const int N = ragged ? 11 : 17;
      for (int i = 0; i < N; i++) {
        const double a = lerp(-0.92, 0.92, double(i) / (N - 1));
        if (torn && a > 0.1 && a < 0.6) continue;
        const Vec3 p0 = k.point(a, 0.985, -0.001);
        const double len = 0.03 + 0.008 * noise1(i * 3.7);
        sweep(c.m("trim"), {p0, p0.clone().add(Vec3(0.002 * sin(i * 2.3), -len * 0.55, -0.002)), p0.clone().add(Vec3(0.004 * sin(i * 2.3), -len, 0))}, [](double f) { return 0.0032 * (1 - 0.5 * f); }, skinOf, {.cols = 4, .caps = true});
      }
      // it lies round the neck and over the point of each shoulder, a little way down the arm
      const Drape dr = drape(c, k.gap + 0.0015, max(k.gap, armGapH(c) + 0.004) + 0.001, 0.1);
      const auto reach = [=](double phi) { return 0.13 + 0.075 * smoothstep(0.45, 0.95, abs(cos(phi))) + 0.025 * near(phi, BACK, 1.2) - 0.02 * near(phi, FRONT, 0.7) + (ragged ? 0.014 * noise1(phi * 9) : 0); };
      drapeSheet(c, "main", dr, [](double) { return 0.0; }, reach, [](double phi, double v) { return 0.0022 * sin(v * 9 + 1.5 * cos(phi * 2)) * v; }, {.rows = 11, .cols = 72});
      // the two ends come down over the collarbones to a knot, and hang a hand's length below it
      const double tK = t.m("chest", 0.075), gap = k.gap + 0.002;
      for (const double sgn : {1, -1}) strip(c, "main", [=](double f) { return FRONT + sgn * lerp(0.62, 0.05, pow(f, 0.8)); }, k.edge(FRONT + sgn * 0.62) + 0.01 / L, tK, gap, [](double f) { return lerp(0.1, 0.05, f); }, 0.006);
      Vec3 p, n;
      t.surf(tK, FRONT, p, n);
      ball(c.m("main"), xf({p.x + n.x * (gap + 0.012), p.y + n.y * (gap + 0.012), p.z + n.z * (gap + 0.012)}, {0, 0, 0}, {0.024, 0.018, 0.014}), c.rigid(Chest), {.rows = 6, .cols = 10});
      const double hang = torn ? 0.06 : 0.115;
      for (const double sgn : {1, -1}) {
        const double t1 = tK - (hang * (sgn > 0 ? 1 : 0.86)) / L;
        const Fallen l = hangStrip(c, "main", [=](double f) { return FRONT + sgn * (0.035 + 0.075 * f); }, tK - 0.004 / L, t1, gap + 0.005, [](double f) { return 0.036 + 0.026 * f; }, 0.005);
        fringe(c, "trim", l, (tK - t1) * L, ragged ? 2 : 5, 0.031, 0.026);
      }
    },
  });
}

void roundTheWaist() {
  registerPart({
    .id = "sash",
    .slot = "belt",
    .filed = filed("ancient medieval-steam"),
    .label = "Sash",
    .channels = {{"main", {.label = "Cloth", .color = "#a8322a"}}, {"trim", {.label = "Fringe", .color = "#e0b84a"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const BeltAt at = belt(c, "main", {.y = c.d.hipY + 0.088, .width = 0.092, .thick = 0.0065, .extra = 0.002});
      // the folds of a long cloth wound twice round: the first and the second end where the other covers them
      struct Fold { double dy; int from, to; };
      for (const Fold& fold : {Fold{0.022, 0, 30}, Fold{-0.004, 6, 41}, Fold{-0.026, 0, 41}}) {
        const auto lie = [&](int i) {
          const double th = (i / 40.0) * TAU;
          return at(th, 0.0006, fold.dy + 0.007 * sin(th * 2 + fold.dy * 90)).p;
        };
        List<Vec3> pts;
        for (int i = fold.from; i < fold.to; i++) pts.push_back(lie(i));
        sweep(c.m("ink"), pts, 0.0011, hipSkin(c, lie(0)), {.cols = 3});
      }
      // knotted on the left hip, the two ends hanging down the thigh
      constexpr double th = 28 * DEG;
      const Pt k = at(th, 0.006, 0);
      const Skin& hips = c.rigid(Hips);
      ball(c.m("main"), facing(k.p, k.n, {0.03, 0.034, 0.02}), hips, {.rows = 6, .cols = 10, .warp = [](Vec3& q) { q.x *= 1 + 0.25 * sin(q.y * 4); }});
      sweep(c.m("ink"), {at(th - 0.1, 0.022, 0.016).p, at(th, 0.027, -0.002).p, at(th + 0.1, 0.022, -0.018).p}, 0.0012, hips, {.cols = 3});
      const auto sk = belted(c, LeftBelt, k.p.y - 0.02, 0.05);
      const bool skirted = c.has("top", "skirted");
      for (const bool second : {false, true}) {
        if (c.torn() && second) continue;
        const double len = (second ? 0.2 : 0.27) * (c.ragged() && !second ? 0.8 : 1), dth = second ? 0.13 : -0.1;
        const Pt top = at(th + dth * 0.3, 0.008, -0.022);
        const Vec3 out = top.n.clone().setY(0).normalize(), side = Vec3().crossVectors(Y, out).normalize();
        const auto P = [&](double f) { return overSkirts(c, top.p.clone().add(Vec3(0, -len * f, 0)).addScaledVector(side, (second ? -1 : 1) * 0.03 * f).addScaledVector(out, 0.012 * sin(f * 2.4) + (skirted ? 0.015 * f : 0)), 0.006 + 0.006 * f); };
        sweep(c.m("main"), {P(0), P(0.25), P(0.5), P(0.75), P(1)}, [](double f) { return Girth(0.024 + 0.012 * f, 0.004); }, sk, {.cols = 6, .up = side});
        const auto crease = [&](double f) { return P(f).addScaledVector(out, 0.0045); };
        sweep(c.m("ink"), {crease(0.1), crease(0.4), crease(0.8)}, 0.001, sk, {.cols = 3});
        if (c.ragged()) continue;
        // a fringed end
        for (int j = 0; j < 6; j++) {
          const Vec3 e = P(1).addScaledVector(side, lerp(-0.03, 0.03, j / 5.0));
          sweep(c.m("trim"), {e, e.clone().add(Vec3(0.002 * cos(j * 2), -0.03, 0))}, 0.0028, sk, {.cols = 4, .caps = true});
        }
      }
    },
  });

  registerPart({
    .id = "swordbelt",
    .slot = "belt",
    .filed = filed("ancient medieval-steam"),
    .label = "Ring belt",
    .channels = {
      {"main", {.label = "Belt", .color = "#4a3020", .kind = "leather"}},
      {"edge", {.label = "Tooled edges", .color = "#2e1f15", .kind = "leather"}},
      {"metal", {.label = "Ring & studs", .color = "#b5ad98", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      constexpr double W = 0.058;
      const BeltAt at = belt(c, "main", {.y = c.d.hipY + 0.074, .width = W, .thick = 0.0055});
      const Skin& hips = c.rigid(Hips);
      // tooled borders
      for (const double dy : {W / 2 - 0.006, -W / 2 + 0.006}) {
        List<Vec3> pts;
        for (int i = 0; i < 40; i++) pts.push_back(at((i / 40.0) * TAU, 0.0002, dy).p);
        sweep(c.m("edge"), pts, 0.003, [&](const Vec3& p) { return hipSkin(c, p); }, {.closed = true, .cols = 4});
      }
      // a big ring for a buckle: the belt end is passed through, knotted round itself and left to hang
      const Pt f = at(FRONT, 0.004, 0);
      const Mat4 M = facing(f.p, f.n);
      const auto P = [&](double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(M); };
      List<Vec3> ring;
      for (int i = 0; i < 16; i++) ring.push_back(P(cos((i / 16.0) * TAU) * 0.036, sin((i / 16.0) * TAU) * 0.036, 0.002));
      sweep(c.m("metal"), ring, 0.0062, hips, {.closed = true, .cols = 6});
      sweep(c.m("main"), {P(0.05, 0, 0.002), P(0.03, 0.004, 0.009), P(0.008, 0.01, 0.012), P(-0.006, 0, 0.014)}, Girth(0.019, 0.0032), hips, {.cols = 5, .up = Vec3(0, 1, 0)});
      const double len = c.torn() ? 0.07 : 0.2, lean = c.has("top", "skirted") ? 0.02 : 0.006;
      const auto sk = belted(c, BeltFront, f.p.y - 0.01, 0.04);
      sweep(c.m("main"), {P(-0.006, 0.012, 0.013), P(-0.01, -0.03, 0.016), overSkirts(c, P(-0.006, -len * 0.5, 0.012 + lean * 0.5), 0.005), overSkirts(c, P(0, -len, 0.008 + lean), 0.005)}, [](double u) { return Girth(0.019 * (1 - 0.25 * smoothstep(0.85, 1, u)), 0.0032); }, sk, {.cols = 5, .caps = true, .up = Vec3(1, 0, 0).transformDirection(M)});
      if (!c.torn()) ball(c.m("metal"), facing(overSkirts(c, P(0, -len + 0.012, 0.012 + lean), 0.009), f.n, {0.012, 0.016, 0.004}), sk, {.rows = 4, .cols = 8});
      // studs round the rest
      constexpr int n = 12;
      for (int i = 0; i < n; i++) {
        if (c.ragged() && (i == 3 || i == 8 || i == 9)) continue;
        const Pt p = at(FRONT + 0.5 + ((i + 0.5) / n) * (TAU - 1), 0.0005, 0);
        stud(c.m("metal"), p.p, p.n, 0.0062, hipSkin(c, p.p), 0.004);
      }
    },
  });
}

// ---- harness, arms and legs ------------------------------------------------------------

void strappedOn() {
  registerPart({
    .id = "baldric",
    .slot = "harness",
    .filed = filed("ancient renaissance sail"),
    .label = "Baldric",
    .channels = {
      {"main", {.label = "Strap", .color = "#5a2e22", .kind = "leather"}},
      {"edge", {.label = "Edges", .color = "#2e1f15", .kind = "leather"}},
      {"metal", {.label = "Buckle & studs", .color = "#c9a44a", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const double gap = topGap(c) + (c.has("cape") ? 0.016 : 0.004);
      constexpr double HW = 0.034;
      // right shoulder to left hip and round the back
      constexpr double th0 = 172 * DEG;
      const double yHi = c.d.shoulderY + 0.046, yLo = c.d.hipY + 0.11, yc = (yHi + yLo) / 2, A = (yHi - yLo) / 2;
      const auto at = [&](double th, double off = 0) { return onTorso(c, th, yc + A * cos(th - th0), gap + off); };
      List<Pt> pts;
      constexpr int n = 44;
      for (int i = 0; i < n; i++) pts.push_back(at((double(i) / n) * TAU));
      const auto sk = torsoSkin(c);
      ribbon(c.m("main"), pts, HW, 0.0042, sk, true);
      // darker edges, a keeper and a big buckle on the chest
      for (const double s : {1, -1}) {
        List<Vec3> e;
        for (int i = 0; i < n; i++) {
          const Pt &a = pts[i], &b = pts[(i + 1) % n];
          const Vec3 tan = b.p.clone().sub(a.p).normalize(), side = Vec3().crossVectors(a.n, tan).normalize();
          e.push_back(a.p.clone().addScaledVector(side, s * (HW - 0.004)).addScaledVector(a.n, 0.0036));
        }
        sweep(c.m("edge"), e, 0.0034, sk, {.closed = true, .cols = 4});
      }
      const auto dirAt = [&](double th) { return at(th + 0.03).p.clone().sub(at(th - 0.03).p).normalize(); };
      constexpr double bTh = FRONT + 0.2;
      const Pt b = at(bTh, 0.004);
      const Vec3 run = dirAt(bTh), side = Vec3().crossVectors(b.n, run).normalize();
      const Mat4 M = Mat4().makeBasis(side, run, b.n).setPosition(b.p);
      const auto P = [&](double x, double y, double z = 0) { return Vec3(x, y, z).applyMatrix4(M); };
      constexpr double w = HW + 0.008;
      sweep(c.m("metal"), {P(-w, -0.026, 0.002), P(w, -0.026, 0.002), P(w, 0.026, 0.002), P(-w, 0.026, 0.002)}, 0.0052, sk, {.closed = true, .cols = 5});
      sweep(c.m("metal"), {P(0, -0.026, 0.004), P(0, 0.03, 0.007)}, 0.0034, sk, {.cols = 4, .caps = true});
      sweep(c.m("edge"), {P(-w + 0.003, 0.05, 0.003), P(w - 0.003, 0.05, 0.003)}, Girth(0.008, 0.003), sk, {.cols = 4, .up = run});
      // studs down the chest, and a pointed strap end
      for (int i = 0; i < 5; i++) {
        if (c.ragged() && (i == 1 || i == 3)) continue;
        const Pt p = at(bTh - 0.32 - i * 0.2, 0.0042);
        if (p.p.z > 0) stud(c.m("metal"), p.p, p.n, 0.0062, sk(p.p), 0.004);
      }
      if (!c.torn()) return;
      // slashed halfway through, front and back
      for (const double th : {FRONT - 0.5, FRONT + 3.3}) {
        const Pt p = at(th, 0.0046);
        const Vec3 t2 = dirAt(th), s2 = Vec3().crossVectors(p.n, t2).normalize();
        sweep(c.m("ink"), {p.p.clone().addScaledVector(s2, HW), p.p.clone().addScaledVector(s2, HW * 0.2).addScaledVector(t2, 0.012), p.p.clone().addScaledVector(s2, -HW * 0.3).addScaledVector(t2, 0.006)}, [](double f) { return 0.0024 * (1 - 0.7 * f); }, sk, {.cols = 3, .caps = true});
      }
    },
  });

  registerPart({
    .id = "vambraces",
    .slot = "arms",
    .filed = filed("ancient | medieval renaissance europe"),
    .label = "Vambraces",
    .channels = {
      {"main", {.label = "Plate", .color = "#8d9299", .kind = "metal"}},
      {"trim", {.label = "Edges", .color = "#b08d45", .kind = "metal"}},
      {"strap", {.label = "Straps", .color = "#33261c", .kind = "leather"}},
      {"rivets", {.label = "Rivets", .color = "#d6d2c4", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& arm = c.t.armL;
      const double AL = arm.length, g = armGapH(c, true), gUp = armGapH(c, false);
      constexpr double BACKSIDE = 180 * DEG, mid = 135 * DEG, W = 1.75;
      const double t0 = arm.m("elbow", 0.05), t1 = arm.m("wrist", -0.014);
      // a gutter-shaped plate over the outside of the forearm, flared at the elbow end
      const auto off = [=](double k, double th) {
        const double x = angDiff(th, 90 * DEG + (BACKSIDE - 90 * DEG) * 0.5) / W;
        return g + 0.005 + 0.006 * pow(max(0, 1 - x * x), 0.4) + 0.006 * smoothstep(0.2, 0, k) + 0.002 * smoothstep(0.85, 1, k);
      };
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("arm", side);
        c.loft("main", tube, {.from = t0, .to = t1, .rows = 22, .cols = 14, .theta = V2{mid - W, mid + W}, .offset = off, .lipStart = 0.005, .lipEnd = 0.004});
        for (const double f : {0, 1}) piping(c, "trim", tube, [&](double u) { return V2{lerp(t0, t1, f), mid + lerp(-W, W, u)}; }, off(f, mid) - 0.002 + (f ? 0 : 0.001), 0.0042, 12, 5);
        // a ridge along it, and two straps round the inside
        strokes(c, "ink", tube, off(0.5, mid) + 0.0012, {{lerp(t0, t1, 0.1), lerp(t0, t1, 0.9), mid, mid}}, {.width = 0.0014, .taper = false});
        for (const double f : {0.25, 0.75}) {
          if (c.ragged() && f > 0.5 && sgn < 0) continue;
          const double t = lerp(t0, t1, f), hw = 0.009 / AL;
          c.loft("strap", tube, {.from = t - hw, .to = t + hw, .cols = 10, .steps = 3, .theta = V2{mid + W - 0.1, mid + TAU - W + 0.1}, .offset = [=](double k) { return g - 0.004 + 0.0026 * sin(PI * k); }});
          rivets(c, "rivets", tube, t, {mid - W + 0.25, mid + W - 0.25}, off(f, mid - W + 0.25) + 0.001, 0.0042);
        }
        // a torn pair has lost the left elbow
        if (c.torn() && sgn > 0) return;
        // the elbow cop: a domed cap with a fan to guard the joint
        const double te = arm.m("elbow", -0.004);
        const Pt e = on(tube, te, BACKSIDE, max(g, gUp) + 0.004);
        const Skin sk = skinAt(tube, arm.m("elbow", 0.03));
        const Vec3 axis = on(tube, te + 0.03 / AL, BACKSIDE, 0).p.clone().sub(on(tube, te - 0.03 / AL, BACKSIDE, 0).p).normalize();
        const Mat4 M = Mat4().makeBasis(Vec3().crossVectors(axis, e.n).normalize(), axis, e.n).setPosition(e.p);
        ball(c.m("main"), M.clone().multiply(xf({0, 0, -0.012}, {0, 0, 0}, {0.043, 0.046, 0.03})), sk, {.rows = 6, .cols = 12, .warp = [](Vec3& q) { if (q.z < -0.2) q.z = -0.2; }});
        ball(c.m("trim"), M.clone().multiply(xf({0, 0, 0.014}, {0, 0, 0}, {0.012, 0.012, 0.008})), sk, {.rows = 4, .cols = 8});
        List<Vec3> rim;
        for (int i = 0; i < 14; i++) rim.push_back(Vec3(cos((i / 14.0) * TAU) * 0.043, sin((i / 14.0) * TAU) * 0.046, -0.017).applyMatrix4(M));
        sweep(c.m("trim"), rim, 0.0036, sk, {.closed = true, .cols = 4});
      });
    },
  });

  registerPart({
    .id = "greaves",
    .slot = "legs",
    .filed = filed("ancient | medieval renaissance europe | medieval-sail eastasia"),
    .label = "Greaves",
    .channels = {
      {"main", {.label = "Plate", .color = "#8d9299", .kind = "metal"}},
      {"trim", {.label = "Edges", .color = "#b08d45", .kind = "metal"}},
      {"strap", {.label = "Straps", .color = "#33261c", .kind = "leather"}},
      {"rivets", {.label = "Rivets", .color = "#d6d2c4", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double LL = leg.length;
      const PartDef* boots = c.wears("boots");
      const bool tall = boots && (boots->id == "buckled" || boots->id == "wrapped");
      const double g = shinGap(c) + (tall ? 0.004 : 0), knee = max(g, legGap(c, false));
      constexpr double W = 1.5;
      const double t0 = leg.m("knee", 0.07), t1 = leg.m("ankle", -0.05);
      // shaped to the shin: a keel down the front, swelling over the calf, flared at the ankle
      const auto off = [=](double k, double th) {
        const double x = angDiff(th, FRONT) / W;
        return g + 0.0045 + 0.0075 * pow(max(0, 1 - x * x), 0.35) + 0.004 * max(0, 1 - abs(x) * 5) + 0.004 * smoothstep(0.1, 0, k) + 0.004 * smoothstep(0.86, 1, k);
      };
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        c.loft("main", tube, {.from = t0, .to = t1, .rows = 26, .cols = 14, .theta = V2{FRONT - W, FRONT + W}, .offset = off, .lipStart = 0.006, .lipEnd = 0.005});
        for (const double f : {0, 1}) piping(c, "trim", tube, [&](double u) { return V2{lerp(t0, t1, f), FRONT + lerp(-W, W, u)}; }, off(f, FRONT + W) - 0.001, 0.0046, 12, 5);
        for (const double f : {0.22, 0.76}) {
          if (c.ragged() && f > 0.5 && sgn > 0) continue;
          const double t = lerp(t0, t1, f);
          strap(c, "strap", tube, t - 0.011 / LL, t + 0.011 / LL, g, 0.0034);
          rivets(c, "rivets", tube, t, {FRONT - W + 0.3, FRONT + W - 0.3}, off(f, FRONT - W + 0.3) + 0.001, 0.0046);
        }
        if (c.ragged()) strokes(c, "ink", tube, off(0.45, FRONT - 0.3) + 0.001, {{lerp(t0, t1, 0.35), lerp(t0, t1, 0.5), FRONT - 0.5 * sgn, FRONT - 0.2 * sgn}, {lerp(t0, t1, 0.44), lerp(t0, t1, 0.56), FRONT - 0.1 * sgn, FRONT - 0.32 * sgn}}, {.width = 0.0016});
        // a torn pair has lost the right knee
        if (c.torn() && sgn < 0) return;
        // the knee cop, with a wing on the outside
        const double tk = leg.m("knee", 0);
        const Pt e = on(tube, tk, FRONT, knee + 0.004);
        const Skin sk = skinAt(tube, leg.m("knee", 0.03));
        const Mat4 M = facing(e.p, e.n);
        ball(c.m("main"), M.clone().multiply(xf({0, 0.004, -0.02}, {0, 0, 0}, {0.052, 0.06, 0.04})), sk, {.rows = 6, .cols = 12, .warp = [](Vec3& q) { if (q.z < -0.1) q.z = -0.1; }});
        List<Vec3> trim;
        for (const auto& [x, z] : {V2{-0.9, 0.03}, V2{-0.5, 0.008}, V2{0, 0}, V2{0.5, 0.008}, V2{0.9, 0.03}}) trim.push_back(Vec3(x * 0.052, 0.004, 0.02 - z).applyMatrix4(M));
        sweep(c.m("trim"), trim, 0.004, sk, {.cols = 4, .caps = true});
        ball(c.m("main"), M.clone().multiply(xf({sgn * 0.052, 0.004, -0.03}, {0, sgn * 1.1, 0}, {0.03, 0.036, 0.006})), sk, {.rows = 4, .cols = 10});
        const double hw = 0.009 / LL;
        c.loft("strap", tube, {.from = tk - hw, .to = tk + hw, .cols = 12, .steps = 3, .theta = V2{FRONT + 1.2, FRONT + TAU - 1.2}, .offset = [=](double k) { return knee + 0.002 + 0.0026 * sin(PI * k); }});
      });
    },
  });
}

// ---- presets ---------------------------------------------------------------------------

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

void bring() {
  onTheBody();
  onTheLegs();
  onTheFeet();
  onTheHead();
  onTheFace();
  onTheShoulders();
  onTheHip();
  onTheBack();
  roundTheNeck();
  overTheShoulders();
  roundTheWaist();
  strappedOn();
}

}  // namespace

/** Original characters dressed from this file, mixed with the base catalogue. */
const Named<FlexoidConfig>& HISTORIC_PRESETS() {
  static const Named<FlexoidConfig> all{
    // knows forty songs, thirty of them about the same girl, and is owed supper in every inn on the road
    {"Minstrel", {
      .build = "slight",
      .features = "long",
      .body = {{"height", 1.76}, {"shoulders", 0.95}, {"waist", 0.92}, {"legs", 1.03}},
      .colors = {{"skin", "#e8c3a2"}, {"hair", "#3a2416"}, {"eyes", "#3f6a8a"}},
      .face = {.mouth = "smile", .brows = "thin", .lines = "none"},
      .parts = {
        {"hair", "long"},
        {"hat", dyed("feathered", {{"main", "#7a2a3a"}, {"feather", "#e6d9b0"}})},
        {"top", dyed("doublet", {{"main", "#7a2a3a"}, {"slash", "#d9b24a"}})},
        {"bottom", dyed("hose", {{"left", "#d9b24a"}, {"right", "#7a2a3a"}})},
        {"boots", "lowshoes"},
        {"back", "lute"},
      },
    }},
    // a forester who lives in what he made himself
    {"Woodsman", {
      .features = "square",
      .body = {{"height", 1.8}, {"shoulders", 1.04}, {"chest", 1.0}, {"waist", 0.94}, {"arms", 1.05}, {"legs", 1.02}, {"jaw", 1.02}, {"noseSize", 1.1}},
      .colors = {{"skin", "#d39c75"}, {"hair", "#7a4a26"}, {"eyes", "#4f7a4a"}},
      .face = {.mouth = "neutral", .brows = "thick", .eyes = "narrow", .stubble = "light", .lines = "light"},
      .parts = {
        {"hair", "short"},
        {"beard", "chops"},
        {"hat", dyed("feathered", {{"main", "#4a5f33"}, {"feather", "#c9772a"}})},
        {"top", dyed("peasant", {{"main", "#d6cbb0"}, {"jerkin", "#5a4a2c"}, {"cord", "#8a7448"}})},
        {"bottom", dyed("hose", {{"left", "#5a4a32"}, {"right", "#3f5a3a"}, {"lace", "#d6cbb0"}})},
        {"boots", dyed("wrapped", {{"main", "#8a7a5c"}, {"cord", "#3a2a1c"}})},
        {"gloves", dyed("fingerless", {{"main", "#4a3524"}})},
        {"back", dyed("bow", {{"main", "#9a6a34"}})},
        {"belt", dyed("swordbelt", {{"main", "#3f2c1e"}, {"metal", "#a8905e"}})},
        {"hip", dyed("pouches", {{"purse", "#4f5f3a"}})},
        {"neck", dyed("torc", {{"main", "#8a6a3a"}, {"ends", "#b08d45"}, {"gem", "#3f6a3a"}})},
        {"arms", "wraps"},
      },
      .condition = "worn",
    }},
    // a town's hired spear, in the town's colours
    {"Footman", {
      .features = "round",
      .body = {{"height", 1.88}, {"shoulders", 1.16}, {"chest", 1.14}, {"waist", 1.04}, {"belly", 0.2}, {"arms", 1.18}, {"legs", 1.12}, {"jaw", 1.14}, {"hands", 1.08}},
      .colors = {{"skin", "#e8b592"}, {"hair", "#3a2618"}, {"eyes", "#3d6b8c"}},
      .face = {.mouth = "frown", .brows = "angry", .eyes = "narrow", .stubble = "heavy", .lines = "heavy"},
      .parts = {
        {"hair", "buzz"},
        {"beard", "moustache"},
        {"hat", "kettle"},
        {"top", dyed("hauberk", {{"tabard", "#2f4a7a"}, {"stripe", "#e6e1d2"}})},
        {"bottom", dyed("breeches", {{"main", "#4a4038"}, {"stocking", "#2f4a7a"}})},
        {"boots", dyed("buckled", {{"main", "#2b2320"}, {"cuff", "#4a3524"}})},
        {"gloves", PartSelection{.id = "gauntlets"}},
        {"neck", "gorget"},
        {"shoulders", "pauldrons"},
        {"arms", "vambraces"},
        {"legs", "greaves"},
        {"belt", "swordbelt"},
        {"hip", dyed("scabbard", {{"scabbard", "#2f3a52"}})},
        {"back", PartSelection{.id = "shield"}},
      },
      .condition = "worn",
    }},
    // a blade for hire with expensive tastes
    {"Duelist", {
      .features = "heart",
      .body = {{"height", 1.76}, {"bust", 0.36}, {"waist", 0.84}, {"hips", 1.02}, {"shoulders", 0.94}, {"arms", 0.98}, {"legs", 1.06}, {"legLength", 1.05}, {"jaw", 0.86}, {"eyeSize", 1.08}, {"noseSize", 0.85}},
      .colors = {{"skin", "#eec1a0"}, {"hair", "#16110e"}, {"eyes", "#5a4a8a"}, {"mouth", "#a8424a"}},
      .face = {.mouth = "smile", .brows = "thin", .eyes = "tall", .lines = "none", .lashes = "full"},
      .parts = {
        {"hair", "ponytail"},
        {"hat", dyed("tricorn", {{"main", "#231f2b"}, {"trim", "#c9a94e"}, {"cockade", "#2f6a8a"}, {"feather", "#f2ecdc"}})},
        {"mask", dyed("domino", {{"main", "#231f2b"}, {"ribbon", "#2f6a8a"}, {"gem", "#7ac0e0"}})},
        {"top", dyed("doublet", {{"main", "#2f5a7a"}, {"slash", "#f2ecdc"}, {"trim", "#1b2531"}, {"buttons", "#c9a94e"}})},
        {"bottom", dyed("breeches", {{"main", "#2b2a33"}, {"stocking", "#f2ecdc"}, {"buckle", "#c9a94e"}})},
        {"boots", dyed("tall", {{"main", "#2b2320"}})},
        {"gloves", dyed("long", {{"main", "#e6dcc4"}})},
        {"neck", "jabot"},
        {"harness", dyed("baldric", {{"main", "#6a2a2a"}})},
        {"hip", dyed("scabbard", {{"scabbard", "#2b2a33"}, {"metal", "#c9a94e"}, {"grip", "#6a2a2a"}})},
        {"cape", dyed("capelet", {{"main", "#6a2a2a"}, {"lining", "#c9a94e"}})},
      },
    }},
    // a raider from the cold coast: everything he owns has been in a fight
    {"Reaver", {
      .features = "lean",
      .body = {{"height", 2.0}, {"shoulders", 1.32}, {"chest", 1.3}, {"waist", 1.12}, {"belly", 0.1}, {"arms", 1.5}, {"legs", 1.26}, {"jaw", 1.24}, {"hands", 1.16}, {"headSize", 0.96}, {"noseSize", 1.2}},
      .colors = {{"skin", "#c98f68"}, {"hair", "#b83a2a"}, {"eyes", "#7a8a5a"}},
      .face = {.mouth = "frown", .brows = "angry", .eyes = "narrow", .stubble = "heavy", .lines = "heavy"},
      .parts = {
        {"hair", "long"},
        {"beard", "full"},
        {"bottom", dyed("loincloth", {{"main", "#6a3f2a"}, {"trim", "#b08d45"}})},
        {"boots", dyed("wrapped", {{"main", "#6b5a48"}, {"cord", "#2e2219"}})},
        {"shoulders", dyed("mantle", {{"fur", "#4a4038"}})},
        {"neck", PartSelection{.id = "torc", .condition = "worn"}},
        {"back", PartSelection{.id = "axe", .condition = "ragged"}},
        {"belt", PartSelection{.id = "heavy"}},
        {"hip", "horn"},
        {"arms", "wraps"},
        {"legs", dyed("greaves", {{"main", "#5d6166"}, {"trim", "#4a3524"}})},
        {"wear", "battered"},
      },
      .condition = "torn",
    }},
    // nobody asks what is under the mask, or in the flasks
    {"PlagueDoctor", {
      .features = "long",
      .body = {{"height", 1.82}, {"shoulders", 0.9}, {"chest", 0.9}, {"waist", 0.86}, {"arms", 0.9}, {"legs", 0.94}, {"legLength", 1.05}, {"neckLength", 1.1}},
      .colors = {{"skin", "#f6d7c0"}, {"hair", "#9a9a9a"}, {"eyes", "#4a3222"}},
      .face = {.mouth = "neutral", .brows = "worried", .eyes = "sleepy", .lines = "heavy"},
      .parts = {
        {"hair", "short"},
        {"hat", dyed("cowboy", {{"main", "#1e1b1a"}, {"band", "#3b2f27"}})},
        {"mask", "plague"},
        {"top", dyed("coat", {{"main", "#231f1e"}, {"shirt", "#4a4038"}, {"trim", "#3b2f27"}})},
        {"bottom", dyed("breeches", {{"main", "#1e1b1a"}, {"stocking", "#3b3532"}, {"band", "#3b2f27"}})},
        {"boots", dyed("buckled", {{"main", "#1b1614"}, {"cuff", "#2b2320"}, {"buckle", "#8a7a5c"}})},
        {"gloves", dyed("long", {{"main", "#3b2f27"}})},
        {"neck", dyed("amulet", {{"gem", "#b6f04a"}})},
        {"belt", dyed("swordbelt", {{"main", "#3b2f27"}, {"metal", "#8a7a5c"}})},
        {"hip", PartSelection{.id = "potions", .colors = {{"red", "#b6f04a"}, {"green", "#e0a22b"}, {"blue", "#c04ae0"}}, .condition = "worn"}},
        {"back", dyed("staff", {{"crystal", "#b6f04a"}, {"wrap", "#3b2f27"}})},
      },
      .condition = "ragged",
    }},
    // buys in one town, sells in the next, and haggles in both
    {"Caravaneer", {
      .features = "hawk",
      .body = {{"height", 1.68}, {"shoulders", 1.05}, {"chest", 1.16}, {"waist", 1.42}, {"hips", 1.24}, {"belly", 0.8}, {"arms", 1.24}, {"legs", 1.24}, {"jaw", 1.1}},
      .colors = {{"skin", "#96603f"}, {"hair", "#16110e"}, {"eyes", "#4a3222"}},
      .face = {.mouth = "smile", .brows = "thick", .eyes = "round", .stubble = "light", .lines = "light"},
      .parts = {
        {"beard", "goatee"},
        {"hat", dyed("turban", {{"main", "#e6dcc0"}, {"cap", "#2f6a6a"}, {"jewel", "#c0392b"}})},
        {"mask", dyed("veil", {{"main", "#2f6a6a"}, {"trim", "#c9a94e"}})},
        {"top", dyed("kimono", {{"main", "#c9772a"}, {"trim", "#7a3a1c"}, {"sash", "#2f6a6a"}, {"under", "#f2ecdc"}})},
        {"bottom", dyed("breeches", {{"main", "#e6dcc0"}, {"stocking", "#e6dcc0"}, {"band", "#7a3a1c"}})},
        {"boots", PartSelection{.id = "sandals"}},
        {"neck", dyed("amulet", {{"gem", "#ffb84a"}, {"beads", "#2f6a6a"}})},
        {"belt", dyed("sash", {{"main", "#2f6a6a"}, {"trim", "#c9a94e"}})},
        {"hip", dyed("lantern", {{"metal", "#8a6a3a"}})},
        {"back", dyed("bedroll", {{"main", "#8a2f3a"}, {"stripe", "#e6dcc0"}})},
        {"shoulders", dyed("epaulettes", {{"main", "#c9a94e"}, {"board", "#2f6a6a"}})},
      },
    }},
    // knows every stone of the glen, and whose grandfather stole which cow from whom
    {"Clansman", {
      .build = "athletic",
      .features = "heavy",
      .body = {{"height", 1.84}, {"shoulders", 1.12}, {"chest", 1.12}, {"arms", 1.1}, {"legs", 1.08}, {"jaw", 1.1}},
      .colors = {{"skin", "#e8b79a"}, {"hair", "#a8481e"}, {"eyes", "#4a6a7a"}},
      .face = {.mouth = "neutral", .brows = "thick", .eyes = "narrow", .lines = "light"},
      .parts = {
        {"hair", "long"},
        {"beard", "full"},
        {"hat", dyed("beret", {{"main", "#22304a"}})},
        {"top", dyed("tunic", {{"main", "#d9cfb8"}})},
        {"bottom", dyed("kilt", {{"main", "#2f4a3a"}, {"stripe", "#8a2f2a"}})},
        {"boots", "lowshoes"},
        {"belt", "heavy"},
        {"hip", "sporran"},
        {"legs", "wraps"},
        {"back", "shield"},
      },
    }},
  };
  return all;
}

}  // namespace fx::parts

namespace fx {
void bring_parts_historic() { parts::bring(); }
}  // namespace fx
