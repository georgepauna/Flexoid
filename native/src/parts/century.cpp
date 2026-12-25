/**
 * The twentieth century in uniform: what the armies of its two great wars and the long watch after them put on a
 * conscript. Generic: no nation's cut, badge or colour; the channels take any of them.
 */
#include "../core/math.h"
#include "../core/prims.h"
#include "back.h"
#include "bottoms.h"
#include "capes.h"
#include "casual.h"
#include "gear.h"
#include "hats.h"
#include "modern.h"
#include "pockets.h"
#include "tops.h"
#include "types.h"
#include "util.h"

namespace fx::parts {

using gear::on, hats::gapOf, tops::Fit;

namespace {

constexpr Vec3 Y(0, 1, 0);

/** The service tunic of the century, in wool to the wrist and the throat, or (`open`) in drill with the collar open and the sleeves cut short. */
void serviceTunic(Ctx& c, bool open) {
  const Tube& t = c.t.torso;
  const Tube& arm = c.t.armL;
  const double L = t.length, AL = arm.length, O = LAYER.outer - 0.002;
  // (the open one lies back from the throat in a V)
  const Line neck = [t = &t, open](double th) { return t->m("neckBase", open ? -0.004 - 0.075 * pow(near(th, FRONT, 0.42), 1.3) : 0.0 - 0.02 * near(th, FRONT, 0.4)); };
  const double end = open ? arm.m("elbow", -0.07) : arm.m("wrist", -0.012);
  const LongCoat coat = longCoat(c, {.length = 0.15, .flare = 0.05, .neck = neck, .O = O, .sleeve = end});
  const Fit &fit = coat.fit, &sl = coat.sl;
  const SkirtOpts& shape = coat.shape;
  const double waist = coat.waist;
  turnCollar(c, "trim", O + 0.001, open ? TurnCollar{.gap = 0.2, .leaf = 0.04, .point = 0.045, .roll = 0.008} : TurnCollar{.gap = 0.07, .leaf = 0.034, .point = 0.03, .roll = 0.01});
  const double top = neck(FRONT) - 0.012 / L;
  ridge(c, "main", "torso", waist, top, FRONT, 0.06, [fit](double, double th, double tt) { return fit(th, tt); }, 0.0022, 40);
  buttonRow(c, "buttons", waist + 0.05 / L, top - 0.015 / L, c.ragged() ? 3 : 4, FRONT, O + 0.0036, 0.006, 2);
  // breast pockets with a box pleat and a pointed flap; skirt pockets under the belt
  for (const double s : {1, -1}) {
    const double mid = FRONT + s * 0.52, p0 = t.m("chest", -0.07), p1 = t.m("chest", 0.012);
    patch(c, "main", "torso", p0, p1, mid - 0.22, mid + 0.22, [fit](double, double th, double tt) { return fit(th, tt) + 0.0008; }, 0.0026, 5);
    patch(c, "trim", "torso", p1 - 0.03 / L, p1 + 0.006 / L, mid - 0.24, mid + 0.24, [fit](double, double th, double tt) { return fit(th, tt) + 0.003; }, 0.002, 3);
    strokes(c, "ink", "torso", O + 0.004, {{p0 + 0.004 / L, p1 - 0.03 / L, mid, mid}}, {.width = 0.0014, .taper = false, .n = 6});
    rivets(c, "buttons", "torso", p1 - 0.02 / L, {mid}, O + 0.0056, 0.0042);
    if (!(c.torn() && s < 0)) skirt(c, "trim", shape.with({.theta = V2{mid + s * 0.1 - 0.26, mid + s * 0.1 + 0.26}, .cols = 4, .range = V2{0.28, 0.42}, .extra = 0.003, .lip = 0.002}));
    skirt(c, "main", shape.with({.theta = V2{mid + s * 0.1 - 0.24, mid + s * 0.1 + 0.24}, .cols = 4, .range = V2{0.42, 0.86}, .extra = 0.0018, .lip = 0.002}));
  }
  band(c, "strap", "torso", t.m("waist", -0.05), t.m("waist", -0.012), O + 0.002, 0.004);
  rivets(c, "buttons", "torso", t.m("waist", -0.031), {FRONT}, O + 0.0065, 0.014);
  bodyLines(c, "ink", fit, waist + 0.02 / L, {.front = 0.0});
  skirtLines(c, "ink", shape, {BACK, FRONT + 1.5, FRONT - 1.5}, {0.2, 0.95});
  c.sides([&](Side side, double, SideBone) {
    const Tube& tube = c.tube("arm", side);
    const double w = end - (open ? 0.022 : 0.038) / AL;
    patch(c, "trim", tube, arm.m("shoulder", -0.02), arm.m("shoulder", 0.05), 70 * DEG, 110 * DEG, [sl](double, double th, double tt) { return sl(th, tt) + 0.003; }, 0.003, 4);
    rivets(c, "buttons", tube, arm.m("shoulder", -0.012), {90 * DEG}, sl(0, 0) + 0.0075, 0.0044);
    strokes(c, "ink", tube, [&](double th, double tt) { return sl(th, tt) + 0.0004; }, {{w, w, 0, TAU}}, {.width = 0.0013, .taper = false, .n = 16});
  });
}

void bringCoats() {
  registerPart({
    .id = "fieldtunic",
    .slot = "top",
    .filed = filed("machine europe | modern wasteland"),
    .label = "Field tunic",
    .about = "A wool service tunic buttoned to a fall collar, with four flapped pockets, shoulder straps and a leather belt over it, its skirt to the top of the thigh: the soldier of the first half of the century, of any army.",
    .walks = {"guard", "labourer", "traveller"},
    .tags = {"outer", "skirted", "thicksleeves"},
    .channels = {{"main", {.label = "Wool", .color = "#6b6a47"}}, {"trim", {.label = "Collar & flaps", .color = "#5d5c3d"}}, {"strap", {.label = "Belt", .color = "#5a3a24", .kind = "leather"}}, {"buttons", {.label = "Buttons & buckle", .color = "#b8923f", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) { serviceTunic(c, false); },
    .covers = coatCovers,
  });

  registerPart({
    .id = "bushjacket",
    .slot = "top",
    .filed = filed("steam machine europe | modern wasteland"),
    .label = "Bush jacket",
    .about = "The service tunic cut for the heat in pale cotton drill: the collar open at the throat, the sleeves ending above the elbow, four flapped pockets and a belt over it. Khaki drill: a garrison in the tropics, a desert column, a surveyor, a game warden, a war correspondent.",
    .walks = {"guard", "traveller", "learned", "gentry"},
    .tags = {"outer", "skirted", "sleeves"},
    .channels = {{"main", {.label = "Drill", .color = "#c9b78a"}}, {"trim", {.label = "Collar & flaps", .color = "#bba878"}}, {"strap", {.label = "Belt", .color = "#b09c6c"}}, {"buttons", {.label = "Buttons & buckle", .color = "#8a7a52", .kind = "plastic"}}, {"ink", INK}},
    .build = [](Ctx& c) { serviceTunic(c, true); },
    .covers = [](Ctx& c) { return coatCoversTo(c, c.t.armL.m("elbow", -0.07)); },
  });

  registerPart({
    .id = "dresstunic",
    .slot = "top",
    .filed = filed("steam machine europe | modern"),
    .label = "Dress tunic",
    .about = "The tunic of the parade ground and the ballroom: buttoned to a stand collar with one row of bright buttons, piped down the front and round the cuffs, a board of braid on each shoulder, cords looped from the right shoulder to the breast, two rows of medal ribbons on the left and a belt of cloth. An officer at a review, a guard at a palace gate, an attaché, a bandmaster. A ragged one has lost its cords; a torn one its ribbons as well.",
    .walks = {"guard", "gentry"},
    .tags = {"outer", "skirted", "thicksleeves"},
    .channels = {{"main", {.label = "Cloth", .color = "#1f2a44"}}, {"trim", {.label = "Collar & cuffs", .color = "#8a1f28"}}, {"piping", {.label = "Piping", .color = "#d9b85a"}}, {"braid", {.label = "Braid & cords", .color = "#d9b85a", .kind = "metal"}}, {"ribbons", {.label = "Ribbons", .color = "#a8404a"}}, {"strap", {.label = "Belt", .color = "#e9e6df"}}, {"buttons", {.label = "Buttons & buckle", .color = "#d9b85a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.002, end = arm.m("wrist", -0.012);
      const Line neck = [nk = t.m("neckBase", 0.004)] { return nk; };
      const LongCoat coat = longCoat(c, {.length = 0.15, .flare = 0.04, .neck = neck, .O = O, .sleeve = end});
      const Fit &fit = coat.fit, &sl = coat.sl;
      const double waist = coat.waist;
      // the stand collar, closed at the throat, piped along its top
      band(c, "trim", "torso", t.m("neckBase", 0.0), t.m("neckBase", 0.034), O + 0.0005, 0.003);
      band(c, "piping", "torso", t.m("neckBase", 0.031), t.m("neckBase", 0.038), O + 0.002, 0.0025);
      // the front edge piped, one row of buttons beside it
      const double top = neck(FRONT) - 0.006 / L;
      ridge(c, "piping", "torso", t.m("belt", -0.1), top, FRONT + 0.05, 0.02, [fit](double, double th, double tt) { return fit(th, tt); }, 0.0022, 40);
      buttonRow(c, "buttons", waist + 0.05 / L, top - 0.018 / L, c.ragged() ? 6 : 7, FRONT - 0.02, O + 0.0036, 0.0062, 2);
      // the belt and its plate
      band(c, "strap", "torso", t.m("waist", -0.052), t.m("waist", -0.008), O + 0.002, 0.004);
      rivets(c, "buttons", "torso", t.m("waist", -0.03), {FRONT}, O + 0.0065, 0.016);
      // ribbons in two rows on the left breast, every other one of the braid's colour
      if (!c.torn()) for (int row = 0; row < 2; row++) for (int i = 0; i < 3; i++) {
        const double p1 = t.m("chest", 0.024 - row * 0.026), th = FRONT - 0.36 - i * 0.16;
        patch(c, (i + row) % 2 ? "braid" : "ribbons", "torso", p1 - 0.021 / L, p1, th - 0.074, th + 0.074, [fit](double, double a, double tt) { return fit(a, tt) + 0.0012; }, 0.0016, 2);
      }
      // cords from the right shoulder, two loops of them to the second button
      if (!c.ragged() && !c.torn()) for (const V2& cord : List<V2>{{0.03, 0.0032}, {0.06, 0.0028}}) {
        const double sag = cord[0], t0 = t.m("collar", -0.012), t1 = top - 0.07 / L;
        piping(c, "braid", "torso", [&](double f) { return V2{lerp(t0, t1, f) - (sag / L) * sin(PI * f), FRONT + lerp(0.95, 0.06, f)}; }, [&](double th, double tt) { return fit(th, tt) + 0.003; }, cord[1], 14);
      }
      bodyLines(c, "ink", fit, waist + 0.02 / L, {.front = 0.0});
      skirtLines(c, "ink", coat.shape, {BACK, FRONT + 1.5, FRONT - 1.5}, {0.2, 0.95});
      // shoulder boards with a button, and deep cuffs piped along their top
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        patch(c, "braid", tube, arm.m("shoulder", -0.024), arm.m("shoulder", 0.045), 66 * DEG, 114 * DEG, [sl](double, double th, double tt) { return sl(th, tt) + 0.0035; }, 0.004, 4);
        rivets(c, "buttons", tube, arm.m("shoulder", -0.016), {90 * DEG}, sl(0, 0) + 0.009, 0.0044);
        band(c, "trim", tube, end - 0.07 / AL, end + 0.003 / AL, sl(0, end) + 0.0012, 0.003);
        band(c, "piping", tube, end - 0.078 / AL, end - 0.068 / AL, sl(0, end) + 0.002, 0.0025);
      });
    },
    .covers = coatCovers,
  });

  registerPart({
    .id = "greatcoat",
    .slot = "top",
    .filed = filed("steam machine europe | modern wasteland"),
    .label = "Greatcoat",
    .about = "A heavy double-breasted wool coat to the calf with a deep collar that turns up to the ears, two rows of metal buttons, turned-back cuffs and a half belt behind: a sentry in winter, a retreat through snow, a railway platform at dawn.",
    .walks = {"guard", "traveller", "labourer", "gentry"},
    .tags = {"outer", "skirted", "thicksleeves"},
    .channels = {{"main", {.label = "Wool", .color = "#5a6068"}}, {"trim", {.label = "Collar & cuffs", .color = "#4a5058"}}, {"buttons", {.label = "Buttons", .color = "#b8923f", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer + 0.002;
      const Line neck = [t = &t](double th) { return t->m("neckBase", -0.004 - 0.05 * pow(near(th, FRONT, 0.5), 1.2)); };
      const LongCoat coat = longCoat(c, {.length = c.torn() ? 0.4 : 0.62, .flare = 0.2, .neck = neck, .O = O});
      const Fit &fit = coat.fit, &sl = coat.sl;
      const SkirtOpts& shape = coat.shape;
      const double waist = coat.waist;
      turnCollar(c, "trim", O + 0.001, {.gap = 0.14, .leaf = 0.07, .point = 0.06, .roll = 0.018, .spread = 1.0});
      const double edge = FRONT - 0.36, top = neck(edge) - 0.01 / L;
      ridge(c, "main", "torso", waist, top, edge, 0.04, [fit](double, double th, double tt) { return fit(th, tt); }, 0.003, 40);
      skirt(c, "main", shape.with({.theta = V2{edge - 0.04, edge + 0.04}, .cols = 2, .range = V2{0, 0.98}, .extra = 0.003, .lip = 0}));
      for (const double s : {1, -1}) buttonRow(c, "buttons", waist + 0.02 / L, t.m("chest", 0.01), c.ragged() ? 3 : 4, FRONT + s * 0.26, O + 0.0034, 0.0078, s + 7);
      // the half belt across the small of the back on two buttons, and the vent under it
      band(c, "trim", "torso", t.m("waist", -0.045), t.m("waist", -0.01), O + 0.002, 0.0035, {.cols = 10, .theta = V2{BACK - 0.7, BACK + 0.7}});
      rivets(c, "buttons", "torso", t.m("waist", -0.028), {BACK - 0.58, BACK + 0.58}, O + 0.006, 0.0068);
      skirtLines(c, "ink", shape, {BACK, FRONT + 1.5, FRONT - 1.5}, {0.12, 0.96});
      for (const double s : {1, -1}) skirt(c, "trim", shape.with({.theta = V2{FRONT + s * 0.95 - 0.22, FRONT + s * 0.95 + 0.22}, .cols = 4, .range = V2{0.16, 0.24}, .extra = 0.003, .lip = 0.002}));
      bodyLines(c, "ink", fit, waist + 0.02 / L, {.front = 0.0});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double w = arm.m("wrist", -0.012);
        if (!c.torn()) band(c, "trim", tube, w - 0.085 / AL, w + 0.002 / AL, sl(0, w) + 0.0004, 0.0034);
        patch(c, "trim", tube, arm.m("shoulder", -0.02), arm.m("shoulder", 0.05), 70 * DEG, 110 * DEG, [sl](double, double th, double tt) { return sl(th, tt) + 0.003; }, 0.003, 4);
        rivets(c, "buttons", tube, arm.m("shoulder", -0.012), {90 * DEG}, sl(0, 0) + 0.0075, 0.0048);
      });
    },
    .covers = coatCovers,
  });

  registerPart({
    .id = "peacoat",
    .slot = "top",
    .filed = filed("steam machine europe | modern wasteland"),
    .label = "Pea coat",
    .about = "A short double-breasted coat of thick navy wool, cut to the hip: a broad collar that turns up against the wind, two rows of big buttons, a slanted hand pocket each side and a button on the cuff. A watch on deck, a docker, a fisherman ashore, anyone on a cold quay.",
    .walks = {"labourer", "traveller", "guard", "townsfolk"},
    .tags = {"outer", "skirted", "thicksleeves"},
    .channels = {{"main", {.label = "Wool", .color = "#232a3a"}}, {"trim", {.label = "Collar", .color = "#2e3850"}}, {"buttons", {.label = "Buttons", .color = "#a8966a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, O = LAYER.outer + 0.002;
      const Line neck = [t = &t](double th) { return t->m("neckBase", -0.004 - 0.06 * pow(near(th, FRONT, 0.5), 1.2)); };
      const LongCoat coat = longCoat(c, {.length = c.torn() ? 0.06 : 0.11, .flare = 0.1, .neck = neck, .O = O});
      const Fit &fit = coat.fit, &sl = coat.sl;
      const SkirtOpts& shape = coat.shape;
      const double waist = coat.waist;
      turnCollar(c, "trim", O + 0.001, {.gap = 0.16, .leaf = 0.075, .point = 0.07, .roll = 0.018, .spread = 1.1});
      // the front edge lapped well over to one side, and three buttons a row (one row a button short on a ragged coat)
      const double edge = FRONT - 0.4, top = neck(edge) - 0.01 / L;
      ridge(c, "main", "torso", waist, top, edge, 0.04, [fit](double, double th, double tt) { return fit(th, tt); }, 0.003, 40);
      skirt(c, "main", shape.with({.theta = V2{edge - 0.04, edge + 0.04}, .cols = 2, .range = V2{0, 0.98}, .extra = 0.003, .lip = 0}));
      for (const double s : {1, -1}) buttonRow(c, "buttons", waist - 0.005 / L, t.m("chest", -0.02), c.ragged() && s > 0 ? 2 : 3, FRONT + s * 0.27, O + 0.0036, 0.0125, s + 3);
      // a slanted welt pocket each side, a seam down the back to a short vent
      for (const double s : {1, -1}) strokes(c, "ink", "torso", [&](double th, double tt) { return fit(th, tt) + 0.0006; }, {{waist - 0.012 / L, waist + 0.05 / L, FRONT + s * 0.62, FRONT + s * 0.86}}, {.width = 0.0034, .taper = false});
      skirtLines(c, "ink", shape, {BACK}, {0.2, 0.96});
      bodyLines(c, "ink", fit, waist + 0.02 / L, {.front = 0.0});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double w = arm.m("wrist", -0.012);
        strokes(c, "ink", tube, sl(0, w) + 0.0006, {{w - 0.06 / arm.length, w - 0.06 / arm.length, 0, TAU}}, {.width = 0.0014, .taper = false, .n = 14});
        if (!c.torn()) rivets(c, "buttons", tube, w - 0.03 / arm.length, {90 * DEG}, sl(0, w) + 0.004, 0.0058);
      });
    },
    .covers = coatCovers,
  });
}

void bringKit() {
  registerPart({
    .id = "webbing",
    .slot = "harness",
    .filed = filed("machine europe | modern wasteland"),
    .label = "Webbing & pouches",
    .about = "A soldier's load on canvas straps: a broad belt, braces over both shoulders crossed behind, two ammunition pouches each side of the buckle and a haversack on the left hip.",
    .walks = {"guard"},
    .channels = {{"main", {.label = "Canvas", .color = "#8f8a5c"}}, {"metal", {.label = "Buckles & studs", .color = "#b8923f", .kind = "metal"}}},
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const Tube& t = c.t.torso;
      const double gap = topGap(c) + 0.004, yW = d.hipY + 0.1 - d.shoulderY;
      const Fn<Skin(const Vec3& p)> skin = torsoSkin(c);
      // braces: straight down the front, crossing to the other side behind
      for (const double sgn : {1, -1}) {
        if (c.torn() && sgn < 0) continue;
        const List<Pt> pts = modern::overShoulder(c, sgn, {{-86, yW}, {-85, -0.27}, {-78, -0.11}, {-64, -0.045}, {-50, 0.004}, {-24, 0.046}, {22, 0.05}, {52, 0.004}, {60, -0.09}, {63, -0.24}, {64, yW}}, gap);
        ribbon(c.m("main"), pts, 0.02, 0.0034, skin);
        const Pt& q = pts[static_cast<size_t>(round(double(pts.size()) * 0.78))];
        slab(c.m("metal"), {q.p.clone().addScaledVector(q.n, 0.003), q.n}, Y, 0.046, 0.016, 0.004, skin(q.p), {.square = 0.85});
      }
      const double b0 = t.tOf(d.hipY + 0.07), b1 = t.tOf(d.hipY + 0.118), bm = (b0 + b1) / 2;
      band(c, "main", "torso", b0, b1, gap, 0.004);
      rivets(c, "metal", "torso", bm, {FRONT}, gap + 0.006, 0.016);
      // pouches: two a side, each with a flap and a stud (one lost from a torn set); the haversack
      for (const double s : {1, -1}) for (const int k : {0, 1}) {
        if (c.torn() && s < 0 && k == 1) continue;
        const double th = FRONT + s * (0.3 + 0.3 * k);
        const Pt at = on(t, bm - 0.012 / t.length, th, gap + 0.006);
        const Skin sk = skin(at.p);
        slab(c.m("main"), at, Y, 0.062, 0.085, 0.034, sk, {.square = 0.8});
        slab(c.m("main"), {at.p.clone().addScaledVector(at.n, 0.019).add(Vec3(0, 0.026, 0)), at.n}, Y, 0.066, 0.036, 0.006, sk, {.square = 0.8});
        slab(c.m("metal"), {at.p.clone().addScaledVector(at.n, 0.023).add(Vec3(0, 0.014, 0)), at.n}, Y, 0.01, 0.01, 0.004, sk, {.square = 0.4});
      }
      if (!c.ragged()) {
        const Pt at = on(t, bm - 0.06 / t.length, FRONT + 1.45, gap + 0.008);
        const Skin sk = skin(at.p);
        slab(c.m("main"), at, Y, 0.17, 0.16, 0.05, sk, {.square = 0.8});
        slab(c.m("main"), {at.p.clone().addScaledVector(at.n, 0.027).add(Vec3(0, 0.04, 0)), at.n}, Y, 0.175, 0.085, 0.006, sk, {.square = 0.8});
        for (const double e : {-1, 1}) slab(c.m("metal"), {at.p.clone().addScaledVector(at.n, 0.031).add(Vec3(0, 0.006, e * 0.045)), at.n}, Y, 0.012, 0.016, 0.004, sk, {.square = 0.5});
      }
    },
  });

  registerPart({
    .id = "sidecap",
    .slot = "hat",
    .filed = filed("machine europe | modern wasteland"),
    .label = "Side cap",
    .about = "A soft folding cap like an upturned boat, worn tilted over one eyebrow, its turned-up sides piped in a second colour: off duty, in barracks, on leave.",
    .walks = {"guard", "labourer", "performer"},
    .channels = {{"main", {.label = "Wool", .color = "#6b6a47"}}, {"trim", {.label = "Piping", .color = "#b8923f"}}, {"buttons", {.label = "Buttons", .color = "#b8923f", .kind = "metal"}}, {"ink", INK}},
    .hat = HatDef{.line = 0.74, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.03) + 0.004;
      // the crown: pinched to a ridge from front to back, so that it stands higher along the middle than a skull does
      const auto peak = [=](double k, double th) {
        const double off = abs(sin(th - FRONT));
        return g + 0.03 * hs * pow(k, 2.2) * pow(off < 0.5 ? 1 - off / 0.5 : 0, 1.5);
      };
      dome(c, "main", line, peak, {}, 40, 16);
      // the turned-up sides: a second wall outside the crown, highest at the temples, piped along its top
      const Line up = [=](double th) { return line + 0.1 + 0.035 * abs(sin(th - FRONT)); };
      c.loft("main", "head", {.from = line - 0.01, .to = up, .rows = 5, .cols = 40, .offset = [=](double k) { return g + 0.003 + 0.002 * k; }, .lipStart = 0.004, .lipEnd = 0.004});
      piping(c, "trim", "head", [&](double f) { return V2{up(f * TAU), f * TAU}; }, g + 0.0055, 0.0022 * hs, 36, 4);
      if (!c.ragged()) rivets(c, "buttons", "head", line + 0.045, {FRONT - 0.07, FRONT + 0.07}, g + 0.006, 0.0036 * hs);
    },
  });
}

/** The lower deck: a rating's jumper, bell-bottoms and round cap, as navies wore them for a hundred years. */
void bringSailors() {
  registerPart({
    .id = "sailorjumper",
    .slot = "top",
    .filed = filed("steam machine europe | modern"),
    .label = "Sailor's jumper",
    .about = "A serge jumper pulled on over the head: a V neck over a striped vest, a broad collar that lies on the shoulders and hangs square down the back with tapes round its edge, a dark silk tied at the point of the V, and plain sleeves to a buttoned cuff. A rating on a quay, a gun crew, a liberty boat, a recruiting poster.",
    .walks = {"guard", "labourer", "traveller"},
    .tags = {"longsleeve"},
    .channels = {{"main", {.label = "Serge", .color = "#1f2a44", .kind = "felt"}}, {"collar", {.label = "Collar", .color = "#2f4f86"}}, {"trim", {.label = "Tapes", .color = "#f1efe8"}}, {"shirt", {.label = "Vest", .color = "#f1efe8", .kind = "knit"}}, {"scarf", {.label = "Silk", .color = "#17171b"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, O = LAYER.top + 0.001;
      const Fit fit = [=] { return O + 0.002; };
      const Line neck = vneck(c, 0.115, 0.62);
      const double hem = t.m("hips", 0.01), v = neck(FRONT);
      // the vest in the V, three stripes across it
      const Line high = neckline(c, 0.004);
      bodice(c, "shirt", v - 0.03 / L, high, O - 0.0012, V2{FRONT - 0.85, FRONT + 0.85}, 8, 16);
      for (int i = 0; i < 3; i++) strokes(c, "collar", "torso", O - 0.0006, {{v + (0.024 + 0.03 * i) / L, v + (0.024 + 0.03 * i) / L, FRONT - 0.1 - 0.1 * i, FRONT + 0.1 + 0.1 * i}}, {.width = 0.005, .taper = false, .n = 6});
      bodice(c, "main", hem, neck, [fit](double, double th, double tt) { return fit(th, tt); });
      band(c, "main", "torso", hem, hem + 0.03 / L, O + 0.0034, 0.003);
      bodyLines(c, "ink", fit, hem, {.front = 0});
      // the collar: along the V in front, square down the back to the shoulder blades, two rows of tape round its edge
      collarTrim(c, "collar", neck, O + 0.0026, 0.05);
      const double c0 = t.m("chest", 0.005), c1 = t.m("neckBase", -0.012), W = 1.0;
      patch(c, "collar", "torso", c0, c1, BACK - W, BACK + W, [=] { return O + 0.0032; }, 0.0028, 9);
      if (!c.torn()) for (const double d : {0.014, 0.032}) {
        const double lo = c0 + d / L, w = W - d * 6;
        strokes(c, "trim", "torso", O + 0.0085, {{lo, lo, BACK - w, BACK + w}, {lo, c1 - 0.01 / L, BACK - w, BACK - w}, {lo, c1 - 0.01 / L, BACK + w, BACK + w}}, {.width = 0.0034, .taper = false, .n = 12});
      }
      // the silk: a knot at the point of the V and two ends under it
      rivets(c, "scarf", "torso", v - 0.012 / L, {FRONT}, O + 0.0046, 0.012);
      if (!c.ragged()) strokes(c, "scarf", "torso", O + 0.0042, {{v - 0.02 / L, v - 0.085 / L, FRONT - 0.015, FRONT - 0.09}, {v - 0.02 / L, v - 0.075 / L, FRONT + 0.015, FRONT + 0.08}}, {.width = 0.008, .n = 6});
      const double end = arm.m("wrist", -0.005);
      const Fit sl = fitted(c, O, {.tight = 0.004, .slack = 0.007});
      fittedSleeves(c, "main", end, sl, {.lip = 0.004, .ink = "ink", .neck = neck});
      cuffs(c, "main", end, sl(0, end) + 0.0008, 0.045, 0.0026);
    },
    .covers = [](Ctx& c) {
      List<Cover> out{torsoCover(c, c.t.torso.m("hips", 0.01), c.t.torso.m("collar", -0.03))};
      for (const Cover& e : armCover(c.t.armL.m("wrist", -0.02))) out.push_back(e);
      return out;
    },
  });

  registerPart({
    .id = "bellbottoms",
    .slot = "bottom",
    .filed = filed("steam machine europe | modern"),
    .label = "Bell-bottoms",
    .about = "Serge trousers cut close on the thigh and wide from the knee down, so that they roll up over the knee to scrub a deck, with a broad buttoned flap across the front in place of a fly. A rating's, and any deckhand's after him.",
    .walks = {"guard", "labourer", "traveller"},
    .keeps = FRONT_POCKETS,
    .tags = {"trousers"},
    .channels = {{"main", {.label = "Serge", .color = "#1f2a44", .kind = "felt"}}, {"buckle", {.label = "Buttons", .color = "#1a1a1e", .kind = "plastic"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const double top = seat(c, "main", LAYER.bottom);
      const Tube& leg = c.t.legL;
      const double L = leg.length, TL = c.t.torso.length, knee = leg.m("knee", 0.01), end = leg.m("ankle", -0.03);
      const Ease fold = creases(leg, knee, BACK, 0.003);
      // close to the knee, then out in a bell that covers the shoe behind
      const bottoms::Off off = [=](double, double th, double t) { return LAYER.bottom + 0.001 + 0.004 * smoothstep(0.08, 0.5, t / end) + fold(th, t) + (0.05 + 0.014 * near(th, BACK, 1.4)) * pow(smoothstep(knee - 0.04, end, t), 1.4); };
      const Fn<double(double t)> rows = finer(leg, knee, 26, 0.14);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double to = end - (c.ragged() ? 0.05 * c.rand(sgn > 0 ? 11 : 12) : 0) / L;
        c.loft("main", tube, {.from = 0, .to = to, .rows = rows, .offset = off, .lipEnd = 0.008});
        legLines(c, "ink", tube, sgn, [&](double th, double t) { return off(0, th, t); }, to, {.stack = false});
      });
      tailoring(c, "main", top, LAYER.bottom, {.loops = false, .back = false, .ink = "ink"});
      // the flap: a seam down each side of the front and across under it, buttons up the sides
      const double f0 = top - 0.115 / TL, w = 0.52;
      strokes(c, "ink", "torso", LAYER.bottom + 0.0012, {{f0, top - 0.01 / TL, FRONT - w, FRONT - w}, {f0, top - 0.01 / TL, FRONT + w, FRONT + w}, {f0, f0, FRONT - w, FRONT + w}}, {.width = 0.0013, .taper = false, .n = 10});
      const int n = c.ragged() ? 2 : 3;
      for (int i = 0; i < n; i++) rivets(c, "buckle", "torso", lerp(f0 + 0.02 / TL, top - 0.025 / TL, double(i) / (n - 1)), {FRONT - w + 0.07, FRONT + w - 0.07}, LAYER.bottom + 0.0016, 0.0058);
      band(c, "main", "torso", top - 0.03, top - 0.004, LAYER.bottom + 0.0006, 0.0024);
    },
    .covers = [](Ctx& c) {
      List<Cover> out{seatCover(c, c.t.torso.m("belt", 0.035))};
      for (const Cover& e : legCover(c.t.legL.m("ankle", c.ragged() ? -0.08 : -0.03))) out.push_back(e);
      return out;
    },
  });

  registerPart({
    .id = "sailorcap",
    .slot = "hat",
    .filed = filed("steam machine europe | modern"),
    .label = "Sailor's cap",
    .about = "A round cap with no peak: a stiff band, a flat top wider than the band, and a ribbon round it whose two ends hang at the back. A rating's cap, worn square on the head.",
    .walks = {"guard", "labourer", "traveller"},
    .channels = {{"main", {.label = "Cloth", .color = "#f1efe8", .kind = "felt"}}, {"band", {.label = "Ribbon", .color = "#17171b"}}, {"ink", INK}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, t0 = lineOf(c) - 0.012;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, t0, gapOf(c, t0), {.tilt = -4});
      const auto sag = [&](Vec3& p) { p.y -= (c.ragged() ? 0.012 : 0.003) * smoothstep(1.05, 1.25, hyp(p.x, p.z)); };
      lathe(c.m("main"), {{1.0, -0.004}, {1.012, 0}, {1.014, 0.034}, {1.2, 0.052}, {1.24, 0.062}, {1.2, 0.072}, {0.6, 0.079}, {0, 0.08}}, m, hd, {.cols = 36, .warp = sag});
      lathe(c.m("band"), {{1.016, 0.003}, {1.024, 0.006}, {1.024, 0.03}, {1.016, 0.033}}, m, hd, {.cols = 36});
      if (c.torn()) return;
      // the ends of the ribbon, hanging at the back from a flat bow
      const auto P = [&](double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(m); };
      for (const double s : {1, -1}) sweep(c.m("band"), {P(s * 0.04, 0.018, -1.04), P(s * 0.1, -0.03, -1.16), P(s * 0.15, -0.11, -1.22)}, Girth(0.009 * hs, 0.0014 * hs), hd, {.cols = 4});
      for (const double s : {1, -1}) sweep(c.m("band"), {P(0, 0.018, -1.035), P(s * 0.16, 0.024, -1.0)}, Girth(0.009 * hs, 0.002 * hs), hd, {.cols = 4});
    },
  });
}

}  // namespace

}  // namespace fx::parts

namespace fx { void bring_parts_century() { parts::bringCoats(), parts::bringKit(), parts::bringSailors(); } }
