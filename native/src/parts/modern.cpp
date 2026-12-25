#include "modern.h"

#include "../anim/pose.h"
#include "../body/body.h"
#include "../body/hip.h"
#include "../carry.h"
#include "../config.h"
#include "../core/prims.h"
#include "../props/index.h"
#include "boots.h"
#include "bottoms.h"
#include "capes.h"
#include "gear.h"
#include "glasses.h"
#include "gloves.h"
#include "hair.h"
#include "hats.h"
#include "lie.h"
#include "pockets.h"
#include "things.h"

/**
 * Present day: office, street, building site, squad and what is left after it
 * all falls apart. Everything here is built from the same helpers as the rest
 * of the catalogue, and sits on the same layers.
 */
namespace fx::parts {

using tops::Fit;
namespace B = boots;
namespace H = hats;
namespace G = glasses;
namespace GL = gloves;

namespace {

constexpr Vec3 X{1, 0, 0}, Y{0, 1, 0}, Z{0, 0, 1};

/** `[one, ...more]` */
List<Cover> all(const Cover& one, const List<Cover>& more = {}) {
  List<Cover> l{one};
  l.insert(l.end(), more.begin(), more.end());
  return l;
}
/** `{ ...a, ...b }` */
Named<Str> both(Named<Str> a, const Named<Str>& b) { return a.take(b); }

/** The gap of what lies on a garment of this fit, `more` over it: for a piece of its own, and for a line along it. */
Off along(const Fit& fit, double more = 0) { return [=](double, double th, double tt) { return fit(th, tt) + more; }; }
Over over(const Fit& fit, double more = 0) { return [=](double th, double tt) { return fit(th, tt) + more; }; }

/** The same options but for what `change` does to them: `{ ...o, … }`. */
template <class T, class F> T but(T o, F&& change) { change(o); return o; }

/** A flat strip lying down the front of the torso, with no ease: ties, zips, tabs under a jacket. */
void flatStrip(Ctx& c, const Str& channel, double theta, double t0, double t1, double gap, const Fn<double(double f)>& width, double thick = 0.004) {
  const Tube& torso = c.t.torso;
  List<Vec3> pts;
  List<Skin> skins;
  const int n = 9;
  for (int i = 0; i <= n; i++) {
    const double t = lerp(t0, t1, double(i) / n);
    Vec3 p, nrm;
    torso.surf(t, theta, p, nrm);
    pts.push_back(p.addScaledVector(nrm, gap));
    skins.push_back(skinAt(torso, t));
  }
  sweep(c.m(channel), pts, [&](double f) { return Girth(thick, max(0.002, width(f) / 2)); }, [&](const Vec3&, double f) { return skins[int(round(f * n))]; }, {.cols = 8, .caps = true, .up = Z});
}

}  // namespace

void button(Ctx& c, const Str& channel, double t, double theta, double offset, double size) {
  const Tube& torso = c.t.torso;
  Vec3 p, n;
  torso.surf(t, theta, p, n);
  ball(c.m(channel), facing(p.addScaledVector(n, offset), n, {size, size, size * 0.5}), skinAt(torso, t), {.rows = 4, .cols = 8});
}

void buttonRow(Ctx& c, const Str& channel, double t0, double t1, int count, double theta, const Over& offset, double size, double seed) {
  const int lost = c.ragged() ? int(floor(c.rand(40 + seed) * count)) : -1;
  for (int i = 0; i < count; i++) {
    if (i == lost) continue;
    const double t = lerp(t0, t1, count == 1 ? 0.5 : double(i) / (count - 1));
    button(c, channel, t, theta, offset(theta, t), size);
  }
}

namespace {

/**
 * A neckline cut in a V that is straight in real width (not in angle): closed
 * at height yB, `xTop` metres wide on each side at yT, and `top` elsewhere.
 */
Line vCut(Ctx& c, double yB, double yT, double xTop, const Line& top, double bend = 1) {
  const Tube* t = &c.t.torso;
  const double tB = t->tOf(yB);
  const auto f = [=](double tt, double th) {
    const Vec3 q = t->pos(tt, th);
    return abs(q.x) - xTop * pow(clamp((q.y - yB) / (yT - yB), 0, 1), bend);
  };
  return [=](double th) {
    const double hi = top(th);
    if (sin(th) <= 0.05 || f(hi, th) > 0) return hi;
    double lo = tB;
    double up = hi;
    for (int i = 0; i < 18; i++) {
      const double mid = (lo + up) / 2;
      if (f(mid, th) > 0) lo = mid;
      else up = mid;
    }
    return lo;
  };
}

}  // namespace

void turnCollar(Ctx& c, const Str& channel, double off, const TurnCollar& o) {
  const Tube* t = &c.t.torso;
  const auto [gap, leaf, point, roll, spread] = o;
  c.loft(channel, "torso", {
    .from = [=, leaf = leaf, point = point, spread = spread](double th) { return t->m("neckBase", -leaf - point * near(th, FRONT, spread)); },
    .to = t->m("neckBase", 0.017),
    .steps = 6,
    .theta = V2{FRONT + gap, FRONT + TAU - gap},
    .offset = [=, roll = roll](double k, double th) { return off + roll * sin(PI * pow(k, 0.8)) * (1 + 0.4 * near(th, FRONT, 1.2)) + 0.003 * k; },
    .lipStart = 0.005,
  });
}

void sleevesM(Ctx& c, const Str& channel, double to, const Ease& off, const SleevesM& o) {
  const Tube& arm = c.t.armL;
  shoulderCaps(c, channel, [=, arm = &arm, shX = c.d.shX](double ax) { return off(90 * DEG, arm->tOf(max(ax, shX))); }, o.neck);
  c.sides([&](Side side, double, auto) { sleeveTube(c, channel, c.tube("arm", side), to, off, {.rows = orElse(o.rows, 24), .lip = orElse(o.lip, 0.006)}); });
}

void rings(Ctx& c, const Str& channel, const AnyTube& tube, const List<double>& ts, const Over& off, double width, double th0, double th1) {
  List<Stroke> list;
  for (const double t : ts) list.push_back({t, t, th0, th1});
  strokes(c, channel, tube, off, list, {.width = width, .taper = false, .n = int(max(8, round((abs(th1 - th0) / TAU) * 28)))});
}

namespace {

/**
 * The part of a jacket that hangs below the hips. The torso narrows down there,
 * so this is a sheet of its own (after `skirt`): it keeps the outline of the
 * hips, stays outside both thighs and swings with them.
 */
struct Peplum {
  /** Hem, metres below the hip joint. */
  double drop = 0;
  /** Gap of the garment's body, which this continues. */
  Fit fit;
  /** How far the hem stands out from the line of the hips (metres). */
  double flare = 0.006;
  /** Room kept round the thighs. */
  double clear = 0.024;
  Opt<V2> theta = {};
  Opt<V2> range = {};
  double extra = 0;
  double cols = 40;
  Opt<double> rows = {};
  double lip = 0.007;
  Fn<double(double theta)> hemFn = {};
};
/** Where a peplum passes from moving as the seat does to moving as the thighs do: z from behind the hip joints to in front of them. */
constexpr V2 BEHIND{-0.05, 0.03};
void peplum(Ctx& c, const Str& channel, const Peplum& o) {
  const Tube& torso = c.t.torso;
  const Tube& leg = c.t.legL;
  const Dims& d = c.d;
  const double top = d.hipY + 0.04;
  const V2 range = orElse(o.range, V2{0, 1});
  const double v0 = range[0], v1 = range[1];
  const double lip = o.range && v1 < 1 ? 0 : o.lip;
  const int rows = int(max(2, round(orElse(o.rows, max(6, (o.drop + 0.04) * 70)) * c.detail * (v1 - v0))));
  const int total = rows + (lip ? 2 : 0);
  const int cols = c.n(o.cols);
  const double th0 = o.theta ? (*o.theta)[0] : 0;
  const double th1 = o.theta ? (*o.theta)[1] : TAU;
  const double widest = torso.m("hips");
  const double extra = o.extra;
  const double clear = o.clear + (c.has("bottom", "bulky") || c.has("bottom", "full") ? 0.008 : 0);
  const body::HipSkin& hip = c.hip();
  sheet(
    c.m(channel), total, cols,
    [&](double u, double vv, Vec3& out) {
      const int i = int(round(vv * total));
      const bool inLip = i > rows;
      const double v = v0 + (v1 - v0) * (i <= rows ? double(i) / rows : i == rows + 1 ? 1 : 0.96);
      const double theta = th0 + (th1 - th0) * u;
      const double hem = d.hipY - o.drop - (o.hemFn ? o.hemFn(theta) : 0);
      const double y = top + (hem - top) * v;
      const double t = max(torso.tOf(y), widest);
      Vec3 p, n;
      torso.surf(t, theta, p, n);
      const double below = smoothstep(d.hipY, hem, y);
      const double gap = o.fit(theta, t) + 0.0008 + extra - (inLip ? lip : 0) + o.flare * below;
      double x = p.x * (1 + max(0, d.hipY - y) * 0.12) + n.x * gap;
      double z = p.z * (1 + max(0, d.hipY - y) * 0.12) + n.z * gap;
      // stay outside both thighs, from the crease of the hip down
      const double r = either(hyp(x, z), 1e-6);
      const double cx = x / r;
      const double cz = z / r;
      const Ring ring = leg.ring(leg.tOf(max(0.02, d.hipY - y)));
      const double need = abs(cx) * d.hipX + hyp(ring.r[0] * cx, (cz >= 0 ? ring.r[2] : ring.r[3]) * cz) + clear + 0.009 * max(0, -cz) + extra - (inLip ? lip : 0);
      const double k = smoothstep(d.hipY + 0.05, d.hipY + 0.005, y);
      if (need > r) {
        const double rr = lerp(r, need, k);
        x = cx * rr;
        z = cz * rr;
      }
      // and outside the seat: on broad hips it stands out behind further than the line of the hips does
      const double ts = torso.tOf(y);
      if (ts < widest && ts > 0) {
        torso.surf(ts, theta, p, n);
        const double rs = hyp(p.x + n.x * gap, p.z + n.z * gap), now = hyp(x, z);
        if (rs > now) x *= rs / now, z *= rs / now;
      }
      out.set(x, y, z);
    },
    [&](const Vec3& p, double, double) {
      Skin s{};
      torso.skin(torso.tOf(p.y), s);
      // behind, with the hips and the thighs by the share the seat under it has, or a cheek comes through in a stride
      Skin b = s;
      hip.torso(b, p);
      // in front and at the sides, with the thigh that lifts it
      const double w = smoothstep(d.hipY + 0.04, d.hipY - 0.03, p.y) * 0.92;
      const double left = smoothstep(-0.13, 0.13, p.x);
      for (float& e : s) e = float(e * (1 - w));
      s[LeftUpperLeg] = float(s[LeftUpperLeg] + w * left);
      s[RightUpperLeg] = float(s[RightUpperLeg] + w * (1 - left));
      const double front = smoothstep(BEHIND[0], BEHIND[1], p.z);
      for (int i = 0; i < BONE_COUNT; i++) s[i] = float(lerp(b[i], s[i], front));
      return s;
    },
    [](const Vec3& p) { return Vec3(p.x, 0, p.z); },
    !o.theta);
}
/** Seams drawn down a peplum at the given angles. */
void peplumLines(Ctx& c, const Str& channel, const Peplum& o, const List<double>& angles, V2 range = {0, 0.98}, double width = 0.006) {
  for (const double a : angles) peplum(c, channel, but(o, [&](Peplum& l) { l.theta = V2{a - width, a + width}, l.range = range, l.extra = o.extra + 0.0012, l.lip = 0, l.cols = 2; }));
}

// ---- tops -------------------------------------------------------------------------

void bringTops() {
  registerPart({
    .id = "shirt",
    .slot = "top",
    .filed = filed("steam machine europe | modern scifi"),
    .label = "Button-up shirt",
    .keeps = BREAST_POCKET,
    .tags = {"ease", "sleeved", "sleeves"},
    .variants = rolled({"ease", "sleeved", "sleeves"}, 2),
    .channels = {
      {"main", {.label = "Fabric", .color = "#9db7d1"}},
      {"trim", {.label = "Collar, cuffs & placket", .color = "#e9edf0"}},
      {"buttons", {.label = "Buttons", .color = "#5b6b7c", .kind = "plastic"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const Tube& arm = c.t.armL;
      const double AL = arm.length;
      const double O = LAYER.top;
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      // open at the throat; the tail hem dips front and back and is cut high over the hips
      const Line neck = [t = &t](double th) { return t->m("neckBase", -0.014 - 0.03 * near(th, FRONT, 0.45)); };
      const Line hemAt = [t = &t](double th) { return t->m("hips", 0.018 + 0.04 * (near(th, 0, 0.75) + near(th, PI, 0.75))); };
      c.loft("main", "torso", {.from = hemAt, .to = neck, .rows = 30, .offset = along(fit), .lipStart = 0.007, .lipEnd = 0.006});
      piping(c, "ink", "torso", [&](double f) { return V2{hemAt(f * TAU) + 0.014 / L, f * TAU}; }, over(fit, 0.0004), 0.0011, 30, 4);
      const double p0 = hemAt(FRONT) + 0.004 / L;
      const double p1 = neck(FRONT) - 0.004 / L;
      ridge(c, "trim", "torso", p0, p1, FRONT, 0.07, along(fit), 0.0034, 60);
      buttonRow(c, "buttons", lerp(p0, p1, 0.1), lerp(p0, p1, 0.95), 6, FRONT, over(fit, 0.0036), 0.0066);
      turnCollar(c, "trim", O, {.gap = 0.12, .leaf = 0.03, .point = 0.04, .roll = 0.011});
      // a patch pocket on the left breast, with its stitched top
      const double pk0 = t.m("chest", -0.05);
      const double pk1 = t.m("chest", 0.02);
      patch(c, "main", "torso", pk0, pk1, FRONT - 0.66, FRONT - 0.3, along(fit), 0.003, 4);
      strokes(c, "ink", "torso", over(fit, 0.003), {{pk1 - 0.012 / L, pk1 - 0.012 / L, FRONT - 0.64, FRONT - 0.32}}, {.width = 0.0013, .taper = false});
      breastPocket(c, pk1, FRONT - 0.48, fit(FRONT - 0.48, pk1));
      bodyLines(c, "ink", fit, t.m("hips", 0.05), {.front = 0.07});
      // the yoke across the shoulders and the box pleat under it
      const double yoke = t.m("shoulder", -0.05);
      strokes(c, "ink", "torso", fit, {{yoke, yoke, BACK - 1.05, BACK + 1.05}}, {.width = 0.002, .taper = false, .n = 12});
      strokes(c, "ink", "torso", fit, {{yoke - 0.004 / L, yoke - 0.11 / L, BACK - 0.05, BACK - 0.06}, {yoke - 0.004 / L, yoke - 0.09 / L, BACK + 0.05, BACK + 0.06}}, {.width = 0.002});
      // sleeves: buttoned cuffs, or rolled to the elbow: when asked for, and once the shirt has seen some work
      const bool up = c.variant == "rolled";
      const double end = up ? rolledTo(c) : arm.m("wrist", -0.012);
      const Fit sl = fitted(c, O - 0.001, {.tight = 0.003, .slack = up ? 0 : 0.005, .folds = up ? 0 : 0.0035});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      if (up) sleeveRolls(c, "main", "ink", end, sl(0, end));
      else
        c.sides([&](Side side, double, auto) {
          const Tube& tube = c.tube("arm", side);
          band(c, "trim", tube, end - 0.045 / AL, end + 0.003 / AL, sl(0, end) - 0.001, 0.0042);
          rivets(c, "buttons", tube, end - 0.022 / AL, {205 * DEG}, sl(0, end) + 0.0034, 0.0048);
        });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.05), c.t.torso.m("collar", -0.02)), armCover(c.variant == "rolled" ? rolledTo(c) : c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "suit",
    .slot = "top",
    .filed = filed("machine europe | modern"),
    .label = "Suit jacket",
    .keeps = both(BREAST_POCKET, INSIDE_POCKETS),
    .tags = {"outer", "ease", "sleeved", "thicksleeves"},
    .channels = {
      {"main", {.label = "Jacket", .color = "#2c3344", .kind = "felt"}},
      {"shirt", {.label = "Shirt", .color = "#eef0f2"}},
      {"tie", {.label = "Tie & pocket square", .color = "#8a2331"}},
      {"buttons", {.label = "Buttons", .color = "#14151a", .kind = "plastic"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const Dims& d = c.d;
      const Tube& arm = c.t.armL;
      const double AL = arm.length;
      const double O = LAYER.outer;
      const double S = 0.0085;
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      // the jacket closes on its top button and opens in a V up to the collar
      const double yBtn = d.spineY + 0.04;
      const double yTop = d.shoulderY + 0.075;
      const Line high = [at = t.m("neckBase", -0.012)] { return at; };
      const Line line = vCut(c, yBtn, yTop, 0.06, high, 0.92);
      // what shows in the V: shirt front, its collar, the tie
      const Line shirtNeck = neckline(c, 0.004);
      bodice(c, "shirt", t.tOf(yBtn - 0.03), shirtNeck, S - 0.001, V2{FRONT - 1.0, FRONT + 1.0}, 32, 12);
      collarTrim(c, "shirt", shirtNeck, S, 0.012);
      c.loft("shirt", "torso", {
        .from = [t = &t](double th) { return t->m("neckBase", -0.013 - 0.04 * near(th, FRONT, 0.55)); },
        .to = t.m("neckBase", 0.018),
        .steps = 6,
        .theta = V2{FRONT + 0.12, FRONT + TAU - 0.12},
        .offset = [=](double k, double th) { return S + 0.004 + 0.006 * sin(PI * pow(k, 0.8)) * (0.5 + near(th, FRONT, 1.2)) + 0.003 * k; },
        .lipStart = 0.004,
      });
      const double k0 = t.m("neckBase", -0.03);
      flatStrip(c, "tie", FRONT, k0, t.tOf(yBtn + 0.012), S + 0.0015, [](double f) { return lerp(0.03, 0.056, f); }, 0.0034);
      Vec3 p, n;
      t.surf(k0, FRONT, p, n);
      ball(c.m("tie"), facing(p.clone().addScaledVector(n, S + 0.005), n.clone().setY(0.2), {0.02, 0.018, 0.009}), skinAt(t, k0), {.rows = 6, .cols = 10, .warp = [](Vec3& q) { q.x *= 0.62 + 0.38 * (q.y + 1) * 0.5; }});
      // body to the hips, and a short skirt over the seat
      c.loft("main", "torso", {.from = t.m("hips"), .to = line, .rows = 30, .cols = 56, .offset = along(fit), .lipEnd = 0.004});
      const Peplum tails{.drop = 0.075, .fit = fit};
      peplum(c, "main", tails);
      peplumLines(c, "ink", tails, {BACK, FRONT + 0.1});
      // lapels: the fronts folded back along the V, notched where they meet the collar
      const Line low = vCut(c, yBtn + 0.004, yTop, 0.115, high, 1.05);
      const double tN = t.tOf(yTop - 0.105);
      const auto rise = [](double k) { return 0.0028 + 0.0016 * sin(PI * k); };
      c.loft("main", "torso", {.from = [=](double th) { return min(low(th), line(th), tN); }, .to = [=](double th) { return min(line(th), tN); }, .cols = 40, .steps = 4, .theta = V2{FRONT - 1.3, FRONT + 1.3}, .offset = [=](double k, double th, double tt) { return fit(th, tt) + rise(k); }});
      const Line low2 = vCut(c, yBtn + 0.004, yTop, 0.098, high, 1.05);
      const double tN2 = tN + 0.014 / L;
      c.loft("main", "torso", {
        .from = [=](double th) { return min(max(min(low2(th), high(th) - 0.034 / L), tN2), line(th)); },
        .to = [=](double th) { return line(th) + 0.002 / L; },
        .cols = 56,
        .steps = 4,
        .offset = [=](double k, double th, double tt) { return fit(th, tt) + rise(k) + 0.001; },
      });
      for (const double s : {1, -1}) {
        double aN = 0.02;
        while (aN < 1.3 && low(FRONT + s * aN) < tN) aN += 0.02;
        double aV = 0.02;
        while (aV < aN && line(FRONT + s * aV) < tN) aV += 0.02;
        piping(c, "ink", "torso", [&](double f) { const double th = FRONT + s * lerp(0.03, aN, f); return V2{min(low(th), tN), th}; }, over(fit, 0.0042), 0.0012, 10, 4);
        piping(c, "ink", "torso", [&](double f) { return V2{tN + (0.008 * f) / L, FRONT + s * lerp(aN, aV + 0.04, f)}; }, over(fit, 0.0046), 0.0012, 4, 4);
      }
      // seams: front edge below the buttons, darts, back seam
      strokes(c, "ink", "torso", fit, {{t.tOf(yBtn), t.m("hips"), FRONT + 0.03, FRONT + 0.1}}, {.width = 0.0018, .taper = false});
      bodyLines(c, "ink", fit, t.m("hips", 0.01), {.front = 0.3});
      strokes(c, "ink", "torso", fit, {{t.m("hips", 0.01), t.m("shoulder", -0.05), BACK, BACK}}, {.width = 0.0018, .taper = false});
      torsoStrokes(c, "ink", fit, {{t.m("belt", 0.03), t.m("chest", -0.03), 0.52, 0.5}}, {.width = 0.0014, .taper = false});
      buttonRow(c, "buttons", t.tOf(yBtn - 0.01), t.tOf(yBtn - 0.085), 2, FRONT - 0.05, over(fit, 0.001), 0.0085);
      // flap pockets on the hips, a welt on the breast with a folded square in it
      for (const double s : {1, -1}) {
        patch(c, "main", "torso", t.m("belt", -0.012), t.m("belt", 0.022), FRONT + s * 0.5, FRONT + s * 1.02, along(fit), 0.003, 3);
        strokes(c, "ink", "torso", over(fit, 0.0005), {{t.m("belt", 0.024), t.m("belt", 0.024), FRONT + s * 0.5, FRONT + s * 1.02}}, {.width = 0.0014, .taper = false});
      }
      const double wy = t.m("chest", 0.0);
      piping(c, "ink", "torso", [&](double f) { return V2{wy + (0.008 * f) / L, FRONT - 0.42 - 0.26 * f}; }, over(fit, 0.0004), 0.0022, 5);
      if (!c.ragged()) patch(c, "tie", "torso", wy + 0.004 / L, wy + 0.03 / L, FRONT - 0.64, FRONT - 0.46, along(fit), 0.0025, 3);
      breastPocket(c, wy, FRONT - 0.55, fit(FRONT - 0.55, wy));
      for (const double s : {1, -1}) insidePocket(c, t.m("chest", -0.02), FRONT + s * 0.2, fit(FRONT + s * 0.2, t.m("chest", -0.02)));
      // set-in sleeves with a line of shirt cuff showing
      const double end = arm.m("wrist", -0.02);
      const Fit sl = fitted(c, O - 0.004, {.tight = 0.0035, .slack = 0.004, .folds = 0.0035});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = high});
      c.sides([&](Side side, double, auto) {
        const Tube& tube = c.tube("arm", side);
        if (!c.ragged()) band(c, "shirt", tube, end - 0.012 / AL, end + 0.014 / AL, sl(0, end) - 0.0045, 0.0022);
        rivets(c, "buttons", tube, end - 0.014 / AL, {200 * DEG}, sl(200 * DEG, end) + 0.0008, 0.004);
        rivets(c, "buttons", tube, end - 0.028 / AL, {200 * DEG}, sl(200 * DEG, end) + 0.0008, 0.004);
        strokes(c, "ink", tube, sl, {{arm.m("elbow", 0.03), end, 195 * DEG, 185 * DEG}}, {.width = 0.0014, .taper = false});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.0), c.t.torso.m("collar", -0.03)), armCover(c.t.armL.m("wrist", -0.02))); },
  });

  registerPart({
    .id = "parka",
    .slot = "top",
    .filed = filed("modern scifi wasteland"),
    .label = "Parka",
    .tags = {"outer", "ease", "sleeved", "thicksleeves"},
    .channels = {
      {"main", {.label = "Shell", .color = "#5f6e4c"}},
      {"panel", {.label = "Storm flap & pockets", .color = "#4d5a3e"}},
      {"fur", {.label = "Fur trim", .color = "#c9ae84", .kind = "fur"}},
      {"lining", {.label = "Lining & cuffs", .color = "#d1722a", .kind = "knit"}},
      {"zip", {.label = "Snaps & toggles", .color = "#b8b4a8", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const Tube& arm = c.t.armL;
      const double AL = arm.length;
      const double O = LAYER.outer;
      const Ease ease = torsoEase(c);
      const double hem = t.m("hips");
      const double waist = t.m("waist", -0.02);
      // quilted in broad baffles, drawn in at the waist by a cord
      const double pitch = 0.072;
      const auto puff = [=](double s) { return 0.0034 * pow(abs(sin((PI * s) / pitch)), 0.6); };
      const double q1 = t.m("chest", 0.07);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt) * 0.8 + puff((tt - hem) * L) * (1 - smoothstep(q1 - 0.02 / L, q1, tt)) * (1 - near(th, FRONT, 0.26)) - 0.003 * exp(-pow(((tt - waist) * L) / 0.018, 2)); };
      const Line neck = [t = &t](double th) { return t->m("neckBase", 0.004 - 0.02 * near(th, FRONT, 0.5)); };
      c.loft("main", "torso", {.from = hem, .to = neck, .rows = 56, .offset = along(fit), .lipEnd = 0.008});
      List<double> seams;
      for (double s = pitch; hem + s / L < q1 - 0.03 / L; s += pitch) seams.push_back(hem + s / L);
      rings(c, "ink", "torso", seams, fit, 0.0016);
      rings(c, "ink", "torso", {q1}, fit, 0.0018, FRONT + 0.2, FRONT + TAU - 0.2);
      const Peplum tails{.drop = 0.105, .fit = [=](double th, double tt) { return fit(th, tt) + 0.001; }, .flare = 0.012, .clear = 0.026};
      peplum(c, "main", tails);
      if (!c.ragged()) peplum(c, "panel", but(tails, [](Peplum& o) { o.range = V2{0.8, 1}, o.extra = 0.0025; }));
      // storm flap over the zip, snapped shut
      ridge(c, "panel", "torso", hem, neck(FRONT) - 0.004 / L, FRONT, 0.14, along(fit), 0.0036, 70);
      peplum(c, "panel", but(tails, [](Peplum& o) { o.theta = V2{FRONT - 0.11, FRONT + 0.11}, o.range = V2{0, 0.99}, o.extra = 0.003, o.lip = 0, o.cols = 2; }));
      const int lost = c.ragged() ? int(floor(c.rand(3) * 5)) : -1;
      for (int i = 0; i < 5; i++) if (i != lost) button(c, "zip", lerp(t.m("hips", 0.03), t.m("chest", 0.09), i / 4.0), FRONT + 0.06, fit(FRONT, t.m("waist")) + 0.0042, 0.0062);
      // bellows pockets on the hips, their flaps snapped down
      Vec3 p, n;
      for (const double s : {1, -1}) {
        const double a = FRONT + s * 0.78;
        const auto boxy = [=](double k, double th, double w) { return pow(max(0, near(th, a, w) * sin(PI * k)), 0.2); };
        c.loft("panel", "torso", {.from = t.m("hips", 0.004), .to = t.m("belt", 0.035), .cols = 8, .steps = 6, .theta = V2{a - 0.36, a + 0.36}, .offset = [=](double k, double th, double tt) { return fit(th, tt) - 0.003 + 0.014 * boxy(k, th, 0.36); }});
        c.loft("panel", "torso", {.from = t.m("belt", -0.004), .to = t.m("belt", 0.042), .cols = 8, .steps = 4, .theta = V2{a - 0.39, a + 0.39}, .offset = [=](double k, double th, double tt) { return fit(th, tt) - 0.003 + 0.019 * boxy(k, th, 0.39); }});
        button(c, "zip", t.m("belt", 0.008), a, fit(a, t.m("belt")) + 0.0165, 0.005);
        // the ends of the waist cord, each with a toggle
        List<Vec3> pts;
        const double b = FRONT + s * 0.2;
        for (int i = 0; i <= 4; i++) {
          const double tt = waist - (i * 0.022) / L;
          t.surf(tt, b + s * 0.01 * i, p, n);
          pts.push_back(p.clone().addScaledVector(n, fit(b, tt) + 0.005 + 0.0015 * i));
        }
        const Skin tip = skinAt(t, waist - 0.05 / L);
        sweep(c.m("lining"), pts, 0.0024, tip, {.cols = 5, .caps = true});
        ball(c.m("zip"), xf(pts[4].toArray(), {0, 0, 0}, {0.0055, 0.008, 0.0055}), tip, {.rows = 4, .cols = 6});
      }
      rings(c, "ink", "torso", {waist}, over(fit, 0.0004), 0.002);
      // the hood lies on the shoulders: a deep pouch behind, its fur-trimmed rim round the neck
      t.surf(t.m("collar", -0.012), BACK, p, n);
      const double w = t.ring(t.m("shoulder")).r[0];
      const Skin& chest = c.rigid(Chest);
      ball(c.m("main"), xf({0, p.y + 0.0, p.z - 0.046}, {0.5, 0, 0}, {w * 0.9, 0.095, 0.082}), chest, {
        .rows = 10,
        .cols = 18,
        .warp = [](Vec3& q) {
          if (q.z > 0) q.z *= 0.5;
          q.y -= 0.28 * (1 - q.x * q.x);
        },
      });
      const auto rim = [](double th) { return 0.014 + 0.014 * near(th, BACK, 1.8); };
      c.loft("lining", "torso", {.from = [=](double th) { return neck(th) - 0.012 / L; }, .to = [=](double th) { return neck(th) + 0.012 / L; }, .steps = 3, .offset = O + 0.001});
      c.loft("main", "torso", {
        .from = [=](double th) { return neck(th) - 0.034 / L; },
        .to = [=](double th) { return neck(th) + (0.012 + 0.014 * near(th, BACK, 1.6)) / L; },
        .steps = 6,
        .theta = V2{FRONT + 0.2, FRONT + TAU - 0.2},
        .offset = [=](double k, double th) { return O + rim(th) * sqrt(sin(PI * min(1, k * 1.1))); },
        .lipEnd = 0.012,
      });
      // fur: a thick roll along the rim, thinning where it has been torn out
      const int N = 28;
      const int bald = c.torn() ? int(floor((0.2 + 0.5 * c.rand(7)) * N)) : -1;
      const List<std::array<int, 2>> runs = bald < 0 ? List<std::array<int, 2>>{{0, N}} : List<std::array<int, 2>>{{0, bald - 3}, {bald + 3, N}};
      for (const auto& [i0, i1] : runs) {
        if (i1 - i0 < 2) continue;
        List<Vec3> pts;
        List<Skin> skins;
        for (int i = i0; i <= i1; i++) {
          const double th = lerp(FRONT + 0.22, FRONT + TAU - 0.22, double(i) / N);
          const double tt = neck(th) - (0.034 - 0.03 * near(th, BACK, 1.6)) / L;
          t.surf(tt, th, p, n);
          pts.push_back(p.clone().addScaledVector(n, O + rim(th) + 0.016));
          skins.push_back(skinAt(t, tt));
        }
        const double thin = c.ragged() ? 0.78 : 1;
        sweep(c.m("fur"), pts, [&, i0 = i0](double f) { return thin * (0.025 + 0.005 * sin(f * 61 + i0)) * (0.55 + 0.45 * sin(PI * min(1, min(f, 1 - f) * 6 + 0.25))); }, [&](const Vec3&, double f) { return skins[int(round(f * double(pts.size() - 1)))]; }, {.cols = 8, .caps = true});
      }
      // padded sleeves, quilted like the body, with a knit storm cuff inside each
      const double end = arm.m("wrist", -0.014);
      const Fit base = fitted(c, O - 0.002, {.tight = 0.002, .slack = 0.005, .folds = 0.003});
      const double s0 = arm.m("shoulder", 0.03);
      const Fit sl = [=](double th, double tt) { return base(th, tt) + 0.9 * puff((tt - s0) * AL) * smoothstep(s0, s0 + 0.02 / AL, tt) * (1 - smoothstep(end - 0.03 / AL, end, tt)); };
      sleevesM(c, "main", end, sl, {.rows = 72, .lip = 0.008, .neck = neck});
      c.sides([&](Side side, double, auto) {
        const Tube& tube = c.tube("arm", side);
        List<double> qs{s0 - 0.012 / AL};
        for (double s = pitch; s0 + s / AL < end - 0.02 / AL; s += pitch) qs.push_back(s0 + s / AL);
        rings(c, "ink", tube, qs, sl, 0.0016);
        if (!c.ragged()) band(c, "lining", tube, end - 0.006 / AL, end + 0.016 / AL, sl(0, end) - 0.007, 0.003);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.0), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("wrist", -0.014))); },
  });

  registerPart({
    .id = "bomber",
    .slot = "top",
    .filed = filed("modern"),
    .label = "Flight blouson",
    .tags = {"outer", "ease", "sleeved", "thicksleeves"},
    .channels = {
      {"main", {.label = "Nylon", .color = "#4d5c3d"}},
      {"knit", {.label = "Ribbed collar, cuffs & hem", .color = "#20241b", .kind = "knit"}},
      {"lining", {.label = "Lining", .color = "#d9661c"}},
      {"zip", {.label = "Zips & snaps", .color = "#b8b4a8", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const Tube& arm = c.t.armL;
      const double AL = arm.length;
      const double O = LAYER.outer;
      const Ease ease = torsoEase(c);
      const double hem = t.m("belt", -0.03);
      const double hemTop = t.m("belt", 0.03);
      // the body blouses out over a tight ribbed hem
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt) - 0.006 * (1 - smoothstep(hem, hemTop, tt)) + 0.008 * sin(PI * smoothstep(hemTop - 0.01 / L, hemTop + 0.09 / L, tt)); };
      const Line neck = [t = &t](double th) { return t->m("neckBase", -0.01 - 0.022 * near(th, FRONT, 0.5)); };
      c.loft("main", "torso", {.from = hem, .to = neck, .rows = 40, .offset = along(fit), .lipStart = 0.007, .lipEnd = 0.006});
      const int ribs = 44;
      const auto rib = [=](double th) { return 0.0009 * cos(th * ribs); };
      if (!c.ragged()) c.loft("knit", "torso", {.from = hem - 0.004 / L, .to = hemTop, .cols = ribs * 2, .steps = 5, .offset = [=](double k, double th) { return O - 0.008 + 0.0055 * sqrt(max(0, sin(PI * k))) + rib(th); }});
      bodyLines(c, "ink", fit, hemTop + 0.01 / L);
      // the lining shows inside a ribbed collar that stands open at the throat
      c.loft("lining", "torso", {.from = [=](double th) { return neck(th) - 0.012 / L; }, .to = [=](double th) { return neck(th) + 0.022 / L; }, .steps = 3, .offset = [=](double k) { return O - 0.0035 - 0.004 * k; }});
      c.loft("knit", "torso", {
        .from = [=](double th) { return neck(th) - 0.014 / L; },
        .to = [=](double th) { return neck(th) + 0.034 / L; },
        .cols = 56,
        .steps = 6,
        .theta = V2{FRONT + 0.16, FRONT + TAU - 0.16},
        .offset = [=](double k, double th) { return O - 0.002 + 0.006 * sin(PI * min(1, k * 1.2)) + 0.004 * k + rib(th * 1.3); },
        .lipEnd = 0.005,
      });
      // zip tape and teeth down the front, the pull at the top
      const double z1 = neck(FRONT) - 0.004 / L;
      ridge(c, "knit", "torso", hem, z1, FRONT, 0.085, along(fit), 0.0026, 60);
      strokes(c, "zip", "torso", over(fit, 0.0032), {{hem + 0.004 / L, z1, FRONT, FRONT}}, {.width = 0.0036, .taper = false, .n = 24});
      Vec3 p, n;
      t.surf(z1 - 0.02 / L, FRONT, p, n);
      ball(c.m("zip"), facing(p.clone().addScaledVector(n, fit(FRONT, z1) + 0.0062), n, {0.0055, 0.013, 0.0025}), skinAt(t, z1), {.rows = 4, .cols = 6});
      // slanted pockets with snapped flaps
      for (const double s : {1, -1}) {
        const Path path = [=, belt = t.m("belt", 0.05)](double f) { return V2{belt + (0.07 * (f - 0.5)) / L, FRONT + s * (0.52 + 0.3 * f)}; };
        piping(c, "main", "torso", path, over(fit, 0.001), 0.0075, 6, 5);
        piping(c, "ink", "torso", path, over(fit, 0.0078), 0.0012, 6, 4);
        const auto [bt, bth] = path(0.5);
        button(c, "zip", bt, bth, fit(bth, bt) + 0.0082, 0.0052);
      }
      // sleeves: full, gathered into ribbed cuffs; a utility pocket on the left one
      const double end = arm.m("wrist", -0.012);
      const Fit sl = fitted(c, O - 0.003, {.tight = 0.003, .slack = 0.006, .folds = 0.004});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      c.sides([&](Side side, double sgn, auto) {
        const Tube& tube = c.tube("arm", side);
        if (!c.ragged()) c.loft("knit", tube, {.from = end - 0.04 / AL, .to = end + 0.006 / AL, .cols = 28, .steps = 5, .offset = [=](double k, double th) { return sl(th, end) - 0.004 + 0.0045 * sqrt(max(0, sin(PI * k))) + 0.0008 * cos(th * 14); }});
        if (sgn < 0) return;
        const double a0 = arm.m("bicep", -0.02);
        const double a1 = arm.m("bicep", 0.065);
        patch(c, "main", tube, a0, a1, 48 * DEG, 132 * DEG, along(sl), 0.0042, 5);
        strokes(c, "zip", tube, over(sl, 0.0046), {{a0 + 0.012 / AL, a0 + 0.012 / AL, 58 * DEG, 122 * DEG}}, {.width = 0.0017, .taper = false});
        // pen slots sewn onto the pocket
        for (const double a : {74, 90, 106}) strokes(c, "ink", tube, over(sl, 0.0046), {{a0 + 0.028 / AL, a1 - 0.012 / AL, a * DEG, a * DEG}}, {.width = 0.0012, .taper = false});
        if (!c.torn()) for (const double a : {82, 98}) piping(c, "lining", tube, [&](double f) { return V2{a0 + (0.004 + 0.03 * f) / AL, a * DEG}; }, over(sl, 0.0062), 0.0026, 3, 5);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("belt", 0.0), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "labcoat",
    .slot = "top",
    .filed = filed("modern scifi"),
    .label = "Lab coat",
    .keeps = BREAST_POCKET,
    .tags = {"outer", "open", "skirted", "swept", "sleeved", "thicksleeves"},
    .channels = {
      {"main", {.label = "Coat", .color = "#eceee9"}},
      {"trim", {.label = "Collar, belt & pockets", .color = "#dfe2dc"}},
      {"shirt", {.label = "Shirt", .color = "#7f9bb3"}},
      {"buttons", {.label = "Buttons", .color = "#8a8f96", .kind = "plastic"}},
      {"pens", {.label = "Pens", .color = "#2a4f9a", .kind = "plastic"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const double O = LAYER.outer;
      const double gap = 0.24;
      const V2 open{FRONT + gap, FRONT + TAU - gap};
      const double waistY = t.sOf(t.m("waist", -0.02));
      openFront(c, {.hem = t.m("waist", -0.03), .gap = gap, .offset = O, .sleeveTo = c.t.armL.m("wrist", -0.012), .sleeveOffset = O - 0.004, .collar = 0.04, .cuffChannel = "main", .rows = 18, .shirtFront = gap + 0.5});
      // straight tails to the knee
      const SkirtOpts tails{.top = waistY, .hem = c.d.hipY - c.d.legU + 0.01, .offset = O, .flare = 0.2, .pleats = 4, .pleatDepth = 0.008, .theta = open, .cols = 36, .stiff = 0.05, .blend = V2{0.07, -0.03}, .clear = 0.046, .seat = 0.09, .sweep = 1};
      skirt(c, "main", tails);
      skirtLines(c, "ink", tails, {BACK}, {0.34, 0.98}, 0.006);
      skirtLines(c, "ink", tails, {BACK - 0.7, BACK + 0.7}, {0.08, 0.7});
      // the waist seam, and a half belt buttoned across the back
      band(c, "main", "torso", t.m("waist", -0.042), t.m("waist", -0.006), O - 0.0015, 0.003, {.theta = open});
      band(c, "trim", "torso", t.m("waist", -0.05), t.m("waist", 0.0), O, 0.0055, {.cols = 14, .theta = V2{BACK - 0.85, BACK + 0.85}});
      for (const double s : {1, -1}) button(c, "buttons", t.m("waist", -0.025), BACK + s * 0.7, O + 0.0055, 0.008);
      buttonRow(c, "buttons", t.m("waist", 0.02), t.m("chest", -0.01), 3, FRONT + gap + 0.09, O + 0.001, 0.008);
      // big patch pockets on the tails, a breast pocket full of pens
      for (const double s : {1, -1}) {
        const double a = FRONT + s * 0.95;
        skirt(c, "trim", tails.with({.theta = V2{a - 0.3, a + 0.3}, .cols = 6, .range = V2{0.2, 0.47}, .extra = 0.003, .lip = 0}));
        skirt(c, "ink", tails.with({.theta = V2{a - 0.3, a + 0.3}, .cols = 6, .range = V2{0.235, 0.25}, .extra = 0.0042, .lip = 0}));
      }
      const double pk0 = t.m("chest", -0.05);
      const double pk1 = t.m("chest", 0.02);
      const double a0 = FRONT - 0.78;
      const double a1 = FRONT - 0.42;
      patch(c, "trim", "torso", pk0, pk1, a0, a1, O, 0.003, 4);
      breastPocket(c, pk1, (a0 + a1) / 2, O);
      const int pens = c.torn() ? 0 : c.ragged() ? 1 : 3;
      for (int i = 0; i < pens; i++) {
        const double a = lerp(a0 + 0.07, a1 - 0.07, i / 2.0);
        piping(c, "pens", "torso", [&](double f) { return V2{pk1 - (0.012 - 0.036 * f) / L, a}; }, O + 0.0045, 0.0028, 3, 5);
        strokes(c, "buttons", "torso", O + 0.007, {{pk1 - 0.014 / L, pk1 + 0.016 / L, a + 0.012, a + 0.012}}, {.width = 0.0011, .taper = false});
      }
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.035), c.t.torso.m("collar", -0.025)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "flannel",
    .slot = "top",
    .filed = filed("modern wasteland"),
    .label = "Plaid overshirt",
    .keeps = BREAST_POCKETS,
    .tags = {"outer", "open", "ease", "halfsleeves"},
    .channels = {
      {"main", {.label = "Flannel", .color = "#a3352b", .kind = "felt"}},
      {"check", {.label = "Check", .color = "#2a1d1b", .kind = "felt"}},
      {"shirt", {.label = "T-shirt", .color = "#e6e1d4", .kind = "knit"}},
      {"buttons", {.label = "Buttons", .color = "#e9e2cf", .kind = "plastic"}},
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
      const V2 open{FRONT + gap, FRONT + TAU - gap};
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      // the tee underneath: what shows in the opening, and its hem below
      const Line tee = neckline(c, 0.006);
      bodice(c, "shirt", t.m("hips", 0.035), tee, S, V2{FRONT - gap - 0.5, FRONT + gap + 0.5}, 28, 10);
      collarTrim(c, "shirt", tee, S, 0.012);
      const Line line = [at = t.m("neckBase", -0.012)] { return at; };
      const double hem = t.m("hips", 0.02);
      bodice(c, "main", hem, line, along(fit), open, 28);
      frontEdges(c, "main", hem, line, gap, O, LAYER.top, ease, 28);
      turnCollar(c, "main", O - 0.002, {.gap = gap * 0.6, .leaf = 0.032, .point = 0.036, .roll = 0.012, .spread = 0.9});
      bodyLines(c, "ink", fit, hem + 0.01 / L, {.front = gap + 0.06});
      // the check: pairs of dark lines woven both ways
      const Over lift = over(fit, 0.0006);
      const double yoke = t.m("shoulder", -0.04);
      List<Stroke> cols;
      for (const double a : spread(open[0] + 0.14, open[1] - 0.14, 11)) cols.push_back({hem + 0.008 / L, yoke + (0.03 * abs(sin(a))) / L, a, a});
      strokes(c, "check", "torso", lift, cols, {.width = 0.0026, .taper = false, .n = 12});
      List<Stroke> rows;
      for (double tt = hem + 0.035 / L; tt < yoke; tt += 0.085 / L) {
        rows.push_back({tt, tt, open[0] + 0.02, BACK});
        rows.push_back({tt, tt, BACK, open[1] - 0.02});
      }
      strokes(c, "check", "torso", lift, rows, {.width = 0.0026, .taper = false, .n = 22});
      for (const double s : {1, -1}) buttonRow(c, "buttons", hem + 0.05 / L, t.m("chest", 0.04), 4, FRONT + s * (gap + 0.06), over(fit, 0.0008), 0.006, s);
      // flapped chest pockets
      for (const double s : {1, -1}) {
        patch(c, "main", "torso", t.m("chest", -0.05), t.m("chest", 0.025), FRONT + s * 0.42, FRONT + s * 0.82, along(fit), 0.0032, 4);
        strokes(c, "ink", "torso", over(fit, 0.0034), {{t.m("chest", 0.002), t.m("chest", 0.002), FRONT + s * 0.44, FRONT + s * 0.8}}, {.width = 0.0014, .taper = false});
        button(c, "buttons", t.m("chest", -0.006), FRONT + s * 0.62, fit(FRONT + s * 0.62, t.m("chest")) + 0.0038, 0.0048);
        breastPocket(c, t.m("chest", 0.002), FRONT + s * 0.62, fit(FRONT + s * 0.62, t.m("chest", 0.002)));
      }
      // sleeves rolled above the elbow
      const double end = arm.m("elbow", -0.035);
      const Fit sl = fitted(c, O - 0.004, {.tight = 0.003, .slack = 0});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = line});
      c.sides([&](Side side, double, auto) {
        const Tube& tube = c.tube("arm", side);
        const Over up = over(sl, 0.0006);
        rings(c, "check", tube, {arm.m("shoulder", 0.075)}, up, 0.0024);
        List<Stroke> down;
        for (const double a : {45, 135, 225, 315}) down.push_back({arm.m("shoulder", 0.03), end - 0.045 / AL, a * DEG, a * DEG});
        strokes(c, "check", tube, up, down, {.width = 0.0024, .taper = false, .n = 8});
        if (c.torn()) return;
        for (const auto& [a, b, h] : List<V3>{{0.05, 0.004, 0.0055}, {0.038, 0.008, 0.008}}) band(c, "main", tube, end - a / AL, end + b / AL, sl(0, end) + 0.0004, h);
        rings(c, "check", tube, {end - 0.016 / AL}, sl(0, end) + 0.0088, 0.0024);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.035), c.t.torso.m("collar", -0.045)), armCover(c.t.armL.m("elbow", -0.035))); },
  });

  registerPart({
    .id = "hivis",
    .slot = "top",
    .filed = filed("modern"),
    .label = "Safety vest",
    .tags = {"outer", "sleeved", "sleeves"},
    .channels = {
      {"main", {.label = "Vest", .color = "#e8d21d"}},
      {"band", {.label = "Reflective bands", .color = "#d9dde0", .kind = "plastic"}},
      {"under", {.label = "Work shirt", .color = "#4b5560", .kind = "knit"}},
      {"trim", {.label = "Binding & zip", .color = "#2a2c30"}},
      {"id", {.label = "ID card", .color = "#f1f1ec", .kind = "plastic"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const Tube& arm = c.t.armL;
      const double O = LAYER.outer - 0.0015;
      const double S = LAYER.top - 0.003;
      // the long-sleeved shirt underneath
      const Line crew = neckline(c, -0.004);
      bodice(c, "under", t.m("hips", 0.042), crew, S);
      collarTrim(c, "under", crew, S, 0.016);
      const double wrist = arm.m("wrist", -0.012);
      const Fit usl = fitted(c, LAYER.top - 0.001, {.tight = 0.004, .slack = 0.005, .folds = 0.0035});
      fittedSleeves(c, "under", wrist, usl, {.ink = "ink", .neck = crew});
      if (!c.ragged()) cuffs(c, "under", wrist, usl(0, wrist) - 0.0015, 0.035, 0.004);
      // the vest: cut away for the arms, a shallow V, zipped
      const Line line = [t = &t](double th) {
        double dd = mod(abs(th - FRONT), TAU);
        if (dd > PI) dd = TAU - dd;
        return t->m("collar", 0.012 - 0.125 * (near(th, 0, 1.0) + near(th, PI, 1.0)) - 0.11 * max(0, 1 - dd / 0.75) - 0.012 * near(th, BACK, 0.9));
      };
      const auto ease = [c0 = t.m("chest", -0.02), c1 = t.m("chest", 0.05)](double th, double tt) { return 0.008 * (near(th, 0, 1.25) + near(th, PI, 1.25)) * smoothstep(c0, c1, tt); };
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const double hem = t.m("hips", 0.03);
      c.loft("main", "torso", {.from = hem, .to = line, .rows = 34, .offset = along(fit), .lipStart = 0.007, .lipEnd = 0.006});
      collarTrim(c, "trim", line, O + 0.0005, 0.009);
      band(c, "trim", "torso", hem, hem + 0.012 / L, O + 0.0004, 0.0016);
      const double z1 = line(FRONT) - 0.006 / L;
      strokes(c, "trim", "torso", over(fit, 0.0006), {{hem + 0.01 / L, z1, FRONT, FRONT}}, {.width = 0.0028, .taper = false, .n = 14});
      // two bands round the body and one over each shoulder; a torn vest has lost a length of tape
      const Fit lift = [=](double th, double tt) { return fit(th, tt) + 0.0008; };
      const auto bandAt = [&](double y0, double y1, double th0, double th1) {
        c.loft("band", "torso", {.from = y0, .to = y1, .cols = int(max(4, round(((th1 - th0) / TAU) * 40))), .steps = 3, .theta = V2{th0, th1}, .offset = [=](double k, double th, double tt) { return lift(th, tt) + 0.0012 * sqrt(max(0, sin(PI * k))); }});
      };
      const double b0 = t.m("belt", 0.03);
      const double b1 = t.m("waist", 0.02);
      const double cut = c.torn() ? FRONT + 0.5 + c.rand(2) * 2 : 0;
      for (const double y : {b0, b1}) {
        if (cut && y == b1) bandAt(y, y + 0.045 / L, cut + 0.5, cut + TAU - 0.12);
        else bandAt(y, y + 0.045 / L, 0, TAU);
      }
      for (const double s : {1, -1})
        for (const double centre : {FRONT, BACK}) {
          const double a = centre + s * 0.5;
          c.loft("band", "torso", {.from = b1 + 0.04 / L, .to = [=](double th) { return line(th) - 0.008 / L; }, .cols = 3, .steps = 10, .theta = V2{a - 0.12, a + 0.12}, .offset = along(lift, 0.0008)});
        }
      // a clear pocket on the left breast with a card in it, and a pen loop beside the zip
      const double k0 = t.m("chest", -0.045);
      const double k1 = t.m("chest", 0.02);
      patch(c, "trim", "torso", k0, k1, FRONT - 0.36, FRONT - 0.1, along(fit), 0.0028, 4);
      if (!c.torn()) patch(c, "id", "torso", k0 + 0.008 / L, k1 - 0.008 / L, FRONT - 0.335, FRONT - 0.125, along(fit, 0.0022), 0.002, 3);
      bodyLines(c, "ink", fit, hem + 0.014 / L, {.armpit = false});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.035), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("wrist", -0.012))); },
  });
}

// ---- bottoms ----------------------------------------------------------------------

/** How far a ragged hem has ridden up one leg (metres), different for each side. */
double frayed(Ctx& c, double sgn, double most) { return c.ragged() ? most * c.rand(sgn > 0 ? 11 : 12) : 0; }

void bringBottoms() {
  registerPart({
    .id = "slacks",
    .slot = "bottom",
    .filed = filed("machine europe | modern scifi"),
    .label = "Suit trousers",
    .keeps = FRONT_POCKETS,
    .tags = {"trousers"},
    .channels = {
      {"main", {.label = "Cloth", .color = "#2c3344", .kind = "felt"}},
      {"belt", {.label = "Belt", .color = "#1d1a18", .kind = "leather"}},
      {"buckle", {.label = "Buckle", .color = "#c8c9cc", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const double top = seat(c, "main", LAYER.bottom);
      const Tube& leg = c.t.legL;
      const double L = leg.length;
      const double knee = leg.m("knee", 0.01);
      const Ease fold = creases(leg, knee, BACK, 0.003);
      const double end = leg.m("ankle", -0.022);
      // cut straight from the thigh, with one soft break over the shoe
      const Fit off = [=](double th, double t) {
        const double k = t / end;
        return LAYER.bottom + 0.001 + 0.0045 * smoothstep(0.08, 0.5, k) + fold(th, t) + 0.004 * smoothstep(0.86, 0.93, k) * (1 - smoothstep(0.95, 1, k)) * near(th, FRONT, 1.5);
      };
      const Fn<double(double)> rows = finer(leg, knee, 26, 0.14);
      c.sides([&](Side side, double sgn, auto) {
        const Tube& tube = c.tube("leg", side);
        const double to = end - frayed(c, sgn, 0.05) / L;
        c.loft("main", tube, {.from = 0, .to = to, .rows = rows, .offset = along(off), .lipEnd = 0.006});
        // pressed creases, front and back
        for (const double a : {FRONT, BACK}) {
          ridge(c, "main", tube, leg.m("hip", a == FRONT ? 0.1 : 0.14), to - 0.004 / L, a, 0.055, along(off), 0.0026, rows);
          strokes(c, "ink", tube, over(off, 0.0028), {{leg.m("hip", a == FRONT ? 0.12 : 0.16), to - 0.02 / L, a, a}}, {.width = 0.0011, .taper = false, .n = 16});
        }
        // turn-ups
        if (!c.ragged()) band(c, "main", tube, to - 0.04 / L, to + 0.002 / L, off(0, to) + 0.0005, 0.0032);
        legLines(c, "ink", tube, sgn, off, to, {.stack = false});
      });
      tailoring(c, "main", top, LAYER.bottom, {.loops = true, .back = false, .ink = "ink"});
      // jetted seat pockets, each with a button
      for (const double s : {1, -1}) {
        piping(c, "ink", "torso", [&](double f) { return V2{top * 0.72, BACK + s * (0.28 + 0.46 * f)}; }, LAYER.bottom + 0.0006, 0.002, 5);
        rivets(c, "buckle", "torso", top * 0.72 - 0.014 / c.t.torso.length, {BACK + s * 0.51}, LAYER.bottom + 0.0006, 0.0042);
      }
      band(c, "belt", "torso", top - 0.027, top - 0.006, LAYER.bottom, 0.0026);
      bottoms::buckle(c, "buckle", top - 0.0165, LAYER.bottom + 0.001, 0.72);
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(c.t.legL.m("ankle", c.ragged() ? -0.075 : -0.022))); },
  });

  registerPart({
    .id = "joggers",
    .slot = "bottom",
    .filed = filed("modern"),
    .label = "Track pants",
    .tags = {"bulky"},
    .channels = {
      {"main", {.label = "Jersey", .color = "#5c6370", .kind = "knit"}},
      {"stripe", {.label = "Side stripes", .color = "#e9e6df"}},
      {"rib", {.label = "Waistband & cuffs", .color = "#454b56", .kind = "knit"}},
      {"cord", {.label = "Drawstring", .color = "#e9e6df"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double TL = t.length;
      const Tube& leg = c.t.legL;
      const double L = leg.length;
      const double top = t.m("belt", 0.035);
      const Fit seatOff = [=](double, double tt) { return LAYER.bottom + 0.001 + 0.006 * (1 - smoothstep(0.3, 0.62, tt / top)); };
      c.loft("main", "torso", {.from = 0, .to = top, .rows = 60, .offset = along(seatOff), .lipEnd = 0.006});
      // a broad ribbed waistband with the cord tied in front
      const int ribs = 40;
      c.loft("rib", "torso", {.from = top - 0.04 / TL, .to = top + 0.002 / TL, .cols = ribs * 2, .steps = 5, .offset = [=](double k, double th) { return LAYER.bottom + 0.0002 + 0.0026 * sqrt(max(0, sin(PI * k))) + 0.0005 * cos(th * ribs); }});
      const double wy = top - 0.02 / TL;
      for (const double s : {1, -1}) {
        if (c.torn() && s < 0) continue;
        List<Vec3> pts;
        const double len = (s > 0 ? 0.115 : 0.095) * (c.ragged() ? 0.75 : 1);
        for (int i = 0; i <= 5; i++) {
          const double tt = wy - (len * i) / 5 / TL;
          Vec3 p, n;
          t.surf(tt, FRONT + s * (0.07 + 0.012 * i), p, n);
          pts.push_back(p.addScaledVector(n, seatOff(FRONT, tt) + (i == 0 ? -0.001 : 0.0018)));
        }
        const Skin sk = skinAt(t, wy - 0.04 / TL);
        sweep(c.m("cord"), pts, Girth(0.0015, 0.0028), sk, {.cols = 6, .caps = true, .up = Z});
        ball(c.m("cord"), xf(pts[5].toArray(), {0, 0, 0}, {0.0045, 0.007, 0.0024}), sk, {.rows = 4, .cols = 6});
        rivets(c, "ink", "torso", wy, {FRONT + s * 0.07}, LAYER.bottom + 0.0026, 0.0032);
      }
      // seams of the seat and the slanted pockets
      strokes(c, "ink", "torso", seatOff, {{top - 0.05 / TL, top * 0.35, BACK, BACK}, {top - 0.05 / TL, top * 0.45, FRONT, FRONT}}, {.width = 0.0016, .taper = false});
      for (const double s : {1, -1}) piping(c, "ink", "torso", [&](double f) { return V2{top - (0.05 + 0.09 * f) / TL, FRONT + s * (0.62 + 0.42 * f)}; }, over(seatOff, 0.0005), 0.0022, 6);
      // loose legs that taper into a ribbed cuff
      const bool cuffed = !c.ragged();
      const double end = leg.m("ankle", -0.03);
      const double knee = leg.m("knee", 0.01);
      const Ease fold = creases(leg, knee, BACK, 0.004);
      const auto loose = [=](double k, double th, double tt, double sgn) {
        const double bag = (0.005 + 0.007 * sin(PI * pow(k, 0.85))) * smoothstep(0.0, 0.3, k) - (cuffed ? 0.006 : 0.002) * smoothstep(0.86, 1, k);
        // the cloth piles up over the cuff
        const double pile = cuffed ? 0.0045 * smoothstep(0.8, 0.9, k) * (1 - smoothstep(0.93, 0.98, k)) : 0;
        return LAYER.bottom + 0.003 + bag * (1 - 0.5 * near(th, outer(-sgn), 1.2)) + pile + (tt > 0 ? fold(th, tt) : 0);
      };
      const Fn<double(double)> rows = finer(leg, knee, 26, 0.14);
      c.sides([&](Side side, double sgn, auto) {
        const Tube& tube = c.tube("leg", side);
        const double to = end - frayed(c, sgn, 0.07) / L;
        const Fit fit = [=](double th, double tt) { return loose(tt / end, th, tt, sgn); };
        c.loft("main", tube, {.from = 0, .to = to, .rows = rows, .offset = along(fit), .lipEnd = 0.006});
        if (cuffed) c.loft("rib", tube, {.from = to - 0.012 / L, .to = to + 0.045 / L, .cols = 28, .steps = 5, .offset = [](double k, double th) { return LAYER.bottom - 0.001 + 0.0045 * sqrt(max(0, sin(PI * k))) + 0.0007 * cos(th * 14); }});
        // two stripes down the outside
        for (const double a : {-0.11, 0.11}) ridge(c, "stripe", tube, leg.m("hip", 0.015), to - (cuffed ? 0.012 : 0.004) / L, outer(sgn) + a, 0.065, along(fit), 0.0016, rows);
        legLines(c, "ink", tube, sgn, fit, to, {.stack = cuffed, .seam = false});
      });
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(c.t.legL.m("ankle", c.ragged() ? -0.1 : -0.03))); },
  });

  registerPart({
    .id = "overalls",
    .slot = "bottom",
    .filed = filed("steam machine europe frontier | modern wasteland"),
    .label = "Bib overalls",
    .keeps = both(FRONT_POCKETS, SEAT_POCKETS),
    .tags = {"trousers", "bib"},
    .channels = {
      {"main", {.label = "Denim", .color = "#42628f", .kind = "denim"}},
      {"pocket", {.label = "Pockets & patches", .color = "#37557f", .kind = "denim"}},
      {"metal", {.label = "Buckles & buttons", .color = "#c9a455", .kind = "metal"}},
      {"stitch", {.label = "Stitching", .color = "#d9a441"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double TL = t.length;
      const Dims& d = c.d;
      const Tube& leg = c.t.legL;
      const double L = leg.length;
      // Over whatever top is worn, but under plate, and under a top with a skirt: there the denim lies on the body, and of
      // the bib only what an open front shows is made. On the top's own layer its seat came through a coat's tails, and
      // the bib stood on a tunic without its straps.
      const bool under = c.has("top", "skirted");
      const bool open = under && c.has("top", "open");
      const bool bib = !under || open;
      const bool inside = under || c.has("top", "armor");
      const double base = !c.wears("top") ? LAYER.bottom + 0.002 : inside ? LAYER.top + 0.0015 : topLayer(c) + 0.004;
      const Ease ease = topEase(c);
      const double hips = t.m("hips");
      const auto dist = [](double th, double a) {
        double x = mod(abs(th - a), TAU);
        if (x > PI) x = TAU - x;
        return x;
      };
      const auto shown = [=](double th) { return !under ? 1 : open ? 1 - smoothstep(0.9, 1.3, dist(th, FRONT)) : 0; };
      const Fit W = [=](double th, double tt) { return lerp(LAYER.bottom + 0.002, base + ease(th, tt), shown(th) * smoothstep(hips * 0.6, hips * 1.02, tt)); };
      const Off wOff = along(W);
      const double waist = t.m("belt", 0.06);
      const double bibTop = t.m("chest", 0.035);
      const double backTop = t.m("chest", 0.0);
      const double bibW = 0.5;
      const Line line = [=](double th) { return waist + (bib ? (bibTop - waist) * (1 - smoothstep(bibW, bibW + 0.2, dist(th, FRONT))) : 0) + (under ? 0 : (backTop - waist) * (1 - smoothstep(0.12, 0.8, dist(th, BACK)))); };
      c.loft("main", "torso", {.from = 0, .to = line, .rows = 56, .cols = 64, .offset = wOff, .lipEnd = 0.005});
      // doubled seams: round the waist, along the top of the bib
      const Over st = over(W, 0.0006);
      for (const double y : {waist - 0.012 / TL, waist - 0.03 / TL}) rings(c, "stitch", "torso", {y}, st, 0.0013);
      if (bib) {
        strokes(c, "stitch", "torso", st, {{bibTop - 0.014 / TL, bibTop - 0.014 / TL, FRONT - bibW + 0.03, FRONT + bibW - 0.03}}, {.width = 0.0013, .taper = false, .n = 10});
        for (const double s : {1, -1}) strokes(c, "stitch", "torso", st, {{waist, bibTop - 0.014 / TL, FRONT + s * (bibW + 0.13), FRONT + s * (bibW - 0.03)}}, {.width = 0.0013, .taper = false, .n = 10});
      }
      tailoring(c, "main", waist, wOff, {.ink = "ink"});
      if (bib) {
        // the bib pocket, split for a pencil
        const double p0 = t.m("chest", -0.095);
        const double p1 = t.m("chest", -0.012);
        patch(c, "pocket", "torso", p0, p1, FRONT - 0.3, FRONT + 0.3, wOff, 0.0034, 5);
        strokes(c, "stitch", "torso", over(W, 0.0036), {{p0 + 0.01 / TL, p1 - 0.008 / TL, FRONT + 0.14, FRONT + 0.14}, {p1 - 0.012 / TL, p1 - 0.012 / TL, FRONT - 0.26, FRONT + 0.26}}, {.width = 0.0012, .taper = false});
      }
      // buttons at the side openings
      if (!under) for (const double y : {0.02, 0.06}) for (const double s : {0.0, PI}) rivets(c, "metal", "torso", waist - y / TL, {s}, W(s, waist) + 0.0008, 0.0062);
      // straps: from the point of the back, over the shoulders, to a buckle on each corner of the bib
      const double sY = d.shoulderY;
      const double gap = !c.wears("top") ? LAYER.under + 0.0055 : inside ? LAYER.under + 0.004 : base + 0.0025;
      const Fn<Skin(const Vec3&)> skin = torsoSkin(c);
      const double yb = t.sOf(backTop) - 0.02 - sY;
      const double yf = t.sOf(bibTop) - 0.012 - sY;
      const List<V2> path = back::smooth(List<V2>{{-84, yb}, {-76, lerp(yb, 0, 0.5)}, {-64, -0.045}, {-50, 0.004}, {-24, 0.046}, {22, 0.05}, {52, 0.004}, {61, lerp(yf, 0, 0.55)}, {64, yf}}, 4);
      if (bib) for (const double sgn : {1, -1}) {
        List<Pt> pts;
        for (const auto& [th, dy] : path) pts.push_back(onTorso(c, sgn > 0 ? th * DEG : PI - th * DEG, sY + dy, gap));
        const Pt hook = pts.back();
        const Skin sk = skin(hook.p);
        // a torn pair hangs from one strap: the other has gone, and left its button behind
        if (!(c.torn() && sgn < 0)) {
          ribbon(c.m("main"), pts, 0.017, inside ? 0.0028 : 0.0038, skin);
          if (!inside) slab(c.m("metal"), {hook.p.clone().addScaledVector(hook.n, 0.003), hook.n}, Y, 0.03, 0.036, 0.006, sk, {.square = 0.85});
        }
        if (!inside) ball(c.m("metal"), facing(hook.p.clone().addScaledVector(hook.n, 0.007).add(Vec3(0, -0.006, 0)), hook.n, {0.0075, 0.0075, 0.004}), sk, {.rows = 4, .cols = 8});
      }
      // legs: straight and roomy, turned up at the hem
      const double end = leg.m("ankle", -0.03);
      const double knee = leg.m("knee", 0.01);
      const Ease fold = creases(leg, knee, BACK, 0.004);
      const Fit fit = [=](double th, double tt) {
        const double k = tt / end;
        const double x = (tt * L) / 0.034 + 0.24 * sin(th);
        const double stack = 0.005 * smoothstep(0.84, 0.92, k) * (1 - smoothstep(0.965, 0.99, k)) * pow(x - floor(x), 1.6);
        return LAYER.bottom + 0.002 + 0.004 * smoothstep(0.1, 0.6, k) + fold(th, tt) + stack;
      };
      const Off off = along(fit);
      const Fn<double(double)> rows = [=, dense = finer(leg, knee, 26, 0.14)](double tt) { return tt > end * 0.82 ? (3.5 * L) / 0.034 : dense(tt); };
      c.sides([&](Side side, double sgn, auto) {
        const Tube& tube = c.tube("leg", side);
        const double to = end - frayed(c, sgn, 0.06) / L;
        c.loft("main", tube, {.from = 0, .to = to, .rows = rows, .offset = off, .lipEnd = 0.006});
        ridge(c, "main", tube, leg.m("hip", 0.03), to, outer(sgn), 0.07, off, 0.0016, rows);
        strokes(c, "stitch", tube, over(fit, 0.0018), {{leg.m("hip", 0.04), to - 0.03 / L, outer(sgn) + 0.09, outer(sgn) + 0.09}}, {.width = 0.0011, .taper = false, .n = 16});
        if (!c.ragged()) band(c, "pocket", tube, to - 0.05 / L, to + 0.002 / L, LAYER.bottom + 0.004, 0.0034);
        legLines(c, "ink", tube, sgn, fit, to, {.stack = true});
        if (sgn > 0) {
          // a hammer loop and a rule pocket on the left thigh
          piping(c, "main", tube, [&](double f) { return V2{leg.m("hip", 0.13) + (0.018 * sin(PI * f)) / L, outer(sgn) + lerp(-0.2, 0.75, f)}; }, [&](double th, double tt) { return fit(th, tt) + 0.0035 * sin(PI * min(1, max(0, (th - outer(sgn) + 0.2) / 0.95))) + 0.001; }, 0.0052, 8, 5);
          patch(c, "pocket", tube, leg.m("hip", 0.17), leg.m("hip", 0.275), outer(sgn) - 0.42, outer(sgn) + 0.2, off, 0.0034, 5);
        }
        // a knee that has been patched once already
        if (c.ragged() && sgn < 0) {
          const double k0 = leg.m("knee", -0.06);
          const double k1 = leg.m("knee", 0.055);
          patch(c, "pocket", tube, k0, k1, FRONT - 0.75, FRONT + 0.7, off, 0.0034, 6);
          strokes(c, "stitch", tube, over(fit, 0.0036), {{k0 + 0.01 / L, k0 + 0.012 / L, FRONT - 0.62, FRONT + 0.58}, {k1 - 0.012 / L, k1 - 0.01 / L, FRONT - 0.62, FRONT + 0.58}}, {.width = 0.0013, .taper = false});
        }
      });
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.06)), legCover(c.t.legL.m("ankle", c.ragged() ? -0.09 : -0.03))); },
  });
}

// ---- shoes ------------------------------------------------------------------------

const B::BootSpec& OXFORDS() {
  static const B::BootSpec spec{
    .off = 0.007,
    .top = 0.03,
    .topFn = [](double th) { return 0.01 * near(th, BACK, 1.1) - 0.012 * abs(cos(th)); },
    .shaftOff = [](double k) { return 0.0105 + 0.002 * (1 - k); },
    .throat = 0.014,
    .sole = 0.008,
    .margin = 0.0032,
    .heel = 0.016,
    .crisp = 0.26,
    .toe = Toe::Point,
  };
  return spec;
}

B::BootSpec workSpec(const Ctx& c) {
  return {
    .off = 0.0095,
    .top = min(0.13, c.d.legL * 0.36),
    .shaftOff = [](double k) { return B::SHAFT + 0.003 + 0.003 * (1 - k); },
    .throat = 0.03,
    .sole = 0.024,
    .margin = 0.007,
    .heel = 0.008,
    .arch = 0.01,
    .lift = 0.004,
    .crisp = 0.24,
    .toe = Toe::Cap,
  };
}

const B::BootSpec& CLOWNSHOES() {
  static const B::BootSpec spec{.off = 0.012, .top = 0.02, .throat = 0.02, .sole = 0.013, .margin = 0.008, .heel = 0.006, .crisp = 0.3, .toe = Toe::Round};
  return spec;
}

B::BootSpec platformSpec(const Ctx& c) {
  return {
    .off = 0.0095,
    .top = min(0.27, c.d.legL * 0.62),
    .shaftOff = [](double k) { return B::SHAFT + 0.002 + 0.004 * (1 - k); },
    .throat = 0.03,
    .sole = 0.064,
    .margin = 0.007,
    .heel = 0.028,
    .arch = 0.014,
    .crisp = 0.16,
    .toe = Toe::Cap,
  };
}

const B::BootSpec& LOAFERS() {
  static const B::BootSpec spec{.off = 0.0075, .top = 0.02, .topFn = [](double th) { return -0.012 * near(th, FRONT, 1.2); }, .shaftOff = [](double k) { return B::SHAFT - 0.001 + 0.001 * (1 - k); }, .throat = 0.045, .sole = 0.006, .margin = 0.003, .heel = 0.011, .crisp = 0.4, .toe = Toe::Round};
  return spec;
}

const B::BootSpec& SLIPPERS() {
  static const B::BootSpec spec{.off = 0.0105, .top = 0.012, .topFn = [](double th) { return -0.012 * near(th, FRONT, 1.3); }, .shaftOff = [](double k) { return B::SHAFT + 0.002 + 0.002 * (1 - k); }, .throat = 0.05, .sole = 0.009, .margin = 0.0015, .crisp = 0.9, .toe = Toe::Round};
  return spec;
}

const B::BootSpec& HIGHTOPS() {
  static const B::BootSpec spec{
    .off = 0.0085,
    .top = 0.105,
    .topFn = [](double th) { return 0.012 * near(th, BACK, 1.0) - 0.008 * near(th, FRONT, 0.9); },
    .shaftOff = [](double k) { return B::SHAFT + 0.0015 + 0.003 * (1 - k); },
    .throat = 0.022,
    .sole = 0.027,
    .margin = 0.005,
    .crisp = 0.3,
    .toe = Toe::Cap,
  };
  return spec;
}

B::BootSpec wellySpec(const Ctx& c) {
  return {
    .off = 0.0095,
    .top = min(0.31, c.d.legL * 0.74),
    .shaftOff = [](double k) { return B::SHAFT + 0.009 - 0.003 * k; },
    .fit = B::SHAFT + 0.004,
    .throat = 0.034,
    .sole = 0.017,
    .margin = 0.0045,
    .heel = 0.011,
    .lift = 0.003,
    .crisp = 0.32,
    .toe = Toe::Round,
  };
}

/** A low-cut shoe on a made `shoe`: a vamp over the toes, a cup round the heel, and a low quarter joining them each side. The instep is bare. */
void lowCut(const B::Shoe& sh, const Str& channel) {
  B::shell(sh, channel, 0, {.from = [&](double th) { return sh.fz(lerp(0.078, 0.126, pow(max(0, sin(th)), 2.2))); }, .to = 1, .rows = 20, .lipStart = 0.003});
  B::shell(sh, channel, 0, {.from = 0, .to = [&](double th) { return sh.fz(lerp(0.012, -0.034, smoothstep(0.1, 0.9, sin(th)))); }, .rows = 8, .cols = 12, .lipEnd = 0.003});
  for (const auto& [a0, a1] : {V2{-45, 14}, V2{166, 225}}) B::shell(sh, channel, 0, {.from = sh.fz(-0.01), .to = sh.fz(0.095), .rows = 10, .cols = 4, .theta = V2{a0 * DEG, a1 * DEG}});
}
/** What a `lowCut` shoe hides of the foot: the toes go inside the vamp. */
List<Cover> lowCutCovers(Ctx& c) {
  const double from = c.t.footL.tOf(0.132 * (c.d.toesZ / 0.11));
  return {
    {.tube = "footL", .from = from, .to = 1},
    {.tube = "footR", .from = from, .to = 1},
  };
}

const B::BootSpec& HEELS() {
  static const B::BootSpec spec{.off = 0.0052, .top = 0, .sole = 0.011, .margin = 0.002, .heel = 0.014, .crisp = 0.3, .toe = Toe::Round};
  return spec;
}

const B::BootSpec& FLATS() {
  static const B::BootSpec spec{.off = 0.005, .top = 0, .sole = 0.0055, .margin = 0.0015, .crisp = 0.4, .toe = Toe::Round};
  return spec;
}

void bringShoes() {
  registerPart({
    .id = "oxfords",
    .slot = "boots",
    .filed = filed("steam machine europe | modern"),
    .label = "Oxford shoes",
    .channels = {
      {"main", {.label = "Leather", .color = "#2a1a12", .kind = "leather"}},
      {"cap", {.label = "Toe cap & counter", .color = "#1c110c", .kind = "leather"}},
      {"sole", {.label = "Sole & heel", .color = "#15100d", .kind = "leather"}},
      {"welt", {.label = "Welt", .color = "#5b4530", .kind = "leather"}},
      {"laces", {.label = "Laces", .color = "#17110e"}},
    },
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, auto) {
        const B::Shoe sh = B::shoe(c, side, sgn, OXFORDS());
        const double ft = sh.ft;
        B::upper(sh, "main");
        B::sole(sh, "sole");
        B::welt(sh, "welt", 0.0024);
        B::heelLines(sh, "welt", {0.5}, 0.001);
        B::shaft(sh, "main");
        B::collar(sh, "main", 0.003, 0.0004);
        // a plain cap across the toes, punched along its edge, and a counter round the heel
        B::toeCap(sh, "cap", 0.136, 0.0016);
        B::seam(sh, "welt", [&](double f) { return V2{sh.fz(0.132), lerp(-20, 200, f) * DEG}; }, 0.0018, 0.0011, 12);
        B::heelCounter(sh, "cap", -0.03, -0.056, 0.0016);
        // closed lacing: the quarters meet over the tongue
        for (const double a : {1, -1}) B::seam(sh, "main", [&](double f) { return V2{sh.fz(lerp(0.036, 0.1, f)), (90 - a * lerp(84, 24, sqrt(f))) * DEG}; }, 0.0003, 0.0013, 7);
        const double zFront = 0.108 * ft;
        B::tongue(sh, "main", zFront + 0.006 * ft, OXFORDS().top + 0.006, 0.0105, 0.0006, 0.003);
        B::lacing(c, "laces", "", B::laceRows(sh, zFront, OXFORDS().top - 0.014, 0.0115, 0.0105 * ft), {.r = 0.0015, .lift = 0.003, .bow = c.torn() ? 0 : 0.015});
      });
    },
    .covers = [](Ctx& c) { return B::bootCovers(c, OXFORDS()); },
  });

  registerPart({
    .id = "workboots",
    .slot = "boots",
    .filed = filed("steam-modern scifi wasteland"),
    .label = "Work boots",
    .tags = {"tall"},
    .channels = {
      {"main", {.label = "Leather", .color = "#b8813a", .kind = "leather"}},
      {"cap", {.label = "Toe bumper & counter", .color = "#3a2c20", .kind = "rubber"}},
      {"collar", {.label = "Padded collar", .color = "#4a3524", .kind = "leather"}},
      {"sole", {.label = "Sole", .color = "#2b2520", .kind = "rubber"}},
      {"laces", {.label = "Laces", .color = "#d8b24a"}},
      {"eyelets", {.label = "Eyelets & hooks", .color = "#b99a55", .kind = "metal"}},
      {"steel", {.label = "Steel toe", .color = "#9aa0a6", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const B::BootSpec s = workSpec(c);
      c.sides([&](Side side, double sgn, auto) {
        const B::Shoe sh = B::shoe(c, side, sgn, s);
        const Tube& leg = sh.leg;
        const double ft = sh.ft;
        B::upper(sh, "main", 19);
        B::sole(sh, "sole");
        B::lugs(sh, "sole", 18, {.len = 0.016 * ft, .depth = 0.006, .to = 0.5});
        B::treadBars(sh, "sole");
        B::rimLine(sh, "laces", 0.0006, [&](double z) { return B::soleTop(sh, z) * 0.97; }, 0.0014);
        B::shaft(sh, "main", 0, {.cols = 14});
        // a boot that has kicked enough things shows the steel under its bumper
        const bool bare = c.torn() && sgn < 0;
        B::toeCap(sh, bare ? "steel" : "cap", 0.122, 0.0026, 22);
        if (bare) B::seam(sh, "cap", [&](double f) { return V2{sh.fz(0.119), lerp(-25, 205, f) * DEG}; }, 0.0026, 0.0026, 12);
        B::heelCounter(sh, "cap", 0.006, -0.04, 0.0024);
        // a fat padded collar, quilted in three rolls
        for (int i = 0; i < 3; i++) B::shaftBand(sh, "collar", s.top - 0.011 - 0.013 * i, s.top + 0.004 - 0.013 * i, 0.0006, 0.0062 - 0.001 * i, {.steps = 4});
        ridge(c, "main", leg, leg.m("ankle", -s.top + 0.04), leg.m("ankle", -0.02), BACK, 0.11, [&](double, double th, double t) { return B::shaftGap(sh, th, t); }, 0.0018, 14);
        B::pullLoop(sh, "collar", BACK, 0.008, 0.018, 0.03);
        for (const double a : {1, -1}) B::seam(sh, "main", [&](double f) { return V2{sh.fz(lerp(0.016, 0.086, f)), (90 - a * lerp(86, 22, f * f)) * DEG}; }, 0.0003, 0.0015, 6);
        for (const double a : {1, -1}) B::seam(sh, "laces", [&](double f) { return V2{sh.fz(lerp(0.02, 0.083, f)), (90 - a * lerp(80, 26, f * f)) * DEG}; }, 0.0006, 0.0009, 6);
        const double zFront = 0.108 * ft;
        B::tongue(sh, "collar", zFront + 0.008 * ft, s.top + 0.014, 0.014, 0.0008, 0.007);
        B::lacing(c, "laces", "eyelets", B::laceRows(sh, zFront, s.top - 0.03, 0.018, 0.024), {.r = 0.0022, .eye = 0.0036, .lift = 0.004, .bow = c.ragged() && sgn > 0 ? 0 : 0.024});
      });
    },
    .covers = [](Ctx& c) { return B::bootCovers(c, workSpec(c)); },
  });

  registerPart({
    .id = "clownsuit",
    .slot = "top",
    .filed = filed("modern"),
    .label = "Clown's blouse",
    .about = "A circus clown's blouse, far too big: a loose body spotted with small dots, three pompoms down the front, a frill of two rolls round the neck and one at each wrist, and a short full skirt standing out over the hips (a pompom lost when ragged, two when torn).",
    .walks = {"performer"},
    .tags = {"skirted", "longsleeve"},
    .channels = {{"main", {.label = "Blouse", .color = "#f0e6c8"}}, {"dot", {.label = "Dots", .color = "#d2452f"}}, {"pom", {.label = "Pompoms", .color = "#2f6fb0", .kind = "fur"}}, {"frill", {.label = "Frills", .color = "#f6f2ea"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.011;
      const Line neck = neckline(c, 0.014);
      const double waist = t.m("waist", -0.035);
      bodice(c, "main", waist, neck, O);
      // dots, front and back, in rows that do not line up
      const double top = neck(FRONT) - 0.05 / L;
      for (int i = 0; i < 3; i++) {
        const double tt = lerp(waist + 0.04 / L, top, i / 2.0);
        const List<double> row = i % 2 ? List<double>{0.55, 1.6, BACK - FRONT - 0.5, BACK - FRONT + 0.5} : List<double>{1.05, BACK - FRONT, 2.3};
        List<double> at;
        for (const double d : row) {
          at.push_back(FRONT + d);
          if (!(d > 2.9)) at.push_back(FRONT - d);
        }
        rivets(c, "dot", "torso", tt, at, O + 0.0004, 0.016);
      }
      const int n = c.torn() ? 1 : c.ragged() ? 2 : 3;
      for (int i = 0; i < n; i++) {
        const double tt = lerp(waist + 0.035 / L, top + 0.012 / L, n > 1 ? double(i) / (n - 1) : 0.5);
        const Pt a = gear::on(t, tt, FRONT, O + 0.014);
        ball(c.m("pom"), Mat4().makeScale(0.026, 0.026, 0.024).setPosition(a.p), skinAt(t, tt), {.rows = 6, .cols = 9});
      }
      for (const auto& [d, r] : {V2{0.006, 0.0125}, V2{-0.016, 0.0105}}) piping(c, "frill", "torso", [&, d = d](double f) { return V2{neck(f * TAU) - d / L, f * TAU}; }, O + 0.006 - d * 0.3, r, 44, 6);
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.1, .offset = O + 0.002, .flare = 0.45, .pleats = 0, .rows = 8, .cols = 48});
      skirt(c, "main", shape);
      if (!c.ragged()) skirt(c, "dot", shape.with({.range = V2{0.9, 0.995}, .extra = 0.0016, .lip = 0}));
      band(c, "frill", "torso", waist - 0.012 / L, waist + 0.014 / L, O + 0.003, 0.006);
      skirtLines(c, "ink", shape, {FRONT - 0.9, FRONT + 0.9, BACK - 0.6, BACK + 0.6}, {0.2, 0.9});
      const double end = arm.m("wrist", -0.012);
      const Fit sl = fitted(c, O - 0.003, {.tight = 0.006, .slack = 0.012});
      fittedSleeves(c, "main", end, sl, {.lip = 0.004, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double, auto) {
        const Tube& tube = c.tube("arm", side);
        band(c, "frill", tube, end - 0.034 / AL, end + 0.004 / AL, sl(0, end) + 0.002, 0.011);
        rivets(c, "dot", tube, arm.m("elbow", -0.07), {FRONT + 0.3, BACK + 0.3}, over(sl, 0.0004), 0.014);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.035), c.t.torso.m("collar", -0.03)), armCover(c.t.armL.m("wrist", -0.02))); },
  });

  registerPart({
    .id = "clownnose",
    .slot = "mask",
    .filed = filed("modern"),
    .label = "Clown's nose",
    .about = "A round red nose on the end of the real one, with a spot of shine painted on it.",
    .walks = {"performer"},
    .channels = {{"main", {.label = "Nose", .color = "#d2362c", .kind = "rubber"}}, {"shine", {.label = "Shine", .color = "#f6d9cf", .kind = "rubber"}}},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, r = 0.021 * hs;
      const body::FaceInfo f = body::faceInfo(c);
      const Skin& hd = c.rigid(Head);
      const Vec3 at(0, f.nose.y + 0.002 * hs, f.nose.z - 0.004 * hs);
      ball(c.m("main"), Mat4().makeScale(r, r, r).setPosition(at), hd, {.rows = 8, .cols = 12});
      ball(c.m("shine"), Mat4().makeScale(r * 0.3, r * 0.22, r * 0.12).setPosition(at.x + r * 0.42, at.y + r * 0.45, at.z + r * 0.72), hd, {.rows = 4, .cols = 6});
    },
  });

  registerPart({
    .id = "clownshoes",
    .slot = "boots",
    .filed = filed("modern"),
    .label = "Clown's shoes",
    .about = "Long shoes half as long again as the foot, low and wide, swelling to a round bulb of a toe in a second colour, with a welt and a big bow of lace (the bow gone from one of a torn pair).",
    .walks = {"performer"},
    .channels = {{"main", {.label = "Leather", .color = "#c8392f", .kind = "leather"}}, {"cap", {.label = "Toe", .color = "#f0d24a", .kind = "leather"}}, {"sole", {.label = "Sole", .color = "#2a1d16", .kind = "rubber"}}, {"laces", {.label = "Bow", .color = "#f6f2ea"}}},
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, auto) {
        const B::Shoe sh = B::shoe(c, side, sgn, CLOWNSHOES());
        const Tube& foot = sh.foot;
        const double ft = sh.ft;
        B::upper(sh, "main", 22);
        B::sole(sh, "sole");
        B::welt(sh, "laces", 0.0024);
        B::shaft(sh, "main");
        // the bulb: out past the toes the way the foot points, its own slab of sole under it, and a neck from the vamp to it
        Vec3 tip = foot.ring(0.99).c, mid = foot.ring(0.5).c;
        sh.warp(tip);
        sh.warp(mid);
        const Vec3 dir = tip.clone().sub(mid).setY(0).normalize();
        const Skin& tb = c.rigid(B::sideBone(side, "Toes"));
        const Mat4 turn = Mat4().lookAt(Vec3(), dir.clone().negate(), Vec3(0, 1, 0));
        const auto put = [&](double d, double y, const V3& s) { return Mat4().makeTranslation(tip.x + dir.x * d, y, tip.z + dir.z * d).multiply(turn).multiply(Mat4().makeScale(s[0], s[1], s[2])); };
        ball(c.m("main"), put(0.0, 0.036 * ft, {0.05 * ft, 0.03 * ft, 0.07 * ft}), tb, {.rows = 7, .cols = 10});
        ball(c.m("cap"), put(0.065 * ft, 0.046 * ft, {0.062 * ft, 0.044 * ft, 0.064 * ft}), tb, {.rows = 8, .cols = 12});
        ball(c.m("sole"), put(0.04 * ft, 0.008, {0.062 * ft, 0.009, 0.1 * ft}), tb, {.rows = 5, .cols = 12});
        if (c.torn() && sgn > 0) return;
        // the bow on the instep: two loops and a knot
        Vec3 k = foot.ring(0.55).c;
        sh.warp(k);
        k.y += 0.034 * ft;
        const Skin& fb = c.rigid(B::sideBone(side, "Foot"));
        const Vec3 out(dir.z, 0, -dir.x);
        for (const double s : {1, -1}) sweep(c.m("laces"), {k, k.clone().addScaledVector(out, s * 0.045).add(Vec3(0, 0.022, 0)), k.clone().addScaledVector(out, s * 0.07).add(Vec3(0, 0.006, 0)), k.clone().addScaledVector(out, s * 0.042).add(Vec3(0, -0.01, 0)), k}, Girth(0.0045, 0.009), fb, {.cols = 5, .up = dir});
        ball(c.m("laces"), Mat4().makeScale(0.012, 0.01, 0.012).setPosition(k), fb, {.rows = 4, .cols = 6});
      });
    },
    .covers = [](Ctx& c) { return B::bootCovers(c, CLOWNSHOES()); },
  });

  registerPart({
    .id = "platforms",
    .slot = "boots",
    .filed = filed("modern"),
    .label = "Platform boots",
    .about = "Tall black boots on a slab of sole four fingers thick, ridged round its edge, with a blunt capped toe and four buckled straps up the shaft (the top strap of one is gone when torn). The foot stands in the slab, not on it: the figure is no taller for them.",
    .tags = {"tall"},
    .channels = {
      {"main", {.label = "Leather", .color = "#1b1b1e", .kind = "leather"}},
      {"sole", {.label = "Platform", .color = "#34343a", .kind = "rubber"}},
      {"cap", {.label = "Toe cap & counter", .color = "#26262b", .kind = "leather"}},
      {"ridge", {.label = "Ridges", .color = "#0f0f11", .kind = "rubber"}},
      {"strap", {.label = "Straps", .color = "#2e2e34", .kind = "leather"}},
      {"buckle", {.label = "Buckles", .color = "#b9bdc4", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const B::BootSpec s = platformSpec(c);
      c.sides([&](Side side, double sgn, auto) {
        const B::Shoe sh = B::shoe(c, side, sgn, s);
        const Tube& leg = sh.leg;
        B::upper(sh, "main", 19);
        B::sole(sh, "sole");
        B::treadBars(sh, "sole");
        // the slab is ridged: two lines round it, and a bright welt where the upper sits on it
        for (const double k : {0.38, 0.68}) B::rimLine(sh, "ridge", 0.0008, [&](double z) { return B::soleTop(sh, z) * k; }, 0.0016);
        B::welt(sh, "buckle", 0.0022);
        B::shaft(sh, "main", 0, {.cols = 14});
        B::toeCap(sh, "cap", 0.124, 0.0024, 22);
        B::heelCounter(sh, "cap", 0.005, -0.04);
        B::shaftBand(sh, "main", s.top - 0.02, s.top + 0.004, 0.001, 0.005, {.steps = 4});
        ridge(c, "cap", leg, leg.m("ankle", -s.top + 0.03), leg.m("ankle", -0.02), BACK, 0.11, [&](double, double th, double t) { return B::shaftGap(sh, th, t); }, 0.0018, 14);
        const int n = 4;
        const bool undone = c.torn() && sgn > 0;
        for (int i = 0; i < n - (undone ? 1 : 0); i++) B::buckledStrap(sh, "strap", "buckle", lerp(0.045, s.top - 0.045, double(i) / (n - 1)), 0.027, 0.0016, (i % 2 ? 26 : 14) * DEG);
      });
    },
    .covers = [](Ctx& c) { return B::bootCovers(c, platformSpec(c)); },
  });

  registerPart({
    .id = "loafers",
    .slot = "boots",
    .filed = filed("modern"),
    .label = "Loafers",
    .about = "Low leather slip-ons with no laces: a raised seam round the top of the toes, a strap across the instep with a slot cut in it, a low stacked heel. Offices, campuses, weekends, and anyone who will not bend to tie a shoe.",
    .walks = {"gentry", "learned", "townsfolk"},
    .channels = {{"main", {.label = "Leather", .color = "#5a2f1e", .kind = "leather"}}, {"sole", {.label = "Sole & heel", .color = "#231915", .kind = "leather"}}, {"strap", {.label = "Strap", .color = "#4a2516", .kind = "leather"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const B::BootSpec& s = LOAFERS();
      c.sides([&](Side side, double sgn, auto) {
        const B::Shoe sh = B::shoe(c, side, sgn, s);
        const double ft = sh.ft;
        B::upper(sh, "main");
        B::sole(sh, "sole");
        B::welt(sh, "sole", 0.002);
        B::shaft(sh, "main");
        B::collar(sh, "main", 0.003, 0.0004);
        B::heelCounter(sh, "main", -0.03, -0.05, 0.0016);
        B::seam(sh, "main", [&](double f) { return V2{sh.fz(0.108 + 0.05 * sin(PI * f)), (90 + lerp(-60, 60, f)) * DEG}; }, 0.0006, 0.0019, 16);
        if (c.torn() && sgn > 0) return;
        const double zB = 0.094 * ft;
        B::shell(sh, "strap", 0.0026, {.from = sh.foot.tOf(zB - 0.012 * ft), .to = sh.foot.tOf(zB + 0.012 * ft), .rows = 3, .cols = 10, .theta = V2{20 * DEG, 160 * DEG}, .lipStart = 0.002, .lipEnd = 0.002});
        const LaceRow row = B::footRow(sh, zB, 0.009, 0.0034);
        sweep(c.m("ink"), {row.a, row.b}, 0.0016, row.skin, {.cols = 4, .caps = true});
      });
    },
    .covers = [](Ctx& c) { return B::bootCovers(c, LOAFERS()); },
  });

  registerPart({
    .id = "slippers",
    .slot = "boots",
    .filed = filed("modern"),
    .label = "Slippers",
    .about = "Soft padded house slippers: a quilted cloth upper on a thin flat sole, a thick roll of fleece round the opening and a tuft of it on the instep. For the landing at night, the hospital ward, the old man who has not been out of doors since the autumn. A worn pair has lost its tufts.",
    .walks = {"townsfolk", "learned"},
    .channels = {{"main", {.label = "Cloth", .color = "#7a3f46"}}, {"sole", {.label = "Sole", .color = "#3a2f2a", .kind = "cloth"}}, {"fur", {.label = "Fleece", .color = "#e6dccb", .kind = "fur"}}},
    .build = [](Ctx& c) {
      const B::BootSpec& s = SLIPPERS();
      c.sides([&](Side side, double sgn, auto) {
        const B::Shoe sh = B::shoe(c, side, sgn, s);
        const double ft = sh.ft;
        B::upper(sh, "main");
        B::sole(sh, "sole");
        B::shaft(sh, "main");
        B::collar(sh, "fur", 0.0105, 0.0015);
        // the quilting: two rows sewn across the vamp and one down its middle
        for (const double z : {0.118, 0.15}) B::seam(sh, "sole", [&](double f) { return V2{sh.fz(z + 0.012 * sin(PI * f)), (90 + lerp(-62, 62, f)) * DEG}; }, 0.0005, 0.0015, 12);
        B::seam(sh, "sole", [&](double f) { return V2{sh.fz(lerp(0.1, 0.172, f)), 90 * DEG}; }, 0.0005, 0.0015, 6);
        if (c.ragged() || c.torn()) return;
        const LaceRow row = B::footRow(sh, 0.086 * ft, 0.004, 0.006);
        ball(c.m("fur"), xf(row.a.clone().lerp(row.b, 0.5).toArray(), {0, 0, 0}, {0.019 * ft, 0.014 * ft, 0.019 * ft}), row.skin, {.rows = 5, .cols = 8});
      });
    },
    .covers = [](Ctx& c) { return B::bootCovers(c, SLIPPERS()); },
  });

  registerPart({
    .id = "hightops",
    .slot = "boots",
    .filed = filed("modern"),
    .label = "High-tops",
    .channels = {
      {"main", {.label = "Upper", .color = "#b3312b"}},
      {"panel", {.label = "Panels & strap", .color = "#e8e4da", .kind = "leather"}},
      {"sole", {.label = "Sole", .color = "#ece8dd", .kind = "rubber"}},
      {"accent", {.label = "Toe, heel & stripe", .color = "#1f1f22", .kind = "rubber"}},
      {"laces", {.label = "Laces", .color = "#f0ece2"}},
      {"eyelets", {.label = "Eyelets", .color = "#a4a7ab", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const B::BootSpec& s = HIGHTOPS();
      c.sides([&](Side side, double sgn, auto) {
        const B::Shoe sh = B::shoe(c, side, sgn, s);
        const double ft = sh.ft;
        B::upper(sh, "main");
        B::sole(sh, "sole");
        B::shaft(sh, "main");
        // a thick cupsole with a stripe, a rubber toe and a heel tab
        B::toeCap(sh, "accent", 0.134);
        B::heelCounter(sh, "panel", -0.02, -0.056);
        B::rimLine(sh, "accent", 0.0006, [&](double z) { return B::soleTop(sh, z) * 0.55; }, 0.0022);
        B::lugs(sh, "sole", 40, {.len = 0.005 * ft, .depth = 0.0035, .from = 0.1, .to = 0.5, .zone = [=](double z) { return z > 0.13 * ft; }});
        // padded collar, an ankle strap closed on the outside, a panel down each side
        B::shaftBand(sh, "panel", s.top - 0.022, s.top + 0.004, 0.0006, 0.0058, {.steps = 4});
        if (!(c.torn() && sgn > 0)) {
          B::shaftBand(sh, "panel", 0.05, 0.078, 0.001, 0.0034, {.steps = 4});
          Vec3 n;
          const Vec3 p = B::onShaft(sh, sh.leg.m("ankle", -0.064), sh.ang(15 * DEG), 0.0046, &n);
          box(c.m("accent"), facing(p, n, {1, 1, 1}), {0.022, 0.02, 0.003}, skinAt(sh.leg, sh.leg.m("ankle", -0.064)));
        }
        for (const double a : {1, -1}) B::seam(sh, "panel", [&](double f) { return V2{sh.fz(lerp(0.03, 0.098, f)), (90 - a * lerp(80, 30, sqrt(f))) * DEG}; }, 0.0006, 0.0026, 7);
        const double zFront = 0.112 * ft;
        B::tongue(sh, "panel", zFront + 0.008 * ft, s.top + 0.022, 0.0135, 0.0008, 0.008);
        B::lacing(c, "laces", "eyelets", B::laceRows(sh, zFront, s.top - 0.03, 0.0165, 0.02), {.r = 0.0021, .lift = 0.0038, .bow = 0.022});
      });
    },
    .covers = [](Ctx& c) { return B::bootCovers(c, HIGHTOPS()); },
  });

  registerPart({
    .id = "wellies",
    .slot = "boots",
    .filed = filed("modern wasteland"),
    .label = "Rubber boots",
    .tags = {"tall"},
    .channels = {
      {"main", {.label = "Rubber", .color = "#3d5a38", .kind = "rubber"}},
      {"trim", {.label = "Top band & strap", .color = "#2a3d27", .kind = "rubber"}},
      {"sole", {.label = "Sole", .color = "#23241f", .kind = "rubber"}},
      {"buckle", {.label = "Buckle", .color = "#a9a595", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const B::BootSpec s = wellySpec(c);
      c.sides([&](Side side, double sgn, auto) {
        const Tube& leg = c.tube("leg", side);
        // one boot of a torn pair has been cut down to the ankle
        const bool cut = c.torn() && sgn > 0;
        const B::BootSpec sp = cut ? but(s, [](B::BootSpec& o) { o.top = 0.11, o.topFn = [](double th) { return 0.012 * sin(th * 3 + 1); }; }) : s;
        const B::Shoe sh = B::shoe(c, side, sgn, sp);
        const double ft = sh.ft;
        B::upper(sh, "main");
        B::sole(sh, "sole");
        B::lugs(sh, "sole", 22, {.len = 0.011 * ft, .depth = 0.0045, .to = 0.5});
        B::treadBars(sh, "sole");
        B::rimLine(sh, "trim", 0.0008, [&](double z) { return B::soleTop(sh, z) * 0.98; }, 0.0024);
        B::shaft(sh, "main", 0, {.cols = 14});
        B::toeCap(sh, "main", 0.13, 0.0018, 20);
        // mould seams front and back, a rib round the ankle
        for (const double a : {FRONT, BACK}) ridge(c, "main", leg, leg.m("ankle", -sp.top + 0.02), leg.m("ankle", a == FRONT ? -0.06 : -0.02), a, 0.07, [&](double, double th, double t) { return B::shaftGap(sh, th, t); }, 0.0016, 16);
        B::shaftBand(sh, "main", 0.03, 0.05, 0.0005, 0.0028, {.steps = 3});
        if (cut) return;
        B::shaftBand(sh, "trim", s.top - 0.036, s.top + 0.004, 0.0006, 0.0036, {.steps = 4});
        // the gusset at the top, drawn in by a strap
        B::buckledStrap(sh, "trim", "buckle", s.top - 0.062, 0.016, 0.0016, 12 * DEG);
      });
    },
    .covers = [](Ctx& c) { return B::bootCovers(c, but(wellySpec(c), [&](B::BootSpec& o) { if (c.torn()) o.top = 0.1; })); },
  });

  registerPart({
    .id = "heels",
    .slot = "boots",
    .filed = filed("machine europe | modern"),
    .label = "Court shoes",
    .channels = {
      {"main", {.label = "Leather", .color = "#8c1d27", .kind = "leather"}},
      {"sole", {.label = "Sole & heel", .color = "#1a1413", .kind = "leather"}},
      {"strap", {.label = "Strap", .color = "#8c1d27", .kind = "leather"}},
      {"buckle", {.label = "Button", .color = "#d8c27a", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, auto) {
        const B::Shoe sh = B::shoe(c, side, sgn, HEELS());
        const Tube& foot = sh.foot;
        const double off = HEELS().off;
        B::sole(sh, "sole");
        lowCut(sh, "main");
        // a strap over the instep, buttoned on the outside (a torn pair has lost one)
        if (c.torn() && sgn < 0) return;
        const double z0 = sh.fz(0.04);
        const double z1 = sh.fz(0.056);
        c.loft("strap", foot, {.from = z0, .to = z1, .cols = 16, .steps = 3, .theta = V2{0, PI}, .offset = [=](double k) { return off + 0.0002 + 0.0022 * pow(max(0, sin(PI * k)), 0.35); }});
        Vec3 p, n;
        foot.surf((z0 + z1) / 2, sh.ang(16 * DEG), p, n);
        B::stud(c.m("buckle"), p.clone().addScaledVector(n, off + 0.002), n, 0.0048, c.rigid(sh.footBone));
      });
    },
    .covers = lowCutCovers,
  });

  registerPart({
    .id = "flats",
    .slot = "boots",
    .filed = filed("modern"),
    .label = "Flats",
    .about = "Flat slip-on shoes cut low: a short rounded vamp over the toes, a cup round the heel, a thin sole with no heel to it and a small flat bow on the vamp. The shoe for a day on the feet, in an office, a shop or a school. A torn pair has lost a bow.",
    .walks = {"townsfolk", "learned", "gentry", "performer"},
    .channels = {{"main", {.label = "Leather", .color = "#2a2426", .kind = "leather"}}, {"sole", {.label = "Sole", .color = "#8a6f55", .kind = "leather"}}, {"trim", {.label = "Bow", .color = "#2a2426", .kind = "leather"}}},
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, auto) {
        const B::Shoe sh = B::shoe(c, side, sgn, FLATS());
        const double ft = sh.ft;
        B::sole(sh, "sole");
        lowCut(sh, "main");
        if (c.torn() && sgn > 0) return;
        // the bow: two flat loops and a knot, behind the toes on the middle of the vamp
        Vec3 p, n;
        sh.foot.surf(sh.fz(0.142), sh.ang(90 * DEG), p, n);
        const Vec3 at = p.clone().addScaledVector(n, FLATS().off + 0.003);
        const Skin& skin = c.rigid(sh.footBone);
        for (const double s : {-1, 1}) ball(c.m("trim"), xf({at.x + s * 0.011 * ft, at.y, at.z}, {0, 0, s * 0.25}, {0.0105 * ft, 0.0034, 0.0075 * ft}), skin, {.rows = 4, .cols = 8});
        ball(c.m("trim"), xf(at.toArray(), {0, 0, 0}, {0.0042 * ft, 0.0046, 0.0058 * ft}), skin, {.rows = 4, .cols = 6});
      });
    },
    .covers = lowCutCovers,
  });
}

// ---- hats -------------------------------------------------------------------------

using hair::stand;

/** A crack drawn on a hard shell: a jagged line up a meridian of the head. */
void crack(Ctx& c, const Str& channel, double theta, double t0, double t1, double off, double seed) {
  List<Vec3> pts;
  const int n = 7;
  for (int i = 0; i <= n; i++) {
    const double f = double(i) / n;
    Vec3 p, nrm;
    c.t.head.surf(lerp(t0, t1, f), theta + (i % 2 ? 0.07 : -0.05) * (0.5 + c.rand(seed + i)) * (i == 0 || i == n ? 0 : 1), p, nrm);
    pts.push_back(p.addScaledVector(nrm, off));
  }
  sweep(c.m(channel), pts, [](double f) { return 0.0016 * sin(PI * min(1, 0.15 + f)); }, c.rigid(Head), {.cols = 4, .caps = true});
}

void bringHats() {
  registerPart({
    .id = "hardhat",
    .slot = "hat",
    .filed = filed("modern scifi wasteland"),
    .label = "Hard hat",
    .channels = {
      {"main", {.label = "Shell", .color = "#f0c419", .kind = "plastic"}},
      {"band", {.label = "Harness & lamp strap", .color = "#26272b"}},
      {"lamp", {.label = "Lamp", .color = "#34373c", .kind = "plastic"}},
      {"lens", {.label = "Lamp lens", .color = "#fff4c2", .kind = "glow"}},
    },
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double t0 = H::lineOf(c) - 0.03;
      // the shell stands off the head on its harness
      const double GAP = H::gapOf(c, t0) + 0.008 * hs;
      H::dome(c, "main", t0, GAP, {}, 36, 16);
      // three ribs over the crown
      sweep(c.m("main"), H::overTop(c, t0 + 0.07, t0 + 0.07, GAP + 0.001), Girth(0.012 * hs, 0.0052 * hs), hd, {.cols = 6, .caps = true, .up = X});
      for (const double s : {1, -1}) {
        List<Vec3> pts = H::meridian(c, FRONT - s * 40 * DEG, t0 + 0.07, 0.9, GAP + 0.001, 6);
        for (const Vec3& p : H::meridian(c, BACK + s * 40 * DEG, 0.9, t0 + 0.07, GAP + 0.001, 6)) pts.push_back(p);
        sweep(c.m("main"), pts, Girth(0.008 * hs, 0.0042 * hs), hd, {.cols = 6, .caps = true, .up = X});
      }
      // a narrow brim all round that grows into a peak in front
      const Mat4 m = H::bandFrame(c, t0, GAP, {.tilt = -2});
      H::brim(c, m, {
        .channel = "main",
        .r1 = 1.13,
        .y = [](double r) { return -0.003 - 0.05 * (r - 1); },
        .n = 4,
        .warp = [](Vec3& p, double a, int) {
          const double r = hyp(p.x, p.z);
          const double rr = r + max(0, r - 0.985) * 1.9 * pow(max(0, sin(a)), 2);
          p.x = cos(a) * rr;
          p.z = sin(a) * rr;
        },
        .sweat = "band",
      });
      // a lamp on an elastic strap
      H::hoop(c, "band", t0 + 0.04, t0 + 0.085, GAP + 0.0004, 0.0016, 36);
      const Pt at = onHead(c, t0 + 0.07, FRONT, 0);
      const Vec3 dir = at.n.clone().setY(at.n.y * 0.3).normalize();
      const Vec3 base = at.p.clone().addScaledVector(at.n, GAP + 0.001);
      const double r = 0.021 * hs;
      lathe(c.m("lamp"), {{0.7, 0}, {1, 0.1}, {1.12, 0.75}, {1.2, 1}, {0.95, 1}, {0.9, 0.8}, {0, 0.8}}, stand(base, dir, {r, 0.026 * hs, r}), hd, {.cols = 12});
      ball(c.m(c.torn() ? "band" : "lens"), stand(base.clone().addScaledVector(dir, 0.0195 * hs), dir, {r * 0.9, 0.004 * hs, r * 0.9}), hd, {.rows = 4, .cols = 12});
      // a shell that has taken a knock is cracked from the edge up
      if (c.ragged()) crack(c, "band", FRONT - 1.0 - c.rand(3) * 0.6, t0 + 0.01, t0 + 0.2, GAP + 0.0006, 20);
      if (c.torn()) crack(c, "band", BACK + 0.5 + c.rand(4) * 0.5, t0 + 0.01, t0 + 0.24, GAP + 0.0006, 30);
    },
  });

  registerPart({
    .id = "combat",
    .slot = "hat",
    .filed = filed("modern"),
    .label = "Combat helmet",
    .channels = {
      {"main", {.label = "Cover", .color = "#5d6547"}},
      {"shell", {.label = "Rim, rails & mount", .color = "#2a2d27", .kind = "plastic"}},
      {"patch", {.label = "Loop panels", .color = "#4a513a", .kind = "felt"}},
      {"strap", {.label = "Chin strap", .color = "#3a3c32"}},
      {"buckle", {.label = "Buckles", .color = "#1c1d1b", .kind = "plastic"}},
    },
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const Tube& head = c.t.head;
      const double tF = min(H::lineOf(c) - 0.035, 0.69);
      const double tE = head.m("ears") + 0.125;
      const double tB = head.m("ears") - 0.02;
      const double GAP = H::gapOf(c, tE) + 0.009 * hs;
      // high cut: clear of the ears, low over the nape
      const Line line = [edge = anim::curve({{0, tF}, {50, tF}, {66, tE}, {112, tE}, {136, tB}, {180, tB}})](double th) { return edge(fromFront(th)); };
      c.loft("main", "head", {.from = line, .to = 1, .rows = 16, .cols = 40, .offset = GAP, .lipStart = 0.008});
      c.loft("shell", "head", {.from = [=](double th) { return line(th) - 0.008; }, .to = [=](double th) { return line(th) + 0.022; }, .cols = 40, .steps = 3, .offset = [=](double k) { return GAP + 0.0006 + 0.0022 * sqrt(max(0, sin(PI * k))); }});
      // seams of the cover
      for (const double th : {FRONT - 0.6, FRONT + 0.6, BACK - 0.7, BACK + 0.7}) sweep(c.m("main"), H::meridian(c, th, line(th) + 0.03, 0.97, GAP + 0.0003, 8), Girth(0.001 * hs, 0.0024 * hs), hd, {.cols = 4, .up = Y});
      // loop panels on the top and the back, a mount plate on the brow
      c.loft("patch", "head", {.from = 0.86, .to = 0.985, .cols = 6, .steps = 3, .theta = V2{FRONT - 0.5, FRONT + 0.5}, .offset = [=](double k, double th) { return GAP - 0.002 + 0.0036 * pow(max(0, sin(PI * k) * sin((PI * (th - FRONT + 0.5)) / 1.0)), 0.3); }});
      c.loft("patch", "head", {.from = tB + 0.1, .to = tB + 0.26, .cols = 6, .steps = 3, .theta = V2{BACK - 0.42, BACK + 0.42}, .offset = [=](double k, double th) { return GAP - 0.002 + 0.0036 * pow(max(0, sin(PI * k) * sin((PI * (th - BACK + 0.42)) / 0.84)), 0.3); }});
      const Pt fr = onHead(c, tF + 0.07, FRONT, 0);
      box(c.m("shell"), stand(fr.p.clone().addScaledVector(fr.n, GAP + 0.003), fr.n, {1, 1, 1}, Y), {0.04 * hs, 0.008 * hs, 0.034 * hs}, hd);
      box(c.m("buckle"), stand(fr.p.clone().addScaledVector(fr.n, GAP + 0.008), fr.n, {1, 1, 1}, Y), {0.022 * hs, 0.006 * hs, 0.018 * hs}, hd);
      // accessory rails along each side (a torn helmet has lost one)
      for (const double sgn : {1, -1}) {
        if (c.torn() && sgn > 0) continue;
        const double th = sgn > 0 ? 0 : PI;
        const Pt a = onHead(c, tE + 0.055, th + sgn * 0.5, 0);
        const Pt b = onHead(c, tE + 0.075, th - sgn * 0.62, 0);
        const List<Vec3> pts{a.p.clone().addScaledVector(a.n, GAP + 0.003), onHead(c, tE + 0.06, th, 0).p.addScaledVector(X, sgn * (GAP + 0.003)), b.p.clone().addScaledVector(b.n, GAP + 0.003)};
        sweep(c.m("shell"), pts, Girth(0.011 * hs, 0.0042 * hs), hd, {.cols = 6, .caps = true, .up = Y});
        for (const Vec3& q : pts) ball(c.m("buckle"), xf({q.x + sgn * 0.0035, q.y, q.z}, {0, 0, 0}, {0.003, 0.0045 * hs, 0.0045 * hs}), hd, {.rows = 3, .cols = 6});
      }
      // chin strap: down from the rim either side of each ear to a cup under the chin
      const Girth webbing(0.0016, 0.0058 * hs);
      const Pt cup = onHead(c, 0.035, FRONT, 0);
      const Vec3 cupP = cup.p.clone().addScaledVector(cup.n, 0.006);
      for (const double sgn : {1, -1}) {
        const double th = sgn > 0 ? 0 : PI;
        // an unbuckled strap hangs from its own side
        const bool loose = c.ragged() && sgn < 0;
        const Pt j = onHead(c, head.m("mouth") + 0.06, th + sgn * 0.42, 0);
        const Vec3 jp = j.p.clone().addScaledVector(j.n, 0.006);
        for (const auto& [dt, dth] : {V2{tE + 0.01, 0.62}, V2{tE + 0.005, -0.5}}) {
          const Pt top = onHead(c, dt, th + sgn * dth, 0);
          sweep(c.m("strap"), {top.p.clone().addScaledVector(top.n, GAP - 0.004), top.p.clone().addScaledVector(top.n, 0.006).lerp(jp, 0.45), jp}, webbing, hd, {.cols = 6, .caps = true, .up = X});
        }
        ball(c.m("buckle"), stand(jp, j.n, {0.008 * hs, 0.004, 0.008 * hs}), hd, {.rows = 3, .cols = 6});
        if (loose) {
          sweep(c.m("strap"), {jp, jp.clone().add(Vec3(sgn * 0.004, -0.03 * hs, 0.004)), jp.clone().add(Vec3(sgn * 0.006, -0.06 * hs, 0.002))}, webbing, hd, {.cols = 6, .caps = true, .up = X});
          continue;
        }
        const Pt mid = onHead(c, 0.1, th + sgn * 0.75, 0);
        sweep(c.m("strap"), {jp, mid.p.clone().addScaledVector(mid.n, 0.0055), cupP}, webbing, hd, {.cols = 6, .caps = true, .up = X});
      }
      if (!c.ragged()) ball(c.m("strap"), stand(cupP, cup.n, {0.02 * hs, 0.004, 0.014 * hs}), hd, {.rows = 4, .cols = 8});
    },
  });

  registerPart({
    .id = "fedora",
    .slot = "hat",
    .filed = filed("machine europe | modern"),
    .label = "Fedora",
    .channels = {{"main", {.label = "Felt", .color = "#4a4640", .kind = "felt"}}, {"band", {.label = "Ribbon", .color = "#1d1b1a"}}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double GAP = H::gapOf(c, H::lineOf(c));
      const Mat4 m = H::bandFrame(c, H::lineOf(c), GAP, {.tilt = -6});
      const double limp = c.ragged() ? 1 : 0;
      // snap brim: down in front, up behind
      H::brim(c, m, {
        .r1 = 1.46,
        .y = [](double) { return 0.002; },
        .n = 7,
        .warp = [&](Vec3& p, double a, int) {
          const double r = hyp(p.x, p.z);
          const double k = clamp((r - 1) / 0.46, 0, 1);
          p.y += k * k * (0.03 * max(0, -sin(a)) - 0.03 * max(0, sin(a)) + 0.012 * abs(cos(a))) + limp * 0.012 * k * sin(a * 5 + 1);
        },
        .sweat = "band",
      });
      // a pinched crown, creased down the middle; a knocked-about one is dented on one side
      const double T = 0.118;
      lathe(c.m("main"), {{1.025, 0.004}, {1.0, 0.04}, {0.97, 0.08}, {0.9, 0.106}, {0.76, T}, {0.6, T + 0.003}, {0.4, T}, {0.2, T - 0.003}, {0, T - 0.005}}, m, hd, {
        .cols = 40,
        .warp = [&](Vec3& p, double a, int) {
          const double k = clamp(p.y / T, 0, 1);
          const double front = smoothstep(-0.2, 1, sin(a));
          p.x *= 1 - 0.24 * k * k * front;
          const double side = exp(-pow((abs(cos(a)) - 0.6) / 0.3, 2)) * smoothstep(0, 1, sin(a));
          const double pinch = 1 - 0.13 * side * sin(PI * clamp((p.y - 0.04) / 0.09, 0, 1));
          p.x *= pinch;
          p.z *= pinch;
          const double top = smoothstep(0.8, 1, k);
          p.y -= top * (0.022 * exp(-pow(p.x / 0.22, 2)) + 0.014 * smoothstep(0.3, -0.9, p.z));
          if (c.torn()) p.y -= 0.022 * top * smoothstep(0, 0.6, p.x);
        },
      });
      // a wide ribbon with a flat bow on the left
      lathe(c.m("band"), {{1.03, 0.005}, {1.042, 0.007}, {1.032, 0.04}, {1.012, 0.041}}, m, hd, {.cols = 36});
      if (!c.torn()) {
        const Vec3 b = Vec3(1.05, 0.022, 0.1).applyMatrix4(m);
        box(c.m("band"), Mat4().makeRotationY(84 * DEG).setPosition(b), {0.03 * hs, 0.026 * hs, 0.005 * hs}, hd);
        box(c.m("band"), Mat4().makeRotationY(84 * DEG).setPosition(b.clone().add(Vec3(0.002, 0, 0))), {0.008 * hs, 0.03 * hs, 0.006 * hs}, hd);
      }
    },
  });

  registerPart({
    .id = "pillbox",
    .slot = "hat",
    .filed = filed("modern"),
    .label = "Pillbox hat",
    .about = "A small stiff round hat with a flat top, worn level and a little forward: a band of a second colour round its foot, a metal badge at the front. Cabin crew, a bellhop, an usher, a smart woman of sixty years ago (the crown crushed in at one side when torn).",
    .walks = {"townsfolk", "gentry", "performer"},
    .channels = {{"main", {.label = "Felt", .color = "#27344f", .kind = "felt"}}, {"trim", {.label = "Band", .color = "#b8323a", .kind = "cloth"}}, {"badge", {.label = "Badge", .color = "#c9a44a", .kind = "metal"}}},
    .hat = HatDef{.line = 0.86, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const Vec3 f0 = onHead(c, 0.86, FRONT, 0).p, b0 = onHead(c, 0.86, BACK, 0).p, top = onHead(c, 1, FRONT, 0).p;
      const Mat4 at = Mat4().makeTranslation((f0.x + b0.x) / 2, top.y - 0.038 * hs, (f0.z + b0.z) / 2 + 0.008 * hs).multiply(Mat4().makeRotationX(5 * DEG));
      const double R = 0.079 * hs, tall = 0.062 * hs;
      LatheOpts crown{.cols = 22};
      if (c.torn()) crown.warp = [&](Vec3& q, double, int) { if (q.y > tall * 0.5 && q.x > 0.02 * hs) q.y -= 0.022 * hs; };
      lathe(c.m("main"), {{R - 0.006 * hs, -0.004 * hs}, {R, 0}, {R * 0.985, tall - 0.004 * hs}, {R * 0.95, tall}, {R * 0.5, tall + 0.003 * hs}, {0, tall + 0.0035 * hs}}, at, hd, crown);
      lathe(c.m("trim"), {{R, 0.001 * hs}, {R + 0.0022 * hs, 0.003 * hs}, {R + 0.002 * hs, 0.019 * hs}, {R * 0.995, 0.021 * hs}}, at, hd, {.cols = 22});
      // the stitched edge of the top, and the badge
      if (!c.torn()) lathe(c.m("trim"), {{R * 0.955, tall - 0.003 * hs}, {R * 0.972, tall + 0.0015 * hs}, {R * 0.93, tall + 0.003 * hs}}, at, hd, {.cols = 22});
      if (!c.ragged()) ball(c.m("badge"), at.clone().multiply(Mat4().makeTranslation(0, tall * 0.62, R * 0.985)).multiply(Mat4().makeScale(0.013 * hs, 0.01 * hs, 0.004 * hs)), hd, {.rows = 4, .cols = 8});
    },
  });

  registerPart({
    .id = "ushanka",
    .slot = "hat",
    .filed = filed("medieval-machine steppe | modern wasteland"),
    .label = "Fur hat",
    .channels = {{"main", {.label = "Crown", .color = "#4b4035", .kind = "leather"}}, {"fur", {.label = "Fur", .color = "#8a6a45", .kind = "fur"}}, {"cord", {.label = "Ties", .color = "#2a2019"}}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const Tube& head = c.t.head;
      const double t0 = H::lineOf(c) - 0.05;
      const double GAP = H::gapOf(c, t0) + 0.003;
      H::dome(c, "main", t0 + 0.02, [=](double, double, double t) { return GAP + 0.004 * hs * smoothstep(t0, t0 + 0.2, t); }, {}, 32, 14);
      for (const double th : {FRONT, FRONT + TAU / 4, BACK, BACK + TAU / 4}) sweep(c.m("main"), H::meridian(c, th, t0 + 0.12, 0.99, GAP + 0.0042 * hs, 7), Girth(0.0012 * hs, 0.003 * hs), hd, {.cols = 4, .up = th == FRONT || th == BACK ? Z : Y});
      const auto roll = [](double k) { return sqrt(max(0, sin(PI * k))); };
      // the front flap is always turned up
      if (c.ragged()) c.loft("fur", "head", {.from = t0 - 0.02, .to = t0 + 0.12, .cols = 14, .steps = 5, .theta = V2{FRONT - 1.0, FRONT + 1.0}, .offset = [=](double k) { return GAP + 0.003 + 0.015 * hs * roll(k); }});
      // ear flaps: tied up over the crown, or let down once the weather (or the hat) has turned
      const bool down = c.ragged();
      const Vec3 top = onHead(c, 1, 0, 0).p.add(Vec3(0, GAP + 0.006 * hs, 0));
      if (!down) {
        c.loft("fur", "head", {.from = t0 - 0.03, .to = [=](double th) { return t0 + 0.12 + 0.05 * smoothstep(40, 75, fromFront(th)) * (1 - 0.3 * smoothstep(120, 170, fromFront(th))); }, .cols = 40, .steps = 6, .offset = [=](double k) { return GAP + 0.003 + 0.016 * hs * roll(k); }});
        for (const double th : {0.0, PI}) {
          List<Vec3> pts = H::meridian(c, th, t0 + 0.165, 0.97, GAP + 0.006 * hs, 6);
          pts.push_back(top);
          sweep(c.m("cord"), pts, 0.0022 * hs, hd, {.cols = 5});
        }
        for (const double s : {1, -1}) ball(c.m("cord"), stand(top.clone().add(Vec3(0, 0.002, s * 0.011 * hs)), Y, {0.006 * hs, 0.004 * hs, 0.011 * hs}), hd, {.rows = 4, .cols = 8});
      } else {
        c.loft("fur", "head", {.from = t0 - 0.03, .to = t0 + 0.1, .cols = 12, .steps = 5, .theta = V2{BACK - 0.75, BACK + 0.75}, .offset = [=](double k) { return GAP + 0.002 + 0.014 * hs * roll(k); }});
        const double low = head.m("mouth") + 0.03;
        for (const double sgn : {1, -1}) {
          const double th = sgn > 0 ? 0 : PI;
          // a torn hat has lost a flap
          if (c.torn() && sgn < 0) continue;
          c.loft("fur", "head", {.from = low, .to = t0 + 0.05, .cols = 10, .steps = 8, .theta = V2{th - 0.8, th + 0.8}, .offset = [=](double k, double a) { return GAP + (0.014 + 0.006 * near(a, th, 0.8)) * hs * min(1, 0.4 + roll(min(1, k * 1.2))); }, .lipStart = 0.006});
          const Pt e = onHead(c, low, th + sgn * 0.2, 0);
          const Vec3 p0 = e.p.clone().addScaledVector(e.n, GAP + 0.012 * hs);
          sweep(c.m("cord"), {p0, p0.clone().add(Vec3(sgn * 0.002, -0.03 * hs, 0.004)), p0.clone().add(Vec3(-sgn * 0.004, -0.065 * hs, 0.006))}, 0.0022 * hs, hd, {.cols = 5, .caps = true});
        }
      }
    },
  });

  registerPart({
    .id = "bucket",
    .slot = "hat",
    .filed = filed("modern wasteland"),
    .label = "Bucket hat",
    .channels = {{"main", {.label = "Cloth", .color = "#7c8a5e"}}, {"band", {.label = "Sweatband", .color = "#2f3326"}}, {"stitch", {.label = "Stitching", .color = "#c9c9a8"}}, {"eyelets", {.label = "Eyelets", .color = "#b5b09a", .kind = "metal"}}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double t0 = H::lineOf(c) - 0.025;
      const double GAP = H::gapOf(c, t0);
      const Mat4 m = H::bandFrame(c, t0, GAP, {.tilt = -3});
      const double limp = c.ragged() ? 1 : 0;
      const auto yAt = [](double r) { return -0.004 - 0.085 * (r - 1) - 0.03 * (r - 1) * (r - 1); };
      const Warp wave = [=](Vec3& p, double a, int) {
        const double r = hyp(p.x, p.z);
        p.y += clamp((r - 1) / 0.5, 0, 1) * (0.008 * sin(a * 3 + 0.6) + limp * 0.016 * sin(a * 5 + 2));
      };
      H::brim(c, m, {.r1 = 1.5, .y = yAt, .n = 5, .warp = wave, .sweat = "band"});
      for (const double r : {1.14, 1.26, 1.38, 1.48}) lathe(c.m("stitch"), {{r + 0.009, yAt(r + 0.009) + 0.0012}, {r - 0.009, yAt(r - 0.009) + 0.0012}}, m, hd, {.cols = 36, .warp = wave});
      // a soft flat-topped crown
      const double T = 0.09;
      lathe(c.m("main"), {{1.02, -0.004}, {1.0, 0.035}, {0.955, 0.064}, {0.84, 0.082}, {0.55, T}, {0, T + 0.002}}, m, hd, {.cols = 36, .warp = [&](Vec3& p, double a, int) { p.y -= 0.008 * smoothstep(0.7, 1, p.y / T) * (1 + sin(a * 2 + 1)) * (1 + limp); }});
      lathe(c.m("stitch"), {{0.86, 0.0815}, {0.83, 0.0845}}, m, hd, {.cols = 36, .warp = [&](Vec3& p, double a, int) { p.y -= 0.008 * 0.6 * (1 + sin(a * 2 + 1)) * (1 + limp) - 0.0016; }});
      for (const double sgn : {1, -1})
        for (const double dz : {-0.16, 0.16}) {
          const Vec3 q = Vec3(sgn * 0.975, 0.045, dz).applyMatrix4(m);
          lathe(c.m("eyelets"), {{0.45, 0}, {1, 0}, {0.85, 0.5}, {0.45, 0.35}}, stand(q, Vec3(sgn, 0.25, 0), {0.0048 * hs, 0.0022 * hs, 0.0048 * hs}), hd, {.cols = 8});
        }
    },
  });

  registerPart({
    .id = "headphones",
    .slot = "hat",
    .filed = filed("modern"),
    .label = "Headphones",
    .channels = {
      {"main", {.label = "Cups", .color = "#d9502e", .kind = "plastic"}},
      {"band", {.label = "Headband & yokes", .color = "#232427", .kind = "plastic"}},
      {"pad", {.label = "Cushions", .color = "#141416", .kind = "leather"}},
      {"metal", {.label = "Sliders", .color = "#aeb2b6", .kind = "metal"}},
    },
    .hat = HatDef{.hair = "keep"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Tube& head = c.t.head;
      const Skin& hd = c.rigid(Head);
      const double tE = head.m("ears");
      const Vec3 ear = body::faceInfo(c).earL;
      const double out = max(0.017 * hs, hairOffsetAt(c, tE + 0.03, 0) + 0.006);
      const auto onHair = [&](double t, double th) { return hairOffsetAt(c, t, th) + 0.004 * hs; };
      for (const double sgn : {1, -1}) {
        const double th = sgn > 0 ? 0 : PI;
        const Vec3 cupAt(sgn * (abs(ear.x) + out), ear.y - 0.004 * hs, ear.z + 0.004 * hs);
        const Vec3 axis(sgn, 0, 0);
        const double r = 0.04 * hs;
        // cushion against the head, shell outside it
        lathe(c.m("pad"), {{0.55, -0.55}, {0.98, -0.5}, {1.04, -0.1}, {0.9, 0.05}, {0.55, 0.05}}, stand(cupAt, axis, {r, 0.02 * hs, r * 1.12}), hd, {.cols = 14});
        // a cup that has been dropped once too often has lost its cap
        const bool open = c.torn() && sgn < 0;
        const Mat4 cup = stand(cupAt, axis, {r, 0.022 * hs, r * 1.12});
        lathe(c.m("main"), open ? List<V2>{{0.96, 0}, {1, 0.3}, {0.9, 0.5}, {0.5, 0.42}, {0, 0.4}} : List<V2>{{0.96, 0}, {1, 0.3}, {0.94, 0.8}, {0.7, 1.05}, {0, 1.12}}, cup, hd, {.cols = 14});
        if (!open) lathe(c.m("band"), {{0.5, 1.07}, {0.42, 1.2}, {0, 1.22}}, cup, hd, {.cols = 12});
        else ball(c.m("metal"), stand(cupAt.clone().addScaledVector(axis, 0.009 * hs), axis, {r * 0.5, 0.003, r * 0.5}), hd, {.rows = 3, .cols = 10});
        // the band comes down to a yoke that holds the cup front and back
        List<Vec3> pts;
        for (int i = 0; i <= 9; i++) {
          const double t = lerp(tE + 0.26, 1, i / 9.0);
          const Pt o = onHead(c, t, th, 0);
          pts.push_back(o.p.clone().addScaledVector(o.n, onHair(t, th)));
        }
        const Vec3 yokeTop(cupAt.x + sgn * 0.012 * hs, cupAt.y + r * 1.3, cupAt.z);
        sweep(c.m("metal"), {yokeTop, pts[0].clone().lerp(yokeTop, 0.35), pts[0]}, Girth(0.005 * hs, 0.0018 * hs), hd, {.cols = 6, .caps = true, .up = Z});
        sweep(c.m("band"), pts, [&](double f) { return Girth((0.0105 + 0.004 * f) * hs, (0.003 + 0.0025 * f) * hs); }, hd, {.cols = 8, .caps = true, .up = Z});
        List<Vec3> fork;
        for (int i = 0; i <= 8; i++) {
          const double a = lerp(-100, 100, i / 8.0) * DEG;
          fork.push_back(Vec3(cupAt.x + sgn * 0.013 * hs, cupAt.y + cos(a) * r * 1.22, cupAt.z + sin(a) * r * 1.3));
        }
        sweep(c.m("band"), fork, Girth(0.0045 * hs, 0.003 * hs), hd, {.cols = 6, .caps = true, .up = X});
      }
      // padding under the top of the band
      List<Vec3> padPts;
      for (int i = 0; i <= 10; i++) {
        const double s = i / 10.0;
        const double t = s < 0.5 ? lerp(0.88, 1, s * 2) : lerp(1, 0.88, s * 2 - 1);
        const double th = s < 0.5 ? 0 : PI;
        const Pt o = onHead(c, t, th, 0);
        padPts.push_back(o.p.clone().addScaledVector(o.n, onHair(t, th) - 0.0025 * hs));
      }
      sweep(c.m("pad"), padPts, Girth(0.0125 * hs, 0.004 * hs), hd, {.cols = 8, .caps = true, .up = Z});
    },
  });

  registerPart({
    .id = "bandana",
    .slot = "hat",
    .filed = filed("sail-modern wasteland"),
    .label = "Head scarf",
    .channels = {{"main", {.label = "Cloth", .color = "#a3262c"}}, {"trim", {.label = "Border", .color = "#efe9da"}}},
    .hat = HatDef{.hair = "tuck", .low = 0.42},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const Tube& head = c.t.head;
      const double tF = min(H::lineOf(c) - 0.06, 0.66);
      const double tS = head.m("ears") + 0.13;
      const double tB = head.m("ears") + 0.02;
      const double GAP = max(0.004, H::gapOf(c, tS) - 0.002);
      // tied low over the brow, above the ears, knotted at the nape
      const Line line = [edge = anim::curve({{0, tF}, {40, tF - 0.005}, {80, tS}, {110, tS}, {150, tB + 0.03}, {180, tB}})](double th) { return edge(fromFront(th)); };
      // (over the hair at the nape, which is thicker there than under the crown; the border goes up and down with the folds)
      const Ease cloth = [=, &c](double th, double t) { return max(GAP, max(max(overHair(c, t, th), hairOffsetAt(c, t, th)), hairOffsetAt(c, t - 0.03, th)) + 0.003 * hs) + 0.0015 * hs * sin(th * 9 + t * 30) * smoothstep(0.75, 0.55, t); };
      c.loft("main", "head", {.from = line, .to = 1, .rows = 18, .cols = 60, .offset = along(cloth), .lipStart = 0.005});
      c.loft("trim", "head", {.from = [=](double th) { return line(th) + 0.012; }, .to = [=](double th) { return line(th) + 0.034; }, .cols = 60, .steps = 2, .offset = along(cloth, 0.0012)});
      // the knot and its two tails; a ragged one has frayed down to stubs
      const double tk = tB + 0.03;
      const Pt tied = onHead(c, tk, BACK, 0);
      const Vec3 kp = tied.p.clone().addScaledVector(tied.n, cloth(BACK, tk) + 0.005 * hs);
      ball(c.m("main"), stand(kp, tied.n, {0.014 * hs, 0.011 * hs, 0.013 * hs}), hd, {.rows = 6, .cols = 10});
      const double len = c.torn() ? 0.3 : c.ragged() ? 0.6 : 1;
      for (const double sgn : {1, -1}) {
        List<Vec3> pts{kp};
        for (const double f : {0.15, 0.4, 0.7, 1.0}) pts.push_back(kp.clone().add(Vec3(sgn * (0.008 + 0.03 * f) * hs, -(0.014 + 0.085 * f) * f * hs * len, -(0.004 + 0.014 * f) * hs)));
        sweep(c.m("main"), pts, [&](double f) { return Girth(0.0016 * hs, (0.006 + 0.013 * f) * hs); }, hd, {.cols = 6, .caps = true, .up = Z});
        List<Vec3> ends;
        for (size_t i = 3; i < pts.size(); i++) ends.push_back(pts[i].clone().add(Vec3(0, 0, -0.0012)));
        sweep(c.m("trim"), ends, [&](double f) { return Girth(0.0012 * hs, (0.012 + 0.006 * f) * hs); }, hd, {.cols = 6, .caps = true, .up = Z});
      }
    },
  });

  registerPart({
    .id = "motorcycle",
    .slot = "hat",
    .filed = filed("modern"),
    .label = "Full-face helmet",
    .tags = {"closed", "sealed"},
    .channels = {
      {"main", {.label = "Shell", .color = "#c2312b", .kind = "plastic"}},
      {"stripe", {.label = "Stripe", .color = "#f1eee5", .kind = "plastic"}},
      {"visor", {.label = "Visor", .color = "#1b2530", .kind = "glass"}},
      {"trim", {.label = "Seals & vents", .color = "#17181a", .kind = "rubber"}},
    },
    .hat = HatDef{.hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const Tube& head = c.t.head;
      const double tLow = 0.065;
      const double p0 = head.m("eyes") - 0.1;
      const double p1 = head.m("brow") + 0.07;
      const double A = 72;
      // the shell is an egg round the whole head, not a skin over it: find how far out it lies from each point of the skull
      const Vec3 top = onHead(c, 1, 0, 0).p;
      const Vec3 chin = onHead(c, 0, 0, 0).p;
      const Vec3 fr = onHead(c, head.m("brow"), FRONT, 0).p;
      const Vec3 bk = onHead(c, head.m("brow"), BACK, 0).p;
      const Vec3 lf = onHead(c, head.m("ears") + 0.1, 0, 0).p;
      const Vec3 ctr(0, (top.y + chin.y) / 2 + 0.004 * hs, (fr.z + bk.z) / 2 + 0.004 * hs);
      const Vec3 R(abs(lf.x) + 0.034 * hs, (top.y - chin.y) / 2 + 0.03 * hs, (fr.z - bk.z) / 2 + 0.036 * hs);
      const Ease egg = [=, head = &c.t.head](double th, double t) {
        Vec3 p, n;
        head->surf(t, th, p, n);
        const double px = (p.x - ctr.x) / R.x, py = (p.y - ctr.y) / R.y, pz = (p.z - ctr.z) / R.z;
        const double nx = n.x / R.x, ny = n.y / R.y, nz = n.z / R.z;
        const double qa = nx * nx + ny * ny + nz * nz, qb = 2 * (px * nx + py * ny + pz * nz), qc = px * px + py * py + pz * pz - 1;
        const double disc = qb * qb - 4 * qa * qc;
        return clamp(disc > 0 ? (-qb + sqrt(disc)) / (2 * qa) : 0, 0.012 * hs, 0.07 * hs);
      };
      const Line line = [port = anim::curve({{0, p1}, {A - 10, p1 - 0.01}, {A, (p0 + p1) / 2}, {A + 0.01, tLow}, {180, tLow}})](double th) { return port(fromFront(th)); };
      c.loft("main", "head", {.from = line, .to = 1, .rows = 22, .cols = 48, .offset = along(egg)});
      const V2 arc{FRONT - (A + 2) * DEG, FRONT + (A + 2) * DEG};
      c.loft("main", "head", {.from = tLow, .to = p0, .cols = 18, .steps = 7, .theta = arc, .offset = along(egg, 0.0006)});
      // padded roll round the neck opening
      c.loft("trim", "head", {.from = tLow - 0.035, .to = tLow + 0.012, .cols = 32, .steps = 4, .offset = [=](double k, double th, double t) { return egg(th, t) - 0.012 * hs * (1 - k) + 0.003 * sin(PI * k); }});
      // the visor, on a pivot each side; a seal round the port
      const V2 wide{FRONT - (A + 5) * DEG, FRONT + (A + 5) * DEG};
      if (!c.torn()) c.loft("visor", "head", {.from = p0 - 0.012, .to = p1 + 0.014, .cols = 20, .steps = 8, .theta = wide, .offset = along(egg, 0.0022)});
      else {
        // smashed: a shard is left in the top of the port
        c.loft("visor", "head", {.from = [=](double th) { return p1 - 0.03 - 0.07 * abs(sin(th * 7)) * near(th, FRONT + 0.5, 0.9); }, .to = p1 + 0.014, .rows = 3, .cols = 20, .theta = wide, .offset = along(egg, 0.0022)});
      }
      for (const auto& [a, b] : {V2{p0 - 0.016, p0 + 0.004}, V2{p1 - 0.004, p1 + 0.016}}) c.loft("trim", "head", {.from = a, .to = b, .cols = 18, .steps = 2, .theta = arc, .offset = along(egg, 0.0012)});
      for (const double sgn : {1, -1}) {
        const double th = FRONT - sgn * (A + 4) * DEG;
        const double tm = (p0 + p1) / 2;
        const Pt o = onHead(c, tm, th, 0);
        ball(c.m("trim"), stand(o.p.clone().addScaledVector(o.n, egg(th, tm) + 0.002), o.n, {0.016 * hs, 0.006 * hs, 0.016 * hs}), hd, {.rows = 4, .cols = 10});
      }
      // a stripe over the top from the brow to the nape
      List<Vec3> pts;
      const int n = 26;
      for (int i = 0; i <= n; i++) {
        const double f = double(i) / n;
        const bool fwd = f < 0.4;
        const double t = fwd ? lerp(p1 + 0.03, 1, f / 0.4) : lerp(1, tLow + 0.03, (f - 0.4) / 0.6);
        const double th = fwd ? FRONT : BACK;
        const Pt o = onHead(c, t, th, 0);
        pts.push_back(o.p.clone().addScaledVector(o.n, egg(th, t) + 0.0012 * hs));
      }
      sweep(c.m("stripe"), pts, Girth(0.017 * hs, 0.0022 * hs), hd, {.cols = 6, .caps = true, .up = X});
      // breath vents in the chin bar
      for (const double s : {-1, 0, 1}) c.loft("trim", "head", {.from = tLow + 0.07, .to = tLow + 0.15, .cols = 2, .steps = 2, .theta = V2{FRONT + s * 0.2 - 0.05, FRONT + s * 0.2 + 0.05}, .offset = along(egg, 0.0018)});
      if (c.ragged()) crack(c, "trim", FRONT - 1.7, 0.3, 0.72, egg(FRONT - 1.7, 0.5) + 0.001, 40);
    },
  });
}

}  // namespace

// ---- masks ------------------------------------------------------------------------

Ease noseClear(Ctx& c) {
  const Tube& head = c.t.head;
  const double tn = head.m("nose");
  Vec3 p, n;
  head.surf(tn, FRONT, p, n);
  const double out = max(0, body::faceInfo(c).nose.z - p.z);
  // (as far up as it is thick there: a hooked one stands out most half way up; and the lips under it)
  const double up = 0.05 * max(0, c.rig.params.noseBridge);
  return [=, &c](double th, double t) {
    return max(
      out * exp(-pow((th - FRONT) / 0.36, 2)) * (t < tn ? smoothstep(tn - 0.14, tn - 0.005, t) : 1 - smoothstep(tn + 0.03 + up, tn + 0.17 + up, t)),
      lipsAt(c, c.t.head.sOf(t), (th - FRONT) * 0.07 * c.d.hs));
  };
}

namespace {

/** The brow ridge and the rims of the eye sockets stand proud of the head's own surface too. */
Ease browClear(Ctx& c, double amount = 0.0055) {
  const Tube& head = c.t.head;
  const double t0 = head.m("eyes") - 0.08;
  const double t1 = head.m("brow") + 0.03;
  return [=, hs = c.d.hs](double th, double t) { return amount * hs * near(th, FRONT, 1.45) * smoothstep(t0, t0 + 0.06, t) * (1 - smoothstep(t1, t1 + 0.08, t)); };
}

/** An angle on the head given as degrees round from the front: sgn +1 is the character's left. */
double sideTh(double sgn, double deg) { return FRONT - sgn * deg * DEG; }

/** A flat strap round the head, lying on the hair. Keys are (t, theta). */
void headStrap(Ctx& c, const Str& channel, const List<V2>& keys, double halfW, double lift = 0.002, double thick = 0.0024) {
  const double hs = c.d.hs;
  List<Pt> pts;
  for (const auto& [t0, th] : back::smooth(keys, 5)) {
    const double t = clamp(t0, 0.02, 1);
    const Pt o = onHead(c, t, th, 0);
    pts.push_back({o.p.clone().addScaledVector(o.n, hairOffsetAt(c, t, th) + lift * hs), o.n});
  }
  ribbon(c.m(channel), pts, halfW * hs, thick * hs, c.rigid(Head));
}

/** A strap over the top of the head, from the brow to the back. */
void crownStrap(Ctx& c, const Str& channel, double tFront, double tBack, double halfW, double lift = 0.002) {
  // drawn tight, it presses the hair down: most of all on the top, where the locks stand up
  const double hs = c.d.hs;
  const int n = 12;
  List<Pt> pts;
  for (int i = 0; i <= 2 * n; i++) {
    const bool behind = i > n;
    const double k = behind ? double(i - n) / n : double(i) / n, t = behind ? lerp(1, tBack, k) : lerp(tFront, 1, k), th = behind ? BACK : FRONT;
    const double hair = overHair(c, t, th, 0.2), top = smoothstep(0.7, 0.95, t);
    const Pt o = onHead(c, min(t, 0.999), th, 0);
    pts.push_back({o.p.clone().addScaledVector(o.n, min(hair, lerp(hair, 0.007 * hs, 0.75 * top)) + lift * hs), o.n});
  }
  // (over the very top it runs in one curve, whatever the crown does under it)
  for (int k = 0; k < 2; k++) for (size_t i = 1; i < pts.size() - 1; i++) pts[i].p.multiplyScalar(0.5).addScaledVector(pts[i - 1].p, 0.25).addScaledVector(pts[i + 1].p, 0.25);
  ribbon(c.m(channel), pts, halfW * hs, 0.0024 * hs, c.rigid(Head));
}

}  // namespace

HoleEdges holes(double mid, const List<FaceHole>& list) {
  const auto far = [=](double th, double FaceHole::*way) {
    double m = 0;
    for (const FaceHole& h : list) m = max(m, h.*way * sqrt(max(0, 1 - pow((th - h.at) / h.w, 2))));
    return m;
  };
  return {
    .top = [=](double th) { return mid + far(th, &FaceHole::up); },
    .bottom = [=](double th) { return mid - far(th, &FaceHole::down); },
  };
}

namespace {

void bringMasks() {
  registerPart({
    .id = "surgical",
    .slot = "mask",
    .filed = filed("modern scifi"),
    .label = "Face mask",
    .channels = {
      {"main", {.label = "Mask", .color = "#8cc3d4"}},
      {"trim", {.label = "Binding", .color = "#e4eef0"}},
      {"loop", {.label = "Ear loops", .color = "#f1f0ea"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Tube& head = c.t.head;
      const Skin& hd = c.rigid(Head);
      const Ease nose = noseClear(c);
      const double tn = head.m("nose");
      // a mask that has been worn all week has slipped under the nose
      const bool down = c.ragged();
      const double tTop = down ? head.m("mouth") + 0.062 : tn + 0.095;
      const double tBot = 0.05;
      const double W = 1.0;
      const V2 arc{FRONT - W, FRONT + W};
      const Ease off = [=](double th, double t) { return 0.0042 * hs + (down ? 0.3 : 1) * nose(th, t) + 0.005 * hs * near(th, FRONT, 0.8) * (1 - smoothstep(tn - 0.02, tn + 0.08, t)); };
      const Off proud = along(off, 0.0016 * hs);
      Of<double(double)> from = tBot;
      if (c.torn()) from = [=](double th) { return tBot + 0.07 * near(th, FRONT + 0.45, 0.6) * (0.65 + 0.35 * sin(th * 29)); };
      c.loft("main", "head", {.from = from, .to = tTop, .cols = 22, .steps = 12, .theta = arc, .offset = [=](double k, double th, double t) { return off(th, t) + 0.0011 * hs * abs(sin(k * PI * 3.5)); }});
      c.loft("trim", "head", {.from = tTop - 0.014, .to = tTop + 0.004, .cols = 22, .steps = 2, .theta = arc, .offset = proud});
      if (!c.torn()) c.loft("trim", "head", {.from = tBot - 0.004, .to = tBot + 0.014, .cols = 22, .steps = 2, .theta = arc, .offset = proud});
      for (const double sgn : {1, -1}) c.loft("trim", "head", {.from = tBot, .to = tTop, .cols = 2, .steps = 8, .theta = V2{sideTh(sgn, W / DEG) - 0.035, sideTh(sgn, W / DEG) + 0.035}, .offset = proud});
      const double span = tTop - tBot;
      rings(c, "ink", head, {tBot + span * 0.3, tBot + span * 0.52, tBot + span * 0.74}, over(off, 0.0016 * hs), 0.0014, FRONT - W + 0.06, FRONT + W - 0.06);
      // loops round the ears
      const Vec3 ear = body::faceInfo(c).earL;
      for (const double sgn : {1, -1}) {
        const double th = sideTh(sgn, W / DEG);
        const auto E = [&](double x, double y, double z) { return V3{sgn * (ear.x + x * hs), ear.y + y * hs, ear.z + z * hs}; };
        const Pt a = onHead(c, tTop - 0.01, th, 0);
        const Pt b = onHead(c, tBot + 0.02, th, 0);
        const List<V3> keys{a.p.clone().addScaledVector(a.n, off(th, tTop) + 0.001).toArray(), E(0.004, 0.03, 0.004), E(0.003, 0.026, -0.014), E(0.002, 0, -0.022), E(0.003, -0.026, -0.012), b.p.clone().addScaledVector(b.n, off(th, tBot) + 0.001).toArray()};
        List<Vec3> pts;
        for (const auto& [x, y, z] : back::smooth(keys, 4)) pts.push_back(Vec3(x, y, z));
        sweep(c.m("loop"), pts, 0.0013 * hs, hd, {.cols = 5, .caps = true});
      }
    },
  });

  registerPart({
    .id = "bandit",
    .slot = "mask",
    .filed = filed("modern"),
    .label = "Bandit scarf",
    .tags = {"wrap"},
    .channels = {
      {"main", {.label = "Cloth", .color = "#7a2f2a"}},
      {"trim", {.label = "Border", .color = "#e3d9bd"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Tube& head = c.t.head;
      const Skin& hd = c.rigid(Head);
      const Ease nose = noseClear(c);
      const double tn = head.m("nose");
      const double te = head.m("ears");
      // over the bridge of the nose, up over the ears, knotted behind the head
      const Line top = [keys = anim::curve({{0, tn + 0.09}, {32, tn + 0.082}, {58, te + 0.045}, {84, te + 0.125}, {120, te + 0.125}, {180, te + 0.085}})](double th) { return keys(fromFront(th)); };
      const Line bot = [keys = anim::curve({{0, 0.03}, {48, 0.04}, {62, 0.2}, {80, te + 0.05}, {120, te + 0.05}, {180, te + 0.01}})](double th) { return keys(fromFront(th)); };
      const Ease off = [=, &c](double th, double t) { return max(0.004 * hs + nose(th, t) + 0.006 * hs * near(th, FRONT, 0.9) * (1 - smoothstep(0.1, 0.3, t)), overHair(c, t, th) * 1.25 + 0.004 * hs); };
      c.loft("main", "head", {.from = bot, .to = top, .cols = 44, .steps = 10, .offset = [=](double k, double th, double t) { return off(th, t) + 0.0012 * hs * sin(th * 11 + k * 5) * near(th, FRONT, 1.6); }, .lipEnd = 0.004});
      if (!c.torn()) c.loft("trim", "head", {.from = [=](double th) { return top(th) - 0.03; }, .to = [=](double th) { return top(th) - 0.016; }, .cols = 44, .steps = 2, .offset = along(off, 0.0014 * hs)});
      // the point of the scarf hangs from the chin
      const Pt chin = onHead(c, 0.14, FRONT, 0);
      const double z0 = chin.p.z + off(FRONT, 0.14) + 0.001;
      const double y0 = chin.p.y;
      const double len = (c.torn() ? 0.045 : c.ragged() ? 0.065 : 0.08) * hs;
      const double curl = 7.5 / hs;
      const auto wAt = [&](double v) { return lerp(0.056, 0.002, pow(v, 1.25)) * hs * (1 + (c.ragged() ? 0.1 * sin(v * 31) : 0)); };
      const auto zAt = [&](double v) { return z0 - 0.02 * hs * v * v - 0.006 * hs * sin(PI * min(1, v * 1.4)); };
      const auto at = [&](double x, double v, double lift) { return Vec3(x, y0 - v * len, zAt(v) - curl * x * x + lift); };
      Vec3 hint;
      sheet(
        c.m("main"), 9, 10,
        [&](double u, double v, Vec3& out) {
          const double ang = u * TAU;
          const double x = cos(ang) * wAt(v);
          out = at(x, v, (sin(ang) * 0.5 + 0.5) * 0.0026 * hs);
          hint.set(cos(ang), 0, sin(ang) * 2.5);
        },
        [&](const Vec3&, double, double) { return hd; }, [&](const Vec3&) { return hint; }, true);
      if (!c.ragged()) for (const double s : {1, -1}) {
        List<Vec3> pts;
        for (const double v : spread(0, 0.86, 7)) pts.push_back(at(s * wAt(v) * 0.8, v, 0.003 * hs));
        sweep(c.m("trim"), pts, 0.0016 * hs, hd, {.cols = 4, .caps = true});
      }
      // the knot and two short tails
      const double kt = te + 0.05;
      const Pt tied = onHead(c, kt, BACK, 0);
      const Vec3 kp = tied.p.clone().addScaledVector(tied.n, hairOffsetAt(c, kt, BACK) + 0.007 * hs);
      ball(c.m("main"), stand(kp, tied.n, {0.013 * hs, 0.01 * hs, 0.012 * hs}), hd, {.rows = 5, .cols = 8});
      for (const double sgn : {1, -1}) {
        List<Vec3> pts{kp};
        for (const double f : {0.2, 0.55, 1.0}) pts.push_back(kp.clone().add(Vec3(sgn * (0.008 + 0.022 * f) * hs, -(0.012 + 0.05 * f) * f * hs, -(0.004 + 0.008 * f) * hs)));
        sweep(c.m("main"), pts, [&](double f) { return Girth(0.0015 * hs, (0.006 + 0.009 * f) * hs); }, hd, {.cols = 6, .caps = true, .up = Z});
      }
    },
  });

  registerPart({
    .id = "respirator",
    .slot = "mask",
    .filed = filed("modern scifi wasteland"),
    .label = "Respirator",
    .tags = {"rigid"},
    .channels = {
      {"main", {.label = "Facepiece", .color = "#3d4349", .kind = "rubber"}},
      {"filter", {.label = "Filters", .color = "#a8487e", .kind = "plastic"}},
      {"cap", {.label = "Filter covers", .color = "#d9d5c9", .kind = "plastic"}},
      {"valve", {.label = "Valve & mounts", .color = "#1f2226", .kind = "plastic"}},
      {"strap", {.label = "Straps", .color = "#25262a"}},
    },
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Tube& head = c.t.head;
      const Skin& hd = c.rigid(Head);
      const body::FaceInfo f = body::faceInfo(c);
      const double tn = head.m("nose");
      const double tm = head.m("mouth");
      const Vec3 face = onHead(c, (tn + tm) / 2, FRONT, 0).p;
      const Vec3 ctr(0, (f.nose.y + f.mouth.y) / 2 - 0.006 * hs, face.z - 0.004 * hs);
      const Vec3 fwd = Vec3(0, -0.12, 1).normalize();
      // a cup over the nose and mouth, narrower over the bridge of the nose
      const double depth = max(0.04 * hs, f.nose.z - face.z + 0.02 * hs);
      const Mat4 cupM = stand(ctr, fwd, {0.043 * hs, depth, 0.05 * hs}, Y);
      // (local z is up the face, local x across it)
      lathe(c.m("main"), {{1.0, -0.35}, {1.06, -0.05}, {1.0, 0.25}, {0.86, 0.6}, {0.62, 0.86}, {0.36, 0.98}, {0, 1.0}}, cupM, hd, {.cols = 20, .warp = [](Vec3& p, double, int) { p.x *= 1 + 0.2 * p.z - 0.12 * p.z * p.z; }});
      // exhale valve in the middle
      const Vec3 vp = ctr.clone().addScaledVector(fwd, depth * 0.93).add(Vec3(0, -0.006 * hs, 0));
      lathe(c.m("valve"), {{0.9, 0}, {1, 0.2}, {1, 0.75}, {0.8, 1}, {0.45, 1}, {0.4, 0.8}, {0, 0.8}}, stand(vp, fwd, {0.016 * hs, 0.01 * hs, 0.016 * hs}, Y), hd, {.cols = 12});
      // a filter either side, angled back along the cheeks (a torn one has lost its left filter)
      for (const double sgn : {1, -1}) {
        const Vec3 axis = Vec3(sgn * 0.82, -0.2, 0.5).normalize();
        const Vec3 at = ctr.clone().add(Vec3(sgn * 0.03 * hs, -0.008 * hs, depth * 0.42));
        lathe(c.m("valve"), {{0.5, -0.2}, {0.56, 0.5}, {0.5, 0.56}, {0, 0.56}}, stand(at, axis, {0.03 * hs, 0.03 * hs, 0.03 * hs}, Y), hd, {.cols = 12});
        if (c.torn() && sgn > 0) continue;
        const double R = 0.034 * hs;
        const Mat4 can = stand(at.clone().addScaledVector(axis, 0.014 * hs), axis, {R, 0.026 * hs, R}, Y);
        lathe(c.m("filter"), {{0.5, 0}, {0.96, 0.04}, {1, 0.2}, {1, 0.8}, {0.94, 0.96}, {0.86, 1}}, can, hd, {.cols = 16});
        lathe(c.m("cap"), {{0.88, 0.98}, {0.86, 1.1}, {0.7, 1.16}, {0, 1.18}}, can, hd, {.cols = 16});
        for (const double r : {0.3, 0.58}) lathe(c.m("valve"), {{r + 0.07, 1.17 + (0.58 - r) * 0.03}, {r, 1.2 + (0.58 - r) * 0.03}, {r - 0.07, 1.175 + (0.58 - r) * 0.03}}, can, hd, {.cols = 14});
      }
      // two straps a side: over the crown and round the nape
      const double te = head.m("ears");
      for (const double sgn : {1, -1}) {
        headStrap(c, "strap", {{tn + 0.015, sideTh(sgn, 34)}, {tn + 0.06, sideTh(sgn, 58)}, {te + 0.11, sideTh(sgn, 88)}, {te + 0.2, sideTh(sgn, 125)}, {te + 0.27, sideTh(sgn, 160)}, {te + 0.28, sideTh(sgn, 180)}}, 0.0062, 0.0016);
        // an old harness: the lower strap has perished on one side
        if (c.ragged() && sgn < 0) continue;
        headStrap(c, "strap", {{tm - 0.02, sideTh(sgn, 36)}, {tm, sideTh(sgn, 62)}, {te - 0.11, sideTh(sgn, 90)}, {te - 0.12, sideTh(sgn, 130)}, {te - 0.13, sideTh(sgn, 180)}}, 0.0062, 0.0016);
      }
    },
  });

  registerPart({
    .id = "gasmask",
    .slot = "mask",
    .filed = filed("machine modern wasteland"),
    .label = "Gas mask",
    .tags = {"rigid", "eyes"},
    .channels = {
      {"main", {.label = "Rubber", .color = "#30362f", .kind = "rubber"}},
      {"lens", {.label = "Lenses", .color = "#3f5548", .kind = "glass", .opacity = 0.5}},
      {"rim", {.label = "Rims & fittings", .color = "#8d918a", .kind = "metal"}},
      {"filter", {.label = "Canister", .color = "#5d6648", .kind = "metal"}},
      {"strap", {.label = "Harness", .color = "#1d1f1c"}},
    },
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Tube& head = c.t.head;
      const Skin& hd = c.rigid(Head);
      const Ease nose = noseClear(c);
      const double te = head.m("eyes");
      const double tn = head.m("nose");
      const double W = 1.22;
      const V2 arc{FRONT - W, FRONT + W};
      const auto dth = [=](double th) { return abs(th - FRONT) / W; };
      const double tTop = min(0.71, head.m("hatLine") - 0.005);
      const Line top = [=](double th) { return tTop - 0.09 * pow(dth(th), 3); };
      const Line bot = [=](double th) { return 0.03 + 0.12 * pow(dth(th), 3); };
      const Ease brow = browClear(c, 0.005);
      const Ease off = [=, &c](double th, double t) { return max(0.0065 * hs + brow(th, t) + 0.9 * nose(th, t) + 0.007 * hs * near(th, FRONT, 0.9) * (1 - smoothstep(tn - 0.05, tn + 0.1, t)), overHair(c, t, th) * 1.25 + 0.004 * hs); };
      // eye ports
      const double eyeAt = 0.4;
      const double eyeW = 0.25;
      const HoleEdges ports = holes(te, {
        {.at = FRONT - eyeAt, .w = eyeW, .up = 0.058, .down = 0.058},
        {.at = FRONT + eyeAt, .w = eyeW, .up = 0.058, .down = 0.058},
      });
      c.loft("main", "head", {.from = bot, .to = ports.bottom, .cols = 40, .steps = 12, .theta = arc, .offset = along(off), .lipStart = 0.006});
      c.loft("main", "head", {.from = ports.top, .to = top, .cols = 40, .steps = 8, .theta = arc, .offset = along(off), .lipEnd = 0.006});
      // the seal round the edge
      const Off seal = [=](double k, double th, double t) { return off(th, t) + 0.003 * hs * sin(PI * k); };
      for (const double sgn : {1, -1}) c.loft("main", "head", {.from = bot(FRONT + W), .to = top(FRONT + W), .cols = 3, .steps = 5, .theta = V2{sideTh(sgn, W / DEG) - 0.05, sideTh(sgn, W / DEG) + 0.05}, .offset = seal});
      c.loft("main", "head", {.from = [=](double th) { return top(th) - 0.03; }, .to = top, .cols = 40, .steps = 3, .theta = arc, .offset = seal});
      // lenses in screwed rims; a torn mask has one smashed
      for (const double sgn : {1, -1}) {
        const double th = FRONT - sgn * eyeAt;
        const Pt o = onHead(c, te, th, 0);
        const Vec3 axis = o.n.clone().lerp(Z, 0.12).normalize();
        const Vec3 p = o.p.clone().addScaledVector(o.n, off(th, te) + 0.001 * hs);
        const double R = 0.0275 * hs;
        const Mat4 m = stand(p, axis, {R, 0.012 * hs, R}, Y);
        lathe(c.m("rim"), {{0.84, -0.7}, {1.1, -0.7}, {1.1, 0.75}, {1.0, 1}, {0.84, 1}, {0.82, 0.55}, {0.82, -0.7}}, m, hd, {.cols = 18});
        const bool smashed = c.torn() && sgn < 0;
        if (!smashed) lathe(c.m("lens"), {{0.84, 0.6}, {0.5, 0.72}, {0, 0.76}}, m, hd, {.cols = 18});
        else for (const double a : {0.4, 2.3, 4.2}) sweep(c.m("lens"), {Vec3(cos(a) * 0.84, 0.6, sin(a) * 0.84).applyMatrix4(m), Vec3(cos(a + 0.9) * 0.3, 0.62, sin(a + 0.9) * 0.3).applyMatrix4(m), Vec3(cos(a + 1.5) * 0.84, 0.6, sin(a + 1.5) * 0.84).applyMatrix4(m)}, 0.0012 * hs, hd, {.cols = 4});
      }
      // snout and canister
      const double tm = head.m("mouth");
      const Pt face = onHead(c, tm + 0.02, FRONT, 0);
      const Vec3 sp = face.p.clone().addScaledVector(face.n, off(FRONT, tm + 0.02) - 0.008 * hs);
      const Vec3 fwd = Vec3(0, -0.34, 0.94).normalize();
      const Mat4 snout = stand(sp, fwd, {0.026 * hs, 0.03 * hs, 0.026 * hs}, Y);
      lathe(c.m("main"), {{1.25, 0}, {1.1, 0.35}, {1, 0.7}, {1, 1}, {0, 1}}, snout, hd, {.cols = 14});
      lathe(c.m("rim"), {{1.02, 0.86}, {1.1, 0.9}, {1.1, 1.08}, {1.0, 1.12}, {0, 1.12}}, snout, hd, {.cols = 14});
      const double CR = 0.043 * hs;
      const Mat4 can = stand(sp.clone().addScaledVector(fwd, 0.033 * hs), fwd, {CR, 0.05 * hs, CR}, Y);
      const Warp dent = [&](Vec3& q, double, int) {
        if (c.ragged()) q.x *= 1 - 0.16 * max(0, q.x) * sin(PI * clamp(q.y, 0, 1));
      };
      lathe(c.m("filter"), {{0.5, 0}, {0.96, 0.06}, {1, 0.14}, {0.97, 0.3}, {1, 0.34}, {0.97, 0.52}, {1, 0.56}, {0.97, 0.76}, {1, 0.8}, {0.96, 0.94}, {0.8, 1}, {0, 1}}, can, hd, {.cols = 18, .warp = dent});
      lathe(c.m("rim"), {{0.62, 1.0}, {0.6, 1.04}, {0.3, 1.05}, {0, 1.05}}, can, hd, {.cols = 12});
      // outlet valves on the cheeks
      for (const double sgn : {1, -1}) {
        const double th = sideTh(sgn, 40);
        const Pt o = onHead(c, tm + 0.04, th, 0);
        lathe(c.m("rim"), {{1, 0}, {1, 0.7}, {0.75, 1}, {0, 1}}, stand(o.p.clone().addScaledVector(o.n, off(th, tm + 0.04) - 0.002), o.n, {0.012 * hs, 0.008 * hs, 0.012 * hs}, Y), hd, {.cols = 10});
      }
      // the head harness: one strap over the crown, two a side, to a pad behind the head
      const double e = head.m("ears");
      crownStrap(c, "strap", tTop - 0.01, e + 0.2, 0.0075, 0.0026);
      for (const double sgn : {1, -1}) {
        headStrap(c, "strap", {{te + 0.1, sideTh(sgn, 64)}, {e + 0.16, sideTh(sgn, 95)}, {e + 0.18, sideTh(sgn, 135)}, {e + 0.16, sideTh(sgn, 180)}}, 0.007, 0.0026);
        headStrap(c, "strap", {{tm - 0.04, sideTh(sgn, 62)}, {e - 0.12, sideTh(sgn, 92)}, {e - 0.02, sideTh(sgn, 135)}, {e + 0.1, sideTh(sgn, 180)}}, 0.007, 0.0026);
        for (const auto& [t, deg] : {V2{te + 0.1, 66}, V2{tm - 0.04, 64}}) {
          const Pt o = onHead(c, t, sideTh(sgn, deg), 0);
          B::stud(c.m("rim"), o.p.clone().addScaledVector(o.n, off(sideTh(sgn, deg), t) + 0.003 * hs), o.n, 0.0055 * hs, hd);
        }
      }
      const Pt pad = onHead(c, e + 0.15, BACK, 0);
      ball(c.m("strap"), stand(pad.p.clone().addScaledVector(pad.n, hairOffsetAt(c, e + 0.15, BACK) + 0.003 * hs), pad.n, {0.026 * hs, 0.005 * hs, 0.03 * hs}, Y), hd, {.rows = 4, .cols = 10});
    },
  });

  registerPart({
    .id = "balaclava",
    .slot = "mask",
    .filed = filed("modern"),
    .label = "Balaclava",
    .tags = {"wrap"},
    .channels = {
      {"main", {.label = "Knit", .color = "#25282d", .kind = "knit"}},
      {"trim", {.label = "Ribbing", .color = "#1a1c20", .kind = "knit"}},
      {"ink", INK},
    },
    .hat = HatDef{.hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Tube& head = c.t.head;
      const Tube& torso = c.t.torso;
      const Ease nose = noseClear(c);
      const double te = head.m("eyes");
      const double tm = head.m("mouth");
      const double tE = head.m("ears");
      const Ease brow = browClear(c);
      const auto ears = [=](double th, double t) { return 0.012 * hs * max(near(th, -0.12, 0.42), near(th, PI + 0.12, 0.42)) * smoothstep(tE - 0.1, tE - 0.03, t) * (1 - smoothstep(tE + 0.06, tE + 0.13, t)); };
      const Ease off = [=, &c](double th, double t) {
        // a fringe hangs lower than the hairline it grows from
        const double hair = max(hairOffsetAt(c, t, th), t > te + 0.08 ? hairOffsetAt(c, min(1, t + 0.1), th) : 0);
        return max(0.0042 * hs + brow(th, t) + 0.0045 * hs * near(th, FRONT, 0.9) * (1 - smoothstep(tm + 0.04, tm + 0.12, t)) + ears(th, t), hair > 0 ? hair + 0.011 * hs : 0) + 0.95 * nose(th, t);
      };
      // one opening for both eyes
      const double W = 0.98;
      const HoleEdges slit = holes(te, {{.at = FRONT, .w = W, .up = 0.085, .down = 0.052}});
      // a torn one has been cut away below the nose
      Of<double(double)> from = 0;
      if (c.torn()) from = [=](double th) { return (tm + 0.085) * near(th, FRONT, 1.35) * (0.94 + 0.06 * sin(th * 23)); };
      c.loft("main", "head", {.from = from, .to = slit.bottom, .cols = 40, .steps = 12, .offset = along(off)});
      c.loft("main", "head", {.from = slit.top, .to = 1, .cols = 40, .steps = 14, .offset = along(off)});
      // ribbed edge round the opening
      const V2 arc{FRONT - W - 0.06, FRONT + W + 0.06};
      c.loft("trim", "head", {.from = [low = slit.bottom](double th) { return low(th) - 0.022; }, .to = slit.bottom, .cols = 26, .steps = 2, .theta = arc, .offset = along(off, 0.0016 * hs), .lipEnd = 0.004});
      c.loft("trim", "head", {.from = slit.top, .to = [high = slit.top](double th) { return high(th) + 0.022; }, .cols = 26, .steps = 2, .theta = arc, .offset = along(off, 0.0016 * hs), .lipStart = 0.004});
      // the neck, down into the collar
      const double n0 = torso.m("neckBase", 0.004);
      // (out over the nape, and in under the edge of the hood)
      const Ease nape = [=, &c](double th, double t) { return napeAt(c, th, c.t.torso.sOf(t)) * 0.72 * (1 - 0.3 * smoothstep(0.6, 0.95, (t - n0) / (1 - n0))); };
      c.loft("main", "torso", {.from = n0, .to = 1, .cols = 36, .steps = 9, .offset = [=](double k, double th, double t) { return 0.0042 + 0.002 * (1 - k) + nape(th, t); }});
      rings(c, "ink", torso, {lerp(n0, 1, 0.25), lerp(n0, 1, 0.5), lerp(n0, 1, 0.75)}, [=](double th, double t) { return 0.0058 + nape(th, t); }, 0.0014);
      c.loft("trim", "torso", {.from = n0 - 0.004, .to = n0 + 0.012, .cols = 24, .steps = 2, .offset = [=](double, double th, double t) { return 0.0072 + nape(th, t); }});
      // darned where it has worn through
      if (c.ragged()) {
        crack(c, "ink", BACK + 0.9, 0.5, 0.68, off(BACK + 0.9, 0.6) + 0.0006, 50);
        crack(c, "ink", FRONT - 1.25, 0.14, 0.3, off(FRONT - 1.25, 0.2) + 0.0006, 60);
      }
    },
  });

  registerPart({
    .id = "weldmask",
    .slot = "mask",
    .filed = filed("modern scifi wasteland"),
    .label = "Welding mask",
    .about = "A welder's mask down over the whole face: a deep hard shield from the brow to under the chin with a small dark window before the eyes, hung on a band round the head by a pivot at each temple. A welder, a scrapper, a shipyard.",
    .walks = {"labourer", "rogue"},
    .tags = {"rigid", "eyes"},
    .channels = {{"main", {.label = "Shield", .color = "#3b3f45", .kind = "plastic"}}, {"glass", {.label = "Window", .color = "#16261f", .kind = "glass"}}, {"frame", {.label = "Window frame & pivots", .color = "#8a8f94", .kind = "metal"}}, {"strap", {.label = "Head band", .color = "#2b2622", .kind = "leather"}}},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Tube& head = c.t.head;
      const Skin& hd = c.rigid(Head);
      const Ease nose = noseClear(c);
      const double te = head.m("eyes"), W = 1.18;
      const V2 arc{FRONT - W, FRONT + W};
      const auto dth = [=](double th) { return abs(th - FRONT) / W; };
      const double tTop = min(0.8, head.m("hatLine") + 0.04);
      const Line top = [=](double th) { return tTop - 0.05 * pow(dth(th), 2.4); };
      // a burnt-through corner on a torn one
      const Line bot = [=, torn = c.torn()](double th) { return 0.0 + 0.1 * pow(dth(th), 2.6) + (torn ? 0.16 * near(th, FRONT + 0.7, 0.45) : 0); };
      // a shield, not a face: it stands off the nose in one flat curve, with a crease down its middle
      const Ease off = [=, &c](double th, double t) { return max(0.014 * hs + 1.05 * nose(th, t) + 0.01 * hs * near(th, FRONT, 0.5), overHair(c, t, th) + 0.004 * hs); };
      c.loft("main", "head", {.from = bot, .to = top, .cols = 40, .steps = 16, .theta = arc, .offset = along(off), .lipStart = 0.005, .lipEnd = 0.005});
      // the window and its frame; three rivets under it
      c.loft("frame", "head", {.from = te - 0.075, .to = te + 0.075, .cols = 12, .steps = 3, .theta = V2{FRONT - 0.56, FRONT + 0.56}, .offset = along(off, 0.0028 * hs), .lipStart = 0.002, .lipEnd = 0.002});
      c.loft("glass", "head", {.from = te - 0.05, .to = te + 0.05, .cols = 10, .steps = 2, .theta = V2{FRONT - 0.46, FRONT + 0.46}, .offset = along(off, 0.0046 * hs)});
      for (const double a : {-0.4, 0.0, 0.4}) {
        const Pt o = onHead(c, te - 0.13, FRONT + a, 0);
        B::stud(c.m("frame"), o.p.clone().addScaledVector(o.n, off(FRONT + a, te - 0.13) + 0.0008), o.n, 0.0045 * hs, hd);
      }
      // the band round the head, and the pivot at each temple
      const double e = head.m("ears");
      crownStrap(c, "strap", tTop - 0.03, e + 0.14, 0.0075, 0.0028);
      for (const double sgn : {1, -1}) {
        headStrap(c, "strap", {{te + 0.06, sideTh(sgn, 62)}, {e + 0.13, sideTh(sgn, 92)}, {e + 0.14, sideTh(sgn, 135)}, {e + 0.13, sideTh(sgn, 180)}}, 0.009, 0.003);
        const double th = sideTh(sgn, 64);
        const Pt o = onHead(c, te + 0.06, th, 0);
        B::stud(c.m("frame"), o.p.clone().addScaledVector(o.n, off(th, te + 0.06) + 0.001), o.n, 0.0085 * hs, hd);
      }
    },
  });

  registerPart({
    .id = "hockey",
    .slot = "mask",
    .filed = filed("modern"),
    .label = "Goalie mask",
    .tags = {"rigid", "eyes"},
    .channels = {
      {"main", {.label = "Shell", .color = "#e4decd", .kind = "plastic"}},
      {"holes", {.label = "Vent holes", .color = "#1a1614"}},
      {"strap", {.label = "Straps", .color = "#2b2622", .kind = "leather"}},
      {"snap", {.label = "Snaps", .color = "#a9aba8", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Tube& head = c.t.head;
      const Skin& hd = c.rigid(Head);
      const Ease nose = noseClear(c);
      const double te = head.m("eyes");
      const double tn = head.m("nose");
      const double W = 1.12;
      const V2 arc{FRONT - W, FRONT + W};
      const auto dth = [=](double th) { return abs(th - FRONT) / W; };
      const double tTop = min(0.75, head.m("hatLine") + 0.02);
      const Line top = [=](double th) { return tTop - (tTop - te - 0.02) * pow(dth(th), 3.2); };
      // a torn shell has lost a corner of its jaw
      const Line bot = [=, torn = c.torn()](double th) { return 0.025 + (te - 0.07) * pow(dth(th), 3.2) + (torn ? 0.2 * near(th, FRONT - 0.62, 0.5) * (0.8 + 0.2 * sin(th * 31)) : 0); };
      // a hard shell: it stands off the face in one smooth curve
      const Ease off = [=, &c](double th, double t) { return max(0.0085 * hs + 1.05 * nose(th, t) + 0.006 * hs * near(th, FRONT, 1.0) * (1 - smoothstep(tn, tn + 0.2, t)), overHair(c, t, th) * 1.25 + 0.004 * hs); };
      const double eyeAt = 0.4;
      const HoleEdges eyes = holes(te, {
        {.at = FRONT - eyeAt, .w = 0.2, .up = 0.042, .down = 0.036},
        {.at = FRONT + eyeAt, .w = 0.2, .up = 0.042, .down = 0.036},
      });
      c.loft("main", "head", {.from = bot, .to = eyes.bottom, .cols = 44, .steps = 12, .theta = arc, .offset = along(off), .lipStart = 0.005});
      c.loft("main", "head", {.from = eyes.top, .to = top, .cols = 44, .steps = 9, .theta = arc, .offset = along(off), .lipEnd = 0.005});
      // vent holes, drilled in rows
      const List<V2> dots{
        {0.66, 0}, {0.61, 0.2}, {0.61, -0.2}, {0.56, 0},
        {0.36, 0.5}, {0.36, -0.5}, {0.29, 0.38}, {0.29, -0.38}, {0.29, 0.62}, {0.29, -0.62},
        {0.215, 0.26}, {0.215, -0.26}, {0.215, 0.5}, {0.215, -0.5}, {0.14, 0.14}, {0.14, -0.14}, {0.14, 0.38}, {0.14, -0.38}, {0.215, 0},
      };
      for (const auto& [t, a] : dots) {
        const double th = FRONT + a;
        if (t < bot(th) + 0.03) continue;
        const Pt o = onHead(c, t, th, 0);
        ball(c.m("holes"), stand(o.p.clone().addScaledVector(o.n, off(th, t) + 0.0002), o.n, {0.0042 * hs, 0.0012 * hs, 0.0042 * hs}, Y), hd, {.rows = 2, .cols = 8});
      }
      // straps: one over the crown, one each side, on snaps
      const double e = head.m("ears");
      crownStrap(c, "strap", tTop - 0.03, e + 0.14, 0.0075, 0.0028);
      const auto snap = [&](double t, double th) {
        const Pt o = onHead(c, t, th, 0);
        B::stud(c.m("snap"), o.p.clone().addScaledVector(o.n, off(th, t) + 0.0008), o.n, 0.0058 * hs, hd);
      };
      for (const double sgn : {1, -1}) {
        // a ragged mask hangs on with one side strap gone
        if (!(c.ragged() && sgn > 0)) headStrap(c, "strap", {{te + 0.03, sideTh(sgn, 60)}, {e + 0.12, sideTh(sgn, 92)}, {e + 0.13, sideTh(sgn, 135)}, {e + 0.12, sideTh(sgn, 180)}}, 0.0075, 0.0028);
        snap(te + 0.03, sideTh(sgn, 55));
      }
      snap(tTop - 0.05, FRONT);
      if (c.ragged()) {
        crack(c, "holes", FRONT + 0.3, 0.52, tTop - 0.02, off(FRONT + 0.3, 0.62) + 0.0004, 70);
        crack(c, "holes", FRONT - 0.55, 0.16, 0.34, off(FRONT - 0.55, 0.25) + 0.0004, 80);
      }
    },
  });
}

}  // namespace

// ---- shoulders --------------------------------------------------------------------

double upperArmGap(Ctx& c) { return max(gear::armGap(c), c.has("top", "sleeved") ? topLayer(c) + 0.004 : 0); }

namespace {

void bring() {
  bringTops();
  bringBottoms();
  bringShoes();
  bringHats();
  bringMasks();
}

}  // namespace

}  // namespace fx::parts

namespace fx {
void bring_parts_modern() { parts::bring(); }
}  // namespace fx
