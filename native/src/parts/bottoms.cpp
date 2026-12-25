#include "bottoms.h"

#include "../core/math.h"
#include "../core/prims.h"
#include "pockets.h"
#include "worlds.h"

namespace fx::parts {

void legLines(Ctx& c, const Str& ink, const Tube& tube, double sgn, const Ease& off, double end, const LegLines& o) {
  const Tube& leg = c.t.legL;
  const double L = leg.length;
  // angle measured from the front of the leg towards its outer side
  const auto A = [&](double a) { return 90 * DEG - sgn * a; };
  if (o.seam) strokes(c, ink, tube, [&](double th, double t) { return off(th, t) + 0.0012; }, {{leg.m("hip", 0.03), end - 0.012 / L, outer(sgn), outer(sgn)}}, {.width = 0.0017, .taper = false, .n = 14});
  List<Stroke> list{
    {leg.m("hip", 0.06), leg.m("hip", 0.03), A(-0.55), A(0.85)},
    {leg.m("hip", 0.095), leg.m("hip", 0.07), A(-0.45), A(0.6)},
  };
  if (o.knee && end > leg.m("knee", 0.08)) {
    joint(c, ink, tube, leg.m("knee", 0.005), BACK, off, {.count = 3, .reach = 0.04, .arc = 1.25});
    list.push_back({leg.m("knee", -0.055), leg.m("knee", -0.04), A(-0.75), A(0.6)});
    list.push_back({leg.m("knee", 0.05), leg.m("knee", 0.066), A(0.85), A(-0.45)});
  }
  if (o.stack) {
    list.push_back({end - 0.056 / L, end - 0.05 / L, A(-1.2), A(0.9)});
    list.push_back({end - 0.034 / L, end - 0.03 / L, A(1.35), A(-0.6)});
  }
  strokes(c, ink, tube, off, list);
}

void tailoring(Ctx& c, const Str& channel, double top, const Off& off, const Tailoring& o) {
  ridge(c, channel, "torso", top * 0.4, top - 0.03, FRONT + 0.03, 0.07, off, 0.0018, 40);
  if (o.loops)
    for (const double a : {FRONT - 0.5, FRONT + 0.5, -0.3, PI + 0.3, BACK}) patch(c, channel, "torso", top - 0.036, top + 0.001, a - 0.045, a + 0.045, LAYER.bottom + 0.003, 0.0015, 3);
  const bool inked = !o.ink.empty();
  // Under a top with a skirt nothing below the waist is seen, and what stands 3 mm proud of the trousers comes through
  // the cloth at the seat and where a thigh lifts: the pockets are still there for a hand, but are not drawn.
  const bool seen = !c.has("top", "skirted");
  for (const double s : {1, -1}) {
    // curved hip pocket openings and patch pockets on the seat
    if (o.front && seen)
      piping(c, inked ? o.ink : channel, "torso", [&](double f) -> V2 { return {top - 0.034 - 0.085 * f * f, FRONT + s * (0.55 + 0.8 * sin((f * PI) / 2))}; }, [&](double th, double t) { return off(0, th, t) + 0.0005; }, inked ? 0.0022 : 0.003);
    if (o.back && seen) patch(c, channel, "torso", top * 0.5, top * 0.8, BACK + s * 0.52 - 0.3, BACK + s * 0.52 + 0.3, off, 0.003);
    // and the places a hand finds in them, where the part says it keeps things there
    const Tube& torso = c.t.torso;
    // the front ones at the low end of the opening, clear of a shirt worn out, and on down the front of the thigh
    if (o.front) keepOn(c, {"pocketL", "pocketR"}, Hips, torso, top - 0.09, FRONT + s * 1.25, off(0, FRONT + s * 1.25, top - 0.09), {.lean = V2{0.12, 0.1}});
    if (o.back) keepOn(c, {"seatL", "seatR"}, Hips, torso, top * 0.69, BACK + s * 0.52, off(0, BACK + s * 0.52, top * 0.69), {.lean = V2{0, 0.06}});
  }
  if (!inked) return;
  // the stitched curve of the fly, the seat seam, and the creases that run out of the crotch
  const auto fit = [&](double th, double t) { return off(0, th, t); };
  strokes(c, o.ink, "torso", fit, {{top - 0.034, top * 0.52, FRONT - 0.16, FRONT - 0.16}, {top * 0.52, top * 0.42, FRONT - 0.16, FRONT - 0.02}}, {.width = 0.0016, .taper = false});
  strokes(c, o.ink, "torso", fit, {{top - 0.04, top * 0.35, BACK, BACK}}, {.width = 0.0017, .taper = false});
  for (const double s : {1, -1}) strokes(c, o.ink, "torso", fit, {{top * 0.36, top * 0.5, FRONT + s * 0.12, FRONT + s * 0.75}, {top * 0.3, top * 0.36, FRONT + s * 0.2, FRONT + s * 0.6}});
}

namespace {

/** Squares a ball off into a plate. */
void squared(Vec3& q) { q.multiplyScalar(1 / max(abs(q.x), abs(q.y), 0.6)); }

}  // namespace

void bottoms::buckle(Ctx& c, const Str& channel, double t, double offset, double size) {
  const Tube& torso = c.t.torso;
  Vec3 p, n;
  torso.surf(t, 90 * DEG, p, n);
  ball(c.m(channel), facing(p.addScaledVector(n, offset), n, {0.02 * size, 0.016 * size, 0.003}), skinAt(torso, t), {.rows = 5, .cols = 10, .warp = squared});
}

namespace {

using bottoms::Off, bottoms::buckle;

/** What trousers cover, from `top` on the trunk down to `end` on the legs. */
List<Cover> trousers(Ctx& c, double top, double end) {
  List<Cover> l{seatCover(c, top)};
  for (const Cover& leg : legCover(end)) l.push_back(leg);
  return l;
}

/** The rounded face of a band whose offset is worked out here: 0 at its edges, 1 in the middle, by a power that keeps it flat or lets it swell. */
double face(double k, double p) { return pow(max(0, sin(PI * k)), p); }
double swell(double k) { return sqrt(max(0, sin(PI * k))); }

void bring() {
  Named<Str> pockets = FRONT_POCKETS;
  pockets.take(SEAT_POCKETS);

  registerPart({
    .id = "briefs",
    .slot = "bottom",
    .label = "Briefs",
    .channels = {{"main", {.label = "Fabric", .color = "#3b4a6b"}}, {"band", {.label = "Waistband", .color = "#e9e6df"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double top = seat(c, "main", LAYER.under, 0.0);
      // a broad elastic waistband
      band(c, "band", "torso", top - 0.022, top + 0.002, LAYER.under, 0.003);
      // cut as trunks: the legs end below the crease where the thigh leaves the body
      const double end = leg.m("hip", TRUNK);
      trouserLegs(c, "main", end, LAYER.under, 0.004);
      c.sides([&](Side side, double, SideBone) { band(c, "band", c.tube("leg", side), end - 0.014 / leg.length, end + 0.002 / leg.length, LAYER.under, 0.002); });
      // the seams of the front panel, and the seat seam
      const double fit = LAYER.under;
      for (const double s : {1, -1}) strokes(c, "ink", "torso", fit, {{top - 0.024, top * 0.34, FRONT + s * 0.34, FRONT + s * 0.1}}, {.width = 0.0015, .taper = false, .bow = s * 0.004});
      strokes(c, "ink", "torso", fit, {{top - 0.024, top * 0.3, BACK, BACK}}, {.width = 0.0015, .taper = false});
      for (const double s : {1, -1}) strokes(c, "ink", "torso", fit, {{top * 0.62, top * 0.5, FRONT + s * 0.2, FRONT + s * 0.7}}, {.width = 0.002});
    },
    .covers = [](Ctx& c) { return trousers(c, c.t.torso.m("belt"), c.t.legL.m("hip", TRUNK)); },
  });

  registerPart({
    .id = "shorts",
    .slot = "bottom",
    .filed = filed("modern wasteland"),
    .label = "Shorts",
    .keeps = pockets,
    .tags = {"trousers", "short"},
    .channels = {{"main", {.label = "Fabric", .color = "#5d7a4f"}}, {"band", {.label = "Waistband, stripes & cuffs", .color = "#3f5536"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const double B = LAYER.bottom + 0.001;
      const double top = seat(c, "main", B);
      const Tube& leg = c.t.legL;
      const double L = leg.length;
      const double TL = c.t.torso.length;
      // baggy legs that stand off the thigh and end in a deep turned cuff
      const double end = leg.m("knee", -0.12);
      const Off off = [=](double, double th, double t) {
        const double k = t / end;
        return B + 0.014 * k * k + 0.0035 * smoothstep(0.35, 1, k) * sin(th * 3 + 1.2);
      };
      const Ease fit = [=](double th, double t) { return off(0, th, t); };
      trouserLegs(c, "main", end, off, 0.009, 30);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double o = outer(sgn);
        // a broad stripe down the outside of each leg, and the cuff
        ridge(c, "band", tube, leg.m("hip", 0.02), end - 0.03 / L, o, 0.17, off, 0.0016, 30);
        band(c, "band", tube, end - 0.034 / L, end + 0.002 / L, 0, 0, {.offset = [=](double k, double th) { return off(1, th, end) + 0.001 + 0.0035 * face(k, 0.3); }});
        strokes(c, "ink", tube, [&](double th, double t) { return fit(th, t) + 0.0012; }, {{end - 0.036 / L, end - 0.036 / L, o + 0.5, o + TAU - 0.5}}, {.width = 0.0016, .taper = false, .n = 14});
        legLines(c, "ink", tube, sgn, fit, end, {.seam = false});
        // the hem swings in a couple of hard folds
        strokes(c, "ink", tube, fit, {
          {end - 0.11 / L, end - 0.045 / L, 90 * DEG - sgn * 0.5, 90 * DEG - sgn * 0.62},
          {end - 0.09 / L, end - 0.045 / L, 270 * DEG + sgn * 0.4, 270 * DEG + sgn * 0.55},
        }, {.width = 0.0026});
      });
      // a deep elastic waistband, gathered, with a drawcord
      band(c, "band", "torso", top - 0.044, top + 0.002, B, 0.0042);
      List<Stroke> gathers;
      for (int i = 0; i < 12; i++) {
        const double a = (i + 0.5) * (TAU / 12);
        if (abs(a - FRONT) < 0.3) continue;
        gathers.push_back({top - 0.046, top - 0.046 - (0.016 + 0.01 * (i % 3)) / TL, a, a + 0.03});
      }
      strokes(c, "ink", "torso", B + 0.0005, gathers, {.width = 0.002});
      tailoring(c, "main", top - 0.012, B, {.ink = "ink"});
      for (const double s : {1, -1})
        piping(c, "band", "torso", [&](double f) -> V2 { return {top - 0.02 - 0.09 * f, FRONT + s * (0.05 + 0.05 * f)}; }, B + 0.0065 + 0.002, [](double f) { return f > 0.86 ? 0.0052 : 0.0032; }, 6);
    },
    .covers = [](Ctx& c) { return trousers(c, c.t.torso.m("belt", 0.035), c.t.legL.m("knee", -0.14)); },
  });

  registerPart({
    .id = "jeans",
    .slot = "bottom",
    .filed = filed("modern wasteland"),
    .label = "Jeans",
    .keeps = pockets,
    .tags = {"trousers"},
    .channels = {
      {"main", {.label = "Denim", .color = "#3f5f8f", .kind = "denim"}},
      {"belt", {.label = "Belt", .color = "#4a3524", .kind = "leather"}},
      {"buckle", {.label = "Buckle", .color = "#c9b37a", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const double top = seat(c, "main", LAYER.bottom);
      const Tube& leg = c.t.legL;
      const double end = leg.m("ankle", -0.03);
      const double L = leg.length;
      const double knee = leg.m("knee", 0.01);
      const Ease fold = creases(leg, knee, BACK, 0.004);
      // straight leg with a little room below the thigh, creased behind the knee and stacked at the ankle
      const Off off = [=](double, double th, double t) {
        const double k = t / end;
        // cloth stacked on the boot: each fold swells and breaks off sharply
        const double x = (t * L) / 0.034 + 0.24 * sin(th);
        const double stack = 0.0055 * smoothstep(0.84, 0.92, k) * (1 - smoothstep(0.965, 0.99, k)) * pow(x - floor(x), 1.6);
        return LAYER.bottom + 0.001 + 0.003 * smoothstep(0.1, 0.6, k) + fold(th, t) + stack;
      };
      const auto dense = finer(leg, knee, 26, 0.14);
      const auto rows = [=](double t) { return t > end * 0.82 ? (3.5 * L) / 0.034 : dense(t); };
      trouserLegs(c, "main", end, off, 0.006, rows);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        ridge(c, "main", tube, leg.m("hip", 0.03), end, outer(sgn), 0.07, off, 0.0016, rows);
        // stitched hems
        band(c, "main", tube, leg.m("ankle", -0.05), leg.m("ankle", -0.028), LAYER.bottom + 0.004, 0.0025);
        legLines(c, "ink", tube, sgn, [&](double th, double t) { return off(0, th, t); }, end, {.stack = true});
      });
      tailoring(c, "main", top, LAYER.bottom, {.loops = true, .ink = "ink"});
      band(c, "belt", "torso", top - 0.03, top - 0.004, LAYER.bottom, 0.003);
      buckle(c, "buckle", (top - 0.03 + top - 0.004) / 2, LAYER.bottom + 0.001);
    },
    .covers = [](Ctx& c) { return trousers(c, c.t.torso.m("belt", 0.035), c.t.legL.m("ankle", -0.03)); },
  });

  registerPart({
    .id = "cargo",
    .slot = "bottom",
    .filed = filed("modern scifi wasteland"),
    .label = "Cargo trousers",
    .keeps = SEAT_POCKETS,
    .tags = {"bulky"},
    .channels = {
      {"main", {.label = "Fabric", .color = "#77705a"}},
      {"pocket", {.label = "Pockets", .color = "#69634f"}},
      {"belt", {.label = "Belt & strap", .color = "#2f2c27", .kind = "leather"}},
      {"buckle", {.label = "Buckles", .color = "#b9b2a0", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      // snug at the waist (so shirts still go over it), roomy in the seat
      const double top = c.t.torso.m("belt", 0.035);
      const Off seatOff = [=](double, double, double t) { return LAYER.bottom + 0.001 + 0.006 * (1 - smoothstep(0.3, 0.62, t / top)); };
      c.loft("main", "torso", {.from = 0, .to = top, .rows = 60, .offset = seatOff, .lipEnd = 0.006});
      tailoring(c, "main", top, seatOff, {.loops = true, .front = false, .ink = "ink"});
      const double end = leg.m("ankle", -0.035);
      // a working cut: some room through the thigh and calf, gathered in at the ankle, with hard folds behind the knee
      const double knee = leg.m("knee", 0.01);
      const Ease fold = creases(leg, knee, BACK, 0.0045);
      const auto loose = [=](double k, double th, double t, double sgn) {
        const double bag = (0.004 + 0.006 * sin(PI * pow(k, 0.8))) * smoothstep(0.0, 0.3, k) - 0.004 * smoothstep(0.86, 1, k);
        return LAYER.bottom + 0.003 + bag * (1 - 0.55 * near(th, outer(-sgn), 1.2)) + (t > 0 ? fold(th, t) : 0);
      };
      trouserLegs(c, "main", end, loose, 0.006, finer(leg, knee, 26, 0.14));
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        band(c, "main", tube, leg.m("ankle", -0.075), leg.m("ankle", -0.03), LAYER.bottom + 0.003, 0.005);
        const auto fit = [=](double th, double t) { return loose(t / end, th, t, sgn); };
        legLines(c, "ink", tube, sgn, fit, end, {.stack = true});
        // double-layer knee panel
        patch(c, "pocket", tube, leg.m("knee", -0.065), leg.m("knee", 0.08), 90 * DEG - 0.9, 90 * DEG + 0.9, [=](double, double th, double t) { return fit(th, t) + 0.0005; }, 0.0035, 7);
        // a strap round the right thigh, buckled at the front
        if (sgn < 0) {
          const double s0 = leg.m("hip", 0.125);
          const double s1 = leg.m("hip", 0.153);
          band(c, "belt", tube, s0, s1, 0, 0, {.offset = [=](double k, double th, double t) { return fit(th, t) + 0.001 + 0.0035 * face(k, 0.3); }});
          Vec3 p, n;
          tube.surf((s0 + s1) / 2, 90 * DEG + 0.5, p, n);
          ball(c.m("buckle"), facing(p.addScaledVector(n, fit(90 * DEG + 0.5, (s0 + s1) / 2) + 0.004), n, {0.015, 0.018, 0.003}), skinAt(tube, (s0 + s1) / 2), {.rows = 5, .cols = 10, .warp = squared});
        }
        // bellows pocket with a flap on the outside of each thigh
        const double o = outer(sgn);
        const double t0 = leg.m("knee", -0.2);
        const double t1 = leg.m("knee", -0.06);
        const double k0 = (t0 + t1) / 2 / end;
        const double base = loose(k0, o, 0, sgn);
        const auto bulge = [=](double k, double th, double w) { return pow(max(0, near(th, o, w) * sin(PI * k)), 0.2); };
        c.loft("pocket", tube, {
          .from = t0,
          .to = t1,
          .cols = 8,
          .steps = 6,
          .theta = V2{o - 0.75, o + 0.75},
          .offset = [=](double k, double th) { return base - 0.004 + 0.016 * bulge(k, th, 0.75); },
        });
        c.loft("pocket", tube, {
          .from = t0 - 0.006,
          .to = t0 + (t1 - t0) * 0.36,
          .cols = 8,
          .steps = 4,
          .theta = V2{o - 0.8, o + 0.8},
          .offset = [=](double k, double th) { return base - 0.004 + 0.021 * bulge(k, th, 0.8); },
        });
      });
      band(c, "belt", "torso", top - 0.03, top - 0.004, LAYER.bottom + 0.001, 0.003);
      buckle(c, "buckle", top - 0.017, LAYER.bottom + 0.002);
    },
    .covers = [](Ctx& c) { return trousers(c, c.t.torso.m("belt", 0.035), c.t.legL.m("ankle", -0.035)); },
  });

  registerPart({
    .id = "skirt",
    .slot = "bottom",
    .filed = filed("modern"),
    .label = "Pleated skirt",
    .channels = {{"main", {.label = "Fabric", .color = "#8c3f5a"}}, {"band", {.label = "Waistband & straps", .color = "#5e2a3d", .kind = "leather"}}, {"buckle", {.label = "Buckles", .color = "#c9b37a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& torso = c.t.torso;
      const double L = torso.length;
      underBriefs(c, "main");
      const double top = torso.m("belt", 0.035);
      // under a dress, robe, coat or tunic it lies flat, as a slip
      const bool slip = c.has("top", "skirted");
      SkirtOpts shape{.top = torso.sOf(top), .hem = c.d.hipY - 0.22, .offset = LAYER.bottom, .flare = slip ? 0.04 : 0.36, .pleats = 14, .pleatDepth = slip ? 0.003 : 0.02, .sharp = !slip, .cols = 56};
      if (slip) shape.clear = 0.006;
      skirt(c, "main", shape);
      band(c, "band", "torso", top - 0.034, top + 0.004, LAYER.bottom, 0.004);
      if (slip) return;
      // a kilt: knife pleats all round, a stitched hem, two buckled straps on the hip
      skirt(c, "ink", shape.with({.range = V2{0.9, 0.925}, .extra = 0.0014, .lip = 0}));
      skirtLines(c, "ink", shape, pleatLines(shape), {0.2, 0.88}, 0.008);
      const double hip = FRONT + 0.85;
      for (const double dy : {0.05, 0.085}) {
        const double tt = top - dy / L;
        band(c, "band", "torso", tt - 0.009 / L, tt + 0.009 / L, 0, 0, {.cols = 6, .theta = V2{hip - 0.42, hip + 0.3}, .offset = [=](double k) { return LAYER.bottom + 0.012 + 0.016 * (dy - 0.03) / 0.055 + 0.002 * face(k, 0.3); }});
        rivets(c, "buckle", "torso", tt, {hip - 0.1}, LAYER.bottom + 0.016 + 0.016 * (dy - 0.03) / 0.055, 0.007);
      }
    },
    .covers = underBriefsCovers,
  });

  registerPart({
    .id = "longskirt",
    .slot = "bottom",
    .filed = filed("ancient medieval-modern"),
    .label = "Long skirt",
    .channels = {{"main", {.label = "Fabric", .color = "#3d5a6e"}}, {"band", {.label = "Waistband & hem", .color = "#d9c7a0"}}, {"buckle", {.label = "Clasp", .color = "#c9b37a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& torso = c.t.torso;
      underBriefs(c, "main");
      const double top = torso.m("belt", 0.035);
      const bool slip = c.has("top", "skirted");
      const Opt<double> flare = slip ? slipFlare(c, 0.13, 0.3) : 0.4;
      if (!flare) return;
      SkirtOpts shape = ownThigh({.top = torso.sOf(top), .hem = 0.13, .offset = LAYER.bottom, .flare = *flare, .pleats = 7, .pleatDepth = slip ? 0.012 : 0.036, .sharp = !slip, .cols = 56});
      if (slip) shape.clear = 0.006;
      skirt(c, "main", shape);
      skirt(c, "band", shape.with({.range = V2{0.93, 1}, .extra = 0.003}));
      band(c, "band", "torso", top - 0.04, top + 0.004, LAYER.bottom, 0.0045);
      if (slip) return;
      // a wrap skirt: the bound edge runs down the front from a clasp at the waist
      const double wrap = FRONT + 0.34;
      skirt(c, "band", shape.with({.theta = V2{wrap - 0.045, wrap + 0.045}, .cols = 2, .range = V2{0.02, 0.93}, .extra = 0.0025, .lip = 0}));
      skirt(c, "band", shape.with({.range = V2{0.885, 0.903}, .extra = 0.002, .lip = 0}));
      skirtLines(c, "ink", shape, pleatLines(shape), {0.18, 0.86});
      rivets(c, "buckle", "torso", top - 0.018, {wrap}, LAYER.bottom + 0.007, 0.011);
    },
    .covers = underBriefsCovers,
  });

  registerPart({
    .id = "plate",
    .slot = "bottom",
    .filed = filed("medieval renaissance europe"),
    .label = "Plate legs",
    .tags = {"bulky", "armor"},
    .channels = {
      {"main", {.label = "Plate", .color = "#9aa3ad", .kind = "metal"}},
      {"under", {.label = "Cloth", .color = "#3a3f4a"}},
      {"trim", {.label = "Trim & rivets", .color = "#c9a94e", .kind = "metal"}},
      {"strap", {.label = "Straps", .color = "#4a3524", .kind = "leather"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      c.whole();
      const Tube& leg = c.t.legL;
      const double L = leg.length;
      const double top = seat(c, "under", LAYER.bottom);
      const double end = leg.m("ankle", -0.03);
      const double knee = leg.m("knee", 0.01);
      const Ease fold = creases(leg, knee, BACK, 0.0035);
      const auto cloth = [=](double th, double t) { return LAYER.bottom + (t > 0 ? fold(th, t) : 0); };
      trouserLegs(c, "under", end, [=](double, double th, double t) { return cloth(th, t); }, 0.006, finer(leg, knee, 26, 0.14));
      band(c, "strap", "torso", top - 0.034, top - 0.002, LAYER.bottom, 0.004);
      buckle(c, "trim", top - 0.018, LAYER.bottom + 0.002);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const double inner = outer(-sgn);
        legLines(c, "ink", tube, sgn, cloth, end, {.seam = false});
        // cuisse: flared at the top, ridged down the front, slimmer on the inside of the thigh
        const double c0 = leg.m("hip", 0.075);
        const double c1 = leg.m("knee", -0.055);
        const auto cuisse = [=](double k, double th) { return (LAYER.bottom + 0.01 + 0.012 * (1 - k) * (1 - k)) * (1 - 0.45 * near(th, inner, 1.3)) + 0.006 * pow(near(th, 90 * DEG, 0.45), 1.6); };
        c.loft("main", tube, {.from = c0, .to = c1, .rows = 30, .cols = 32, .offset = cuisse, .lipStart = 0.008, .lipEnd = 0.008});
        // it only wraps the front and outside: straps close it behind
        band(c, "trim", tube, c0, c0 + 0.014 / L, 0, 0, {.offset = [=](double k, double th) { return cuisse(0.03, th) + 0.0008 + 0.002 * swell(k); }});
        band(c, "trim", tube, c1 - 0.014 / L, c1, 0, 0, {.offset = [=](double k, double th) { return cuisse(0.97, th) + 0.0008 + 0.002 * swell(k); }});
        for (const double f : {0.3, 0.68}) {
          const double tt = c0 + (c1 - c0) * f;
          band(c, "strap", tube, tt - 0.009 / L, tt + 0.009 / L, 0, 0, {.cols = 6, .theta = V2{200 * DEG, 340 * DEG}, .offset = [=](double k, double th) { return cuisse(f, th) + 0.0012 + 0.0018 * face(k, 0.3); }});
          rivets(c, "trim", tube, tt, {outer(sgn) - sgn * 0.5}, cuisse(f, outer(sgn)) + 0.002, 0.0045);
        }
        // greave with a sharp ridge down the shin, flared over the knee and the ankle
        const double g0 = leg.m("knee", 0.05);
        const double g1 = leg.m("ankle", -0.04);
        const auto greave = [](double k, double th) { return LAYER.boot + 0.005 + 0.008 * pow(near(th, 90 * DEG, 0.5), 1.6) + 0.006 * pow(1 - k, 3) + 0.004 * pow(k, 4); };
        c.loft("main", tube, {.from = g0, .to = g1, .rows = 30, .cols = 32, .offset = greave, .lipStart = 0.008, .lipEnd = 0.008});
        band(c, "trim", tube, g0, g0 + 0.014 / L, 0, 0, {.offset = [=](double k, double th) { return greave(0.03, th) + 0.0008 + 0.002 * swell(k); }});
        band(c, "trim", tube, g1 - 0.03 / L, g1, 0, 0, {.offset = [=](double k, double th) { return greave(0.95, th) + 0.0008 + 0.003 * swell(k); }});
        const double gm = (g0 + g1) / 2;
        band(c, "strap", tube, gm - 0.009 / L, gm + 0.009 / L, 0, 0, {.cols = 6, .theta = V2{200 * DEG, 340 * DEG}, .offset = [=](double k, double th) { return greave(0.5, th) + 0.0012 + 0.0018 * face(k, 0.3); }});
        // poleyn: a pointed cop over the kneecap that stays put as the knee bends, a lame above and below, a wing on the outside
        const double kt = leg.m("knee");
        const Skin ks = skinAt(tube, kt);
        Vec3 p, n;
        tube.surf(kt, 90 * DEG, p, n);
        const double r = 0.052 * pow(c.rig.params.legs, 0.6);
        const auto out = [&](double off) -> Vec3 { return p.clone().addScaledVector(n, off); };
        for (const double dy : {0.04, -0.04}) ball(c.m("main"), facing(out(-0.016) + Vec3(0, dy, 0), n, {r * 0.95, r * 0.6, r * 0.6}), ks, {.rows = 5, .cols = 10});
        ball(c.m("main"), facing(out(-0.012), n, {r, r * 1.05, r * 0.72}), ks, {.rows = 7, .cols = 12, .warp = [](Vec3& q) { q.z += 0.4 * max(0, q.z) * max(0, 1 - 2.2 * hyp(q.x, q.y)); }});
        ball(c.m("trim"), facing(out(r * 0.66), n, {r * 0.2, r * 0.2, r * 0.16}), ks, {.rows = 4, .cols = 8});
        tube.surf(kt, outer(sgn), p, n);
        ball(c.m("main"), facing(out(0.012), n, {r * 0.7, r * 0.95, r * 0.16}), ks, {.rows = 5, .cols = 10});
        ball(c.m("trim"), facing(out(0.021), n, {r * 0.14, r * 0.14, r * 0.1}), ks, {.rows = 3, .cols = 6});
      });
    },
    .covers = [](Ctx& c) { return trousers(c, c.t.torso.m("belt", 0.035), c.t.legL.m("ankle", -0.03)); },
  });
}

}  // namespace

}  // namespace fx::parts

namespace fx { void bring_parts_bottoms() { parts::bring(); } }
