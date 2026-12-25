#include "fixtures.h"

#include "../config.h"
#include "../core/prims.h"
#include "back.h"
#include "bottoms.h"
#include "capes.h"
#include "everyday.h"
#include "gear.h"
#include "glasses.h"
#include "hair.h"
#include "hats.h"
#include "homelands.h"
#include "modern.h"
#include "tops.h"

/**
 * What is worn to win something: whites for the court, a cap with a flap over one ear, the pads that make a wardrobe of a
 * man on ice and on grass, a board on the back, a velvet hat, a cage of wire for the face, rubber up to the chest and a cap
 * that keeps the water out for two lengths. Every badge is a plain shape, every club nobody's.
 */
namespace fx::parts {

using gear::on, hats::gapOf, tops::Fit;

Ease eggShell(Ctx& c, double pad) {
  const double hs = c.d.hs;
  const Tube& head = c.t.head;
  const Vec3 top = onHead(c, 1, 0, 0).p, chin = onHead(c, 0, 0, 0).p, fr = onHead(c, head.m("brow"), FRONT, 0).p, bk = onHead(c, head.m("brow"), BACK, 0).p, lf = onHead(c, head.m("ears") + 0.1, 0, 0).p;
  const Vec3 ctr(0, (top.y + chin.y) / 2 + 0.004 * hs, (fr.z + bk.z) / 2 + 0.004 * hs);
  const Vec3 R(abs(lf.x) + pad * hs, (top.y - chin.y) / 2 + (pad - 0.004) * hs, (fr.z - bk.z) / 2 + (pad + 0.002) * hs);
  // where the way out of the skull meets the ellipsoid
  return [=, &head](double th, double t) {
    Vec3 p, n;
    head.surf(t, th, p, n);
    const double px = (p.x - ctr.x) / R.x, py = (p.y - ctr.y) / R.y, pz = (p.z - ctr.z) / R.z, nx = n.x / R.x, ny = n.y / R.y, nz = n.z / R.z;
    const double a = nx * nx + ny * ny + nz * nz, b = 2 * (px * nx + py * ny + pz * nz), q = b * b - 4 * a * (px * px + py * py + pz * pz - 1);
    return clamp(q > 0 ? (-b + sqrt(q)) / (2 * a) : 0, 0.01 * hs, 0.075 * hs);
  };
}

namespace {

constexpr Vec3 X(1, 0, 0), Y(0, 1, 0);

/** The gap of a piece that lies on another, `up` over it: for a loft, and for a line. */
Off raised(const Fit& fit, double up = 0) { return [=](double, double th, double t) { return fit(th, t) + up; }; }
Over above(const Fit& fit, double up) { return [=](double th, double t) { return fit(th, t) + up; }; }

/** A ball pressed into a slab with rounded corners: buckles, clips, passes. */
void squared(Vec3& q) { q.multiplyScalar(1 / max(abs(q.x), abs(q.y), 0.7)); }

/** The points of a line, one for each of `at`. */
template <class F> List<Vec3> points(const List<double>& at, F&& f) {
  List<Vec3> pts;
  for (const double a : at) pts.push_back(f(a));
  return pts;
}
List<Vec3> joined(List<Vec3> a, const List<Vec3>& b) {
  a.insert(a.end(), b.begin(), b.end());
  return a;
}

List<Cover> all(const Cover& one, const List<Cover>& more) {
  List<Cover> l{one};
  l.insert(l.end(), more.begin(), more.end());
  return l;
}

ChannelDef inkOf(const char* color) {
  ChannelDef ink = INK;
  ink.color = color;
  return ink;
}

/** A point on that shell, `out` metres (of head) proud of it. */
Vec3 shellAt(Ctx& c, const Ease& S, double t, double th, double out = 0) {
  Pt o = onHead(c, t, th, 0);
  return o.p.addScaledVector(o.n, S(th, t) + out * c.d.hs);
}

/** A sock from `from` down to the ankle with rings of another colour. */
void sock(Ctx& c, Side side, const Str& ch, const Str& ring, double from, double S, const List<V2>& rings) {
  const Tube& tube = c.tube("leg", side);
  const Tube& leg = c.t.legL;
  const double L = leg.length;
  c.loft(ch, tube, {.from = from, .to = leg.m("ankle", 0.012), .rows = 22, .offset = S});
  for (const auto& [a, b] : rings) c.loft(ring, tube, {.from = from + a / L, .to = from + b / L, .cols = 22, .steps = 2, .offset = S + 0.0012, .tear = false});
}

struct KneeTrousersOpts { Str main, band; double full; Opt<double> end = {}; };
struct KneeTrousers { Fit off; double end, top; };
/** Trousers that end in a band below the knee: `full` how baggy, then a sock. */
KneeTrousers kneeTrousers(Ctx& c, const KneeTrousersOpts& o) {
  const double B = LAYER.bottom + 0.001;
  const Tube& leg = c.t.legL;
  const double top = seat(c, o.main, B);
  const double end = o.end ? *o.end : leg.m("knee", 0.1);
  const Ease fold = creases(leg, leg.m("knee"), BACK, 0.003);
  const Fit off = [=, full = o.full](double th, double t) {
    const double k = clamp(t / end, 0, 1);
    return B + full * pow(max(0, sin(PI * pow(k, 0.85) * 0.97)), 0.7) * (1 + 0.16 * sin(th * 4 + k * 5)) + (t > 0 ? fold(th, t) : 0);
  };
  trouserLegs(c, o.main, end, raised(off), 0.005, finer(leg, leg.m("knee"), 28, 0.12));
  c.sides([&](Side side, double, SideBone) { band(c, o.band, c.tube("leg", side), end - 0.02 / leg.length, end + 0.004 / leg.length, B + 0.0008, 0.0032); });
  return {off, end, top};
}

void bring() {
  registerPart({
    .id = "tennisdress",
    .slot = "top",
    .filed = filed("machine-modern europe | modern scifi"),
    .label = "Tennis dress",
    .about = "A white sleeveless dress with a dropped waist and a pleated skirt that ends well above the knee, a coloured stripe at the V of the neck and at the hip. All white, says the club, and means the soles of the shoes as well.",
    .walks = {"townsfolk", "gentry", "performer"},
    .frame = "feminine",
    .tags = {"skirted", "lowneck", "fitted"},
    .channels = {{"main", {.label = "Cotton", .color = "#f7f6f1", .kind = "knit"}}, {"stripe", {.label = "Stripes", .color = "#2c4f7c", .kind = "knit"}}, {"ink", inkOf("#6f7680")}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top + 0.0006;
      const Fit fit = [=] { return O; };
      const StrapLine line = strapLine(c, 0.13, 0.1, 0.07, 1.0, 0.05);
      const double waist = t.m("belt", 0.012);
      underBriefs(c, "main");
      bodice(c, "main", waist, line, O);
      edging(c, "stripe", line, O + 0.0008, 0.0032);
      bustLines(c, "ink", fit);
      bodyLines(c, "ink", fit, waist);
      const SkirtOpts shape{.top = t.sOf(waist), .hem = c.d.hipY - (c.torn() ? 0.1 : 0.17), .offset = O + 0.0015, .flare = 0.32, .pleats = 26, .pleatDepth = 0.011, .sharp = true, .rows = 8, .cols = 130, .clear = 0.02, .crease = 0.01};
      skirt(c, "main", shape);
      skirt(c, "stripe", shape.with({.range = V2{0.86, 0.93}, .extra = 0.0014, .lip = 0}));
      for (const auto& [a, b] : List<V2>{{-0.004, 0.014}, {0.021, 0.029}}) band(c, "stripe", t, waist + a / L, waist + b / L, O + 0.0006, 0.0018);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("belt", 0.012), c.t.torso.m("chest", 0.0)), underBriefsCovers(c)); },
  });

  registerPart({
    .id = "ballshirt",
    .slot = "top",
    .filed = filed("machine-modern americas eastasia | modern"),
    .label = "Buttoned ball shirt",
    .about = "A loose buttoned shirt with short wide sleeves over a long-sleeved undershirt, a line of piping round the neck and down both sides of the buttons, a number on the back: for a game that is mostly standing about in the sun, waiting, and then is not.",
    .walks = {"townsfolk", "performer", "labourer"},
    .tags = {"ease", "sleeves"},
    .channels = {{"main", {.label = "Flannel", .color = "#eceae0"}}, {"trim", {.label = "Piping & number", .color = "#1f3a68"}}, {"under", {.label = "Undershirt", .color = "#1f3a68", .kind = "knit"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, O = LAYER.top + 0.003;
      const Ease ease = torsoEase(c, 0.45);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const Line neck = [&t](double th) { return t.m("neckBase", -0.012 - 0.052 * max(0, 1 - abs(th - FRONT) / 0.55)); };
      const double hem = t.m("hips", 0.02);
      // the undershirt: a round neck and long arms
      c.loft("under", t, {.from = t.m("collar", -0.06), .to = t.m("neckBase", 0.008), .rows = 8, .cols = 40, .offset = LAYER.under + 0.0006, .tear = false});
      const double w = arm.m("wrist", -0.02);
      const Fit us = fitted(c, LAYER.under + 0.0006, {.tight = 0.001, .slack = 0.002});
      fittedSleeves(c, "under", w, us, {.lip = 0.003, .neck = [at = t.m("neckBase", -0.02)] { return at; }});
      bodice(c, "main", hem, neck, raised(fit));
      // the front: open edge, piping, buttons
      strokes(c, "ink", t, above(fit, 0.0004), {{hem, neck(FRONT), FRONT - 0.05, FRONT - 0.05}}, {.width = 0.0014, .taper = false, .n = 16});
      for (const double s : {1, -1}) {
        const auto path = [&](double f) {
          if (f < 0.55) return V2{lerp(hem + 0.004 / L, neck(FRONT + s * 0.13) - 0.003 / L, f / 0.55), FRONT + s * 0.13};
          const double th = FRONT + s * lerp(0.13, PI, (f - 0.55) / 0.45);
          return V2{neck(th) - 0.004 / L, th};
        };
        piping(c, "trim", t, path, above(fit, 0.0004), 0.0042, 40, 5);
      }
      buttonRow(c, "main", hem + 0.03 / L, neck(FRONT) - 0.014 / L, c.ragged() ? 4 : 6, FRONT, above(fit, 0.002), 0.0056, 5);
      bodyLines(c, "ink", fit, hem);
      // a number on the back: a seven, as anybody would draw it
      const double y0 = t.m("chest", -0.1), y1 = t.m("chest", 0.045);
      const auto q = [=](double u, double v) { return V2{lerp(y0, y1, v), BACK - u * 0.3}; };
      const auto seven = [=](double f) {
        const double k = f * 1.6;
        return k < 0.6 ? q(-0.62 + (k / 0.6) * 1.24, 1) : q(lerp(0.62, -0.14, k - 0.6), 1 - (k - 0.6));
      };
      if (!c.torn()) piping(c, "trim", t, seven, [&](double th, double tt) { return fit(th, tt) - 0.004; }, 0.0095, 26, 6);
      const double end = arm.m("bicep", 0.045);
      const Fit sl = fitted(c, O, {.tight = 0.006, .slack = 0.008});
      fittedSleeves(c, "main", end, sl, {.lip = 0.006, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) { band(c, "trim", c.tube("arm", side), end - 0.018 / arm.length, end - 0.008 / arm.length, sl(0, end) + 0.0004, 0.0018); });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.02), c.t.torso.m("collar", -0.08)), armCover(c.t.armL.m("wrist", -0.02))); },
  });

  registerPart({
    .id = "ballpants",
    .slot = "bottom",
    .filed = filed("machine-modern americas eastasia | modern"),
    .label = "Ball knickers & long socks",
    .about = "Knee breeches of the same flannel as the shirt with a stripe down the side and a belt, dirty on one hip from sliding, and long ringed stockings.",
    .walks = {"townsfolk", "performer", "labourer"},
    .tags = {"trousers", "full"},
    .channels = {
      {"main", {.label = "Flannel", .color = "#eceae0"}},
      {"stripe", {.label = "Stripe & rings", .color = "#1f3a68"}},
      {"sock", {.label = "Stockings", .color = "#1f3a68", .kind = "knit"}},
      {"ring", {.label = "Stocking rings", .color = "#eceae0", .kind = "knit"}},
      {"belt", {.label = "Belt", .color = "#241d1a", .kind = "leather"}},
      {"buckle", {.label = "Buckle", .color = "#c8c9cc", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const Tube& t = c.t.torso;
      const double L = leg.length;
      const KneeTrousers knee = kneeTrousers(c, {.main = "main", .band = "main", .full = 0.011});
      const Fit off = knee.off;
      const double end = knee.end, top = knee.top;
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double o = outer(sgn);
        const bool down = c.ragged() && sgn < 0;
        c.loft("stripe", tube, {.from = leg.m("hip", 0.0), .to = end - 0.022 / L, .rows = 22, .cols = 3, .theta = V2{o - 0.07, o + 0.07}, .offset = raised(off, 0.0014), .tear = false});
        sock(c, side, "sock", "ring", down ? leg.m("calf", 0.05) : end - 0.006 / L, LAYER.under + 0.0014, down ? List<V2>{} : List<V2>{{0.03, 0.045}, {0.055, 0.07}});
        if (down) band(c, "sock", tube, leg.m("calf", 0.04), leg.m("calf", 0.075), LAYER.under + 0.0014, 0.0065, {.steps = 5});
        legLines(c, "ink", tube, sgn, off, end, {.stack = false});
      });
      tailoring(c, "main", top, LAYER.bottom, {.loops = true, .ink = "ink"});
      band(c, "belt", t, top - 0.03, top - 0.004, LAYER.bottom, 0.003);
      const Pt b = on(t, top - 0.017, FRONT, LAYER.bottom + 0.005);
      ball(c.m("buckle"), facing(b.p, b.n, {0.016, 0.0125, 0.003}), skinAt(t, top), {.rows = 3, .cols = 8, .warp = squared});
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(c.t.legL.m("knee", c.ragged() ? 0.08 : 0.3))); },
  });

  registerPart({
    .id = "battinghelmet",
    .slot = "hat",
    .filed = filed("machine-modern americas eastasia | modern"),
    .label = "Batting helmet",
    .about = "A hard cap with a peak and a flap that comes down over one ear, the one towards whoever is throwing: put on for the length of one turn at bat, thrown on the ground after it.",
    .walks = {"townsfolk", "performer", "labourer"},
    .channels = {{"main", {.label = "Shell", .color = "#1f3a68", .kind = "plastic"}}, {"brim", {.label = "Peak", .color = "#1f3a68", .kind = "plastic"}}, {"pad", {.label = "Padding", .color = "#17181b", .kind = "rubber"}}, {"badge", {.label = "Mark", .color = "#eceae0", .kind = "plastic"}}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double t0 = lineOf(c) - 0.035, g = max(gapOf(c, t0), 0.014 * hs) + 0.004 * hs, ear = c.t.head.m("ears") - 0.14, left = 0.0;
      const Line edge = [=](double th) { return lerp(t0, ear, pow(hair::near(th, left - 0.06, 0.95), 0.6)); };
      dome(c, "main", edge, [=] { return g; }, {}, 44, 20);
      piping(c, "pad", "head", [&](double f) { return V2{edge(f * TAU) + 0.004, f * TAU}; }, g - 0.001 * hs, 0.0042 * hs, 64, 5);
      peak(c, "brim", t0, g, {.r1 = 1.5, .reach = 50, .slope = 0.05, .droop = 0.02, .lift = 0.004});
      // an ear hole in the flap, a few vents in the crown, a plain disc in front
      const Pt e = onHead(c, ear + 0.13, left, (g + 0.0008 * hs) / hs);
      for (const auto& [a, b] : List<V2>{{0, 0.013}, {1, 0.006}}) ball(c.m("pad"), facing(e.p.clone().add(Vec3(0, a * -0.022 * hs, 0)), e.n, {b * hs, b * hs, 0.002 * hs}), hd, {.rows = 3, .cols = 12});
      for (const double s : {1, -1}) for (const double a : {0.5, 0.95}) {
        const Pt q = onHead(c, 0.93, FRONT + s * a, (g + 0.0006 * hs) / hs);
        ball(c.m("pad"), facing(q.p, q.n, {0.0072 * hs, 0.0072 * hs, 0.0014 * hs}), hd, {.rows = 3, .cols = 9});
      }
      if (!c.ragged()) {
        const Pt q = onHead(c, t0 + 0.09, FRONT, (g + 0.001 * hs) / hs);
        ball(c.m("badge"), facing(q.p, q.n, {0.016 * hs, 0.016 * hs, 0.002 * hs}), hd, {.rows = 3, .cols = 5});
      }
    },
  });

  registerPart({
    .id = "hockeysweater",
    .slot = "top",
    .filed = filed("machine-modern americas europe | modern"),
    .label = "Ice hockey sweater",
    .about = "A sweater big enough to go on over shoulder caps, elbow pads and a breastplate, laced at the neck and ringed with wide bands at the hem and the arms. Underneath there is somebody of ordinary size, who has lost a tooth.",
    .walks = {"performer", "guard", "labourer", "townsfolk"},
    .tags = {"outer", "ease", "sleeved", "thicksleeves"},
    .channels = {{"main", {.label = "Knit", .color = "#1f5a4a", .kind = "knit"}}, {"stripe", {.label = "Bands", .color = "#f0ede4", .kind = "knit"}}, {"second", {.label = "Second bands", .color = "#d9a32e", .kind = "knit"}}, {"lace", {.label = "Lace", .color = "#f0ede4"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer + 0.008;
      const Ease ease = torsoEase(c, 0.8, t.m("hips"), t.m("chest"), 0.024);
      const double hem = t.m("hips", -0.055);
      const Fit fit = [=, waist = t.m("waist")](double th, double tt) { return O + ease(th, tt) + 0.006 * smoothstep(waist, hem, tt); };
      const Line neck = [&t](double th) { return t.m("neckBase", -0.006 - 0.05 * max(0, 1 - abs(th - FRONT) / 0.4)); };
      c.loft("main", t, {.from = hem, .to = neck, .rows = 44, .cols = 52, .offset = raised(fit), .lipStart = 0.01, .lipEnd = 0.007});
      const auto hoop = [&](const char* ch, double a, double b) { c.loft(ch, t, {.from = hem + a / L, .to = hem + b / L, .cols = 52, .steps = 3, .offset = raised(fit, 0.0014), .tear = false}); };
      hoop("stripe", 0.035, 0.085);
      hoop("second", 0.05, 0.07);
      hoop("stripe", 0.1, 0.112);
      collarTrim(c, "stripe", neck, O + 0.001, 0.018);
      // the lace at the throat, and a plain shield on the breast
      for (int i = 0; i < 3; i++) for (const double s : {1, -1}) {
        if (c.ragged() && i == 1) continue;
        const double y = neck(FRONT) + (0.004 + 0.016 * i) / L;
        piping(c, "lace", t, [&](double f) { return V2{y + (0.012 * f) / L, FRONT + s * lerp(-0.12 - 0.03 * i, 0.12 + 0.03 * i, f)}; }, [&] { return O + 0.002; }, 0.0026, 5, 4);
      }
      const double y = t.m("chest", -0.05);
      const Pt q = on(t, y, FRONT, fit(FRONT, y) + 0.001);
      const auto shield = [](Vec3& p) {
        p.x *= 1 - 0.32 * pow(max(0, -p.y), 1.6);
        p.z -= 0.5 * p.x * p.x;
        if (p.y > 0) p.y *= 0.86;
      };
      ball(c.m("stripe"), facing(q.p, q.n, {0.07, 0.078, 0.009}), skinAt(t, y), {.rows = 6, .cols = 20, .warp = shield});
      ball(c.m("second"), facing(q.p.clone().addScaledVector(q.n, 0.0016), q.n, {0.07 * 0.72, 0.078 * 0.72, 0.009}), skinAt(t, y), {.rows = 6, .cols = 20, .warp = shield});
      bodyLines(c, "ink", fit, hem + 0.12 / L);
      // the caps under it make the shoulder; the elbow pad makes the arm
      const double w = arm.m("wrist", -0.02), el = arm.m("elbow"), a0 = arm.m("shoulder", -0.01);
      const Fit base = fitted(c, O - 0.004, {.tight = 0.004, .slack = 0.012, .folds = 0.004});
      const Fit sl = [=](double th, double tt) {
        return base(th, tt) + 0.024 * pow(max(0, sin(th)), 0.7) * smoothstep(a0 - 0.05 / AL, a0 + 0.02 / AL, tt) * (1 - smoothstep(a0 + 0.05 / AL, a0 + 0.16 / AL, tt)) + 0.01 * exp(-pow(((tt - el) * AL) / 0.06, 2));
      };
      fittedSleeves(c, "main", w, sl, {.ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const auto ring = [&](const char* ch, double a, double b) { c.loft(ch, c.tube("arm", side), {.from = arm.m("elbow", a), .to = arm.m("elbow", b), .cols = 26, .steps = 3, .offset = raised(sl, 0.0014), .tear = false}); };
        ring("stripe", 0.055, 0.115);
        ring("second", 0.073, 0.097);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", -0.03), c.t.torso.m("collar", -0.05)), armCover(c.t.armL.m("wrist", -0.025))); },
  });

  registerPart({
    .id = "hockeypants",
    .slot = "bottom",
    .filed = filed("machine-modern americas europe | modern"),
    .label = "Padded shorts & shin socks",
    .about = "Short stiff trousers stuffed at the hip, the thigh and the tail bone, and ringed stockings drawn on over plastic shin guards: they are made for falling, and for a puck of frozen rubber at the wrong height.",
    .walks = {"performer", "guard", "labourer", "townsfolk"},
    .tags = {"trousers", "bulky"},
    .channels = {
      {"main", {.label = "Nylon", .color = "#1c2a2a", .kind = "plastic"}},
      {"stripe", {.label = "Side stripe", .color = "#d9a32e", .kind = "plastic"}},
      {"sock", {.label = "Stockings", .color = "#1f5a4a", .kind = "knit"}},
      {"ring", {.label = "Rings", .color = "#f0ede4", .kind = "knit"}},
      {"lace", {.label = "Lace", .color = "#f0ede4"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const Tube& t = c.t.torso;
      const double B = LAYER.bottom + 0.004, L = leg.length, top = seat(c, "main", B + 0.002), end = leg.m("knee", -0.07);
      const Fit off = [=](double th, double t2) { return B + 0.006 + 0.02 * smoothstep(0.0, 0.12, t2) * (0.75 + 0.25 * near(th, FRONT, 1.6)) + 0.002 * sin(th * 3); };
      trouserLegs(c, "main", end, raised(off), 0.018, 30);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double o = outer(sgn), S = LAYER.under + 0.003, knee = leg.m("knee");
        c.loft("stripe", tube, {.from = leg.m("hip", 0.03), .to = end - 0.004 / L, .rows = 16, .cols = 4, .theta = V2{o - 0.2, o + 0.2}, .offset = raised(off, 0.0016), .tear = false});
        // the pads of the thigh, drawn as seams
        for (const double s : {0.65, 1.25}) {
          const double a = FRONT + (sgn > 0 ? -1 : 1) * (s - 0.95);
          strokes(c, "ink", tube, above(off, 0.0006), {{leg.m("hip", 0.07), end - 0.02 / L, a, a}}, {.width = 0.0018, .taper = false});
        }
        strokes(c, "ink", tube, above(off, 0.0006), {{leg.m("hip", 0.13), leg.m("hip", 0.13), 0, TAU}}, {.width = 0.0014, .taper = false, .n = 22});
        // stockings over a shin guard: a cup at the knee, a ridge down the shin
        const Fit pad = [=, k1 = leg.m("knee", 0.08), a0 = leg.m("ankle", -0.12), a1 = leg.m("ankle", -0.05)](double th, double t2) {
          return S + near(th, FRONT, 1.25) * (0.016 * exp(-pow(((t2 - knee) * L) / 0.055, 2)) + 0.013 * smoothstep(knee, k1, t2) * (1 - smoothstep(a0, a1, t2)));
        };
        c.loft("sock", tube, {.from = leg.m("knee", -0.14), .to = leg.m("ankle", -0.01), .rows = 34, .cols = 28, .offset = raised(pad)});
        for (const auto& [a, b] : c.ragged() && sgn > 0 ? List<V2>{{0.08, 0.12}} : List<V2>{{0.08, 0.12}, {0.15, 0.17}, {0.2, 0.24}})
          c.loft("ring", tube, {.from = leg.m("knee", a), .to = leg.m("knee", b), .cols = 28, .steps = 3, .offset = raised(pad, 0.0014), .tear = false});
        if (!c.torn()) for (const double y : {0.045, 0.29}) band(c, "lace", tube, leg.m("knee", y), leg.m("knee", y + 0.018), 0, 0, {.steps = 2, .offset = raised(pad, 0.0018), .tear = false});
      });
      band(c, "main", t, top - 0.03, top + 0.004, B, 0.0075);
      for (const double s : {1, -1}) piping(c, "lace", t, [&](double f) { return V2{top - 0.016 - (0.08 * f) / t.length, FRONT + s * (0.02 + 0.1 * f)}; }, B + 0.0085, 0.0026, 5, 4);
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(c.t.legL.m("ankle", -0.02))); },
  });

  registerPart({
    .id = "hockeyhelmet",
    .slot = "hat",
    .filed = filed("machine-modern americas europe | modern"),
    .label = "Ice hockey helmet",
    .about = "A hard helmet in two halves that slide on each other, with vents, a flap over each ear, a strip of clear plastic over the eyes and a chin strap nobody does up.",
    .walks = {"performer", "guard", "labourer", "townsfolk"},
    .channels = {{"main", {.label = "Shell", .color = "#1f5a4a", .kind = "plastic"}}, {"pad", {.label = "Vents, pads & strap", .color = "#15171a", .kind = "rubber"}}, {"visor", {.label = "Visor", .color = "#cfe4ea", .kind = "glass", .opacity = 0.3}}, {"screw", {.label = "Screws", .color = "#c5c8cb", .kind = "metal"}}},
    .hat = HatDef{.hair = "tuck", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const Tube& head = c.t.head;
      const Ease S = eggShell(c, 0.027);
      const double t0 = lineOf(c) - 0.02, ear = head.m("ears") - 0.12;
      const Line edge = [=](double th) {
        const double f = fromFront(th);
        return lerp(t0, lerp(ear, 0.3, smoothstep(105, 150, f)), smoothstep(48, 74, f));
      };
      c.loft("main", "head", {.from = edge, .to = 1, .rows = 24, .cols = 52, .offset = raised(S), .lipStart = 0.007, .tear = false});
      // the front half lies on the back one
      c.loft("main", "head", {.from = [=](double th) { return edge(th) + 0.02; }, .to = 0.97, .rows = 14, .cols = 28, .theta = V2{FRONT - 1.32, FRONT + 1.32}, .offset = raised(S, 0.0045 * hs), .lipStart = 0.003, .lipEnd = 0.004, .tear = false});
      for (const double s : {1, -1}) {
        for (const auto& [a, t1, t2] : List<V3>{{0.32, 0.82, 0.93}, {0.72, 0.8, 0.91}, {1.75, 0.72, 0.84}, {2.2, 0.62, 0.78}})
          c.loft("pad", "head", {.from = t1, .to = t2, .cols = 3, .steps = 3, .theta = V2{FRONT + s * a - 0.075, FRONT + s * a + 0.075}, .offset = raised(S, (a < 1.3 ? 0.0052 : 0.0008) * hs), .tear = false});
        const Vec3 e = shellAt(c, S, ear + 0.15, FRONT + s * 1.62, 0.001);
        ball(c.m("pad"), facing(e, Vec3(s, 0, 0), {0.018 * hs, 0.021 * hs, 0.002 * hs}), hd, {.rows = 3, .cols = 12});
        for (const double u : {1.0, 1.24}) {
          const Vec3 q = shellAt(c, S, t0 + 0.05, FRONT + s * u, 0.006);
          ball(c.m("screw"), facing(q, onHead(c, t0 + 0.05, FRONT + s * u).n, {0.0042 * hs, 0.0042 * hs, 0.002 * hs}), hd, {.rows = 3, .cols = 8});
        }
      }
      const Ease nose = noseClear(c);
      const Fit vis = [=](double th, double t) { return max(S(th, t) + 0.004 * hs, nose(th, t) + 0.012 * hs); };
      if (!c.torn()) {
        c.loft("visor", "head", {.from = [low = head.m("nose", 0.004)](double th) { return low + 0.05 * pow(abs(th - FRONT) / 1.1, 2); }, .to = t0 + 0.03, .rows = 8, .cols = 26, .theta = V2{FRONT - 1.1, FRONT + 1.1}, .offset = raised(vis), .tear = false});
        piping(c, "pad", "head", [&](double f) { return V2{t0 + 0.03, FRONT + lerp(-1.1, 1.1, f)}; }, vis, 0.0026 * hs, 24, 4);
      }
      if (!c.ragged()) sweep(c.m("pad"), points({-1.6, -1.3, -0.8, 0, 0.8, 1.3, 1.6}, [&](double a) { return onHead(c, lerp(-0.0, ear + 0.02, pow(abs(a) / 1.6, 1.6)) + 0.03, FRONT + a, 0.008).p; }), Girth(0.0016 * hs, 0.0058 * hs), hd, {.cols = 6, .up = Y});
    },
  });

  registerPart({
    .id = "gridjersey",
    .slot = "top",
    .filed = filed("modern americas | modern wasteland"),
    .label = "Gridiron jersey over pads",
    .about = "A tight nylon jersey stretched over shoulder pads the size of a yoke, short sleeves that end where the pads do, a number front and back and three stripes on each cap. The neck disappears, and with it any doubt about what the wearer is for.",
    .walks = {"performer", "guard", "labourer", "townsfolk"},
    .tags = {"outer", "halfsleeves", "thicksleeves"},
    .channels = {{"main", {.label = "Nylon", .color = "#5a1f2e", .kind = "plastic"}}, {"number", {.label = "Numbers", .color = "#f1ede2", .kind = "plastic"}}, {"stripe", {.label = "Stripes", .color = "#d6a531", .kind = "plastic"}}, {"pad", {.label = "Pads", .color = "#e6e6e2", .kind = "plastic"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer, hem = t.m("belt", -0.01);
      const auto high = [r0 = t.m("ribs", 0.0), r1 = t.m("chest", 0.07)](double tt) { return smoothstep(r0, r1, tt); };
      const Fit fit = [=](double th, double tt) { return O - 0.004 + 0.024 * high(tt) * (0.85 + 0.15 * abs(sin(th))); };
      const Line neck = [&t](double th) { return t.m("neckBase", -0.012 - 0.03 * max(0, 1 - abs(th - FRONT) / 0.6)); };
      c.loft("main", t, {.from = hem, .to = neck, .rows = 40, .cols = 52, .offset = raised(fit), .lipStart = 0.006, .lipEnd = 0.02});
      // the edge of the pads shows in the neck
      c.loft("pad", t, {.from = [=](double th) { return neck(th) - 0.02 / L; }, .to = [=](double th) { return neck(th) + 0.012 / L; }, .cols = 40, .steps = 5, .offset = [=](double k, double th) { return fit(th, neck(th)) - 0.01 + 0.006 * sin(PI * k); }, .lipEnd = 0.008, .tear = false});
      c.loft("stripe", t, {.from = [=](double th) { return neck(th) - 0.011 / L; }, .to = [=](double th) { return neck(th) + 0.002 / L; }, .cols = 48, .steps = 3, .offset = raised(fit, 0.0016), .tear = false});
      // forty-one: strokes as broad as a hand, in front and behind
      const auto num = [&](double mid, double y0, double y1, double s) {
        for (const auto& [u0, v0, u1, v1] : List<V4>{{-0.1, 1, -0.44, 0.36}, {-0.44, 0.36, -0.02, 0.36}, {-0.12, 0.7, -0.12, 0}, {0.3, 1, 0.3, 0}, {0.3, 1, 0.17, 0.8}})
          piping(c, "number", t, [&, u0 = u0, v0 = v0, u1 = u1, v1 = v1](double f) { return V2{lerp(y0, y1, lerp(v0, v1, f)), mid + s * lerp(u0, u1, f)}; }, [&](double th, double tt) { return fit(th, tt) - 0.006; }, 0.0125, 10, 6);
      };
      num(FRONT, t.m("chest", -0.095), t.m("chest", 0.03), -1);
      if (!c.torn()) num(BACK, t.m("chest", -0.1), t.m("chest", 0.04), -1);
      bodyLines(c, "ink", fit, hem);
      // the caps
      const double end = arm.m("bicep", 0.01), a0 = arm.m("shoulder", -0.02);
      const Fit base = fitted(c, O - 0.002, {.tight = 0.003, .slack = 0.004});
      const Fit sl = [=](double th, double tt) { return base(th, tt) + smoothstep(a0 - 0.06 / AL, a0 + 0.03 / AL, tt) * (0.012 + 0.036 * pow(max(0, sin(th)), 0.6)) * (1 - 0.35 * smoothstep(a0 + 0.07 / AL, end, tt)); };
      fittedSleeves(c, "main", end, sl, {.lip = 0.02, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        for (int i = 0; i < 3; i++)
          if (!(c.ragged() && i == 1)) c.loft(i == 1 ? "number" : "stripe", c.tube("arm", side), {.from = end - (0.02 + 0.016 * i) / AL, .to = end - (0.01 + 0.016 * i) / AL, .cols = 28, .steps = 2, .offset = raised(sl, 0.0014), .tear = false});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("belt", 0.0), c.t.torso.m("collar", -0.04)), armCover(c.t.armL.m("bicep", 0.0))); },
  });

  registerPart({
    .id = "gridpants",
    .slot = "bottom",
    .filed = filed("modern americas | modern wasteland"),
    .label = "Gridiron pants",
    .about = "Shining tight knee pants with pads at the thigh and the knee standing out under them, a stripe down the side, a lace at the front, long socks: there is nothing in them for anybody to take hold of.",
    .walks = {"performer", "guard", "labourer", "townsfolk"},
    .tags = {"trousers"},
    .channels = {
      {"main", {.label = "Stretch", .color = "#d9b25a", .kind = "plastic"}},
      {"stripe", {.label = "Stripes", .color = "#5a1f2e", .kind = "plastic"}},
      {"sock", {.label = "Socks", .color = "#5a1f2e", .kind = "knit"}},
      {"ring", {.label = "Rings", .color = "#f1ede2", .kind = "knit"}},
      {"lace", {.label = "Lace & belt", .color = "#f1ede2"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const Tube& t = c.t.torso;
      const double B = LAYER.bottom - 0.001, L = leg.length, top = seat(c, "main", B), end = leg.m("knee", 0.085), knee = leg.m("knee", 0.0), th0 = leg.m("hip", 0.14);
      const auto puff = [=](double th, double y, double a, double w, double m, double h) { return pow(max(0, near(th, a, w)), 0.5) * pow(max(0, 1 - pow(((y - m) * L) / h, 2)), 0.5); };
      const Fit off = [=](double th, double y) { return B + 0.0008 + 0.0075 * puff(th, y, FRONT, 0.75, th0, 0.085) + 0.0075 * puff(th, y, FRONT, 0.7, knee, 0.055); };
      trouserLegs(c, "main", end, raised(off), 0.004, 60);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double o = outer(sgn);
        for (const double e : {-0.13, 0.13}) c.loft("stripe", tube, {.from = leg.m("hip", 0.0), .to = end - 0.006 / L, .rows = 22, .cols = 3, .theta = V2{o + e - 0.07, o + e + 0.07}, .offset = raised(off, 0.0012), .tear = false});
        band(c, "main", tube, end - 0.016 / L, end + 0.003 / L, B, 0.003);
        sock(c, side, "sock", "ring", end - 0.004 / L, LAYER.under + 0.0014, c.ragged() ? List<V2>{} : List<V2>{{0.03, 0.042}, {0.05, 0.062}, {0.07, 0.082}});
        legLines(c, "ink", tube, sgn, off, end, {.knee = false, .stack = false});
      });
      band(c, "lace", t, top - 0.026, top - 0.004, B, 0.003);
      for (int i = 0; i < 3; i++) for (const double s : {1, -1}) {
        if (c.torn() && i == 1) continue;
        const double y = top - 0.032 - (0.018 * i) / t.length;
        piping(c, "lace", t, [&](double f) { return V2{y - (0.012 * f) / t.length, FRONT + s * lerp(-0.07, 0.07, f)}; }, B + 0.002, 0.0022, 4, 4);
      }
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(c.t.legL.m("ankle", 0.0))); },
  });

  registerPart({
    .id = "gridhelmet",
    .slot = "hat",
    .filed = filed("modern americas | modern scifi wasteland"),
    .label = "Helmet with a face cage",
    .about = "A thick round shell that takes in the whole head and the ears, a stripe over the crown, and bars of coated steel in front of the mouth: loud from the inside, and the reason that anybody dares to run at anybody like that.",
    .walks = {"performer", "guard", "labourer", "rogue", "townsfolk"},
    .tags = {"closed"},
    .channels = {{"main", {.label = "Shell", .color = "#d9b25a", .kind = "plastic"}}, {"stripe", {.label = "Stripe", .color = "#5a1f2e", .kind = "plastic"}}, {"bar", {.label = "Face cage", .color = "#e2e2de", .kind = "metal"}}, {"pad", {.label = "Padding & strap", .color = "#1a1a1d", .kind = "rubber"}}},
    .hat = HatDef{.hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const Tube& head = c.t.head;
      const Ease S = eggShell(c, 0.036);
      const double brow = head.m("brow") + 0.05, low = 0.07;
      const Line edge = [=](double th) {
        const double f = fromFront(th);
        return lerp(brow, low + 0.05 * smoothstep(120, 170, f), pow(smoothstep(50, 66, f), 0.8));
      };
      c.loft("main", "head", {.from = edge, .to = 1, .rows = 30, .cols = 72, .offset = raised(S), .lipStart = 0.012, .tear = false});
      const auto opening = [&](double f) {
        const double th = FRONT + f * TAU;
        return V2{edge(th) + 0.006, th};
      };
      piping(c, "pad", "head", opening, [&](double th, double t) { return S(th, t) - 0.004 * hs; }, 0.0052 * hs, 90, 5);
      // the stripe over the crown
      const auto crown = [&](double o) { return joined(points(spread(brow + 0.03, 1, 12), [&](double t) { return shellAt(c, S, t, FRONT, o); }), points(spread(0.985, low + 0.1, 16), [&](double t) { return shellAt(c, S, t, BACK, o); })); };
      if (!c.torn()) sweep(c.m("stripe"), crown(0.0006), Girth(0.017 * hs, 0.0022 * hs), hd, {.cols = 6, .caps = true, .up = X});
      for (const double s : {1, -1}) {
        const Vec3 e = shellAt(c, S, head.m("ears") + 0.0, FRONT + s * 1.72, 0.0008);
        ball(c.m("pad"), facing(e, Vec3(s, 0, 0), {0.0125 * hs, 0.0125 * hs, 0.002 * hs}), hd, {.rows = 3, .cols = 12});
        ball(c.m("bar"), facing(shellAt(c, S, 0.36, FRONT + s * 1.2, 0.002), onHead(c, 0.36, FRONT + s * 1.2).n, {0.006 * hs, 0.006 * hs, 0.003 * hs}), hd, {.rows = 3, .cols = 8});
      }
      // the cage: three bars across and two down
      const Ease nose = noseClear(c);
      const auto F = [&](double th, double t) {
        Pt q = onHead(c, t, th, 0);
        return q.p.addScaledVector(q.n, max(S(th, t) + 0.004 * hs, nose(th, t) + 0.016 * hs) + 0.02 * near(th, FRONT, 1.2) * hs);
      };
      for (const auto& [t, w] : List<V2>{{0.44, 1.12}, {0.25, 1.12}, {0.09, 0.95}})
        if (!(c.ragged() && t == 0.44)) sweep(c.m("bar"), points(spread(-w, w, 17), [&, t = t, w = w](double a) { return F(FRONT + a, t - 0.03 * (1 - abs(a) / w)); }), 0.0046 * hs, hd, {.cols = 6, .caps = true});
      for (const double s : {1, -1}) sweep(c.m("bar"), points(spread(0.41, 0.07, 7), [&](double t) { return F(FRONT + s * 0.3, t); }), 0.0044 * hs, hd, {.cols = 6, .caps = true});
      if (!c.torn()) sweep(c.m("pad"), points({-1.4, -1.0, -0.5, 0, 0.5, 1.0, 1.4}, [&](double a) { return onHead(c, 0.04 + 0.12 * pow(abs(a) / 1.4, 2), FRONT + a, 0.007 + 0.004 * near(a, 0, 0.5)).p; }), Girth(0.002 * hs, 0.0062 * hs), hd, {.cols = 6, .up = Y});
    },
  });

  registerPart({
    .id = "anorak",
    .slot = "top",
    .filed = filed("modern scifi"),
    .label = "Snowboard anorak",
    .about = "A long loose pull-on jacket in two loud colours, half a zip at the neck, one big pocket across the belly, a skirt inside to keep the snow out and a hood that goes over a helmet. It is two sizes too large on purpose.",
    .walks = {"traveller", "rogue", "townsfolk", "performer"},
    .tags = {"outer", "ease", "sleeved", "thicksleeves"},
    .channels = {{"main", {.label = "Lower half", .color = "#2f7f86", .kind = "plastic"}}, {"top", {.label = "Shoulders & hood", .color = "#e8803a", .kind = "plastic"}}, {"trim", {.label = "Zips & cords", .color = "#1c1f24", .kind = "rubber"}}, {"pass", {.label = "Lift pass", .color = "#f3f1ea", .kind = "plastic"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer + 0.003;
      const Ease ease = torsoEase(c, 0.8, t.m("hips"), t.m("chest"), 0.02);
      const double hem = t.m("hips", -0.06);
      const Fit fit = [=, waist = t.m("waist"), chest = t.m("chest")](double th, double tt) { return O + ease(th, tt) + 0.003 * sin(th * 3 + tt * 18) * (1 - smoothstep(waist, chest, tt)); };
      const Line neck = [&t](double th) { return t.m("neckBase", 0.002 - 0.014 * near(th, FRONT, 0.5)); };
      const Line yoke = [&t](double th) { return t.m("chest", -0.035 + 0.05 * abs(cos(th))); };
      c.loft("main", t, {.from = hem, .to = [=](double th) { return yoke(th) + 0.01 / L; }, .rows = 30, .cols = 48, .offset = raised(fit), .lipStart = 0.009});
      c.loft("top", t, {.from = yoke, .to = neck, .rows = 20, .cols = 48, .offset = raised(fit, 0.0016), .lipStart = 0.003, .lipEnd = 0.007});
      // half a zip with a flap, and the pocket right across
      const double z0 = t.m("chest", -0.06), z1 = neck(FRONT) - (c.torn() ? 0.07 : 0.006) / L;
      ridge(c, "trim", t, z0, z1, FRONT, 0.075, raised(fit, 0.0012), 0.0034, 30);
      const double p0 = t.m("belt", -0.05), p1 = t.m("waist", 0.01);
      c.loft("top", t, {.from = p0, .to = p1, .rows = 8, .cols = 20, .theta = V2{FRONT - 0.82, FRONT + 0.82}, .offset = raised(fit, 0.0052), .lipStart = 0.004, .lipEnd = 0.004, .tear = false});
      c.loft("main", t, {.from = p1 - 0.045 / L, .to = p1 + 0.012 / L, .rows = 4, .cols = 20, .theta = V2{FRONT - 0.84, FRONT + 0.84}, .offset = raised(fit, 0.0086), .lipStart = 0.004, .tear = false});
      for (const double s : {1, -1}) button(c, "trim", p1 - 0.03 / L, FRONT + s * 0.6, fit(FRONT + s * 0.6, p1) + 0.0105, 0.006);
      for (const double s : {1, -1}) piping(c, "trim", t, [&](double f) { return V2{neck(FRONT) - (0.006 + 0.075 * f) / L, FRONT + s * (0.2 + 0.03 * f)}; }, above(fit, 0.0046), 0.0025, 6, 5);
      if (!c.ragged()) {
        const double y = t.m("belt", -0.07);
        const Pt q = on(t, y, FRONT + 1.05, fit(FRONT + 1.05, y) + 0.004);
        sweep(c.m("trim"), {q.p.clone().add(Vec3(0, 0.03, 0)), q.p.clone().add(Vec3(0, 0.0, 0.004))}, 0.002, skinAt(t, y), {.cols = 4});
        ball(c.m("pass"), facing(q.p.clone().add(Vec3(0, -0.03, 0.004)), q.n, {0.021, 0.031, 0.0014}), skinAt(t, y), {.rows = 3, .cols = 8, .warp = squared});
      }
      bodyLines(c, "ink", fit, hem + 0.02 / L);
      restingHood(c, "top", neck, O + 0.002, {}, 1.1);
      const double w = arm.m("wrist", -0.002);
      const Fit sl = fitted(c, O - 0.002, {.tight = 0.005, .slack = 0.012, .folds = 0.006});
      fittedSleeves(c, "main", w, sl, {.ink = "ink", .neck = neck, .halves = Halves{.L = "top", .R = "top"}});
      c.sides([&](Side side, double, SideBone) { band(c, "trim", c.tube("arm", side), w - 0.035 / AL, w - 0.012 / AL, sl(0, w) + 0.001, 0.003); });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", -0.03), c.t.torso.m("collar", -0.03)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "snowtrousers",
    .slot = "bottom",
    .filed = filed("modern scifi"),
    .label = "Baggy snow trousers",
    .about = "Wide waterproof trousers with a zip up the outside of each leg, a pocket on the thigh and a gaiter that shuts over the boot; the seat is patched, because that is where one sits, half way down, to do up the bindings.",
    .walks = {"traveller", "rogue", "townsfolk", "performer"},
    .tags = {"trousers", "bulky"},
    .channels = {{"main", {.label = "Shell", .color = "#4a4a52", .kind = "plastic"}}, {"panel", {.label = "Seat, knees & flaps", .color = "#33333a", .kind = "plastic"}}, {"zip", {.label = "Zips", .color = "#e8803a", .kind = "plastic"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const Tube& t = c.t.torso;
      const double B = LAYER.bottom + 0.002, L = leg.length, top = seat(c, "main", B + 0.002), end = leg.m("ankle", 0.02), knee = leg.m("knee", 0.01);
      const Ease fold = creases(leg, knee, BACK, 0.006);
      const Fit off = [=](double th, double y) {
        const double k = y / end, x = (y * L) / 0.05 + 0.26 * sin(th);
        return B + 0.004 + 0.02 * smoothstep(0.05, 0.6, k) + (y > 0 ? fold(th, y) : 0) + 0.008 * smoothstep(0.8, 0.9, k) * (1 - smoothstep(0.96, 0.99, k)) * pow(x - floor(x), 1.4);
      };
      trouserLegs(c, "main", end, raised(off), 0.01, finer(leg, knee, 30, 0.14), c.torn());
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double o = outer(sgn);
        piping(c, "zip", tube, [&](double f) { return V2{lerp(leg.m("hip", 0.03), end - 0.02 / L, f), o}; }, above(off, 0.0008), 0.0034, 40, 5);
        for (const double s : {-1, 1}) strokes(c, "ink", tube, above(off, 0.0006), {{leg.m("hip", 0.03), end - 0.02 / L, o + s * 0.08, o + s * 0.08}}, {.width = 0.0013, .taper = false, .n = 24});
        const double a = FRONT - sgn * 0.62;
        c.loft("panel", tube, {.from = leg.m("hip", 0.13), .to = leg.m("hip", 0.25), .rows = 6, .cols = 8, .theta = V2{a - 0.42, a + 0.42}, .offset = raised(off, 0.0042), .lipStart = 0.003, .lipEnd = 0.003, .tear = false});
        c.loft("main", tube, {.from = leg.m("hip", 0.118), .to = leg.m("hip", 0.16), .rows = 3, .cols = 8, .theta = V2{a - 0.45, a + 0.45}, .offset = raised(off, 0.0075), .lipEnd = 0.004, .tear = false});
        if (!(c.ragged() && sgn < 0)) c.loft("panel", tube, {.from = leg.m("knee", -0.075), .to = leg.m("knee", 0.085), .rows = 9, .cols = 12, .theta = V2{FRONT - 0.72, FRONT + 0.72}, .offset = raised(off, 0.0018), .lipStart = 0.002, .lipEnd = 0.002, .tear = false});
        legLines(c, "ink", tube, sgn, off, end, {.knee = false, .stack = true});
      });
      c.loft("panel", t, {.from = 0.02, .to = top * 0.62, .rows = 14, .cols = 20, .theta = V2{BACK - 0.95, BACK + 0.95}, .offset = [=] { return B + 0.0036; }, .tear = false});
      band(c, "panel", t, top - 0.034, top + 0.003, B, 0.0055);
      button(c, "zip", top - 0.016, FRONT, B + 0.0062, 0.008);
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(c.t.legL.m("ankle", c.torn() ? -0.05 : 0.0))); },
  });

  registerPart({
    .id = "snowhelmet",
    .slot = "hat",
    .filed = filed("modern scifi"),
    .label = "Snow helmet & goggles",
    .about = "A plain round helmet with soft flaps over the ears and a pair of big goggles pushed up on the front of it, their mirrored pane full of somebody else's mountain.",
    .walks = {"traveller", "rogue", "townsfolk", "performer"},
    .channels = {{"main", {.label = "Shell", .color = "#23262c", .kind = "plastic"}}, {"pad", {.label = "Flaps & strap", .color = "#3a3f47", .kind = "felt"}}, {"frame", {.label = "Goggle frame", .color = "#e8803a", .kind = "plastic"}}, {"lens", {.label = "Goggle pane", .color = "#5a7fc0", .kind = "glass"}}},
    .hat = HatDef{.hair = "tuck", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const Ease S = eggShell(c, 0.027);
      const double t0 = lineOf(c) - 0.035, low = 0.2;
      c.loft("main", "head", {.from = [=](double th) { return lerp(t0, 0.42, smoothstep(60, 100, fromFront(th))); }, .to = 1, .rows = 26, .cols = 52, .offset = raised(S), .lipStart = 0.007, .tear = false});
      for (const double s : {1, -1}) {
        if (c.torn() && s > 0) continue;
        const double ear = FRONT + s * 1.62;
        c.loft("pad", "head", {.from = [=](double th) { return low + 0.12 * pow(abs(th - ear) / 0.5, 2); }, .to = 0.5, .rows = 7, .cols = 12, .theta = V2{ear - 0.5, ear + 0.5}, .offset = [=](double, double th, double t) { return max(S(th, t) - 0.006 * hs, 0.012 * hs); }, .lipStart = 0.004, .tear = false});
      }
      // the strap round it and the goggles on the brow
      const double y = t0 + 0.115, w = 0.92;
      c.loft("pad", "head", {.from = y - 0.045, .to = y + 0.045, .cols = 40, .steps = 3, .theta = V2{FRONT + w, FRONT + TAU - w}, .offset = raised(S, 0.0022 * hs), .tear = false});
      const auto P = [&](double u, double v, double o) {
        const double q = 1 - 0.16 * near(u, 0, 0.3) * (v < 0 ? 1 : 0);
        return shellAt(c, S, y + v * 0.115 * q, FRONT + u * w, o);
      };
      const auto pane = [&](const char* ch, double k, double o) {
        const auto at = [&](double u, double v, Vec3& q) {
          const double a = u * 2 - 1, b = v * 2 - 1, r = pow(max(0, 1 - pow(abs(a), 5)), 0.35);
          q = P(a * k, b * k * r, o + 0.005 * (1 - b * b) * (1 - a * a * a * a));
        };
        sheet(c.m(ch), 8, 20, at, [&] { return hd; }, Vec3(0, 0.3, 1));
      };
      pane("frame", 1, 0.016);
      List<double> around = spread(0, TAU, 45);
      around.pop_back();
      const auto edge = [&](double a) {
        const double cx = sign(cos(a)) * pow(abs(cos(a)), 0.55), sy = sign(sin(a)) * pow(abs(sin(a)), 0.6);
        return P(cx, sy * pow(max(0, 1 - pow(abs(cx), 9)), 0.3), 0.011);
      };
      sweep(c.m("frame"), points(around, edge), Girth(0.0085 * hs, 0.0055 * hs), hd, {.closed = true, .cols = 7});
      pane("lens", 0.86, 0.02);
    },
  });

  registerPart({
    .id = "snowboard",
    .slot = "back",
    .filed = filed("modern"),
    .label = "Snowboard",
    .about = "A board for the snow carried slantwise on the back, its two bindings outward, turned up at both ends and covered in stickers of nothing in particular.",
    .walks = {"traveller", "rogue", "performer", "townsfolk"},
    .channels = {
      {"main", {.label = "Base", .color = "#e8803a", .kind = "plastic"}},
      {"top", {.label = "Top sheet", .color = "#24446a", .kind = "plastic"}},
      {"art", {.label = "Stripes", .color = "#f0e9d6", .kind = "plastic"}},
      {"binding", {.label = "Bindings", .color = "#1b1c20", .kind = "rubber"}},
      {"metal", {.label = "Buckles", .color = "#b9bdc2", .kind = "metal"}},
      {"strap", {.label = "Strap", .color = "#2a2b2e"}},
    },
    .build = [](Ctx& c) {
      baldric(c, "strap", "metal", 0.014);
      const Skin& chest = c.rigid(Chest);
      const Mat4 M = slung(c, 0.016, 0.06, 12 * DEG, 0);
      const auto sq = [](double v, double e) { return sign(v) * pow(abs(v), e); };
      const auto tip = [](const Vec3& q) { return max(0, abs(q.y) - 0.76) / 0.24; };
      const double H = 0.62;
      const auto board = [&](Vec3& q) {
        q.set(sq(q.x, 0.5), sq(q.y, 0.8), sq(q.z, 0.3));
        q.x *= 1 - 0.14 * (1 - q.y * q.y);
        const double e = tip(q);
        q.z -= 9 * e * e;
      };
      const auto sheetOn = [&](Vec3& q) {
        board(q);
        const double e = tip(q);
        q.z -= 2.4 * e * e;
      };
      ball(c.m("main"), M.clone().multiply(xf({0, 0, 0}, {0, 0, 0}, {0.128, H, 0.005})), chest, {.rows = 20, .cols = 16, .warp = board});
      ball(c.m("top"), M.clone().multiply(xf({0, 0, -0.0035}, {0, 0, 0}, {0.122, H - 0.006, 0.004})), chest, {.rows = 20, .cols = 16, .warp = sheetOn});
      const auto at = [&](double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(M); };
      for (const double y : {-0.06, 0.0, 0.06})
        if (!(c.ragged() && y == 0)) sweep(c.m("art"), {at(-0.09, y - 0.05, -0.0085), at(0.09, y + 0.05, -0.0085)}, Girth(0.011, 0.0012), chest, {.cols = 5, .caps = true, .up = Y});
      for (const double s : {1, -1}) {
        if (c.torn() && s < 0) continue;
        const double y = s * 0.24;
        const auto plate = [&](Vec3& q) { q.x = sq(q.x, 0.6), q.y = sq(q.y, 0.6); };
        ball(c.m("binding"), M.clone().multiply(xf({0, y, -0.013}, {0, 0, 0.2 * s}, {0.082, 0.045, 0.007})), chest, {.rows = 5, .cols = 14, .warp = plate});
        sweep(c.m("binding"), {at(-0.076, y + 0.03, -0.016), at(-0.1, y + 0.035, -0.06), at(-0.092, y + 0.0, -0.105), at(-0.1, y + -0.035, -0.06), at(-0.076, y + -0.03, -0.016)}, Girth(0.0055, 0.013), chest, {.cols = 7, .caps = true});
        for (const auto& [x, z] : List<V2>{{-0.02, -0.062}, {0.05, -0.044}}) {
          sweep(c.m("binding"), {at(x, y + 0.042, -0.014), at(x + 0.004, y + 0.034, z), at(x + 0.004, y + 0.0, z - 0.012), at(x + 0.004, y + -0.034, z), at(x, y + -0.042, -0.014)}, Girth(0.0028, 0.011), chest, {.cols = 6, .caps = true, .up = X});
          ball(c.m("metal"), facing(at(x + 0.004, y + 0.026, z - 0.008), Vec3(0, 0, -1), {0.011, 0.007, 0.004}), chest, {.rows = 4, .cols = 8});
        }
      }
    },
  });

  registerPart({
    .id = "ridinghat",
    .slot = "hat",
    .filed = filed("steam-modern europe | modern"),
    .label = "Riding hat",
    .about = "A hard round hat under black velvet with a small peak, a button on top where the seams meet and a flat bow at the back, its harness of straps buckled under the chin.",
    .walks = {"gentry", "performer", "townsfolk"},
    .channels = {{"main", {.label = "Velvet", .color = "#17171c", .kind = "felt"}}, {"brim", {.label = "Peak", .color = "#17171c", .kind = "felt"}}, {"strap", {.label = "Harness & bow", .color = "#2a2320", .kind = "leather"}}, {"metal", {.label = "Buckles", .color = "#c9b37a", .kind = "metal"}}, {"ink", INK}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double t0 = lineOf(c) - 0.045, g = max(gapOf(c, t0), 0.012 * hs) + 0.004 * hs;
      const Mat4 m = bandFrame(c, t0, g);
      dome(c, "main", [=] { return t0; }, [=](double k) { return g + 0.004 * hs * sin(PI * k); }, {}, 40, 18);
      peak(c, "brim", t0, g, {.r1 = 1.34, .reach = 46, .slope = 0.03, .droop = 0.014, .lift = 0.006});
      lathe(c.m("strap"), {{1.0, -0.001}, {1.02, 0.002}, {1.018, 0.017}, {1.0, 0.02}}, m, hd, {.cols = 36});
      for (int i = 0; i < 6; i++) piping(c, "ink", "head", [&](double f) { return V2{lerp(t0 + 0.05, 0.995, f), FRONT + ((i + 0.5) / 6) * TAU}; }, g + 0.003 * hs, 0.0009 * hs, 12, 3);
      const Vec3 top = onHead(c, 1, FRONT, (g + 0.004 * hs) / hs).p;
      ball(c.m("main"), xf(top.toArray(), {0, 0, 0}, {0.0125 * hs, 0.007 * hs, 0.0125 * hs}), hd, {.rows = 5, .cols = 10});
      const Pt b = onHead(c, t0 + 0.03, BACK, (g + 0.007 * hs) / hs);
      for (const double s : {1, -1}) ball(c.m("strap"), facing(b.p.clone().add(Vec3(s * 0.02 * hs, 0, 0)), b.n, {0.019 * hs, 0.009 * hs, 0.004 * hs}, s * 0.12), hd, {.rows = 4, .cols = 9});
      if (c.torn()) return;
      // the straps: before and behind each ear to a buckle under the jaw, and round the chin
      for (const double s : {1, -1}) {
        const Vec3 j = onHead(c, 0.17, FRONT + s * 1.32, 0.007).p;
        for (const double a : {1.16, 1.98})
          sweep(c.m("strap"), {onHead(c, t0, FRONT + s * a, g / hs).p, onHead(c, 0.44, FRONT + s * lerp(a, 1.32, 0.35), 0.012 + (a > 1.5 ? 0.012 : 0)).p, j}, Girth(0.0014 * hs, 0.0048 * hs), hd, {.cols = 5, .up = X});
        ball(c.m("metal"), facing(j, Vec3(s, 0, 0.3).normalize(), {0.0072 * hs, 0.0072 * hs, 0.003 * hs}), hd, {.rows = 3, .cols = 8});
      }
      sweep(c.m("strap"), points({-1.32, -0.9, -0.45, 0, 0.45, 0.9, 1.32}, [&](double a) { return onHead(c, 0.02 + 0.15 * pow(abs(a) / 1.32, 2), FRONT + a, 0.006).p; }), Girth(0.0014 * hs, 0.0048 * hs), hd, {.cols = 5, .up = Y});
    },
  });

  registerPart({
    .id = "jodhpurs",
    .slot = "bottom",
    .filed = filed("steam-modern europe southasia | modern"),
    .label = "Riding breeches",
    .about = "Breeches that stand out at the thigh like a pair of ears and are close as a stocking from the knee down, with leather let in where they meet the saddle: from a princely state in the desert to every pony club in the rain.",
    .walks = {"gentry", "guard", "performer", "traveller"},
    .tags = {"trousers", "full"},
    .channels = {{"main", {.label = "Twill", .color = "#d8c79f"}}, {"patch", {.label = "Leather patches", .color = "#a88455", .kind = "leather"}}, {"belt", {.label = "Belt", .color = "#3a2618", .kind = "leather"}}, {"buckle", {.label = "Buckle & buttons", .color = "#c9b37a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const Tube& t = c.t.torso;
      const double B = LAYER.bottom, L = leg.length, top = seat(c, "main", B), end = leg.m("ankle", -0.03), knee = leg.m("knee", 0.0);
      const Ease fold = creases(leg, knee, BACK, 0.002);
      // the wings: outward from the hip, gone above the knee
      const auto wing = [=, w0 = leg.m("hip", -0.03), w1 = leg.m("knee", -0.05)](double sgn, double th, double y) { return 0.062 * pow(near(th, outer(sgn), 1.15), 1.4) * pow(max(0, sin(PI * smoothstep(w0, w1, y))), 1.1); };
      const auto off = [=](double sgn, double th, double y) { return B + 0.0012 + wing(sgn, th, y) + (y > 0 ? 0.5 * fold(th, y) : 0); };
      trouserLegs(c, "main", end, [=](double, double th, double y, double sgn) { return off(sgn, th, y); }, 0.004, finer(leg, knee, 30, 0.12));
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const Fit f = [=](double th, double y) { return off(sgn, th, y); };
        const double inn = outer(-sgn), o = outer(sgn);
        c.loft("patch", tube, {.from = leg.m("knee", -0.12), .to = leg.m("knee", 0.09), .rows = 14, .cols = 16, .theta = V2{inn - 1.05, inn + 1.05}, .offset = raised(f, 0.0016), .tear = false});
        for (int i = 0; i < 4; i++) {
          if (c.ragged() && i == 2) continue;
          const double y = leg.m("knee", 0.1 + 0.022 * i), a = FRONT + (o == 0 ? -0.95 : 0.95);
          rivets(c, "buckle", tube, y, {a}, f(a, y) + 0.0008, 0.0042);
        }
        const double shin = FRONT + (o == 0 ? -1.1 : 1.1);
        strokes(c, "ink", tube, above(f, 0.0006), {
          {leg.m("hip", 0.02), leg.m("knee", -0.03), o, o},
          {leg.m("knee", 0.06), end - 0.01 / L, shin, shin},
          {leg.m("hip", 0.12), leg.m("knee", -0.08), o + 0.5, o + 0.16},
          {leg.m("hip", 0.12), leg.m("knee", -0.08), o - 0.5, o - 0.16},
        }, {.width = 0.0016, .taper = false, .n = 16});
      });
      tailoring(c, "main", top, B, {.loops = true, .ink = "ink"});
      band(c, "belt", t, top - 0.03, top - 0.004, B, 0.003);
      const Pt b = on(t, top - 0.017, FRONT, B + 0.005);
      ball(c.m("buckle"), facing(b.p, b.n, {0.018, 0.0135, 0.003}), skinAt(t, top), {.rows = 3, .cols = 8, .warp = squared});
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(c.t.legL.m("ankle", -0.03))); },
  });

  registerPart({
    .id = "fencingjacket",
    .slot = "top",
    .filed = filed("steam-modern europe | modern"),
    .label = "Fencing jacket",
    .about = "A white jacket of cloth a blade does not go through, buckled down one side, close to the throat, cut to a point below the belt with a strap between the legs, and on the arm that holds the weapon a second skin of cloth.",
    .walks = {"gentry", "performer", "learned", "townsfolk"},
    .tags = {"outer", "thicksleeves"},
    .channels = {{"main", {.label = "Canvas", .color = "#f4f2ea"}}, {"trim", {.label = "Straps & edging", .color = "#c9c6ba"}}, {"metal", {.label = "Buckles", .color = "#b9bdc2", .kind = "metal"}}, {"target", {.label = "Target cloth", .color = "#d2d6d8", .kind = "metal"}}, {"ink", inkOf("#6f7278")}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.004, nk = t.m("neckBase", 0.002);
      const Fit fit = [=] { return O; };
      const Line hem = [&t](double th) { return t.m("hips", 0.03 - 0.075 * pow(near(th, FRONT, 0.9), 1.3)); };
      c.loft("main", t, {.from = hem, .to = [=] { return nk; }, .rows = 38, .cols = 48, .offset = O, .lipStart = 0.006});
      c.loft("main", t, {.from = nk - 0.008 / L, .to = t.m("neckMid", 0.01), .cols = 36, .steps = 6, .offset = [=](double k) { return lerp(O, 0.0095, k); }, .lipEnd = 0.005, .tear = false});
      // the lap down the weapon side, three straps with buckles over it
      const double e = FRONT - 0.7;
      ridge(c, "main", t, hem(e) + 0.01 / L, nk - 0.004 / L, e, 0.035, raised(fit), 0.003, 34);
      for (int i = 0; i < 4; i++) {
        if (c.ragged() && i == 1) continue;
        const double y = lerp(t.m("belt", 0.03), t.m("chest", 0.06), double(i) / 3);
        band(c, "trim", t, y - 0.008 / L, y + 0.008 / L, O + 0.003, 0.002, {.cols = 6, .theta = V2{e - 0.2, e + 0.2}, .tear = false});
        const Pt q = on(t, y, e + 0.05, O + 0.0068);
        ball(c.m("metal"), facing(q.p, q.n, {0.0105, 0.0115, 0.0025}), skinAt(t, y), {.rows = 3, .cols = 8, .warp = squared});
      }
      // the target: a paler vest over the trunk
      if (!c.torn()) {
        const Line arms = [&t](double th) { return t.m("collar", 0.0 - 0.13 * (near(th, 0, 1.0) + near(th, PI, 1.0))); };
        c.loft("target", t, {.from = [=, low = t.m("belt", -0.03)](double th) { return max(hem(th) + 0.012 / L, low); }, .to = [=](double th) { return min(arms(th), nk - 0.01 / L); }, .rows = 26, .cols = 44, .theta = V2{e + 0.06, e + TAU - 0.06}, .offset = [=] { return O + 0.0018; }, .lipStart = 0.002, .lipEnd = 0.002, .tear = false});
      }
      c.loft("trim", t, {.from = [=](double th) { return hem(th) - 0.001 / L; }, .to = [=](double th) { return hem(th) + 0.01 / L; }, .cols = 52, .steps = 3, .offset = [=](double k) { return O + 0.0006 + 0.0016 * sin(PI * k); }, .tear = false});
      bodyLines(c, "ink", [=] { return O + 0.0016; }, t.m("belt", 0.0));
      const double w = arm.m("wrist", -0.006);
      const Fit sl = fitted(c, O - 0.002, {.tight = 0.003, .slack = 0.005, .folds = 0.003});
      fittedSleeves(c, "main", w, sl, {.ink = "ink", .neck = [=] { return nk; }});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        band(c, "trim", tube, w - 0.02 / AL, w + 0.002 / AL, sl(0, w) + 0.0004, 0.002);
        if (side == Side::R) c.loft("trim", tube, {.from = arm.m("shoulder", 0.05), .to = arm.m("elbow", 0.03), .rows = 12, .cols = 12, .theta = V2{150 * DEG, 330 * DEG}, .offset = raised(sl, 0.0014), .tear = false});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.03), c.t.torso.m("neckBase", -0.004)), armCover(c.t.armL.m("wrist", -0.008))); },
  });

  registerPart({
    .id = "fencingmask",
    .slot = "mask",
    .filed = filed("steam-modern europe | modern"),
    .label = "Fencing mask",
    .about = "A mask of fine steel mesh over the whole face with a stiff white bib below it for the throat: two people in these look alike from the first salute, and only their feet give them away.",
    .walks = {"gentry", "performer", "learned", "townsfolk"},
    .tags = {"rigid", "eyes"},
    .channels = {{"main", {.label = "Mesh", .color = "#2a2d31", .kind = "metal"}}, {"wire", {.label = "Wires", .color = "#8f959b", .kind = "metal"}}, {"bib", {.label = "Bib & rim", .color = "#f1efe7"}}},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const Ease nose = noseClear(c), S = eggShell(c, 0.03);
      const double W = 1.42, top = 0.86;
      const Fit F = [=, &c](double th, double t) { return max(S(th, t), nose(th, t) + 0.014 * hs, hairOffsetAt(c, t, th) + 0.004 * hs) + 0.02 * hs * near(th, FRONT, 1.25) * sin(PI * clamp(t / top, 0, 1)); };
      const Line up = [=](double th) { return top - 0.12 * pow(abs(th - FRONT) / W, 3); };
      c.loft("main", "head", {.from = 0.05, .to = up, .rows = 16, .cols = 34, .theta = V2{FRONT - W, FRONT + W}, .offset = raised(F), .tear = false});
      // the mesh, drawn as a grid of wires that stand on it
      for (int i = 1; i < 12; i++) {
        if (c.ragged() && i == 7) continue;
        const double a = FRONT + lerp(-W, W, double(i) / 12);
        piping(c, "wire", "head", [&](double f) { return V2{lerp(0.06, up(a) - 0.01, f), a}; }, above(F, 0.0004 * hs), 0.0013 * hs, 14, 3);
      }
      for (int i = 1; i < 11; i++) {
        if (c.ragged() && i == 4) continue;
        const double t = lerp(0.05, top - 0.03, double(i) / 11);
        piping(c, "wire", "head", [&](double f) { return V2{t, lerp(FRONT - W + 0.02, FRONT + W - 0.02, f)}; }, above(F, 0.0004 * hs), 0.0013 * hs, 26, 3);
      }
      List<Vec3> rim;
      const auto turn = [&](double t, double a) {
        Pt q = onHead(c, t, a, 0);
        rim.push_back(q.p.addScaledVector(q.n, F(a, t)));
      };
      for (const double u : spread(-1, 1, 20)) turn(0.05, FRONT + u * W);
      for (const double v : spread(0.12, 0.92, 8)) turn(lerp(0.05, up(FRONT + W), v), FRONT + W);
      for (const double u : spread(1, -1, 20)) turn(up(FRONT + u * W), FRONT + u * W);
      for (const double v : spread(0.92, 0.12, 8)) turn(lerp(0.05, up(FRONT - W), v), FRONT - W);
      sweep(c.m("bib"), rim, 0.0058 * hs, hd, {.closed = true, .cols = 6});
      // the bib: down over the throat, moving with the head
      const double G0 = topGap(c) + 0.014;
      const Tube& t = c.t.torso;
      const auto bib = [&](double u, double v, Vec3& q) {
        const double a = FRONT + (u * 2 - 1) * lerp(1.15, 0.8, v);
        Pt p = onHead(c, 0.06, a, 0);
        const Vec3 s = p.p.addScaledVector(p.n, F(a, 0.06)), low = on(t, t.m("collar", -0.045), a, G0 + 0.012).p;
        q.copy(s).lerp(low, v * (1 - 0.25 * pow(abs(u * 2 - 1), 2.4)));
        q.z += 0.018 * sin(PI * v) * near(a, FRONT, 1.1);
      };
      sheet(c.m("bib"), 8, 20, bib, [&] { return hd; }, Vec3(0, 0, 1));
      // the spring over the back of the head
      const auto spring = [&](double f) {
        const auto [y, a] = f < 0.4 ? V2{lerp(top, 1, f / 0.4), FRONT} : V2{lerp(1, 0.55, (f - 0.4) / 0.6), BACK};
        Pt p = onHead(c, y, a, 0);
        return p.p.addScaledVector(p.n, max(hairOffsetAt(c, y, a), S(a, y) * 0.4) + 0.004 * hs);
      };
      if (!c.torn()) sweep(c.m("main"), points(spread(0, 1, 11), spring), Girth(0.011 * hs, 0.0016 * hs), hd, {.cols = 6, .caps = true, .up = X});
    },
  });

  registerPart({
    .id = "motoarmour",
    .slot = "harness",
    .filed = filed("modern scifi wasteland"),
    .label = "Motocross armour",
    .about = "A breastplate and a back plate of moulded plastic with vents, a cup on each shoulder, hung on straps over the jersey: what the track throws up with the wheel in front hits this instead.",
    .walks = {"rogue", "performer", "traveller", "labourer"},
    .tags = {"armor"},
    .channels = {{"main", {.label = "Plates", .color = "#e9e6dc", .kind = "plastic"}}, {"panel", {.label = "Inlays", .color = "#d8402c", .kind = "plastic"}}, {"strap", {.label = "Straps & vents", .color = "#1c1d21", .kind = "rubber"}}, {"metal", {.label = "Buckles", .color = "#a9adb3", .kind = "metal"}}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Dims& d = c.d;
      const double L = t.length;
      const Ease ease = topEase(c);
      const double A = topGap(c) + 0.007, y0 = t.m("waist", 0.0), y1 = t.m("collar", -0.022);
      const auto sk = torsoSkin(c);
      // the plate: broad at the chest, stepped in over the stomach
      const auto plate = [&](double mid, double wide, const char* ch, double a, double b, double up, double narrow = 1) {
        const auto bend = [=, &t](Vec3& p, double, double u, double tt) {
          const double f = (tt - y0) / (y1 - y0), w = wide * narrow * (0.62 + 0.38 * smoothstep(0.3, 0.5, f)) * (1 - 0.34 * smoothstep(0.8, 1, f)), th = mid + u * w;
          p = on(t, tt, th, A + ease(th, tt) + up + 0.008 * (1 - u * u * u * u) + 0.0045 * smoothstep(0.42, 0.47, f)).p;
        };
        c.loft(ch, t, {.from = a, .to = b, .rows = 20, .cols = 16, .theta = V2{-1, 1}, .lipStart = 0.005, .lipEnd = 0.005, .warp = bend, .tear = false});
      };
      plate(FRONT, 0.98, "main", y0, y1, 0);
      plate(BACK, 0.9, "main", y0, y1, 0);
      plate(FRONT, 0.98, "panel", t.m("chest", -0.075), t.m("chest", -0.045), 0.0026, 0.96);
      plate(FRONT, 0.98, "panel", t.m("chest", 0.01), t.m("chest", 0.075), 0.0026, 0.34);
      plate(BACK, 0.9, "panel", t.m("chest", -0.12), t.m("chest", 0.07), 0.0026, 0.2);
      for (const double mid : {FRONT, BACK}) for (const double s : {1, -1}) for (int i = 0; i < 3; i++)
        if (!(c.ragged() && i == 1)) piping(c, "strap", t, [&](double f) { return V2{t.m("chest", 0.045 - 0.026 * i - 0.012 * f), mid + s * lerp(0.4, 0.72, f)}; }, [&](double th, double tt) { return A + ease(th, tt) + 0.0115; }, 0.0036, 6, 5);
      // straps at the sides, over the shoulders the two plates hang from the cups
      for (const double s : {1, -1}) for (const double y : {t.m("waist", 0.03), t.m("ribs", 0.03)}) {
        if (c.torn() && s > 0) continue;
        const double c0 = s > 0 ? 0 : PI;
        band(c, "strap", t, y - 0.012 / L, y + 0.012 / L, 0, 0, {.cols = 14, .theta = V2{c0 - 0.85, c0 + 0.85}, .offset = [=](double, double th, double tt) { return A + ease(th, tt) - 0.001; }, .tear = false});
        const Pt q = on(t, y, c0 + s * 0.45, A + ease(c0, y) + 0.003);
        ball(c.m("metal"), facing(q.p, q.n, {0.013, 0.013, 0.004}), sk(q.p), {.rows = 3, .cols = 8, .warp = squared});
      }
      for (const double s : {1, -1}) {
        List<Pt> keys{
          on(t, t.m("collar", -0.06), FRONT + s * 0.5, A + 0.01),
          on(t, t.m("shoulder", 0.02), FRONT + s * 0.86, A + 0.008),
          on(t, t.m("collar", 0.0), s > 0 ? 0 : PI, A + 0.004),
          on(t, t.m("shoulder", 0.02), BACK - s * 0.86, A + 0.008),
          on(t, t.m("collar", -0.06), BACK - s * 0.5, A + 0.01),
        };
        keys[2].p.set(s * (d.shX - 0.062), max(keys[2].p.y, d.shoulderY + 0.055 + topLayer(c)), -0.004);
        keys[2].n.set(0, 1, 0);
        ribbon(c.m("strap"), keys, 0.02, 0.004, sk);
      }
      c.sides([&](Side side, double sgn, SideBone) {
        if (c.torn() && sgn < 0) return;
        const Tube& arm = c.t.armL;
        const double g = (c.has("top", "thicksleeves") ? LAYER.outer : topGap(c)) + 0.012;
        const auto cup = [&](const char* ch, double a, double b, double w, double up) {
          c.loft(ch, c.tube("arm", side), {.from = arm.m("shoulder", a), .to = arm.m("shoulder", b), .rows = 9, .cols = 16, .theta = V2{90 * DEG - w, 90 * DEG + w}, .offset = [=](double k, double th) { return g + up + 0.01 * sin(PI * min(1, k * 0.8 + 0.1)) - 0.006 * pow(abs(th - 90 * DEG) / w, 3); }, .lipStart = 0.005, .lipEnd = 0.006, .tear = false});
        };
        cup("main", 0.0, 0.115, 1.25, 0);
        cup("panel", 0.05, 0.075, 1.1, 0.0026);
      });
    },
  });

  registerPart({
    .id = "motohelmet",
    .slot = "hat",
    .filed = filed("modern scifi wasteland"),
    .label = "Motocross helmet",
    .about = "A helmet with a long peak against the mud and a chin that juts out like a jaw, and a pair of goggles strapped across the gap between them.",
    .walks = {"rogue", "performer", "traveller", "labourer"},
    .tags = {"closed"},
    .channels = {{"main", {.label = "Shell", .color = "#e9e6dc", .kind = "plastic"}}, {"panel", {.label = "Peak & flashes", .color = "#d8402c", .kind = "plastic"}}, {"trim", {.label = "Vents, strap & goggles", .color = "#17181b", .kind = "rubber"}}, {"lens", {.label = "Pane", .color = "#6f7f8c", .kind = "glass"}}},
    .hat = HatDef{.hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const Tube& head = c.t.head;
      const Ease S = eggShell(c, 0.036);
      const double p1 = head.m("brow") + 0.08, p0 = head.m("nose") + 0.02, low = 0.06, A = 64;
      const Line line = [=](double th) { return lerp(p1, low, smoothstep(A, A + 9, fromFront(th))); };
      c.loft("main", "head", {.from = line, .to = 1, .rows = 30, .cols = 72, .offset = raised(S), .lipStart = 0.008, .tear = false});
      // the chin: out from the shell in a wedge, with a mouth of vents
      const Fit jut = [=](double th, double t) { return S(th, t) + 0.042 * hs * pow(near(th, FRONT, 1.05), 0.9) * sin(PI * clamp((t - low + 0.05) / (p0 - low + 0.12), 0, 1)); };
      c.loft("main", "head", {.from = low, .to = [=](double th) { return p0 - 0.03 * near(th, FRONT, 0.5); }, .rows = 10, .cols = 30, .theta = V2{FRONT - (A + 9) * DEG, FRONT + (A + 9) * DEG}, .offset = raised(jut), .lipStart = 0.006, .lipEnd = 0.01, .tear = false});
      for (const double s : {-1, 0, 1}) c.loft("trim", "head", {.from = 0.13, .to = 0.23, .cols = 4, .steps = 3, .theta = V2{FRONT + s * 0.27 - 0.095, FRONT + s * 0.27 + 0.095}, .offset = raised(jut, 0.0012 * hs), .tear = false});
      for (const double s : {1, -1}) {
        const double side = FRONT + s * 1.75;
        c.loft("panel", "head", {.from = [=](double th) { return 0.2 + 0.12 * abs(th - side); }, .to = [=](double th) { return 0.44 + 0.2 * abs(th - side); }, .rows = 5, .cols = 12, .theta = V2{side - 0.52, side + 0.52}, .offset = raised(S, 0.0012 * hs), .tear = false});
        c.loft("panel", "head", {.from = 0.76, .to = 0.93, .rows = 5, .cols = 8, .theta = V2{FRONT + s * 1.15 - 0.3, FRONT + s * 1.15 + 0.3}, .offset = raised(S, 0.0012 * hs), .tear = false});
      }
      // the peak, long and turned up a little, with a rib down it
      if (!c.torn()) {
        const double w = 0.86;
        const auto P = [&](double u, double v) {
          const double f = v * (1 - 0.28 * u * u * u * u);
          return shellAt(c, S, p1 + 0.13 - 0.03 * u * u, FRONT + u * w, 0.003).add(Vec3(-0.1 * u * 0.12 * hs * f, (0.03 * f - 0.012 * f * f - 0.02 * u * u * f) * hs, 0.118 * hs * f));
        };
        for (const double dir : {1, -1}) sheet(c.m("panel"), 8, 16, [&](double u, double v, Vec3& q) { q = P(u * 2 - 1, v).add(Vec3(0, dir * 0.0022 * hs, 0)); }, [&] { return hd; }, Vec3(0, dir, 0));
        sweep(c.m("panel"), points(spread(-1, 1, 17), [&](double u) { return P(u, 1); }), 0.0032 * hs, hd, {.cols = 5, .caps = true});
        sweep(c.m("trim"), points(spread(0.05, 0.98, 7), [&](double v) { return P(0, v).add(Vec3(0, 0.003 * hs, 0)); }), Girth(0.009 * hs, 0.003 * hs), hd, {.cols = 5, .caps = true, .up = X});
      }
      // goggles in the gap
      const Ease nose = noseClear(c);
      const Fit g = [=](double th, double t) { return max(0.011 * hs, nose(th, t) + 0.006 * hs, S(th, t) - 0.012 * hs); };
      const double m0 = p0 - 0.02, m1 = p1 + 0.01;
      c.loft("lens", "head", {.from = m0 + 0.03, .to = m1 - 0.03, .rows = 7, .cols = 24, .theta = V2{FRONT - 0.95, FRONT + 0.95}, .offset = raised(g, 0.006 * hs), .tear = false});
      for (const double y : {m0 + 0.025, m1 - 0.025}) piping(c, "trim", "head", [&](double f) { return V2{y, FRONT + lerp(-1.0, 1.0, f)}; }, above(g, 0.005 * hs), 0.0062 * hs, 24, 5);
      for (const double s : {1, -1}) piping(c, "trim", "head", [&](double f) { return V2{lerp(m0 + 0.025, m1 - 0.025, f), FRONT + s * 1.0}; }, above(g, 0.004 * hs), 0.0062 * hs, 6, 5);
      if (!c.ragged()) c.loft("trim", "head", {.from = 0.5, .to = 0.58, .cols = 36, .steps = 3, .theta = V2{FRONT + A * DEG + 0.06, FRONT + TAU - A * DEG - 0.06}, .offset = raised(S, 0.0018 * hs), .tear = false});
    },
  });

  registerPart({
    .id = "waders",
    .slot = "bottom",
    .filed = filed("machine-modern europe | modern wasteland"),
    .label = "Fishing waders",
    .about = "Rubberised trousers that go up to the breast on a pair of braces and end in boots below, for standing in a river to the waist since six in the morning. When they leak they do it all at once.",
    .walks = {"labourer", "traveller", "townsfolk", "learned"},
    .tags = {"trousers", "bulky", "bib"},
    .channels = {{"main", {.label = "Rubber cloth", .color = "#5b6148", .kind = "rubber"}}, {"trim", {.label = "Patches & hem", .color = "#43483a", .kind = "rubber"}}, {"brace", {.label = "Braces & belt", .color = "#2b2622"}}, {"metal", {.label = "Clips", .color = "#c2c5c8", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& leg = c.t.legL;
      const double L = t.length, LL = leg.length;
      const bool under = c.has("top", "skirted") || c.has("top", "armor");
      const Ease ease = topEase(c);
      const double base = !c.wears("top") ? LAYER.bottom + 0.004 : under ? LAYER.top + 0.0015 : topLayer(c) + 0.0058, hips = t.m("hips");
      const Fit W = [=](double th, double tt) { return lerp(LAYER.bottom + 0.006, base + ease(th, tt), smoothstep(hips * 0.6, hips * 1.02, tt)) + 0.002 * sin(th * 4 + tt * 16); };
      const Line line = [=, &t](double th) { return t.m("chest", under ? -0.18 : -0.03 - 0.03 * near(th, BACK, 1.6)); };
      c.loft("main", t, {.from = 0, .to = line, .rows = 54, .cols = 56, .offset = raised(W), .lipEnd = 0.007});
      c.loft("trim", t, {.from = [=](double th) { return line(th) - 0.02 / L; }, .to = [=](double th) { return line(th) + 0.002 / L; }, .cols = 52, .steps = 3, .offset = raised(W, 0.0018), .tear = false});
      band(c, "brace", t, t.m("waist", -0.03), t.m("waist", -0.004), 0, 0, {.steps = 3, .offset = [=](double k, double th, double tt) { return W(th, tt) - 0.0015 + 0.003 * sin(PI * k); }, .tear = false});
      const Pt bk = on(t, t.m("waist", -0.017), FRONT, W(FRONT, t.m("waist")) + 0.004);
      ball(c.m("metal"), facing(bk.p, bk.n, {0.019, 0.015, 0.004}), skinAt(t, t.m("waist")), {.rows = 3, .cols = 8, .warp = squared});
      if (!under) c.loft("trim", t, {.from = t.m("waist", 0.03), .to = t.m("chest", -0.07), .rows = 6, .cols = 12, .theta = V2{FRONT - 0.42, FRONT + 0.42}, .offset = raised(W, 0.0042), .lipStart = 0.002, .lipEnd = 0.004, .tear = false});
      // the braces, crossed behind
      if (!under) {
        const auto sk = torsoSkin(c);
        const double G1 = base + 0.0095;
        for (const double s : {1, -1}) {
          if (c.torn() && s < 0) continue;
          const double y = line(FRONT) - 0.012 / L;
          List<Pt> keys{
            on(t, y, FRONT + s * 0.5, W(FRONT, y) + 0.004),
            on(t, t.m("collar", -0.04), FRONT + s * 0.62, G1),
            on(t, t.m("collar", 0.0), s > 0 ? 0 : PI, G1),
            on(t, t.m("shoulder", 0.0), BACK - s * 0.7, G1),
            on(t, line(BACK) - 0.012 / L, BACK + s * 0.24, W(BACK, y) + 0.004),
          };
          keys[2].p.set(s * (c.d.shX - 0.075), max(keys[2].p.y, c.d.shoulderY + 0.05 + topLayer(c)), -0.004);
          keys[2].n.set(0, 1, 0);
          ribbon(c.m("brace"), keys, 0.0165, 0.0034, sk);
          ball(c.m("metal"), facing(keys[0].p.clone().addScaledVector(keys[0].n, 0.003), keys[0].n, {0.013, 0.017, 0.004}), sk(keys[0].p), {.rows = 3, .cols = 8, .warp = squared});
        }
      }
      const double end = leg.m("ankle", 0.012), knee = leg.m("knee", 0.01);
      const Ease fold = creases(leg, knee, BACK, 0.006);
      const Fit off = [=](double th, double y) {
        const double k = y / end, x = (y * LL) / 0.045 + 0.26 * sin(th);
        return LAYER.bottom + 0.006 + 0.007 * smoothstep(0.05, 0.4, k) + (y > 0 ? fold(th, y) : 0) + 0.006 * smoothstep(0.78, 0.86, k) * (1 - smoothstep(0.95, 0.99, k)) * pow(x - floor(x), 1.4);
      };
      trouserLegs(c, "main", end, raised(off), 0.006, finer(leg, knee, 28, 0.14), c.torn());
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        c.loft("trim", tube, {.from = leg.m("knee", -0.07), .to = leg.m("knee", 0.09), .rows = 9, .cols = 12, .theta = V2{FRONT - 0.8, FRONT + 0.8}, .offset = raised(off, 0.0018), .lipStart = 0.002, .lipEnd = 0.002, .tear = false});
        legLines(c, "ink", tube, sgn, off, end, {.knee = false, .stack = true});
        if (c.ragged() && sgn > 0) patch(c, "trim", tube, leg.m("calf", 0.02), leg.m("calf", 0.07), FRONT + 0.3, FRONT + 1.0, raised(off), 0.002, 4);
      });
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.05)), legCover(c.t.legL.m("ankle", 0.0))); },
  });

  registerPart({
    .id = "swimcap",
    .slot = "hat",
    .filed = filed("machine-modern | modern scifi"),
    .label = "Swimming cap",
    .about = "A cap of stretched rubber down to the brow and over the ears that makes everybody look like an egg with a purpose.",
    .walks = {"townsfolk", "performer", "guard"},
    .channels = {{"main", {.label = "Rubber", .color = "#d8402c", .kind = "rubber"}}, {"stripe", {.label = "Stripe", .color = "#f2efe6", .kind = "rubber"}}},
    .hat = HatDef{.hair = "hide"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double t0 = c.t.head.m("hatLine") - 0.05, g = 0.0032 * hs;
      const Line edge = [=](double th) { return lerp(t0, 0.33, smoothstep(58, 132, fromFront(th))); };
      dome(c, "main", edge, [=](double k, double th) { return g + 0.0012 * hs * sin(th * 9 + k * 7) * (1 - k) * k; }, {}, 44, 18);
      piping(c, "main", "head", [&](double f) { return V2{edge(f * TAU) + 0.004, f * TAU}; }, g + 0.0004 * hs, 0.0021 * hs, 56, 4);
      if (!c.ragged()) {
        const double up = (g + 0.0004 * hs) / hs;
        const List<Vec3> over = joined(points(spread(t0 + 0.05, 1, 10), [&](double t) { return onHead(c, t, FRONT, up).p; }), points(spread(0.98, 0.4, 10), [&](double t) { return onHead(c, t, BACK, up).p; }));
        sweep(c.m("stripe"), over, Girth(0.012 * hs, 0.001 * hs), hd, {.cols = 5, .caps = true, .up = X});
      }
    },
  });

  registerPart({
    .id = "swimgoggles",
    .slot = "glasses",
    .filed = filed("modern scifi"),
    .label = "Swimming goggles",
    .about = "Two small cups that sit in the hollows of the eyes, a cord across the nose and a double strap round the head. They leave rings that last until lunch.",
    .walks = {"townsfolk", "performer", "guard"},
    .channels = {{"main", {.label = "Cups & strap", .color = "#1d3f6e", .kind = "rubber"}}, {"lens", {.label = "Lenses", .color = "#4f7fa8", .kind = "glass", .opacity = 0.6}}},
    .build = [](Ctx& c) {
      const glasses::Fit f = fit(c, {.wrap = 12, .tilt = 3, .out = 0.001});
      const double hs = f.hs;
      const Tube& head = c.t.head;
      const Skin& hd = c.rigid(Head);
      const Shape shape = superellipse(0.86, 0.56, 2.4);
      for (const double sgn : {1, -1}) {
        lens(c, f, sgn, shape, "lens", 0.97, 0.001 * hs);
        List<V2> cup{{1.05, -0.013}, {1.22, -0.012}, {1.2, -0.004}, {1.08, 0.002}, {0.97, 0.002}, {0.95, 0.0}};
        for (V2& at : cup) at[1] *= hs;
        const auto cut = [&](Vec3& p, double a) {
          const double k = shape(phiOf(sgn, a)) * f.W;
          p.x *= k, p.z *= k;
        };
        lathe(c.m("main"), cup, f.M(sgn), hd, {.cols = 22, .warp = cut});
      }
      const Vec3 a = rimAt(f, 1, shape, 0.14 * f.W, 180, -0.004 * hs), b = rimAt(f, -1, shape, 0.14 * f.W, 180, -0.004 * hs);
      Vec3 mid = a.clone().lerp(b, 0.5);
      mid.z = max(mid.z + 0.002 * hs, onHead(c, head.tOf(mid.y), FRONT, 0.004).p.z);
      sweep(c.m("main"), {a, mid, b}, 0.0026 * hs, hd, {.cols = 6, .caps = true});
      // the strap: two cords that part behind the ears
      const double te = head.m("eyes"), a0 = 58;
      const auto off = [&](double th, double t) { return max(hairOffsetAt(c, t, th), c.has("hat", "swim") ? 0.004 * hs : 0) + 0.0048 * hs; };
      const auto y = [&](double deg, double s) { return te + 0.01 + 0.09 * smoothstep(60, 100, deg) + s * 0.055 * smoothstep(80, 150, deg); };
      for (const double s : c.ragged() ? List<double>{1} : List<double>{1, -1}) {
        const auto cord = [&](double k) {
          const double deg = lerp(a0, 360 - a0, k), q = deg > 180 ? 360 - deg : deg;
          return V2{y(q, s), FRONT + deg * DEG};
        };
        piping(c, "main", "head", cord, off, 0.0026 * hs, 60, 4);
      }
      for (const double sgn : {1, -1}) {
        const double th = FRONT - sgn * a0 * DEG, t = y(a0, 0);
        Pt q = onHead(c, t, th, 0);
        q.p.addScaledVector(q.n, off(th, t));
        sweep(c.m("main"), {rimAt(f, sgn, shape, 0.16 * f.W, 0, -0.004 * hs), q.p}, Girth(0.0044 * hs, 0.0016 * hs), hd, {.cols = 6, .caps = true, .up = Y});
      }
    },
  });
}

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

}  // namespace

const Named<FlexoidConfig>& FIXTURE_PRESETS() {
  static const Named<FlexoidConfig> all{
    // serves underarm once a match, and only then
    {"Tennisplayer", {
      .age = "adult", .build = "athletic", .frame = "feminine", .features = "lean",
      .colors = {{"skin", "#d79c70"}, {"hair", "#9a6a34"}, {"eyes", "#4b7086"}},
      .parts = {{"hair", "ponytail"}, {"hat", "headband"}, {"top", "tennisdress"}, {"bottom", "briefs"}, {"boots", "sneakers"}, {"arms", "smartband"}},
    }},
    // spits, taps both shoes, and waits
    {"Batter", {
      .age = "adult", .build = "athletic", .features = "round",
      .colors = {{"skin", "#8a5a3a"}, {"hair", "#17100c"}, {"eyes", "#2e1f15"}},
      .parts = {{"hair", "short"}, {"beard", "goatee"}, {"hat", "battinghelmet"}, {"top", "ballshirt"}, {"bottom", "ballpants"}, {"boots", "sneakers"}, {"gloves", "fingerless"}},
    }},
    // has eleven of the front teeth left, between them
    {"Icewinger", {
      .age = "adult", .build = "athletic", .features = "square",
      .colors = {{"skin", "#eebfa2"}, {"hair", "#7a5232"}, {"eyes", "#5c7f96"}},
      .parts = {{"hair", "mullet"}, {"hat", "hockeyhelmet"}, {"top", "hockeysweater"}, {"bottom", "hockeypants"}, {"boots", "iceskates"}, {"gloves", dyed("boxing", {{"main", "#1f5a4a"}})}},
    }},
    // is asked to stand here and let nobody past, and does
    {"Linebacker", {
      .age = "adult", .build = "heroic", .features = "broad",
      .body = {{"height", 1.94}},
      .colors = {{"skin", "#7a4c30"}, {"hair", "#120d0a"}, {"eyes", "#2a1c12"}},
      .parts = {{"hair", "buzz"}, {"hat", "gridhelmet"}, {"top", "gridjersey"}, {"bottom", "gridpants"}, {"boots", "sneakers"}, {"gloves", "handwraps"}},
    }},
    // will do that last run again
    {"Snowboarder", {
      .age = "adult", .build = "athletic", .frame = "feminine", .features = "heart",
      .colors = {{"skin", "#d9a27a"}, {"hair", "#d8b070"}, {"eyes", "#557a6a"}},
      .parts = {{"hair", "plaits"}, {"hat", "snowhelmet"}, {"top", "anorak"}, {"bottom", "snowtrousers"}, {"boots", "skiboots"}, {"gloves", "mittens"}, {"back", "snowboard"}},
    }},
    // talks to the horse, and to nobody else before ten
    {"Showjumper", {
      .age = "adult", .build = "slight", .frame = "feminine", .features = "long",
      .colors = {{"skin", "#efc6ae"}, {"hair", "#6a4226"}, {"eyes", "#566f60"}},
      .parts = {{"hair", "bun"}, {"hat", "ridinghat"}, {"top", dyed("blazer", {{"main", "#1e2430"}})}, {"bottom", "jodhpurs"}, {"boots", dyed("tall", {{"main", "#17151a"}})}, {"gloves", "short"}},
    }},
    // bows, and then is suddenly somewhere else
    {"Fencer", {
      .age = "adult", .build = "athletic", .features = "fine",
      .colors = {{"skin", "#e0b08e"}, {"hair", "#231a14"}, {"eyes", "#4a3c2e"}},
      .parts = {{"hair", "short"}, {"top", "fencingjacket"}, {"bottom", dyed("ballpants", {{"main", "#f4f2ea"}, {"stripe", "#f4f2ea"}, {"sock", "#f4f2ea"}, {"ring", "#f4f2ea"}})}, {"boots", dyed("sneakers", {{"main", "#f4f2ea"}})}, {"gloves", "short"}, {"mask", "fencingmask"}},
    }},
    // has broken both collar bones, on different Sundays
    {"Dirtbiker", {
      .age = "adult", .build = "athletic", .features = "even",
      .colors = {{"skin", "#d59a70"}, {"hair", "#3a2414"}, {"eyes", "#4f6a72"}},
      .parts = {{"hair", "short"}, {"hat", "motohelmet"}, {"top", dyed("cyclejersey", {{"main", "#d8402c"}})}, {"bottom", "trailtrousers"}, {"boots", "combat"}, {"gloves", "tactical"}, {"harness", "motoarmour"}, {"legs", "kneepads"}},
    }},
    // has caught nothing since April and is entirely content
    {"Flyfisher", {
      .age = "elder", .build = "average", .features = "round",
      .colors = {{"skin", "#e2a988"}, {"hair", "#b0aaa0"}, {"eyes", "#56707c"}},
      .parts = {{"hair", "short"}, {"beard", "full"}, {"hat", "bucket"}, {"top", "longsleeve"}, {"bottom", "waders"}, {"boots", "wellies"}, {"hip", "fannypack"}},
    }},
    // counts the tiles, and has never got them all
    {"Lapswimmer", {
      .age = "adult", .build = "athletic", .frame = "feminine", .features = "even",
      .colors = {{"skin", "#c98c66"}, {"hair", "#241810"}, {"eyes", "#3c2c20"}},
      .parts = {{"hair", "bob"}, {"hat", "swimcap"}, {"glasses", "swimgoggles"}, {"top", "swimsuit"}, {"bottom", "briefs"}},
    }},
  };
  return all;
}

}  // namespace fx::parts

namespace fx { void bring_parts_fixtures() { parts::bring(); } }
