#include "empire.h"

#include "../config.h"
#include "../core/prims.h"
#include "back.h"
#include "everyday.h"
#include "gear.h"
#include "hats.h"
#include "modern.h"
#include "tops.h"
#include "worlds.h"

/**
 * Powder and empire: the hundred and fifty years in which armies wore bright wool, stood in lines and fired by
 * volleys. Generic: no nation's cut, badge or colour; the channels take any of them.
 */
namespace fx::parts {

using gear::Y, hats::gapOf, tops::Fit;

namespace {

/** `[one, ...more, ...last]` */
List<Cover> all(const Cover& one, const List<Cover>& more, const List<Cover>& last = {}) {
  List<Cover> l{one};
  l.insert(l.end(), more.begin(), more.end());
  l.insert(l.end(), last.begin(), last.end());
  return l;
}

/** A place on a hat: the angle round it, how far out and how high, in units of its band. */
Vec3 onBand(const Mat4& m, double a, double r, double y) { return Vec3(cos(a) * r, y, sin(a) * r).applyMatrix4(m); }

/** The ribbons of a bonnet: down each cheek to the middle of the chin, `wide` across. */
void chinTies(Ctx& c, const Mat4& m, double wide) {
  const double hs = c.d.hs;
  const auto P = [&](double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(m); };
  for (const double s : {1, -1}) sweep(c.m("band"), {P(s * 1.03, 0.004, 0.2), P(s * 1.02, -0.08, 0.26), P(s * 0.86, -0.165, 0.34), P(s * 0.4, -0.225, 0.44), P(0, -0.236, 0.47)}, Girth(wide * hs, 0.0014 * hs), c.rigid(Head), {.cols = 4});
}

void bring() {
  registerPart({
    .id = "linecoat",
    .slot = "top",
    .filed = filed("sail steam europe"),
    .label = "Line infantry coat",
    .about = "A wool coatee shut to a standing collar and cut off square at the waist in front, with short tails behind whose corners are turned back to show the lining. Collar, cuffs, shoulder wings and turnbacks are in a facing colour, a bar of lace lies across the chest at each button, and two broad pale belts cross on the breast under a brass plate: the foot soldier of the age of the musket, of any army.",
    .walks = {"guard"},
    .tags = {"outer", "thicksleeves"},
    .channels = {{"main", {.label = "Coat", .color = "#a8322c"}}, {"facing", {.label = "Facings", .color = "#e0c66a"}}, {"lace", {.label = "Lace", .color = "#ece6d4"}}, {"belts", {.label = "Cross belts", .color = "#ece6d4", .kind = "leather"}}, {"buttons", {.label = "Buttons & plate", .color = "#c9a44a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const Dims& d = c.d;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.002, nk = t.m("neckBase", 0.002), waist = t.m("waist", -0.055);
      const Fit fit = [=] { return O; };
      const Line neck = [=] { return nk; };
      bodice(c, "main", waist, neck, O);
      band(c, "facing", t, nk - 0.006 / L, nk + 0.034 / L, O + 0.0012, 0.003, {.cols = 30, .theta = V2{FRONT + 0.1, FRONT + TAU - 0.1}});
      // buttoned down the front, a bar of lace at each button
      const double top = nk - 0.02 / L;
      const int n = c.ragged() ? 4 : 5;
      strokes(c, "ink", t, O + 0.0006, {{waist, nk, FRONT, FRONT}}, {.width = 0.0016, .taper = false});
      for (int i = 0; i < n; i++) {
        const double y = waist + 0.03 / L + ((top - waist - 0.03 / L) * i) / (n - 1), w = 0.2 + 0.1 * (double(i) / (n - 1));
        band(c, "lace", t, y - 0.006 / L, y + 0.006 / L, O + 0.0008, 0.0016, {.cols = 8, .theta = V2{FRONT - w, FRONT + w}});
      }
      buttonRow(c, "buttons", waist + 0.03 / L, top, n, FRONT, O + 0.003, 0.005, 6);
      bodyLines(c, "ink", fit, waist + 0.02 / L, {.front = 0});
      // the tails: down the back to above the knee, split up the middle, their front corners turned back
      const double W = 1.0;
      const SkirtOpts shape{.top = t.sOf(waist), .hem = d.hipY - (c.torn() ? 0.16 : 0.3), .offset = O, .flare = 0.04, .pleats = 0, .theta = V2{BACK - W, BACK + W}, .hemFn = [=](double th) { return -0.1 * (1 - near(th, BACK, W * 0.9)); }, .cols = 26, .clear = 0.03, .seat = 0.09};
      skirt(c, "main", shape);
      for (const V2& corner : {V2{BACK + W - 0.3, BACK + W}, V2{BACK - W, BACK - W + 0.3}}) skirt(c, "facing", shape.with({.theta = corner, .cols = 4, .range = V2{0.3, 1}, .extra = 0.002, .lip = 0}));
      skirtLines(c, "ink", shape, {BACK}, {0.08, 1});
      rivets(c, "buttons", t, waist + 0.012 / L, {BACK - 0.16, BACK + 0.16}, O + 0.003, 0.005);
      // sleeves with a deep cuff, and a wing on each shoulder
      const double w = arm.m("wrist", -0.012);
      const Fit sl = fitted(c, O - 0.003, {.tight = 0.003, .slack = 0.007, .folds = 0.004});
      fittedSleeves(c, "main", w, sl, {.ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        band(c, "facing", tube, w - 0.075 / AL, w + 0.002 / AL, sl(0, w) + 0.0004, 0.0032);
        if (!c.ragged()) rivets(c, "buttons", tube, w - 0.04 / AL, {170 * DEG, 200 * DEG, 230 * DEG}, sl(0, w) + 0.0036, 0.0038);
        patch(c, "facing", tube, arm.m("shoulder", -0.03), arm.m("shoulder", 0.045), 40 * DEG, 140 * DEG, [=](double, double th, double tt) { return sl(th, tt) + 0.004; }, 0.005, 5);
        strokes(c, "lace", tube, [=](double th, double tt) { return sl(th, tt) + 0.0075; }, {{arm.m("shoulder", 0.04), arm.m("shoulder", 0.04), 45 * DEG, 135 * DEG}}, {.width = 0.004, .taper = false, .n = 8});
      });
      // the belts: one from each shoulder to the other hip (a torn coat has lost one), and the plate where they cross
      const double hi = d.shoulderY + 0.028, lo = d.hipY + 0.1;
      slingStrap(c, "belts", sling(c, {.hi = hi, .lo = lo, .top = 172 * DEG, .extra = 0.004}), 0.026, 0.0036);
      if (c.torn()) return;
      slingStrap(c, "belts", sling(c, {.hi = hi, .lo = lo, .top = 8 * DEG, .extra = 0}), 0.026, 0.0036);
      const Pt at = sling(c, {.hi = hi, .lo = lo, .top = 172 * DEG, .extra = 0.008})(FRONT);
      slab(c.m("buttons"), at, Y, 0.05, 0.064, 0.006, torsoSkin(c)(at.p), {.square = 0.75});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.055), c.t.torso.m("collar", -0.03)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "shako",
    .slot = "hat",
    .filed = filed("sail steam europe"),
    .label = "Shako",
    .about = "A tall stiff cap of felt, a little wider at its flat top than at the head, bound in leather round both ends, with a short peak, a brass plate on the front and a woollen tuft standing above it: the infantry of the line, a drummer, a cadet on parade.",
    .walks = {"guard", "performer"},
    .channels = {{"main", {.label = "Felt", .color = "#1d1d21", .kind = "felt"}}, {"brim", {.label = "Peak & bands", .color = "#111114", .kind = "leather"}}, {"badge", {.label = "Plate", .color = "#c9a44a", .kind = "metal"}}, {"plume", {.label = "Tuft", .color = "#ece6d4", .kind = "felt"}}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, t0 = lineOf(c) - 0.03, GAP = gapOf(c, t0), H = 0.175;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, t0, GAP);
      // a torn one is stove in at one side
      const auto dent = [&](Vec3& p) { if (c.torn() && p.y > H * 0.55 && p.x < 0) p.x *= 0.86; };
      lathe(c.m("main"), {{0.99, -0.003}, {1.016, 0}, {1.03, 0.06}, {1.075, H - 0.004}, {1.07, H}, {0.6, H + 0.002}, {0, H + 0.002}}, m, hd, {.cols = 36, .warp = dent});
      lathe(c.m("brim"), {{1.018, 0.001}, {1.03, 0.004}, {1.036, 0.026}, {1.022, 0.028}}, m, hd, {.cols = 36});
      lathe(c.m("brim"), {{1.066, H - 0.026}, {1.086, H - 0.022}, {1.09, H - 0.002}, {1.07, H + 0.001}}, m, hd, {.cols = 36, .warp = dent});
      peak(c, "brim", t0, GAP, {.r1 = 1.4, .reach = 50, .slope = 0.07, .droop = 0.012, .lift = 0.004});
      if (!c.ragged()) ball(c.m("badge"), facing(onBand(m, FRONT, 1.05, 0.078), Vec3(0, -0.1, 1).normalize(), {0.024 * hs, 0.03 * hs, 0.005 * hs}), hd, {.rows = 4, .cols = 10, .warp = [](Vec3& q) { if (q.y < 0) q.x *= 1 + 0.4 * q.y; }});
      if (c.torn()) return;
      ball(c.m("plume"), facing(onBand(m, FRONT, 0.97, H + (c.ragged() ? 0.02 : 0.034)), Vec3(0, 0, 1), {0.017 * hs, (c.ragged() ? 0.022 : 0.036) * hs, 0.017 * hs}), hd, {.rows = 6, .cols = 10});
      ball(c.m("badge"), facing(onBand(m, FRONT, 1.0, H + 0.002), Vec3(0, 0, 1), {0.012 * hs, 0.008 * hs, 0.012 * hs}), hd, {.rows = 4, .cols = 8});
    },
  });

  registerPart({
    .id = "tailcoat",
    .slot = "top",
    .filed = filed("sail steam europe | modern"),
    .label = "Tail coat",
    .about = "A coat cut away square at the waist in front and left open over a waistcoat, with a high turned collar and broad lapels, two rows of buttons that are only for show, and two long tails behind to the back of the knee: an officer ashore, a dandy, a lawyer, a conductor, a bridegroom of two centuries.",
    .walks = {"gentry", "learned", "performer", "townsfolk"},
    .tags = {"outer", "open", "thicksleeves"},
    .channels = {{"main", {.label = "Coat", .color = "#22304a", .kind = "felt"}}, {"trim", {.label = "Collar & lapels", .color = "#1a2438", .kind = "felt"}}, {"shirt", {.label = "Waistcoat", .color = "#e6dcc0"}}, {"buttons", {.label = "Buttons", .color = "#c9a44a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const Dims& d = c.d;
      const double L = t.length, AL = arm.length, O = LAYER.outer, gap = 0.26, hem = t.m("waist", -0.05), w = arm.m("wrist", -0.01);
      openFront(c, {.hem = hem, .gap = gap, .offset = O, .sleeveTo = w, .sleeveOffset = O - 0.004, .collar = 0, .rows = 22, .shirtFront = gap + 0.5, .shirtTail = true});
      turnCollar(c, "trim", O + 0.001, {.gap = gap + 0.02, .leaf = 0.062, .point = 0.07, .roll = 0.016, .spread = 1.15});
      for (const double s : {1, -1}) buttonRow(c, "buttons", hem + 0.03 / L, t.m("chest", -0.03), c.ragged() ? 2 : 3, FRONT + s * (gap + 0.16), O + 0.003, 0.006, s > 0 ? 3 : 8);
      // the waistcoat's own buttons, down the middle of what shows
      buttonRow(c, "buttons", t.m("hips", 0.06), t.m("chest", -0.07), 4, FRONT, LAYER.top, 0.004, 5);
      // the tails: two, from the waist seam to the back of the knee, each a little rounded at its foot
      const double W = 0.78;
      const HemFn foot = [=, &c](double th) { return -0.16 * pow(1 - near(th, BACK, W), 1.6) - (c.ragged() ? 0.02 * abs(sin(th * 9)) : 0); };
      const SkirtOpts shape{.top = t.sOf(hem), .hem = d.hipY - d.legU + (c.torn() ? 0.2 : 0.04), .offset = O, .flare = 0.03, .pleats = 0, .theta = V2{BACK - W, BACK + W}, .hemFn = foot, .cols = 22, .clear = 0.03, .seat = 0.09};
      skirt(c, "main", shape);
      skirtLines(c, "ink", shape, {BACK}, {0.04, 1}, 0.012);
      skirtLines(c, "ink", shape, {BACK - 0.4, BACK + 0.4}, {0.1, 0.8});
      rivets(c, "buttons", t, hem + 0.012 / L, {BACK - 0.16, BACK + 0.16}, O + 0.003, 0.005);
      strokes(c, "ink", t, O + 0.0006, {{hem, hem, FRONT + gap, FRONT + TAU - gap}, {t.m("shoulder", -0.04), hem, BACK, BACK}}, {.width = 0.0015, .taper = false, .n = 40});
      if (c.torn()) return;
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        band(c, "trim", tube, w - 0.06 / AL, w + 0.002 / AL, O - 0.0036, 0.003);
        rivets(c, "buttons", tube, w - 0.03 / AL, {195 * DEG, 225 * DEG}, O - 0.0004, 0.0038);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.035), c.t.torso.m("collar", -0.025)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "empiredress",
    .slot = "top",
    .filed = filed("sail europe"),
    .label = "High-waisted gown",
    .about = "A light gown with a wide low neck and short puffed sleeves, a ribbon tied close under the breast, and from there one long fall of cloth to the ankle with a border at its foot: a ball, a walk in a park, a daughter to be married off.",
    .walks = {"gentry", "townsfolk", "performer"},
    .frame = "feminine",
    .tags = {"skirted", "lowneck", "halfsleeves"},
    .channels = {{"main", {.label = "Muslin", .color = "#ece6da"}}, {"trim", {.label = "Ribbon & border", .color = "#6a8fb0"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top, waist = t.m("waist", -0.03), high = t.m("chest", -0.09);
      const Line neck = [&t](double th) { return t.m("neckBase", -0.03 - 0.045 * near(th, FRONT, 1.1) - 0.02 * near(th, BACK, 1.0)); };
      underBriefs(c, "main");
      // below the ribbon the cloth falls clear of the waist
      const auto loose = [=](double tt) { return O + 0.012 * smoothstep(high, waist, tt) * smoothstep(high + 0.02 / L, high - 0.03 / L, tt); };
      bodice(c, "main", waist, neck, [=](double, double, double tt) { return loose(tt); });
      piping(c, "trim", t, [&](double f) { return V2{neck(f * TAU) - 0.002 / L, f * TAU}; }, O + 0.0004, 0.0022, 48, 4);
      const double end = arm.m("bicep", 0.02), s0 = arm.m("shoulder", 0.02);
      const Fit sl = fitted(c, O, {.tight = 0.003, .slack = 0.005});
      const Fit full = [=](double th, double tt) { return sl(th, tt) + 0.014 * pow(sin(PI * clamp((tt - s0) / (end - s0), 0, 1)), 0.8) * (1 - 0.5 * near(th, 270 * DEG, 1.2)); };
      fittedSleeves(c, "main", end, full, {.lip = 0.004, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) { band(c, "trim", c.tube("arm", side), end - 0.014 / AL, end + 0.003 / AL, sl(0, end) + 0.0006, 0.0026); });
      band(c, "trim", t, high - 0.013 / L, high + 0.013 / L, O + 0.0016, 0.0028);
      bustLines(c, "ink", [=] { return O; }, {.under = false});
      const HemFn frayed = c.ragged() ? HemFn([](double th) { return -0.02 * abs(sin(th * 4.5)); }) : HemFn();
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = c.torn() ? 0.2 : 0.05, .offset = O + 0.012, .flare = 0.16, .pleats = 10, .pleatDepth = 0.014, .hemFn = frayed, .cols = 56});
      skirt(c, "main", shape);
      if (!c.ragged())
        for (const V2& r : {V2{0.9, 0.92}, V2{0.95, 0.985}}) skirt(c, "trim", shape.with({.range = r, .extra = 0.0014, .lip = 0}));
      skirtLines(c, "ink", shape, pleatLines(shape), {0.0, 0.9});
      // the folds run on up to the ribbon
      List<Stroke> folds;
      for (const double a : {FRONT - 0.7, FRONT - 0.25, FRONT + 0.3, FRONT + 0.75, BACK - 0.5, BACK, BACK + 0.5}) folds.push_back({waist, high - 0.02 / L, a, a});
      strokes(c, "ink", t, [=](double, double tt) { return loose(tt) + 0.0006; }, folds, {.width = 0.0016, .n = 8});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.07)), underBriefsCovers(c), armCover(c.t.armL.m("bicep", 0.02))); },
  });

  registerPart({
    .id = "bicorne",
    .slot = "hat",
    .filed = filed("sail europe"),
    .label = "Bicorne",
    .about = "A cocked hat with its brim pinned up flat before and behind, so that it stands in a crescent with a point over each shoulder, bound with braid, a cockade and a loop of lace on the front: an admiral, a marshal, an ambassador, a gendarme.",
    .walks = {"guard", "gentry"},
    .channels = {{"main", {.label = "Felt", .color = "#1d1d21", .kind = "felt"}}, {"trim", {.label = "Braid", .color = "#c9a44a", .kind = "cloth"}}, {"cockade", {.label = "Cockade", .color = "#8e1f28", .kind = "cloth"}}, {"button", {.label = "Button", .color = "#c9b37a", .kind = "metal"}}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), GAP = gapOf(c, line), R1 = 2.0;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, line, GAP, {.tilt = -4});
      // front and back pinned up against the crown: a point over each shoulder
      const auto cock = [&](Vec3& p, double a) {
        const double r = hyp(p.x, p.z), k = clamp((r - 1) / (R1 - 1), 0, 1.15);
        double fold = pow(abs(sin(a)), 0.7);
        if (c.torn()) fold *= 1 - 0.7 * near(a, 270 * DEG, 1.0);
        const double rr = r * (1 - 0.42 * fold * k) * (1 + 0.1 * (1 - fold) * k);
        p.x = cos(a) * rr;
        p.z = sin(a) * rr;
        p.y += 0.13 * fold * pow(k, 1.1) - 0.02 * (1 - fold) * k;
      };
      brim(c, m, {.r1 = R1, .y = [] { return 0.004; }, .n = 9, .warp = cock, .edge = c.ragged() ? "" : "trim", .sweat = "main", .cols = 54});
      lathe(c.m("main"), {{1.022, 0.004}, {1.0, 0.04}, {0.96, 0.07}, {0.82, 0.092}, {0.5, 0.104}, {0, 0.107}}, m, hd, {.cols = 32});
      if (c.torn()) return;
      const auto at = [&](double a, double r) {
        Vec3 p(cos(a) * r, 0.004, sin(a) * r);
        cock(p, a);
        return p.applyMatrix4(m);
      };
      const double a0 = FRONT - 0.34;
      const Vec3 out = Vec3(cos(a0) * 0.3, 0.2, 1).normalize(), pos = at(a0, 1.7).addScaledVector(out, 0.007 * hs);
      ball(c.m("cockade"), facing(pos, out, {0.022 * hs, 0.022 * hs, 0.005 * hs}), hd, {.rows = 4, .cols = 12});
      ball(c.m("button"), facing(pos.clone().addScaledVector(out, 0.005 * hs), out, {0.007 * hs, 0.007 * hs, 0.004 * hs}), hd, {.rows = 4, .cols = 8});
      // the loop of lace from the cockade down to the band
      sweep(c.m("trim"), {pos.clone().addScaledVector(out, 0.003 * hs), at(a0, 1.35).addScaledVector(out, 0.008 * hs), at(a0, 1.08).addScaledVector(out, 0.006 * hs)}, Girth(0.0045 * hs, 0.0016 * hs), hd, {.cols = 4});
    },
  });

  registerPart({
    .id = "bonnet",
    .slot = "hat",
    .filed = filed("sail steam europe"),
    .label = "Bonnet",
    .about = "A bonnet of straw or stiffened cloth: a soft crown over the back of the head and a deep brim that stands forward round the face and comes down past the cheeks, a ribbon round the crown tied in a bow under the chin: a governess, a farmer's wife at market, a lady in an open carriage.",
    .walks = {"townsfolk", "gentry", "traveller"},
    .frame = "feminine",
    .channels = {{"main", {.label = "Straw", .color = "#d8bd7c", .kind = "straw"}}, {"band", {.label = "Ribbon", .color = "#6a8fb0", .kind = "cloth"}}, {"ink", INK}},
    .hat = HatDef{.hair = "tuck", .low = 0.5},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, t0 = lineOf(c) - 0.02, GAP = gapOf(c, t0), limp = c.ragged() ? 1 : 0, T = 0.105;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, t0, GAP, {.tilt = -14});
      // forward round the face, down past the cheeks, and no more than a roll at the nape
      const auto poke = [&](Vec3& p) {
        const double r = hyp(p.x, p.z), k = clamp((r - 1) / 0.55, 0, 1), fz = p.z / r, fore = smoothstep(-0.25, 0.7, fz), side = 1 - abs(fz);
        const double rr = 1 + (r - 1) * (0.12 + 0.88 * fore);
        p.x *= (rr / r) * (1 - 0.1 * k * fore);
        p.z = (p.z * rr) / r + 0.5 * fore * k;
        p.y += k * (-(0.14 + 0.02 * limp) * side * fore - 0.02 * (1 - fore) - 0.012 * fore);
      };
      brim(c, m, {.r1 = 1.55, .y = [](double r) { return -0.004 - 0.02 * (r - 1); }, .n = 7, .warp = poke, .sweat = "band", .cols = 44});
      const auto bag = [&](Vec3& p) {
        p.z -= 0.16 * smoothstep(0.02, 0.07, p.y) * smoothstep(0.3, -0.8, p.z);
        p.y -= 0.01 * limp * smoothstep(0.6, 1, p.y / T);
      };
      lathe(c.m("main"), {{1.02, -0.004}, {1.012, 0.03}, {0.97, 0.062}, {0.82, 0.088}, {0.5, T - 0.003}, {0, T}}, m, hd, {.cols = 36, .warp = bag});
      lathe(c.m("band"), {{1.028, 0.002}, {1.034, 0.006}, {1.026, 0.028}, {1.016, 0.03}}, m, hd, {.cols = 36});
      if (c.torn()) return;
      // the ribbon down each cheek to a bow under the chin
      chinTies(c, m, 0.007);
      const Vec3 out = Vec3(0, -0.3, 1).normalize();
      for (const double s : {1, -1}) ball(c.m("band"), facing(Vec3(s * 0.2, -0.238, 0.52).applyMatrix4(m), out, {0.017 * hs, 0.009 * hs, 0.005 * hs}, s * 0.3), hd, {.rows = 4, .cols = 8});
      ball(c.m("band"), facing(Vec3(0, -0.238, 0.54).applyMatrix4(m), out, {0.006 * hs, 0.007 * hs, 0.005 * hs}), hd, {.rows = 4, .cols = 6});
    },
  });

  registerPart({
    .id = "prairiedress",
    .slot = "top",
    .filed = filed("steam frontier"),
    .label = "Prairie dress",
    .about = "A calico work dress shut to a small band at the throat: a yoke across the breast with a frill along its seam, buttons down to a band at the waist, long sleeves gathered into a cuff, and a full skirt to the ankle that ends in a deep gathered flounce: a homesteader, a schoolmistress of a one-room school, a wagon on the trail.",
    .walks = {"townsfolk", "labourer", "traveller"},
    .frame = "feminine",
    .tags = {"skirted", "longsleeve"},
    .channels = {{"main", {.label = "Calico", .color = "#6f84a0"}}, {"trim", {.label = "Collar, frill & cuffs", .color = "#e9e2d0"}}, {"button", {.label = "Buttons", .color = "#d9d2c0", .kind = "plastic"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.001, waist = t.m("waist", -0.03), yoke = t.m("chest", 0.05);
      const Line neck = neckline(c, 0.006);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, O);
      collarTrim(c, "trim", neck, O + 0.0006, 0.02);
      bustLines(c, "ink", [=] { return O; }, {.under = false});
      // the yoke: a seam across the breast and round the back, a frill standing off it (gone when it is torn)
      strokes(c, "ink", t, O + 0.0005, {{yoke, yoke, FRONT - 1.5, FRONT + 1.5}, {yoke, yoke, BACK - 1.5, BACK + 1.5}}, {.width = 0.0014, .taper = false, .n = 14});
      if (!c.torn()) band(c, "trim", t, yoke - 0.02 / L, yoke + 0.004 / L, O + 0.003, 0.004);
      const double v = neck(FRONT);
      const int n = c.ragged() ? 3 : 5;
      for (int i = 0; i < n; i++) rivets(c, "button", t, lerp(waist + 0.04 / L, v - 0.03 / L, double(i) / (n - 1)), {FRONT}, O + 0.006, 0.0058);
      strokes(c, "ink", t, O + 0.0005, {{waist + 0.02 / L, v - 0.005 / L, FRONT + 0.05, FRONT + 0.05}}, {.width = 0.0014, .taper = false, .n = 8});
      band(c, "main", t, waist - 0.014 / L, waist + 0.02 / L, O + 0.003, 0.003);
      // the skirt: full, to the ankle, with a flounce gathered onto it under a band of the trim
      const HemFn frayed = c.ragged() ? HemFn([](double th) { return -0.035 * abs(sin(th * 3.5)); }) : HemFn();
      const SkirtOpts shape{.top = t.sOf(waist), .hem = c.torn() ? 0.3 : 0.13, .offset = O + 0.004, .flare = 0.24, .pleats = 12, .pleatDepth = 0.01, .hemFn = frayed, .rows = 18, .cols = 56};
      skirt(c, "main", shape);
      skirtLines(c, "ink", shape, pleatLines(shape), {0.08, 0.74});
      if (!c.torn()) {
        skirt(c, "main", shape.with({.pleats = 26, .pleatDepth = 0.011, .cols = 78, .range = V2{0.76, 1}, .extra = 0.007}));
        skirt(c, "trim", shape.with({.range = V2{0.745, 0.775}, .extra = 0.012, .lip = 0}));
      }
      // long sleeves, full above a cuff
      const double end = arm.m("wrist", -0.005), el = arm.m("elbow");
      fittedSleeves(c, "main", end, [=](double, double tt) { return O + 0.003 + 0.012 * smoothstep(el - 0.1 / AL, end - 0.07 / AL, tt) * smoothstep(end, end - 0.035 / AL, tt); }, {.lip = 0.004, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) { band(c, "trim", c.tube("arm", side), end - 0.036 / AL, end + 0.002 / AL, O + 0.0045, 0.003); });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.03)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.02))); },
  });

  registerPart({
    .id = "sunbonnet",
    .slot = "hat",
    .filed = filed("steam frontier"),
    .label = "Sunbonnet",
    .about = "A cloth sunbonnet: a deep stitched brim like a scoop round the face, a full soft crown gathered behind it, a curtain of cloth over the nape against the sun, and two ties knotted under the chin: a homestead, a hayfield, a wagon seat, a garden at noon.",
    .walks = {"townsfolk", "labourer", "traveller"},
    .frame = "feminine",
    .channels = {{"main", {.label = "Calico", .color = "#d9d0b8", .kind = "cloth"}}, {"band", {.label = "Binding & ties", .color = "#6f84a0", .kind = "cloth"}}, {"ink", INK}},
    .hat = HatDef{.hair = "hide"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, t0 = lineOf(c) - 0.02, GAP = gapOf(c, t0), limp = c.ragged() ? 1 : 0, T = 0.118;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, t0, GAP, {.tilt = -16});
      // a scoop: straight forward past the face and down past the cheeks, nothing at the nape
      const auto scoop = [&](Vec3& p) {
        const double r = hyp(p.x, p.z), k = clamp((r - 1) / 0.7, 0, 1), fz = p.z / r, fore = smoothstep(-0.3, 0.55, fz), side = 1 - abs(fz);
        const double rr = 1 + (r - 1) * (0.04 + 0.5 * fore);
        p.x *= (rr / r) * (1 - 0.06 * k * fore);
        p.z = (p.z * rr) / r + 0.72 * fore * k;
        p.y += k * (-(0.17 + 0.03 * limp) * side * fore - 0.02 * (1 - fore) + (0.01 - 0.03 * limp) * fore);
      };
      brim(c, m, {.r1 = 1.7, .y = [](double r) { return -0.004 - 0.012 * (r - 1); }, .n = 8, .warp = scoop, .sweat = "band", .cols = 48});
      // the crown: a bag gathered into the brim, full behind
      const auto bag = [&](Vec3& p) {
        p.z -= 0.24 * smoothstep(0.015, 0.075, p.y) * smoothstep(0.35, -0.8, p.z);
        p.y -= (0.012 + 0.014 * limp) * smoothstep(0.5, 1, p.y / T) * smoothstep(0.2, -0.6, p.z);
      };
      lathe(c.m("main"), {{1.02, -0.004}, {1.03, 0.03}, {1.0, 0.066}, {0.84, 0.096}, {0.5, T - 0.003}, {0, T}}, m, hd, {.cols = 40, .warp = bag});
      lathe(c.m("band"), {{1.03, 0}, {1.038, 0.004}, {1.036, 0.016}, {1.026, 0.019}}, m, hd, {.cols = 36});
      if (c.torn()) return;
      // the curtain: from the band down over the nape, and nothing of it in front of the ears
      const auto nape = [&](Vec3& p) {
        const double r = hyp(p.x, p.z), k = smoothstep(-0.55, 0.05, p.z / r), rr = lerp(r, 1.0, k);
        p.x *= rr / r;
        p.z *= rr / r;
        p.y = lerp(p.y, 0.002, k);
        p.y -= 0.006 * abs(sin(atan2(p.x, p.z) * 7)) * (1 - k);
      };
      lathe(c.m("main"), {{1.24, -0.115 - 0.01 * limp}, {1.14, -0.075}, {1.06, -0.03}, {1.02, 0.004}}, m, hd, {.cols = 40, .warp = nape});
      // the ties down each cheek to a knot under the chin, two ends hanging
      const auto P = [&](double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(m); };
      chinTies(c, m, 0.006);
      ball(c.m("band"), facing(P(0, -0.238, 0.5), Vec3(0, -0.3, 1).normalize(), {0.008 * hs, 0.008 * hs, 0.006 * hs}), hd, {.rows = 4, .cols = 6});
      for (const double s : {1, -1}) sweep(c.m("band"), {P(0, -0.24, 0.5), P(s * 0.08, -0.275, 0.52), P(s * 0.12, -0.32, 0.5)}, Girth(0.006 * hs, 0.0014 * hs), hd, {.cols = 4});
    },
  });

  registerPart({
    .id = "crinoline",
    .slot = "top",
    .filed = filed("steam europe"),
    .label = "Crinoline gown",
    .about = "A gown over a hooped petticoat: a close pointed bodice with a deep frill round a wide neck, sleeves that open in a flounce below the elbow, and a great bell of a skirt to the floor in three tiers, which stands off the legs and sways as one piece: a ballroom, a parlour, a plantation porch.",
    .walks = {"gentry", "performer"},
    .frame = "feminine",
    .tags = {"skirted", "lowneck", "halfsleeves"},
    .channels = {{"main", {.label = "Silk", .color = "#7a4a78"}}, {"trim", {.label = "Frills & tiers", .color = "#e9dfe6"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.001, waist = t.m("waist", -0.03);
      const Line neck = [&t](double th) { return t.m("neckBase", -0.034 - 0.04 * near(th, FRONT, 1.1) - 0.02 * near(th, BACK, 1.0)); };
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, O);
      // the frill round the neck, standing off the shoulders
      c.loft("trim", t, {.from = [=](double th) { return neck(th) - 0.05 / L; }, .to = [=](double th) { return neck(th) + 0.003 / L; }, .rows = 4, .cols = 56, .offset = [=](double k, double th) { return O + 0.002 + (0.008 + 0.003 * sin(th * 18)) * (1 - k); }, .lipStart = 0.003});
      // the seams of a boned bodice, and its point below the waist in front
      List<Stroke> seams;
      for (const double s : {1, -1}) {
        seams.push_back({waist + 0.01 / L, t.m("chest", -0.05), FRONT + s * 0.2, FRONT + s * 0.42});
        seams.push_back({waist + 0.01 / L, t.m("chest", 0.0), BACK + s * 0.25, BACK + s * 0.5});
      }
      strokes(c, "ink", t, O + 0.0005, seams, {.width = 0.0014, .taper = false, .n = 10});
      bustLines(c, "ink", [=] { return O; }, {.under = false});
      // the bell: it hangs from the hips on its hoops, and still gives to a knee, so that its wearer can sit down in it
      const HemFn frayed = c.ragged() ? HemFn([](double th) { return -0.03 * abs(sin(th * 3.5)); }) : HemFn();
      const SkirtOpts shape{.top = t.sOf(waist), .hem = c.torn() ? 0.16 : 0.03, .offset = O + 0.006, .flare = 0.95, .pleats = 14, .pleatDepth = 0.012, .hemFn = frayed, .rows = 18, .cols = 56, .stiff = 0.3, .bloom = 0.05, .clear = 0.05};
      skirt(c, "main", shape);
      for (const V2& r : c.ragged() ? List<V2>{{0.62, 0.66}} : List<V2>{{0.36, 0.4}, {0.62, 0.66}, {0.93, 1}}) skirt(c, "trim", shape.with({.range = r, .extra = 0.004, .lip = 0.003}));
      skirtLines(c, "ink", shape, pleatLines(shape), {0.05, 0.92});
      c.loft("main", t, {.from = waist - 0.05 / L, .to = waist + 0.004 / L, .rows = 3, .cols = 8, .theta = V2{FRONT - 0.3, FRONT + 0.3}, .offset = [=](double k, double th) { return O + 0.008 + 0.01 * (1 - k) * near(th, FRONT, 0.3); }, .lipStart = 0.002});
      // sleeves to below the elbow, opening in a flounce
      const double end = arm.m("elbow", 0.07), from = arm.m("elbow", 0.0);
      const Fit sl = fitted(c, O, {.tight = 0.003, .slack = 0.004});
      fittedSleeves(c, "main", end, sl, {.lip = 0.004, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        c.loft("trim", tube, {.from = from, .to = end + 0.05 / AL, .rows = 6, .cols = 20, .offset = [=](double k, double th) { return sl(th, from) + 0.002 + 0.03 * k * k + 0.004 * sin(th * 7) * k; }, .lipEnd = 0.005});
        band(c, "main", tube, from - 0.012 / AL, from + 0.006 / AL, sl(0, from) + 0.002, 0.003);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.075)), underBriefsCovers(c), armCover(c.t.armL.m("elbow", 0.07))); },
  });

  registerPart({
    .id = "pithhelmet",
    .slot = "hat",
    .filed = filed("steam machine europe | modern"),
    .label = "Sun helmet",
    .about = "A light domed helmet covered in pale cloth, with a brim that slopes down all round and longer over the neck, a folded scarf round the crown and a small vent on top: an expedition, a survey, a garrison in a hot country.",
    .walks = {"traveller", "guard", "learned", "gentry"},
    .channels = {{"main", {.label = "Cloth cover", .color = "#d9cfb4", .kind = "felt"}}, {"band", {.label = "Scarf & lining", .color = "#8a7a56", .kind = "cloth"}}, {"trim", {.label = "Vent", .color = "#b8923f", .kind = "metal"}}, {"ink", INK}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double t0 = lineOf(c) - 0.01, GAP = gapOf(c, t0), limp = c.ragged() ? 1 : 0, H = 0.155;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, t0, GAP, {.tilt = -4});
      // the brim: steep, and drawn out behind to shade the neck
      const auto shade = [&](Vec3& p) {
        const double r = hyp(p.x, p.z), k = clamp((r - 1) / 0.42, 0, 1), back = smoothstep(0.1, -0.9, p.z / r);
        p.z -= 0.2 * back * k;
        p.y -= (0.012 + 0.02 * limp) * back * k;
      };
      brim(c, m, {.r1 = 1.42, .y = [](double r) { return -0.004 - 0.11 * (r - 1); }, .n = 6, .warp = shade, .sweat = "band", .cols = 40});
      lathe(c.m("main"), {{1.02, -0.004}, {1.012, 0.035}, {0.96, 0.085}, {0.82, 0.125}, {0.56, H - 0.008}, {0.2, H}, {0, H + 0.001}}, m, hd, {.cols = 36});
      lathe(c.m("band"), {{1.022, 0.008}, {1.05, 0.014}, {1.045, 0.04}, {1.012, 0.05}}, m, hd, {.cols = 36});
      if (!c.torn()) lathe(c.m("trim"), {{0.1, H - 0.002}, {0.11, H + 0.008}, {0.06, H + 0.016}, {0, H + 0.018}}, m, hd, {.cols = 10});
      // the four seams of the cover
      for (int i = 0; i < 4; i++) {
        const double a = (i + 0.5) * (TAU / 4);
        List<Vec3> seam;
        for (const V2& q : {V2{1.012, 0.052}, V2{0.962, 0.085}, V2{0.822, 0.125}, V2{0.562, H - 0.008}, V2{0.14, H}}) seam.push_back(onBand(m, a, q[0] + 0.006, q[1] + 0.001));
        sweep(c.m("ink"), seam, 0.0012 * c.d.hs, hd, {.cols = 4});
      }
    },
  });

  registerPart({
    .id = "mobcap",
    .slot = "hat",
    .filed = filed("sail steam europe"),
    .label = "Mob cap",
    .about = "A soft round cap of white linen gathered onto a band, full enough to take all the hair, with a frill standing out round the face and the neck and a ribbon tied in a bow at the front: a housemaid, a cook, a grandmother, a lady at home in the morning.",
    .walks = {"labourer", "townsfolk", "gentry"},
    .frame = "feminine",
    .channels = {{"main", {.label = "Linen", .color = "#f1ede2"}}, {"trim", {.label = "Ribbon", .color = "#6a8fb0"}}, {"ink", INK}},
    .hat = HatDef{.line = 0.66, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double t0 = lineOf(c) - 0.015, GAP = gapOf(c, t0), H = 0.15;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, t0, GAP, {.tilt = -14, .lift = 0.004});
      // the frill: short, rippled all the way round
      const auto ripple = [&](Vec3& p, double a) { p.y += (0.012 * sin(a * 16) - (c.ragged() ? 0.02 : 0.004)) * clamp((hyp(p.x, p.z) - 1) / 0.26, 0, 1); };
      brim(c, m, {.r1 = 1.26, .y = [](double r) { return -0.002 - 0.05 * (r - 1); }, .n = 4, .warp = ripple, .sweat = "main", .cols = 64});
      // the crown, gathered into the band and puffed out above it
      const auto soft = [&](Vec3& p, double a) {
        const double k = clamp(p.y / H, 0, 1), g = sin(PI * min(1, k * 1.6)), s = 1 + 0.03 * sin(a * 9) * (1 - k) * g;
        p.x *= s;
        p.z *= s;
        p.z -= 0.1 * g * (0.4 + 0.6 * k);
        p.y -= (c.ragged() ? 0.02 : 0) * k;
      };
      lathe(c.m("main"), {{1.015, 0.0}, {1.1, 0.022}, {1.2, 0.06}, {1.16, 0.105}, {0.9, 0.138}, {0.45, H}, {0, H + 0.002}}, m, hd, {.cols = 36, .warp = soft});
      lathe(c.m("trim"), {{1.018, -0.002}, {1.05, 0.004}, {1.048, 0.022}, {1.02, 0.028}}, m, hd, {.cols = 36});
      if (c.torn()) return;
      // the bow
      const auto lump = [&](const Vec3& at, const Vec3& size) { ball(c.m("trim"), m.clone().multiply(Mat4().makeTranslation(at.x, at.y, at.z)).multiply(Mat4().makeScale(size.x, size.y, size.z)), hd, {.rows = 4, .cols = 6}); };
      for (const double s : {1, -1}) lump(Vec3(s * 0.2, 0.016, 1.06), Vec3(0.17, 0.017, 0.05));
      lump(Vec3(0, 0.014, 1.08), Vec3(0.07, 0.012, 0.05));
    },
  });

  registerPart({
    .id = "cloche",
    .slot = "hat",
    .filed = filed("machine europe"),
    .label = "Bell hat",
    .about = "A close bell of felt pulled down to the brows and over the ears, with a brim no wider than a finger turned down all round and a broad ribbon with a flat bow at one side: a dance hall, a motor car, a shop girl on her day off.",
    .walks = {"townsfolk", "gentry", "performer"},
    .frame = "feminine",
    .channels = {{"main", {.label = "Felt", .color = "#5a2a3a", .kind = "felt"}}, {"band", {.label = "Ribbon", .color = "#1c1714"}}, {"ink", INK}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, t0 = lineOf(c) - 0.04, GAP = gapOf(c, t0), H = 0.15;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, t0, GAP, {.tilt = -8});
      brim(c, m, {.r1 = 1.16, .y = [](double r) { return -0.004 - 0.22 * (r - 1); }, .n = 4, .warp = [&](Vec3& p, double a) { p.y += (c.ragged() ? 0.008 : 0) * sin(a * 5); }, .sweat = "main", .cols = 40});
      lathe(c.m("main"), {{1.02, -0.004}, {1.035, 0.03}, {1.02, 0.075}, {0.9, 0.118}, {0.62, H - 0.008}, {0.25, H}, {0, H + 0.001}}, m, hd, {.cols = 36});
      lathe(c.m("band"), {{1.024, 0.004}, {1.048, 0.008}, {1.05, 0.04}, {1.036, 0.046}}, m, hd, {.cols = 36});
      if (c.torn()) return;
      // the bow, flat against the left side
      const Vec3 out(1, 0, 0);
      for (const double s : {1, -1}) ball(c.m("band"), facing(onBand(m, s * 0.2, 1.066, 0.026 + s * 0.004), out, {0.026 * hs, 0.013 * hs, 0.006 * hs}), hd, {.rows = 4, .cols = 8});
      ball(c.m("band"), facing(onBand(m, 0, 1.075, 0.026), out, {0.008 * hs, 0.016 * hs, 0.007 * hs}), hd, {.rows = 4, .cols = 6});
    },
  });

  registerPart({
    .id = "bibshirt",
    .slot = "top",
    .filed = filed("steam frontier | wasteland"),
    .label = "Bib-front shirt",
    .about = "A wool pullover shirt with a panel buttoned across the chest by a row of buttons down each side of it, a small fall collar, and full sleeves gathered into buttoned cuffs: worn on its own as a blouse by a horse soldier, a fireman, a teamster, a riverboat hand. Piped round the bib; a ragged one has the bib hanging open at one corner.",
    .walks = {"guard", "labourer", "traveller"},
    .tags = {"ease", "sleeves"},
    .channels = {{"main", {.label = "Wool", .color = "#2f3f5c"}}, {"bib", {.label = "Bib", .color = "#2a3852"}}, {"trim", {.label = "Piping, collar & cuffs", .color = "#d9b85a"}}, {"buttons", {.label = "Buttons", .color = "#c9a94a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top, hem = t.m("hips", 0.02);
      const Fit fit = [=, ease = torsoEase(c)](double th, double tt) { return O + ease(th, tt); };
      const Line neck = [&t](double th) { return t.m("neckBase", -0.012 - 0.022 * near(th, FRONT, 0.45)); };
      c.loft("main", t, {.from = hem, .to = neck, .rows = 30, .offset = [=](double, double th, double tt) { return fit(th, tt); }, .lipStart = 0.007, .lipEnd = 0.006});
      // the bib: a shield from the collar bones to the bottom of the ribs, narrower at its foot, piped all round
      const double b0 = t.m("ribs", -0.035), b1 = neck(FRONT) - 0.012 / L;
      const auto half = [=](double tt) { return lerp(0.42, 0.66, smoothstep(b0, b1, tt)); };
      const bool loose = c.ragged() || c.torn();
      c.loft("bib", t, {.from = b0, .to = b1, .rows = 34, .cols = 28, .theta = V2{FRONT - 0.66, FRONT + 0.66}, .offset = [=](double, double th, double tt) {
        if (abs(th - FRONT) > half(tt)) return -0.004;
        return fit(th, tt) + 0.004 + (loose ? 0.012 * smoothstep(b1 - 0.07 / L, b1, tt) * smoothstep(0.2, 0.6, FRONT - th) : 0);
      }, .lipStart = 0.003, .lipEnd = 0.003});
      const Over sewn = [=](double th, double tt) { return fit(th, tt) + 0.0035; };
      for (const double s : {1, -1}) piping(c, "trim", t, [&](double f) { const double tt = lerp(b0, b1, f); return V2{tt, FRONT + s * half(tt)}; }, sewn, 0.0048, 14);
      piping(c, "trim", t, [&](double f) { return V2{b0, FRONT + lerp(-half(b0), half(b0), f)}; }, sewn, 0.0048, 8);
      for (const double s : {1, -1}) {
        if (loose && s < 0) continue;
        for (int i = 0; i < 5; i++) {
          const double tt = lerp(b0, b1, 0.12 + 0.19 * i);
          rivets(c, "buttons", t, tt, {FRONT + s * (half(tt) - 0.12)}, [=](double th, double a) { return fit(th, a) + 0.0066; }, 0.0058);
        }
      }
      turnCollar(c, "trim", O, {.gap = 0.1, .leaf = 0.026, .point = 0.03, .roll = 0.01});
      bodyLines(c, "ink", fit, t.m("hips", 0.05), {.front = 0.0});
      const double yoke = t.m("shoulder", -0.05);
      strokes(c, "ink", t, fit, {{yoke, yoke, BACK - 1.05, BACK + 1.05}}, {.width = 0.002, .taper = false, .n = 12});
      // full sleeves to a buttoned cuff
      const double end = arm.m("wrist", -0.01);
      const Fit sl = fitted(c, O - 0.001, {.tight = 0.002, .slack = 0.006});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        band(c, "trim", tube, end - 0.045 / AL, end + 0.003 / AL, sl(0, end) + 0.0008, 0.003);
        rivets(c, "buttons", tube, end - 0.022 / AL, {-90 * DEG}, sl(0, end) + 0.0045, 0.0046);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.02), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("wrist", -0.01))); },
  });

  registerPart({
    .id = "kepi",
    .slot = "hat",
    .filed = filed("steam machine europe | modern"),
    .label = "Kepi",
    .about = "A low cloth cap with a flat round top that tips forward over a short square peak, a band of another colour, a chin strap buttoned above the peak and a small badge: a soldier of the last century but one, a gendarme, a postman, a station master.",
    .walks = {"guard", "labourer", "townsfolk"},
    .channels = {{"main", {.label = "Cloth", .color = "#2f3f5c", .kind = "felt"}}, {"band", {.label = "Band", .color = "#8c2f2f", .kind = "felt"}}, {"brim", {.label = "Peak & strap", .color = "#15151a", .kind = "leather"}}, {"badge", {.label = "Badge & buttons", .color = "#c9a44a", .kind = "metal"}}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, t0 = lineOf(c) - 0.03, GAP = gapOf(c, t0), H = 0.1;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, t0, GAP);
      // the top tips forward: high at the back and low over the peak, and a crushed one sags
      const auto tip = [&](Vec3& p) {
        const double k = clamp(p.y / H, 0, 1), r = max(1, hyp(p.x, p.z));
        p.y -= (0.03 + (c.ragged() ? 0.014 : 0)) * k * k * (0.5 + (0.5 * p.z) / r);
        p.z += 0.1 * k;
      };
      lathe(c.m("main"), {{0.99, -0.003}, {1.016, 0}, {1.012, 0.04}, {0.965, H - 0.006}, {0.95, H}, {0.9, H - 0.006}, {0.5, H - 0.01}, {0, H - 0.01}}, m, hd, {.cols = 36, .warp = tip});
      lathe(c.m("band"), {{1.018, 0.001}, {1.034, 0.004}, {1.03, 0.034}, {1.014, 0.036}}, m, hd, {.cols = 36, .warp = tip});
      peak(c, "brim", t0, GAP, {.r1 = 1.42, .reach = 52, .slope = 0.06, .droop = 0.01, .lift = 0.004});
      List<Vec3> strap;
      for (int i = 0; i < 11; i++) strap.push_back(onBand(m, FRONT - 0.8 + 0.16 * i, 1.046, 0.01));
      sweep(c.m("brim"), strap, 0.0042 * hs, hd, {.cols = 5});
      for (const double s : {1, -1}) {
        const double a = FRONT + s * 0.8;
        ball(c.m("badge"), facing(onBand(m, a, 1.05, 0.011), Vec3(cos(a), 0, sin(a)), {0.008 * hs, 0.008 * hs, 0.004 * hs}), hd, {.rows = 4, .cols = 8});
      }
      if (!c.ragged()) ball(c.m("badge"), facing(onBand(m, FRONT, 1.07, 0.058), Vec3(0, -0.1, 1).normalize(), {0.015 * hs, 0.018 * hs, 0.004 * hs}), hd, {.rows = 4, .cols = 10});
    },
  });

  registerPart({
    .id = "boonie",
    .slot = "hat",
    .filed = filed("modern wasteland"),
    .label = "Bush hat",
    .about = "A soft cloth hat with a flat round crown and a floppy brim all round, a band stitched down in loops for tucking leaves into, and a cord that hangs behind the neck: a patrol in the jungle, an angler, a gardener, a tourist in the sun.",
    .walks = {"guard", "traveller", "labourer"},
    .channels = {{"main", {.label = "Cloth", .color = "#5a6642"}}, {"band", {.label = "Band & cord", .color = "#3a4230"}}, {"ink", INK}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, t0 = lineOf(c) - 0.02, GAP = gapOf(c, t0), H = 0.105;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, t0, GAP, {.tilt = -3});
      const auto flop = [&](Vec3& p, double a) {
        const double k = clamp((hyp(p.x, p.z) - 1) / 0.4, 0, 1);
        p.y += (0.014 * sin(a * 3 + 0.6) - (c.ragged() ? 0.03 : 0.008)) * k * k;
      };
      brim(c, m, {.r1 = 1.4, .y = [](double r) { return -0.004 - 0.09 * (r - 1); }, .n = 6, .warp = flop, .sweat = "band", .cols = 40});
      lathe(c.m("main"), {{1.02, -0.004}, {1.03, 0.03}, {1.0, 0.08}, {0.93, H - 0.004}, {0.6, H}, {0, H + 0.002}}, m, hd, {.cols = 36});
      lathe(c.m("band"), {{1.024, 0.006}, {1.04, 0.01}, {1.04, 0.03}, {1.03, 0.034}}, m, hd, {.cols = 36});
      // the stitches that make the band a row of loops
      for (int i = 0; i < 14; i++) {
        const double a = (i * TAU) / 14;
        sweep(c.m("ink"), {onBand(m, a, 1.046, 0.009), onBand(m, a, 1.046, 0.031)}, 0.0012 * hs, hd, {.cols = 4});
      }
      if (c.torn()) return;
      // the cord, pushed back off the chin
      const double B = FRONT + PI;
      sweep(c.m("band"), {onBand(m, B - 0.7, 1.0, -0.004), onBand(m, B - 0.45, 1.08, -0.05), onBand(m, B, 1.16, -0.085), onBand(m, B + 0.45, 1.08, -0.05), onBand(m, B + 0.7, 1.0, -0.004)}, 0.0022 * hs, hd, {.cols = 5});
      ball(c.m("band"), facing(onBand(m, B, 1.17, -0.085), Vec3(0, 0, -1), {0.007 * hs, 0.007 * hs, 0.006 * hs}), hd, {.rows = 4, .cols = 6});
    },
  });
}

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

}  // namespace

const Named<FlexoidConfig>& EMPIRE_PRESETS() {
  static const Named<FlexoidConfig> presets{
    // has heard every excuse there is, most of them twice this morning
    {"Magistrate", {
      .age = "elder",
      .build = "heavy",
      .features = "long",
      .colors = {{"skin", "#e6c0a2"}, {"hair", "#8f8a80"}, {"eyes", "#4a5a6a"}},
      .face = {.mouth = "frown", .brows = "thick", .lines = "heavy"},
      .parts = {
        {"hair", "wig"},
        {"top", dyed("coat", {{"main", "#2a2630"}, {"trim", "#1c1a22"}})},
        {"bottom", dyed("breeches", {{"main", "#2a2630"}})},
        {"boots", "buckled"},
        {"neck", "jabot"},
      },
    }},
    // knows every bicycle in the district, and whose it is
    {"Gendarme", {
      .features = "long",
      .body = {{"height", 1.8}, {"shoulders", 1.02}, {"waist", 1}, {"arms", 1}, {"legs", 1.02}},
      .colors = {{"skin", "#e2bc98"}, {"hair", "#2a2420"}, {"eyes", "#4a4238"}},
      .face = {.mouth = "neutral", .brows = "thick", .lines = "light"},
      .parts = {
        {"hair", "short"},
        {"beard", "moustache"},
        {"hat", "kepi"},
        {"top", dyed("fieldtunic", {{"main", "#2f3f5c"}})},
        {"bottom", dyed("trousers", {{"main", "#2a3550"}})},
        {"boots", "tall"},
        {"belt", "swordbelt"},
        {"gloves", dyed("short", {{"main", "#e9e4d6"}})},
      },
    }},
    // takes up the whole of a doorway and most of a conversation
    {"Belle", {
      .features = "heart",
      .body = {{"height", 1.64}, {"bust", 0.56}, {"shoulders", 0.92}, {"waist", 0.84}, {"hips", 1.02}, {"arms", 0.96}, {"legs", 0.98}},
      .colors = {{"skin", "#f0d2b6"}, {"hair", "#6a3a22"}, {"eyes", "#4a6a4a"}},
      .face = {.mouth = "smile", .brows = "thin", .lines = "none", .lashes = "full"},
      .parts = {{"hair", "bun"}, {"ears", "drop"}, {"top", "crinoline"}, {"bottom", "briefs"}, {"boots", "lowshoes"}, {"neck", "necklace"}},
    }},
    // up at five to light the fires, and knows what is in every letter in the house
    {"Housemaid", {
      .features = "round",
      .body = {{"height", 1.6}, {"bust", 0.5}, {"shoulders", 0.94}, {"waist", 0.92}, {"hips", 1.02}, {"arms", 0.98}, {"legs", 0.97}},
      .colors = {{"skin", "#eccaa8"}, {"hair", "#8a5a32"}, {"eyes", "#5a4a3a"}},
      .face = {.mouth = "neutral", .brows = "thin", .lines = "none", .lashes = "full"},
      .parts = {
        {"hair", "bun"},
        {"hat", "mobcap"},
        {"top", dyed("kirtle", {{"main", "#3a3f4a"}})},
        {"bottom", "briefs"},
        {"boots", "lowshoes"},
        {"harness", dyed("waistapron", {{"main", "#f1ece0"}})},
      },
    }},
    // has not heard a shot fired since he was a lieutenant, and has a medal for every year of it
    {"Colonel", {
      .age = "elder",
      .build = "heavy",
      .features = "square",
      .body = {{"height", 1.8}, {"shoulders", 1.06}, {"chest", 1.08}, {"waist", 1.1}, {"arms", 1}, {"legs", 1}},
      .colors = {{"skin", "#e0b090"}, {"hair", "#b9b3a6"}, {"eyes", "#4a5a6a"}},
      .face = {.mouth = "frown", .brows = "thick", .lines = "heavy"},
      .parts = {
        {"hair", "short"},
        {"beard", "moustache"},
        {"hat", dyed("peaked", {{"main", "#1f2a44"}})},
        {"top", "dresstunic"},
        {"bottom", dyed("slacks", {{"main", "#1f2a44"}})},
        {"boots", dyed("oxfords", {{"main", "#141416"}})},
        {"gloves", dyed("short", {{"main", "#efece4"}})},
        {"harness", "medals"},
      },
    }},
    // forty miles since reveille, and the dust has got into the coffee again
    {"Bluecoat", {
      .build = "athletic",
      .features = "long",
      .body = {{"height", 1.78}, {"shoulders", 1}, {"chest", 0.98}, {"waist", 0.92}, {"arms", 1}, {"legs", 1.03}},
      .colors = {{"skin", "#c9966c"}, {"hair", "#6b4a2e"}, {"eyes", "#4a5a6a"}},
      .face = {.mouth = "neutral", .brows = "thick", .stubble = "light", .lines = "light"},
      .parts = {
        {"hair", "short"},
        {"beard", "moustache"},
        {"hat", "kepi"},
        {"top", "bibshirt"},
        {"bottom", dyed("trousers", {{"main", "#6f8fb0"}})},
        {"boots", dyed("tall", {{"main", "#231915"}})},
        {"gloves", dyed("gauntlets", {{"main", "#c9b48a"}})},
        {"belt", "gunbelt"},
      },
      .condition = "worn",
    }},
    // has not looked at his own cards yet, and has already won
    // has not drawn in four years, and means to keep it so till the cattle are sold
    {"Sheriff", {
      .age = "elder",
      .build = "average",
      .features = "square",
      .body = {{"height", 1.82}, {"shoulders", 1.04}, {"chest", 1.02}, {"waist", 1.02}, {"arms", 1}, {"legs", 1.02}},
      .colors = {{"skin", "#c99a74"}, {"hair", "#8f8a80"}, {"eyes", "#4a5a6a"}},
      .face = {.mouth = "neutral", .brows = "thick", .eyes = "narrow", .lines = "heavy"},
      .parts = {
        {"hair", "short"},
        {"beard", "moustache"},
        {"hat", dyed("cowboy", {{"main", "#c9b68c"}, {"band", "#3a2a1c"}})},
        {"top", dyed("vest", {{"main", "#3a2f28"}, {"shirt", "#d9d2bf"}})},
        {"bottom", dyed("trousers", {{"main", "#4a4038"}})},
        {"boots", dyed("cowboy", {{"main", "#4a2f1c"}})},
        {"neck", "stringtie"},
        {"belt", "gunbelt"},
        {"harness", "starbadge"},
      },
      .condition = "worn",
    }},
    {"Gambler", {
      .build = "slight",
      .features = "long",
      .body = {{"height", 1.8}, {"shoulders", 0.96}, {"chest", 0.94}, {"waist", 0.9}, {"arms", 1}, {"legs", 1.03}},
      .colors = {{"skin", "#d9b08c"}, {"hair", "#1c1714"}, {"eyes", "#3a4a4a"}},
      .face = {.mouth = "smile", .brows = "thin", .eyes = "narrow", .lines = "light"},
      .parts = {
        {"hair", "short"},
        {"beard", "moustache"},
        {"hat", dyed("cowboy", {{"main", "#1e1b1a"}, {"band", "#7a2f28"}})},
        {"top", dyed("vest", {{"main", "#5a1f2a"}, {"shirt", "#f1ece0"}})},
        {"bottom", dyed("trousers", {{"main", "#1c1a1f"}})},
        {"boots", dyed("cowboy", {{"main", "#231915"}})},
        {"neck", "stringtie"},
        {"belt", "gunbelt"},
      },
    }},
    // files eight hundred words a day from wherever the column halts, and counts the flies
    {"Correspondent", {
      .build = "slight",
      .features = "long",
      .colors = {{"skin", "#e6b99a"}, {"hair", "#6b4a2e"}, {"eyes", "#4a5a6a"}},
      .face = {.mouth = "neutral", .brows = "thin", .stubble = "light"},
      .parts = {
        {"hair", "short"},
        {"glasses", "round"},
        {"top", "bushjacket"},
        {"bottom", dyed("shorts", {{"main", "#c2b085"}, {"band", "#b09c6c"}})},
        {"boots", dyed("ankle", {{"main", "#6b4a2e"}})},
        {"neck", dyed("bandana", {{"main", "#7a2f28"}})},
        {"hip", "canteen"},
      },
    }},
    // has measured a river nobody at home believes in
    {"Surveyor", {
      .features = "square",
      .body = {{"height", 1.8}, {"shoulders", 1}, {"chest", 0.98}, {"waist", 0.94}, {"arms", 1}, {"legs", 1.02}},
      .colors = {{"skin", "#d9a47c"}, {"hair", "#8a6a44"}, {"eyes", "#4a5a6a"}},
      .face = {.mouth = "neutral", .brows = "thick", .stubble = "light", .lines = "light"},
      .parts = {
        {"hair", "short"},
        {"beard", "moustache"},
        {"hat", "pithhelmet"},
        {"top", dyed("fieldjacket", {{"main", "#b9a77c"}})},
        {"bottom", dyed("breeches", {{"main", "#cbbd98"}})},
        {"boots", "tall"},
        {"hip", "canteen"},
      },
    }},
    // has held a blockade through two winters, and dines alone
    {"Commodore", {
      .age = "elder",
      .build = "average",
      .features = "hawk",
      .colors = {{"skin", "#e0b090"}, {"hair", "#b9b3a6"}, {"eyes", "#4a5a6a"}},
      .face = {.mouth = "frown", .brows = "thick", .lines = "heavy"},
      .parts = {
        {"hair", "short"},
        {"beard", "chops"},
        {"hat", "bicorne"},
        {"top", "tailcoat"},
        {"bottom", dyed("breeches", {{"main", "#e6dfcc"}})},
        {"boots", "tall"},
        {"neck", "jabot"},
        {"hip", "scabbard"},
      },
    }},
    // a quarter section, a sod house, and the nearest neighbour a day off
    {"Homesteader", {
      .features = "even",
      .body = {{"height", 1.66}, {"bust", 0.42}, {"shoulders", 0.94}, {"waist", 0.9}, {"hips", 1.02}, {"arms", 0.98}, {"legs", 1}},
      .colors = {{"skin", "#dcb490"}, {"hair", "#6a4a2c"}, {"eyes", "#4a5a6a"}},
      .face = {.mouth = "neutral", .brows = "thin", .lines = "light", .lashes = "full"},
      .parts = {
        {"hair", "bun"},
        {"hat", "sunbonnet"},
        {"top", "prairiedress"},
        {"bottom", "briefs"},
        {"boots", "ankle"},
        {"harness", dyed("apron", {{"main", "#e4dcc6"}, {"tie", "#cfc6ad"}, {"pocket", "#d9d0b8"}})},
      },
    }},
    // her first season, her mother's hopes, and a card full of names
    {"Debutante", {
      .features = "heart",
      .body = {{"height", 1.64}, {"bust", 0.45}, {"shoulders", 0.9}, {"waist", 0.84}, {"hips", 1.02}, {"arms", 0.96}, {"legs", 1}},
      .colors = {{"skin", "#f0d2b4"}, {"hair", "#8a5a2c"}, {"eyes", "#4a6a4a"}},
      .face = {.mouth = "smile", .brows = "thin", .lines = "none", .lashes = "full"},
      .parts = {{"hair", "bun"}, {"ears", "drop"}, {"top", "empiredress"}, {"bottom", "briefs"}, {"boots", "lowshoes"}, {"neck", "necklace"}},
    }},
    // three children not her own, French verbs, and a locked diary
    {"Governess", {
      .features = "long",
      .body = {{"height", 1.68}, {"bust", 0.4}, {"shoulders", 0.92}, {"waist", 0.86}, {"hips", 1}, {"arms", 0.98}, {"legs", 1.02}},
      .colors = {{"skin", "#e8c4a0"}, {"hair", "#3a2a1c"}, {"eyes", "#3a4a5a"}},
      .face = {.mouth = "neutral", .brows = "thin", .lines = "light", .lashes = "full"},
      .parts = {
        {"hair", "bun"},
        {"hat", dyed("bonnet", {{"band", "#5a2a3a"}})},
        {"top", dyed("empiredress", {{"main", "#5a6a7a"}, {"trim", "#2f3a4a"}})},
        {"bottom", "briefs"},
        {"boots", "lowshoes"},
        {"cape", "shawl"},
      },
    }},
    // three rounds a minute, in any weather, and has never been asked why
    {"Fusilier", {
      .build = "athletic",
      .features = "square",
      .colors = {{"skin", "#e0b090"}, {"hair", "#6a4a2c"}, {"eyes", "#4a5a6a"}},
      .face = {.mouth = "neutral", .brows = "thick", .stubble = "light"},
      .parts = {
        {"hair", "short"},
        {"beard", "chops"},
        {"hat", "shako"},
        {"top", "linecoat"},
        {"bottom", dyed("breeches", {{"main", "#e6dfcc"}})},
        {"boots", "buckled"},
      },
    }},
  };
  return presets;
}

}  // namespace fx::parts

namespace fx { void bring_parts_empire() { parts::bring(); } }
