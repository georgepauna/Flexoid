#include "pageant.h"

#include "../config.h"
#include "../core/prims.h"
#include "back.h"
#include "boots.h"
#include "bottoms.h"
#include "gear.h"
#include "hair.h"
#include "hats.h"
#include "modern.h"
#include "tops.h"

/**
 * Dressed up: for the ring, the stage, the school play, the one night in the year that the street is full of skeletons,
 * and the other one, when somebody large in red has to come in quietly. None of it keeps the weather out.
 */
namespace fx::parts {

using boots::X, boots::Z, gear::on, hats::gapOf, tops::Fit;

namespace {

ChannelDef inkIn(const char* color) {
  ChannelDef d = INK;
  d.color = color;
  return d;
}

/** What a part hides: a stretch of the trunk, and what else there is. */
List<Cover> all(const Cover& one, const List<Cover>& more = {}) {
  List<Cover> l{one};
  l.insert(l.end(), more.begin(), more.end());
  return l;
}

/** The two sides of a thing, or the first of them only. */
List<double> sides(bool both) { return both ? List<double>{1, -1} : List<double>{1}; }

// ---- the ring and the stage -----------------------------------------------------------------------

const BootSpec& POINTE() {
  static const BootSpec s{.off = 0.0042, .top = -0.012, .topFn = [](double th) { return -0.03 * near(th, FRONT, 1.5); }, .shaftOff = [] { return LAYER.under + 0.004; }, .throat = 0.062, .sole = 0.0055, .margin = 0, .crisp = 0.7, .toe = Toe::Round};
  return s;
}

void bringStage() {
  registerPart({
    .id = "battlevest",
    .slot = "harness",
    .filed = filed("modern | modern wasteland"),
    .label = "Battle vest",
    .about = "A denim jacket with its sleeves torn off, sewn all over with patches of bands that never were, a big one on the back, rows of studs along the shoulders: twenty years of evenings, never once washed.",
    .walks = {"rogue", "performer", "labourer", "townsfolk"},
    .tags = {"open"},
    .channels = {{"main", {.label = "Denim", .color = "#34435a", .kind = "denim"}}, {"patch", {.label = "Patches", .color = "#16161a", .kind = "felt"}}, {"print", {.label = "Prints", .color = "#e4e0d4", .kind = "felt"}}, {"second", {.label = "Coloured patches", .color = "#a5281f", .kind = "felt"}}, {"stud", {.label = "Studs & buttons", .color = "#c3c6ca", .kind = "metal"}}, {"thread", {.label = "Seams", .color = "#b98a4a"}}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = max(topLayer(c), LAYER.top) + 0.006, gap = 0.42, hem = t.m("waist", -0.045), collar = t.m("neckBase", -0.012), armpit = t.m("chest", -0.015);
      const Ease ease = topEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const Line arms = [=](double th) { return lerp(collar, armpit, pow(abs(cos(th)), 5)); };
      const V2 open{FRONT + gap, FRONT + TAU - gap};
      c.loft("main", t, {.from = hem, .to = arms, .rows = 34, .cols = 52, .theta = open, .offset = [=](double, double th, double tt) { return fit(th, tt); }, .lipStart = 0.004, .lipEnd = 0.004});
      // the frayed holes for the arms: threads that stand out
      for (const double s : {1, -1})
        for (int i = 0; i < 9; i++) {
          const double a = (s > 0 ? 0 : PI) + lerp(-0.62, 0.62, i / 8.0), y = arms(a);
          const Pt p = on(t, y - 0.004 / L, a, fit(a, y) + 0.002);
          sweep(c.m("main"), {p.p, p.p.clone().addScaledVector(p.n, 0.006 + 0.006 * c.rand(i + 20)).add(Vec3(0, 0.006 + 0.01 * c.rand(i + 40), 0))}, [](double f) { return 0.0016 * (1 - 0.6 * f); }, skinAt(t, y), {.cols = 4, .caps = true});
        }
      band(c, "main", t, hem - 0.004 / L, hem + 0.034 / L, 0, 0, {.steps = 3, .theta = open, .offset = [=](double k, double th, double tt) { return fit(th, tt) + 0.003 * sin(PI * k); }, .tear = false});
      turnCollar(c, "main", O + 0.001, {.gap = gap - 0.04, .leaf = 0.05, .point = 0.05, .roll = 0.012, .spread = 1.1});
      const Fit f1 = [=](double th, double tt) { return fit(th, tt) + 0.0006; };
      for (const double s : {1, -1}) {
        strokes(c, "thread", t, f1, {{hem + 0.036 / L, t.m("collar", -0.06), FRONT + s * (gap + 0.1), FRONT + s * (gap + 0.1)}, {hem + 0.036 / L, t.m("chest", 0), FRONT + s * 1.02, FRONT + s * 0.86}}, {.width = 0.0013, .taper = false, .n = 18});
        strokes(c, "thread", t, f1, {{t.m("chest", 0.03), t.m("chest", 0.03), FRONT + s * (gap + 0.02), FRONT + s * 1.05}}, {.width = 0.0013, .taper = false, .n = 10});
        if (c.torn() && s > 0) continue;
        for (int i = 0; i < 4; i++) button(c, "stud", lerp(hem + 0.02 / L, t.m("chest", 0.02), i / 3.0), FRONT + s * (gap + 0.05), O + 0.003, 0.0062);
      }
      struct Patch {
        /** Height over the waist, angle from the front, half height, half width. */
        double y, th, h, w;
        const char* channel;
        /** The sign on it. */
        int sign;
      };
      const auto sew = [&](const Patch& o) {
        c.loft(o.channel, t, {.from = o.y - o.h / L, .to = o.y + o.h / L, .rows = 4, .cols = 6, .theta = V2{o.th - o.w, o.th + o.w}, .offset = [=](double, double a, double tt) { return fit(a, tt) + 0.0022; }, .lipStart = 0.002, .lipEnd = 0.002, .tear = false});
        const auto q = [&](const V2& p) { return V2{o.y + (p[1] * o.h) / L, o.th + p[0] * o.w}; };
        const auto line = [&](const List<V2>& ps) {
          for (size_t i = 0; i + 1 < ps.size(); i++) {
            const V2 a = q(ps[i]), b = q(ps[i + 1]);
            piping(c, "print", t, [&](double f) { return V2{lerp(a[0], b[0], f), lerp(a[1], b[1], f)}; }, [&](double x, double tt) { return fit(x, tt) + 0.0026; }, 0.0021, 4, 4);
          }
        };
        if (o.sign == 0) line({{-0.7, 0.5}, {-0.35, -0.5}, {0, 0.5}, {0.35, -0.5}, {0.7, 0.5}});
        else if (o.sign == 1) line({{0, 0.65}, {-0.6, -0.5}, {0.6, -0.5}, {0, 0.65}});
        else if (o.sign == 2) line({{-0.7, 0.2}, {0.7, 0.2}}), line({{-0.5, -0.3}, {0.5, -0.3}});
        else line({{-0.6, -0.6}, {0.6, 0.6}}), line({{-0.6, 0.6}, {0.6, -0.6}});
      };
      const double w = t.m("waist"), ch = t.m("chest");
      const List<Patch> patches{{ch - 0.012 / L, FRONT + 0.74, 0.026, 0.2, "patch", 0}, {ch - 0.012 / L, FRONT - 0.74, 0.03, 0.18, "second", 1}, {w + 0.03 / L, FRONT - 0.78, 0.022, 0.24, "patch", 2}, {w + 0.03 / L, FRONT + 0.8, 0.03, 0.2, "second", 3}, {w, BACK + 0.62, 0.026, 0.22, "patch", 1}, {w, BACK - 0.62, 0.026, 0.22, "second", 2}};
      for (int i = 0; i < 6; i++) if (!(c.ragged() && i == 2) && !(c.torn() && i > 3)) sew(patches[i]);
      // the big one behind: an arch over a grinning moon with nothing written on it
      const double y0 = ch - 0.055 / L;
      const Fit bk = [=](double a, double tt) { return fit(a, tt) + 0.0024; };
      c.loft("patch", t, {.from = y0 - 0.085 / L, .to = y0 + 0.095 / L, .rows = 9, .cols = 12, .theta = V2{BACK - 0.52, BACK + 0.52}, .offset = [=](double, double a, double tt) { return bk(a, tt); }, .lipStart = 0.002, .lipEnd = 0.002, .tear = false});
      piping(c, "print", t, [=](double f) { return V2{y0 + (0.05 + 0.024 * sin(PI * f)) / L, BACK + lerp(-0.42, 0.42, f)}; }, [=](double a, double tt) { return bk(a, tt) - 0.001; }, 0.0062, 16, 5);
      const Pt moon = on(t, y0 - 0.018 / L, BACK, bk(BACK, y0) + 0.001);
      const Skin sk = skinAt(t, y0);
      ball(c.m("print"), facing(moon.p, moon.n, {0.043, 0.043, 0.005}), sk, {.rows = 6, .cols = 18, .warp = [](Vec3& q) { q.z -= 0.9 * q.x * q.x; }});
      for (const double s : {1, -1}) ball(c.m("patch"), facing((moon.p + Vec3(s * 0.016, 0.011, 0)).addScaledVector(moon.n, 0.004), moon.n, {0.0085, 0.0115, 0.0022}), sk, {.rows = 3, .cols = 9});
      List<Vec3> grin;
      for (const double u : spread(-1, 1, 9)) grin.push_back((moon.p + Vec3(u * 0.026, -0.018 + 0.01 * u * u, 0)).addScaledVector(moon.n, 0.0046 - 0.0016 * u * u));
      sweep(c.m("patch"), grin, 0.0022, sk, {.cols = 5, .caps = true});
      // studs along the shoulders
      for (const double s : {1, -1})
        for (int i = 0; i < 7; i++)
          for (const int r : {0, 1}) {
            if (c.ragged() && c.rand(i * 3 + r + 60) < 0.25) continue;
            const double a = FRONT + s * lerp(0.62, 1.12, i / 6.0), y = arms(a) - (0.012 + 0.017 * r) / L;
            if (y < t.m("chest", 0.045)) continue;
            const Pt p = on(t, y, a, fit(a, y) + 0.001);
            lathe(c.m("stud"), {{0.0062, 0}, {0.0036, 0.004}, {0, 0.0085}}, facing(p.p, p.n) * xf({0, 0, 0}, {90 * DEG, 0, 0}), skinAt(t, y), {.cols = 7});
          }
    },
  });

  registerPart({
    .id = "ringcoat",
    .slot = "top",
    .filed = filed("steam-modern europe | modern"),
    .label = "Ring master's coat",
    .about = "A scarlet tailcoat with gold frogs across a white front, epaulettes with fringes and cuffs up to the elbow nearly, for the one person in the tent who does not do anything dangerous, and says so louder than anybody.",
    .walks = {"performer", "gentry", "rogue"},
    .tags = {"outer", "open", "thicksleeves"},
    .channels = {{"main", {.label = "Coat", .color = "#b0202a", .kind = "felt"}}, {"trim", {.label = "Collar & cuffs", .color = "#17161a", .kind = "felt"}}, {"gold", {.label = "Braid & fringe", .color = "#d9a93c", .kind = "braid"}}, {"shirt", {.label = "Waistcoat", .color = "#f1ede2"}}, {"tie", {.label = "Bow tie", .color = "#17161a"}}, {"buttons", {.label = "Buttons", .color = "#d9b34a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const Dims& d = c.d;
      const double L = t.length, AL = arm.length, O = LAYER.outer, gap = 0.3, hem = t.m("waist", -0.05);
      openFront(c, {.hem = hem, .gap = gap, .offset = O, .sleeveTo = arm.m("wrist", -0.01), .sleeveOffset = O - 0.004, .collar = 0, .rows = 22, .shirtFront = gap + 0.5, .shirtTail = true});
      turnCollar(c, "trim", O + 0.001, {.gap = gap + 0.02, .leaf = 0.062, .point = 0.07, .roll = 0.016, .spread = 1.15});
      // frogs: a cord with a loop at each end on both edges, and the buttons they never meet over
      for (const double s : {1, -1})
        for (int i = 0; i < 4; i++) {
          if (c.torn() && i == 2 && s > 0) continue;
          const double y = lerp(hem + 0.03 / L, t.m("chest", 0.015), i / 3.0), w = 0.44 + 0.07 * i, a0 = FRONT + s * (gap + 0.05);
          piping(c, "gold", t, [=](double f) {
            const double k = f * TAU;
            return V2{y + (0.011 * sin(2 * k)) / L, a0 + s * w * 0.5 * (1 - cos(k))};
          }, O + 0.0014, 0.0034, 30, 5);
          if (!(c.ragged() && i == 1)) button(c, "buttons", y, a0 + s * 0.03, O + 0.004, 0.0085);
        }
      for (const double a : {FRONT + gap + 0.012, FRONT - gap - 0.012}) ridge(c, "gold", t, hem + 0.004 / L, t.m("chest", 0.03), a, 0.02, [=] { return O + 0.0006; }, 0.0022, 24);
      buttonRow(c, "buttons", t.m("hips", 0.06), t.m("chest", -0.05), 5, FRONT, LAYER.top, 0.004, 5);
      const double W = 0.8;
      const SkirtOpts shape{.top = t.sOf(hem), .hem = d.hipY - d.legU + (c.torn() ? 0.2 : 0.02), .offset = O, .flare = 0.05, .pleats = 0, .theta = V2{BACK - W, BACK + W}, .hemFn = [=](double th) { return -0.16 * (1 - near(th, BACK, W)); }, .cols = 22, .clear = 0.03, .seat = 0.09};
      skirt(c, "main", shape);
      skirt(c, "gold", shape.with({.range = V2{0.955, 1}, .extra = 0.002, .lip = 0}));
      skirtLines(c, "ink", shape, {BACK}, {0.04, 1}, 0.012);
      for (const double s : {1, -1}) button(c, "buttons", hem + 0.014 / L, BACK + s * 0.17, O + 0.003, 0.008);
      // cuffs, and a bow at the throat
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double w = arm.m("wrist", -0.01);
        band(c, "trim", tube, w - 0.1 / AL, w + 0.002 / AL, O - 0.0036, 0.0042);
        for (const double y : {0.1, 0.012}) band(c, "gold", tube, w - (y + 0.008) / AL, w - y / AL, O - 0.0004, 0.0022, {.tear = false});
      });
      if (!c.torn()) {
        const Pt n = on(t, t.m("neckBase", -0.012), FRONT, LAYER.top + 0.012);
        const Skin sn = skinAt(t, t.m("neckBase"));
        for (const double s : {1, -1}) ball(c.m("tie"), facing(n.p + Vec3(s * 0.026, 0, 0), n.n, {0.027, 0.021, 0.007}, s * -0.05), sn, {.rows = 5, .cols = 12, .warp = [&](Vec3& q) {
          q.y *= 0.3 + 0.7 * smoothstep(-1, 0.6, q.x * s);
          q.y = sign(q.y) * pow(abs(q.y), 0.7);
        }});
        ball(c.m("tie"), facing(n.p.clone().addScaledVector(n.n, 0.004), n.n, {0.008, 0.01, 0.007}), sn, {.rows = 4, .cols = 8});
      }
      // epaulettes: a board on each shoulder with a fringe round its outer end
      c.sides([&](Side side, double sgn, SideBone) {
        if (c.torn() && sgn < 0) return;
        const Tube& tube = c.tube("arm", side);
        const double a0 = arm.m("shoulder", 0.012), g = O + 0.004, up = 90 * DEG;
        c.loft("gold", tube, {.from = arm.m("shoulder", -0.055), .to = a0, .rows = 6, .cols = 12, .theta = V2{up - 0.75, up + 0.75}, .offset = [=](double, double th) { return g + 0.003 - 0.003 * pow((th - up) / 0.75, 2); }, .lipEnd = 0.005, .tear = false});
        const List<double> fringe = spread(up - 1.05, up + 1.05, 15);
        for (int i = 0; i < 15; i++) {
          if (c.ragged() && c.rand(i + 80) < 0.2) continue;
          const double th = fringe[i];
          sweep(c.m("gold"), {on(tube, a0, th, g + 0.003).p, on(tube, a0 + 0.012 / AL, th, g + 0.007).p, on(tube, a0 + 0.05 / AL, th, g + 0.002).p}, 0.0036, skinAt(tube, a0), {.cols = 5, .caps = true});
        }
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.035), c.t.torso.m("collar", -0.025)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "tutu",
    .slot = "top",
    .filed = filed("steam-modern europe | modern"),
    .label = "Ballet tutu",
    .about = "A boned bodice on two thin straps and round the hips a flat plate of ten layers of stiff net that stands straight out: nobody can sit down in it, or stand close to anybody, and neither is the point.",
    .walks = {"performer"},
    .frame = "feminine",
    .tags = {"lowneck", "fitted"},
    .channels = {{"main", {.label = "Bodice", .color = "#f0d3d8"}}, {"net", {.label = "Net", .color = "#f7ebec"}}, {"trim", {.label = "Trimming", .color = "#cfd6de", .kind = "metal"}}, {"ink", inkIn("#9a7a82")}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top - 0.001, hem = t.m("hips", 0.02);
      const Fit fit = [=] { return O; };
      const StrapLine line = strapLine(c, 0.11, 0.1, 0.03, 0.72, 0.03);
      underBriefs(c, "main");
      bodice(c, "main", hem, line, O);
      edging(c, "trim", line, O + 0.0006, 0.0024);
      bustLines(c, "ink", fit);
      bodyLines(c, "ink", fit, hem, {.front = 0});
      for (const double a : {FRONT - 0.36, FRONT + 0.36, FRONT}) strokes(c, "ink", t, O + 0.0005, {{hem + 0.01 / L, t.m("chest", -0.06), FRONT + (a - FRONT) * 0.5, a}}, {.width = 0.0012, .taper = false, .n = 14});
      // the plate: layers of net, each a little shorter and lower than the one over it
      const double y = hem + 0.02 / L;
      const Skin sk = skinAt(t, y);
      const int N = 34;
      const auto layer = [&](int i, double reach, double drop, double up) {
        const auto wave = [&](double a, double v) { return v * (0.0055 * sin(a * N + i * 2.1) + 0.006 * sin(a * 5 + i)); };
        sheet(c.m("net"), 5, 136, [&](double u, double v, Vec3& q) {
          const double a = u * TAU;
          const Pt p = on(t, y - (0.004 * i) / L, a, O + 0.001);
          const double h = hypot(p.n.x, p.n.z), r = v * (reach + 0.007 * sin(a * 17 + i * 1.3)) * (c.torn() ? 1 - 0.35 * pow(max(0, sin(a * 2.5 + 1)), 3) : 1);
          q = p.p + Vec3((p.n.x / h) * r, up * v - drop * v * v + wave(a, v), (p.n.z / h) * r);
        }, [&] { return sk; }, Vec3(0, i == 3 ? -1 : 1, 0));
      };
      layer(0, 0.215, 0.012, 0.016);
      layer(1, 0.208, 0.03, 0.012);
      layer(2, 0.19, 0.055, 0.004);
      layer(3, 0.15, 0.085, -0.006);
      // a basque that points down over it, with small stones
      c.loft("main", t, {.from = [=](double th) { return y - (0.012 + 0.03 * near(th, FRONT, 0.9) + 0.02 * near(th, BACK, 0.7)) / L; }, .to = y + 0.03 / L, .rows = 5, .cols = 44, .offset = [=](double k) { return O + 0.0055 * (1 - k) + 0.001; }, .lipStart = 0.002, .tear = false});
      for (int i = 0; i < 16; i++) {
        if (c.ragged() && c.rand(i) < 0.25) continue;
        const double w = y + 0.014 / L;
        const Pt p = on(t, w, (i / 16.0) * TAU, O + 0.004);
        ball(c.m("trim"), facing(p.p, p.n, {0.0056, 0.0056, 0.003}), skinAt(t, w), {.rows = 3, .cols = 7});
      }
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.03), c.t.torso.m("chest", -0.03)), underBriefsCovers(c)); },
  });

  registerPart({
    .id = "pointeshoes",
    .slot = "boots",
    .filed = filed("steam-modern europe | modern"),
    .label = "Ballet slippers",
    .about = "Satin slippers with a hard blunt toe under the pink, tied on with ribbons that cross twice round the ankle and end in a knot tucked out of sight on the inside.",
    .walks = {"performer"},
    .channels = {{"main", {.label = "Satin", .color = "#efb9bd"}}, {"sole", {.label = "Sole", .color = "#c9a98e", .kind = "leather"}}, {"ribbon", {.label = "Ribbons", .color = "#f3c9cb"}}},
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, POINTE());
        upper(sh, "main", 26);
        sole(sh, "sole");
        shaft(sh, "main");
        // the box of the toe: a seam round it with fine pleats under
        seam(sh, "ribbon", [&](double f) { return V2{sh.fz(0.168 + 0.02 * sin(PI * f)), lerp(8, 172, f) * DEG}; }, 0.0006, 0.0014, 16);
        if (c.torn() && sgn > 0) return;
        const Tube &tube = c.tube("leg", side), &leg = c.t.legL;
        const double g = LAYER.under + 0.003, y0 = leg.m("ankle", 0.005), y1 = leg.m("ankle", -0.075);
        for (const double s : {1, -1}) piping(c, "ribbon", tube, [=](double f) { return V2{lerp(y0, y1, f), FRONT + s * lerp(1.45, -1.55, f)}; }, g - 0.0014, 0.0042, 22, 5);
        for (const double y : {-0.078, -0.09}) if (y == -0.078 || !c.ragged()) band(c, "ribbon", tube, leg.m("ankle", y - 0.008), leg.m("ankle", y + 0.006), g - 0.001, 0.0022, {.tear = false});
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, POINTE()); },
  });
}

// ---- once a year, at night ------------------------------------------------------------------------

/** A roll of fur round a tube. */
void furRound(Ctx& c, const Str& channel, const Tube& tube, double a, double b, const Fit& g, double thick) {
  c.loft(channel, tube, {.from = a, .to = b, .cols = 44, .steps = 8, .offset = [=](double k, double th, double t) { return g(th, t) + thick * pow(max(0, sin(PI * k)), 0.55) * (1 + 0.09 * sin(th * 11 + k * 7) + 0.07 * sin(th * 19 - k * 5)); }, .tear = false});
}

void bringGifts() {
  registerPart({
    .id = "giftcoat",
    .slot = "top",
    .filed = filed("medieval-modern europe | modern fantasy"),
    .label = "Winter gift-bringer's coat",
    .about = "A long red coat edged all round with thick white fur and shut by a broad belt, for somebody who is expected once a year, at night, by way of whatever opening there is.",
    .walks = {"traveller", "performer", "learned"},
    .tags = {"outer", "skirted", "sleeved", "thicksleeves", "ease"},
    .channels = {{"main", {.label = "Coat", .color = "#a8232a", .kind = "felt"}}, {"fur", {.label = "Fur", .color = "#f5f1e8", .kind = "fur"}}, {"belt", {.label = "Belt", .color = "#1f1a18", .kind = "leather"}}, {"buckle", {.label = "Buckle", .color = "#d9b04a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const Dims& d = c.d;
      const double L = t.length, AL = arm.length, O = LAYER.outer, waist = t.m("waist", -0.03), top = t.m("neckBase", 0);
      const Ease ease = torsoEase(c, 0.6);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt) * smoothstep(waist, waist + 0.06 / L, tt); };
      const Line neck = [=] { return top; };
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); });
      const SkirtOpts shape{.top = t.sOf(waist) + 0.004, .hem = d.hipY - d.legU * (c.torn() ? 0.62 : 0.8), .offset = O, .flare = 0.13, .pleats = 9, .pleatDepth = 0.008, .cols = 72, .clear = 0.035};
      skirt(c, "main", shape);
      // fur round the hem, up the front, at the neck and the cuffs
      skirt(c, "fur", shape.with({.rows = 9, .range = V2{0.86, 1.02}, .extra = 0.004, .lip = 0.02}));
      skirt(c, "fur", shape.with({.rows = 5, .range = V2{0.86, 0.94}, .extra = 0.012, .lip = 0.012}));
      skirt(c, "fur", shape.with({.rows = 5, .range = V2{0.93, 1.015}, .extra = 0.013, .lip = 0.012}));
      skirt(c, "fur", shape.with({.pleats = 0, .theta = V2{FRONT - 0.13, FRONT + 0.13}, .cols = 8, .range = V2{0.02, 0.9}, .extra = 0.012, .lip = 0.012, .crease = 0}));
      c.loft("fur", t, {.from = waist, .to = top - 0.004 / L, .rows = 26, .cols = 8, .theta = V2{FRONT - 0.17, FRONT + 0.17}, .offset = [=](double k, double th, double tt) { return fit(th, tt) + 0.013 * pow(max(0, 1 - pow((th - FRONT) / 0.17, 2)), 0.5) * (1 + 0.1 * sin(k * 60)); }, .tear = false});
      const double n0 = t.m("neckBase", -0.01), n1 = t.m("neckMid", 0);
      furRound(c, "fur", t, t.m("neckBase", -0.032), t.m("neckMid", 0.004), [=](double, double tt) { return lerp(O, 0.008, smoothstep(n0, n1, tt)); }, 0.024);
      if (!c.ragged())
        for (int i = 0; i < 3; i++) button(c, "belt", lerp(waist + 0.06 / L, t.m("chest", 0.04), i / 2.0), FRONT, O + 0.0165 + ease(FRONT, t.m("chest")), 0.0085);
      band(c, "belt", t, waist - 0.028 / L, waist + 0.026 / L, 0, 0, {.steps = 5, .offset = [=](double, double th, double tt) { return fit(th, tt) + 0.005 + 0.011 * near(th, FRONT, 0.35); }, .lipStart = 0.004, .lipEnd = 0.004, .tear = false});
      const Pt b = on(t, waist, FRONT, O + 0.021);
      const Skin sk = skinAt(t, waist);
      for (const auto& [x, y, w, h] : {V4{0, 0.029, 0.037, 0.0055}, V4{0, -0.029, 0.037, 0.0055}, V4{0.033, 0, 0.0055, 0.034}, V4{-0.033, 0, 0.0055, 0.034}, V4{0.008, 0, 0.022, 0.004}})
        ball(c.m("buckle"), facing(b.p + Vec3(x, y, 0), b.n, {w, h, 0.0045}), sk, {.rows = 4, .cols = 8, .warp = [](Vec3& q) { q.multiplyScalar(1 / max(abs(q.x), abs(q.y), 0.72)); }});
      bodyLines(c, "ink", fit, waist, {.front = 0});
      skirtLines(c, "ink", shape, {FRONT - 0.7, FRONT + 0.7, FRONT - 1.3, FRONT + 1.3}, {0.05, 0.7}, 0.004);
      const double w = arm.m("wrist", -0.012);
      const Fit sl = fitted(c, O - 0.002, {.tight = 0.006, .slack = 0.012, .folds = 0.004});
      fittedSleeves(c, "main", w, sl, {.ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) { furRound(c, "fur", c.tube("arm", side), w - 0.05 / AL, w + 0.008 / AL, [=](double th, double tt) { return sl(th, tt) - 0.001; }, 0.016); });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", -0.05), c.t.torso.m("neckBase", -0.004)), armCover(c.t.armL.m("wrist", -0.014))); },
  });

  registerPart({
    .id = "giftcap",
    .slot = "hat",
    .filed = filed("medieval-modern europe | modern fantasy"),
    .label = "Gift-bringer's cap",
    .about = "A long red cap with a roll of white fur round the brow, its tail fallen over to one side with a ball of the same fur at the end of it.",
    .walks = {"traveller", "performer", "learned", "townsfolk"},
    .channels = {{"main", {.label = "Cap", .color = "#a8232a", .kind = "felt"}}, {"fur", {.label = "Fur", .color = "#f5f1e8", .kind = "fur"}}, {"ink", INK}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, t0 = lineOf(c) - 0.03, g = gapOf(c, t0);
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, t0, g + 0.002 * hs);
      // the bag of it stands up a little, folds over and hangs behind the left ear
      const Vec3 c0 = Vec3(0, 0, 0).applyMatrix4(m), top = onHead(c, 1, FRONT, (g + 0.02 * hs) / hs).p, ear = onHead(c, 0.55, -0.35, (max(hairOffsetAt(c, 0.55, -0.35), 0.01 * hs) + 0.03 * hs) / hs).p;
      const List<Vec3> path{
        c0.clone().lerp(top, 0.1),
        c0.clone().lerp(top, 0.62),
        top + Vec3(0.008 * hs, 0.012 * hs, -0.012 * hs),
        top + Vec3(0.062 * hs, 0.012 * hs, -0.034 * hs),
        top.clone().lerp(ear, 0.62) + Vec3(0.05 * hs, 0.012 * hs, -0.012 * hs),
        ear + Vec3(0.012 * hs, -0.004 * hs, -0.004 * hs),
        ear + Vec3(0.012 * hs, -0.052 * hs, 0),
      };
      const Vec3 e = onHead(c, t0 + 0.03, 0, g / hs).p, fr = onHead(c, t0 + 0.03, FRONT, g / hs).p, bk = onHead(c, t0 + 0.03, BACK, g / hs).p;
      const double rx = abs(e.x), rz = abs(fr.z - bk.z) / 2;
      const Doubles R{1, 0.94, 0.7, 0.47, 0.3, 0.19, 0.1};
      sweep(c.m("main"), hair::smooth(path, 5), [&](double f) {
        const double x = f * 6, i = min(5, floor(x)), r = lerp(R[int(i)], R[int(i) + 1], x - i), k = 1 + 0.03 * sin(f * 34);
        return V2{r * rz * k, r * rx * k};
      }, hd, {.cols = 22, .caps = true, .up = X});
      const Vec3 end = path[6] + Vec3(0, -0.018 * hs, 0);
      ball(c.m("fur"), xf({end.x, end.y, end.z}, {0, 0, 0}, 0.026 * hs), hd, {.rows = 9, .cols = 14, .warp = [](Vec3& q) { q.multiplyScalar(1 + 0.08 * sin(q.x * 9 + q.y * 7) * cos(q.z * 8)); }});
      for (const double s : sides(!c.torn())) sweep(c.m("ink"), {top + Vec3(0.03 * hs, 0.028 * hs, (-0.02 + s * 0.03) * hs), top + Vec3(0.07 * hs, 0.012 * hs, (-0.03 + s * 0.022) * hs)}, 0.0011 * hs, hd, {.cols = 4, .caps = true});
      List<V2> roll;
      for (const double k : spread(0, 1, 11)) roll.push_back({1.0 + 0.17 * pow(max(0, sin(PI * k)), 0.6), lerp(-0.006, 0.046, k)});
      lathe(c.m("fur"), roll, m, hd, {.cols = 48, .warp = [](Vec3& p, double a) {
        const double k = 1 + 0.018 * sin(a * 13) + 0.012 * sin(a * 23);
        p.x *= k, p.z *= k;
      }});
    },
  });
}

// ---- the night the street is full of skeletons ----------------------------------------------------

void bringBones() {
  registerPart({
    .id = "skeletonsuit",
    .slot = "top",
    .filed = filed("modern horror | modern"),
    .label = "Skeleton suit, top",
    .about = "A black jersey with the bones printed on it in white, more or less where they are: breastbone, ribs, a spine down the back, the two bones of the forearm. For one night, and until it is in the wash.",
    .walks = {"performer", "rogue", "townsfolk"},
    .tags = {"skintight", "sleeves"},
    .channels = {{"main", {.label = "Jersey", .color = "#17171b", .kind = "knit"}}, {"bone", {.label = "Bones", .color = "#ece8da", .kind = "felt"}}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.under + 0.0016, hem = t.m("hips", 0.02), top = t.m("neckMid", -0.012), ch = t.m("chest");
      const Line neck = [=] { return top; };
      bodice(c, "main", hem, neck, O);
      // (each is a broad low ridge, most of it under the jersey: broad enough to stay white between its two ink lines)
      const auto bone = [&](const Tube& tube, const Path& path, double r, const Fit& g) { piping(c, "bone", tube, path, [&](double th, double tt) { return g(th, tt) - r * 0.95; }, r * 1.75, 14, 8); };
      const Fit on0 = [=] { return O; }, on2 = [=] { return O + 0.002; };
      const auto rib = [&](int i) { return ch + (0.05 - 0.027 * i) / L; };
      // in front: the breastbone, the collar bones, five ribs a side; the hip bones
      piping(c, "bone", t, [&](double f) { return V2{lerp(ch - 0.055 / L, t.m("collar", -0.02), f), FRONT}; }, O - 0.0078 * 0.95, 0.0078 * 1.75, 16, 8);
      for (const double s : {1, -1}) {
        bone(t, [&](double f) { return V2{lerp(t.m("collar", -0.016), t.m("collar", 0.012), f), FRONT + s * lerp(0.08, 1.2, f)}; }, 0.0052, on0);
        for (int i = 0; i < 5; i++) {
          if (c.torn() && c.rand(i + (s > 0 ? 0 : 7)) < 0.3) continue;
          bone(t, [&](double f) { return V2{rib(i) - (0.016 * sin(PI * f * 0.9) + 0.008 * i * f) / L, FRONT + s * lerp(0.07, 1.28 - 0.05 * i, f)}; }, 0.0052, on0);
        }
        for (int i = 0; i < 5; i++) {
          if (c.ragged() && i == 3) continue;
          bone(t, [&](double f) { return V2{rib(i) + (0.012 - 0.024 * f) / L, BACK + s * lerp(0.06, 1.2, f)}; }, 0.0054, on2);
        }
        bone(t, [&](double f) { return V2{t.m("hips", 0.055) + (0.028 * sin(PI * f) - 0.02 * f) / L, FRONT + s * lerp(0.28, 1.25, f)}; }, 0.0095, on0);
        // the shoulder blade
        const Pt b = on(t, ch + 0.02 / L, BACK + s * 0.62, O + 0.0004);
        ball(c.m("bone"), facing(b.p, b.n, {0.027, 0.036, 0.0026}, s * 0.25), skinAt(t, ch), {.rows = 4, .cols = 10, .warp = [](Vec3& q) { q.x *= 0.55 + 0.45 * q.y, q.z -= 0.8 * q.x * q.x; }});
      }
      for (int i = 0; i < 15; i++) {
        const double y = lerp(t.m("hips", 0.05), t.m("neckBase", 0.004), i / 14.0);
        const Pt b = on(t, y, BACK, O + 0.0008);
        ball(c.m("bone"), facing(b.p, b.n, {0.0105, 0.0088, 0.003}), skinAt(t, y), {.rows = 3, .cols = 8, .warp = [](Vec3& q) { q.x *= 1 - 0.35 * abs(q.y); }});
      }
      for (int i = 0; i < 4; i++) {
        const double y = lerp(t.m("waist", -0.02), ch - 0.09 / L, i / 3.0);
        const Pt b = on(t, y, FRONT, O + 0.0008);
        ball(c.m("bone"), facing(b.p, b.n, {0.0105, 0.0088, 0.003}), skinAt(t, y), {.rows = 3, .cols = 8});
      }
      const double w = arm.m("wrist", -0.006);
      const Fit sl = fitted(c, O, {.tight = 0.0006, .slack = 0.0004});
      fittedSleeves(c, "main", w, sl, {.lip = 0.002, .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double out = 60 * DEG, el = arm.m("elbow");
        const auto knob = [&](double y, double x, double r) {
          const Pt b = on(tube, y, out + x, sl(out, y) + 0.0002);
          ball(c.m("bone"), facing(b.p, b.n, {r, r, 0.0028}), skinAt(tube, y), {.rows = 3, .cols = 8});
        };
        bone(tube, [&](double f) { return V2{lerp(arm.m("shoulder", 0.03), el - 0.03 / AL, f), out}; }, 0.0068, sl);
        knob(arm.m("shoulder", 0.024), 0, 0.014);
        for (const double x : {-0.17, 0.17}) knob(el - 0.026 / AL, x, 0.0085);
        for (const double x : {-0.24, 0.24}) bone(tube, [&](double f) { return V2{lerp(el + 0.02 / AL, w - 0.012 / AL, f), out + x * (0.75 + 0.25 * sin(PI * f))}; }, 0.005, sl);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.02), c.t.torso.m("neckBase", 0)), armCover(c.t.armL.m("wrist", -0.008))); },
  });

  registerPart({
    .id = "skeletontights",
    .slot = "bottom",
    .filed = filed("modern horror | modern"),
    .label = "Skeleton suit, legs",
    .about = "Black tights with a thigh bone, a knee cap and the two bones of the shin printed down the front of each leg.",
    .walks = {"performer", "rogue", "townsfolk"},
    .tags = {"trousers"},
    .channels = {{"main", {.label = "Jersey", .color = "#17171b", .kind = "knit"}}, {"bone", {.label = "Bones", .color = "#ece8da", .kind = "felt"}}},
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double O = LAYER.under + 0.001, LL = leg.length, end = leg.m("ankle", 0.012), knee = leg.m("knee");
      seat(c, "main", O, 0);
      trouserLegs(c, "main", end, O, 0.002, finer(leg, knee, 26, 0.14), c.torn());
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double mid = FRONT - (outer(sgn) == 0 ? 0.12 : -0.12);
        const auto bone = [&](double y0, double y1, double x, double r, double bow = 0) { piping(c, "bone", tube, [&](double f) { return V2{lerp(y0, y1, f), mid + x + bow * sin(PI * f)}; }, O - r * 0.95, r * 1.7, 16, 8); };
        const auto knob = [&](double y, double x, double rx, double ry) {
          const Pt b = on(tube, y, mid + x, O + 0.0004);
          ball(c.m("bone"), facing(b.p, b.n, {rx, ry, 0.0032}), skinAt(tube, y), {.rows = 4, .cols = 10, .warp = [](Vec3& q) { q.z -= 0.5 * q.x * q.x; }});
        };
        bone(leg.m("hip", 0.05), knee - 0.05 / LL, 0, 0.0085);
        knob(leg.m("hip", 0.045), (outer(sgn) == 0 ? -1 : 1) * 0.12, 0.018, 0.015);
        for (const double x : {-0.17, 0.17}) knob(knee - 0.046 / LL, x, 0.0125, 0.012);
        if (!(c.ragged() && sgn > 0)) knob(knee - 0.004 / LL, 0, 0.0175, 0.0185);
        for (const double x : {-0.15, 0.15}) knob(knee + 0.036 / LL, x, 0.0115, 0.0095);
        bone(knee + 0.036 / LL, end - 0.02 / LL, -0.08, 0.0072);
        bone(knee + 0.05 / LL, end - 0.02 / LL, 0.3, 0.0048, 0.08);
      });
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt")), legCover(c.t.legL.m("ankle", 0))); },
  });

  registerPart({
    .id = "skullmask",
    .slot = "mask",
    .filed = filed("medieval-modern horror americas | modern fantasy wasteland"),
    .label = "Skull mask",
    .about = "A moulded mask of a skull over the whole face: deep rims round the eyes, a hole for a nose and all its teeth. It has seen the day of the dead, a few banks and very many school halls.",
    .walks = {"performer", "rogue", "townsfolk"},
    .tags = {"rigid", "eyes"},
    .channels = {{"main", {.label = "Bone", .color = "#e9e3d0", .kind = "plastic"}}, {"dark", {.label = "Hollows", .color = "#141214", .kind = "felt"}}, {"strap", {.label = "Strap", .color = "#2a2522"}}},
    .build = [](Ctx& c) {
      const Tube& head = c.t.head;
      const double hs = c.d.hs, eye = head.m("eyes"), mth = head.m("mouth"), nt = head.m("nose"), W = 1.12, H = head.length;
      const Skin& hd = c.rigid(Head);
      const Ease nose = noseClear(c);
      // cheek bones and brows stand out, the cheeks beside the mouth are hollow
      const Fit face = [=](double th, double t) {
        const double a = abs(th - FRONT);
        const double cheek = 0.012 * exp(-pow((a - 0.72) / 0.26, 2) - pow(((t - (eye - 0.036 / H)) * H) / (0.016 * hs), 2));
        const double brow = 0.008 * exp(-pow(((t - (eye + 0.036 / H)) * H) / (0.013 * hs), 2)) * (1 - smoothstep(0.7, 1.1, a));
        const double hollow = 0.004 * exp(-pow((a - 0.62) / 0.24, 2) - pow(((t - mth) * H) / (0.022 * hs), 2));
        return max(0.008 * hs, nose(th, t) + 0.0035 * hs) + hs * (cheek + brow - hollow);
      };
      c.loft("main", "head", {.from = [=](double th) { return 0.035 + 0.13 * pow(abs(th - FRONT) / W, 2); }, .to = [=](double th) { return 0.86 - 0.1 * pow((th - FRONT) / W, 2); }, .rows = 34, .cols = 46, .theta = V2{FRONT - W, FRONT + W}, .offset = [=](double, double th, double t) { return face(th, t); }, .lipStart = 0.005, .lipEnd = 0.005, .tear = false});
      // hollows: the eyes, the nose, the line between the jaws and the teeth on it
      const auto P = [&](double t, double th, double o) {
        Pt q = onHead(c, t, th, 0);
        q.p.addScaledVector(q.n, face(th, t) + o * hs);
        return q;
      };
      for (const double s : {1, -1}) {
        const double y = eye + 0.002 / H, a = FRONT + s * 0.4;
        sheet(c.m("dark"), 7, 20, [&](double u, double r, Vec3& q) {
          const double k = u * TAU;
          q = P(y + (0.0255 * hs * r * sin(k) * (1 - 0.1 * s * cos(k))) / H, a + 0.27 * r * cos(k), 0.0011).p;
        }, [&] { return hd; }, Z);
        // two sparks, far in
        if (!(c.ragged() && s > 0)) {
          const Pt q = P(y - 0.002 / H, a - s * 0.02, 0.002);
          ball(c.m("main"), facing(q.p, q.n, {0.0034 * hs, 0.0034 * hs, 0.001 * hs}), hd, {.rows = 3, .cols = 7});
        }
        sheet(c.m("dark"), 5, 6, [&](double u, double h, Vec3& q) { q = P(nt - (0.012 * hs) / H + (0.03 * hs * h) / H, FRONT + s * (0.018 + 0.1 * u * pow(1 - h, 0.7)), 0.0012).p; }, [&] { return hd; }, Z);
        if (!c.torn()) sweep(c.m("dark"), {P(0.7, FRONT + s * 0.95, 0.0008).p, P(0.62, FRONT + s * 0.75, 0.0008).p}, [&](double f) { return 0.002 * hs * (1 - 0.7 * f); }, hd, {.cols = 4});
      }
      const auto jaw = [&](double u) { return mth - (0.006 * hs * (1 - u * u)) / H; };
      List<Vec3> line;
      for (const double u : spread(-1, 1, 19)) line.push_back(P(jaw(u), FRONT + u * 0.66, 0.0006).p);
      sweep(c.m("dark"), line, 0.0019 * hs, hd, {.cols = 4, .caps = true});
      for (int i = 0; i < 11; i++) {
        if (c.torn() && (i == 3 || i == 8)) continue;
        const double u = lerp(-0.92, 0.92, i / 10.0), th = FRONT + u * 0.6, h = (0.0135 - 0.004 * u * u) * hs;
        sweep(c.m("dark"), {P(jaw(u) + h / H, th, 0.0004).p, P(jaw(u), th, 0.0007).p, P(jaw(u) - h / H, th, 0.0004).p}, [&](double f) { return 0.0014 * hs * (0.4 + 0.6 * sin(PI * f)); }, hd, {.cols = 4, .caps = true});
      }
      // the strap round the back
      c.loft("strap", "head", {.from = eye + 0.02, .to = eye + 0.085, .cols = 40, .steps = 3, .theta = V2{FRONT + W - 0.05, FRONT + TAU - W + 0.05}, .offset = [=, &c](double, double th, double t) { return max(hairOffsetAt(c, t, th), 0) + 0.0035 * hs; }, .tear = false});
    },
  });
}

// ---- the field ------------------------------------------------------------------------------------

void bringStraw() {
  registerPart({
    .id = "sackmask",
    .slot = "mask",
    .filed = filed("medieval-modern horror europe americas | modern fantasy wasteland"),
    .label = "Sack over the head",
    .about = "A flour sack pulled over the whole head and tied at the neck with string, two holes cut for the eyes, a mouth sewn on with six big stitches. In the field it scares crows; on a doorstep it does better than that.",
    .walks = {"rogue", "performer", "labourer"},
    .tags = {"eyes", "head"},
    .channels = {{"main", {.label = "Sacking", .color = "#b99a6a"}}, {"dark", {.label = "Holes & stitches", .color = "#1d1612", .kind = "felt"}}, {"cord", {.label = "String", .color = "#7a5b34", .kind = "straw"}}, {"patch", {.label = "Patch", .color = "#7c5a3e", .kind = "check"}}, {"straw", {.label = "Straw", .color = "#d6b45c", .kind = "straw"}}},
    .build = [](Ctx& c) {
      const Tube &head = c.t.head, &t = c.t.torso;
      const double hs = c.d.hs, H = head.length, L = t.length, eye = head.m("eyes"), mth = head.m("mouth"), open = c.torn() ? 0.3 : 0, bare = c.has("hat") ? 0 : 1;
      const Skin& hd = c.rigid(Head);
      const Ease nose = noseClear(c);
      const Fit G = [=, &c](double th, double t) {
        const double clear = max(0.009 * hs, nose(th, t) + 0.0035 * hs, bare * min(hairOffsetAt(c, t, th), 0.03 * hs) + 0.005 * hs);
        return clear + hs * (0.0045 * (1 + sin(th * 5 + t * 6)) * (1 - 0.7 * exp(-pow((th - FRONT) / 0.7, 2))) + 0.004 * sin(th * 3 - t * 11) * (1 - exp(-pow((th - FRONT) / 0.8, 2))) + 0.01 * smoothstep(0.82, 1, t));
      };
      c.loft("main", "head", {.from = [](double th) { return 0.03 + 0.09 * smoothstep(110, 180, fromFront(th)); }, .to = 1, .rows = 30, .cols = 56, .offset = [=](double, double th, double t) { return G(th, t); }, .tear = false});
      // gathered under the jaw: a neck to the sack and a frill below the string
      const double n0 = t.m("neckMid", 0.012), g0 = max(0.008, topLayer(c) * 0.4);
      c.loft("main", t, {.from = t.m("neckBase", -0.012), .to = t.m("neckMid", 0.045), .rows = 12, .cols = 48, .offset = [=](double, double th, double tt) {
        const double f = ((tt - n0) * L) / 0.03;
        return g0 + 0.004 + (f > 0 ? 0.017 * min(1.4, f) : 0.026 * min(1.3, -f)) + 0.0028 * sin(th * 14) * min(1, abs(f));
      }, .lipStart = 0.002, .tear = false});
      band(c, "cord", t, n0 - 0.006 / L, n0 + 0.006 / L, g0 + 0.003, 0.005, {.tear = false});
      const Pt k = on(t, n0, FRONT + 0.3, g0 + 0.009);
      const Skin sn = skinAt(t, n0);
      ball(c.m("cord"), facing(k.p, k.n, 0.0075), sn, {.rows = 5, .cols = 8});
      for (const double s : {1, -1}) sweep(c.m("cord"), {k.p, k.p + Vec3(s * 0.012, -0.018, 0.012), k.p + Vec3(s * 0.016, -0.05, 0.014)}, 0.0024, sn, {.cols = 5, .caps = true});
      const auto P = [&](double y, double th, double o) {
        const Pt q = onHead(c, y, th, 0);
        return Vec3(q.p.clone().addScaledVector(q.n, G(th, y) + o * hs));
      };
      // the holes for the eyes, one larger than the other; the mouth
      for (const double s : {1, -1}) sheet(c.m("dark"), 5, 18, [&](double u, double v, Vec3& q) {
        const double a = u * TAU, r = v * (s > 0 ? 1 : 0.84) * (1 + 0.07 * sin(a * 5 + s));
        q = P(eye + (0.02 * hs * r * sin(a)) / H, FRONT + s * 0.42 + 0.23 * r * cos(a), 0.0009);
      }, [&] { return hd; }, Z);
      const auto m = [&](double u) { return mth - 0.006 + (0.022 * hs * u * u) / H; };
      List<Vec3> mouth;
      for (const double u : spread(-1, 1, 17)) mouth.push_back(P(m(u), FRONT + u * 0.68, 0.0003));
      sweep(c.m("dark"), mouth, 0.0018 * hs, hd, {.cols = 4, .caps = true});
      for (int i = 0; i < 6; i++) {
        if (c.ragged() && i == 4) continue;
        const double u = lerp(-0.86, 0.86, i / 5.0), y = m(u), l = 0.0125 * hs * (1 + 0.2 * sin(i * 2.7));
        sweep(c.m("dark"), {P(y + l / H, FRONT + u * 0.68 + 0.02, 0.0003), P(y, FRONT + u * 0.68, 0.001), P(y - l / H, FRONT + u * 0.68 - 0.02, 0.0003)}, 0.002 * hs, hd, {.cols = 4, .caps = true});
      }
      // a patch over one brow, a seam on the crown, straw out at the neck
      c.loft("patch", "head", {.from = eye + 0.17, .to = eye + 0.33, .rows = 5, .cols = 7, .theta = V2{FRONT - 0.78, FRONT - 0.28}, .offset = [=](double, double th, double y) { return G(th, y) + 0.0022 * hs; }, .tear = false});
      for (int i = 0; i < 4; i++) {
        const double y = eye + 0.18 + 0.045 * i;
        for (const double a : {-0.78, -0.28}) sweep(c.m("dark"), {P(y, FRONT + a - 0.05, 0.0016), P(y, FRONT + a + 0.05, 0.003)}, 0.0014 * hs, hd, {.cols = 4, .caps = true});
      }
      for (int i = 0; i < 16; i++) {
        if (c.rand(i + 9) < open) continue;
        const double a = (i / 16.0) * TAU + 0.2 * c.rand(i), l = 0.035 + 0.03 * c.rand(i + 30);
        const Pt q = on(t, t.m("neckBase", -0.004), a, g0 + 0.026);
        const Vec3 dir = q.n.clone().setY(-0.5 - 0.7 * c.rand(i + 50)).normalize();
        sweep(c.m("straw"), {q.p, q.p.clone().addScaledVector(dir, l)}, [](double f) { return 0.0021 * (1 - 0.5 * f); }, skinAt(t, t.m("neckBase")), {.cols = 4, .caps = true});
      }
    },
  });

  registerPart({
    .id = "strawcuffs",
    .slot = "arms",
    .filed = filed("medieval-modern europe horror | modern fantasy"),
    .label = "Straw at the wrists",
    .about = "A bunch of straw tied round each wrist with string, to stick out of a sleeve where a hand might have been.",
    .walks = {"rogue", "performer", "labourer"},
    .channels = {{"main", {.label = "Straw", .color = "#d6b45c", .kind = "straw"}}, {"second", {.label = "Older straw", .color = "#a9853c", .kind = "straw"}}, {"cord", {.label = "String", .color = "#6f5330"}}},
    .build = [](Ctx& c) {
      const Tube& arm = c.t.armL;
      const double AL = arm.length, w = arm.m("wrist", -0.03), g = (c.has("top", "thicksleeves") ? LAYER.outer + 0.004 : c.has("top", "sleeves") || c.has("top", "sleeved") ? LAYER.top + 0.006 : LAYER.under) + 0.002;
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const Skin& hold = c.rigid(side == Side::L ? LeftLowerArm : RightLowerArm);
        band(c, "main", tube, w - 0.012 / AL, w + 0.014 / AL, g, 0.0055, {.steps = 4, .tear = false});
        band(c, "cord", tube, w - 0.004 / AL, w + 0.004 / AL, g + 0.005, 0.0035, {.tear = false});
        const auto middle = [&](double t) { return Vec3((on(tube, t, 0, 0).p + on(tube, t, PI, 0).p) * 0.5); };
        const Vec3 ax = (middle(w + 0.05 / AL) - middle(w)).normalize();
        const int N = c.torn() ? 15 : 30;
        for (int i = 0; i < N; i++)
          for (const double e : {1, -1}) {
            if (e < 0 && i % 2) continue;
            const double a = (double(i) / N) * TAU + 0.15 * c.rand(i + (side == Side::L ? 0 : 50)), l = (e > 0 ? 0.055 : 0.03) + 0.03 * c.rand(i + 70);
            const Pt q = on(tube, w + (0.008 * e) / AL, a, g + 0.002);
            const Vec3 d = (ax * e).addScaledVector(q.n, 0.35 + 0.45 * c.rand(i + 90)).normalize();
            sweep(c.m(i % 3 ? "main" : "second"), {q.p, q.p.clone().addScaledVector(d, l * 0.5).addScaledVector(ax, 0.006 * e), q.p.clone().addScaledVector(d, l)}, [](double f) { return 0.0023 * (1 - 0.5 * f); }, hold, {.cols = 4, .caps = true});
          }
      });
    },
  });
}

// ---- not of this world, or of the nativity play ---------------------------------------------------

void bringWonders() {
  registerPart({
    .id = "halo",
    .slot = "hat",
    .filed = filed("medieval-modern europe | modern fantasy"),
    .label = "Halo",
    .about = "A ring of light that hangs over the head by itself, for a saint; leave it ragged and it is a hoop of gilt wire on a stalk, for the nativity play.",
    .walks = {"performer", "learned", "townsfolk"},
    .channels = {{"glow", {.label = "Light", .color = "#ffd978", .kind = "glow"}}, {"wire", {.label = "Gilt wire", .color = "#d9b04a", .kind = "metal"}}},
    .hat = HatDef{.hair = "keep"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, R = 0.098 * hs;
      const Skin& hd = c.rigid(Head);
      const Vec3 C = onHead(c, 1, FRONT, 0).p + Vec3(0, hairOffsetAt(c, 1, FRONT) + 0.062 * hs, -0.012 * hs);
      const bool old = c.ragged() || c.torn();
      List<double> round = spread(0, TAU, 49);
      round.pop_back();
      List<Vec3> ring;
      for (const double a : round) ring.push_back(C + Vec3(cos(a) * R, (old ? 0.004 * sin(a * 3) * hs : 0) + 0.02 * hs * sin(-a), sin(a) * R));
      sweep(c.m(old ? "wire" : "glow"), ring, old ? 0.0042 * hs : 0.0062 * hs, hd, {.closed = true, .cols = 8});
      if (!old) return;
      // the wire: from the hoop down behind to a band round the head
      const double t0 = 0.86;
      const Vec3 b = onHead(c, t0, BACK, (hairOffsetAt(c, t0, BACK) + 0.003 * hs) / hs).p;
      if (!c.torn()) sweep(c.m("wire"), {C + Vec3(0, 0.02 * hs, -R), C + Vec3(0, -0.03 * hs, -R - 0.004 * hs), b}, 0.0022 * hs, hd, {.cols = 5, .caps = true});
      piping(c, "wire", "head", [=](double f) { return V2{t0, FRONT + f * TAU}; }, [&](double th, double t) { return hairOffsetAt(c, t, th) + 0.002 * hs; }, 0.0024 * hs, 60, 5);
    },
  });

  registerPart({
    .id = "fairywings",
    .slot = "back",
    .filed = filed("steam-modern europe | modern fantasy"),
    .label = "Fairy wings",
    .about = "Two pairs of clear wings, veined like a dragonfly's with a rim of light wire: either they grew there, or they are on two loops of elastic and were bought this afternoon.",
    .walks = {"performer", "townsfolk"},
    .channels = {{"main", {.label = "Membrane", .color = "#c8e6f0", .kind = "glass", .opacity = 0.42}}, {"vein", {.label = "Veins & rim", .color = "#6fa9b8", .kind = "metal"}}, {"spot", {.label = "Spots", .color = "#e6a9cf", .kind = "glass", .opacity = 0.75}}},
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const Skin& chest = c.rigid(Chest);
      const double z0 = back::stand(c) + 0.004, y0 = d.shoulderY - 0.09, k = backScale(c);
      struct Wing { double reach, height, lean, back; };
      const Wing pair[2]{{0.5, 0.17, 0.62, 0.14}, {0.36, 0.14, -0.55, 0.1}};
      for (const double s : {1, -1})
        for (const int w : {0, 1}) {
          const Wing& o = pair[w];
          const Vec3 root(s * 0.022, y0 - 0.05 * w, -z0);
          const double ca = cos(o.lean), sa = sin(o.lean), cut = c.torn() && s > 0 && w == 0 ? 0.62 : 1;
          const auto P = [&](double f, double v, double out = 0) {
            const double h = o.height * pow(max(0, sin(PI * pow(f, 0.72))), 0.72) * (w ? 1.1 : 1), x = f * o.reach * cut, y = v * h * (v > 0 ? 0.62 : 1);
            return root + Vec3(s * (x * ca - y * sa) * k, (x * sa + y * ca) * k, -(o.back * sin(f * 1.7) + 0.02 * v * v * f) * k - out);
          };
          sheet(c.m("main"), 10, 22, [&](double u, double v, Vec3& q) { q = P(0.02 + 0.98 * u, v * 2 - 1); }, [&] { return chest; }, -Z);
          List<Vec3> rim;
          for (const double f : spread(0.02, 1, 22)) rim.push_back(P(f, 1));
          for (const double f : spread(1, 0.02, 22)) rim.push_back(P(f, -1));
          sweep(c.m("vein"), rim, 0.0027, chest, {.closed = true, .cols = 5});
          for (const double v : {-0.62, -0.22, 0.2, 0.6}) {
            List<Vec3> vein;
            for (const double f : spread(0.02, 0.93, 14)) vein.push_back(P(f, v * min(1, f * 2.2)));
            sweep(c.m("vein"), vein, [](double f) { return 0.0021 * (1 - 0.55 * f); }, chest, {.cols = 4});
          }
          for (const double f : {0.4, 0.62, 0.8}) {
            if (c.ragged() && f != 0.62) continue;
            List<Vec3> rib;
            for (const double v : spread(-0.95, 0.95, 9)) rib.push_back(P(f + 0.05 * (1 - v * v), v));
            sweep(c.m("vein"), rib, 0.0013, chest, {.cols = 4});
          }
          if (cut != 1) continue;
          for (const auto& [f, v, r] : {V3{0.8, -0.35, 0.021}, V3{0.68, -0.55, 0.014}, V3{0.86, 0.15, 0.012}})
            for (const double e : {1, -1}) ball(c.m("spot"), facing(P(f, v, 0.0014 * e), -Z, {r * k, r * k, 0.001}), chest, {.rows = 3, .cols = 12});
        }
      // the elastic: a loop over each shoulder, and the boss they hang from
      ball(c.m("vein"), facing(Vec3(0, y0 - 0.02, -z0 - 0.002), -Z, {0.026, 0.042, 0.009}), chest, {.rows = 6, .cols = 12});
      const Tube& t = c.t.torso;
      const auto sk = torsoSkin(c);
      const double G = topLayer(c) + 0.003;
      for (const double s : {1, -1}) {
        const double side = s > 0 ? 0 : PI;
        List<Vec3> p;
        for (const auto& [at, th] : {V2{t.m("chest", 0.06), BACK + s * 0.12}, V2{t.m("collar", -0.04), BACK + s * 0.55}, V2{t.m("collar", 0), side}, V2{t.m("collar", -0.05), FRONT - s * 0.75}, V2{t.m("chest", -0.02), FRONT - s * 1.05}, V2{t.m("chest", -0.05), side}, V2{t.m("chest", -0.03), BACK + s * 0.5}, V2{t.m("chest", 0.03), BACK + s * 0.12}}) p.push_back(on(t, at, th, G).p);
        p[2] = Vec3(s * (d.shX - 0.075), max(p[2].y, d.shoulderY + 0.05 + topLayer(c)), -0.004);
        sweep(c.m("vein"), hair::smooth(p, 4), 0.0026, sk, {.cols = 5});
      }
    },
  });
}

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

}  // namespace

const Named<FlexoidConfig>& PAGEANT_PRESETS() {
  static const Named<FlexoidConfig> all{
    // was at the first one, in the rain, when there were nine people
    {"Metalhead", {
      .age = "adult",
      .build = "heavy",
      .features = "heavy",
      .colors = {{"skin", "#e9b897"}, {"hair", "#3a2618"}, {"eyes", "#566470"}},
      .parts = {
        {"hair", "long"},
        {"beard", "full"},
        {"top", dyed("tee", {{"main", "#141316"}})},
        {"bottom", "jeans"},
        {"boots", "hightops"},
        {"harness", "battlevest"},
        {"arms", "spiked"},
        {"belt", "chain"},
      },
    }},
    // ladies and gentlemen, children of all ages
    {"Ringmaster", {
      .age = "adult",
      .build = "average",
      .features = "hawk",
      .colors = {{"skin", "#e6b092"}, {"hair", "#1e1512"}, {"eyes", "#4c5a62"}},
      .parts = {
        {"hair", "sidepart"},
        {"beard", "moustache"},
        {"hat", "tophat"},
        {"top", "ringcoat"},
        {"bottom", dyed("breeches", {{"main", "#f0ece2"}})},
        {"boots", dyed("tall", {{"main", "#17151a"}})},
        {"gloves", "short"},
      },
    }},
    // has danced on that toe for a week, and it is broken
    {"Ballerina", {
      .age = "adult",
      .build = "slight",
      .frame = "feminine",
      .features = "fine",
      .colors = {{"skin", "#f0d0bc"}, {"hair", "#2e1e16"}, {"eyes", "#5a4a3a"}, {"mouth", "#b5525c"}},
      .parts = {
        {"hair", "chignon"},
        {"top", "tutu"},
        {"bottom", dyed("tights", {{"main", "#f0d9da"}, {"tights", "#f0d9da"}, {"band", "#f0d9da"}})},
        {"boots", "pointeshoes"},
        {"neck", "choker"},
      },
    }},
    // knows, and has it written down twice
    {"Giftbringer", {
      .age = "elder",
      .build = "heavy",
      .features = "round",
      .body = {{"belly", 0.9}},
      .colors = {{"skin", "#eeb49c"}, {"hair", "#f2efe8"}, {"eyes", "#4f7a94"}},
      .parts = {
        {"hair", "long"},
        {"beard", "long"},
        {"hat", "giftcap"},
        {"top", "giftcoat"},
        {"bottom", dyed("trousers", {{"main", "#8c1f26"}})},
        {"boots", dyed("tall", {{"main", "#1b1715"}})},
        {"gloves", "mittens"},
      },
    }},
    // is eight, and has been all these houses already
    {"Partyskeleton", {
      .age = "child",
      .build = "average",
      .features = "round",
      .colors = {{"skin", "#e8b592"}, {"hair", "#5a3a22"}, {"eyes", "#4a6a52"}},
      .parts = {
        {"hair", "short"},
        {"top", "skeletonsuit"},
        {"bottom", "skeletontights"},
        {"boots", dyed("sneakers", {{"main", "#1b1b1f"}})},
        {"mask", "skullmask"},
      },
    }},
    // was put up in May. Nobody put up the second one
    {"Strawman", {
      .age = "adult",
      .build = "slight",
      .features = "lean",
      .colors = {{"skin", "#c9a37c"}, {"hair", "#6a4a2c"}, {"eyes", "#3a2a1c"}},
      .parts = {
        {"hair", "buzz"},
        {"hat", "straw"},
        {"top", "flannel"},
        {"bottom", "overalls"},
        {"boots", "workboots"},
        {"mask", "sackmask"},
        {"arms", "strawcuffs"},
      },
    }},
    // stands on the left of the stable and must not wave
    {"Nativityangel", {
      .age = "child",
      .build = "average",
      .frame = "feminine",
      .features = "heart",
      .colors = {{"skin", "#f1cdb6"}, {"hair", "#d9b36a"}, {"eyes", "#6089a0"}},
      .parts = {
        {"hair", "ringlets"},
        {"hat", "halo"},
        {"top", dyed("robe", {{"main", "#f4f1e8"}})},
        {"bottom", "briefs"},
        {"boots", "sandals"},
        {"back", "wings"},
      },
    }},
    // grants two of the three
    {"Fairy", {
      .age = "adult",
      .build = "slight",
      .frame = "feminine",
      .features = "heart",
      .colors = {{"skin", "#e8bfa6"}, {"hair", "#c9803c"}, {"eyes", "#5aa088"}, {"mouth", "#c25a78"}},
      .parts = {
        {"hair", "halfup"},
        {"hat", "flowerwreath"},
        {"top", dyed("sundress", {{"main", "#b8d8b0"}})},
        {"bottom", "briefs"},
        {"boots", "flats"},
        {"back", "fairywings"},
      },
    }},
  };
  return all;
}

}  // namespace fx::parts

namespace fx {
void bring_parts_pageant() {
  parts::bringStage();
  parts::bringGifts();
  parts::bringBones();
  parts::bringStraw();
  parts::bringWonders();
}
}  // namespace fx
