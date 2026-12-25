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
      c.sides([&](Side side, double sgn, auto) {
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
      c.sides([&](Side side, double, auto) {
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
      c.sides([&](Side side, double sgn, auto bone) {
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
      c.sides([&](Side side, double sgn, auto) {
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
      c.sides([&](Side side, double sgn, auto) {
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
      c.sides([&](Side side, double sgn, auto) {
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
      c.sides([&](Side side, double sgn, auto) {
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
      c.sides([&](Side side, double, auto) {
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
      c.sides([&](Side side, double sgn, auto) {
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
      c.sides([&](Side side, double sgn, auto) {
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
      c.sides([&](Side side, double sgn, auto) {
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
      c.sides([&](Side side, double sgn, auto) {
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
      c.sides([&](Side side, double sgn, auto) {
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
      c.sides([&](Side side, double sgn, auto) {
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

//FOOT
}  // namespace

}  // namespace fx::parts

namespace fx { void bring_parts_scifi() { parts::bringTops(); parts::bringLegs(); parts::bringBoots(); parts::bringHeadgear(); } }
