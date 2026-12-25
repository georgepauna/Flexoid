#include "wayfarer.h"

#include "../config.h"
#include "../core/prims.h"
#include "back.h"
#include "boots.h"
#include "bottoms.h"
#include "capes.h"
#include "modern.h"
#include "neck.h"
#include "pockets.h"
#include "service.h"
#include "tops.h"
#include "worlds.h"

/**
 * What somebody wears who is on the road for weeks: everything loose, layered, mended and worn soft. Cut roomier than
 * the rest of the wardrobe, so that the folds are the cloth's own.
 */
namespace fx::parts {

using boots::buckle, tops::Fit;

namespace {

constexpr Vec3 X{1, 0, 0}, Y{0, 1, 0}, Z{0, 0, 1};

/** `[one, ...more]` */
List<Cover> all(const Cover& one, const List<Cover>& more) {
  List<Cover> l{one};
  l.insert(l.end(), more.begin(), more.end());
  return l;
}

/** The weights of a sheet that lies on the torso: those of the torso at that height. */
auto onSkin(const Tube& t) { return [&t](const Vec3& p) { return skinAt(t, t.tOf(p.y)); }; }
/** The way out of the torso, a little to the front. */
auto outward(double front) { return [=](const Vec3& p) { return Vec3(p.x, 0, p.z + front); }; }

BootSpec cuffedSpec(const Ctx& c) {
  return {
    .off = 0.0085,
    .top = min(0.215, c.d.legL * 0.52),
    // soft leather: it stands off the shin and sags in folds over the ankle
    .shaftOff = [](double k, double th) { return SHAFT + 0.007 * (1 - k) + 0.0045 * smoothstep(0.35, 0.6, k) * (1 - smoothstep(0.9, 1, k)) * sin(k * 34 + 1.6 * sin(th + 0.6)); },
    .throat = 0.032,
    .sole = 0.014,
    .margin = 0.004,
    .heel = 0.024,
    .crisp = 0.3,
    .toe = Toe::Round,
  };
}

void bring() {
  registerPart({
    .id = "trailjacket",
    .slot = "top",
    .filed = filed("steam machine europe | modern wasteland"),
    .label = "Trail jacket",
    .about = "A roomy canvas jacket to the top of the thigh, worn open: a turned-down collar with lapels, four flapped bellows pockets, buttons down one edge. Under it a loose collarless shirt whose tails hang out, with a leather belt over it. A walker, a surveyor, a young adventurer.",
    .walks = {"traveller", "labourer", "learned", "rogue"},
    .keeps = BREAST_POCKETS,
    .tags = {"outer", "open", "ease", "thicksleeves", "belted"},
    .variants = rolled({"outer", "open", "ease", "thicksleeves", "belted", "sleeves"}),
    .channels = {
      {"main", {.label = "Canvas", .color = "#7a6242"}},
      {"pocket", {.label = "Pockets & collar", .color = "#84694a"}},
      {"lining", {.label = "Lining & rolled cuffs", .color = "#b5a37e"}},
      {"shirt", {.label = "Shirt", .color = "#b9a680"}},
      {"belt", {.label = "Belt", .color = "#5a3a24", .kind = "leather"}},
      {"buttons", {.label = "Buttons", .color = "#5a4326", .kind = "leather"}},
      {"buckle", {.label = "Buckle", .color = "#9b9484", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, O = LAYER.outer + 0.001, S = LAYER.top - 0.003, hem = t.m("hips", -0.085), beltT = t.m("belt", 0.01), gap = 0.44;
      const Ease ease = torsoEase(c);
      // it hangs from the chest and stands off below: a box, not a skin
      const Ease box = [=, chest = t.m("chest", -0.06)](double th, double tt) {
        const double down = smoothstep(chest, hem, tt);
        return 0.032 * down * (0.8 + 0.2 * sin(th * 5 + 1.1)) + 0.004 * near(th, 0, 0.7) * down + 0.004 * near(th, PI, 0.7) * down;
      };
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt) + box(th, tt); };
      // the shirt: loose, bloused over the belt, its tails cut up at the middle
      const Fit blouse = [=](double th, double tt) {
        const double up = (tt - beltT) * L;
        return S + 0.0035 * exp(-pow((up - 0.04) / 0.025, 2)) * (0.7 + 0.3 * sin(th * 9 + 2)) - 0.002 * exp(-pow(up / 0.016, 2)) + 0.013 * smoothstep(beltT, beltT - 0.045 / L, tt);
      };
      const Line throat = [&t](double th) { return t.m("neckBase", -0.006 - 0.05 * near(th, FRONT, 0.3)); };
      const Line tails = [&t](double th) { return t.m("hips", -0.045 + 0.042 * pow(near(th, FRONT, 0.2), 1.2)); };
      c.loft("shirt", t, {.from = tails, .to = throat, .rows = 40, .cols = 20, .theta = V2{FRONT - gap - 0.42, FRONT + gap + 0.42}, .offset = [=](double, double th, double tt) { return blouse(th, tt); }, .lipStart = 0.005, .lipEnd = 0});
      strokes(c, "ink", t, blouse, {
        {t.m("chest", 0.0), t.m("waist", 0.035), FRONT - 0.3, FRONT - 0.05},
        {t.m("waist", 0.05), t.m("waist", 0.0), FRONT + 0.32, FRONT + 0.05},
        {t.m("waist", 0.03), t.m("waist", -0.005), FRONT - 0.38, FRONT - 0.12},
        {t.m("chest", -0.02), t.m("chest", -0.075), FRONT + 0.3, FRONT + 0.12},
      });
      piping(c, "shirt", t, [&](double f) { return V2{lerp(t.m("chest", 0.05), throat(FRONT), f), FRONT + 0.012 * sin(f * 5)}; }, blouse, 0.0016, 6);
      if (!c.has("belt")) {
        band(c, "belt", t, beltT - 0.019 / L, beltT + 0.019 / L, S + 0.0035, 0.003, {.theta = V2{FRONT - gap - 0.4, FRONT + gap + 0.4}});
        buckle(c.m("buckle"), neck::on(c, beltT, FRONT, S + 0.0085), Z, X, 0.024, 0.026, skinAt(t, beltT), 0.0032);
      }
      // the jacket
      const V2 open{FRONT + gap, FRONT + TAU - gap};
      const Line line = [n = t.m("neckBase", -0.012)] { return n; };
      const Off over = [=](double, double th, double tt) { return fit(th, tt); };
      bodice(c, "main", hem, line, over, open, 38);
      frontEdges(c, "main", hem, line, gap, O, LAYER.top, [=](double th, double tt) { return ease(th, tt) + box(th, tt); }, 38);
      // a facing turned out down either edge, stitched
      for (const double s : {1, -1}) ridge(c, "main", t, hem + 0.003 / L, t.m("chest", 0.0), FRONT + s * (gap + 0.075), 0.075, over, 0.0022, 40);
      strokes(c, "ink", t, [=](double th, double tt) { return fit(th, tt) + 0.0006; }, {{hem + 0.02 / L, hem + 0.02 / L, open[0] + 0.16, BACK}, {hem + 0.02 / L, hem + 0.02 / L, BACK, open[1] - 0.16}}, {.width = 0.0014, .taper = false, .n = 26});
      // the lapels: the edge folded back from the collar to the breastbone, over a deep collar
      for (const double s : {1, -1}) {
        const double top = t.m("neckBase", -0.028), low = t.m("chest", -0.015);
        sheet(c.m("pocket"), 10, 6, [&](double u, double v, Vec3& out) {
          const double tt = lerp(top, low, v), w = 0.44 * pow(1 - v, 0.75) * (v < 0.12 ? 0.8 + 1.7 * v : 1), th = FRONT + s * (gap - 0.02 + w * u);
          out = neck::on(c, tt, th, fit(th, tt) + 0.003 + 0.001 + 0.007 * sin(PI * min(1, u * 1.1 + 0.12)) * (1 - 0.6 * v));
        }, onSkin(t), outward(0.1));
      }
      turnCollar(c, "pocket", O + 0.002, {.gap = gap * 0.72, .leaf = 0.042, .point = 0.034, .roll = 0.016, .spread = 1.0});
      // pockets with bellows: two on the breast, two big ones at the hip
      const FlapPocket pocket{.bag = "pocket", .ink = "ink", .button = "buttons"};
      for (const double s : {1, -1}) {
        const double th = FRONT + s * 0.94, mouth = t.m("chest", 0.012);
        flapPocket(c, pocket, t.m("chest", -0.075), mouth, th, 0.25, fit, 0.34);
        breastPocket(c, mouth, th, fit(th, mouth));
        if (!(c.torn() && s < 0)) flapPocket(c, pocket, hem + 0.026 / L, t.m("belt", -0.03), FRONT + s * 1.02, 0.33, fit, 0.3);
      }
      buttonRow(c, "buttons", hem + 0.06 / L, t.m("chest", -0.03), 4, FRONT + gap + 0.075, [=](double th, double tt) { return fit(th, tt) + 0.0026; }, 0.0068, 2);
      bodyLines(c, "ink", fit, hem + 0.02 / L, {.front = gap + 0.2});
      const double yoke = t.m("shoulder", -0.055);
      strokes(c, "ink", t, fit, {{yoke, yoke, BACK - 1.05, BACK + 1.05}}, {.width = 0.002, .taper = false, .n = 12});
      // the sleeves: wide, slack at the elbow, and turned back over their pale lining if they are rolled
      const bool up = c.variant == "rolled";
      const double end = up ? arm.m("elbow", c.ragged() ? 0.02 : 0.05) : arm.m("wrist", -0.018);
      const Fit slack = fitted(c, O + 0.0015, {.tight = 0.0015, .slack = 0.007, .folds = 0.006});
      const Fit sl = [=, bicep = arm.m("bicep"), elbow = arm.m("elbow")](double th, double tt) { return slack(th, tt) + 0.0045 * smoothstep(bicep, elbow, tt) * (0.8 + 0.2 * sin(th * 4 + tt * 60)); };
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = line});
      // (outside the fullest of its folds)
      double wide = -INF;
      for (int i = 0; i < 8; i++)
        for (const double tt : {end, end - 0.03 / arm.length}) wide = max(wide, sl((i * TAU) / 8, tt));
      if (up) sleeveRolls(c, "lining", "ink", end, wide - 0.001, 1.7);
      else if (!c.ragged()) cuffs(c, "pocket", end, wide - 0.001, 0.036, 0.0045);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.0), c.t.torso.m("collar", -0.045)), armCover(c.variant == "rolled" ? c.t.armL.m("elbow", 0.02) : c.t.armL.m("wrist", -0.018))); },
  });

  registerPart({
    .id = "neckerchief",
    .slot = "neck",
    .filed = filed("medieval-modern wasteland"),
    .label = "Wound neckerchief",
    .about = "A big soft square of cloth folded in a triangle and wound twice round the neck: deep loose folds up to the jaw, and a point of it hanging over the chest. A traveller, a shepherd, a rider in the dust.",
    .walks = {"traveller", "labourer", "rogue", "performer"},
    .tags = {"wound"},
    .channels = {{"main", {.label = "Cloth", .color = "#8a4a2c"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double g = topLayer(c), top = t.m("neckMid", 0.026);
      const auto sag = [](double th) { return pow(near(th, FRONT, 1.5), 1.3); };
      // each fold runs down to the front and lies on the one under it
      const Line bottom = [=, &t](double th) { return t.m("neckBase", -0.036 - 0.05 * sag(th)); };
      const auto fold = [](double k, double th) {
        const double x = (1 - k) * 3.3 + 0.35 * sin(th * 2 + 0.6) + 0.2 * sin(th * 3.7 + 2), f = x - floor(x);
        return pow(f, 0.7) * (1 - smoothstep(0.86, 1, f)) * (0.8 + 0.2 * sin(th * 5 + floor(x) * 2.1));
      };
      const auto off = [=](double k, double th) { return max(0.007, (g + 0.006) * (1 - k * 1.25)) + 0.008 + (0.015 + 0.012 * sag(th)) * fold(k, th) * (1 - 0.35 * k) + 0.012 * sag(th) * sin(PI * k); };
      c.loft("main", t, {.from = bottom, .to = top, .rows = 46, .cols = 40, .offset = off, .lipStart = 0.012, .lipEnd = 0.012});
      // the point, from under the folds down over the breastbone, a little off the middle
      const double t0 = t.m("neckBase", -0.03), tip = t.m("chest", c.torn() ? 0.05 : 0.012), half = 0.82;
      sheet(c.m("main"), 14, 20, [&](double u, double v, Vec3& out) {
        const double th = FRONT + 0.06 * v + (u - 0.5) * 2 * half * pow(1 - v, 0.9), crease = sin((u - 0.5) * 13 * (1 - 0.5 * v) + 1.4 * v) * 0.0035 * (1 - v);
        out = neck::on(c, lerp(t0, tip, v), th, g + lerp(0.022, 0.008, smoothstep(0, 0.6, v)) + crease);
      }, onSkin(t), outward(0.2));
      strokes(c, "ink", t, [=](double th, double tt) { return off((tt - bottom(th)) / (top - bottom(th)), th) + 0.001; }, {{t.m("neckBase", -0.03), t.m("neckBase", 0.0), FRONT + 0.2, FRONT + 1.0}, {t.m("neckBase", -0.016), t.m("neckBase", 0.014), FRONT - 0.1, FRONT - 0.9}}, {.width = 0.0022});
      // knotted behind, two short ends
      const double kt = t.m("neckBase", -0.004);
      const Vec3 knot = neck::on(c, kt, BACK, g + 0.03);
      for (const double s : {1, -1}) sweep(c.m("main"), {knot, knot.clone().add(Vec3(s * 0.022, -0.028, -0.012)), knot.clone().add(Vec3(s * 0.036, -0.075, -0.012))}, [](double f) { return Girth(0.0035, 0.008 + 0.014 * f); }, skinAt(t, kt), {.cols = 8, .caps = true, .up = Vec3(0, 0, -1)});
    },
  });

  registerPart({
    .id = "cuffedboots",
    .slot = "boots",
    .filed = filed("medieval-modern wasteland"),
    .label = "Cuffed boots",
    .about = "Soft leather boots to the middle of the shin, sagging a little at the ankle, their tops turned down in a broad cuff that is slit at the front. A wanderer, a woodsman, a deckhand.",
    .walks = {"traveller", "labourer", "rogue", "performer"},
    .tags = {"tall"},
    .channels = {{"main", {.label = "Leather", .color = "#5c3a24", .kind = "leather"}}, {"cuff", {.label = "Turned-down cuff", .color = "#76502f", .kind = "leather"}}, {"sole", {.label = "Sole & heel", .color = "#33231a", .kind = "leather"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const BootSpec s = cuffedSpec(c);
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, s);
        const Tube& leg = sh.leg;
        const double slit = FRONT - sgn * 0.12;
        upper(sh, "main");
        sole(sh, "sole");
        welt(sh, "sole", 0.0032);
        heelLines(sh, "ink", {0.5}, 0.0008);
        shaft(sh, "main");
        // the cuff: turned over at the top, standing off below, its two corners either side of the slit
        if (!(c.torn() && sgn < 0))
          shaft(sh, "cuff", [=](double k, double th) { return 0.006 + 0.015 * smoothstep(0, 1, k) + 0.003 * sin(th * 5 + sgn); }, {
            .from = leg.m("ankle", -s.top - 0.006),
            .to = [=, &leg, top = s.top](double th) { return leg.m("ankle", -top + 0.072 - 0.026 * near(th, slit, 0.34)); },
            .cols = 30,
            .steps = 9,
            .theta = V2{slit + 0.05, slit + TAU - 0.05},
            .lipStart = 0.011,
            .lipEnd = 0.006,
          });
        heelCounter(sh, "main", 0.0, -0.04, 0.0018);
        for (const double a : {1, -1}) seam(sh, "main", [&](double f) { return V2{sh.fz(lerp(0.02, 0.085, f)), (90 - a * lerp(86, 0, f * f)) * DEG}; }, 0.0003, 0.0013, 8);
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, cuffedSpec(c)); },
  });

  registerPart({
    .id = "trailtrousers",
    .slot = "bottom",
    .filed = filed("medieval-modern wasteland"),
    .label = "Trail trousers",
    .about = "Loose trousers of heavy twill, drawn in at the shin and close below it: they bag at the knee and hang in a deep fold over the top of a boot. A walker, a stable hand, anyone who does not dress to be looked at.",
    .walks = {"traveller", "labourer", "rogue", "learned"},
    .tags = {"trousers"},
    .channels = {{"main", {.label = "Twill", .color = "#4a4034"}}, {"band", {.label = "Waistband & hems", .color = "#3e352b"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      // wide to the shin, there drawn in under a deep fold that hangs over the gather (and over the top of a boot), and close below it
      const Tube& leg = c.t.legL;
      const double L = leg.length, W = LAYER.bottom + 0.001, top = seat(c, "main", W), end = leg.m("ankle", -0.03), tie = leg.m("ankle", -0.205), knee = leg.m("knee", 0.01);
      const Ease fold = creases(leg, knee, BACK, 0.009, 0.07), low = creases(leg, leg.m("ankle", -0.275), FRONT, 0.011, 0.05, 0.036);
      const Fit off = [=](double th, double t) {
        const double wide = smoothstep(0.02, 0.26, t / tie) * (1 - smoothstep(tie - 0.034 / L, tie, t));
        return W + (0.017 + 0.0035 * sin(th * 3 + (t / tie) * 9)) * wide + 0.007 * near(th, FRONT, 1.2) * exp(-pow(((t - knee) * L - 0.02) / 0.06, 2)) + 0.013 * smoothstep(tie - 0.12 / L, tie - 0.045 / L, t) * wide + (t > 0 ? (fold(th, t) + low(th, t)) * (1 - smoothstep(tie - 0.03 / L, tie, t)) : 0);
      };
      const Off over = [=](double, double th, double t) { return off(th, t); };
      trouserLegs(c, "main", end, [=](double, double th, double t) { return off(th, t); }, 0.004, [=](double t) { return t < tie + 0.02 && t > knee - 0.1 ? 90 : 40; });
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        ridge(c, "main", tube, leg.m("hip", 0.03), leg.m("knee", 0.1), sgn > 0 ? 0 : PI, 0.07, over, 0.0016, 26);
        band(c, "band", tube, end - 0.02 / L, end + 0.002 / L, W + 0.0004, 0.002);
        legLines(c, "ink", tube, sgn, off, tie - 0.05 / L, {.stack = false});
        if (c.ragged()) patch(c, "band", tube, leg.m("knee", -0.045), leg.m("knee", 0.05), FRONT - 0.6, FRONT + 0.6, over, 0.0022, 5);
      });
      band(c, "band", c.t.torso, top - 0.036, top + 0.002, W, 0.0036);
      button(c, "ink", top - 0.018, FRONT, W + 0.004, 0.005);
      strokes(c, "ink", c.t.torso, W + 0.0005, {{top - 0.04, top * 0.4, FRONT, FRONT}, {top - 0.05, top * 0.62, FRONT + 0.5, FRONT + 0.95}, {top - 0.05, top * 0.62, FRONT - 0.5, FRONT - 0.95}, {top * 0.36, top * 0.5, FRONT + 0.12, FRONT + 0.75}, {top * 0.36, top * 0.5, FRONT - 0.12, FRONT - 0.75}}, {.width = 0.0015, .taper = false});
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(c.t.legL.m("ankle", -0.03))); },
  });

  registerPart({
    .id = "satchel",
    .slot = "back",
    .filed = filed("renaissance-modern wasteland"),
    .label = "Leather satchel",
    .about = "A leather bag with rounded corners at the right hip, on a broad strap from the left shoulder with a buckle on the breast: a deep flap over it, held by one strap. A student, a courier, a naturalist, somebody on a journey.",
    .walks = {"traveller", "learned", "labourer", "rogue"},
    .channels = {{"main", {.label = "Bag", .color = "#6a4227", .kind = "leather"}}, {"flap", {.label = "Flap", .color = "#75492b", .kind = "leather"}}, {"strap", {.label = "Straps", .color = "#5a3520", .kind = "leather"}}, {"metal", {.label = "Buckles", .color = "#a29a88", .kind = "metal"}}},
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const double gap = topGap(c) + (c.has("cape") ? 0.016 : 0.009), th0 = 8 * DEG, hi = d.shoulderY + 0.046, lo = d.spineY - 0.01, yc = (hi + lo) / 2, A = (hi - lo) / 2;
      const auto at = [&](double th, double lift = 0) { return onTorso(c, th, yc + A * cos(th - th0), gap + lift); };
      const int n = c.n(44);
      List<Pt> loop, end;
      for (int i = 0; i < n; i++) loop.push_back(at(th0 + (double(i) / n) * TAU));
      ribbon(c.m("strap"), loop, 0.0185, 0.0042, torsoSkin(c), true);
      // the buckle on the breast, the strap's end past it
      const Pt b = at(FRONT - 26 * DEG, 0.004);
      const Vec3 along = at(FRONT - 20 * DEG).p.clone().sub(at(FRONT - 32 * DEG).p).normalize();
      buckle(c.m("metal"), b.p, b.n, along, 0.024, 0.021, c.rigid(Chest), 0.0028);
      for (int i = 0; i < 7; i++) end.push_back(at(FRONT - lerp(24, -6, i / 6.0) * DEG, 0.0042));
      ribbon(c.m("strap"), end, 0.0165, 0.0028, torsoSkin(c), false);
      // the bag, hanging at the side
      const Pt a = onTorso(c, 194 * DEG, d.hipY + 0.045, gap + (c.has("top", "outer") ? 0.022 : 0.008));
      const Skin sk = torsoSkin(c)(a.p);
      const Vec3 z = Vec3(a.n.x, 0, a.n.z).normalize(), x = Y.clone().cross(z);
      const Mat4 m = Mat4().makeBasis(x, Y, z).setPosition(a.p);
      const double hw = 0.108, hh = 0.098, dp = 0.034;
      const auto shape = [](Vec3& q) {
        const auto square = [](double v, double p) { return sign(v) * pow(abs(v), p); };
        q.set(square(q.x, 0.42), square(q.y, 0.42), square(q.z, 0.6));
        q.x *= 1 + 0.07 * max(0, -q.y);
        q.z *= 1 + 0.25 * max(0, -q.y);
        q.z -= 0.22 * q.x * q.x;
      };
      ball(c.m("main"), m.clone().multiply(xf({0, 0, dp}, {0, 0, 0}, {hw, hh, dp})), sk, {.rows = 14, .cols = 24, .warp = shape});
      const double fh = c.torn() ? 0.5 : 0.74;
      ball(c.m("flap"), m.clone().multiply(xf({0, hh * (1 - fh) + 0.004, dp + 0.0035}, {0, 0, 0}, {hw * 1.03, hh * fh, dp * 1.1})), sk, {.rows = 12, .cols = 24, .warp = shape});
      const auto face = [&](double u, double y, double lift) { return Vec3(u, y, dp + 0.0035 + dp * 1.1 * (1 - 0.22 * pow(u / hw, 2)) + lift).applyMatrix4(m); };
      const Girth flat(0.0115, 0.002);
      sweep(c.m("strap"), {face(0, hh * 0.86, -0.004), face(0, 0.03, 0.0014), face(0, -hh * 0.5, 0.0016), face(0, -hh * 0.78, 0.0)}, flat, sk, {.cols = 6, .caps = true, .up = x});
      buckle(c.m("metal"), face(0, -hh * 0.42, 0.004), z, Y, 0.014, 0.016, sk, 0.002);
      // the ears it hangs by
      for (const double s : {1, -1}) sweep(c.m("strap"), {face(s * hw * 0.93, -0.02, -dp * 0.9), face(s * hw * 0.95, hh * 0.7, -dp * 1.1), a.p.clone().addScaledVector(x, s * hw * 0.7).add(Vec3(0, hh + 0.035, 0)).addScaledVector(z, 0.012)}, flat, sk, {.cols = 6, .caps = true, .up = x});
    },
  });
}

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

}  // namespace

const Named<FlexoidConfig>& WAYFARER_PRESETS() {
  static const Named<FlexoidConfig> presets{
    {"Wayfarer", {
      .age = "adult",
      .build = "slight",
      .frame = "masculine",
      .features = "even",
      .body = {{"height", 1.68}, {"headSize", 1.15}, {"noseSize", 0.88}, {"noseBridge", -0.15}, {"cheeks", 1.16}, {"faceWidth", 1.03}, {"chin", 0.88}, {"eyeSize", 1.06}},
      .colors = {{"skin", "#dba27c"}, {"hair", "#4a2c1a"}, {"brows", "#3a2114"}, {"eyes", "#6b4526"}, {"mouth", "#b0604e"}},
      .face = {.mouth = "smile", .brows = "thick"},
      .parts = {
        {"hair", "tousled"},
        {"top", PartSelection{.id = "trailjacket", .variant = "rolled"}},
        {"bottom", "trailtrousers"},
        {"boots", "cuffedboots"},
        {"gloves", dyed("fingerless", {{"main", "#4a2f20"}})},
        {"neck", "neckerchief"},
        {"back", "satchel"},
      },
      .condition = "worn",
    }},
  };
  return presets;
}

}  // namespace fx::parts

namespace fx { void bring_parts_wayfarer() { parts::bring(); } }
