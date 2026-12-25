#include "scifi.h"

#include "../body/body.h"
#include "../config.h"
#include "../core/prims.h"
#include "../props/index.h"
#include "boots.h"
#include "bottoms.h"
#include "capes.h"
#include "drape.h"
#include "gear.h"
#include "glasses.h"
#include "gloves.h"
#include "hair.h"
#include "hats.h"
#include "lie.h"
#include "pockets.h"
#include "things.h"
#include "tops.h"

/**
 * Science fiction: space suits, powered armour, cyberpunk street wear and the
 * kit that goes with them. Hard panels with bevelled edges and drawn panel
 * lines, ribbed rubber at the joints, hoses, and lights in a `glow` channel
 * (recolour that one channel and a friendly suit turns hostile). A torn piece
 * has dead lights, panels missing over the ribbed under-suit and loose cables.
 */
namespace fx::parts {

using tops::Fit, gear::Gap, gear::Y, gear::on, hair::smooth, hair::stand, scifi::block, scifi::strip;

namespace {

constexpr Vec3 X(1, 0, 0), Z(0, 0, 1);

const ChannelDef GLOW{.label = "Lights", .color = "#45d6ff", .kind = "glow"};
const ChannelDef PANEL_INK{.label = "Panel lines", .color = "#15171b", .kind = "felt"};

}  // namespace

Str lit(Ctx& c, const Str& dead, double n) { return c.torn() || (c.ragged() && c.rand(40 + n) < 0.3) ? dead : "glow"; }
bool lost(Ctx& c, double n, double chance) { return c.torn() && c.rand(n) < chance; }

void bellows(Ctx& c, const Str& channel, const AnyTube& tube, double t0, double t1, const Over& base, double depth, double pitch, const LoftOpts& o) {
  const Tube& tb = tube.in(c);
  const int n = static_cast<int>(max(2, round(((t1 - t0) * tb.length) / pitch)));
  LoftOpts l = o;
  if (!l.from) l.from = t0;
  if (!l.to) l.to = t1;
  if (!l.ks) {
    l.ks.emplace();
    for (int i = 0; i <= n * 4; i++) l.ks->push_back(double(i) / (n * 4));
  }
  if (!l.offset) l.offset = [=](double k, double th, double t) { return base(th, t) + depth * pow(abs(sin(PI * k * n)), 0.6); };
  c.loft(channel, tb, l);
}

void panel(Ctx& c, const Str& channel, const AnyTube& tube, double t0, double t1, double th0, double th1, const Over& base, const PanelOpts& o) {
  const Tube& tb = tube.in(c);
  const double thick = o.thick;
  const double len = abs(t1 - t0) * tb.length;
  const double bt = min(0.3, o.bevel / max(1e-4, len));
  const double rows = o.rows ? *o.rows : max(1, round(len / 0.035));
  Doubles ks{0, bt};
  for (int i = 1; i < rows; i++) ks.push_back(lerp(bt, 1 - bt, i / rows));
  ks.push_back(1 - bt), ks.push_back(1);
  const double cols = c.n(o.cols);
  c.loft(channel, tb, {
    .from = min(t0, t1),
    .to = max(t0, t1),
    .cols = static_cast<int>(o.cols),
    .ks = ks,
    .theta = V2{th0, th1},
    .offset = [=, shape = o.shape](double k, double th, double t) {
      const double u = (th - th0) / (th1 - th0);
      const double e = min(1, min(u, 1 - u) * cols + 1e-6) * min(1, min(k, 1 - k) / bt + 1e-6);
      return base(th, t) - 0.003 + (thick + 0.003) * e + (shape ? shape(u, k) * e : 0);
    },
  });
}

namespace {

/** A band whose cross-section is drawn point by point: `prof` lists [k, height] along it. */
void profiled(Ctx& c, const Str& channel, const AnyTube& tube, double t0, double t1, const Over& base, const List<V2>& prof, const LoftOpts& o = {}) {
  LoftOpts l = o;
  if (!l.from) l.from = t0;
  if (!l.to) l.to = t1;
  if (!l.ks) {
    l.ks.emplace();
    for (const V2& q : prof) l.ks->push_back(q[0]);
  }
  if (!l.offset)
    l.offset = [=](double k, double th, double t) {
      double h = 0;
      for (const V2& q : prof) if (q[0] == k) h = q[1];
      return base(th, t) + h;
    };
  c.loft(channel, tube.in(c), l);
}
/** The usual machined ring, so high: two shoulders and a groove. */
List<V2> ring(double h) {
  List<V2> all{{0, 0}, {0.1, 1}, {0.36, 1}, {0.44, 0.6}, {0.56, 0.6}, {0.64, 1}, {0.9, 1}, {1, 0}};
  for (V2& q : all) q[1] *= h;
  return all;
}

}  // namespace

void scifi::strip(Ctx& c, const Str& channel, const AnyTube& tube, const Path& path, const Over& off, double halfW, int n, double thick) {
  const Tube& tb = tube.in(c);
  const auto lift = &tb == &c.t.torso ? shoulderLift(c) : decltype(shoulderLift(c))();
  List<Pt> pts;
  List<Skin> skins;
  for (int i = 0; i <= n; i++) {
    const auto [t, th] = path(double(i) / n);
    Vec3 p, nn;
    tb.surf(t, th, p, nn);
    pts.push_back({p.clone().addScaledVector(nn, off(th, t) + (lift ? lift(th, t, nullptr, nullptr) : 0)), nn});
    skins.push_back(skinAt(tb, t));
  }
  ribbon(c.m(channel), pts, halfW, thick, [&](const Vec3& q) {
    int best = 0;
    double bd = INF;
    for (int i = 0; i <= n; i++) {
      const double dd = q.distanceToSquared(pts[i].p);
      if (dd < bd) bd = dd, best = i;
    }
    return skins[best];
  });
}

namespace {

/** Panel lines: the outline of a rectangle on a tube, and loose lines, drawn as even strokes. */
void lines(Ctx& c, const Str& channel, const AnyTube& tube, const Over& off, const List<Stroke>& list, double width = 0.0017) { strokes(c, channel, tube, off, list, {.width = width, .taper = false}); }
List<Stroke> rect(double t0, double t1, double a0, double a1) { return {{t0, t0, a0, a1}, {t1, t1, a0, a1}, {t0, t1, a0, a0}, {t0, t1, a1, a1}}; }

/** A hose or cable through some points; `ribs` corrugates it. */
void hose(Sink& sink, const List<Vec3>& keys, double r, const SkinAlong& skin, bool ribs = true, int sub = 4) {
  const List<Vec3> pts = smooth(keys, sub);
  const int n = static_cast<int>(pts.size()) - 1;
  sweep(sink, pts, [&](double f) { return ribs ? r * (1 + 0.16 * cos(round(f * n) * PI)) : r; }, skin, {.cols = 6, .caps = true});
}

}  // namespace

void port(Sink& sink, const Vec3& pos, const Vec3& dir, double r, double len, const Skin& skin, int cols) {
  lathe(sink, {{r * 1.3, 0}, {r * 1.3, len * 0.3}, {r, len * 0.4}, {r, len}, {r * 0.65, len}, {r * 0.65, len * 0.5}}, stand(pos, dir, {1, 1, 1}, abs(dir.z) > 0.9 ? Y : Z), skin, {.cols = cols});
}

void lamp(Ctx& c, const Pt& at, const Vec3& up, double w, double h, const Skin& skin, const Str& housing, const Str& glow, double d) {
  slab(c.m(housing), at, up, w + 0.007, h + 0.007, d, skin, {.square = 0.86, .rows = 4, .cols = 8});
  slab(c.m(glow), {at.p.clone().addScaledVector(at.n, d * 0.8), at.n}, up, w, h, d * 0.55, skin, {.square = 0.8, .rows = 4, .cols = 8});
}

void scifi::block(Sink& sink, const Pt& at, const Vec3& up, double w, double h, double d, const Skin& skin, double square) { slab(sink, at, up, w, h, d, skin, {.square = square, .rows = 6, .cols = 12}); }

namespace {

/** A point in the frame of something lying on a surface: x across, y up, z out. */
auto inFrame(const Mat4& m) {
  return [m](double x, double y, double z = 0) { return Vec3(x, y, z).applyMatrix4(m); };
}

bool wearsId(Ctx& c, std::string_view slot, std::string_view id) {
  const PartDef* p = c.wears(slot);
  return p && p->id == id;
}
/** Boots that are made to go over a suit's leg. */
bool overBoots(Ctx& c) {
  const PartDef* b = c.wears("boots");
  return b && (b->id == "magboots" || b->id == "sabatons");
}

/** Gap for things on an arm, also over this file's tops (the shared armGap knows the classic tops by name). */
double armOver(Ctx& c, bool fore = false, bool gloves = true) {
  double g = armGap(c, fore);
  if (c.has("top", "outer")) g = max(g, LAYER.outer + 0.007);
  else if (c.has("top", "sleeves")) g = max(g, LAYER.top + 0.006);
  if (fore && gloves && wearsId(c, "gloves", "eva")) g = max(g, 0.03);
  return g;
}
/** The same for a leg: `low` is at or below the knee. */
double legOver(Ctx& c, bool low = false) {
  double g = low ? shinGap(c) : legGap(c, low);
  if (wearsId(c, "bottom", "eva")) g = max(g, 0.032);
  else if (wearsId(c, "bottom", "exolegs")) g = max(g, 0.027);
  if (low && overBoots(c)) g = max(g, 0.03);
  return g;
}

/** `[one, ...more]` */
List<Cover> all(const Cover& one, const List<Cover>& more = {}) {
  List<Cover> l{one};
  l.insert(l.end(), more.begin(), more.end());
  return l;
}

/** Position, a roll about z, and a scale. */
Mat4 xfm(const V3& p, double rz, const V3& s) { return Mat4().makeTranslation(p[0], p[1], p[2]).multiply(Mat4().makeRotationZ(rz)).scale(Vec3(s[0], s[1], s[2])); }
/** An angular armour cap over the point of a shoulder. */
void shoulderCap(Ctx& c, const Str& channel, double sgn, double R, const Skin& skin, double lift = 0.012) {
  const Dims& d = c.d;
  ball(c.m(channel), xfm({sgn * (d.shX + 0.006), d.shoulderY + lift, 0}, -sgn * 0.3, {R * 1.14, R * 0.9, R * 1.2}), skin, {
    .rows = 8,
    .cols = 12,
    .warp = [](Vec3& q) {
      // chamfered rather than round, and cut off flat underneath
      q.multiplyScalar(1 / max(abs(q.x), abs(q.y) * 1.08, abs(q.z), 0.74));
      if (q.y < 0) q.y *= 0.35;
    },
  });
}

/** A flat strap through points that carry the surface normal it lies on. */
void webbing(Sink& sink, const List<Pt>& pts, double halfW, double thick, const SkinAt& skin) { ribbon(sink, pts, halfW, thick, skin); }

// ---- tops ----------------------------------------------------------------------------

void bringTops() {
  registerPart({
    .id = "spacesuit",
    .slot = "top",
    .filed = filed("scifi"),
    .label = "EVA suit",
    .tags = {"armor", "thicksleeves"},
    .channels = {
      {"main", {.label = "Shell", .color = "#e6e3da", .kind = "cloth"}},
      {"joint", {.label = "Bellows & hoses", .color = "#6c747d", .kind = "rubber"}},
      {"metal", {.label = "Rings & control box", .color = "#a3abb5", .kind = "metal"}},
      {"patch", {.label = "Patch & stripes", .color = "#c8452f", .kind = "cloth"}},
      {"glow", GLOW},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const Tube& arm = c.t.armL;
      const double AL = arm.length;
      const double A = LAYER.armor + 0.004;
      const Ease ease = torsoEase(c, 0.7, t.m("hips"), t.m("chest"), 0.024);
      const Fit fit = [=](double th, double tt) { return A + ease(th, tt); };
      const double ringT = t.m("neckBase", -0.014);
      const double w0 = t.m("belt", 0.014);
      const double w1 = t.m("waist", 0.045);
      const Skin& chest = c.rigid(Chest);
      // hard upper torso, the waist bellows, and the hip section the legs lock into
      c.loft("main", "torso", {.from = w1 - 0.012 / L, .to = ringT, .rows = 34, .cols = 32, .offset = [=](double, double th, double tt) { return fit(th, tt); }, .lipStart = 0.012});
      bellows(c, "joint", "torso", w0, w1, [=](double th, double tt) { return fit(th, tt) - 0.009; }, 0.007, 0.021, {.cols = 32});
      c.loft("main", "torso", {.from = t.m("hips", 0.02), .to = w0 + 0.014 / L, .cols = 32, .steps = 5, .offset = [=](double, double th, double tt) { return fit(th, tt) - 0.002; }, .lipStart = 0.01, .lipEnd = 0.01});
      profiled(c, "metal", "torso", w0 - 0.006 / L, w0 + 0.02 / L, [=](double th, double tt) { return fit(th, tt) - 0.002; }, ring(0.0065), {.cols = 32});
      // the neck ring a helmet locks onto, and the rubber dam that closes it to the neck
      profiled(c, "metal", "torso", ringT - 0.016 / L, ringT + 0.028 / L, A - 0.002, {{0, 0}, {0.08, 0.02}, {0.34, 0.024}, {0.44, 0.017}, {0.56, 0.017}, {0.66, 0.024}, {0.92, 0.022}, {1, 0.006}}, {.cols = 32});
      c.loft("joint", "torso", {.from = ringT + 0.024 / L, .to = ringT + 0.04 / L, .cols = 24, .steps = 3, .offset = [=](double k) { return lerp(A + 0.008, 0.0055, k); }});
      // seams: round the arm openings, across the chest, down the back
      lines(c, "ink", "torso", [=](double th, double tt) { return fit(th, tt) + 0.0012; }, {
        {t.m("chest", 0.055), t.m("chest", 0.055), FRONT - 0.95, FRONT + 0.95},
        {t.m("shoulder", -0.03), t.m("shoulder", -0.03), BACK - 1.0, BACK + 1.0},
        {w1 + 0.01 / L, t.m("shoulder", -0.03), BACK, BACK},
      });
      // the control box on the chest: a display, three keys, a dial, and two hose ports underneath
      const double by = c.d.chestY + 0.03;
      const double tb = t.tOf(by);
      const double k = clamp(t.ring(t.m("chest")).r[0] / 0.2, 0.8, 1.25);
      const double bw = 0.176 * k;
      const double bh = 0.108;
      const double bd = 0.028;
      const Pt bx = on(t, tb, FRONT, fit(FRONT, tb) - 0.004);
      block(c.m("metal"), bx, Y, bw, bh, bd, chest, 0.93);
      const Mat4 m = frame(bx, Y, bd);
      const auto P = inFrame(m);
      const auto face = [&](double x, double y) { return Pt{P(x, y, -0.002), bx.n}; };
      lamp(c, face(-0.022 * k, 0.02), Y, 0.064 * k, 0.022, chest, "joint", lit(c, "joint", 0));
      for (int i = 0; i < 3; i++) lamp(c, face((-0.046 + i * 0.024) * k, -0.02), Y, 0.012, 0.012, chest, "joint", i == 2 ? "patch" : lit(c, "joint", 1 + i), 0.0045);
      lathe(c.m("joint"), {{0.016, 0}, {0.016, 0.007}, {0.012, 0.012}, {0, 0.012}}, stand(P(0.046 * k, -0.004, -0.002), bx.n, {1, 1, 1}, Y), chest, {.cols = 10});
      box(c.m("patch"), m.clone().multiply(Mat4().makeTranslation(0.046 * k, -0.004, 0.011)), {0.004, 0.024, 0.004}, chest);
      const auto skin = torsoSkin(c);
      for (const double s : {1, -1}) {
        const Vec3 root = P(s * bw * 0.3, -bh / 2 + 0.006, -bd * 0.8);
        const Vec3 dir = Vec3(s * 0.45, -1, 0.1).normalize();
        port(c.m("metal"), root, dir, 0.011, 0.024, chest);
        const Vec3 tip = root.clone().addScaledVector(dir, 0.02);
        // one hose of a torn suit has come away and hangs from its port
        const bool loose = s > 0 && c.torn();
        const double th = FRONT - s * 0.62;
        const Pt end = on(t, w0 + 0.03 / L, th, fit(th, w0) + 0.004);
        const List<Vec3> keys = loose
          ? List<Vec3>{tip, tip.clone().add(Vec3(s * 0.016, -0.03, 0.022)), tip.clone().add(Vec3(s * 0.024, -0.085, 0.03)), tip.clone().add(Vec3(s * 0.012, -0.135, 0.022))}
          : List<Vec3>{tip, tip.clone().addScaledVector(dir, 0.03).add(Vec3(0, 0, 0.012)), on(t, lerp(tb, w0, 0.6), th, fit(th, lerp(tb, w0, 0.6)) + 0.02).p, end.p.clone().add(Vec3(0, 0.012, 0.004))};
        hose(c.m("joint"), keys, 0.0085, loose ? SkinAlong(chest) : SkinAlong(skin));
        port(c.m("metal"), end.p.clone().add(Vec3(0, -0.014, -0.004)), Vec3(0, 1, 0.12).normalize(), 0.011, 0.02, skinAt(t, w0));
      }
      // mission patch on the left breast, a name tape on the right
      const Off pf = [=](double, double th, double tt) { return fit(th, tt); };
      patch(c, "patch", "torso", t.tOf(by + 0.072), t.tOf(by + 0.126), FRONT - 0.78, FRONT - 0.34, pf, 0.0018, 4);
      patch(c, "metal", "torso", t.tOf(by + 0.088), t.tOf(by + 0.112), FRONT + 0.3, FRONT + 0.8, pf, 0.0014, 3);
      // arms: hard segments between bellows at the shoulder and the elbow, a locking ring at the wrist
      const double S = 0.021;
      shoulderCaps(c, "main", S, [=] { return ringT; }, true);
      const double sh = arm.m("shoulder");
      const double el = arm.m("elbow");
      const double wr = arm.m("wrist", -0.012);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("arm", side);
        c.loft("main", tube, {.from = 0, .to = sh + 0.02 / AL, .rows = 24, .offset = S - 0.002, .lipEnd = 0.007});
        bellows(c, "joint", tube, sh + 0.012 / AL, sh + 0.072 / AL, S - 0.007, 0.0075, 0.015);
        c.loft("main", tube, {.from = sh + 0.064 / AL, .to = el - 0.048 / AL, .rows = 24, .offset = [=](double q) { return S + 0.003 * sin(PI * q); }, .lipStart = 0.008, .lipEnd = 0.008});
        bellows(c, "joint", tube, el - 0.056 / AL, el + 0.056 / AL, S - 0.007, 0.0075, 0.016);
        c.loft("main", tube, {.from = el + 0.048 / AL, .to = wr - 0.018 / AL, .rows = 24, .offset = [=](double q) { return S + 0.002 - 0.003 * q; }, .lipStart = 0.008, .lipEnd = 0.008});
        profiled(c, "metal", tube, wr - 0.03 / AL, wr + 0.004 / AL, S - 0.006, ring(0.008));
        c.loft("joint", tube, {.from = wr, .to = arm.m("wrist", 0.004), .steps = 3, .offset = [=](double q) { return lerp(S - 0.002, 0.0055, q); }});
        // rank stripes round the upper arm, a checklist window on the left forearm
        const double b0 = arm.m("bicep", 0.01);
        for (const double dx : {0.0, 0.022}) band(c, "patch", tube, b0 + dx / AL, b0 + (dx + 0.013) / AL, S + 0.0035, 0.0012, {.steps = 3});
        lines(c, "ink", tube, S + 0.003, {{el + 0.07 / AL, el + 0.07 / AL, 0, TAU}});
        if (sgn > 0) {
          const double f0 = el + 0.09 / AL;
          const double f1 = wr - 0.05 / AL;
          panel(c, "metal", tube, f0, f1, 90 * DEG - 0.55, 90 * DEG + 0.55, S, {.thick = 0.005});
          panel(c, lit(c, "joint", 5), tube, lerp(f0, f1, 0.18), lerp(f0, f1, 0.82), 90 * DEG - 0.32, 90 * DEG + 0.32, S + 0.005, {.thick = 0.0015, .bevel = 0.002});
        }
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.03), c.t.torso.m("neckBase", 0.006)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "bodysuit",
    .slot = "top",
    .filed = filed("scifi"),
    .label = "Pilot bodysuit",
    .tags = {"skintight", "sleeves"},
    .channels = {
      {"main", {.label = "Suit", .color = "#262b36", .kind = "rubber"}},
      {"side", {.label = "Side panels", .color = "#8a2f3a", .kind = "cloth"}},
      {"trim", {.label = "Collar, cuffs & flex", .color = "#14161b", .kind = "rubber"}},
      {"glow", GLOW},
      {"ink", {.label = "Panel lines", .color = "#0c0d10", .kind = "felt"}},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const Tube& arm = c.t.armL;
      const double AL = arm.length;
      const double O = LAYER.top - 0.003;
      const double hem = t.m("hips", 0.03);
      const Line neck = [at = t.m("neckBase", 0.006)] { return at; };
      bodice(c, "main", hem, neck, O);
      // contrast panels down the flanks, from the hip to the armpit
      for (const double s : {0.0, PI}) c.loft("side", "torso", {.from = hem + 0.004 / L, .to = t.m("chest", 0.03), .rows = 26, .cols = 6, .theta = V2{s - 0.5, s + 0.5}, .offset = [=](double, double th) { return O + 0.0012 * min(1, (0.5 - abs(th - s)) * 12); }});
      // a raised collar, closed at the throat
      c.loft("trim", "torso", {.from = t.m("neckBase", -0.016), .to = t.m("neckMid", 0.016), .cols = 24, .steps = 6, .offset = [=](double k) { return lerp(O + 0.0015, 0.0052, smoothstep(0, 0.45, k)); }, .lipEnd = 0.004});
      const Str g = lit(c, "trim");
      // lines that follow the body: under the chest, down the stomach, in to the hips; shoulder blades and spine behind
      const double w = t.m("waist");
      lines(c, "ink", "torso", O + 0.0008, {{hem + 0.01 / L, t.m("neckBase", -0.018), FRONT, FRONT}, {hem + 0.01 / L, t.m("shoulder", 0.01), BACK, BACK}}, 0.0015);
      // (under a bust where there is one, not across it)
      const double under = c.rig.bust ? t.tOf(c.rig.bust->foldY - 0.006) : t.m("chest", -0.07);
      torsoStrokes(c, "ink", O + 0.0008, {
        {under, under + 0.025 / L, 0.06, 0.95},
        {w + 0.045 / L, w - 0.03 / L, 0.4, 0.34},
        {w - 0.03 / L, hem + 0.03 / L, 0.34, 0.75},
        {t.m("chest", 0.07), t.m("shoulder", 0.012), 0.55, 0.3},
      }, {.width = 0.0015, .taper = false, .bow = 0.004});
      torsoStrokes(c, "ink", O + 0.0008, {
        {t.m("chest", 0.06), t.m("chest", -0.05), 0.2, 0.62},
        {t.m("chest", -0.05), w + 0.0 / L, 0.62, 0.3},
        {w, hem + 0.03 / L, 0.3, 0.8},
      }, {.width = 0.0015, .taper = false, .bow = 0.004}, BACK);
      // piping: from the collar down either side of the chest and out along the edge of the side panels
      for (const double s : {1, -1}) {
        strip(c, g, "torso", [&](double f) { return V2{lerp(t.m("neckBase", -0.02), t.m("chest", -0.04), f), FRONT + s * lerp(0.26, 0.5, f * f)}; }, O + 0.0006, 0.0038, 8);
        strip(c, g, "torso", [&](double f) { return V2{lerp(t.m("chest", -0.04), hem + 0.05 / L, f), FRONT + s * lerp(0.5, 1.02, sin((f * PI) / 2))}; }, O + 0.0008, 0.0038, 10);
        strip(c, g, "torso", [&](double f) { return V2{lerp(t.m("shoulder", -0.02), w, f), BACK + s * lerp(0.5, 0.2, f)}; }, O + 0.0006, 0.0038, 8);
      }
      const double wrist = arm.m("wrist", -0.01);
      const Fit sl = fitted(c, O + 0.0005, {.tight = 0.0048, .slack = 0.0006});
      fittedSleeves(c, "main", wrist, sl, {.lip = 0.004, .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double el = arm.m("elbow");
        // a stripe along the top of the arm with a lit edge, flex ribbing behind the elbow, drawn seams
        c.loft("side", tube, {.from = arm.m("shoulder", 0.03), .to = wrist - 0.04 / AL, .rows = 24, .cols = 4, .theta = V2{90 * DEG - 0.3, 90 * DEG + 0.3}, .offset = [=](double, double th, double tt) { return sl(th, tt) + 0.001 * min(1, (0.3 - abs(th - 90 * DEG)) * 14); }});
        strip(c, g, tube, [&](double f) { return V2{lerp(arm.m("shoulder", 0.03), wrist - 0.04 / AL, f), 90 * DEG - 0.4}; }, [=](double th, double tt) { return sl(th, tt) + 0.0006; }, 0.0038, 12);
        bellows(c, "trim", tube, el - 0.03 / AL, el + 0.036 / AL, [=](double th, double tt) { return sl(th, tt) + 0.0004; }, 0.0026, 0.011, {.cols = 6, .theta = V2{115 * DEG, 245 * DEG}});
        lines(c, "ink", tube, sl, {{arm.m("shoulder", 0.018), arm.m("shoulder", 0.018), 0, TAU}, {arm.m("bicep", 0.03), arm.m("bicep", 0.045), 200 * DEG, 340 * DEG}, {el + 0.06 / AL, el + 0.075 / AL, -30 * DEG, 60 * DEG}}, 0.0014);
      });
      if (!c.ragged()) cuffs(c, "trim", wrist, sl(0, wrist) + 0.0004, 0.03, 0.0026);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.03), c.t.torso.m("neckBase", 0.0)), armCover(c.t.armL.m("wrist", -0.01))); },
  });

  registerPart({
    .id = "exo",
    .slot = "top",
    .filed = filed("scifi"),
    .label = "Exo armour",
    .tags = {"armor", "thicksleeves"},
    .channels = {
      {"main", {.label = "Plates", .color = "#66727f", .kind = "metal"}},
      {"trim", {.label = "Frame & spine", .color = "#2b3038", .kind = "metal"}},
      {"under", {.label = "Under-suit", .color = "#1c1e22", .kind = "rubber"}},
      {"accent", {.label = "Markings", .color = "#d98a2b", .kind = "plastic"}},
      {"glow", GLOW},
      {"ink", PANEL_INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const Tube& arm = c.t.armL;
      const double AL = arm.length;
      const Dims& d = c.d;
      const double U = LAYER.top - 0.003;
      const double A = LAYER.armor - 0.005;
      const double hem = t.m("hips", 0.03);
      const double belt = t.m("belt", 0.012);
      const double ribs = t.m("ribs", 0.0);
      const Line neck = [at = t.m("neckBase", 0.0)] { return at; };
      const Skin& chest = c.rigid(Chest);
      // the under-suit: ribbed at the waist, the neck and the elbows
      c.loft("under", "torso", {.from = hem, .to = belt + 0.004 / L, .steps = 5, .offset = U, .lipStart = 0.007});
      bellows(c, "under", "torso", belt, ribs + 0.012 / L, U, 0.004, 0.013, {.cols = 32});
      c.loft("under", "torso", {.from = [=] { return ribs + 0.008 / L; }, .to = neck, .rows = 14, .offset = U});
      bellows(c, "under", "torso", t.m("neckBase", -0.008), t.m("neckMid", 0.012), 0.003, 0.003, 0.009, {.cols = 20});
      const double wrist = arm.m("wrist", -0.012);
      const Fit usl = fitted(c, U, {.tight = 0.003, .slack = 0.002});
      fittedSleeves(c, "under", wrist, usl, {.neck = neck});
      // cuirass: two slabs of chest either side of a channel that holds the core
      const Line lower = [t = &t](double th) { return t->m("ribs", -0.014 + 0.045 * near(th, FRONT, 1.0) + 0.03 * near(th, BACK, 0.9)); };
      const double c1 = t.m("collar", 0.006);
      const double pecLo = t.m("chest", -0.1);
      const double pecHi = t.m("shoulder", -0.005);
      const Fit plate = [=](double th, double tt) {
        const double pec = sqrt(near(th, FRONT + 0.5, 0.5) + near(th, FRONT - 0.5, 0.5)) * smoothstep(pecLo, pecLo + 0.03 / L, tt) * (1 - smoothstep(pecHi - 0.03 / L, pecHi, tt));
        const double blade = sqrt(near(th, BACK + 0.55, 0.45) + near(th, BACK - 0.55, 0.45)) * smoothstep(pecLo + 0.02 / L, pecLo + 0.05 / L, tt) * (1 - smoothstep(pecHi - 0.03 / L, pecHi, tt));
        return A + 0.009 * pec + 0.005 * blade;
      };
      c.loft("main", "torso", {.from = lower, .to = c1, .cols = 52, .steps = 18, .offset = [=](double, double th, double tt) { return plate(th, tt); }, .lipStart = 0.01, .lipEnd = 0.008});
      const Fit edge = [=](double th, double tt) { return plate(th, tt) + 0.0012; };
      torsoStrokes(c, "ink", edge, {
        {t.m("chest", -0.085), t.m("chest", -0.085), 0.16, 0.98},
        {t.m("chest", -0.085), t.m("shoulder", -0.02), 0.98, 0.9},
        {t.m("shoulder", -0.02), t.m("shoulder", -0.02), 0.9, 0.2},
      }, {.width = 0.0018, .taper = false});
      torsoStrokes(c, "ink", edge, {{t.m("chest", -0.07), t.m("shoulder", -0.03), 0.16, 0.16}, {t.m("chest", -0.06), t.m("chest", -0.06), 0.2, 0.95}}, {.width = 0.0018, .taper = false}, BACK);
      // the core: a lit hexagon in the breastbone, and a painted flash on the left chest
      const double tc = t.m("chest", -0.01);
      const Pt core = on(t, tc, FRONT, plate(FRONT, tc) - 0.001);
      const Mat4 cm = stand(core.p, core.n, {1, 1, 1}, Y);
      lathe(c.m("trim"), {{0.034, 0}, {0.034, 0.008}, {0.026, 0.012}, {0.024, 0.007}}, cm, chest, {.cols = 6});
      lathe(c.m(lit(c, "under", 0)), {{0.024, 0.006}, {0.018, 0.0095}, {0, 0.0095}}, cm, chest, {.cols = 6});
      panel(c, "accent", "torso", t.m("chest", 0.01), t.m("chest", 0.04), FRONT - 0.92, FRONT - 0.42, plate, {.thick = 0.0018, .bevel = 0.003});
      // stomach: three lames, each lapping the one below, between the struts of the frame
      for (int i = 0; i < 3; i++) {
        if (i == 1 && lost(c, 2)) continue;
        const double a = lerp(belt + 0.006 / L, ribs + 0.022 / L, double(i) / 3);
        const double b = lerp(belt + 0.006 / L, ribs + 0.022 / L, double(i + 1) / 3) + 0.008 / L;
        const double w = 0.6 + 0.09 * i;
        panel(c, "main", "torso", a, b, FRONT - w, FRONT + w, U + 0.004, {.thick = 0.007 + 0.0025 * i, .bevel = 0.006, .cols = 10});
      }
      for (const double s : {0.0, PI}) {
        panel(c, "trim", "torso", belt - 0.012 / L, ribs + 0.03 / L, s - 0.2, s + 0.2, U + 0.004, {.thick = 0.009, .rows = 4, .cols = 6});
        const Pt ps = on(t, lerp(belt, ribs, 0.5), s, U + 0.014);
        lathe(c.m("main"), {{0.013, 0}, {0.013, 0.004}, {0.008, 0.007}, {0, 0.007}}, stand(ps.p, ps.n, {1, 1, 1}, Y), skinAt(t, lerp(belt, ribs, 0.5)), {.cols = 8});
      }
      profiled(c, "trim", "torso", belt - 0.022 / L, belt + 0.006 / L, U + 0.003, ring(0.0075), {.cols = 32});
      // spine: a stack of segments up the back to a power unit between the shoulder blades
      const double s0 = belt + 0.01 / L;
      const double s1 = t.m("chest", -0.075);
      for (int i = 0; i < 4; i++) {
        const double a = lerp(s0, s1, double(i) / 4);
        panel(c, "trim", "torso", a, a + (s1 - s0) / 4 - 0.007 / L, BACK - 0.19, BACK + 0.19, U + 0.004, {.thick = 0.011, .bevel = 0.007, .rows = 1, .cols = 6});
      }
      const double py = d.chestY + 0.075;
      const Pt pu = on(t, t.tOf(py), BACK, plate(BACK, t.tOf(py)) - 0.004);
      block(c.m("trim"), pu, Y, 0.12, 0.13, 0.012, chest, 0.9);
      const auto pm = inFrame(frame(pu, Y, 0.012));
      for (const double s : {1, -1}) slab(c.m(lit(c, "under", 1)), {pm(s * 0.032, 0.008, -0.001), pu.n}, Y, 0.014, 0.078, 0.003, chest, {.square = 0.8, .rows = 4, .cols = 8});
      box(c.m("accent"), frame({pm(0, -0.045, 0.001), pu.n}, Y), {0.07, 0.01, 0.004}, chest);
      // a collar guard, standing clear of the neck and open under the chin
      if (!lost(c, 3, 0.3))
        c.loft("main", "torso", {
          .from = t.m("collar", 0.0),
          .to = [t = &t](double th) { return t->m("neckBase", 0.012 + 0.03 * near(th, BACK, 1.9)); },
          .cols = 28,
          .steps = 6,
          .theta = V2{FRONT + 0.62, FRONT + TAU - 0.62},
          .offset = [=](double k) { return A - 0.004 + 0.024 * k * k; },
          .lipStart = 0.006,
          .lipEnd = 0.007,
        });
      // arms: lames and an angular cap on the shoulder, plates on the upper arm and forearm, a cop on the elbow
      const double r = arm.ring(arm.m("shoulder")).r[2];
      const double G = LAYER.top + 0.004;
      const double el = arm.m("elbow");
      c.sides([&](Side side, double sgn, SideBone bone) {
        const Tube& tube = c.tube("arm", side);
        bellows(c, "under", tube, el - 0.036 / AL, el + 0.036 / AL, [=](double th, double tt) { return usl(th, tt) + 0.0004; }, 0.0032, 0.012);
        const bool gone = sgn < 0 && lost(c, 4, 0.6);
        const auto lame = [&](double f0, double f1, double base) { c.loft("main", tube, {.from = arm.m("shoulder", f0), .to = arm.m("shoulder", f1), .steps = 4, .offset = [=](double k) { return base + 0.007 * k * k; }, .lipStart = 0.006, .lipEnd = 0.007}); };
        if (!gone) {
          shoulderCap(c, "main", sgn, r + A + 0.012, mixSkin({{bone("Deltoid"), 0.6}, {bone("Shoulder"), 0.4}}));
          lame(0.03, 0.09, A - 0.008);
        }
        lame(0.075, 0.125, A - 0.013);
        const double u0 = arm.m("bicep", 0.0);
        const double u1 = el - 0.05 / AL;
        panel(c, "main", tube, u0, u1, -28 * DEG, 208 * DEG, G, {.thick = 0.007, .bevel = 0.007, .cols = 10});
        if (sgn > 0) panel(c, "accent", tube, lerp(u0, u1, 0.2), lerp(u0, u1, 0.42), 30 * DEG, 150 * DEG, G + 0.007, {.thick = 0.0014, .bevel = 0.003});
        const double f0 = el + 0.052 / AL;
        const double f1 = wrist - 0.028 / AL;
        if (!(sgn > 0 && lost(c, 5, 0.5))) {
          panel(c, "main", tube, f0, f1, -42 * DEG, 222 * DEG, G, {.thick = 0.008, .bevel = 0.007, .cols = 10, .shape = [](double, double k) { return 0.004 * (1 - k); }});
          panel(c, lit(c, "under", 2 + (sgn > 0 ? 0 : 1)), tube, lerp(f0, f1, 0.16), lerp(f0, f1, 0.8), 90 * DEG - 0.13, 90 * DEG + 0.13, [=](double, double tt) { return G + 0.008 + 0.004 * (1 - (tt - f0) / (f1 - f0)); }, {.thick = 0.002, .bevel = 0.003, .cols = 2});
          lines(c, "ink", tube, G + 0.0095, {{lerp(f0, f1, 0.1), lerp(f0, f1, 0.9), 90 * DEG + 0.75, 90 * DEG + 0.6}, {lerp(f0, f1, 0.1), lerp(f0, f1, 0.9), 90 * DEG - 0.75, 90 * DEG - 0.6}});
        }
        profiled(c, "trim", tube, wrist - 0.03 / AL, wrist + 0.002 / AL, G, ring(0.006));
        const Pt ea = on(tube, el, 180 * DEG, G + 0.002);
        block(c.m("main"), ea, tube.axis, 0.07, 0.085, 0.016, skinAt(tube, el), 0.8);
        slab(c.m("trim"), {ea.p.clone().addScaledVector(ea.n, 0.014), ea.n}, tube.axis, 0.03, 0.036, 0.006, skinAt(tube, el), {.square = 0.7, .rows = 4, .cols = 8});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.03), c.t.torso.m("neckBase", -0.004)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "cyberjacket",
    .slot = "top",
    .filed = filed("scifi"),
    .label = "Cyber jacket",
    .tags = {"outer", "open", "thicksleeves"},
    .channels = {
      {"main", {.label = "Jacket", .color = "#23262d", .kind = "leather"}},
      {"panel", {.label = "Pads, collar & cuffs", .color = "#4a4f5a", .kind = "rubber"}},
      {"shirt", {.label = "Tee", .color = "#c9c8c0"}},
      {"trim", {.label = "Zip & display frame", .color = "#9aa0a8", .kind = "metal"}},
      {"glow", {.label = "Light strips", .color = "#ff3fa4", .kind = "glow"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const Tube& arm = c.t.armL;
      const double AL = arm.length;
      const double O = LAYER.outer;
      const double S = LAYER.top - 0.003;
      const double gap = 0.3;
      const double hem = t.m("waist", -0.012);
      const Str g = lit(c, "panel");
      // the tee underneath: only what shows in the opening and below the cropped hem
      const Line shirtNeck = neckline(c, 0.006);
      bodice(c, "shirt", t.m("hips", 0.035), shirtNeck, S, V2{FRONT - gap - 0.5, FRONT + gap + 0.5}, 28, 8);
      c.loft("shirt", "torso", {.from = t.m("hips", 0.035), .to = hem + 0.03 / L, .steps = 5, .offset = S, .lipStart = 0.007});
      collarTrim(c, "shirt", shirtNeck, S, 0.011);
      const double top = t.m("neckBase", -0.012);
      const Line line = [=] { return top; };
      const V2 th{FRONT + gap, FRONT + TAU - gap};
      bodice(c, "main", hem, line, O, th, 24);
      frontEdges(c, "main", hem, line, gap, O, LAYER.top, [] { return 0.0; }, 24);
      // a hard hem band with a light strip above it; zip tape and a strip of light down each edge
      band(c, "panel", "torso", hem - 0.002 / L, hem + 0.036 / L, O - 0.001, 0.0045, {.theta = th});
      strip(c, g, "torso", [&](double f) { return V2{hem + 0.047 / L, lerp(th[0] + 0.03, th[1] - 0.03, f)}; }, O + 0.0008, 0.0038, 28);
      for (const double s : {1, -1}) {
        piping(c, "trim", "torso", [&](double f) { return V2{lerp(hem + 0.004 / L, top - 0.01 / L, f), FRONT + s * (gap + 0.02)}; }, O + 0.0006, 0.0024, 12, 4);
        strip(c, g, "torso", [&](double f) { return V2{lerp(hem + 0.05 / L, top - 0.03 / L, f), FRONT + s * (gap + 0.085)}; }, O + 0.0008, 0.0038, 12);
      }
      // seams: side seams, a yoke across the back with a light strip under it, a spine seam
      const double yoke = t.m("shoulder", -0.05);
      lines(c, "ink", "torso", O + 0.001, {{hem + 0.04 / L, t.m("chest", 0.06), 0, 0}, {hem + 0.04 / L, t.m("chest", 0.06), PI, PI}, {yoke, yoke, BACK - 1.05, BACK + 1.05}, {hem + 0.05 / L, yoke, BACK, BACK}});
      strip(c, g, "torso", [&](double f) { return V2{yoke - 0.014 / L, lerp(BACK - 0.8, BACK + 0.8, f)}; }, O + 0.0008, 0.0038, 12);
      torsoStrokes(c, "ink", O + 0.0005, {{t.m("chest", 0.07), t.m("chest", 0.03), 1.35, 0.8}});
      // a breast panel with a status light
      const double bp = t.m("chest", 0.0);
      panel(c, "panel", "torso", bp, bp + 0.05 / L, FRONT + 0.48, FRONT + 0.98, O, {.thick = 0.003, .cols = 6});
      const Pt dot = on(t, bp + 0.036 / L, FRONT + 0.6, O + 0.0035);
      slab(c.m(g), dot, Y, 0.016, 0.007, 0.002, c.rigid(Chest), {.square = 0.8, .rows = 3, .cols = 6});
      // a high collar, standing higher on the left, open at the throat
      const Line high = [t = &t](double a) { return t->m("neckBase", 0.008 + 0.036 * near(a, 0.35, 1.7) + 0.012 * near(a, BACK, 1.0)); };
      c.loft("main", "torso", {
        .from = t.m("neckBase", -0.034),
        .to = high,
        .cols = 26,
        .steps = 6,
        .theta = V2{FRONT + 0.46, FRONT + TAU - 0.3},
        .offset = [=](double k) { return O - 0.003 + 0.02 * pow(k, 1.4); },
        .lipStart = 0.004,
        .lipEnd = 0.006,
      });
      strip(c, g, "torso", [&](double f) {
        const double a = lerp(FRONT + 0.5, FRONT + TAU - 0.34, f);
        return V2{high(a) - 0.012 / L, a};
      }, O - 0.003 + 0.02 * pow(0.82, 1.4) + 0.0012, 0.0038, 26);
      const double wrist = arm.m("wrist", -0.012);
      const Fit sl = fitted(c, O - 0.004, {.tight = 0.003, .slack = 0.005, .folds = 0.004});
      fittedSleeves(c, "main", wrist, sl, {.ink = "ink", .neck = line});
      if (!c.ragged()) cuffs(c, "panel", wrist, sl(0, wrist) - 0.001, 0.036, 0.0055);
      const double el = arm.m("elbow");
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("arm", side);
        // padded shoulders, ribbed across; flex ribbing behind the elbows; a strip of light round the upper arm
        bellows(c, "panel", tube, arm.m("shoulder", -0.022), arm.m("shoulder", 0.086), [=](double a, double tt) { return sl(a, tt) + 0.001; }, 0.0062, 0.027, {.cols = 10, .theta = V2{8 * DEG, 172 * DEG}});
        bellows(c, "panel", tube, el - 0.034 / AL, el + 0.04 / AL, [=](double a, double tt) { return sl(a, tt) + 0.0004; }, 0.0035, 0.012, {.cols = 6, .theta = V2{118 * DEG, 242 * DEG}});
        strip(c, g, tube, [&](double f) { return V2{arm.m("shoulder", 0.1), lerp(-10, 190, f) * DEG}; }, [=](double a, double tt) { return sl(a, tt) + 0.0008; }, 0.0038, 12);
        if (sgn < 0) return;
        // the display on the left forearm
        const double f0 = el + 0.075 / AL;
        const double f1 = wrist - 0.045 / AL;
        panel(c, "trim", tube, f0, f1, 90 * DEG - 0.62, 90 * DEG + 0.62, sl, {.thick = 0.0045});
        panel(c, lit(c, "panel", 1), tube, lerp(f0, f1, 0.14), lerp(f0, f1, 0.86), 90 * DEG - 0.42, 90 * DEG + 0.42, [=](double a, double tt) { return sl(a, tt) + 0.0045; }, {.thick = 0.0014, .bevel = 0.002});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.035), c.t.torso.m("collar", -0.025)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "flightsuit",
    .slot = "top",
    .filed = filed("scifi"),
    .label = "Flight suit",
    .keeps = BREAST_POCKETS,
    .tags = {"ease", "sleeves"},
    .channels = {
      {"main", {.label = "Suit", .color = "#c06a2a", .kind = "cloth"}},
      {"pocket", {.label = "Pockets & collar", .color = "#a35a24", .kind = "cloth"}},
      {"strap", {.label = "Harness", .color = "#2c2e2b", .kind = "cloth"}},
      {"metal", {.label = "Zip, rings & connector", .color = "#a9adb3", .kind = "metal"}},
      {"glow", GLOW},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const Tube& arm = c.t.armL;
      const double AL = arm.length;
      const Dims& d = c.d;
      const double O = LAYER.top + 0.001;
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const Off pf = [=](double, double th, double tt) { return fit(th, tt); };
      const double hem = t.m("hips", 0.012);
      const Line neck = [at = t.m("neckBase", -0.012)] { return at; };
      const Skin& chest = c.rigid(Chest);
      bodice(c, "main", hem, neck, pf);
      // a stand collar, open at the throat; the zip from hem to collar with its pull
      c.loft("pocket", "torso", {.from = t.m("neckBase", -0.022), .to = t.m("neckBase", 0.022), .cols = 24, .steps = 5, .theta = V2{FRONT + 0.2, FRONT + TAU - 0.2}, .offset = [=](double k) { return lerp(O + 0.001, 0.0075, k); }, .lipEnd = 0.004});
      const double zipTop = t.m("neckBase", -0.03);
      piping(c, "metal", "torso", [&](double f) { return V2{lerp(hem + 0.006 / L, zipTop, f), FRONT}; }, [=](double th, double tt) { return fit(th, tt) + 0.0006; }, 0.0032, 16, 4);
      lines(c, "ink", "torso", [=](double th, double tt) { return fit(th, tt) + 0.0006; }, {{hem + 0.006 / L, zipTop, FRONT - 0.07, FRONT - 0.05}, {hem + 0.006 / L, zipTop, FRONT + 0.07, FRONT + 0.05}}, 0.0014);
      const Pt pull = on(t, zipTop - 0.018 / L, FRONT, O + 0.004);
      box(c.m("metal"), frame(pull, Y), {0.008, 0.026, 0.004}, skinAt(t, zipTop));
      // seams, and the cloth drawn in at an elastic waist
      const double w = t.m("waist");
      lines(c, "ink", "torso", [=](double th, double tt) { return fit(th, tt) + 0.0008; }, {{hem + 0.012 / L, t.m("chest", 0.07), 0, 0}, {hem + 0.012 / L, t.m("chest", 0.07), PI, PI}, {t.m("shoulder", -0.05), t.m("shoulder", -0.05), BACK - 1.05, BACK + 1.05}});
      band(c, "pocket", "torso", w - 0.03 / L, w + 0.012 / L, 0, 0, {.offset = [=](double k, double th, double tt) { return fit(th, tt) - 0.001 + 0.003 * sqrt(max(0, sin(PI * k))); }});
      List<Stroke> gathers;
      for (int i = 0; i < 14; i++) {
        const double a = (i + 0.5) * (TAU / 14);
        if (abs(a - FRONT) < 0.25) continue;
        gathers.push_back({w + 0.014 / L, w + (0.034 + 0.012 * (i % 3)) / L, a, a + 0.03});
        gathers.push_back({w - 0.032 / L, w - (0.05 + 0.012 * ((i + 1) % 3)) / L, a + 0.1, a + 0.07});
      }
      strokes(c, "ink", "torso", [=](double th, double tt) { return fit(th, tt) + 0.0004; }, gathers, {.width = 0.0019});
      bustLines(c, "ink", fit, {.gap = 0.08});
      // slanted chest pockets with zips
      for (const double s : {1, -1}) {
        patch(c, "pocket", "torso", t.m("chest", -0.085), t.m("chest", -0.005), FRONT + s * 0.3, FRONT + s * 0.86, pf, 0.0022, 5);
        piping(c, "metal", "torso", [&](double f) { return V2{t.m("chest", -0.012 - 0.022 * f), FRONT + s * lerp(0.34, 0.82, f)}; }, [=](double th, double tt) { return fit(th, tt) + 0.0026; }, 0.002, 6, 4);
        breastPocket(c, t.m("chest", -0.023), FRONT + s * 0.58, fit(FRONT + s * 0.58, t.m("chest", -0.023)));
      }
      // the harness: webbing from the waist over each shoulder and down the back, a chest strap with a quick release
      const auto skin = torsoSkin(c);
      const double sY = d.shoulderY;
      const double low = t.sOf(w) - sY;
      const auto web = [&](double th, double y, double lift = 0) {
        const double tt = t.tOf(y);
        Pt a = on(t, tt, th, fit(th, tt) + 0.0015 + lift);
        // stay off the ball of the shoulder
        const Vec3 ball(a.p.x < 0 ? -d.shX : d.shX, sY, 0);
        Vec3 q = a.p.clone().sub(ball);
        const double R = arm.ring(arm.m("shoulder")).r[2] + O + 0.004;
        if (q.length() < R) a.p = ball.clone().addScaledVector(q.normalize(), R);
        return a;
      };
      const List<V2> keys{{-60, low}, {-63, -0.2}, {-64, -0.08}, {-56, -0.008}, {-24, 0.046}, {22, 0.05}, {54, 0.002}, {62, -0.075}, {62, -0.2}, {60, low}};
      // (over a bust the webbing goes round a form, in shorter pieces: long ones go through it)
      const int per = c.rig.bust ? 8 : 4;
      for (const double sgn : {1, -1}) {
        List<Pt> pts;
        for (int i = 0; i < static_cast<int>(keys.size()) - 1; i++)
          for (int j = 0; j < per; j++) pts.push_back(web(lerp(keys[i][0], keys[i + 1][0], double(j) / per) * DEG, sY + lerp(keys[i][1], keys[i + 1][1], double(j) / per)));
        pts.push_back(web(keys[9][0] * DEG, sY + low));
        if (sgn < 0) for (Pt& q : pts) q.p.x *= -1, q.n.x *= -1;
        webbing(c.m("strap"), pts, 0.014, 0.0034, skin);
        // an adjuster on each strap, a ring where the chest strap crosses
        const Pt& a = pts[per * 31 / 4];
        box(c.m("metal"), frame(a, Y, 0.004), {0.034, 0.016, 0.005}, chest);
      }
      List<Pt> st;
      for (int i = 0; i <= 10; i++) st.push_back(web(lerp(62, 118, double(i) / 10) * DEG, sY - 0.118, 0.003));
      webbing(c.m("strap"), st, 0.012, 0.0032, chest);
      const Pt& qr = st[5];
      const Mat4 qm = stand(qr.p.clone().addScaledVector(qr.n, 0.003), qr.n, {1, 1, 1}, Y);
      lathe(c.m("metal"), {{0.021, 0}, {0.021, 0.006}, {0.014, 0.009}, {0.014, 0.006}}, qm, chest, {.cols = 12});
      lathe(c.m("strap"), {{0.014, 0.005}, {0.009, 0.0085}, {0, 0.0085}}, qm, chest, {.cols = 12});
      // the hose connector on the left of the stomach, capped, with its light
      const double ht = lerp(w, t.m("ribs"), 0.75);
      const Pt hc = on(t, ht, FRONT - 0.62, fit(FRONT - 0.62, ht));
      const Skin hs = skinAt(t, ht);
      port(c.m("metal"), hc.p, hc.n, 0.016, 0.016, hs, 12);
      lathe(c.m(lit(c, "strap", 0)), {{0.0105, 0.012}, {0.0105, 0.0175}, {0, 0.0175}}, stand(hc.p, hc.n, {1, 1, 1}, Y), hs, {.cols = 10});
      // sleeves: fitted, with a pen pocket on the left arm and a flash on the right shoulder
      const double wrist = arm.m("wrist", -0.012);
      const Fit sl = fitted(c, O - 0.0005, {.tight = 0.003, .slack = 0.005, .folds = 0.0035});
      fittedSleeves(c, "main", wrist, sl, {.ink = "ink", .neck = neck});
      if (!c.ragged()) cuffs(c, "pocket", wrist, sl(0, wrist) - 0.0012, 0.034, 0.0042);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const Off sf = [=](double, double th, double tt) { return sl(th, tt); };
        if (sgn > 0) {
          const double b0 = arm.m("bicep", -0.005);
          patch(c, "pocket", tube, b0, b0 + 0.075 / AL, 45 * DEG, 135 * DEG, sf, 0.003, 5);
          for (const double a : {70, 92, 114}) {
            const Pt q = on(tube, b0 + 0.012 / AL, a * DEG, sl(a * DEG, b0) + 0.004);
            cyl(c.m("metal"), Mat4().makeRotationZ(90 * DEG).setPosition(q.p), 0.0034, 0.0034, 0.024, skinAt(tube, b0), 6);
          }
        } else patch(c, "strap", tube, arm.m("shoulder", 0.04), arm.m("shoulder", 0.085), 55 * DEG, 125 * DEG, sf, 0.0016, 4);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.03), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("wrist", -0.012))); },
  });
}

// ---- bottoms -------------------------------------------------------------------------

/** The angle on a leg tube `a` round from the outside (0) over the front (90°) to the inside. */
double legAng(double sgn, double a) { return sgn > 0 ? a : PI - a; }
/** A theta range on a leg centred `mid` round from the outside, `half` wide either way. */
V2 legArc(double sgn, double mid, double half) { return {legAng(sgn, mid) - half, legAng(sgn, mid) + half}; }

const Named<ChannelDef> RECLAIM{
  {"main", {.label = "Suit", .color = "#9a8a68", .kind = "knit"}},
  {"panel", {.label = "Pads & ribbing", .color = "#3f3b34", .kind = "rubber"}},
  {"tube", {.label = "Tubes", .color = "#24221f", .kind = "rubber"}},
  {"trim", {.label = "Fittings", .color = "#a89a7c", .kind = "metal"}},
  {"ink", INK},
};

void bringLegs() {
  registerPart({
    .id = "eva",
    .slot = "bottom",
    .filed = filed("scifi"),
    .label = "EVA suit legs",
    .tags = {"bulky"},
    .channels = {
      {"main", {.label = "Suit", .color = "#e6e3da", .kind = "cloth"}},
      {"joint", {.label = "Bellows", .color = "#6c747d", .kind = "rubber"}},
      {"metal", {.label = "Rings", .color = "#a3abb5", .kind = "metal"}},
      {"patch", {.label = "Stripes & flaps", .color = "#c8452f", .kind = "cloth"}},
      {"glow", GLOW},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& leg = c.t.legL;
      const double L = leg.length;
      const double B = LAYER.bottom;
      const double top = t.m("belt", 0.035);
      // snug at the waist so a top closes over it, padded through the seat
      const auto seatOff = [=](double tt) { return B + 0.001 + 0.011 * (1 - smoothstep(0.35, 0.8, tt / top)); };
      c.loft("main", "torso", {.from = 0, .to = top, .rows = 60, .offset = [=](double, double, double tt) { return seatOff(tt); }, .lipEnd = 0.006});
      profiled(c, "metal", "torso", top - 0.034 / t.length, top - 0.004 / t.length, B + 0.001, ring(0.006), {.cols = 32});
      lines(c, "ink", "torso", [=](double, double tt) { return seatOff(tt) + 0.0006; }, {{t.m("crotch", 0.03), top - 0.04 / t.length, FRONT, FRONT}, {t.m("crotch", 0.03), top - 0.04 / t.length, BACK, BACK}});
      const double knee = leg.m("knee");
      const double k0 = knee - 0.062 / L;
      const double k1 = knee + 0.058 / L;
      const double end = leg.m("ankle", -0.03);
      const bool tuck = c.has("boots", "tall") && !overBoots(c);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double inner = legAng(sgn, PI);
        const auto slim = [=](double th) { return 1 - 0.5 * near(th, inner, 1.2); };
        const Gap thigh = [=](double th, double tt) { return B + 0.004 + 0.012 * smoothstep(0.03, 0.22, tt / k0) * slim(th) + 0.003 * sin(PI * clamp(tt / k0, 0, 1)); };
        // into any tall boot that is not made to go over it, the leg is tucked
        const Gap shin = [=](double, double tt) { return lerp(B + 0.014 - 0.004 * smoothstep(k1, end, tt) + 0.003 * sin(PI * clamp((tt - k1) / (end - k1), 0, 1)), B, (tuck ? 1 : 0) * smoothstep(end - 0.27 / L, end - 0.19 / L, tt)); };
        // the thigh ends in the knee bellows, not in a hem: only the ankle frays
        c.loft("main", tube, {.from = 0, .to = k0 + 0.006 / L, .rows = 26, .offset = [=](double, double th, double tt) { return thigh(th, tt); }, .lipEnd = 0.005, .tear = false});
        bellows(c, "joint", tube, k0, k1, [=](double th) { return B + 0.008 + 0.004 * slim(th); }, 0.0065, 0.02);
        c.loft("main", tube, {.from = k1 - 0.006 / L, .to = end, .rows = 26, .offset = [=](double, double th, double tt) { return shin(th, tt); }, .lipStart = 0.005, .lipEnd = 0.004});
        if (!tuck) profiled(c, "metal", tube, end - 0.03 / L, end + 0.002 / L, B + 0.008, ring(0.007));
        // two stripes round the thigh, a seam down the outside
        const double s0 = leg.m("hip", 0.115);
        for (const double dt : {0.0, 0.02}) band(c, "patch", tube, s0 + dt / L, s0 + (dt + 0.012) / L, 0, 0, {.offset = [=](double k, double th, double tt) { return thigh(th, tt) + 0.0005 + 0.0012 * sqrt(max(0, sin(PI * k))); }});
        lines(c, "ink", tube, [=](double th, double tt) { return (tt < knee ? thigh(th, tt) : shin(th, tt)) + 0.0006; }, {{leg.m("hip", 0.05), k0 - 0.01 / L, inner, inner}, {k1 + 0.012 / L, end - 0.036 / L, inner, inner}, {k1 + 0.012 / L, k1 + 0.012 / L, 0, TAU}});
        // a bellows pocket with a flap low on the outside of each thigh; a lamp on the left one
        const double o = legAng(sgn, 0.12);
        const double p0 = knee - 0.2 / L;
        const double p1 = knee - 0.085 / L;
        patch(c, "main", tube, p0, p1, o - 0.55, o + 0.55, [=](double, double th, double tt) { return thigh(th, tt); }, 0.008, 6);
        if (!(sgn < 0 && lost(c, 11))) patch(c, "patch", tube, p0 - 0.006 / L, p0 + 0.036 / L, o - 0.6, o + 0.6, [=](double, double th, double tt) { return thigh(th, tt) + 0.006; }, 0.003, 4);
        lines(c, "ink", tube, [=](double th, double tt) { return thigh(th, tt) + 0.0086; }, rect(p0 + 0.042 / L, p1 - 0.008 / L, o - 0.44, o + 0.44), 0.0014);
        if (sgn > 0) {
          const Pt lp = on(tube, lerp(p0, p1, 0.72), o, thigh(o, lerp(p0, p1, 0.72)) + 0.008);
          lamp(c, lp, tube.axis, 0.03, 0.014, skinAt(tube, lerp(p0, p1, 0.72)), "metal", lit(c, "joint", 0), 0.003);
        }
      });
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(c.t.legL.m("ankle", -0.03))); },
  });

  registerPart({
    .id = "skinsuit",
    .slot = "bottom",
    .filed = filed("scifi"),
    .label = "Pilot bodysuit legs",
    .tags = {"trousers"},
    .channels = {
      {"main", {.label = "Suit", .color = "#262b36", .kind = "rubber"}},
      {"side", {.label = "Side panels", .color = "#8a2f3a", .kind = "cloth"}},
      {"trim", {.label = "Waist, knees & flex", .color = "#14161b", .kind = "rubber"}},
      {"glow", GLOW},
      {"ink", {.label = "Panel lines", .color = "#0c0d10", .kind = "felt"}},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& leg = c.t.legL;
      const double L = leg.length;
      const double O = LAYER.bottom - 0.0025;
      const double top = seat(c, "main", O);
      const double end = leg.m("ankle", -0.02);
      trouserLegs(c, "main", end, O, 0.004);
      band(c, "trim", "torso", top - 0.03, top - 0.002, O, 0.0028);
      const Str g = lit(c, "trim");
      lines(c, "ink", "torso", O + 0.0006, {{t.m("crotch", 0.03), top - 0.032, FRONT, FRONT}, {t.m("crotch", 0.03), top - 0.032, BACK, BACK}}, 0.0015);
      torsoStrokes(c, "ink", O + 0.0006, {{top - 0.034, t.m("crotch", 0.045), 0.75, 0.3}}, {.width = 0.0015, .taper = false});
      const double knee = leg.m("knee");
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double o = legAng(sgn, 0);
        // a contrast panel down the outside with a lit edge, hard pads on the knees, flex ribbing behind them
        c.loft("side", tube, {.from = leg.m("hip", 0.02), .to = end - 0.03 / L, .rows = 26, .cols = 4, .theta = V2{o - 0.36, o + 0.36}, .offset = [=](double, double th) { return O + 0.001 * min(1, (0.36 - abs(th - o)) * 14); }});
        strip(c, g, tube, [&](double f) { return V2{lerp(leg.m("hip", 0.03), end - 0.035 / L, f), legAng(sgn, 0.44)}; }, O + 0.0004, 0.0034, 16);
        panel(c, "trim", tube, knee - 0.045 / L, knee + 0.05 / L, FRONT - 0.6, FRONT + 0.6, O, {.thick = 0.0045, .bevel = 0.006, .rows = 6, .cols = 6});
        bellows(c, "trim", tube, knee - 0.035 / L, knee + 0.035 / L, O + 0.0003, 0.0026, 0.011, {.cols = 6, .theta = V2{BACK - 1.0, BACK + 1.0}});
        const double inn = legAng(sgn, PI);
        lines(c, "ink", tube, O + 0.0006, {
          {leg.m("hip", 0.06), knee - 0.07 / L, legAng(sgn, 1.0), legAng(sgn, 1.35)},
          {knee - 0.07 / L, knee - 0.05 / L, legAng(sgn, 1.35), legAng(sgn, 2.3)},
          {knee + 0.06 / L, end - 0.05 / L, legAng(sgn, 1.2), legAng(sgn, 1.5)},
          {leg.m("hip", 0.05), end - 0.03 / L, inn, inn},
          {knee + 0.065 / L, leg.m("calf", 0.03), legAng(sgn, -1.2), legAng(sgn, -1.5)},
        }, 0.0015);
        if (!c.ragged()) band(c, "trim", tube, end - 0.026 / L, end, O, 0.0024);
      });
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(c.t.legL.m("ankle", -0.02))); },
  });

  registerPart({
    .id = "reclaimsuit",
    .slot = "top",
    .filed = filed("scifi wasteland"),
    .label = "Reclaim suit",
    .about = "The top of a sealed suit for a world without water: a close quilted weave with ribbed rubber over the belly and the back, a catch unit on the chest, and tubes that run from it over the collar bone to the mouth, round the ribs and down the arms. Every drop a body gives off is caught and drunk again. A torn one has lost the drinking tube. Worn with its own legs.",
    .walks = {"traveller", "labourer", "guard"},
    .tags = {"fitted", "longsleeve"},
    .channels = RECLAIM,
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double AL = arm.length, O = LAYER.top;
      const Fit fit = [=] { return O; };
      const Line neck = [at = t.m("neckBase", 0.03)] { return at; };
      c.loft("main", "torso", {.from = t.m("hips", 0.02), .to = neck, .rows = 32, .offset = O, .lipStart = 0.004, .lipEnd = 0.004});
      band(c, "panel", "torso", t.m("neckBase", 0.004), t.m("neckBase", 0.032), O, 0.0035);
      // ribbed rubber where the body bends: over the belly and up the spine; hard pads on the chest
      bellows(c, "panel", "torso", t.m("waist", -0.05), t.m("waist", 0.07), O + 0.0003, 0.003, 0.013, {.cols = 10, .theta = V2{FRONT - 0.75, FRONT + 0.75}});
      bellows(c, "panel", "torso", t.m("waist", -0.03), t.m("chest", 0.02), O + 0.0003, 0.003, 0.016, {.cols = 5, .theta = V2{BACK - 0.3, BACK + 0.3}});
      for (const double s : {1, -1}) panel(c, "panel", "torso", t.m("chest", -0.045), t.m("chest", 0.06), FRONT + s * 0.5 - 0.42, FRONT + s * 0.5 + 0.42, O, {.thick = 0.004, .bevel = 0.008, .rows = 5, .cols = 6});
      // the quilting of the weave: rows round the flanks
      List<Stroke> quilt;
      for (int i = 0; i < 6; i++) for (const double s : {1, -1}) quilt.push_back({t.m("waist", -0.04 + i * 0.04), t.m("waist", -0.04 + i * 0.04), FRONT + s * 0.85, FRONT + s * 2.7});
      strokes(c, "ink", "torso", O + 0.0012, quilt, {.width = 0.0016, .taper = false, .n = 14});
      bustLines(c, "ink", fit);
      // the catch unit on the left of the chest, capped, and the tubes out of it: up over the collar bone to the mouth,
      // and round under the arm to the spine
      const double U = FRONT + 0.5, R = 0.0095;
      panel(c, "tube", "torso", t.m("chest", -0.03), t.m("chest", 0.04), U - 0.2, U + 0.2, O + 0.004, {.thick = 0.007, .bevel = 0.006, .rows = 3, .cols = 4});
      rivets(c, "trim", "torso", t.m("chest", 0.005), {U}, O + 0.011, 0.008);
      if (!c.torn())
        piping(c, "tube", "torso", [&](double f) { return V2{lerp(t.m("chest", 0.04), t.m("neckBase", 0.03), f), U - 0.32 * smoothstep(0.2, 1, f)}; }, [=, c4 = t.m("chest", 0.04)](double, double tt) { return O + 0.004 + R * 0.6 + 0.004 * (1 - near(tt, c4, 0.06)); }, R, 12, 6);
      piping(c, "tube", "torso", [&](double f) { return V2{lerp(t.m("chest", -0.03), t.m("waist", 0.06), smoothstep(0, 0.7, f)), lerp(U, BACK, f) + (BACK < U ? TAU * f : 0)}; }, O + R * 0.6, R, 22, 6);
      rivets(c, "trim", "torso", t.m("waist", 0.06), {BACK}, O + 0.01, 0.0095);
      if (!c.torn()) rivets(c, "trim", "torso", t.m("neckBase", 0.026), {U - 0.32}, O + 0.011, 0.0085);
      const double end = arm.m("wrist", 0.012);
      const Fit sl = fitted(c, O, {.tight = 0.002, .slack = 0.002});
      fittedSleeves(c, "main", end, sl, {.lip = 0.003, .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        // a pad on the shoulder, ribbing in the crook of the elbow, a tube down the outside of the arm, a sealed cuff
        panel(c, "panel", tube, arm.m("shoulder", 0.025), arm.m("bicep", -0.005), 20 * DEG, 160 * DEG, sl, {.thick = 0.004, .bevel = 0.008, .rows = 4, .cols = 6});
        bellows(c, "panel", tube, arm.m("elbow", -0.035), arm.m("elbow", 0.035), [=](double th, double tt) { return sl(th, tt) + 0.0003; }, 0.0026, 0.012, {.cols = 12});
        piping(c, "tube", tube, [&](double f) { return V2{lerp(arm.m("bicep", -0.005), end - 0.03 / AL, f), 90 * DEG + 0.3 * sin(f * PI)}; }, [=, el = arm.m("elbow")](double th, double tt) { return sl(th, tt) + 0.0045 + 0.004 * near(tt, el, 0.14); }, 0.0076, 16, 6);
        rivets(c, "trim", tube, arm.m("bicep", -0.005), {90 * DEG}, [=](double th, double tt) { return sl(th, tt) + 0.009; }, 0.0085);
        if (!c.ragged()) band(c, "panel", tube, end - 0.03 / AL, end, sl(0, end), 0.003);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.03), c.t.torso.m("collar", -0.01)), armCover(c.t.armL.m("wrist", 0.012))); },
  });

  registerPart({
    .id = "reclaimsuit",
    .slot = "bottom",
    .filed = filed("scifi wasteland"),
    .label = "Reclaim suit legs",
    .about = "The legs of the reclaim suit: the same close weave, hard pads on the knees with ribbing behind them, a tube down the outside of each thigh to a pump at the heel of the calf that the walking works. Worn with its own top.",
    .walks = {"traveller", "labourer", "guard"},
    .tags = {"trousers"},
    .channels = RECLAIM,
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &leg = c.t.legL;
      const double L = leg.length, O = LAYER.bottom - 0.0025;
      const double top = seat(c, "main", O);
      const double end = leg.m("ankle", -0.02), knee = leg.m("knee");
      trouserLegs(c, "main", end, O, 0.004);
      band(c, "panel", "torso", top - 0.03, top - 0.002, O, 0.003);
      lines(c, "ink", "torso", O + 0.0006, {{t.m("crotch", 0.03), top - 0.032, FRONT, FRONT}, {t.m("crotch", 0.03), top - 0.032, BACK, BACK}}, 0.0015);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double o = legAng(sgn, 0);
        panel(c, "panel", tube, knee - 0.05 / L, knee + 0.055 / L, FRONT - 0.65, FRONT + 0.65, O, {.thick = 0.005, .bevel = 0.007, .rows = 6, .cols = 6});
        bellows(c, "panel", tube, knee - 0.035 / L, knee + 0.035 / L, O + 0.0003, 0.0026, 0.011, {.cols = 6, .theta = V2{BACK - 1.0, BACK + 1.0}});
        // the tube: down the outside of the thigh, round behind the knee's pad and into the pump on the calf
        const double calf = leg.m("calf", -0.02);
        piping(c, "tube", tube, [&](double f) { return V2{lerp(leg.m("hip", 0.03), calf, f), legAng(sgn, 0.05 - 0.75 * smoothstep(0.45, 1, f))}; }, O + 0.005, 0.0085, 18, 6);
        rivets(c, "trim", tube, leg.m("hip", 0.03), {o}, O + 0.009, 0.009);
        if (!c.torn()) panel(c, "tube", tube, calf - 0.005 / L, calf + 0.07 / L, legAng(sgn, -0.7) - 0.3, legAng(sgn, -0.7) + 0.3, O, {.thick = 0.008, .bevel = 0.008, .rows = 3, .cols = 4});
        // quilting on the thigh, and a seam down the inside
        List<Stroke> q;
        for (int i = 0; i < 4; i++) q.push_back({leg.m("hip", 0.07 + i * 0.045), leg.m("hip", 0.07 + i * 0.045), legAng(sgn, 0.5), legAng(sgn, 2.2)});
        q.push_back({leg.m("hip", 0.05), end - 0.03 / L, legAng(sgn, PI), legAng(sgn, PI)});
        lines(c, "ink", tube, O + 0.0012, q, 0.0016);
        if (!c.ragged()) band(c, "panel", tube, end - 0.028 / L, end, O, 0.0026);
      });
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(c.t.legL.m("ankle", -0.02))); },
  });

  registerPart({
    .id = "exolegs",
    .slot = "bottom",
    .filed = filed("scifi"),
    .label = "Exo legs",
    .tags = {"bulky"},
    .channels = {
      {"main", {.label = "Plates", .color = "#66727f", .kind = "metal"}},
      {"trim", {.label = "Frame & joints", .color = "#2b3038", .kind = "metal"}},
      {"under", {.label = "Under-suit", .color = "#1c1e22", .kind = "rubber"}},
      {"accent", {.label = "Markings", .color = "#d98a2b", .kind = "plastic"}},
      {"glow", GLOW},
      {"ink", PANEL_INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double TL = t.length;
      const Tube& leg = c.t.legL;
      const double L = leg.length;
      const double U = LAYER.bottom - 0.002;
      const double top = seat(c, "under", U);
      const double end = leg.m("ankle", -0.025);
      trouserLegs(c, "under", end, U, 0.004);
      // a belt ring, a plate over the groin and one over the tail
      profiled(c, "trim", "torso", top - 0.036, top - 0.002, U + 0.001, ring(0.0055), {.cols = 32});
      const double g0 = t.m("crotch", 0.012);
      panel(c, "main", "torso", g0, top - 0.04, FRONT - 0.5, FRONT + 0.5, U, {.thick = 0.008, .bevel = 0.008, .rows = 5, .cols = 8, .shape = [](double u, double k) { return -0.003 * abs(u - 0.5) * (1 - k); }});
      if (!lost(c, 21, 0.4)) panel(c, "main", "torso", t.m("crotch", 0.05), top - 0.04, BACK - 0.62, BACK + 0.62, U, {.thick = 0.007, .bevel = 0.008, .rows = 4, .cols = 8});
      lines(c, "ink", "torso", U + 0.0088, {{g0 + 0.012 / TL, top - 0.05, FRONT, FRONT}});
      const double knee = leg.m("knee");
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double o = legAng(sgn, 0);
        bellows(c, "under", tube, knee - 0.05 / L, knee + 0.05 / L, U + 0.0003, 0.0034, 0.013);
        // hip actuator: a disc on the outside of the hip, a strut down to the knee pivot
        const Pt hp = on(tube, leg.m("hip", 0.035), o, U + 0.002);
        const Skin hs = skinAt(tube, leg.m("hip", 0.035));
        const Mat4 hm = stand(hp.p, hp.n, {1, 1, 1}, Y);
        lathe(c.m("trim"), {{0.034, 0}, {0.034, 0.008}, {0.026, 0.013}, {0.014, 0.013}}, hm, hs, {.cols = 12});
        lathe(c.m(lit(c, "under", sgn > 0 ? 0 : 1)), {{0.014, 0.011}, {0.01, 0.0145}, {0, 0.0145}}, hm, hs, {.cols = 8});
        // cuisse: one plate round the front and outside of the thigh, with a raised rib and a light let into it
        const double c0 = leg.m("hip", 0.085);
        const double c1 = knee - 0.06 / L;
        const V2 arc = legArc(sgn, 55 * DEG, 100 * DEG);
        const bool gone = sgn > 0 && lost(c, 22, 0.55);
        if (!gone) {
          panel(c, "main", tube, c0, c1, arc[0], arc[1], U, {.thick = 0.0105, .bevel = 0.008, .rows = 10, .cols = 12, .shape = [](double u, double k) { return 0.004 * (1 - k) + 0.003 * near(u, 0.5, 0.22); }});
          const double la = legAng(sgn, 22 * DEG);
          panel(c, lit(c, "under", 2), tube, lerp(c0, c1, 0.2), lerp(c0, c1, 0.74), la - 0.085, la + 0.085, [=](double, double tt) { return U + 0.0105 + 0.004 * (1 - (tt - c0) / (c1 - c0)); }, {.thick = 0.002, .bevel = 0.003, .cols = 2});
          lines(c, "ink", tube, [=](double, double tt) { return U + 0.0118 + 0.004 * (1 - (tt - c0) / (c1 - c0)); }, {{lerp(c0, c1, 0.08), lerp(c0, c1, 0.92), legAng(sgn, 1.25), legAng(sgn, 1.1)}, {lerp(c0, c1, 0.82), lerp(c0, c1, 0.82), legAng(sgn, 1.15), legAng(sgn, 2.3)}});
          if (sgn < 0) panel(c, "accent", tube, lerp(c0, c1, 0.12), lerp(c0, c1, 0.3), legAng(sgn, 1.3), legAng(sgn, 2.2), [=](double, double tt) { return U + 0.0105 + 0.004 * (1 - (tt - c0) / (c1 - c0)); }, {.thick = 0.0014, .bevel = 0.003});
        }
        panel(c, "trim", tube, leg.m("hip", 0.05), knee, o - 0.2, o + 0.2, U, {.thick = 0.006, .bevel = 0.005, .rows = 8, .cols = 4});
        // greave: a plate over the shin, a smaller one behind the calf
        const double s0 = knee + 0.06 / L;
        const double s1 = end - 0.03 / L;
        panel(c, "main", tube, s0, s1, FRONT - 1.5, FRONT + 1.5, U, {.thick = 0.0095, .bevel = 0.008, .rows = 10, .cols = 12, .shape = [](double u, double k) { return 0.004 * (1 - k) + 0.004 * near(u, 0.5, 0.16); }});
        if (!(sgn < 0 && lost(c, 23, 0.5))) panel(c, "trim", tube, s0 + 0.02 / L, lerp(s0, s1, 0.62), BACK - 0.85, BACK + 0.85, U, {.thick = 0.008, .bevel = 0.008, .rows = 6, .cols = 8});
        lines(c, "ink", tube, [=](double, double tt) { return U + 0.0108 + 0.004 * (1 - (tt - s0) / (s1 - s0)); }, {{lerp(s0, s1, 0.7), lerp(s0, s1, 0.7), FRONT - 1.3, FRONT + 1.3}});
        profiled(c, "trim", tube, end - 0.03 / L, end + 0.002 / L, U + 0.001, ring(0.006));
        // knee: a cop over the cap that rides with the joint, a pivot at the side
        const Pt kp = on(tube, knee, FRONT, U + 0.003);
        const Skin ks = skinAt(tube, knee);
        block(c.m("main"), kp, tube.axis, 0.082, 0.1, 0.02, ks, 0.78);
        slab(c.m("trim"), {kp.p.clone().addScaledVector(kp.n, 0.018), kp.n}, tube.axis, 0.036, 0.044, 0.006, ks, {.square = 0.7, .rows = 4, .cols = 8});
        const Pt pv = on(tube, knee, o, U + 0.004);
        lathe(c.m("trim"), {{0.024, 0}, {0.024, 0.007}, {0.016, 0.011}, {0, 0.011}}, stand(pv.p, pv.n, {1, 1, 1}, Y), ks, {.cols = 10});
      });
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(c.t.legL.m("ankle", -0.025))); },
  });

  registerPart({
    .id = "techpants",
    .slot = "bottom",
    .filed = filed("scifi"),
    .label = "Tech cargo trousers",
    .keeps = Named<Str>(FRONT_POCKETS).take(SEAT_POCKETS),
    .tags = {"bulky"},
    .channels = {
      {"main", {.label = "Fabric", .color = "#2d3037", .kind = "cloth"}},
      {"panel", {.label = "Knees, pockets & cuffs", .color = "#474c57", .kind = "rubber"}},
      {"strap", {.label = "Straps", .color = "#17181b", .kind = "cloth"}},
      {"trim", {.label = "Buckles", .color = "#9aa0a8", .kind = "metal"}},
      {"glow", {.label = "Light strips", .color = "#ff3fa4", .kind = "glow"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double L = leg.length;
      const double top = c.t.torso.m("belt", 0.035);
      const Off seatOff = [=](double, double, double tt) { return LAYER.bottom + 0.001 + 0.006 * (1 - smoothstep(0.3, 0.62, tt / top)); };
      c.loft("main", "torso", {.from = 0, .to = top, .rows = 60, .offset = seatOff, .lipEnd = 0.006});
      tailoring(c, "main", top, seatOff, {.loops = true, .front = true, .ink = "ink"});
      const double end = leg.m("ankle", -0.03);
      const double knee = leg.m("knee", 0.01);
      const Ease fold = creases(leg, knee, BACK, 0.004);
      // roomy through the thigh, tapering to a hard cuff at the ankle
      const auto loose = [=](double k, double th, double tt, double sgn) {
        const double bag = (0.004 + 0.007 * sin(PI * pow(k, 0.7))) * smoothstep(0, 0.3, k) - 0.004 * smoothstep(0.8, 1, k);
        return LAYER.bottom + 0.003 + bag * (1 - 0.55 * near(th, legAng(sgn, PI), 1.2)) + (tt > 0 ? fold(th, tt) : 0);
      };
      trouserLegs(c, "main", end, loose, 0.006, finer(leg, knee, 26, 0.14));
      const Str g = lit(c, "panel");
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const Gap fit = [=](double th, double tt) { return loose(tt / end, th, tt, sgn); };
        const double o = legAng(sgn, 0);
        legLines(c, "ink", tube, sgn, fit, end, {.stack = true});
        if (!c.ragged()) band(c, "panel", tube, end - 0.05 / L, end + 0.002 / L, LAYER.bottom + 0.002, 0.0055);
        // ribbed armour over the knees
        bellows(c, "panel", tube, leg.m("knee", -0.06), leg.m("knee", 0.07), [=](double th, double tt) { return fit(th, tt) + 0.0005; }, 0.005, 0.026, {.cols = 10, .theta = V2{FRONT - 0.95, FRONT + 0.95}});
        // a strip of light down the outside seam, from the hip to above the knee
        strip(c, g, tube, [&](double f) { return V2{lerp(leg.m("hip", 0.04), leg.m("knee", -0.075), f), o}; }, [&](double th, double tt) { return fit(th, tt) + 0.0016; }, 0.0046, 12);
        if (sgn > 0) {
          // left leg: two straps round the thigh, joined by a hanging loop
          List<Vec3> loop;
          for (const double h : {0.1, 0.17}) {
            const double s0 = leg.m("hip", h);
            const double s1 = leg.m("hip", h + 0.024);
            band(c, "strap", tube, s0, s1, 0, 0, {.offset = [=](double k, double th, double tt) { return fit(th, tt) + 0.001 + 0.003 * pow(max(0, sin(PI * k)), 0.3); }});
            const Pt bp = on(tube, (s0 + s1) / 2, legAng(sgn, 60 * DEG), fit(legAng(sgn, 60 * DEG), (s0 + s1) / 2) + 0.0035);
            box(c.m("trim"), frame(bp, tube.axis, 0.002), {0.03, 0.02, 0.004}, skinAt(tube, s0));
            const Pt lp = on(tube, (s0 + s1) / 2, legAng(sgn, 15 * DEG), fit(o, (s0 + s1) / 2) + 0.005);
            loop.push_back(lp.p);
          }
          Vec3 mid = loop[0].clone().lerp(loop[1], 0.5).addScaledVector(X, 0.016 * sgn);
          mid.y -= c.ragged() ? 0.03 : 0.012;
          sweep(c.m("strap"), smooth({loop[0], mid, loop[1]}, 4), Girth(0.0018, 0.007), skinAt(tube, leg.m("hip", 0.15)), {.cols = 6, .caps = true, .up = X});
        } else {
          // right leg: a bellows pocket on the thigh with a lit tab on its flap
          const double p0 = leg.m("knee", -0.2);
          const double p1 = leg.m("knee", -0.075);
          patch(c, "panel", tube, p0, p1, o - 0.52, o + 0.52, [=](double, double th, double tt) { return fit(th, tt); }, 0.007, 6);
          patch(c, "main", tube, p0 - 0.006 / L, p0 + 0.04 / L, o - 0.58, o + 0.58, [=](double, double th, double tt) { return fit(th, tt) + 0.0055; }, 0.003, 4);
          const Pt tp = on(tube, p0 + 0.03 / L, o, fit(o, p0) + 0.0095);
          slab(c.m(lit(c, "strap", 1)), tp, tube.axis, 0.02, 0.008, 0.002, skinAt(tube, p0), {.square = 0.8, .rows = 3, .cols = 6});
        }
      });
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(c.t.legL.m("ankle", -0.03))); },
  });
}

// ---- boots ---------------------------------------------------------------------------

BootSpec magSpec(const Ctx& c) {
  return {.off = 0.013, .top = min(0.17, c.d.legL * 0.42), .shaftOff = [](double k) { return LAYER.boot + 0.019 - 0.003 * k; }, .fit = LAYER.boot + 0.012, .throat = 0.03, .sole = 0.034, .margin = 0.007, .lift = 0.005, .crisp = 0.2, .toe = Toe::Cap};
}
BootSpec sabatonSpec(const Ctx& c) {
  return {.off = 0.013, .top = min(0.2, c.d.legL * 0.5), .shaftOff = LAYER.armor - 0.007, .fit = LAYER.armor - 0.011, .throat = 0.022, .sole = 0.016, .margin = 0.003, .heel = 0.008, .crisp = 0.24, .toe = Toe::Cap};
}
const BootSpec& RUNNER() {
  static const BootSpec s{
    .off = 0.007,
    .top = 0.04,
    .topFn = [](double th) { return 0.022 * near(th, BACK, 1.0) - 0.012 * abs(cos(th)); },
    .shaftOff = [](double k) { return 0.0095 + 0.002 * (1 - k); },
    .throat = 0.018,
    .sole = 0.03,
    .margin = 0.005,
    .arch = 0.02,
    .crisp = 0.36,
    .toe = Toe::Round,
  };
  return s;
}

void bringBoots() {
  registerPart({
    .id = "magboots",
    .slot = "boots",
    .filed = filed("scifi"),
    .label = "Mag boots",
    .tags = {"tall"},
    .channels = {
      {"main", {.label = "Shell", .color = "#dcd9d0", .kind = "cloth"}},
      {"sole", {.label = "Sole", .color = "#2a2d33", .kind = "rubber"}},
      {"metal", {.label = "Clamps, cap & rings", .color = "#8e969f", .kind = "metal"}},
      {"joint", {.label = "Ankle bellows", .color = "#6c747d", .kind = "rubber"}},
      {"glow", GLOW},
    },
    .build = [](Ctx& c) {
      const BootSpec s = magSpec(c);
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, s);
        const double ft = sh.ft;
        upper(sh, "main", 19);
        sole(sh, "sole");
        treadBars(sh, "sole");
        shaft(sh, "main", 0, {.cols = 14});
        toeCap(sh, "metal", 0.118, 0.003, 22);
        heelCounter(sh, "metal", 0.0, -0.045, 0.003);
        // bellows round the ankle, a locking ring at the top
        for (const double h : {0.03, 0.05, 0.07}) shaftBand(sh, "joint", h - 0.011, h + 0.011, 0.0005, 0.006, {.steps = 4});
        shaftBand(sh, "metal", s.top - 0.03, s.top + 0.004, 0.002, 0.007, {.steps = 5});
        // magnet clamps bolted to the sole, lit along the welt
        lugs(sh, "metal", 8, {.len = 0.03 * ft, .depth = 0.007, .from = 0.3, .to = 1.02, .zone = [=](double z) { return z < 0.14 * ft; }});
        rimLine(sh, lit(c, "sole", sgn > 0 ? 0 : 1), -0.0012, [&](double z) { return soleTop(sh, z) * 0.56; }, 0.0042, 34);
        // a strap over the instep with a ratchet
        shell(sh, "metal", 0.004, {.from = sh.fz(0.062), .to = sh.fz(0.094), .cols = 12, .steps = 3, .theta = UNDER, .lipStart = 0.004, .lipEnd = 0.004});
        Vec3 nrm;
        const Vec3 pos = onUpper(sh, sh.fz(0.078), sh.ang(40 * DEG), 0.0075, &nrm);
        box(c.m("joint"), frame({pos, nrm}, Z, 0), {0.024, 0.018 * ft, 0.007}, skinAt(sh.foot, sh.fz(0.078)));
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, magSpec(c)); },
  });

  registerPart({
    .id = "sabatons",
    .slot = "boots",
    .filed = filed("scifi"),
    .label = "Exo boots",
    .tags = {"tall"},
    .channels = {
      {"main", {.label = "Plates", .color = "#66727f", .kind = "metal"}},
      {"trim", {.label = "Frame & joints", .color = "#2b3038", .kind = "metal"}},
      {"sole", {.label = "Sole", .color = "#17181b", .kind = "rubber"}},
      {"glow", GLOW},
    },
    .build = [](Ctx& c) {
      const BootSpec s = sabatonSpec(c);
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, s);
        const Tube& leg = sh.leg;
        // three broad lames over the foot and a hard toe
        const auto lame = [](double tt) { return 0.005 * (1 - mod(tt * 4, 1)) * smoothstep(0.26, 0.32, tt) * (1 - smoothstep(0.74, 0.76, tt)); };
        shell(sh, "main", 0, {.from = 0, .to = 1, .rows = 38, .offset = [=, off = s.off](double, double, double tt) { return off + lame(tt); }});
        toeCap(sh, "trim", 0.13, 0.004, 22);
        heelCounter(sh, "trim", 0.0, -0.04, 0.0035);
        sole(sh, "sole");
        lugs(sh, "sole", 14, {.len = 0.018 * sh.ft, .depth = 0.004, .to = 0.6});
        shaft(sh, "main");
        // ankle: a collar of frame with a pivot each side; a rib down the shin; a light up the back of the calf
        shaftBand(sh, "trim", 0.022, 0.06, 0.002, 0.005, {.steps = 4});
        for (const double a : {8, 172}) {
          const double t = leg.m("ankle", -0.036);
          Vec3 nrm;
          const Vec3 pos = onShaft(sh, t, sh.ang(a * DEG), 0.004, &nrm);
          lathe(c.m("main"), {{0.017, 0}, {0.017, 0.006}, {0.011, 0.009}, {0, 0.009}}, stand(pos, nrm, {1, 1, 1}, Y), skinAt(leg, t), {.cols = 8});
        }
        ridge(c, "main", leg, leg.m("ankle", -s.top + 0.03), leg.m("ankle", -0.075), FRONT, 0.16, [sh](double, double th, double t) { return shaftGap(sh, th, t); }, 0.005, 18);
        shaftBand(sh, "trim", s.top - 0.024, s.top + 0.004, 0.002, 0.0055, {.steps = 4});
        strip(c, lit(c, "sole", sgn > 0 ? 0 : 1), leg, [&](double f) { return V2{leg.m("ankle", -lerp(s.top - 0.04, 0.085, f)), BACK}; }, [&](double th, double t) { return shaftGap(sh, th, t); }, 0.0055, 8, 0.003);
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, sabatonSpec(c)); },
  });

  registerPart({
    .id = "runner",
    .slot = "boots",
    .filed = filed("scifi"),
    .label = "Light runners",
    .channels = {
      {"main", {.label = "Knit", .color = "#2a2d35", .kind = "knit"}},
      {"sole", {.label = "Sole", .color = "#e4e2dc", .kind = "rubber"}},
      {"accent", {.label = "Cage & heel", .color = "#565b66", .kind = "rubber"}},
      {"glow", GLOW},
    },
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, RUNNER());
        const double ft = sh.ft;
        upper(sh, "main");
        sole(sh, "sole");
        shaft(sh, "main");
        collar(sh, "accent", 0.0036, 0.0004);
        // a split sole: grooves across the forefoot, a clip round the heel, a cage over the instep
        lugs(sh, "sole", 40, {.len = 0.006 * ft, .depth = 0.003, .from = 0.1, .to = 0.62, .zone = [=](double z) { return z > 0.07 * ft; }});
        heelCounter(sh, "accent", 0.01, -0.05, 0.003);
        toeCap(sh, "accent", 0.158, 0.0016, 16);
        for (const double z : {0.066, 0.092}) shell(sh, "accent", 0.0018, {.from = sh.fz(z), .to = sh.fz(z + 0.016), .cols = 12, .steps = 3, .theta = UNDER, .lipStart = 0.002, .lipEnd = 0.002});
        // light: a line round the sole, a bar up the heel
        rimLine(sh, lit(c, "accent", sgn > 0 ? 0 : 1), -0.001, [&](double z) { return soleTop(sh, z) * 0.62; }, 0.0036, 34);
        Vec3 pos = onUpper(sh, sh.fz(-0.058), BACK, 0.0035);
        pos.y = max(pos.y, RUNNER().sole + 0.024);
        slab(c.m(lit(c, "accent", 2)), {pos, Vec3(0, 0.2, -1).normalize()}, Y, 0.009, 0.028, 0.003, c.rigid(sh.footBone), {.square = 0.8, .rows = 4, .cols = 6});
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, RUNNER()); },
  });
}

// ---- headgear ------------------------------------------------------------------------

/** How far the tip of the nose stands out of the head tube. */
double noseTip(Ctx& c) { return noseAt(c, body::faceInfo(c).nose.y); }

}  // namespace

Ease muzzle(Ctx& c, double base, double extra) {
  const Tube& head = c.t.head;
  const double tip = noseTip(c) + extra * c.d.hs;
  const double te = head.m("eyes");
  return [=](double th, double t) { return base + tip * pow(near(th, FRONT, 0.75), 0.8) * smoothstep(0, 0.14, t) * (1 - smoothstep(te - 0.02, te + 0.1, t)); };
}

void headStrap(Ctx& c, const Str& channel, double t, double a0, double halfW) {
  const double hs = c.d.hs;
  List<Vec3> pts;
  for (int i = 0; i <= 26; i++) {
    const double th = FRONT + lerp(a0, 360 - a0, double(i) / 26) * DEG;
    pts.push_back(onHead(c, t, th, hairOffsetAt(c, t, th) / hs + 0.0025).p);
  }
  sweep(c.m(channel), pts, Girth(halfW * hs, 0.0017 * hs), c.rigid(Head), {.cols = 6, .caps = true, .up = Y});
}

namespace {

/** How far a band across the eyes stands off the head: clear of the bridge of the nose in front, snug at the temples. */
Line faceOff(Ctx& c, double span = 70) {
  const double hs = c.d.hs;
  const Tube& head = c.t.head;
  const double fr = max(noseAt(c, head.sOf(head.m("eyes") - 0.02)) + 0.005 * hs, 0.012 * hs);
  return [=](double th) { return lerp(0.004 * hs, fr, pow(cos((min(fromFront(th), span) / span) * 90 * DEG), 0.8)); };
}
/** A microphone on a boom from beside the ear round to the corner of the mouth. */
void micBoom(Ctx& c, const Str& channel, const Str& tip, double sgn, const Vec3& from) {
  const auto f = body::faceInfo(c);
  const double U = c.d.hh / 0.235;
  const Skin& hd = c.rigid(Head);
  const Vec3 end(sgn * 0.024 * U, f.mouth.y - 0.004 * U, f.mouth.z + 0.024 * U);
  const Vec3 mid(sgn * (abs(from.x) * 0.9 + 0.006 * U), lerp(from.y, end.y, 0.8), lerp(from.z, end.z, 0.55));
  sweep(c.m(channel), smooth({from, mid, end}, 5), 0.0026 * U, hd, {.cols = 6, .caps = true});
  ball(c.m(tip), Mat4().makeTranslation(end.x, end.y, end.z).scale(Vec3(0.0085 * U, 0.0075 * U, 0.012 * U)), hd, {.rows = 5, .cols = 8});
}
/** Cracks across a visor: a few forked strokes from one corner. */
void cracks(Ctx& c, const Str& channel, const AnyTube& tube, const Over& off, double t0, double t1, double th0, double th1) {
  const double n0 = 60;
  List<Stroke> list;
  const double ot = lerp(t0, t1, 0.25 + 0.5 * c.rand(n0));
  const double oa = lerp(th0, th1, 0.25 + 0.4 * c.rand(n0 + 1));
  for (int i = 0; i < 5; i++) {
    const double a = (double(i) / 5 + 0.15 * c.rand(n0 + 2 + i)) * TAU;
    const double tt = clamp(ot + 0.55 * (t1 - t0) * sin(a), t0, t1);
    const double ta = clamp(oa + 0.5 * (th1 - th0) * cos(a), th0, th1);
    list.push_back({ot, lerp(ot, tt, 0.55), oa, lerp(oa, ta, 0.5)});
    list.push_back({lerp(ot, tt, 0.55), tt, lerp(oa, ta, 0.5), lerp(oa, ta, 1.1 - 0.4 * c.rand(n0 + 8 + i))});
  }
  lines(c, channel, tube, off, list, 0.0011);
}

void bringHeadgear() {
  registerPart({
    .id = "spacehelmet",
    .slot = "hat",
    .filed = filed("scifi"),
    .label = "Bubble helmet",
    .tags = {"closed", "sealed"},
    .channels = {
      {"glass", {.label = "Dome", .color = "#bfe6f2", .kind = "glass", .opacity = 0.3}},
      {"main", {.label = "Housings", .color = "#e6e3da", .kind = "plastic"}},
      {"metal", {.label = "Neck ring", .color = "#a3abb5", .kind = "metal"}},
      {"glow", GLOW},
      {"ink", {.label = "Glints & cracks", .color = "#f4fbff", .kind = "plastic"}},
    },
    .hat = HatDef{.hair = "tuck", .hidesEars = false},
    .build = [](Ctx& c) {
      const Tube& head = c.t.head;
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const Ring r = head.ring(head.m("eyes"));
      const double rz = (r.r[2] + r.r[3]) / 2;
      const double cz = r.c.z + (r.r[2] - r.r[3]) / 2 + 0.008 * hs;
      const double cy = c.d.chinY + 0.53 * c.d.hh;
      const double R = max(rz, r.r[0]) + 0.056 * hs;
      const double yCut = c.d.chinY - 0.012 * hs;
      const double a0 = asin(clamp((yCut - cy) / R, -0.95, 0));
      const Mat4 m = Mat4().makeTranslation(0, cy, cz);
      List<V2> prof;
      for (int i = 0; i <= 16; i++) {
        const double a = lerp(a0, 90 * DEG, double(i) / 16);
        prof.push_back({R * cos(a), R * sin(a)});
      }
      lathe(c.m("glass"), prof, m, hd, {.cols = 28});
      const auto at = [=](double el, double az, double out = 0) {
        const Vec3 n(cos(el) * sin(az), sin(el), cos(el) * cos(az));
        return Pt{Vec3(0, cy, cz).addScaledVector(n, R + out), n};
      };
      // the locking ring it sits in
      const double rc = R * cos(a0);
      const double u = hs;
      lathe(c.m("metal"), {{rc + 0.002 * u, -0.03 * u}, {rc + 0.02 * u, -0.027 * u}, {rc + 0.025 * u, -0.012 * u}, {rc + 0.019 * u, -0.007 * u}, {rc + 0.019 * u, 0.0}, {rc + 0.025 * u, 0.005 * u}, {rc + 0.02 * u, 0.015 * u}, {rc + 0.003 * u, 0.02 * u}, {rc - 0.004 * u, 0.008 * u}}, Mat4().makeTranslation(0, yCut, cz), c.rigid(Neck), {.cols = 28});
      // a housing at each ear with a lamp, a spine over the back with the top light, a connector at the nape
      for (const double s : {1, -1}) {
        const Pt e = at(-0.12, s * 90 * DEG, -0.004 * u);
        const Mat4 em = stand(e.p, e.n, {u, u, u}, Y);
        lathe(c.m("main"), {{0.04, 0}, {0.04, 0.01}, {0.031, 0.017}, {0.02, 0.017}}, em, hd, {.cols = 12});
        lathe(c.m(lit(c, "metal", s > 0 ? 0 : 1)), {{0.02, 0.015}, {0.014, 0.0195}, {0, 0.0195}}, em, hd, {.cols = 10});
      }
      List<Vec3> spine{at(74 * DEG, 0, 0.001 * u).p, at(88 * DEG, 0, 0.001 * u).p};
      for (int i = 0; i <= 14; i++) spine.push_back(at(lerp(86, a0 / DEG + 6, double(i) / 14) * DEG, PI, 0.001 * u).p);
      sweep(c.m("main"), spine, [=](double f) { return Girth(0.016 * u * (0.7 + 0.5 * f), 0.005 * u); }, hd, {.cols = 8, .caps = true, .up = X});
      const Pt tl = at(70 * DEG, 0, 0.002 * u);
      lamp(c, tl, Y, 0.036 * u, 0.016 * u, hd, "main", lit(c, "metal", 2), 0.006 * u);
      const Pt nb = at(a0 + 0.3, PI, 0);
      block(c.m("main"), nb, Y, 0.07 * u, 0.05 * u, 0.02 * u, hd, 0.85);
      port(c.m("metal"), nb.p.clone().addScaledVector(nb.n, 0.012 * u), nb.n.clone().add(Vec3(0, -0.8, 0)).normalize(), 0.011 * u, 0.03 * u, hd, 10);
      // glints so the glass reads; cracks when it has taken a knock
      for (const auto& [e0, e1, az, w] : {V4{52, 22, 38, 0.0034}, V4{16, 4, 44, 0.0024}}) {
        List<Vec3> g;
        for (int i = 0; i <= 8; i++) g.push_back(at(lerp(e0, e1, double(i) / 8) * DEG, (az + 3 * sin((double(i) / 8) * PI)) * DEG, 0.0006).p);
        sweep(c.m("ink"), g, [=, w = w](double f) { return Girth(0.0008, w * u * sin(PI * clamp(f, 0.04, 0.96))); }, hd, {.cols = 5, .caps = true, .up = Z});
      }
      if (c.ragged()) {
        const Pt o = at(lerp(10, 40, c.rand(1)) * DEG, -lerp(15, 50, c.rand(2)) * DEG, 0.0008);
        const int many = c.torn() ? 7 : 4;
        for (int i = 0; i < many; i++) {
          List<Vec3> g{o.p};
          double el = asin(o.n.y);
          double az = atan2(o.n.x, o.n.z);
          const double da = (double(i) / many + 0.1 * c.rand(3 + i)) * TAU;
          for (int j = 0; j < 4; j++) {
            const double kink = da + 0.9 * (c.rand(10 + i * 4 + j) - 0.5);
            el += 0.11 * sin(kink) * (c.torn() ? 1.4 : 1);
            az += 0.13 * cos(kink) * (c.torn() ? 1.4 : 1);
            g.push_back(at(el, az, 0.0008).p);
          }
          sweep(c.m("ink"), g, [=](double f) { return 0.0011 * u * (1 - 0.7 * f); }, hd, {.cols = 4});
        }
      }
    },
  });

  registerPart({
    .id = "cyberhelm",
    .slot = "hat",
    .filed = filed("scifi"),
    .label = "Trooper helmet",
    .tags = {"closed", "sealed"},
    .channels = {
      {"main", {.label = "Shell", .color = "#4a515c", .kind = "metal"}},
      {"trim", {.label = "Faceplate & crest", .color = "#1e2126", .kind = "metal"}},
      {"accent", {.label = "Markings", .color = "#d98a2b", .kind = "plastic"}},
      {"glow", {.label = "Visor & vents", .color = "#45d6ff", .kind = "glow"}},
      {"ink", PANEL_INK},
    },
    .hat = HatDef{.hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const Tube& head = c.t.head;
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double te = head.m("eyes");
      const double gap = 0.013 * hs;
      const Gap shell = muzzle(c, gap);
      c.loft("main", "head", {.from = 0.035, .to = 1, .rows = 26, .cols = 44, .offset = [=](double, double th, double t) { return shell(th, t); }, .lipStart = 0.012});
      // faceplate: a jaw guard with a keel down the middle and lit vents in the cheeks
      const Line jaw = [=](double th) { return te - 0.075 + 0.05 * smoothstep(40, 80, fromFront(th)); };
      c.loft("trim", "head", {.from = 0.045, .to = jaw, .cols = 30, .steps = 8, .theta = V2{FRONT - 1.3, FRONT + 1.3}, .offset = [=](double, double th, double t) { return shell(th, t) + 0.006 * hs; }, .lipStart = 0.006, .lipEnd = 0.006});
      panel(c, "main", "head", 0.06, te - 0.085, FRONT - 0.17, FRONT + 0.17, [=](double th, double t) { return shell(th, t) + 0.006 * hs; }, {.thick = 0.006 * hs, .bevel = 0.006, .rows = 6, .cols = 4});
      const Str g = lit(c, "trim");
      for (const double s : {1, -1})
        for (int i = 0; i < 3; i++) {
          const double t0 = 0.11 + 0.055 * i;
          panel(c, g, "head", t0, t0 + 0.026, FRONT + s * 0.34, FRONT + s * (0.74 + 0.08 * i), [=](double th, double t) { return shell(th, t) + 0.0065 * hs; }, {.thick = 0.002 * hs, .bevel = 0.003, .cols = 4});
        }
      // the visor: one lit slit from temple to temple in a dark frame
      const Gap vis = [=](double th, double t) { return shell(th, t) + 0.001 * hs; };
      panel(c, "trim", "head", te - 0.058, te + 0.07, FRONT - 1.42, FRONT + 1.42, vis, {.thick = 0.005 * hs, .bevel = 0.006, .rows = 4, .cols = 26});
      const auto slit = [](double u) { return 0.016 + 0.02 * abs(u - 0.5); };
      c.loft(g, "head", {
        .from = [=](double th) { return te - 0.03 + slit((th - FRONT + 1.25) / 2.5) * 0.5; },
        .to = [=](double th) { return te + 0.05 - slit((th - FRONT + 1.25) / 2.5); },
        .cols = 26,
        .steps = 3,
        .theta = V2{FRONT - 1.25, FRONT + 1.25},
        .offset = [=](double, double th, double t) { return vis(th, t) + 0.0065 * hs; },
        .lipStart = 0.002,
        .lipEnd = 0.002,
      });
      if (c.ragged()) cracks(c, "ink", "head", [=](double th, double t) { return vis(th, t) + 0.0075 * hs; }, te - 0.02, te + 0.04, FRONT - 0.9, FRONT + 0.2);
      // a ribbed seal round the neck
      bellows(c, "trim", "torso", c.t.torso.m("neckBase", -0.004), c.t.torso.m("neckTop", 0.004), 0.0045, 0.003, 0.009, {.cols = 20});
      // a crest over the crown, a disc over each ear, a flash on the brow
      sweep(c.m("trim"), overTop(c, te + 0.13, head.m("ears") - 0.06, gap + 0.001 * hs), [=](double f) { return Girth(0.021 * hs * (0.75 + 0.25 * sin(PI * f)), 0.006 * hs); }, hd, {.cols = 8, .caps = true, .up = X});
      for (const double s : {0.0, PI}) {
        const Pt e = onHead(c, head.m("ears") + 0.02, s, gap / hs);
        const Mat4 em = stand(e.p, e.n, {hs, hs, hs}, Y);
        lathe(c.m("trim"), {{0.036, 0}, {0.036, 0.008}, {0.028, 0.014}, {0.016, 0.014}}, em, hd, {.cols = 10});
        lathe(c.m("main"), {{0.016, 0.012}, {0.011, 0.017}, {0, 0.017}}, em, hd, {.cols = 8});
      }
      if (!lost(c, 1, 0.5)) panel(c, "accent", "head", te + 0.16, te + 0.3, FRONT - 0.62, FRONT - 0.3, gap, {.thick = 0.0016 * hs, .bevel = 0.003, .cols = 3});
      lines(c, "ink", "head", gap + 0.0006, {{te + 0.1, 0.86, FRONT + 0.9, BACK - 0.9}, {te + 0.1, 0.86, FRONT - 0.9, BACK + 0.9 - TAU}}, 0.0016);
    },
  });

  registerPart({
    .id = "pilot",
    .slot = "hat",
    .filed = filed("scifi"),
    .label = "Flight helmet",
    .channels = {
      {"main", {.label = "Shell", .color = "#dedbd1", .kind = "plastic"}},
      {"visor", {.label = "Visor", .color = "#27394b", .kind = "glass", .opacity = 0.82}},
      {"trim", {.label = "Edge, cups & boom", .color = "#1d1f23", .kind = "rubber"}},
      {"accent", {.label = "Stripe", .color = "#c8452f", .kind = "plastic"}},
      {"glow", GLOW},
    },
    .hat = HatDef{.hair = "tuck", .hidesEars = true},
    .build = [](Ctx& c) {
      const Tube& head = c.t.head;
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double brow = head.m("brow");
      const double ears = head.m("ears");
      const double gap = hats::gapOf(c, ears) + 0.007 * hs;
      // open-faced: the shell comes down over the ears and the nape
      const Line edge = [=](double th) { return lerp(brow + 0.075, ears - 0.11, smoothstep(26, 58, fromFront(th))) + 0.03 * smoothstep(130, 180, fromFront(th)); };
      c.loft("main", "head", {.from = edge, .to = 1, .rows = 18, .cols = 44, .offset = gap, .lipStart = 0.008});
      List<Vec3> rim;
      for (int i = 0; i < 44; i++) {
        const double th = (double(i) / 44) * TAU;
        rim.push_back(onHead(c, edge(th), th, gap / hs - 0.001).p);
      }
      sweep(c.m("trim"), rim, 0.0055 * hs, hd, {.closed = true, .cols = 6});
      // the visor pushed up on its track, a knob at each end; a stripe over the crown
      const double v0 = brow + 0.09;
      const double v1 = brow + 0.23;
      const double span = 1.08;
      if (!lost(c, 1, 0.45)) {
        c.loft("visor", "head", {.from = v0, .to = v1, .cols = 28, .steps = 6, .theta = V2{FRONT - span, FRONT + span}, .offset = [=](double k, double th) { return gap + (0.006 + 0.007 * sin(PI * k) * cos(((th - FRONT) / span) * 1.2)) * hs; }, .lipStart = 0.003, .lipEnd = 0.003});
        if (c.ragged()) cracks(c, "trim", "head", gap + 0.0125 * hs, v0 + 0.02, v1 - 0.02, FRONT - 0.7, FRONT + 0.5);
      }
      for (const double s : {1, -1}) {
        const Pt k = onHead(c, lerp(v0, v1, 0.35), FRONT + s * (span + 0.1), gap / hs);
        lathe(c.m("trim"), {{0.015, 0}, {0.015, 0.008}, {0.009, 0.012}, {0, 0.012}}, stand(k.p, k.n, {hs, hs, hs}, Y), hd, {.cols = 8});
      }
      sweep(c.m("accent"), overTop(c, v1 + 0.012, ears - 0.04, gap + 0.0006 * hs, 18), Girth(0.02 * hs, 0.0016 * hs), hd, {.cols = 6, .caps = true, .up = X});
      // ear cups, the boom on the left one with a light on its hinge
      for (const double s : {1, -1}) {
        const Pt e = onHead(c, ears + 0.02, s > 0 ? 0 : PI, gap / hs);
        lathe(c.m("trim"), {{0.036, 0}, {0.036, 0.006}, {0.029, 0.012}, {0, 0.012}}, stand(e.p, e.n, {hs, hs, hs}, Y), hd, {.cols = 12});
        if (s > 0) {
          micBoom(c, "trim", "trim", 1, e.p.clone().add(Vec3(0.012 * hs, -0.022 * hs, 0.012 * hs)));
          slab(c.m(lit(c, "trim")), {e.p.clone().addScaledVector(e.n, 0.012 * hs), e.n}, Y, 0.012 * hs, 0.012 * hs, 0.003 * hs, hd, {.square = 0.75, .rows = 3, .cols = 6});
        }
      }
    },
  });

  registerPart({
    .id = "commset",
    .slot = "hat",
    .filed = filed("scifi"),
    .label = "Comms headset",
    .channels = {
      {"main", {.label = "Band & cups", .color = "#2b2e35", .kind = "plastic"}},
      {"pad", {.label = "Cushions", .color = "#15161a", .kind = "rubber"}},
      {"metal", {.label = "Antenna & boom", .color = "#9aa0a8", .kind = "metal"}},
      {"glow", GLOW},
    },
    .hat = HatDef{.hair = "keep"},
    .build = [](Ctx& c) {
      const Tube& head = c.t.head;
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double ears = head.m("ears") + 0.025;
      const auto over = [&](double th) { return [&c, th, hs](double t) { return hairOffsetAt(c, t, th) + 0.004 * hs; }; };
      List<Vec3> hoopLine = meridian(c, 0, ears + 0.05, 1, over(0), 9);
      const List<Vec3> down = meridian(c, PI, 1, ears + 0.05, over(PI), 9);
      hoopLine.insert(hoopLine.end(), down.begin() + 1, down.end());
      sweep(c.m("main"), hoopLine, Girth(0.0125 * hs, 0.0034 * hs), hd, {.cols = 8, .caps = true, .up = Z});
      for (const double s : {1, -1}) {
        const double th = s > 0 ? 0 : PI;
        const Pt e = onHead(c, ears, th, max(hairOffsetAt(c, ears, th) / hs, 0.014));
        const Mat4 em = stand(e.p, e.n, {hs, hs, hs}, Y);
        lathe(c.m("pad"), {{0.03, -0.012}, {0.038, -0.006}, {0.038, 0.004}, {0.032, 0.008}}, em, hd, {.cols = 14});
        lathe(c.m("main"), {{0.035, 0.004}, {0.035, 0.016}, {0.026, 0.023}, {0.014, 0.023}}, em, hd, {.cols = 14});
        lathe(c.m(lit(c, "pad", s > 0 ? 0 : 1)), {{0.014, 0.021}, {0.01, 0.0255}, {0, 0.0255}}, em, hd, {.cols = 10});
        const Vec3 out = e.p.clone().addScaledVector(e.n, 0.018 * hs);
        if (s > 0) micBoom(c, "metal", "pad", 1, out.clone().add(Vec3(0, -0.02 * hs, 0.02 * hs)));
        else if (!lost(c, 1, 0.5)) {
          // the antenna, raked back
          const Vec3 tipP = out.clone().add(Vec3(-0.004 * hs, 0.15 * hs, -0.045 * hs));
          const Vec3 bentTip = c.torn() ? tipP.clone().add(Vec3(-0.03 * hs, -0.04 * hs, -0.03 * hs)) : tipP;
          sweep(c.m("metal"), {out.clone().add(Vec3(0, 0.02 * hs, -0.01 * hs)), out.clone().lerp(tipP, 0.55), bentTip}, [=](double f) { return 0.0032 * hs * (1 - 0.5 * f); }, hd, {.cols = 6, .caps = true});
          ball(c.m(lit(c, "pad", 2)), Mat4().makeTranslation(bentTip.x, bentTip.y, bentTip.z).scale(Vec3(0.005 * hs, 0.005 * hs, 0.005 * hs)), hd, {.rows = 4, .cols = 6});
        }
      }
    },
  });

  // ---- masks ---------------------------------------------------------------------------

  registerPart({
    .id = "rebreather",
    .slot = "mask",
    .filed = filed("scifi"),
    .label = "Rebreather",
    .tags = {"rigid"},
    .channels = {
      {"main", {.label = "Mask", .color = "#2b2e33", .kind = "rubber"}},
      {"metal", {.label = "Canister & ports", .color = "#8e969f", .kind = "metal"}},
      {"hose", {.label = "Hoses", .color = "#474c55", .kind = "rubber"}},
      {"strap", {.label = "Strap", .color = "#1b1c1f", .kind = "cloth"}},
      {"glow", GLOW},
    },
    .build = [](Ctx& c) {
      const auto f = body::faceInfo(c);
      const double U = c.d.hh / 0.235;
      const Skin& hd = c.rigid(Head);
      const Tube& t = c.t.torso;
      const Vec3 mid = f.nose.clone().lerp(f.mouth, 0.62);
      const Vec3 cup(0, mid.y - 0.003 * U, f.mouth.z - 0.012 * U);
      const double depth = f.nose.z - cup.z + 0.012 * U;
      ball(c.m("main"), Mat4().makeTranslation(cup.x, cup.y, cup.z).scale(Vec3(0.044 * U, 0.047 * U, depth)), hd, {
        .rows = 9,
        .cols = 16,
        .warp = [](Vec3& q) {
          q.multiplyScalar(1 / max(abs(q.x), abs(q.y) * 0.96, abs(q.z), 0.8));
          if (q.z < 0) q.z *= 0.3;
          // narrower over the bridge of the nose
          if (q.y > 0) q.x *= 1 - 0.35 * q.y;
        },
      });
      headStrap(c, "strap", c.t.head.m("nose") + 0.01, 42);
      // the canister on the front, lit when the scrubber is live
      const Vec3 fp(0, cup.y - 0.008 * U, cup.z + depth * 0.94);
      const Vec3 dir = Vec3(0, -0.25, 1).normalize();
      const Mat4 fm = stand(fp, dir, {U, U, U}, Y);
      lathe(c.m("metal"), {{0.024, -0.004}, {0.027, 0.002}, {0.027, 0.006}, {0.024, 0.008}, {0.024, 0.012}, {0.027, 0.014}, {0.027, 0.018}, {0.022, 0.022}, {0.014, 0.022}}, fm, hd, {.cols = 14});
      lathe(c.m(lit(c, "strap")), {{0.014, 0.02}, {0.01, 0.024}, {0, 0.024}}, fm, hd, {.cols = 10});
      // a hose from each cheek back over the shoulder to the pack
      const double out = topLayer(c) + 0.014;
      for (const double s : {1, -1}) {
        const Vec3 p0(s * 0.038 * U, cup.y - 0.006 * U, cup.z + depth * 0.3);
        const Vec3 d0 = Vec3(s, -0.15, -0.1).normalize();
        port(c.m("metal"), p0, d0, 0.011 * U, 0.016 * U, hd, 10);
        const bool loose = s < 0 && c.torn();
        const Pt sh = on(t, t.m("collar", 0.012), (s > 0 ? 0 : PI) - s * 0.5, out + 0.006);
        const Pt bk = on(t, t.m("shoulder", -0.04), BACK + s * 0.42, out);
        const List<Vec3> keys = loose
          ? List<Vec3>{p0.clone().addScaledVector(d0, 0.012 * U), p0.clone().addScaledVector(d0, 0.05 * U).add(Vec3(0, -0.02, 0.01)), Vec3(s * 0.085 * U, c.d.chinY - 0.06, cup.z + 0.02), Vec3(s * 0.07 * U, c.d.chinY - 0.13, cup.z + 0.035)}
          : List<Vec3>{p0.clone().addScaledVector(d0, 0.012 * U), p0.clone().addScaledVector(d0, 0.05 * U).add(Vec3(0, -0.012, -0.012)), Vec3(sh.p.x * 0.96, sh.p.y + 0.022, sh.p.z + 0.035), sh.p.clone().add(Vec3(0, 0.004, -0.012)), bk.p.clone().add(Vec3(0, 0.03, -0.006)), bk.p};
        hose(c.m("hose"), keys, 0.0095 * sqrt(U), [&](const Vec3&, double k) { return loose ? hd : mixSkin({{Head, 1 - smoothstep(0.12, 0.5, k)}, {Chest, smoothstep(0.12, 0.5, k)}}); });
        if (!loose) port(c.m("metal"), bk.p.clone().addScaledVector(bk.n, -0.004), Vec3(0, 0.3, -1).normalize(), 0.012, 0.012, c.rigid(Chest), 10);
      }
    },
  });

  registerPart({
    .id = "facevisor",
    .slot = "mask",
    .filed = filed("scifi"),
    .label = "Face shield",
    .tags = {"rigid"},
    .channels = {
      {"lens", {.label = "Shield", .color = "#9fe0ea", .kind = "glass", .opacity = 0.3}},
      {"main", {.label = "Brow band", .color = "#2b2e35", .kind = "plastic"}},
      {"metal", {.label = "Pivots", .color = "#9aa0a8", .kind = "metal"}},
      {"glow", {.label = "Display", .color = "#45d6ff", .kind = "glow"}},
    },
    .build = [](Ctx& c) {
      const Tube& head = c.t.head;
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double brow = head.m("brow");
      const double te = head.m("eyes");
      const double span = 82;
      const Gap over = [&c, hs](double th, double t) { return hairOffsetAt(c, t, th) + 0.002 * hs; };
      hoop(c, "main", brow + 0.03, brow + 0.085, over, 0.003 * hs, 36);
      const double front = noseTip(c) + 0.02 * hs;
      const Gap off = [=](double th, double t) { return lerp(0.006 * hs, front, pow(cos((min(fromFront(th), span) / span) * 90 * DEG), 0.7)) + 0.022 * hs * (1 - smoothstep(0.02, 0.4, t)) * near(th, FRONT, 1.5); };
      const Line low = [=](double th) { return 0.03 + 0.34 * pow(smoothstep(48, span, fromFront(th)), 1.5); };
      c.loft("lens", "head", {.from = low, .to = brow + 0.07, .cols = 44, .steps = 9, .theta = V2{FRONT - span * DEG, FRONT + span * DEG}, .offset = [=](double, double th, double t) { return max(off(th, t), over(th, t) + 0.002); }});
      for (const double s : {1, -1}) {
        const Pt k = onHead(c, brow + 0.058, FRONT + s * (span - 4) * DEG, over(FRONT + s * span * DEG, brow + 0.058) / hs + 0.004);
        lathe(c.m("metal"), {{0.013, 0}, {0.013, 0.006}, {0.008, 0.009}, {0, 0.009}}, stand(k.p, k.n, {hs, hs, hs}, Y), hd, {.cols = 8});
      }
      // the display: a horizon line and a few ticks lit inside the shield, in front of the left eye
      const Str g = lit(c, "main");
      const Gap hud = [=](double th, double t) { return off(th, t) + 0.0006; };
      if (!c.torn()) {
        strip(c, g, "head", [&](double k) { return V2{te + 0.055, FRONT + lerp(-0.62, 0.18, k)}; }, hud, 0.0016 * hs, 10, 0.0008);
        for (int i = 0; i < 4; i++) strip(c, g, "head", [&](double k) { return V2{te + 0.035 - 0.014 * k, FRONT - 0.58 + 0.1 * i}; }, hud, 0.0014 * hs, 2, 0.0008);
        strip(c, g, "head", [&](double k) { return V2{te - 0.07, FRONT + lerp(-0.5, -0.2, k)}; }, hud, 0.0034 * hs, 4, 0.0008);
      }
      if (c.ragged()) cracks(c, "main", "head", [=](double th, double t) { return off(th, t) + 0.0008; }, te - 0.12, te + 0.08, FRONT - 0.2, FRONT + 0.8);
    },
  });

  registerPart({
    .id = "cybermask",
    .slot = "mask",
    .filed = filed("scifi"),
    .label = "Plated half-mask",
    .tags = {"rigid"},
    .channels = {
      {"main", {.label = "Plates", .color = "#4a515c", .kind = "metal"}},
      {"trim", {.label = "Keel & filters", .color = "#1e2126", .kind = "metal"}},
      {"strap", {.label = "Strap", .color = "#1b1c1f", .kind = "cloth"}},
      {"glow", {.label = "Vents", .color = "#ff6a3a", .kind = "glow"}},
    },
    .build = [](Ctx& c) {
      const Tube& head = c.t.head;
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double tn = head.m("nose");
      const Gap shell = muzzle(c, 0.0055 * hs, 0.004);
      // from under the chin to the bridge of the nose, cut away under the cheekbones
      const Line top = [=](double th) { return tn + 0.085 - 0.07 * smoothstep(22, 70, fromFront(th)); };
      c.loft("main", "head", {.from = 0.04, .to = top, .cols = 34, .steps = 9, .theta = V2{FRONT - 1.5, FRONT + 1.5}, .offset = [=](double, double th, double t) { return shell(th, t); }, .lipStart = 0.005, .lipEnd = 0.005});
      panel(c, "trim", "head", 0.05, tn + 0.075, FRONT - 0.15, FRONT + 0.15, shell, {.thick = 0.005 * hs, .bevel = 0.005, .rows = 8, .cols = 4});
      headStrap(c, "strap", tn - 0.02, 78);
      const Str g = lit(c, "trim");
      for (const double s : {1, -1}) {
        // three raked vents in each cheek, a filter disc at the hinge of the jaw
        for (int i = 0; i < 3; i++) {
          const double t0 = 0.1 + 0.05 * i;
          if (lost(c, 2 + i + (s > 0 ? 0 : 3), 0.3)) continue;
          panel(c, g, "head", t0, t0 + 0.024, FRONT + s * 0.3, FRONT + s * (0.62 + 0.07 * i), shell, {.thick = 0.0022 * hs, .bevel = 0.003, .cols = 4});
        }
        const double th = FRONT + s * 1.12;
        const Pt k = onHead(c, tn - 0.07, th, shell(th, tn - 0.07) / hs);
        const Mat4 km = stand(k.p, k.n, {hs, hs, hs}, Y);
        lathe(c.m("trim"), {{0.022, 0}, {0.022, 0.006}, {0.018, 0.012}, {0.008, 0.012}}, km, hd, {.cols = 10});
        lathe(c.m("main"), {{0.008, 0.01}, {0.005, 0.014}, {0, 0.014}}, km, hd, {.cols = 8});
      }
    },
  });

  // ---- eyewear -------------------------------------------------------------------------

  registerPart({
    .id = "cybervisor",
    .slot = "glasses",
    .filed = filed("scifi"),
    .label = "Scanner visor",
    .channels = {
      {"main", {.label = "Band", .color = "#17181b", .kind = "plastic"}},
      {"trim", {.label = "Emitters", .color = "#8e969f", .kind = "metal"}},
      {"glow", {.label = "Scan line", .color = "#ff3b30", .kind = "glow"}},
    },
    .build = [](Ctx& c) {
      const Tube& head = c.t.head;
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double te = head.m("eyes");
      const double span = 102;
      const Line face = faceOff(c, 76);
      const Gap off = [=, &c](double th, double t) { return max(face(th), hairOffsetAt(c, t, th) + 0.0015 * hs); };
      const auto thin = [=](double th) { return 0.024 * smoothstep(48, span, fromFront(th)); };
      c.loft("main", "head", {
        .from = [=](double th) { return te - 0.042 + thin(th); },
        .to = [=](double th) { return te + 0.05 - thin(th); },
        .cols = 48,
        .steps = 4,
        .theta = V2{FRONT - span * DEG, FRONT + span * DEG},
        .offset = [=](double k, double th, double t) { return off(th, t) + 0.002 * hs * sin(PI * k); },
        .lipStart = 0.004,
        .lipEnd = 0.004,
      });
      const Str g = lit(c, "main");
      strip(c, g, "head", [&](double k) { return V2{te + 0.006, FRONT + lerp(-58, 58, k) * DEG}; }, [=](double th, double t) { return off(th, t) + 0.0016 * hs; }, 0.005 * hs, 22, 0.0014);
      for (const double s : {1, -1}) {
        const double th = FRONT + s * 72 * DEG;
        const Pt k = onHead(c, te + 0.004, th, off(th, te) / hs + 0.002);
        box(c.m("trim"), frame(k, Y, 0.002 * hs), {0.016 * hs, 0.022 * hs, 0.006 * hs}, hd);
      }
      if (c.torn()) cracks(c, "trim", "head", [=](double th, double t) { return off(th, t) + 0.003 * hs; }, te - 0.025, te + 0.035, FRONT - 0.8, FRONT + 0.3);
    },
  });

  registerPart({
    .id = "hud",
    .slot = "glasses",
    .filed = filed("scifi"),
    .label = "HUD eyepiece",
    .channels = {
      {"main", {.label = "Ear piece & arm", .color = "#2b2e35", .kind = "plastic"}},
      {"lens", {.label = "Display", .color = "#7fe3d2", .kind = "glass", .opacity = 0.42}},
      {"metal", {.label = "Fittings", .color = "#9aa0a8", .kind = "metal"}},
      {"glow", GLOW},
    },
    .build = [](Ctx& c) {
      const Tube& head = c.t.head;
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double te = head.m("eyes");
      const Line face = faceOff(c, 86);
      const Gap off = [=, &c](double th, double t) { return max(face(th) + 0.004 * hs, hairOffsetAt(c, t, th) + 0.002 * hs); };
      // worn on the left: a module over the ear, an arm round the temple, a pane in front of the eye
      const double e0 = 0.16;
      const Pt ep = on(head, te + 0.012, e0, off(e0, te));
      block(c.m("main"), ep, Y, 0.03 * hs, 0.044 * hs, 0.011 * hs, hd, 0.82);
      strip(c, "main", "head", [&](double k) { return V2{te + 0.03, lerp(e0 + 0.1, FRONT - 0.66, k)}; }, off, 0.0048 * hs, 10, 0.0036 * hs);
      const double p0 = FRONT - 0.7;
      const double p1 = FRONT - 0.14;
      c.loft("lens", "head", {.from = te - 0.03, .to = te + 0.048, .cols = 8, .steps = 3, .theta = V2{p0, p1}, .offset = [=](double, double th, double t) { return off(th, t) + 0.002 * hs; }, .lipStart = 0.0012, .lipEnd = 0.0012});
      strip(c, "metal", "head", [&](double k) { return V2{te + 0.05, lerp(p0, p1, k)}; }, [=](double th, double t) { return off(th, t) + 0.0014 * hs; }, 0.0026 * hs, 6, 0.003 * hs);
      const Str g = lit(c, "main");
      strip(c, g, "head", [&](double k) { return V2{te + 0.012, lerp(p0 + 0.1, p1 - 0.08, k)}; }, [=](double th, double t) { return off(th, t) + 0.0034 * hs; }, 0.0013 * hs, 5, 0.0008);
      strip(c, g, "head", [&](double k) { return V2{te + 0.03 - 0.03 * k, p0 + 0.2}; }, [=](double th, double t) { return off(th, t) + 0.0034 * hs; }, 0.0013 * hs, 3, 0.0008);
      slab(c.m(g), {ep.p.clone().addScaledVector(ep.n, 0.011 * hs).add(Vec3(0, 0.008 * hs, 0)), ep.n}, Y, 0.008 * hs, 0.014 * hs, 0.003 * hs, hd, {.square = 0.75, .rows = 3, .cols = 6});
      if (c.torn()) cracks(c, "main", "head", [=](double th, double t) { return off(th, t) + 0.0036 * hs; }, te - 0.02, te + 0.04, p0 + 0.05, p1 - 0.05);
    },
  });

  registerPart({
    .id = "optics",
    .slot = "glasses",
    .filed = filed("scifi"),
    .label = "Tri-lens optics",
    .channels = {
      {"main", {.label = "Housings", .color = "#4a515c", .kind = "metal"}},
      {"trim", {.label = "Face band & strap", .color = "#1e2126", .kind = "rubber"}},
      {"glow", {.label = "Lenses", .color = "#54f08a", .kind = "glow"}},
    },
    .build = [](Ctx& c) {
      // on the eyes themselves, looking where they look: a cup and a stepped tube before each, and between and above
      // them, on the plate that holds the two together, the third, a small one that sees far
      const glasses::Fit f = fit(c, {.wrap = 0, .tilt = 0, .out = 0.004});
      const Skin& hd = c.rigid(Head);
      const Tube& head = c.t.head;
      const double hs = f.hs, te = head.m("eyes"), R = 0.74 * f.W;
      // a turned piece: its radii against `r`, its heights in head units
      const auto turned = [&](const Str& ch, List<V2> prof, const Mat4& m, double r) {
        for (V2& q : prof) q = {q[0] * r, q[1] * hs};
        lathe(c.m(ch), prof, m, hd, {.cols = 16});
      };
      const auto tube = [&](const Mat4& m, double r, double len, double n) {
        turned("main", {{0.9, 0}, {0.9, len * 0.42}, {1.02, len * 0.46}, {1.02, len * 0.62}, {0.92, len * 0.66}, {0.92, len * 0.8}, {1.1, len * 0.86}, {1.1, len}, {0.86, len + 0.001}, {0.8, len - 0.005}}, m, r);
        // a ring to turn, ribbed, and the lens deep in its hood
        turned("trim", {{1.02, len * 0.47}, {1.07, len * 0.49}, {1.07, len * 0.59}, {1.02, len * 0.61}}, m, r);
        turned(lit(c, "trim", n), {{0.82, len - 0.0055}, {0.55, len - 0.003}, {0, len - 0.002}}, m, r);
      };
      for (const double sgn : {1, -1}) {
        const Mat4 M = f.M(sgn);
        turned("trim", {{0.8, -0.014}, {1.16, -0.012}, {1.22, -0.006}, {1.04, 0.005}, {0.8, 0.005}}, M, R);
        if (sgn > 0 || !lost(c, 1, 0.4)) tube(M, R, sgn > 0 ? 0.044 : 0.037, sgn > 0 ? 0 : 1);
      }
      // the plate from one to the other over the bridge of the nose, and the little scope on it
      const Vec3 a = f.P(1, -f.W * 0.72, 0.16 * f.W, 0.011 * hs), b = f.P(-1, -f.W * 0.72, 0.16 * f.W, 0.011 * hs), mid = a.clone().lerp(b, 0.5);
      box(c.m("main"), Mat4().setPosition(mid), {a.distanceTo(b), 0.017 * hs, 0.012 * hs}, hd);
      const Vec3 up = mid.clone().add(Vec3(0, 0.94 * R + 0.006 * hs, 0));
      box(c.m("main"), Mat4().setPosition(mid.clone().lerp(up, 0.5)), {0.011 * hs, up.y - mid.y + 0.008 * hs, 0.01 * hs}, hd);
      tube(stand(up, Z, {1, 1, 1}, Y), 0.5 * R, 0.03, 2);
      // the strap: off the outer side of each cup, round over the ears
      const double t1 = max(te + 0.03, earTopT(c) + 0.04), a0 = 56;
      headStrap(c, "trim", t1, a0, 0.008);
      for (const double sgn : {1, -1}) {
        const double th = FRONT - sgn * a0 * DEG;
        const Vec3 end = onHead(c, t1, th, hairOffsetAt(c, t1, th) / c.d.hs + 0.0025).p, cup = f.P(sgn, R * 1.12, 0, -0.005 * hs);
        const Vec3 m = clearHead(c, cup.clone().lerp(end, 0.5), 0.004 * hs);
        sweep(c.m("trim"), {cup, m, end, end.clone().add(Vec3(0, 0, -0.006 * hs))}, Girth(0.008 * hs, 0.0017 * hs), hd, {.cols = 6, .caps = true, .up = Y});
      }
    },
  });
}

// ---- shoulders -----------------------------------------------------------------------

/** A chamfered block: a ball squared off to flat faces with bevelled edges. */
void chamfer(Sink& sink, const Mat4& m, const Skin& skin, double k = 0.78, int rows = 8, int cols = 12) {
  ball(sink, m, skin, {.rows = rows, .cols = cols, .warp = [=](Vec3& q) { q.multiplyScalar(1 / max(abs(q.x), abs(q.y), abs(q.z), k)); }});
}
Mat4 at3(const Vec3& p) { return Mat4().makeTranslation(p.x, p.y, p.z); }
Mat4 sized(const Mat4& m, double x, double y, double z) { return m.clone().scale(Vec3(x, y, z)); }
Mat4 shift(double x, double y, double z) { return Mat4().makeTranslation(x, y, z); }
Mat4 turnX(double a) { return Mat4().makeRotationX(a); }
Mat4 turnZ(double a) { return Mat4().makeRotationZ(a); }

void bringShoulders() {
  registerPart({
    .id = "rank",
    .slot = "shoulders",
    .filed = filed("modern scifi"),
    .label = "Rank slides & badge",
    .channels = {
      {"main", {.label = "Slides", .color = "#1f2a44"}},
      {"bars", {.label = "Bars", .color = "#d9c070", .kind = "metal"}},
      {"badge", {.label = "Badge", .color = "#c9ccd2", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& arm = c.t.armL;
      const Tube& t = c.t.torso;
      const double g = armGap(c) + 0.002;
      const double UP = 90 * DEG;
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double AL = tube.length;
        const double t0 = arm.m("shoulder", -0.052);
        const double t1 = arm.m("shoulder", 0.006);
        // a cloth slide on the strap of each shoulder, with the bars of the rank across it
        patch(c, "main", tube, t0, t1, UP - 0.36, UP + 0.36, g, 0.0044, 4);
        const Doubles bars = c.torn() && sgn < 0 ? Doubles{} : c.ragged() && sgn < 0 ? Doubles{0.034} : Doubles{0.02, 0.034};
        for (const double d : bars) patch(c, "bars", tube, t0 + (d - 0.0042) / AL, t0 + (d + 0.0042) / AL, UP - 0.28, UP + 0.28, g + 0.0052, 0.002, 2);
      });
      // on the right breast of whatever top is worn (the left has the pocket): a name tape and, under it, a badge like a
      // small shield with a bar across
      if (!c.wears("top")) return;
      const Ease ease = topEase(c);
      const double G = topLayer(c) + 0.0015;
      const double th = FRONT + 0.47;
      const double tt = t.m("chest", 0.03);
      const Pt at = on(t, tt, th, G + ease(th, tt));
      const Skin sk = skinAt(t, tt);
      const auto P = inFrame(frame(at, Y));
      box(c.m("main"), frame({P(0, 0.019, 0.0008), at.n}, Y), {0.05, 0.0125, 0.0022}, sk);
      if (!c.ragged()) for (const double x : {-0.012, 0.003, 0.014}) box(c.m("ink"), frame({P(x - 0.003, 0.019, 0.0022), at.n}, Y), {x < 0 ? 0.012 : 0.008, 0.0028, 0.0008}, sk);
      if (c.torn()) return;
      slab(c.m("badge"), {P(0, -0.008, 0), at.n}, Y, 0.03, 0.032, 0.0036, sk, {.square = 0.8, .taper = 0.3, .rows = 4, .cols = 8});
      box(c.m("bars"), frame({P(0, -0.004, 0.0034), at.n}, Y), {0.019, 0.005, 0.0016}, sk);
    },
  });

  registerPart({
    .id = "powerpads",
    .slot = "shoulders",
    .filed = filed("scifi"),
    .label = "Power pauldrons",
    .channels = {
      {"main", {.label = "Plates", .color = "#66727f", .kind = "metal"}},
      {"trim", {.label = "Frame", .color = "#2b3038", .kind = "metal"}},
      {"accent", {.label = "Markings", .color = "#d98a2b", .kind = "plastic"}},
      {"glow", GLOW},
    },
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const Tube& arm = c.t.armL;
      const double G = topLayer(c);
      const double R = arm.ring(arm.m("shoulder")).r[2] + G + 0.02;
      c.sides([&](Side side, double sgn, SideBone bone) {
        const Tube& tube = c.tube("arm", side);
        const Skin skin = mixSkin({{bone("Deltoid"), 0.5}, {bone("Shoulder"), 0.5}});
        // a lame on the arm under each pad, then the pad itself: a rib over the top and a light let into its face
        c.loft("trim", tube, {.from = arm.m("shoulder", 0.03), .to = arm.m("shoulder", 0.12), .steps = 4, .offset = [=](double k) { return G + 0.006 + 0.008 * k * k; }, .lipStart = 0.006, .lipEnd = 0.007});
        if (sgn < 0 && lost(c, 1, 0.5)) return;
        shoulderCap(c, "main", sgn, R, skin, 0.018);
        const Vec3 ctr(sgn * (d.shX + 0.006), d.shoulderY + 0.018, 0);
        const Vec3 out(sgn * cos(0.3), -sin(0.3), 0);
        const Vec3 up(sgn * sin(0.3), cos(0.3), 0);
        block(c.m("trim"), {ctr.clone().addScaledVector(up, R * 0.82), up}, Z, 0.04, R * 2.2, 0.012, skin, 0.84);
        const Pt face{ctr.clone().addScaledVector(out, R * 1.13).addScaledVector(up, R * 0.3), out};
        slab(c.m("trim"), face, Z, R * 0.42, R * 1.5, 0.006, skin, {.square = 0.85, .rows = 4, .cols = 8});
        slab(c.m(lit(c, "accent", sgn > 0 ? 0 : 1)), {face.p.clone().addScaledVector(out, 0.0075), out}, Z, R * 0.24, R * 1.15, 0.004, skin, {.square = 0.85, .rows = 4, .cols = 8});
        if (sgn > 0)
          for (const double z : {0.5, -0.5})
            slab(c.m("accent"), {ctr.clone().addScaledVector(up, R * 0.84).add(Vec3(sgn * R * 0.55, -R * 0.1, z * R * 1.2)), up.clone().addScaledVector(out, 0.5).normalize()}, Z, R * 0.4, R * 0.22, 0.003, skin, {.square = 0.85, .rows = 3, .cols = 6});
      });
    },
  });

  registerPart({
    .id = "launcher",
    .slot = "shoulders",
    .filed = filed("scifi"),
    .label = "Shoulder launcher",
    .channels = {
      {"main", {.label = "Pod", .color = "#59616d", .kind = "metal"}},
      {"trim", {.label = "Mount & tubes", .color = "#22252b", .kind = "metal"}},
      {"strap", {.label = "Straps", .color = "#2c2e2b", .kind = "cloth"}},
      {"accent", {.label = "Warheads", .color = "#c8452f", .kind = "plastic"}},
      {"glow", {.label = "Sight", .color = "#ff3b30", .kind = "glow"}},
    },
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const Tube& t = c.t.torso;
      const double hs = d.hs;
      const Skin& chest = c.rigid(Chest);
      const double G = topLayer(c);
      // carried on the right: a saddle on the shoulder strapped front and back, the pod on a pivot above it
      const double x0 = -max(d.shX - 0.045, 0.085 * hs + 0.062);
      for (const double a : {FRONT + 0.95, BACK - 0.95}) strip(c, "strap", "torso", [&](double f) { return V2{lerp(t.m("chest", -0.03), t.m("collar", 0.004), f), a + (a < PI ? 0.22 : -0.22) * f}; }, G + 0.001, 0.012, 10, 0.0034);
      strip(c, "strap", "torso", [&](double f) { return V2{t.m("chest", -0.03), lerp(FRONT + 0.95, BACK - 0.95, f)}; }, G + 0.001, 0.011, 12, 0.0034);
      slab(c.m("trim"), {Vec3(x0, d.shoulderY + 0.05 + G * 0.7, -0.012), Vec3(-0.3, 1, -0.05).normalize()}, Z, 0.085, 0.13, 0.022, chest, {.square = 0.8, .rows = 5, .cols = 10});
      const Vec3 base(x0 - 0.004, d.shoulderY + 0.088 + G * 0.7, -0.028);
      chamfer(c.m("trim"), sized(at3(base), 0.02, 0.03, 0.03), chest, 0.7, 5, 8);
      const Mat4 m = at3(base.clone().add(Vec3(0, 0.056, 0.012))).multiply(turnX(-0.14));
      const auto P = inFrame(m);
      chamfer(c.m("main"), sized(m, 0.05, 0.041, 0.095), chest, 0.82, 8, 12);
      chamfer(c.m("trim"), sized(m.clone().multiply(shift(0, 0, 0.004)), 0.053, 0.044, 0.02), chest, 0.82, 5, 12);
      // four tubes in the face, a warhead in each that is still loaded; the sight on the inboard side
      int n = 0;
      for (const double ix : {1, -1})
        for (const double iy : {1, -1}) {
          const Mat4 tm = m.clone().multiply(shift(ix * 0.022, iy * 0.018, 0.094)).multiply(turnX(90 * DEG));
          lathe(c.m("trim"), {{0.017, -0.004}, {0.017, 0.006}, {0.0125, 0.006}, {0.0125, -0.02}}, tm, chest, {.cols = 10});
          if (!lost(c, 2 + n++, 0.6)) lathe(c.m("accent"), {{0.0115, -0.018}, {0.0115, -0.004}, {0.007, 0.004}, {0, 0.007}}, tm, chest, {.cols = 8});
        }
      slab(c.m("trim"), {P(0.05, 0.008, 0.03), X}, Z, 0.03, 0.07, 0.014, chest, {.square = 0.8, .rows = 4, .cols = 8});
      lathe(c.m(lit(c, "trim")), {{0.009, 0}, {0.006, 0.004}, {0, 0.004}}, at3(P(0.058, 0.008, 0.066)).multiply(turnX(90 * DEG)), chest, {.cols = 8});
      lathe(c.m("trim"), {{0.03, 0}, {0.034, 0.012}, {0.024, 0.02}, {0.018, 0.012}}, at3(P(0, 0, -0.09)).multiply(turnX(-90 * DEG)), chest, {.cols = 10});
    },
  });

  registerPart({
    .id = "drone",
    .slot = "shoulders",
    .filed = filed("scifi"),
    .label = "Shoulder drone",
    .about = "A drone the size of two fists docked on the left shoulder: a pod with one lit eye in front, a ducted rotor out on each side, a fin and a whip aerial behind, clipped to a post on a saddle that is strapped front and back. It goes up when it is sent and comes back to its post. Scouts, surveyors, couriers, anybody who wants eyes round the corner. A torn one has lost a rotor.",
    .walks = {"guard", "rogue", "learned", "traveller", "labourer"},
    .channels = {
      {"main", {.label = "Shell", .color = "#d5dade", .kind = "plastic"}},
      {"trim", {.label = "Dock & ducts", .color = "#262a30", .kind = "metal"}},
      {"strap", {.label = "Straps", .color = "#2c2e2b", .kind = "cloth"}},
      {"glow", {.label = "Eye", .color = "#45d6ff", .kind = "glow"}},
    },
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const Tube& t = c.t.torso;
      const Skin& chest = c.rigid(Chest);
      const double hs = d.hs, G = topLayer(c);
      // on the left: a saddle on the shoulder strapped front and back, a post on it, and the drone clipped to the post
      const double x0 = max(d.shX - 0.006, 0.085 * hs + 0.094), k = 1.3;
      const auto big = [=](const Mat4& m) { return m.clone().multiply(Mat4().makeScale(k, k, k)); };
      for (const double a : {FRONT - 0.95, BACK + 0.95}) strip(c, "strap", "torso", [&](double f) { return V2{lerp(t.m("chest", -0.03), t.m("collar", 0.004), f), a + (a < PI ? -0.22 : 0.22) * f}; }, G + 0.001, 0.012, 10, 0.0034);
      strip(c, "strap", "torso", [&](double f) { return V2{t.m("chest", -0.03), lerp(FRONT - 0.95, BACK + 0.95 - TAU, f)}; }, G + 0.001, 0.011, 12, 0.0034);
      slab(c.m("trim"), {Vec3(x0, d.shoulderY + 0.05 + G * 0.7, -0.012), Vec3(0.3, 1, -0.05).normalize()}, Z, 0.085, 0.12, 0.02, chest, {.square = 0.8, .rows = 5, .cols = 10});
      const Vec3 base(x0 + 0.004, d.shoulderY + 0.07 + G * 0.7, -0.016);
      lathe(c.m("trim"), {{0.016, 0}, {0.016, 0.006}, {0.008, 0.012}, {0.008, 0.04}, {0.013, 0.046}, {0, 0.046}}, at3(base), chest, {.cols = 10});
      const Mat4 m = at3(base.clone().add(Vec3(0, 0.046 + 0.028 * k, 0.008))).multiply(turnX(-0.1));
      const auto P = [=, P0 = inFrame(m)](double x, double y, double z) { return P0(x * k, y * k, z * k); };
      // the pod, a darker belly where it sits on the post, and the eye in its nose
      chamfer(c.m("main"), sized(m, 0.04 * k, 0.03 * k, 0.062 * k), chest, 0.9, 8, 12);
      chamfer(c.m("trim"), sized(m.clone().multiply(shift(0, -0.02 * k, -0.004 * k)), 0.03 * k, 0.014 * k, 0.046 * k), chest, 0.8, 4, 10);
      const Mat4 nose = big(at3(P(0, 0.002, 0.058)).multiply(turnX(90 * DEG)));
      lathe(c.m("trim"), {{0.019, -0.004}, {0.021, 0.004}, {0.015, 0.008}, {0.015, 0.002}}, nose, chest, {.cols = 12});
      lathe(c.m(lit(c, "trim")), {{0.0145, 0.003}, {0.011, 0.0085}, {0, 0.0105}}, nose, chest, {.cols = 12});
      // a duct on each side with its rotor in it, on a short arm
      for (const double s : {1, -1}) {
        if (c.torn() && s > 0) continue;
        const Mat4 at = big(at3(P(s * 0.078, 0.004, 0.0)));
        sweep(c.m("trim"), {P(s * 0.036, 0.0, 0.0), P(s * 0.05, 0.004, 0.0)}, 0.006 * k, chest, {.cols = 6, .caps = true});
        lathe(c.m("trim"), {{0.03, -0.011}, {0.034, -0.006}, {0.034, 0.006}, {0.03, 0.011}, {0.0275, 0.006}, {0.0275, -0.006}}, at, chest, {.cols = 16});
        lathe(c.m("main"), {{0, -0.007}, {0.007, -0.006}, {0.007, 0.006}, {0, 0.009}}, at, chest, {.cols = 8});
        for (int i = 0; i < 3; i++) box(c.m("trim"), at.clone().multiply(Mat4().makeRotationY((double(i) / 3) * TAU + 0.4 * s)).multiply(turnX(0.3)).multiply(shift(0.017, 0, 0)), {0.022, 0.0018, 0.008}, chest);
      }
      // a fin and a whip aerial behind
      chamfer(c.m("main"), sized(m.clone().multiply(shift(0, 0.028 * k, -0.05 * k)), 0.004 * k, 0.022 * k, 0.024 * k), chest, 0.6, 4, 6);
      if (!c.ragged()) sweep(c.m("trim"), {P(0.012, 0.026, -0.04), P(0.014, 0.07, -0.06), P(0.016, 0.115, -0.09)}, [](double f) { return 0.0022 - 0.0008 * f; }, chest, {.cols = 5, .caps = true});
    },
  });

  registerPart({
    .id = "cowl",
    .slot = "shoulders",
    .filed = filed("scifi"),
    .label = "Armoured cowl",
    .channels = {
      {"main", {.label = "Plates", .color = "#4a515c", .kind = "metal"}},
      {"trim", {.label = "Clasp & edging", .color = "#1e2126", .kind = "metal"}},
      {"glow", GLOW},
      {"ink", PANEL_INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double G = topLayer(c) + 0.005;
      const Str g = lit(c, "trim");
      // a yoke over the chest, the shoulders and the blades, pointed front and back
      const Drape dr = drape(c, G, max(G, (c.has("top", "sleeves") ? topLayer(c) : 0.004) + 0.008), 0.1);
      const Line reach = [](double th) { return 0.105 + 0.105 * pow(near(th, FRONT, 0.95), 1.4) + 0.085 * pow(near(th, BACK, 1.05), 1.4); };
      drapeSheet(c, "main", dr, [] { return 0; }, reach, [] { return 0; }, {.rows = 10, .cols = 64, .lip = 0.007});
      const int n = c.n(56);
      List<Vec3> edge;
      for (int i = 0; i < n; i++) edge.push_back(dr.at(drapePhi(double(i) / n), reach(drapePhi(double(i) / n)) - 0.004, 0.001));
      const auto onIt = [&](const Vec3& p) { return dr.skin(p); };
      sweep(c.m("trim"), edge, 0.0046, onIt, {.closed = true, .cols = 5});
      // (the lines the plates are joined in)
      for (const double th : {FRONT + 0.72, FRONT - 0.72, BACK + 0.75, BACK, BACK - 0.75}) {
        List<Vec3> pts;
        for (int i = 0; i < 9; i++) pts.push_back(dr.at(th, lerp(0.02, reach(th) - 0.014, double(i) / 8), 0.0009));
        sweep(c.m("ink"), pts, 0.0013, onIt, {.cols = 3});
      }
      // the collar: standing clear of the neck, tall behind the head, open at the throat, lit along its edge
      const double open = c.torn() ? 0.95 : 0.55;
      const Line high = [t = &t](double th) { return t->m("neckBase", 0.012 + 0.04 * near(th, BACK, 1.9)); };
      const auto flare = [=](double k) { return G - 0.002 + 0.028 * k * k; };
      c.loft("main", "torso", {.from = t.m("neckBase", -0.03), .to = high, .cols = 32, .steps = 7, .theta = V2{FRONT + open, FRONT + TAU - open}, .offset = flare, .lipStart = 0.004, .lipEnd = 0.008});
      strip(c, g, "torso", [&](double f) {
        const double th = FRONT + lerp(open + 0.06, TAU - open - 0.06, f);
        return V2{lerp(t.m("neckBase", -0.03), high(th), 0.78), th};
      }, flare(0.78) + 0.0012, 0.0042, 30);
      // the clasp at the throat
      const Mat4 cm = stand(dr.at(FRONT, reach(FRONT) - 0.05, 0), dr.normal(FRONT, reach(FRONT) - 0.05), {1, 1, 1}, Y);
      const Skin& chest = c.rigid(Chest);
      lathe(c.m("trim"), {{0.028, 0}, {0.028, 0.007}, {0.02, 0.011}, {0.017, 0.007}}, cm, chest, {.cols = 6});
      lathe(c.m(lit(c, "main", 1)), {{0.017, 0.006}, {0.012, 0.009}, {0, 0.009}}, cm, chest, {.cols = 6});
    },
  });
}

// ---- hip -----------------------------------------------------------------------------

/** A point on whatever covers the hips: `dy` metres above the hip line, `lift` proud of the clothes. */
Pt hipAt(Ctx& c, double theta, double dy = 0, double lift = 0) {
  const Tube& t = c.t.torso;
  const double tt = t.tOf(c.d.hipY + dy);
  return on(t, tt, theta, waistGap(c)(theta, tt) + lift);
}
/** The clip an item hangs from: a tab of webbing over the belt line with a metal keeper. Returns the frame it hangs in. */
Mat4 hipClip(Ctx& c, const Str& strapCh, const Str& metalCh, double theta, double w, const Skin& skin) {
  const Pt a = hipAt(c, theta, 0.072);
  slab(c.m(strapCh), a, Y, w, 0.05, 0.007, skin, {.square = 0.85, .rows = 4, .cols = 6});
  box(c.m(metalCh), frame(a, Y, 0.007), {w + 0.008, 0.008, 0.004}, skin);
  return frame(hipAt(c, theta, 0.02), Y, 0);
}

/** How far the datapad's sleeve stands off the hip: room for the fingers that go in behind the slate. */
constexpr double SLEEVE_OFF = 0.005;
/** And how far it is canted, degrees. */
constexpr double SLEEVE_CANT = 38;

}  // namespace

void blasterGun(Ctx& c, const Str& metal, const Str& grip, const Str& lampCh, const Mat4& M, const Skin& skin) {
  Sink& g = c.m(metal);
  block(g, M, {0, 0.06, 0.024}, {0.0145, 0.02, 0.058}, skin, {.k = 0.84});
  // the barrel in its shroud, ringed at the muzzle, and the emitter in it
  const Mat4 bore = M.clone().multiply(xf({0, 0.064, 0.08}, {PI / 2, 0, 0}));
  lathe(g, {{0.0125, 0}, {0.0125, 0.052}, {0.016, 0.055}, {0.016, 0.068}, {0.0135, 0.071}, {0.009, 0.071}, {0.008, 0.062}, {0, 0.062}}, bore, skin, {.cols = 8});
  lathe(c.m(lampCh), {{0.0055, 0.06}, {0.0055, 0.068}, {0, 0.07}}, bore, skin, {.cols = 6});
  // a cell under the barrel, a rail along the top, the guard, and a charge window in either side
  block(c.m(grip), M, {0, 0.036, 0.066}, {0.0095, 0.009, 0.03}, skin);
  block(c.m(grip), M, {0, 0.083, 0.02}, {0.006, 0.0045, 0.05}, skin);
  bent(g, M, {{0, 0.04, 0.026}, {0, 0.008, 0.03}, {0, 0.006, 0.05}, {0, 0.03, 0.058}}, 0.005, 0.0026, skin);
  for (const double s : {1, -1}) block(c.m(lampCh), M, {s * 0.0142, 0.062, 0.02}, {0.0016, 0.006, 0.017}, skin, {.k = 0.85, .rows = 4, .cols = 6});
  block(c.m(grip), M, {0, -0.012, -0.004}, {0.0125, 0.055, 0.019}, skin, {.turn = {0.3, 0, 0}, .k = 0.75});
}

namespace {

void bringHip() {
  registerPart({
    .id = "blaster",
    .slot = "hip",
    .filed = filed("scifi"),
    .label = "Holstered blaster",
    .keeps = {{"hipR", "pistol"}},
    .channels = {
      {"main", {.label = "Holster", .color = "#2c2e33", .kind = "plastic"}},
      {"metal", {.label = "Blaster", .color = "#8e969f", .kind = "metal"}},
      {"grip", {.label = "Grip & straps", .color = "#1a1b1e", .kind = "rubber"}},
      {"glow", {.label = "Charge", .color = "#ff8a2a", .kind = "glow"}},
    },
    .build = [](Ctx& c) {
      const Skin& skin = c.rigid(Hips);
      // on the right hip, forward of the arm, butt to the rear
      const Mat4 m = hipClip(c, "grip", "metal", PI - 0.4, 0.044, skin);
      // the blaster stands in it muzzle down, the receiver's end and the grip clear of the mouth
      const Vec3 fwd = Vec3(1, 0, 0).transformDirection(m);
      Fn<void(const Mat4&)> gun;
      if (!lost(c, 1, 0.45)) gun = [&](const Mat4& at) { blasterGun(c, "metal", "grip", lit(c, "grip"), at, skin); };
      const Mat4 M = c.keep("hipR", {.bone = Hips, .at = inFrame(m)(-0.0415, 0.062, 0.023), .y = fwd, .z = Vec3(0, -1, 0), .pull = {0, 0, -0.12}}, gun);
      // a hard shell cut to it, banded below its mouth
      holster(c.m("main"), M, skin, 0.165, 0.021);
      pocket(c.m("grip"), holsterFrame(M), {0.045, -0.058, 0}, {0.047, 0.01, 0.0225}, skin, {.k = 0.86, .rows = 3, .cols = 12});
    },
  });

  registerPart({
    .id = "cells",
    .slot = "hip",
    .filed = filed("scifi"),
    .label = "Power cells",
    .channels = {
      {"main", {.label = "Carrier", .color = "#2c2e33", .kind = "plastic"}},
      {"metal", {.label = "Cell caps", .color = "#9aa0a8", .kind = "metal"}},
      {"strap", {.label = "Webbing", .color = "#1a1b1e", .kind = "cloth"}},
      {"glow", {.label = "Charge", .color = "#7cf04a", .kind = "glow"}},
    },
    .build = [](Ctx& c) {
      // on the left hip, towards the front: three cells in a rack that gives way to the thigh
      const Skin& skin = c.rigid(LeftBelt);
      const Mat4 m = hipClip(c, "strap", "metal", FRONT - 0.95, 0.07, skin);
      const auto P = inFrame(m);
      const Vec3 out = Vec3(0, 0, 1).transformDirection(m);
      slab(c.m("main"), {P(0, -0.012, 0), out}, Y, 0.094, 0.07, 0.012, skin, {.square = 0.85, .rows = 4, .cols = 8});
      slab(c.m("strap"), {P(0, -0.014, 0.022), out}, Y, 0.098, 0.016, 0.006, skin, {.square = 0.85, .rows = 3, .cols = 8});
      for (int i = 0; i < 3; i++) {
        if (i == 1 && lost(c, 1, 0.6)) continue;
        const Mat4 cm = at3(P((i - 1) * 0.029, -0.046, 0.017));
        lathe(c.m("metal"), {{0, 0}, {0.011, 0}, {0.013, 0.003}, {0.013, 0.014}, {0.0115, 0.016}}, cm, skin, {.cols = 10});
        lathe(c.m(lit(c, "main", i)), {{0.0115, 0.015}, {0.0115, 0.05}}, cm, skin, {.cols = 10});
        lathe(c.m("metal"), {{0.0115, 0.049}, {0.013, 0.051}, {0.013, 0.062}, {0.009, 0.066}, {0.005, 0.066}, {0.005, 0.071}, {0, 0.071}}, cm, skin, {.cols = 10});
      }
    },
  });

  registerPart({
    .id = "datapad",
    .slot = "hip",
    .filed = filed("scifi"),
    .label = "Datapad",
    .keeps = {{"hipL", "datapad"}},
    .channels = {
      {"main", {.label = "Sleeve", .color = "#3a3d45", .kind = "cloth"}},
      {"trim", {.label = "Slate", .color = "#17181b", .kind = "plastic"}},
      {"metal", {.label = "Clip & bumpers", .color = "#9aa0a8", .kind = "metal"}},
      {"glow", {.label = "Screen", .color = "#45d6ff", .kind = "glow"}},
    },
    .build = [](Ctx& c) {
      const Skin& skin = c.rigid(Hips);
      // behind the left hip: the library's datapad (`props/house.cpp`) upright in an open sleeve, screen outwards. The sleeve
      // stands off the hip on a padded back and has no side to the front: the hand of this side comes in level from
      // there, its back to the hip and its fingers toward the spine behind the slate, the thumb over the screen, and
      // has the slate lying on its palm as `TakeNotes` holds one when it turns it up before the body (`SlateTake`).
      const double W = props::DATAPAD.w, H = props::DATAPAD.h, T = props::DATAPAD.deep, off = SLEEVE_OFF;
      const double hand = clamp(c.d.handLen / (0.172 * 1.27), 0.8, 1.2);
      // the slate's middle in the clip's frame, its top just under the keeper; and the sleeve is canted about it, the
      // top toward the spine, as far as a hand that comes down to the hip from its shoulder is slanted there
      const double my = 0.044 - H / 2;
      const Mat4 m = hipClip(c, "main", "metal", -0.7, 0.05, skin).multiply(xf({0, my, 0}, {0, 0, -SLEEVE_CANT * DEG})).multiply(xf({0, -my, 0}));
      const auto P = inFrame(m);
      const Vec3 out = Vec3(0, 0, 1).transformDirection(m), up = Vec3(0, 1, 0).transformDirection(m), in = Vec3(1, 0, 0).transformDirection(m);
      const auto pt = [&](double x, double y, double z) { return Pt{P(x, y, z + off), out}; };
      slab(c.m("main"), {P(0.012, my - 0.024, 0), out}, up, 0.07, 0.078, off - 0.002, skin, {.square = 0.85, .rows = 4, .cols = 6});
      slab(c.m("main"), pt(0, my - H / 2 + 0.024, T / 2), up, W + 0.014, 0.06, T + 0.006, skin, {.square = 0.85, .rows = 4, .cols = 8});
      slab(c.m("main"), pt(W / 2 + 0.001, my - 0.004, T / 2), up, 0.013, H - 0.036, T + 0.005, skin, {.square = 0.85, .rows = 4, .cols = 6});
      // a tab with a snap over the top corner by the spine holds it in
      slab(c.m("main"), pt(W / 2 - 0.016, my + H / 2 - 0.006, T + 0.001), up, 0.022, 0.034, 0.005, skin, {.square = 0.85, .rows = 3, .cols = 5});
      box(c.m("metal"), frame(pt(W / 2 - 0.016, my + H / 2 - 0.012, T + 0.004), up), {0.009, 0.009, 0.003}, skin);
      const Vec3 at = P(0, my, off + props::PALM * hand).addScaledVector(in, -props::DATAPAD.at[0]).addScaledVector(up, -props::DATAPAD.at[1]);
      const auto to = [&](const Str& ch) -> Sink& { return c.m(ch == "glow" ? lit(c, "trim") : ch == "trim" ? "metal" : "trim"); };
      c.keep("hipL", {.bone = Hips, .at = at, .y = up, .z = out, .pull = {-0.02, 0.062, 0.004}}, [&](const Mat4& k) { props::drawProp("datapad", k, skin, to, {.hand = hand, .worn = c.torn() ? 3 : c.ragged() ? 2 : 1}); });
    },
  });

  registerPart({
    .id = "grenades",
    .slot = "hip",
    .filed = filed("scifi"),
    .label = "Pulse grenades",
    .channels = {
      {"main", {.label = "Casings", .color = "#4f5a48", .kind = "metal"}},
      {"metal", {.label = "Caps & levers", .color = "#9aa0a8", .kind = "metal"}},
      {"strap", {.label = "Webbing", .color = "#1a1b1e", .kind = "cloth"}},
      {"glow", {.label = "Arming lights", .color = "#ff3b30", .kind = "glow"}},
    },
    .build = [](Ctx& c) {
      // a pair clipped to the right hip, towards the front, that gives way to the thigh
      const Skin& skin = c.rigid(RightBelt);
      const auto P = inFrame(hipClip(c, "strap", "metal", FRONT + 0.95, 0.064, skin));
      for (int i = 0; i < 2; i++) {
        if (i == 0 && lost(c, 1, 0.6)) continue;
        const double x = (i - 0.5) * 0.046;
        const Mat4 gm = at3(P(x, -0.034, 0.024));
        ball(c.m("main"), sized(gm, 0.021, 0.024, 0.021), skin, {.rows = 8, .cols = 12, .warp = [](Vec3& q) { q.y = sign(q.y) * pow(abs(q.y), 0.8); }});
        lathe(c.m("metal"), {{0.022, -0.004}, {0.0225, 0}, {0.022, 0.004}}, gm, skin, {.cols = 12});
        lathe(c.m("metal"), {{0.012, 0.02}, {0.012, 0.03}, {0.008, 0.033}, {0, 0.033}}, gm, skin, {.cols = 8});
        lathe(c.m(lit(c, "strap", i)), {{0.0215, 0.0065}, {0.0195, 0.0115}}, gm, skin, {.cols = 12});
        sweep(c.m("metal"), {P(x, -0.004, 0.026), P(x + 0.013, -0.006, 0.03), P(x + 0.021, -0.03, 0.036), P(x + 0.021, -0.046, 0.034)}, Girth(0.004, 0.0013), skin, {.cols = 5, .caps = true, .up = Z});
        sweep(c.m("metal"), {P(x - 0.006, 0.0, 0.026), P(x - 0.012, 0.012, 0.026), P(x - 0.006, 0.022, 0.014)}, 0.0014, skin, {.cols = 4});
      }
    },
  });
}

// ---- back ----------------------------------------------------------------------------

/** How far off the torso something worn over the top sits, easy tops included. */
Gap overTop2(Ctx& c, double extra = 0.001) {
  const Ease ease = topEase(c);
  const double g = (c.wears("top") ? topLayer(c) : 0.004) + extra;
  return [=](double th, double tt) { return g + ease(th, tt); };
}
/** Shoulder straps for a pack: two down the chest joined by a sternum strap, a pad over each shoulder. */
void packStraps(Ctx& c, const Str& strapCh, const Str& metalCh) {
  const Tube& t = c.t.torso;
  const Dims& d = c.d;
  const Gap G = overTop2(c);
  // from behind the pack over each shoulder, down the chest and back round under the arm, thinner from the adjuster on
  const List<V2> path = back::smooth(List<V2>{{-62, -0.09}, {-55, -0.008}, {-24, 0.046}, {22, 0.05}, {50, 0.002}, {54, -0.08}, {50, -0.16}, {36, -0.215}, {8, -0.245}, {-30, -0.255}, {-66, -0.25}}, 4);
  const auto skin = torsoSkin(c);
  const double gap = topGap(c) + (c.has("cape") ? 0.02 : 0.003);
  for (const double s : {1, -1}) {
    List<Pt> pts;
    for (const auto& [a, dy] : path) pts.push_back(onTorso(c, s > 0 ? a * DEG : PI - a * DEG, d.shoulderY + dy, gap));
    ribbon(c.m(strapCh), pts, [](double f) { return lerp(0.0165, 0.0085, smoothstep(0.6, 0.64, f)); }, [](double f) { return lerp(0.0065, 0.0032, smoothstep(0.6, 0.64, f)); }, skin);
  }
  const double ts = t.m("chest", -0.04);
  strip(c, strapCh, "torso", [&](double f) { return V2{ts, FRONT + lerp(-0.78, 0.78, f)}; }, [=](double th, double tt) { return G(th, tt) + 0.002; }, 0.009, 10, 0.003);
  const Pt b = on(t, ts, FRONT, G(FRONT, ts) + 0.004 + shoulderLift(c)(FRONT, ts, nullptr, nullptr));
  box(c.m(metalCh), frame(b, Y, 0.002), {0.03, 0.024, 0.005}, c.rigid(Chest));
}

void bringBacks() {
  registerPart({
    .id = "courierbox",
    .slot = "back",
    .filed = filed("modern scifi wasteland"),
    .label = "Courier box",
    .about = "A square insulated box as broad as the back and deeper than a pack, carried on two shoulder straps: a zipped lid, a blank panel and a reflective band behind. Whoever brings hot food, cold medicine or a parcel through traffic on two wheels or on foot.",
    .walks = {"labourer", "traveller"},
    .channels = {
      {"main", {.label = "Box", .color = "#e2702a", .kind = "plastic"}},
      {"trim", {.label = "Zip, edges & buckle", .color = "#22252b", .kind = "plastic"}},
      {"panel", {.label = "Panel", .color = "#f1efe8", .kind = "plastic"}},
      {"accent", {.label = "Reflective band", .color = "#d9e14a", .kind = "plastic"}},
      {"strap", {.label = "Straps & handle", .color = "#1f2022", .kind = "cloth"}},
    },
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const Skin& chest = c.rigid(Chest);
      const double k = backScale(c), z0 = back::stand(c);
      packStraps(c, "strap", "trim");
      const double W = 0.185 * k, H = 0.2, D = 0.135;
      const Vec3 C(0, d.chestY + 0.0, -(z0 + D)), rear(0, 0, -1);
      const auto at = [&](double x, double y, double z) { return C.clone().add(Vec3(x * W, y * H, z * D)); };
      chamfer(c.m("main"), sized(at3(C), W, H, D), chest, 0.63, 14, 20);
      // the lid: a zip round the box a hand below the top, and a welt round the foot
      box(c.m("trim"), at3(at(0, 0.7, 0)), {2 * W + 0.005, 0.009, 2 * D + 0.005}, chest);
      box(c.m("trim"), at3(at(0, -0.93, 0)), {2 * W + 0.005, 0.026, 2 * D + 0.005}, chest);
      // behind: the blank panel, and the band that shows in headlights (half peeled off a torn box)
      slab(c.m("panel"), {at(0, 0.18, -1).add(Vec3(0, 0, -0.001)), rear}, Y, W * 1.3, H * 0.62, 0.004, chest, {.square = 0.9, .rows = 4, .cols = 8});
      slab(c.m("accent"), {at(c.torn() ? 0.4 : 0, -0.5, -1).add(Vec3(0, 0, -0.001)), rear}, Y, W * (c.torn() ? 0.9 : 1.7), 0.036, 0.003, chest, {.square = 0.9, .rows = 3, .cols = 8});
      for (const double s : {1, -1}) slab(c.m("accent"), {at(s, -0.5, 0).add(Vec3(s * 0.001, 0, 0)), Vec3(s, 0, 0)}, Y, D * 1.5, 0.036, 0.003, chest, {.square = 0.9, .rows = 3, .cols = 8});
      // a grab handle on the lid
      sweep(c.m("strap"), {at(-0.3, 1, 0), at(-0.24, 1, 0).add(Vec3(0, 0.03, 0)), at(0.24, 1, 0).add(Vec3(0, 0.03, 0)), at(0.3, 1, 0)}, Girth(0.012, 0.003), chest, {.cols = 6, .caps = true, .up = Z});
    },
  });

  registerPart({
    .id = "jetpack",
    .slot = "back",
    .filed = filed("scifi"),
    .label = "Jump pack",
    .channels = {
      {"main", {.label = "Shell", .color = "#d8d5cc", .kind = "metal"}},
      {"trim", {.label = "Frame & nozzles", .color = "#2b3038", .kind = "metal"}},
      {"accent", {.label = "Markings", .color = "#c8452f", .kind = "plastic"}},
      {"strap", {.label = "Straps", .color = "#2c2e2b", .kind = "cloth"}},
      {"glow", {.label = "Burners", .color = "#ffa23a", .kind = "glow"}},
    },
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const Skin& chest = c.rigid(Chest);
      const double k = backScale(c);
      const double z0 = back::stand(c);
      packStraps(c, "strap", "trim");
      const Vec3 C(0, d.chestY + 0.035, -(z0 + 0.042)), rear(0, 0, -1);
      // the spine block between two thruster pods
      chamfer(c.m("trim"), sized(at3(C), 0.062 * k, 0.125, 0.044), chest, 0.8, 8, 12);
      chamfer(c.m("main"), sized(at3(C.clone().add(Vec3(0, 0.02, -0.03))), 0.04 * k, 0.07, 0.024), chest, 0.78, 6, 10);
      slab(c.m("accent"), {C.clone().add(Vec3(0, 0.05, -0.054)), rear}, Y, 0.05 * k, 0.014, 0.003, chest, {.square = 0.85, .rows = 3, .cols = 6});
      for (const double s : {1, -1}) {
        const bool dead = s < 0 && c.torn();
        const Mat4 pm = at3(C.clone().add(Vec3(s * 0.098 * k, 0, -0.014))).multiply(turnZ(-s * 0.06));
        lathe(c.m("main"), {{0.03, -0.1}, {0.046, -0.085}, {0.05, -0.04}, {0.05, 0.085}, {0.044, 0.125}, {0.03, 0.15}, {0.012, 0.16}, {0, 0.16}}, pm, chest, {.cols = 14});
        lathe(c.m("trim"), {{0.03, -0.1}, {0.036, -0.125}, {0.03, -0.165}, {0.021, -0.165}, {0.019, -0.13}}, pm, chest, {.cols = 12});
        lathe(c.m(dead ? "trim" : lit(c, "trim", s > 0 ? 0 : 1)), {{0, -0.128}, {0.0195, -0.14}}, pm, chest, {.cols = 10});
        for (const double y : {0.06, -0.05}) lathe(c.m("trim"), {{0.0505, y - 0.008}, {0.053, y - 0.006}, {0.053, y + 0.006}, {0.0505, y + 0.008}}, pm, chest, {.cols = 14});
        // an intake at the top, a vent glowing down the back, a stub wing
        const auto P = inFrame(pm);
        slab(c.m(dead ? "trim" : lit(c, "trim", 2)), {P(0, 0.002, -0.0495), rear}, Y, 0.012, 0.07, 0.003, chest, {.square = 0.85, .rows = 4, .cols = 6});
        if (!(s > 0 && lost(c, 1, 0.5))) chamfer(c.m("main"), sized(at3(P(s * 0.06, 0.07, -0.004)).multiply(turnZ(-s * 0.7)), 0.036, 0.05, 0.006), chest, 0.6, 5, 8);
      }
    },
  });

  registerPart({
    .id = "tanks",
    .slot = "back",
    .filed = filed("scifi"),
    .label = "Air tanks",
    .channels = {
      {"main", {.label = "Tanks", .color = "#d9a521", .kind = "metal"}},
      {"metal", {.label = "Valves & bands", .color = "#9aa0a8", .kind = "metal"}},
      {"trim", {.label = "Backplate", .color = "#2b3038", .kind = "plastic"}},
      {"strap", {.label = "Straps & hose", .color = "#2c2e2b", .kind = "rubber"}},
      {"glow", {.label = "Gauge", .color = "#7cf04a", .kind = "glow"}},
    },
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const Tube& t = c.t.torso;
      const Skin& chest = c.rigid(Chest);
      const double k = backScale(c);
      const double z0 = back::stand(c);
      packStraps(c, "strap", "metal");
      const Vec3 C(0, d.chestY + 0.02, -(z0 + 0.012));
      chamfer(c.m("trim"), sized(at3(C), 0.1 * k, 0.15, 0.014), chest, 0.82, 6, 10);
      const double r = 0.044 * sqrt(k);
      for (const double s : {1, -1}) {
        const Mat4 tm = at3(C.clone().add(Vec3(s * (r + 0.004), 0, -(r + 0.012))));
        if (s < 0 && lost(c, 1, 0.4)) continue;
        lathe(c.m("main"), {{0, -0.17}, {r * 0.6, -0.164}, {r * 0.92, -0.145}, {r, -0.12}, {r, 0.1}, {r * 0.9, 0.135}, {r * 0.55, 0.16}, {r * 0.3, 0.166}}, tm, chest, {.cols = 14});
        lathe(c.m("metal"), {{r * 0.32, 0.162}, {r * 0.32, 0.182}, {r * 0.2, 0.186}, {0, 0.186}}, tm, chest, {.cols = 8});
        for (const double y : {0.07, -0.08}) lathe(c.m("metal"), {{r + 0.0005, y - 0.011}, {r + 0.003, y - 0.009}, {r + 0.003, y + 0.009}, {r + 0.0005, y + 0.011}}, tm, chest, {.cols = 14});
      }
      // the manifold across the valves, its gauge, and the hose over the left shoulder to the chest strap
      const double my = C.y + 0.178;
      const double mz = C.z - (r + 0.012);
      cyl(c.m("metal"), xf({0, my, mz}, {0, 0, 90 * DEG}), 0.008, 0.008, 2 * r + 0.03, chest, 8);
      chamfer(c.m("metal"), sized(at3(Vec3(0, my + 0.004, mz)), 0.02, 0.018, 0.018), chest, 0.75, 5, 8);
      lathe(c.m(lit(c, "trim")), {{0.011, 0}, {0.008, 0.004}, {0, 0.004}}, at3(Vec3(0, my + 0.004, mz - 0.018)).multiply(turnX(-90 * DEG)), chest, {.cols = 8});
      const Gap G = overTop2(c, 0.012);
      const Pt end = on(t, t.m("chest", -0.04), FRONT - 0.5, G(FRONT - 0.5, t.m("chest", -0.04)));
      const Vec3 sh(d.shX - 0.075, d.shoulderY + 0.07 + (c.wears("top") ? topLayer(c) : 0.004), -0.01);
      const List<Vec3> keys = c.torn()
        ? List<Vec3>{Vec3(0.02, my + 0.012, mz), Vec3(0.05, my + 0.03, mz + 0.01), Vec3(0.1 * k, my - 0.02, mz - 0.01), Vec3(0.12 * k, my - 0.1, mz - 0.005)}
        : List<Vec3>{Vec3(0.02, my + 0.012, mz), Vec3(0.05, my + 0.035, mz + 0.015), sh, Vec3(end.p.x + 0.012, lerp(sh.y, end.p.y, 0.5), end.p.z + 0.016), end.p};
      hose(c.m("strap"), keys, 0.0085, chest);
      if (!c.torn()) port(c.m("metal"), end.p.clone().addScaledVector(end.n, -0.004), Vec3(0.1, 0.6, 1).normalize(), 0.011, 0.012, chest, 10);
    },
  });

  registerPart({
    .id = "breathingset",
    .slot = "back",
    .filed = filed("modern scifi wasteland"),
    .label = "Breathing set",
    .about = "One air cylinder on a backplate, its valve at the foot: two cradle bands hold it, a reducer sits under the valve, and a hose comes up over the left shoulder to a gauge on the chest strap. A firefighter going into smoke, a rescue crew in a mine, a worker in a tank that has not been aired. A torn one has its hose hanging loose.",
    .walks = {"labourer", "guard"},
    .channels = {
      {"main", {.label = "Cylinder", .color = "#d9b521", .kind = "metal"}},
      {"metal", {.label = "Valve, bands & gauge", .color = "#9aa0a8", .kind = "metal"}},
      {"trim", {.label = "Backplate", .color = "#22252b", .kind = "plastic"}},
      {"strap", {.label = "Straps & hose", .color = "#2c2e2b", .kind = "rubber"}},
      {"accent", {.label = "Cylinder neck", .color = "#f1efe8", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const Tube& t = c.t.torso;
      const Skin& chest = c.rigid(Chest);
      const double k = backScale(c), z0 = back::stand(c);
      packStraps(c, "strap", "metal");
      const Vec3 C(0, d.chestY - 0.01, -(z0 + 0.012));
      chamfer(c.m("trim"), sized(at3(C), 0.085 * k, 0.19, 0.014), chest, 0.8, 6, 10);
      // the cylinder upside down, a painted shoulder at its neck, in two bands on the plate
      const double r = 0.056 * sqrt(k);
      const Mat4 tm = at3(C.clone().add(Vec3(0, 0.02, -(r + 0.016))));
      lathe(c.m("main"), {{0, 0.21}, {r * 0.6, 0.204}, {r * 0.92, 0.185}, {r, 0.16}, {r, -0.13}, {r * 0.985, -0.132}}, tm, chest, {.cols = 16});
      lathe(c.m("accent"), {{r, -0.13}, {r * 0.9, -0.165}, {r * 0.55, -0.19}, {r * 0.3, -0.196}}, tm, chest, {.cols = 16});
      for (const double y : {0.1, -0.08}) {
        lathe(c.m("metal"), {{r + 0.0005, y - 0.013}, {r + 0.0035, y - 0.011}, {r + 0.0035, y + 0.011}, {r + 0.0005, y + 0.013}}, tm, chest, {.cols = 16});
        box(c.m("metal"), at3(C.clone().add(Vec3(r + 0.006, 0.02 + y, -(r + 0.016)))), {0.012, 0.03, 0.022}, chest);
      }
      // the valve with its hand wheel, the reducer under it, and the hose over the left shoulder to the gauge
      const double vy = C.y + 0.02 - 0.196, vz = C.z - (r + 0.016);
      lathe(c.m("metal"), {{r * 0.3, 0}, {r * 0.3, -0.022}, {r * 0.2, -0.026}, {0, -0.026}}, at3(Vec3(0, vy, vz)), chest, {.cols = 8});
      lathe(c.m("trim"), {{0, 0}, {0.02, 0}, {0.022, 0.006}, {0.02, 0.012}, {0, 0.012}}, at3(Vec3(-0.022, vy - 0.014, vz)).multiply(turnZ(90 * DEG)), chest, {.cols = 8});
      chamfer(c.m("metal"), sized(at3(Vec3(0.012, vy - 0.034, vz + 0.01)), 0.026, 0.014, 0.022), chest, 0.75, 5, 8);
      const Gap G = overTop2(c, 0.012);
      const double ts = t.m("chest", -0.04);
      const Pt end = on(t, ts, FRONT - 0.5, G(FRONT - 0.5, ts));
      const Vec3 sh(d.shX - 0.075, d.shoulderY + 0.07 + (c.wears("top") ? topLayer(c) : 0.004), -0.01);
      const double side = r + 0.014, hz = C.z - 0.02;
      // down the front it lies on the chest
      const auto mid = [&](double f, double a) {
        const double tt = lerp(ts, t.m("collar", 0.008), f);
        return on(t, tt, FRONT - a, G(FRONT - a, tt) + 0.004).p;
      };
      const List<Vec3> keys = c.torn()
        ? List<Vec3>{Vec3(0.036, vy - 0.034, vz + 0.01), Vec3(side, vy - 0.03, hz), Vec3(side + 0.01, vy - 0.12, hz), Vec3(side - 0.01, vy - 0.2, hz - 0.01)}
        : List<Vec3>{Vec3(0.036, vy - 0.034, vz + 0.01), Vec3(side, vy - 0.01, hz), Vec3(side, C.y + 0.1, hz), Vec3(sh.x - 0.006, sh.y - 0.012, sh.z - 0.04), sh, mid(0.72, 0.6), mid(0.35, 0.56), end.p};
      hose(c.m("strap"), keys, 0.008, chest);
      if (!c.torn()) {
        const Mat4 gm = facing(end.p.clone().addScaledVector(end.n, 0.004), end.n).multiply(turnX(90 * DEG));
        lathe(c.m("metal"), {{0.019, -0.004}, {0.019, 0.006}, {0.015, 0.009}, {0, 0.009}}, gm, chest, {.cols = 10});
        lathe(c.m("accent"), {{0.014, 0.0095}, {0, 0.0095}}, gm, chest, {.cols = 10});
      }
    },
  });

  registerPart({
    .id = "toolarms",
    .slot = "back",
    .filed = filed("scifi wasteland"),
    .label = "Tool arms",
    .about = "An engineer's rig: a power pack on the back with two jointed arms that stand up from it and come forward over the shoulders, a three-fingered claw on the left one and a cutting torch on the right, each with a ram along its upper length. For the yard, the hull and the reactor hall, where two hands are never enough. A torn rig has lost the torch arm at the elbow.",
    .walks = {"labourer", "learned", "guard"},
    .channels = {
      {"main", {.label = "Pack & arms", .color = "#c4882a", .kind = "metal"}},
      {"metal", {.label = "Joints & tools", .color = "#8d949c", .kind = "metal"}},
      {"trim", {.label = "Rams & vents", .color = "#22252b", .kind = "metal"}},
      {"strap", {.label = "Straps", .color = "#2c2e2b", .kind = "cloth"}},
      {"glow", {.label = "Torch & lamp", .color = "#ffb03a", .kind = "glow"}},
    },
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const Skin& chest = c.rigid(Chest);
      const double k = backScale(c), z0 = back::stand(c);
      packStraps(c, "strap", "metal");
      const Vec3 C(0, d.chestY + 0.005, -(z0 + 0.045));
      chamfer(c.m("main"), sized(at3(C), 0.1 * k, 0.13, 0.04), chest, 0.78, 8, 12);
      chamfer(c.m("trim"), sized(at3(C.clone().add(Vec3(0, -0.02, -0.036))), 0.07 * k, 0.07, 0.012), chest, 0.7, 5, 8);
      for (const double y : {-0.045, -0.02, 0.005}) box(c.m("metal"), at3(C.clone().add(Vec3(0, y, -0.05))), {0.11 * k, 0.006, 0.004}, chest);
      lathe(c.m(lit(c, "trim")), {{0.011, 0}, {0.008, 0.005}, {0, 0.006}}, at3(C.clone().add(Vec3(0, 0.085, -0.041))).multiply(turnX(-90 * DEG)), chest, {.cols = 8});
      const auto joint = [&](const Vec3& p, double r) { ball(c.m("metal"), xf(p.toArray(), {0, 0, 0}, r), chest, {.rows = 6, .cols = 10}); };
      for (const double s : {1, -1}) {
        // a turret on the pack's shoulder, an upper length up and out over the body's shoulder, a forearm forward and down
        const Vec3 base = C.clone().add(Vec3(s * 0.075 * k, 0.12, 0.0));
        const Vec3 elbow(s * (d.shX + 0.065), d.shoulderY + 0.2, -0.05);
        const Vec3 tip(s * (d.shX + 0.12), d.shoulderY + 0.05, 0.14);
        lathe(c.m("metal"), {{0.036, 0}, {0.036, 0.014}, {0.026, 0.024}, {0, 0.024}}, at3(base.clone().add(Vec3(0, -0.012, 0))), chest, {.cols = 10});
        const Vec3 up = base.clone().add(Vec3(0, 0.02, 0));
        joint(up, 0.029);
        sweep(c.m("main"), {up, elbow}, Girth(0.02, 0.027), chest, {.cols = 8, .caps = true});
        // the ram: from a lug on the turret to a lug two thirds up the length
        const Vec3 dir = elbow.clone().sub(up).normalize(), side(0, 0, -1);
        const Vec3 r0 = up.clone().addScaledVector(side, 0.046).addScaledVector(dir, 0.01), r1 = up.clone().lerp(elbow, 0.68).addScaledVector(side, 0.034);
        sweep(c.m("trim"), {r0, r0.clone().lerp(r1, 0.55)}, 0.013, chest, {.cols = 6, .caps = true});
        sweep(c.m("metal"), {r0.clone().lerp(r1, 0.5), r1}, 0.0075, chest, {.cols = 5, .caps = true});
        joint(elbow, 0.033);
        if (c.torn() && s < 0) continue;
        sweep(c.m("main"), {elbow, tip}, [](double f) { return Girth(0.018 - 0.003 * f, 0.023 - 0.005 * f); }, chest, {.cols = 8, .caps = true});
        joint(tip, 0.024);
        const Vec3 fwd = tip.clone().sub(elbow).normalize();
        if (s > 0) {
          // the claw: three fingers, each bent in at its tip
          Vec3 pos, scale;
          Quat turn;
          facing(Vec3(), fwd).decompose(pos, turn, scale);
          for (int i = 0; i < 3; i++) {
            const double a = (double(i) / 3) * TAU + 0.5;
            const Vec3 out = Vec3(cos(a), sin(a), 0).applyQuaternion(turn);
            sweep(c.m("metal"), {tip.clone().addScaledVector(out, 0.012), tip.clone().addScaledVector(fwd, 0.04).addScaledVector(out, 0.042), tip.clone().addScaledVector(fwd, 0.085).addScaledVector(out, 0.036), tip.clone().addScaledVector(fwd, 0.105).addScaledVector(out, 0.012)}, [](double f) { return 0.0095 - 0.004 * f; }, chest, {.cols = 5, .caps = true});
          }
        } else {
          // the torch: a barrel, a nozzle, and the flame's seat lit
          const Mat4 tm = facing(tip, fwd).multiply(turnX(90 * DEG));
          lathe(c.m("trim"), {{0.019, 0.012}, {0.019, 0.07}, {0.012, 0.08}, {0.012, 0.11}, {0.008, 0.118}}, tm, chest, {.cols = 8});
          lathe(c.m(lit(c, "metal", 1)), {{0.0078, 0.118}, {0.0045, 0.13}, {0, 0.135}}, tm, chest, {.cols = 6});
        }
      }
    },
  });

  registerPart({
    .id = "powerpack",
    .slot = "back",
    .filed = filed("scifi"),
    .label = "Reactor pack",
    .channels = {
      {"main", {.label = "Housing", .color = "#59616d", .kind = "metal"}},
      {"trim", {.label = "Fins & frame", .color = "#22252b", .kind = "metal"}},
      {"strap", {.label = "Straps & cables", .color = "#2c2e2b", .kind = "rubber"}},
      {"accent", {.label = "Hazard stripes", .color = "#e0b020", .kind = "plastic"}},
      {"glow", GLOW},
    },
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const Tube& t = c.t.torso;
      const Skin& chest = c.rigid(Chest);
      const double k = backScale(c);
      const double z0 = back::stand(c);
      packStraps(c, "strap", "trim");
      const Vec3 C(0, d.chestY + 0.03, -(z0 + 0.045)), rear(0, 0, -1);
      chamfer(c.m("main"), sized(at3(C), 0.1 * k, 0.13, 0.046), chest, 0.84, 8, 12);
      // the core behind a barred window, cooling fins down both flanks, hazard stripes, vents on top
      const Str g = lit(c, "trim");
      slab(c.m("trim"), {C.clone().add(Vec3(0, 0.012, -0.046)), rear}, Y, 0.076 * k, 0.15, 0.008, chest, {.square = 0.85, .rows = 5, .cols = 8});
      slab(c.m(g), {C.clone().add(Vec3(0, 0.012, -0.053)), rear}, Y, 0.05 * k, 0.12, 0.004, chest, {.square = 0.85, .rows = 4, .cols = 6});
      for (int i = 0; i < 4; i++) box(c.m("trim"), at3(C.clone().add(Vec3(0, 0.012 + (i - 1.5) * 0.03, -0.058))), {0.056 * k, 0.007, 0.006}, chest);
      for (const double s : {1, -1}) {
        for (int i = 0; i < 6; i++) box(c.m("trim"), at3(C.clone().add(Vec3(s * 0.103 * k, (i - 2.5) * 0.034, -0.004))), {0.014, 0.02, 0.07}, chest);
        slab(c.m("accent"), {C.clone().add(Vec3(s * 0.066 * k, -0.098, -0.0445)), rear}, Y, 0.04 * k, 0.014, 0.003, chest, {.square = 0.85, .rows = 3, .cols = 6});
        lathe(c.m("trim"), {{0.016, 0}, {0.018, 0.012}, {0.012, 0.016}, {0.009, 0.006}}, at3(C.clone().add(Vec3(s * 0.045 * k, 0.126, -0.006))), chest, {.cols = 8});
        // a cable from the bottom of the pack round to the hip
        const Pt hip = on(t, t.m("belt", 0.03), (s > 0 ? 0 : PI) - s * 0.25, overTop2(c, 0.01)(0, t.m("belt", 0.03)));
        const Vec3 p0 = C.clone().add(Vec3(s * 0.06 * k, -0.13, -0.01));
        const bool loose = s > 0 && c.torn();
        const List<Vec3> keys = loose
          ? List<Vec3>{p0, p0.clone().add(Vec3(s * 0.01, -0.05, -0.012)), p0.clone().add(Vec3(s * 0.03, -0.12, 0.0))}
          : List<Vec3>{p0, p0.clone().add(Vec3(s * 0.012, -0.045, -0.01)), Vec3(lerp(p0.x, hip.p.x, 0.75), lerp(p0.y, hip.p.y, 0.6) - 0.01, lerp(p0.z, hip.p.z, 0.5) - 0.012), hip.p};
        hose(c.m("strap"), keys, 0.0075, [&](const Vec3&, double f) { return loose ? chest : mixSkin({{Chest, 1 - smoothstep(0.3, 0.9, f)}, {Hips, smoothstep(0.3, 0.9, f)}}); });
        if (!loose) port(c.m("trim"), hip.p.clone().addScaledVector(hip.n, -0.004), hip.n, 0.011, 0.01, c.rigid(Hips), 8);
      }
    },
  });

  registerPart({
    .id = "antenna",
    .slot = "back",
    .filed = filed("scifi"),
    .label = "Field radio",
    .channels = {
      {"main", {.label = "Radio", .color = "#55604c", .kind = "metal"}},
      {"trim", {.label = "Panel & handset", .color = "#22252b", .kind = "plastic"}},
      {"metal", {.label = "Antennas", .color = "#9aa0a8", .kind = "metal"}},
      {"strap", {.label = "Straps & cord", .color = "#2c2e2b", .kind = "cloth"}},
      {"glow", {.label = "Status lights", .color = "#7cf04a", .kind = "glow"}},
    },
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const Skin& chest = c.rigid(Chest);
      const double k = backScale(c);
      const double z0 = back::stand(c);
      packStraps(c, "strap", "metal");
      const Vec3 C(0, d.chestY + 0.045, -(z0 + 0.04)), rear(0, 0, -1);
      chamfer(c.m("main"), sized(at3(C), 0.09 * k, 0.105, 0.04), chest, 0.85, 8, 12);
      // a control panel with a row of lights and two dials, a handset clipped to the side on a coiled cord
      slab(c.m("trim"), {C.clone().add(Vec3(0, 0.035, -0.04)), rear}, Y, 0.14 * k, 0.07, 0.006, chest, {.square = 0.88, .rows = 4, .cols = 8});
      for (int i = 0; i < 3; i++) slab(c.m(lit(c, "main", i)), {C.clone().add(Vec3((i - 1) * 0.026 * k - 0.02 * k, 0.052, -0.046)), rear}, Y, 0.013, 0.01, 0.003, chest, {.square = 0.8, .rows = 3, .cols = 6});
      for (const double x : {0.03, -0.012}) lathe(c.m("metal"), {{0.011, 0}, {0.011, 0.007}, {0.007, 0.009}, {0, 0.009}}, at3(C.clone().add(Vec3(x * k, 0.022, -0.046))).multiply(turnX(-90 * DEG)), chest, {.cols = 8});
      for (int i = 0; i < 5; i++) box(c.m("trim"), at3(C.clone().add(Vec3(0, -0.03 - i * 0.014, -0.04))), {0.12 * k, 0.005, 0.006}, chest);
      const Vec3 hsP = C.clone().add(Vec3(-0.1 * k, 0.0, -0.01));
      chamfer(c.m("trim"), sized(at3(hsP), 0.012, 0.055, 0.018), chest, 0.7, 6, 8);
      List<Vec3> coil;
      for (int i = 0; i <= 40; i++) {
        const double f = double(i) / 40;
        coil.emplace_back(hsP.x + 0.006 * cos(f * 44) + lerp(0, 0.03, f), hsP.y - 0.055 - 0.07 * sin(PI * f) * (c.ragged() ? 1.4 : 1), hsP.z + 0.006 * sin(f * 44) - 0.01 * f);
      }
      sweep(c.m("strap"), coil, 0.0022, chest, {.cols = 4});
      // a long whip on the right, bent when it has seen action, and a stub on the left
      const Vec3 base = C.clone().add(Vec3(-0.06 * k, 0.105, 0));
      lathe(c.m("trim"), {{0.012, 0}, {0.012, 0.02}, {0.007, 0.03}, {0.004, 0.03}}, at3(base), chest, {.cols = 8});
      List<Vec3> whip;
      const double bend = c.torn() ? 0.22 : c.ragged() ? 0.08 : 0.025;
      for (int i = 0; i <= 10; i++) {
        const double f = double(i) / 10;
        whip.push_back(base.clone().add(Vec3(-bend * f * f * 0.6, 0.03 + 0.42 * f * (1 - 0.3 * bend * f), -bend * f * f)));
      }
      sweep(c.m("metal"), whip, [](double f) { return 0.0032 * (1 - 0.55 * f); }, chest, {.cols = 5});
      ball(c.m(lit(c, "main", 3)), sized(at3(whip[10]), 0.006, 0.006, 0.006), chest, {.rows = 4, .cols = 6});
      lathe(c.m("metal"), {{0.009, 0}, {0.009, 0.012}, {0.006, 0.016}, {0.006, 0.075}, {0, 0.08}}, at3(C.clone().add(Vec3(0.06 * k, 0.105, 0))), chest, {.cols = 8});
    },
  });

  registerPart({
    .id = "carbine",
    .slot = "back",
    .filed = filed("scifi"),
    .label = "Slung carbine",
    .channels = {
      {"main", {.label = "Receiver & shroud", .color = "#59616d", .kind = "metal"}},
      {"trim", {.label = "Stock, grip & barrel", .color = "#1e2126", .kind = "plastic"}},
      {"strap", {.label = "Sling", .color = "#2c2e2b", .kind = "cloth"}},
      {"metal", {.label = "Fittings", .color = "#9aa0a8", .kind = "metal"}},
      {"glow", {.label = "Charge", .color = "#ff8a2a", .kind = "glow"}},
    },
    .build = [](Ctx& c) {
      const Skin& chest = c.rigid(Chest);
      baldric(c, "strap", "metal");
      // muzzle up over the right shoulder; local +y runs up the weapon, -z is away from the back, +x is its top
      const Mat4 M = slung(c, 0.03, 0.045, 36 * DEG, 0.0);
      const auto at = [&](double x, double y, double rz = 0) { return M.clone().multiply(shift(x, y, 0)).multiply(turnZ(rz)); };
      const auto P = inFrame(M);
      const Vec3 out = Vec3(0, 0, -1).transformDirection(M), up = Vec3(0, 1, 0).transformDirection(M);
      chamfer(c.m("main"), sized(at(0, 0), 0.03, 0.11, 0.017), chest, 0.82, 8, 10);
      // stock, raked; grip and trigger guard underneath; the cell in its well
      chamfer(c.m("trim"), sized(at(-0.006, -0.19, 0.06), 0.026, 0.09, 0.013), chest, 0.74, 6, 8);
      chamfer(c.m("trim"), sized(at(-0.02, -0.275), 0.036, 0.012, 0.015), chest, 0.74, 4, 8);
      chamfer(c.m("trim"), sized(at(-0.05, -0.07, -0.35), 0.03, 0.016, 0.012), chest, 0.7, 5, 8);
      chamfer(c.m("metal"), sized(at(-0.046, 0.03, -0.1), 0.026, 0.024, 0.014), chest, 0.8, 5, 8);
      slab(c.m(lit(c, "trim")), {P(-0.05, 0.03, -0.0145), out}, up, 0.026, 0.03, 0.003, chest, {.square = 0.85, .rows = 3, .cols = 6});
      // shroud with cooling slots, the barrel and its muzzle, a sight rail and optic along the top
      lathe(c.m("main"), {{0.02, 0.1}, {0.022, 0.108}, {0.022, 0.27}, {0.017, 0.282}, {0.011, 0.282}}, M, chest, {.cols = 8});
      for (int i = 0; i < 4; i++) slab(c.m(lit(c, "trim", 1)), {P(0, 0.135 + i * 0.036, -0.0215), out}, up, 0.012, 0.022, 0.002, chest, {.square = 0.85, .rows = 3, .cols = 4});
      lathe(c.m("trim"), {{0.011, 0.27}, {0.011, 0.36}, {0.015, 0.364}, {0.015, 0.392}, {0.008, 0.392}, {0.008, 0.37}}, M, chest, {.cols = 8});
      box(c.m("trim"), at(0.033, 0.03), {0.008, 0.2, 0.014}, chest);
      lathe(c.m("metal"), {{0.009, -0.03}, {0.012, -0.025}, {0.012, 0.03}, {0.015, 0.034}, {0.015, 0.05}, {0.011, 0.05}}, at(0.052, 0.03), chest, {.cols = 8});
    },
  });
}

// ---- gloves --------------------------------------------------------------------------

/** How far a glove's cuff has to stand off the forearm to swallow the sleeve of the top. */
double cuffOver(Ctx& c, double least) { return max(least, armOver(c, true, false) - 0.002); }

/** The one power fist: how far up the forearm its housing goes. */
constexpr double POWERFIST = 0.18;

void bringGloves() {
  registerPart({
    .id = "cyberhand",
    .slot = "gloves",
    .filed = filed("scifi"),
    .label = "Powered gauntlets",
    .tags = {"cuffed"},
    .channels = {
      {"main", {.label = "Plates", .color = "#66727f", .kind = "metal"}},
      {"under", {.label = "Glove", .color = "#1c1e22", .kind = "rubber"}},
      {"trim", {.label = "Frame", .color = "#2b3038", .kind = "metal"}},
      {"glow", GLOW},
    },
    .build = [](Ctx& c) {
      const double hs = handScale(c);
      c.sides([&](Side side, double sgn, SideBone bone) {
        const Tube& arm = c.tube("arm", side);
        const Tube& h = c.tube("hand", side);
        const double L = arm.length;
        const Skin& hb = c.rigid(bone("Hand"));
        gloves::hand(c, "under", side, sgn, PALM, 0.0016);
        // one plate over the back of the hand with a light in it, a bar across the knuckles, a lame on every finger bone
        c.loft("main", h, {.from = h.m("wrist", 0.006 * hs), .to = h.m("knuckles", -0.016 * hs), .cols = 10, .steps = 5, .theta = V2{-10 * DEG, 190 * DEG}, .offset = [](double k) { return 0.0052 + 0.002 * sin(PI * k); }, .lipStart = 0.003, .lipEnd = 0.003});
        const Pt lp = on(h, lerp(h.m("wrist"), h.m("knuckles"), 0.5), 90 * DEG, 0.0074);
        const Mat4 lm = stand(lp.p, lp.n, {1, 1, 1}, h.axis);
        lathe(c.m("trim"), {{0.0115 * hs, 0}, {0.0115 * hs, 0.0025}, {0.008 * hs, 0.004}}, lm, hb, {.cols = 6});
        lathe(c.m(lit(c, "under", sgn > 0 ? 0 : 1)), {{0.008 * hs, 0.0032}, {0.005 * hs, 0.0048}, {0, 0.0048}}, lm, hb, {.cols = 6});
        c.loft("trim", h, {.from = h.m("knuckles", -0.02 * hs), .to = h.m("knuckles", 0.008 * hs), .cols = 10, .steps = 4, .theta = V2{0, 180 * DEG}, .offset = [](double k) { return 0.006 + 0.004 * pow(max(0, sin(PI * k)), 0.6); }, .lipStart = 0.003, .lipEnd = 0.003});
        for (const Finger f : FINGERS) {
          if (f == Finger::Index && sgn < 0 && lost(c, 1, 0.5)) continue;
          const Digit dg = digit(c, f, sgn);
          const double l0 = dg.len[0], l1 = dg.len[1];
          const double tip = dg.total - dg.r0 * 0.7;
          const V2 first = f == Finger::Thumb ? V2{l0 * 0.5, l0 - 0.002} : V2{0.004, l0 - 0.002};
          for (const V2& seg : {first, V2{l0 + 0.002, l0 + l1 - 0.0015}, V2{l0 + l1 + 0.0015, tip}}) fingerLame(c, "main", dg, seg[0], seg[1], 0.003);
        }
        // a short cuff: a ring at the wrist and a flared guard up the forearm
        const double flare = cuffOver(c, LAYER.top + 0.006);
        c.loft("main", arm, {.from = arm.m("wrist", -0.085), .to = arm.m("wrist", -0.012), .steps = 6, .offset = [=](double k) { return flare + 0.006 * (1 - k) * (1 - k); }, .lipStart = 0.007, .lipEnd = 0.005});
        profiled(c, "trim", arm, arm.m("wrist", -0.02), arm.m("wrist", 0.012), 0.006, ring(0.0055));
        strip(c, lit(c, "under", 2), arm, [&](double f) { return V2{lerp(arm.m("wrist", -0.075), arm.m("wrist", -0.026), f), 90 * DEG}; }, [&](double, double tt) { return flare + 0.006 * pow(1 - (tt - arm.m("wrist", -0.085)) / (0.073 / L), 2) + 0.0004; }, 0.004, 5, 0.0022);
      });
    },
    .covers = [](Ctx& c) { return gloveCovers(c, 0.085); },
  });

  registerPart({
    .id = "eva",
    .slot = "gloves",
    .filed = filed("scifi"),
    .label = "EVA gloves",
    .tags = {"cuffed"},
    .channels = {
      {"main", {.label = "Glove", .color = "#e6e3da", .kind = "cloth"}},
      {"grip", {.label = "Palms & fingertips", .color = "#6c747d", .kind = "rubber"}},
      {"metal", {.label = "Wrist ring", .color = "#a3abb5", .kind = "metal"}},
      {"patch", {.label = "Stripe", .color = "#c8452f", .kind = "cloth"}},
      {"glow", GLOW},
    },
    .build = [](Ctx& c) {
      const double hs = handScale(c);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& arm = c.tube("arm", side);
        const Tube& h = c.tube("hand", side);
        // padded: thicker than a fitted glove everywhere
        gloves::hand(c, "main", side, sgn, PALM + 0.002, GROW + 0.0022);
        patch(c, "grip", h, h.m("wrist", 0.014 * hs), h.m("knuckles", -0.006 * hs), 205 * DEG, 335 * DEG, PALM + 0.002, 0.002, 4);
        patch(c, "main", h, h.m("knuckles", -0.03 * hs), h.m("knuckles", -0.002 * hs), 20 * DEG, 160 * DEG, PALM + 0.002, 0.0035, 4);
        for (const Finger f : FINGERS) {
          const Digit dg = digit(c, f, sgn);
          fingerLame(c, "grip", dg, dg.total - dg.r0 * 2.4, dg.total - dg.r0 * 0.6, GROW + 0.003);
        }
        // a gauntlet cuff that swallows the sleeve, bellows at the wrist, a locking ring, a light on the back
        const double flare = cuffOver(c, LAYER.outer + 0.004);
        c.loft("main", arm, {.from = arm.m("wrist", -0.1), .to = arm.m("wrist", -0.03), .steps = 6, .offset = [=](double k) { return flare + 0.004 * sin(PI * k); }, .lipStart = 0.008, .lipEnd = 0.004});
        band(c, "patch", arm, arm.m("wrist", -0.088), arm.m("wrist", -0.074), flare + 0.002, 0.0015);
        bellows(c, "grip", arm, arm.m("wrist", -0.034), arm.m("wrist", 0.004), 0.0062, 0.004, 0.0125);
        profiled(c, "metal", arm, arm.m("wrist", -0.05), arm.m("wrist", -0.028), flare - 0.003, ring(0.0065));
        const Pt lp = on(arm, arm.m("wrist", -0.066), 90 * DEG, flare + 0.004);
        slab(c.m(lit(c, "grip", sgn > 0 ? 0 : 1)), lp, arm.axis, 0.012, 0.012, 0.003, skinAt(arm, arm.m("wrist", -0.066)), {.square = 0.8, .rows = 3, .cols = 6});
      });
    },
    .covers = [](Ctx& c) { return gloveCovers(c, 0.1); },
  });

  registerPart({
    .id = "datagloves",
    .slot = "gloves",
    .filed = filed("scifi"),
    .label = "Data gloves",
    .tags = {"onhand"},
    .channels = {
      {"main", {.label = "Glove", .color = "#23262d", .kind = "cloth"}},
      {"trim", {.label = "Circuit pads", .color = "#8e969f", .kind = "metal"}},
      {"strap", {.label = "Wrist unit", .color = "#3a3f48", .kind = "plastic"}},
      {"glow", {.label = "Traces", .color = "#ff3fa4", .kind = "glow"}},
    },
    .build = [](Ctx& c) {
      const double hs = handScale(c);
      c.sides([&](Side side, double sgn, SideBone bone) {
        const Tube& arm = c.tube("arm", side);
        const Tube& h = c.tube("hand", side);
        const Skin& hb = c.rigid(bone("Hand"));
        // fingerless: the glove stops at the first joint, a contact pad rides each bare fingertip's first bone
        c.loft("main", h, {.from = 0, .to = 1, .rows = 20, .offset = PALM});
        const Str g = lit(c, "strap", sgn > 0 ? 0 : 1);
        for (const Finger f : FINGERS) {
          const Digit dg = digit(c, f, sgn);
          const double l0 = dg.len[0];
          fingerLame(c, "main", dg, f == Finger::Thumb ? l0 * 0.4 : 0.001, l0 * (c.ragged() ? 0.62 : 0.86), GROW);
          if (f == Finger::Thumb) continue;
          box(c.m("trim"), Mat4().makeBasis(dg.bin, dg.dir, dg.nrm).setPosition(dg.on(l0 * 0.42, 0, GROW + 0.0012)), {0.0075 * hs, l0 * 0.36, 0.002}, hb);
        }
        // traces from a hub on the back of the hand to each knuckle
        const Pt hub = on(h, lerp(h.m("wrist"), h.m("knuckles"), 0.42), 90 * DEG, PALM + 0.0005);
        const Mat4 hm = stand(hub.p, hub.n, {1, 1, 1}, h.axis);
        lathe(c.m("trim"), {{0.0105 * hs, 0}, {0.0105 * hs, 0.002}, {0.007 * hs, 0.003}}, hm, hb, {.cols = 6});
        lathe(c.m(g), {{0.007 * hs, 0.0024}, {0.004 * hs, 0.0036}, {0, 0.0036}}, hm, hb, {.cols = 6});
        for (const double a : {38, 72, 108, 142}) strip(c, g, h, [&](double f) { return V2{lerp(lerp(h.m("wrist"), h.m("knuckles"), 0.55), h.m("knuckles", -0.004 * hs), f), lerp(90, a, f) * DEG}; }, PALM + 0.0002, 0.0012 * hs, 3, 0.0011);
        strip(c, g, h, [&](double f) { return V2{lerp(h.m("wrist", 0.004 * hs), lerp(h.m("wrist"), h.m("knuckles"), 0.3), f), 90 * DEG}; }, PALM + 0.0002, 0.0012 * hs, 2, 0.0011);
        // the wrist unit
        const double w0 = arm.m("wrist", -0.04);
        band(c, "main", arm, w0, arm.m("wrist", 0.002), 0.0048, 0.0016);
        const Pt wp = on(arm, arm.m("wrist", -0.02), 90 * DEG, 0.006);
        block(c.m("strap"), wp, arm.axis, 0.03, 0.034, 0.008, skinAt(arm, w0), 0.85);
      });
    },
    .covers = [](Ctx& c) { return gloveCovers(c, 0.04, false); },
  });

  registerPart({
    .id = "powerfist",
    .slot = "gloves",
    .filed = filed("scifi wasteland"),
    .label = "Power fist",
    .about = "One great machine of a fist over the right hand: a drum of a housing round the forearm with a cell and a lit gauge on it, two pistons from that to a block on the back of the hand, thick plates down every finger and four blunt studs across the knuckles; the left hand bare but for a strap. It opens and shuts as the hand in it does. `Punch`, `Uppercut`, `Guard`.",
    .walks = {"guard", "labourer", "rogue"},
    .tags = {"cuffed"},
    .channels = {
      {"main", {.label = "Plates", .color = "#b0632e", .kind = "metal"}},
      {"trim", {.label = "Steel", .color = "#7d868c", .kind = "metal"}},
      {"grip", {.label = "Under-glove", .color = "#1f2226", .kind = "rubber"}},
      {"strap", {.label = "Strap", .color = "#3a2f28", .kind = "leather"}},
      {"glow", {.label = "Gauge", .color = "#ffb03a", .kind = "glow"}},
    },
    .build = [](Ctx& c) {
      const double hs = handScale(c);
      c.sides([&](Side side, double sgn, SideBone bone) {
        const Tube& arm = c.tube("arm", side);
        const Tube& h = c.tube("hand", side);
        if (side == Side::L) {
          band(c, "strap", arm, arm.m("wrist", -0.03), arm.m("wrist", -0.008), 0.0036 + (c.wears("top") ? LAYER.top + 0.003 : 0), 0.002, {.steps = 3});
          return;
        }
        const Skin& hb = c.rigid(bone("Hand"));
        const double len = min(POWERFIST, (c.d.wristX - c.d.elbowX) * 0.76), e = arm.m("wrist", -len), sleeve = c.wears("top") ? 0.01 : 0;
        gloves::hand(c, "grip", side, sgn, PALM + 0.001, GROW);
        // plates down the fingers, one on every bone of them, wider than the finger; the thumb has two
        List<Vec3> knuckles;
        const Vec3 ahead = digit(c, Finger::Middle, sgn).dir;
        for (const Finger f : FINGERS) {
          const Digit dg = digit(c, f, sgn);
          const double l0 = dg.len[0], l1 = dg.len[1], l2 = dg.len[2];
          const bool T = f == Finger::Thumb;
          const double letters = FINGER_NAMES[static_cast<int>(f)].size();  // (which plates are gone goes by the length of the finger's name)
          const V2 bones[] = {{T ? l0 * 0.45 : 0.006, l0 - 0.001}, {l0 + 0.001, l0 + l1 - 0.001}, {l0 + l1 + 0.001, l0 + l1 + l2 * 0.9}};
          for (int i = 0; i < 3; i++) {
            if (lost(c, 60 + i + letters, 0.25)) continue;
            const auto [a, b] = bones[i];
            const double m = (a + b) / 2;
            slab(c.m("main"), {dg.on(m, 0, GROW + 0.0016), dg.nrm}, dg.dir, (2 * dg.r0 + 0.0064) * (T ? 1.06 : 1), b - a, 0.0135 - 0.002 * i, dg.skin(m), {.square = 0.7, .rows = 5, .cols = 12});
          }
          if (!T) knuckles.push_back(dg.on(-0.004 * hs, 0, 0.008));
        }
        // the bar across the knuckles with its four studs, which are what lands
        Vec3 mid;
        for (const Vec3& k : knuckles) mid.add(k);
        mid.multiplyScalar(0.25);
        const double wide = knuckles[0].clone().sub(knuckles[3]).length() + 0.034 * hs;
        slab(c.m("main"), {mid.clone().addScaledVector(Y, 0.001), Y}, ahead, wide, 0.036 * hs, 0.036 * hs, hb, {.square = 0.75, .rows = 6, .cols = 14});
        for (const Vec3& k : knuckles) lathe(c.m("trim"), {{0.0098 * hs, 0}, {0.0098 * hs, 0.006}, {0.0066 * hs, 0.013}, {0, 0.0148}}, stand(k.clone().addScaledVector(Y, 0.011 * hs).addScaledVector(ahead, 0.0165 * hs), ahead, {1, 1, 1}), hb, {.cols = 8});
        // the block on the back of the hand, its vents, and a plate that guards the thumb side
        const Pt rear = on(h, lerp(h.m("wrist"), h.m("knuckles"), 0.4), 90 * DEG, 0.002);
        slab(c.m("main"), rear, h.axis, 0.082 * hs, 0.064 * hs, 0.036 * hs, hb, {.square = 0.75, .rows = 7, .cols = 14});
        for (int i = -1; i <= 1; i++) slab(c.m("grip"), {rear.p.clone().addScaledVector(rear.n, 0.036 * hs).addScaledVector(h.axis, i * 0.015 * hs), rear.n}, h.axis, 0.046 * hs, 0.006, 0.0024, hb, {.square = 0.8, .rows = 3, .cols = 8});
        // the housing round the forearm: a drum with a lip at each end, a ribbed joint between it and the hand
        const auto gap = [=](double k) { return 0.0215 + sleeve + 0.006 * sin(PI * clamp(k, 0, 1)); };
        c.loft("main", arm, {.from = e, .to = arm.m("wrist", -0.018), .cols = 20, .steps = 8, .offset = gap, .lipStart = 0.012, .lipEnd = 0.01});
        for (const auto& [a, b] : {V2{-len - 0.004, -len + 0.016}, V2{-0.034, -0.014}}) band(c, "trim", arm, arm.m("wrist", a), arm.m("wrist", b), 0.0235 + sleeve, 0.0056, {.steps = 4});
        bellows(c, "grip", arm, arm.m("wrist", -0.02), 1, 0.008, 0.0065, 0.011);
        // the cell along the back of it with a lit gauge, and a hose from that down to the hand
        const double t0 = arm.m("wrist", -len * 0.62);
        const Pt cell = on(arm, t0, 90 * DEG, gap(0.4));
        const Skin sk = skinAt(arm, t0);
        const Mat4 lay = Mat4().makeBasis(Z, arm.axis, Vec3().crossVectors(Z, arm.axis)).setPosition(cell.p.clone().addScaledVector(cell.n, 0.013));
        cyl(c.m("trim"), lay, 0.0165, 0.0165, 0.074, sk, 12);
        cyl(c.m(lit(c, "grip", 3)), lay, 0.0172, 0.0172, 0.026, sk, 12);
        for (const double y : {-0.0165, 0.0165}) cyl(c.m("main"), lay.clone().multiply(xf({0, y, 0})), 0.0182, 0.0182, 0.006, sk, 12);
        // two pistons over the wrist: their sleeves on the housing and their rods on the hand
        for (const double a : {38, 142}) {
          if (lost(c, 70 + a, 0.4)) continue;
          const Pt f = on(arm, arm.m("wrist", -0.055), a * DEG, gap(0.8) + 0.006), g = on(h, lerp(h.m("wrist"), h.m("knuckles"), 0.24), a * DEG, 0.017 * hs);
          const Vec3 m = f.p.clone().lerp(g.p, 0.52);
          const Skin fs = skinAt(arm, arm.m("wrist", -0.055));
          sweep(c.m("main"), {f.p, m}, 0.0082, fs, {.cols = 8, .caps = true});
          sweep(c.m("trim"), {m.clone().lerp(f.p, 0.3), g.p}, 0.0048, [&](const Vec3&, double v) { return v < 0.5 ? fs : hb; }, {.cols = 7, .caps = true});
          ball(c.m("trim"), facing(g.p, g.n, 0.0078), hb, {.rows = 4, .cols = 8});
        }
        const Pt bend = on(arm, arm.m("wrist", -0.04), 118 * DEG, gap(0.8) + 0.012);
        if (!c.torn()) sweep(c.m("grip"), {cell.p.clone().addScaledVector(arm.axis, 0.036).addScaledVector(cell.n, 0.013), bend.p.clone().addScaledVector(bend.n, 0.006), rear.p.clone().addScaledVector(rear.n, 0.024 * hs).addScaledVector(h.axis, -0.026 * hs)}, 0.0046, [&](const Vec3&, double v) { return v < 0.6 ? sk : hb; }, {.cols = 6});
      });
    },
    .covers = [](Ctx& c) { return List<Cover>{{"armR", c.t.armR.m("wrist", -POWERFIST * 0.5), 1}, {"handR", 0, 1}}; },
  });
}

// ---- neck, belt and harness ----------------------------------------------------------

void bringTrunk() {
  registerPart({
    .id = "techcollar",
    .slot = "neck",
    .filed = filed("scifi"),
    .label = "Tech collar",
    .channels = {
      {"main", {.label = "Collar", .color = "#8e969f", .kind = "metal"}},
      {"trim", {.label = "Module & lock", .color = "#22252b", .kind = "plastic"}},
      {"glow", GLOW},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Skin& neck = c.rigid(Neck);
      const double t0 = t.m("neckBase", 0.004);
      const double t1 = t.m("neckBase", 0.034);
      profiled(c, "main", "torso", t0, t1, 0.0035, ring(0.0046), {.cols = 24});
      const double mid = (t0 + t1) / 2;
      strip(c, lit(c, "trim"), "torso", [&](double f) { return V2{mid, FRONT + lerp(0.42, TAU - 0.42, f)}; }, 0.0057, 0.0026, 28, 0.0016);
      const Pt fp = on(t, mid, FRONT, 0.0075);
      block(c.m("trim"), fp, Y, 0.032, 0.03, 0.007, neck, 0.85);
      slab(c.m(lit(c, "main", 1)), {fp.p.clone().addScaledVector(fp.n, 0.007), fp.n}, Y, 0.016, 0.008, 0.002, neck, {.square = 0.85, .rows = 3, .cols = 6});
      block(c.m("trim"), on(t, mid, BACK, 0.0075), Y, 0.02, 0.034, 0.006, neck, 0.85);
    },
  });

  registerPart({
    .id = "hoses",
    .slot = "neck",
    .filed = filed("scifi"),
    .label = "Cable collar",
    .channels = {
      {"main", {.label = "Cables", .color = "#2b2e33", .kind = "rubber"}},
      {"accent", {.label = "Marked cable", .color = "#c8452f", .kind = "rubber"}},
      {"metal", {.label = "Plugs", .color = "#9aa0a8", .kind = "metal"}},
      {"glow", GLOW},
    },
    .build = [](Ctx& c) {
      // three cables laid round the back of the neck one on the other, hanging to different lengths down the chest
      const auto skin = [&](const Vec3& p) { return hangs(c, p); };
      const double y = c.d.shoulderY;
      for (int i = 0; i < 3; i++) {
        const double down = y - 0.1 - 0.035 * i - (c.ragged() ? 0.02 * c.rand(i) : 0), up = y - 0.035 - 0.02 * i, r = 0.0062 - 0.0006 * i;
        const Loop l = loop(c, {.low = i == 1 ? up : down, .r = r + 0.0012 + 0.003 * i, .heavy = 2, .n = 28, .start = 0.006 * i, .open = 0.11 + 0.035 * i, .right = i == 1 ? down : up});
        const bool cut = c.torn() && i == 2;
        const List<Vec3> pts = cut ? List<Vec3>(l.pts.begin() + l.low / 2, l.pts.end()) : l.pts;
        sweep(c.m(i == 1 ? "accent" : "main"), pts, r, skin, {.cols = 6, .caps = true});
        const int last = static_cast<int>(pts.size()) - 1;
        for (const int e : cut ? List<int>{last} : List<int>{0, last}) {
          const Vec3 a = pts[e], dir = a.clone().sub(pts[e == 0 ? 2 : last - 2]).normalize();
          port(c.m("metal"), a.clone().addScaledVector(dir, -0.002), dir, 0.0085, 0.018, skin(a), 8);
          if (i == 0 && e) lathe(c.m(lit(c, "main")), {{0.005, 0.016}, {0.004, 0.021}, {0, 0.021}}, stand(a, dir, {1, 1, 1}, Z), skin(a), {.cols = 6});
        }
      }
    },
  });

  registerPart({
    .id = "techbelt",
    .slot = "belt",
    .filed = filed("scifi"),
    .label = "Tech belt",
    .channels = {
      {"main", {.label = "Belt", .color = "#2c2e33", .kind = "rubber"}},
      {"trim", {.label = "Segments & packs", .color = "#59616d", .kind = "metal"}},
      {"metal", {.label = "Buckle", .color = "#9aa0a8", .kind = "metal"}},
      {"glow", GLOW},
    },
    .build = [](Ctx& c) {
      const BeltAt at = belt(c, "main", {.y = c.d.hipY + 0.07, .width = 0.05});
      // a buckle unit with a status window, armoured segments round the sides, a battery either side of the spine
      const Pt fp = at(FRONT);
      const Skin fs = hipSkin(c, fp.p);
      block(c.m("metal"), fp, Y, 0.072, 0.058, 0.012, fs, 0.86);
      slab(c.m("main"), {fp.p.clone().addScaledVector(fp.n, 0.011), fp.n}, Y, 0.05, 0.036, 0.004, fs, {.square = 0.88, .rows = 3, .cols = 6});
      slab(c.m(lit(c, "main")), {fp.p.clone().addScaledVector(fp.n, 0.014), fp.n}, Y, 0.036, 0.012, 0.002, fs, {.square = 0.88, .rows = 3, .cols = 6});
      int n = 0;
      for (const double deg : {42, 14, -14, -42, 138, 166, 194, 222}) {
        if (lost(c, 2 + n++, 0.25)) continue;
        const Pt a = at(deg * DEG);
        block(c.m("trim"), a, Y, 0.05, 0.04, 0.007, hipSkin(c, a.p), 0.86);
      }
      for (const double s : {1, -1}) {
        const Pt a = at(BACK + s * 0.42, 0.002);
        const Skin sk = hipSkin(c, a.p);
        block(c.m("trim"), a, Y, 0.06, 0.066, 0.02, sk, 0.84);
        slab(c.m(lit(c, "main", s > 0 ? 1 : 2)), {a.p.clone().addScaledVector(a.n, 0.0195).add(Vec3(0, 0.016, 0)), a.n}, Y, 0.034, 0.008, 0.002, sk, {.square = 0.85, .rows = 3, .cols = 6});
        for (const double dy : {-0.004, -0.018}) box(c.m("main"), frame({a.p.clone().add(Vec3(0, dy, 0)), a.n}, Y, 0.0195), {0.04, 0.005, 0.003}, sk);
      }
    },
  });

  registerPart({
    .id = "core",
    .slot = "harness",
    .filed = filed("scifi"),
    .label = "Chest reactor",
    .channels = {
      {"main", {.label = "Straps", .color = "#2c2e2b", .kind = "cloth"}},
      {"metal", {.label = "Housing", .color = "#8e969f", .kind = "metal"}},
      {"trim", {.label = "Guard bars", .color = "#22252b", .kind = "metal"}},
      {"glow", GLOW},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Skin& chest = c.rigid(Chest);
      const Gap G = overTop2(c);
      const auto lift = shoulderLift(c);
      const double tc = t.m("chest", -0.03);
      // straps: over each shoulder and down the back to a plate between the blades, and one right round the ribs
      for (const double s : {1, -1}) {
        strip(c, "main", "torso", [&](double f) { return V2{lerp(tc, t.m("collar", 0.008), f), FRONT + s * lerp(0.1, 1.0, pow(f, 0.8))}; }, G, 0.011, 12, 0.0034);
        strip(c, "main", "torso", [&](double f) { return V2{lerp(tc, t.m("collar", 0.008), f), BACK - s * lerp(0.1, 1.0, pow(f, 0.8))}; }, G, 0.011, 12, 0.0034);
      }
      const double tr = t.m("chest", -0.075);
      strip(c, "main", "torso", [&](double f) { return V2{lerp(tc, tr, pow(sin(PI * f), 0.5)), FRONT + lerp(0.1, TAU - 0.1, f)}; }, G, 0.011, 40, 0.0034);
      block(c.m("metal"), on(t, tc, BACK, G(BACK, tc) + 0.003), Y, 0.05, 0.05, 0.008, chest, 0.8);
      // the reactor: a ring housing on the sternum, the lit core behind three guard bars
      const Pt cp = on(t, tc, FRONT, G(FRONT, tc) + lift(FRONT, tc, nullptr, nullptr) + 0.002);
      const Mat4 cm = stand(cp.p, cp.n, {1, 1, 1}, Y);
      lathe(c.m("metal"), {{0.05, 0}, {0.05, 0.01}, {0.043, 0.017}, {0.035, 0.017}, {0.033, 0.01}}, cm, chest, {.cols = 16});
      lathe(c.m(lit(c, "trim")), {{0.034, 0.008}, {0.024, 0.013}, {0, 0.0145}}, cm, chest, {.cols = 14});
      const Mat4 F = frame(cp, Y, 0.016);
      for (int i = -1; i <= 1; i++) {
        if (i == 1 && lost(c, 1, 0.5)) continue;
        box(c.m("trim"), F.clone().multiply(shift(i * 0.02, 0, 0)), {0.006, 0.07 - 0.012 * abs(i), 0.004}, chest);
      }
      for (int i = 0; i < 6; i++) {
        const double a = (double(i) / 6) * TAU + 0.5;
        lathe(c.m("trim"), {{0.004, 0}, {0.004, 0.003}, {0, 0.003}}, F.clone().multiply(shift(0.0465 * cos(a), 0.0465 * sin(a), -0.007)).multiply(turnX(90 * DEG)), chest, {.cols = 6});
      }
    },
  });

  registerPart({
    .id = "exoframe",
    .slot = "harness",
    .filed = filed("scifi"),
    .label = "Lifting frame",
    .channels = {
      {"main", {.label = "Struts", .color = "#c2a02a", .kind = "metal"}},
      {"trim", {.label = "Joints & spine", .color = "#22252b", .kind = "metal"}},
      {"strap", {.label = "Straps", .color = "#2c2e2b", .kind = "cloth"}},
      {"glow", GLOW},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const Skin& chest = c.rigid(Chest);
      const Gap G = overTop2(c, 0.002);
      const Gap over = [=](double th, double tt) { return G(th, tt) + 0.004; };
      const auto lift = shoulderLift(c);
      const auto at = [&](double tt, double th, double extra) { return on(t, tt, th, G(th, tt) + lift(th, tt, nullptr, nullptr) + extra); };
      const double hip = t.m("belt", 0.02);
      const double top = t.m("shoulder", -0.03);
      // a hip band and a chest strap carry it; a segmented spine joins a yoke across the shoulders to the hips
      strip(c, "strap", "torso", [&](double f) { return V2{hip, FRONT + lerp(0.02, TAU - 0.02, f)}; }, waistGap(c), 0.016, 44, 0.004);
      strip(c, "strap", "torso", [&](double f) { return V2{t.m("chest", -0.06), FRONT + lerp(0.02, TAU - 0.02, f)}; }, G, 0.011, 44, 0.0034);
      box(c.m("trim"), frame(at(t.m("chest", -0.06), FRONT, 0.004), Y, 0.001), {0.034, 0.026, 0.005}, chest);
      const int n = 6;
      for (int i = 0; i < n; i++) {
        const double tt = lerp(hip + 0.02 / L, top - 0.03 / L, double(i) / (n - 1));
        block(c.m("trim"), at(tt, BACK, 0.001), Y, 0.04, 0.034, 0.014, skinAt(t, tt), 0.82);
      }
      strip(c, "main", "torso", [&](double f) { return V2{top, BACK + lerp(-1.02, 1.02, f)}; }, over, 0.012, 14, 0.009);
      const Str g = lit(c, "trim");
      for (const double s : {1, -1}) {
        // an actuator behind each shoulder and on each hip, a strut down the flank between them
        const Pt sp = at(top, BACK + s * 1.0, 0.006);
        const Mat4 sm = stand(sp.p, sp.n, {1, 1, 1}, Y);
        lathe(c.m("trim"), {{0.027, 0}, {0.027, 0.012}, {0.019, 0.017}, {0.01, 0.017}}, sm, chest, {.cols = 10});
        lathe(c.m(g), {{0.01, 0.015}, {0.007, 0.019}, {0, 0.019}}, sm, chest, {.cols = 8});
        const double side = s > 0 ? 0 : PI;
        strip(c, "main", "torso", [&](double f) { return V2{lerp(top - 0.01 / L, hip + 0.01 / L, f), lerp(BACK + s * 1.0, side + TAU * (s > 0 ? 1 : 0) - s * 0.25, pow(f, 0.7))}; }, over, 0.0125, 14, 0.007);
        const Pt hp = at(hip, side - s * 0.25, 0.008);
        const Mat4 hm = stand(hp.p, hp.n, {1, 1, 1}, Y);
        const Skin& hs = c.rigid(Hips);
        if (s < 0 && lost(c, 1, 0.5)) continue;
        lathe(c.m("trim"), {{0.03, 0}, {0.03, 0.012}, {0.022, 0.018}, {0.01, 0.018}}, hm, hs, {.cols = 10});
        lathe(c.m("main"), {{0.01, 0.016}, {0.007, 0.021}, {0, 0.021}}, hm, hs, {.cols = 8});
      }
    },
  });
}

// ---- arms ----------------------------------------------------------------------------

/** A rail along a limb with a bracket clamped round it at each end. */
void rail(Ctx& c, const Tube& tube, double t0, double t1, double theta, const Over& G, const Str& railCh, const Str& clampCh) {
  strip(c, railCh, tube, [&](double f) { return V2{lerp(t0, t1, f), theta}; }, [&](double th, double tt) { return G(th, tt) + 0.004; }, 0.0115, 8, 0.007);
  const double L = tube.length;
  for (const double tt : {t0 + 0.016 / L, t1 - 0.016 / L}) gear::strap(c, clampCh, tube, tt - 0.011 / L, tt + 0.011 / L, [=](double th, double t2) { return G(th, t2); }, 0.0042);
}
/** A pivot disc on a limb, with a lit hub. */
void pivot(Ctx& c, const Tube& tube, double tt, double theta, double G, double r, const Str& discCh, const Str& hubCh) {
  const Pt a = on(tube, tt, theta, G);
  const Mat4 m = stand(a.p, a.n, {1, 1, 1}, tube.axis);
  const Skin sk = skinAt(tube, tt);
  lathe(c.m(discCh), {{r, 0}, {r, 0.011}, {r * 0.72, 0.017}, {r * 0.4, 0.017}}, m, sk, {.cols = 10});
  lathe(c.m(hubCh), {{r * 0.4, 0.015}, {r * 0.28, 0.0195}, {0, 0.0195}}, m, sk, {.cols = 8});
}

void bringLimbs() {
  registerPart({
    .id = "armband",
    .slot = "arms",
    .filed = filed("modern scifi wasteland"),
    .label = "Duty armband",
    .channels = {
      {"main", {.label = "Band", .color = "#c8452f"}},
      {"stripe", {.label = "Stripes", .color = "#ece8dc"}},
      {"badge", {.label = "Emblem", .color = "#d9c070", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& arm = c.t.armL;
      // on the right arm: the left is where a sleeve has its own patch or pocket
      const Tube& tube = c.tube("arm", Side::R);
      const double AL = tube.length;
      const double g = armGap(c) + 0.001;
      const double t = arm.m("bicep", 0.008);
      const double hw = 0.033 / AL;
      // a broad band over whatever sleeve there is, with the emblem to the outside
      gear::strap(c, "main", tube, t - hw, t + hw, g, 0.0036);
      for (const double s : {1, -1}) {
        if (c.ragged() && s < 0) continue;
        gear::strap(c, "stripe", tube, t + s * hw * 0.66 - 0.004 / AL, t + s * hw * 0.66 + 0.004 / AL, g + 0.003, 0.0014);
      }
      // turned a little to the front, where it is seen
      const double OUT = 60 * DEG;
      const Pt b = on(tube, t, OUT, g + 0.0042);
      const Vec3 up = on(tube, t - 0.02 / AL, OUT, g).p.clone().sub(on(tube, t + 0.02 / AL, OUT, g).p).normalize();
      const Skin sk = skinAt(tube, t);
      const auto P = inFrame(frame(b, up));
      if (c.torn()) {
        // the emblem is gone: the holes of its stitching are left
        for (const auto& [x, y] : {V2{-0.011, 0.012}, V2{0.011, 0.012}, V2{-0.008, -0.01}, V2{0.008, -0.01}, V2{0, -0.016}}) ball(c.m("ink"), xf({0, 0, 0}, {0, 0, 0}, 0.0019).setPosition(P(x, y, 0.0006)), sk, {.rows = 2, .cols = 4});
        return;
      }
      // a shield with a chevron on it
      slab(c.m("badge"), b, up, 0.033, 0.036, 0.0036, sk, {.square = 0.8, .taper = 0.3, .rows = 4, .cols = 8});
      sweep(c.m("main"), {P(-0.0095, 0.006, 0.0036), P(0, -0.005, 0.0038), P(0.0095, 0.006, 0.0036)}, 0.0024, sk, {.cols = 4, .caps = true});
    },
  });

  registerPart({
    .id = "wristcomp",
    .slot = "arms",
    .filed = filed("scifi"),
    .label = "Wrist computer",
    .channels = {
      {"main", {.label = "Casing", .color = "#3a3f48", .kind = "plastic"}},
      {"strap", {.label = "Straps", .color = "#17181b", .kind = "rubber"}},
      {"metal", {.label = "Keys & aerial", .color = "#9aa0a8", .kind = "metal"}},
      {"glow", {.label = "Screen", .color = "#7cf04a", .kind = "glow"}},
    },
    .build = [](Ctx& c) {
      // on the left forearm: screen on the back of the arm where a glance finds it
      const Tube& arm = c.tube("arm", Side::L);
      const double AL = arm.length;
      const double G = armOver(c, true);
      const double w = arm.m("wrist");
      const double t0 = w - 0.135 / AL;
      const double t1 = w - 0.04 / AL;
      for (const double tt : {t0 + 0.014 / AL, t1 - 0.014 / AL}) gear::strap(c, "strap", arm, tt - 0.009 / AL, tt + 0.009 / AL, G, 0.003);
      const double mid = (t0 + t1) / 2;
      const Pt a = on(arm, mid, 90 * DEG, G + 0.002);
      const Skin sk = skinAt(arm, mid);
      block(c.m("main"), a, arm.axis, 0.056, 0.1, 0.014, sk, 0.88);
      const auto P = inFrame(frame(a, arm.axis, 0.014));
      const auto pt = [&](double x, double y) { return Pt{P(x, y), a.n}; };
      slab(c.m(lit(c, "strap")), pt(0, 0.014), arm.axis, 0.042, 0.05, 0.002, sk, {.square = 0.9, .rows = 3, .cols = 6});
      for (int i = 0; i < 3; i++) slab(c.m("metal"), pt((i - 1) * 0.014, -0.03), arm.axis, 0.009, 0.011, 0.003, sk, {.square = 0.8, .rows = 3, .cols = 4});
      if (c.ragged()) cracks(c, "strap", arm, G + 0.0185, mid - 0.004 / AL, mid + 0.03 / AL, 90 * DEG - 0.3, 90 * DEG + 0.3);
      if (!lost(c, 1, 0.5)) sweep(c.m("metal"), {P(0.024, 0.04, -0.006), P(0.03, 0.06, -0.004), P(0.032, 0.085, -0.002)}, [](double f) { return 0.0028 * (1 - 0.4 * f); }, sk, {.cols = 5, .caps = true});
    },
  });

  registerPart({
    .id = "exoarms",
    .slot = "arms",
    .filed = filed("scifi"),
    .label = "Arm struts",
    .channels = {
      {"main", {.label = "Struts", .color = "#c2a02a", .kind = "metal"}},
      {"trim", {.label = "Clamps & pivots", .color = "#22252b", .kind = "metal"}},
      {"glow", GLOW},
    },
    .build = [](Ctx& c) {
      const Tube& arm = c.t.armL;
      const double AL = arm.length;
      const double el = arm.m("elbow");
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double GU = armOver(c);
        const double GF = armOver(c, true);
        const Str g = lit(c, "trim", sgn > 0 ? 0 : 1);
        // a strut along the outside of the upper arm and another along the forearm, hinged at the elbow
        rail(c, tube, arm.m("shoulder", 0.1), el - 0.035 / AL, 90 * DEG, GU, "main", "trim");
        if (!(sgn < 0 && lost(c, 1, 0.5))) rail(c, tube, el + 0.035 / AL, arm.m("wrist", -0.035), 90 * DEG, GF, "main", "trim");
        pivot(c, tube, el, 90 * DEG, max(GU, GF) + 0.002, 0.026, "trim", g);
      });
    },
  });

  registerPart({
    .id = "shieldgen",
    .slot = "arms",
    .filed = filed("scifi"),
    .label = "Shield projector",
    .channels = {
      {"main", {.label = "Bracer", .color = "#59616d", .kind = "metal"}},
      {"trim", {.label = "Emitter & straps", .color = "#22252b", .kind = "metal"}},
      {"field", {.label = "Shield", .color = "#6fd8ff", .kind = "glass", .opacity = 0.3}},
      {"glow", GLOW},
    },
    .build = [](Ctx& c) {
      // on the left forearm: a bracer carrying an emitter, and the disc of light it throws
      const Tube& arm = c.tube("arm", Side::L);
      const double AL = arm.length;
      const double G = armOver(c, true);
      const double w = arm.m("wrist");
      const double t0 = w - 0.17 / AL;
      const double t1 = w - 0.035 / AL;
      panel(c, "main", arm, t0, t1, 90 * DEG - 1.25, 90 * DEG + 1.25, G, {.thick = 0.008, .bevel = 0.007, .rows = 8, .cols = 10});
      for (const double tt : {t0 + 0.022 / AL, t1 - 0.022 / AL}) gear::strap(c, "trim", arm, tt - 0.009 / AL, tt + 0.009 / AL, G, 0.003);
      const double mid = (t0 + t1) / 2;
      const Pt a = on(arm, mid, 90 * DEG, G + 0.008);
      const Skin sk = skinAt(arm, mid);
      const Mat4 m = stand(a.p, a.n, {1, 1, 1}, arm.axis);
      lathe(c.m("trim"), {{0.03, 0}, {0.03, 0.008}, {0.022, 0.016}, {0.012, 0.016}}, m, sk, {.cols = 12});
      const bool live = !c.torn();
      lathe(c.m(live ? "glow" : "trim"), {{0.012, 0.014}, {0.008, 0.02}, {0, 0.02}}, m, sk, {.cols = 8});
      if (!live) return;
      const double R = c.ragged() ? 0.1 : 0.14;
      // the field: a shallow dome of light with a brighter rim and three ribs
      lathe(c.m("field"), {{R, 0.03}, {R * 0.72, 0.044}, {R * 0.36, 0.052}, {0, 0.055}}, m, sk, {.cols = 20});
      lathe(c.m("glow"), {{R - 0.004, 0.028}, {R + 0.002, 0.03}, {R - 0.004, 0.033}}, m, sk, {.cols = 20});
      const auto P = inFrame(m);
      for (int i = 0; i < 3; i++) {
        const double an = (double(i) / 3) * TAU + 0.5;
        sweep(c.m("glow"), {P(0.03 * cos(an), 0.022, 0.03 * sin(an)), P(0.5 * R * cos(an), 0.05, 0.5 * R * sin(an)), P(R * cos(an), 0.031, R * sin(an))}, 0.0016, sk, {.cols = 4});
      }
    },
  });

  // ---- legs ----------------------------------------------------------------------------

  registerPart({
    .id = "exostruts",
    .slot = "legs",
    .filed = filed("scifi"),
    .label = "Leg struts",
    .channels = {
      {"main", {.label = "Struts", .color = "#c2a02a", .kind = "metal"}},
      {"trim", {.label = "Clamps & pivots", .color = "#22252b", .kind = "metal"}},
      {"glow", GLOW},
    },
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double L = leg.length;
      const double knee = leg.m("knee");
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double o = legAng(sgn, 0);
        const double GU = legOver(c);
        const double GL = legOver(c, true);
        const Str g = lit(c, "trim", sgn > 0 ? 0 : 1);
        // a strut down the outside of the thigh and one down the shin, pivots at the hip and the knee, a stirrup at the ankle
        pivot(c, tube, leg.m("hip", 0.04), o, GU + 0.002, 0.03, "trim", g);
        rail(c, tube, leg.m("hip", 0.07), knee - 0.04 / L, o, GU, "main", "trim");
        pivot(c, tube, knee, o, max(GU, GL) + 0.002, 0.027, "trim", g);
        if (sgn > 0 && lost(c, 1, 0.5)) return;
        rail(c, tube, knee + 0.04 / L, leg.m("ankle", -0.05), o, GL, "main", "trim");
      });
    },
  });

  registerPart({
    .id = "thrusters",
    .slot = "legs",
    .filed = filed("scifi"),
    .label = "Calf thrusters",
    .channels = {
      {"main", {.label = "Pods", .color = "#d8d5cc", .kind = "metal"}},
      {"trim", {.label = "Nozzles & clamps", .color = "#2b3038", .kind = "metal"}},
      {"accent", {.label = "Markings", .color = "#c8452f", .kind = "plastic"}},
      {"glow", {.label = "Burners", .color = "#ffa23a", .kind = "glow"}},
    },
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double L = leg.length;
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double G = legOver(c, true);
        const double t0 = leg.m("knee", 0.09);
        const double t1 = leg.m("ankle", -0.1);
        // clamped round the calf: a pod on the outside of each shin, nozzle down
        for (const double tt : {t0 + 0.02 / L, t1 - 0.012 / L}) gear::strap(c, "trim", tube, tt - 0.011 / L, tt + 0.011 / L, G, 0.004);
        const double mid = (t0 + t1) / 2;
        const Pt a = on(tube, mid, legAng(sgn, -0.5), G + 0.03);
        const Skin sk = skinAt(tube, mid);
        const double len = (t1 - t0) * L;
        const Vec3 down(0, -1, 0);
        const Mat4 m = stand(a.p, down, {1, 1, 1}, a.n);
        const double h = len / 2;
        const bool dead = c.torn() && sgn < 0;
        lathe(c.m("main"), {{0, -h - 0.012}, {0.014, -h - 0.008}, {0.027, -h + 0.012}, {0.03, -h + 0.04}, {0.03, h - 0.02}, {0.024, h}}, m, sk, {.cols = 12});
        lathe(c.m("trim"), {{0.024, h - 0.002}, {0.029, h + 0.022}, {0.025, h + 0.034}, {0.019, h + 0.034}, {0.017, h + 0.008}}, m, sk, {.cols = 10});
        lathe(c.m(dead ? "trim" : lit(c, "trim", sgn > 0 ? 0 : 1)), {{0.0175, h + 0.014}, {0, h + 0.004}}, m, sk, {.cols = 8});
        lathe(c.m("accent"), {{0.0305, -h + 0.05}, {0.0312, -h + 0.056}, {0.0312, -h + 0.066}, {0.0305, -h + 0.072}}, m, sk, {.cols = 12});
        box(c.m("trim"), frame({a.p.clone().addScaledVector(a.n, -0.022), a.n}, down, 0), {0.03, len * 0.7, 0.02}, sk);
      });
    },
  });

  registerPart({
    .id = "gravharness",
    .slot = "harness",
    .filed = filed("scifi"),
    .label = "Lift harness",
    .about = "Webbing over the shoulders and round the hips that carries four lift discs, two behind the shoulder blades and two at the hips, each with a ring of light on its underside, and a dial on the breastbone to say how much you would like to weigh: for riggers, cargo hands, and people who jump off things.",
    .walks = {"labourer", "traveller", "rogue", "guard"},
    .channels = {
      {"main", {.label = "Webbing", .color = "#2c2e2b"}},
      {"metal", {.label = "Discs & dial", .color = "#8e969f", .kind = "metal"}},
      {"accent", {.label = "Markings", .color = "#e0b020", .kind = "plastic"}},
      {"trim", {.label = "Brackets & buckles", .color = "#22252b", .kind = "metal"}},
      {"glow", GLOW},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const Gap G = overTop2(c);
      const Skin &chest = c.rigid(Chest), &hips = c.rigid(Hips);
      const auto lift = shoulderLift(c);
      const double tc = t.m("chest", 0.0), tb = t.tOf(c.d.hipY + 0.085);
      const Gap W = [wg = waistGap(c)](double th, double tt) { return wg(th, tt) + 0.002; };
      // two straps over the shoulders, crossing behind, one round the ribs, and a wide belt
      const Gap down = [=](double th, double tt) { return max(G(th, tt), lerp(W(th, tb), G(th, tc), smoothstep(tb, tc, tt))); };
      for (const double s : {1, -1}) {
        strip(c, "main", "torso", [&](double f) { return V2{lerp(tc, t.m("collar", 0.008), f), FRONT + s * lerp(0.08, 1.0, pow(f, 0.8))}; }, G, 0.015, 14, 0.0036);
        strip(c, "main", "torso", [&](double f) { return V2{lerp(tc - 0.02 / L, t.m("collar", 0.008), f), BACK - s * lerp(-0.1, 1.0, pow(f, 0.8))}; }, G, 0.015, 14, 0.0036);
        strip(c, "main", "torso", [&](double f) { return V2{lerp(tb + 0.02 / L, tc, f), FRONT + s * lerp(0.34, 0.05, f)}; }, down, 0.013, 14, 0.0034);
        strip(c, "main", "torso", [&](double f) { return V2{lerp(tb + 0.02 / L, tc - 0.02 / L, f), BACK + s * lerp(0.5, 0.05, f)}; }, down, 0.013, 14, 0.0034);
      }
      gear::strap(c, "main", t, tb - 0.026 / L, tb + 0.026 / L, W, 0.0065);
      block(c.m("trim"), on(t, tb, FRONT, W(FRONT, tb) + 0.008), Y, 0.05, 0.046, 0.007, hips, 0.8);
      // the dial
      const Pt cp = on(t, tc, FRONT, G(FRONT, tc) + lift(FRONT, tc, nullptr, nullptr) + 0.004);
      const Mat4 cm = stand(cp.p, cp.n, {1, 1, 1}, Y);
      lathe(c.m("trim"), {{0.046, -0.004}, {0.046, 0.009}, {0.04, 0.013}, {0.036, 0.013}}, cm, chest, {.cols = 8});
      lathe(c.m(lit(c, "trim")), {{0.037, 0.0115}, {0.026, 0.0135}, {0.024, 0.0125}}, cm, chest, {.cols = 20});
      lathe(c.m("metal"), {{0.0245, 0.011}, {0.0225, 0.021}, {0.018, 0.024}, {0, 0.024}}, cm, chest, {.cols = 14});
      box(c.m("accent"), frame(cp, Y, 0.0255).multiply(turnZ(-0.7)).multiply(shift(0, 0.01, 0)), {0.0056, 0.018, 0.004}, chest);
      block(c.m("trim"), on(t, tc - 0.01 / L, BACK, G(BACK, tc) + 0.004), Y, 0.075, 0.07, 0.012, chest, 0.8);
      // a disc: a flat drum on a bracket, its lit ring downwards
      const auto disc = [&](const Vec3& at, const Vec3& out, const Vec3& from, double r, const Skin& skin, bool dead, double n) {
        const Vec3 up = Y.clone().addScaledVector(out, 0.28).normalize();
        const Mat4 m = stand(at, up, {r, r, r}, out);
        sweep(c.m("trim"), {from, from.clone().lerp(at, 0.5).add(Vec3(0, 0.006, 0)), at.clone().addScaledVector(out, -r * 0.5)}, Girth(0.013, 0.0075), skin, {.cols = 6, .caps = true, .up = Vec3().crossVectors(out, Y).normalize()});
        lathe(c.m("metal"), {{0.3, -0.36}, {0.62, -0.36}, {0.68, -0.28}, {0.98, -0.2}, {1, 0}, {0.92, 0.18}, {0.5, 0.3}, {0.42, 0.42}, {0, 0.44}}, m, skin, {.cols = 22});
        lathe(c.m(dead ? "trim" : lit(c, "trim", n)), {{1.0, -0.16}, {1.025, -0.23}, {0.9, -0.36}, {0.69, -0.3}}, m, skin, {.cols = 22});
        lathe(c.m("accent"), {{0.95, 0.12}, {0.955, 0.15}, {0.78, 0.245}, {0.76, 0.22}}, m, skin, {.cols = 22});
      };
      for (const double s : {1, -1}) {
        const Pt a = on(t, t.m("chest", 0.03), BACK + s * 0.42, G(BACK, tc) + 0.002);
        const Vec3 o = Vec3(s * 0.5, 0, -1).normalize();
        disc(a.p.clone().addScaledVector(o, 0.1), o, a.p, 0.078, chest, c.torn() && s > 0, 1 + s);
        const Pt h = on(t, tb, s > 0 ? 0.0 - 0.35 : PI + 0.35, W(0, tb) + 0.004);
        const Vec3 q = Vec3(h.n.x, 0, h.n.z).normalize();
        if (!(c.torn() && s < 0)) disc(h.p.clone().addScaledVector(q, 0.092).add(Vec3(0, 0.014, 0)), q, h.p, 0.066, hips, false, 4 + s);
      }
    },
  });
}

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

}  // namespace

// ---- presets ---------------------------------------------------------------------------

const Named<FlexoidConfig>& SCIFI_PRESETS() {
  static const Named<FlexoidConfig> all{
    {"Astronaut", {
      .body = {{"height", 1.8}, {"shoulders", 1.04}, {"chest", 1.02}, {"jaw", 1.04}},
      .colors = {{"skin", "#d39c75"}, {"hair", "#2b1f19"}, {"eyes", "#5a7d6a"}},
      .face = {.mouth = "smile", .brows = "thick", .lines = "light"},
      .parts = {
        {"hair", "short"},
        {"hat", "spacehelmet"},
        {"top", "spacesuit"},
        {"bottom", "eva"},
        {"boots", "magboots"},
        {"gloves", "eva"},
        {"back", dyed("tanks", {{"main", "#e6e3da"}})},
        {"hip", "datapad"},
      },
    }},
    {"Trooper", {
      .features = "square",
      .body = {{"height", 1.94}, {"shoulders", 1.24}, {"chest", 1.22}, {"waist", 1.08}, {"arms", 1.3}, {"legs", 1.18}, {"jaw", 1.18}, {"hands", 1.1}},
      .colors = {{"skin", "#96603f"}, {"hair", "#1b1512"}, {"eyes", "#6a5a3a"}},
      .face = {.mouth = "frown", .brows = "angry", .eyes = "narrow", .lines = "heavy"},
      .parts = {
        {"hair", "buzz"},
        {"hat", dyed("cyberhelm", {{"main", "#59664f"}, {"accent", "#e0b020"}, {"glow", "#ffb02e"}})},
        {"top", dyed("exo", {{"main", "#59664f"}, {"accent", "#e0b020"}, {"glow", "#ffb02e"}})},
        {"bottom", dyed("exolegs", {{"main", "#59664f"}, {"accent", "#e0b020"}, {"glow", "#ffb02e"}})},
        {"boots", dyed("sabatons", {{"main", "#59664f"}, {"glow", "#ffb02e"}})},
        {"gloves", dyed("cyberhand", {{"main", "#59664f"}, {"glow", "#ffb02e"}})},
        {"shoulders", dyed("launcher", {{"main", "#59664f"}})},
        {"back", "carbine"},
        {"belt", dyed("techbelt", {{"trim", "#59664f"}, {"glow", "#ffb02e"}})},
        {"hip", "grenades"},
        {"wear", "battered"},
      },
      .condition = "worn",
    }},
    {"Netrunner", {
      .features = "fine",
      .body = {{"height", 1.68}, {"bust", 0.4}, {"waist", 0.86}, {"hips", 1.04}, {"shoulders", 0.9}, {"legs", 1.04}, {"jaw", 0.84}, {"eyeSize", 1.12}, {"noseSize", 0.8}},
      .colors = {{"skin", "#eec1a0"}, {"hair", "#35d0c2"}, {"eyes", "#8a4fd0"}, {"mouth", "#a8424a"}},
      .face = {.mouth = "smile", .brows = "thin", .eyes = "tall", .lashes = "full"},
      .parts = {
        {"hair", "bob"},
        {"hat", dyed("commset", {{"glow", "#ff3fa4"}})},
        {"glasses", dyed("hud", {{"lens", "#ff8ad0"}, {"glow", "#ff3fa4"}})},
        {"top", "cyberjacket"},
        {"bottom", "techpants"},
        {"boots", dyed("runner", {{"glow", "#ff3fa4"}})},
        {"gloves", "datagloves"},
        {"neck", dyed("hoses", {{"accent", "#35d0c2"}, {"glow", "#ff3fa4"}})},
        {"arms", dyed("wristcomp", {{"glow", "#ff3fa4"}})},
        {"hip", dyed("cells", {{"glow", "#35d0c2"}})},
      },
    }},
    // four hands on the job, and the two that are hers are the ones holding the tea
    {"Shipwright", {
      .build = "athletic",
      .frame = "feminine",
      .features = "broad",
      .body = {{"height", 1.72}, {"bust", 0.34}, {"shoulders", 1.02}, {"waist", 0.94}, {"hips", 1.0}, {"arms", 1.04}},
      .colors = {{"skin", "#c98f68"}, {"hair", "#7a2f1c"}, {"eyes", "#4a5a3a"}, {"mouth", "#9a4a3c"}},
      .face = {.mouth = "smile", .brows = "thick", .lashes = "full"},
      .parts = {
        {"hair", "ponytail"},
        {"glasses", "optics"},
        {"top", "flightsuit"},
        {"bottom", "techpants"},
        {"boots", "magboots"},
        {"gloves", "datagloves"},
        {"back", "toolarms"},
        {"belt", "utility"},
      },
      .condition = "worn",
    }},
    // has not seen open water in her life, and would not trust it if she did
    {"Dunewalker", {
      .build = "athletic",
      .frame = "feminine",
      .features = "hawk",
      .body = {{"height", 1.72}, {"bust", 0.32}, {"shoulders", 0.98}, {"waist", 0.9}, {"hips", 1.0}, {"legs", 1.04}},
      .colors = {{"skin", "#a9714a"}, {"hair", "#1c1512"}, {"eyes", "#3f7a9a"}, {"mouth", "#8a4a3a"}},
      .face = {.mouth = "neutral", .brows = "thick", .eyes = "narrow", .lines = "light", .lashes = "full"},
      .parts = {
        {"hair", "ponytail"},
        {"glasses", "goggles"},
        {"top", "reclaimsuit"},
        {"bottom", "reclaimsuit"},
        {"boots", dyed("combat", {{"main", "#4a4034"}})},
        {"gloves", dyed("fingerless", {{"main", "#3f3b34"}})},
        {"cape", dyed("hooded", {{"main", "#7a6a4e"}, {"lining", "#5a4e3a"}})},
        {"belt", "utility"},
        {"hip", "pouches"},
      },
      .condition = "worn",
    }},
    // sends the drone round the corner first, and has never yet been wrong to
    {"Spotter", {
      .frame = "feminine",
      .features = "hawk",
      .body = {{"height", 1.7}, {"bust", 0.36}, {"shoulders", 0.96}, {"waist", 0.88}, {"hips", 1.02}, {"legs", 1.04}},
      .colors = {{"skin", "#b97d56"}, {"hair", "#16110e"}, {"eyes", "#3a2a20"}, {"mouth", "#8a4238"}},
      .face = {.mouth = "neutral", .brows = "thin", .eyes = "narrow", .lines = "light", .lashes = "full"},
      .parts = {
        {"hair", "ponytail"},
        {"glasses", "visor"},
        {"top", "cyberjacket"},
        {"bottom", dyed("cargo", {{"main", "#3a4048"}})},
        {"boots", "runner"},
        {"shoulders", "drone"},
        {"belt", "utility"},
        {"arms", "wristcomp"},
      },
    }},
    // flies six drones at once from a chair in a van, and has not seen daylight this week
    {"Rigger", {
      .features = "lean",
      .body = {{"height", 1.76}, {"shoulders", 1.0}, {"chest", 0.98}, {"waist", 0.94}, {"arms", 0.96}},
      .colors = {{"skin", "#8a5a3c"}, {"hair", "#16110e"}, {"eyes", "#3a2618"}},
      .face = {.mouth = "neutral", .brows = "thick", .eyes = "narrow", .stubble = "light", .lines = "light"},
      .parts = {
        {"hair", "buzz"},
        {"ears", dyed("neuraljack", {{"light", "#7dff5a"}})},
        {"top", "armhoodie"},
        {"bottom", "techpants"},
        {"boots", dyed("runner", {{"glow", "#7dff5a"}})},
        {"gloves", "datagloves"},
        {"arms", dyed("wristcomp", {{"glow", "#7dff5a"}})},
      },
    }},
    {"Pilot", {
      .features = "long",
      .body = {{"height", 1.76}, {"shoulders", 1.0}, {"chest", 0.98}, {"legLength", 1.03}, {"jaw", 0.96}},
      .colors = {{"skin", "#f0c7a6"}, {"hair", "#b5642a"}, {"eyes", "#3d6b8c"}},
      .face = {.mouth = "neutral", .brows = "thick", .stubble = "light", .lines = "light"},
      .parts = {
        {"hair", "quiff"},
        {"hat", "pilot"},
        {"mask", "rebreather"},
        {"top", "flightsuit"},
        {"bottom", dyed("cargo", {{"main", "#c06a2a"}, {"pocket", "#a35a24"}, {"belt", "#2c2e2b"}})},
        {"boots", dyed("combat", {{"main", "#2b2a28"}})},
        {"gloves", dyed("short", {{"main", "#2b2a28"}, {"trim", "#1b1a19"}})},
        {"back", "jetpack"},
        {"legs", "thrusters"},
        {"hip", "blaster"},
        {"neck", "techcollar"},
      },
      .condition = "worn",
    }},
    {"Cyborg", {
      .features = "lean",
      .body = {{"height", 1.84}, {"shoulders", 1.06}, {"chest", 0.98}, {"waist", 0.9}, {"arms", 1.06}, {"legs", 1.02}, {"jaw", 1.1}, {"noseSize", 1.1}},
      .colors = {{"skin", "#b9bec7"}, {"hair", "#e8e6e0"}, {"eyes", "#d0403a"}, {"mouth", "#6a6f7a"}},
      .face = {.mouth = "frown", .brows = "angry", .eyes = "narrow", .lines = "heavy"},
      .parts = {
        {"hair", "mohawk"},
        {"glasses", dyed("optics", {{"glow", "#ff3b30"}})},
        {"mask", "cybermask"},
        {"top", dyed("bodysuit", {{"side", "#3d4452"}, {"glow", "#ff3b30"}})},
        {"bottom", dyed("skinsuit", {{"side", "#3d4452"}, {"glow", "#ff3b30"}})},
        {"boots", dyed("sabatons", {{"main", "#4a515c"}, {"glow", "#ff3b30"}})},
        {"gloves", dyed("cyberhand", {{"main", "#4a515c"}, {"glow", "#ff3b30"}})},
        {"shoulders", dyed("cowl", {{"glow", "#ff3b30"}})},
        {"harness", dyed("core", {{"glow", "#ff3b30"}})},
        {"arms", dyed("shieldgen", {{"field", "#ff6a5a"}, {"glow", "#ff3b30"}})},
        {"legs", dyed("exostruts", {{"main", "#8e969f"}, {"glow", "#ff3b30"}})},
        {"wear", "taped"},
      },
      .condition = "torn",
    }},
    {"Salvager", {
      .features = "broad",
      .body = {{"height", 1.72}, {"bust", 0.3}, {"shoulders", 0.98}, {"waist", 0.96}, {"hips", 1.04}, {"arms", 1.08}, {"legs", 1.1}, {"jaw", 0.92}},
      .colors = {{"skin", "#b97d56"}, {"hair", "#3a2a20"}, {"eyes", "#7a8a5a"}},
      .face = {.mouth = "neutral", .brows = "thick", .lines = "light", .lashes = "full"},
      .parts = {
        {"hair", "ponytail"},
        {"mask", "facevisor"},
        {"top", dyed("flightsuit", {{"main", "#6f7a5c"}, {"pocket", "#5f694f"}})},
        {"bottom", dyed("eva", {{"main", "#b9b39c"}, {"patch", "#d98a2b"}})},
        {"boots", dyed("magboots", {{"main", "#b9b39c"}})},
        {"gloves", dyed("eva", {{"main", "#b9b39c"}, {"patch", "#d98a2b"}})},
        {"back", "powerpack"},
        {"harness", "exoframe"},
        {"arms", "exoarms"},
        {"belt", "techbelt"},
        {"hip", "cells"},
        {"wear", "patched"},
      },
      .condition = "ragged",
    }},
  };
  return all;
}

}  // namespace fx::parts

namespace fx {
void bring_parts_scifi() {
  parts::bringTops();
  parts::bringLegs();
  parts::bringBoots();
  parts::bringHeadgear();
  parts::bringShoulders();
  parts::bringHip();
  parts::bringBacks();
  parts::bringGloves();
  parts::bringTrunk();
  parts::bringLimbs();
}
}  // namespace fx
