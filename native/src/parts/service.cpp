#include "service.h"

#include "../core/math.h"
#include "../core/prims.h"
#include "back.h"
#include "bottoms.h"
#include "capes.h"
#include "gear.h"
#include "hair.h"
#include "hats.h"
#include "modern.h"
#include "pockets.h"
#include "worlds.h"

/**
 * The uniformed services of now: the shirt of a constable, a guard or an ambulance crew, a stab vest over it, a
 * soldier's field jacket, and a firefighter's turnout coat, trousers and helmet. Generic, with no force's marks:
 * a badge is a plain shield, a band a plain colour.
 */
namespace fx::parts {

using tops::Fit;
namespace H = hats;

namespace {
/** A star's first point is turned to stand straight up. */
constexpr double STAR_TURN = -18 * DEG;

constexpr double SIDE = 90 * DEG;
constexpr Vec3 Y(0, 1, 0);

/** The gap of what lies on a garment of this fit, `more` over it: for a piece of its own, and for a line along it. */
Off along(const Fit& fit, double more = 0) { return [=](double, double th, double tt) { return fit(th, tt) + more; }; }
Over over(const Fit& fit, double more = 0) { return [=](double th, double tt) { return fit(th, tt) + more; }; }
}  // namespace

void flapPocket(Ctx& c, const FlapPocket& ch, double t0, double t1, double th, double w, const Fit& fit, double flap) {
  const double L = c.t.torso.length, f0 = lerp(t1, t0, flap);
  patch(c, ch.bag, "torso", t0, t1, th - w, th + w, along(fit), 0.003, 4);
  patch(c, ch.bag, "torso", f0, t1 + 0.004 / L, th - w - 0.012, th + w + 0.012, along(fit, 0.0028), 0.002, 3);
  piping(c, ch.ink, "torso", [&](double f) { return V2{f0 - (0.008 * sin(PI * f)) / L, th - w + 2 * w * f}; }, over(fit, 0.0052), 0.0011, 6, 4);
  if (!ch.button.empty()) button(c, ch.button, f0 + 0.012 / L, th, fit(th, f0) + 0.0055, 0.005);
}

void epaulettes(Ctx& c, const Str& channel, const Str& buttons, const Fit& fit) {
  const Tube& t = c.t.torso;
  const double t0 = t.m("shoulder", -0.03), t1 = t.m("neckBase", -0.026);
  for (const double s : {1, -1}) {
    const double th = FRONT + s * SIDE;
    patch(c, channel, "torso", t0, t1, th - 0.24, th + 0.24, along(fit), 0.0032, 4);
    button(c, buttons, lerp(t0, t1, 0.82), th, fit(th, t1) + 0.0042, 0.0048);
  }
}

namespace {

/** What a top hides, from its hem to its collar and down the arms. */
List<Cover> topCovers(Ctx& c, double hem, double sleeve) {
  List<Cover> l{torsoCover(c, hem, c.t.torso.m("collar", -0.02))};
  for (const Cover& arm : armCover(sleeve)) l.push_back(arm);
  return l;
}

/** A band of bright cloth with a silver stripe along its middle, round a tube. */
void reflective(Ctx& c, const AnyTube& tube, double t0, double t1, double base) {
  band(c, "bands", tube, t0, t1, base, 0.0022);
  band(c, "stripe", tube, lerp(t0, t1, 0.34), lerp(t0, t1, 0.66), base + 0.0016, 0.0014);
}

// The same cuts in printed cloth: what a part is made of is its channel's kind, so these are parts of their own.
// (filed for itself: the cloth has its own time, whatever the cut's)
PartDef cut(const Str& slot, const Str& of, const Str& at) {
  PartDef def = *getPart(slot, of);
  def.themes = std::nullopt;
  def.filed = filed(at);
  return def;
}

struct Cloth { Str slot, of, at, id, label, about; };

void inCamo(const Cloth& o, const Str& color, const Str& pocket) {
  PartDef def = cut(o.slot, o.of, o.at);
  def.id = o.id;
  def.label = o.label;
  def.about = o.about;
  def.channels["main"].color = color;
  def.channels["main"].kind = "camo";
  def.channels["pocket"].color = pocket;
  registerPart(std::move(def));
}

// and in hooped cloth, by the kind alone
void inStripes(const Cloth& o) {
  PartDef def = cut(o.slot, o.of, o.at);
  def.id = o.id;
  def.label = o.label;
  def.about = o.about;
  for (auto& [name, ch] : def.channels) {
    if (name == "main") ch = {.label = "Striped cloth", .color = "#e2ddcf", .kind = "stripe", .opacity = ch.opacity, .ink = ch.ink};
    else if (name == "trim") ch = {.label = "Neck, cuffs & hem", .color = "#cfc9b8", .kind = "cloth", .opacity = ch.opacity, .ink = ch.ink};
    else if (name == "band") ch.color = "#cfc9b8";
  }
  registerPart(std::move(def));
}

void bring() {
  registerPart({
    .id = "dutyshirt",
    .slot = "top",
    .filed = filed("modern scifi"),
    .label = "Duty shirt",
    .about = "A short-sleeved uniform shirt with shoulder straps, two flapped breast pockets, a plain shield on the left one and a name strip on the right: a constable, a guard at a door, an ambulance crew, by its colour.",
    .walks = {"guard", "labourer", "traveller"},
    .keeps = BREAST_POCKETS,
    .tags = {"ease", "halfsleeves"},
    .channels = {{"main", {.label = "Fabric", .color = "#a9c1dc"}}, {"trim", {.label = "Collar, straps & flaps", .color = "#9ab3cf"}}, {"badge", {.label = "Shield", .color = "#c9ccd0", .kind = "metal"}}, {"strip", {.label = "Name strip", .color = "#1f2a44"}}, {"buttons", {.label = "Buttons", .color = "#3a465a", .kind = "plastic"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top;
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const Line neck = [&t](double th) { return t.m("neckBase", -0.014 - 0.03 * near(th, FRONT, 0.45)); };
      const double hem = t.m("hips", 0.03);
      c.loft("main", "torso", {.from = hem, .to = neck, .rows = 30, .offset = along(fit), .lipStart = 0.007, .lipEnd = 0.006});
      const double p0 = hem + 0.004 / L, p1 = neck(FRONT) - 0.004 / L;
      ridge(c, "trim", "torso", p0, p1, FRONT, 0.07, along(fit), 0.0034, 60);
      buttonRow(c, "buttons", lerp(p0, p1, 0.1), lerp(p0, p1, 0.95), 6, FRONT, over(fit, 0.0036), 0.0062);
      turnCollar(c, "trim", O, {.gap = 0.12, .leaf = 0.03, .point = 0.04, .roll = 0.011});
      epaulettes(c, "trim", "buttons", fit);
      for (const double s : {1, -1}) {
        const double th = FRONT + s * 0.52, k0 = t.m("chest", -0.07), k1 = t.m("chest", 0.025);
        flapPocket(c, {.bag = "main", .ink = "ink", .button = "buttons"}, k0, k1, th, 0.33, fit);
        breastPocket(c, k1, th, fit(th, k1));
        // the shield over the wearer's left pocket, the name over the right
        if (s < 0 && !c.torn()) button(c, "badge", k1 + 0.04 / L, th, fit(th, k1) + 0.003, 0.016);
        if (s > 0) patch(c, "strip", "torso", k1 + 0.018 / L, k1 + 0.042 / L, th - 0.3, th + 0.3, along(fit), 0.0018, 3);
      }
      bodyLines(c, "ink", fit, t.m("hips", 0.05), {.front = 0.07});
      const double yoke = t.m("shoulder", -0.05);
      strokes(c, "ink", "torso", fit, {{yoke, yoke, BACK - 1.05, BACK + 1.05}}, {.width = 0.002, .taper = false, .n = 12});
      // a crease pressed down each side of the back
      strokes(c, "ink", "torso", fit, {{yoke, hem + 0.04 / L, BACK - 0.5, BACK - 0.42}, {yoke, hem + 0.04 / L, BACK + 0.5, BACK + 0.42}}, {.width = 0.0012, .taper = false, .n = 10});
      const double end = c.t.armL.m("bicep", 0.035);
      const Fit sl = fitted(c, O - 0.001, {.tight = 0.002, .slack = 0.003});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      if (!c.ragged()) cuffs(c, "trim", end, sl(0, end) + 0.0006, 0.026, 0.0026);
    },
    .covers = [](Ctx& c) { return topCovers(c, c.t.torso.m("hips", 0.03), c.t.armL.m("bicep", 0.035)); },
  });

  registerPart({
    .id = "fieldjacket",
    .slot = "top",
    .filed = filed("modern scifi wasteland"),
    .label = "Field jacket",
    .about = "A soldier's field jacket: four flapped bellows pockets, shoulder straps, a covered front, a drawcord at the waist and tabbed cuffs. A conscript, a veteran in his old one, a hunter.",
    .walks = {"guard", "labourer", "traveller", "rogue"},
    .keeps = BREAST_POCKETS,
    .tags = {"outer", "ease", "thicksleeves"},
    .channels = {{"main", {.label = "Cloth", .color = "#5b634a"}}, {"pocket", {.label = "Pockets & straps", .color = "#525a42"}}, {"buttons", {.label = "Buttons", .color = "#343829", .kind = "plastic"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.001;
      const Ease ease = torsoEase(c);
      const double hem = t.m("hips", -0.012);
      const double waist = t.m("belt", 0.045);
      // drawn in a little by the cord at the waist
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt) - 0.0025 * exp(-pow(((tt - waist) * L) / 0.03, 2)); };
      const Line neck = [&t](double th) { return t.m("neckBase", -0.008 - 0.022 * near(th, FRONT, 0.42)); };
      c.loft("main", "torso", {.from = hem, .to = neck, .rows = 34, .offset = along(fit), .lipStart = 0.008, .lipEnd = 0.006});
      // the fly over the buttons, the cord's channel, and the cord's ends hanging at the front
      ridge(c, "main", "torso", hem + 0.004 / L, neck(FRONT) - 0.006 / L, FRONT, 0.085, along(fit), 0.003, 60);
      rings(c, "ink", "torso", {waist - 0.011 / L, waist + 0.011 / L}, over(fit, 0.0004), 0.0012);
      if (!c.ragged()) for (const double s : {1, -1}) strokes(c, "pocket", "torso", over(fit, 0.0036), {{waist - 0.012 / L, waist - 0.075 / L, FRONT + s * 0.13, FRONT + s * 0.16}}, {.width = 0.0022, .taper = false, .n = 6});
      turnCollar(c, "main", O + 0.001, {.gap = 0.1, .leaf = 0.034, .point = 0.03, .roll = 0.012});
      epaulettes(c, "pocket", "buttons", fit);
      for (const double s : {1, -1}) {
        const double th = FRONT + s * 0.52, k0 = t.m("chest", -0.06), k1 = t.m("chest", 0.025);
        flapPocket(c, {.bag = "pocket", .ink = "ink", .button = "buttons"}, k0 - 0.02 / L, k1, th, 0.34, fit);
        breastPocket(c, k1, th, fit(th, k1));
        // the lower ones are bigger, and one flap is gone from a jacket that is torn
        if (!(c.torn() && s < 0)) flapPocket(c, {.bag = "pocket", .ink = "ink", .button = "buttons"}, hem + 0.012 / L, t.m("belt", 0.02), FRONT + s * 0.66, 0.42, fit, 0.26);
      }
      bodyLines(c, "ink", fit, t.m("hips", 0.03), {.front = 0.0});
      const double yoke = t.m("shoulder", -0.055);
      strokes(c, "ink", "torso", fit, {{yoke, yoke, BACK - 1.05, BACK + 1.05}}, {.width = 0.002, .taper = false, .n = 12});
      const double end = arm.m("wrist", -0.014);
      const Fit sl = fitted(c, O - 0.003, {.tight = 0.003, .slack = 0.006, .folds = 0.004});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        if (!c.ragged()) band(c, "pocket", tube, end - 0.04 / AL, end + 0.003 / AL, sl(0, end) + 0.0002, 0.0036);
        // a patch on the elbow
        patch(c, "pocket", tube, arm.m("elbow", -0.05), arm.m("elbow", 0.06), 270 * DEG - 0.8, 270 * DEG + 0.8, along(sl), 0.0026, 5);
      });
    },
    .covers = [](Ctx& c) { return topCovers(c, c.t.torso.m("hips", 0.01), c.t.armL.m("wrist", -0.014)); },
  });

  registerPart({
    .id = "turnout",
    .slot = "top",
    .filed = filed("modern scifi"),
    .label = "Turnout coat",
    .about = "A firefighter's turnout coat: heavy quilted cloth with a storm flap closed by clasps, a high collar, a radio pocket, and bright bands with a silver stripe round the chest, the hem and the sleeves.",
    .walks = {"labourer", "guard"},
    .tags = {"outer", "padded", "ease", "thicksleeves"},
    .channels = {{"main", {.label = "Shell", .color = "#3b3a36"}}, {"bands", {.label = "Bands", .color = "#d9de3c"}}, {"stripe", {.label = "Stripe", .color = "#c9ccd0", .kind = "metal"}}, {"clasps", {.label = "Clasps", .color = "#8d9499", .kind = "metal"}}, {"trim", {.label = "Collar lining & pocket", .color = "#2b2a27"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer + 0.004;
      const Ease ease = torsoEase(c);
      const double hem = t.m("hips", -0.02);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const Line neck = [&t](double th) { return t.m("neckBase", 0.002 - 0.012 * near(th, FRONT, 0.5)); };
      c.loft("main", "torso", {.from = hem, .to = neck, .rows = 34, .offset = along(fit), .lipStart = 0.01, .lipEnd = 0.006});
      // the storm flap, lapped to the wearer's right, with four clasps down it
      const double top = neck(FRONT) - 0.004 / L;
      ridge(c, "main", "torso", hem + 0.004 / L, top, FRONT + 0.06, 0.13, along(fit), 0.0042, 60);
      strokes(c, "ink", "torso", over(fit, 0.0042), {{hem + 0.01 / L, top, FRONT + 0.2, FRONT + 0.2}}, {.width = 0.0014, .taper = false, .n = 30});
      for (int i = 0; i < 4; i++) {
        if (c.torn() && i == 1) continue;
        const double tt = lerp(t.m("belt", 0.0), t.m("chest", 0.06), i / 3.0);
        patch(c, "clasps", "torso", tt - 0.009 / L, tt + 0.009 / L, FRONT + 0.1, FRONT + 0.3, along(fit, 0.0046), 0.0022, 3);
      }
      // a high collar, padded, its lining showing where it stands open
      const auto root = [=](double th) { return neck(th) - 0.012 / L; };
      c.loft("main", "torso", {.from = root, .to = t.m("neckBase", 0.055), .steps = 6, .theta = V2{FRONT + 0.12, FRONT + TAU - 0.12}, .offset = [=](double k) { return O - 0.006 + 0.009 * pow(sin(PI * min(1, k * 1.05)), 0.6); }, .lipEnd = 0.008});
      c.loft("trim", "torso", {.from = root, .to = t.m("neckBase", 0.048), .steps = 3, .offset = [=](double k) { return O - 0.009 - 0.002 * k; }});
      reflective(c, "torso", hem + 0.03 / L, hem + 0.085 / L, O + 0.0015);
      const double chest = t.m("chest", -0.03);
      const LoftOpts round{.theta = V2{FRONT + 0.34, FRONT + TAU - 0.22}};
      band(c, "bands", "torso", chest, chest + 0.055 / L, O + 0.0015, 0.0022, round);
      band(c, "stripe", "torso", chest + 0.019 / L, chest + 0.036 / L, O + 0.0031, 0.0014, round);
      // a radio pocket high on the wearer's right
      patch(c, "trim", "torso", t.m("chest", 0.04), t.m("chest", 0.115), FRONT + 0.42, FRONT + 0.7, along(fit), 0.008, 4);
      const double end = arm.m("wrist", -0.012);
      const Fit sl = [=](double, double tt) { return O - 0.004 + 0.003 * smoothstep(0.02, 0.12, tt); };
      fittedSleeves(c, "main", end, sl, {.neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        reflective(c, tube, end - 0.1 / AL, end - 0.05 / AL, sl(0, end) + 0.0012);
        reflective(c, tube, arm.m("bicep", 0.0), arm.m("bicep", 0.05), sl(0, arm.m("bicep")) + 0.0012);
        if (!c.ragged()) band(c, "trim", tube, end - 0.02 / AL, end + 0.004 / AL, sl(0, end) - 0.002, 0.004);
      });
    },
    .covers = [](Ctx& c) { return topCovers(c, c.t.torso.m("hips", 0.01), c.t.armL.m("wrist", -0.012)); },
  });

  registerPart({
    .id = "turnouttrousers",
    .slot = "bottom",
    .filed = filed("modern scifi"),
    .label = "Turnout trousers",
    .about = "A firefighter's overtrousers: heavy and roomy, with padded knees and a bright band with a silver stripe above each ankle, cut to go over the boots.",
    .walks = {"labourer", "guard"},
    .keeps = SEAT_POCKETS,
    .tags = {"bulky"},
    .channels = {{"main", {.label = "Shell", .color = "#3b3a36"}}, {"bands", {.label = "Bands", .color = "#d9de3c"}}, {"stripe", {.label = "Stripe", .color = "#c9ccd0", .kind = "metal"}}, {"pad", {.label = "Knee pads", .color = "#2b2a27", .kind = "leather"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double LL = leg.length;
      const double top = c.t.torso.m("belt", 0.04);
      const Off seatOff = [=](double, double, double t) { return LAYER.bottom + 0.003 + 0.006 * (1 - smoothstep(0.3, 0.62, t / top)); };
      c.loft("main", "torso", {.from = 0, .to = top, .rows = 60, .offset = seatOff, .lipEnd = 0.006});
      tailoring(c, "main", top, seatOff, {.loops = false, .front = false, .ink = "ink"});
      const double end = leg.m("ankle", -0.03), knee = leg.m("knee", 0.01);
      const Ease fold = creases(leg, knee, BACK, 0.005);
      // straight and wide all the way down
      const auto loose = [=](double k, double th, double t, double sgn) { return LAYER.bottom + 0.006 + 0.005 * smoothstep(0, 0.25, k) * (1 - 0.5 * near(th, outer(-sgn), 1.2)) + (t > 0 ? fold(th, t) : 0); };
      trouserLegs(c, "main", end, loose, 0.008, finer(leg, knee, 26, 0.14));
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const Fit fit = [=](double th, double t) { return loose(t / end, th, t, sgn); };
        legLines(c, "ink", tube, sgn, fit, end, {.stack = true});
        if (!(c.torn() && sgn > 0)) patch(c, "pad", tube, leg.m("knee", -0.075), leg.m("knee", 0.09), 90 * DEG - 1.0, 90 * DEG + 1.0, along(fit, 0.0005), 0.005, 7);
        const double b0 = end - 0.13 / LL, b1 = end - 0.075 / LL;
        band(c, "bands", tube, b0, b1, 0, 0, {.offset = [=](double k, double th, double t) { return fit(th, t) + 0.0006 + 0.002 * pow(sin(PI * k), 0.4); }});
        band(c, "stripe", tube, lerp(b0, b1, 0.34), lerp(b0, b1, 0.66), 0, 0, {.offset = [=](double k, double th, double t) { return fit(th, t) + 0.0024 + 0.0012 * pow(sin(PI * k), 0.4); }});
      });
    },
    .covers = [](Ctx& c) {
      List<Cover> l{seatCover(c, c.t.torso.m("belt", 0.04))};
      for (const Cover& leg : legCover(c.t.legL.m("ankle", -0.05))) l.push_back(leg);
      return l;
    },
  });

  registerPart({
    .id = "firehelmet",
    .slot = "hat",
    .filed = filed("modern scifi"),
    .label = "Fire helmet",
    .about = "A firefighter's helmet: a deep shell with a comb over the crown, a brim that runs out long over the neck, a plain shield on its front and a cloth flap down to the collar.",
    .walks = {"labourer", "guard"},
    .channels = {{"main", {.label = "Shell", .color = "#c9a227", .kind = "plastic"}}, {"badge", {.label = "Front shield", .color = "#b3372b", .kind = "leather"}}, {"flap", {.label = "Neck flap", .color = "#3b3a36"}}, {"band", {.label = "Harness", .color = "#26272b"}}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double t0 = lineOf(c) - 0.03;
      const double GAP = H::gapOf(c, t0) + 0.009 * hs;
      dome(c, "main", t0, GAP, {}, 36, 16);
      // the comb: a ridge from the front over the crown to the back, highest on top
      sweep(c.m("main"), overTop(c, t0 + 0.05, t0 + 0.03, GAP + 0.002, 18), [&](double f) { return Girth(0.011 * hs, (0.006 + 0.012 * sin(PI * f)) * hs); }, hd, {.cols = 6, .caps = true, .up = H::X});
      // a short brim in front and at the sides that grows long and dips over the neck
      brim(c, bandFrame(c, t0, GAP, {.tilt = -3}), {
        .channel = "main",
        .r1 = 1.12,
        .y = [](double r) { return -0.003 - 0.06 * (r - 1); },
        .n = 4,
        .warp = [&](Vec3& p, double a) {
          const double r = hyp(p.x, p.z), back = pow(max(0, -sin(a)), 1.6);
          const double rr = r + max(0, r - 0.985) * 3.4 * back;
          p.x = cos(a) * rr;
          p.z = sin(a) * rr;
          p.y -= max(0, r - 0.985) * 0.9 * back * hs;
        },
        .sweat = "band",
      });
      if (!c.torn()) hoop(c, "badge", t0 + 0.035, t0 + 0.2, GAP + 0.003, 0.004, 6, V2{FRONT - 0.3, FRONT + 0.3});
      if (!c.ragged()) hoop(c, "flap", t0 - 0.3, t0 + 0.005, GAP - 0.004 * hs, 0.003, 18, V2{BACK - 1.25, BACK + 1.25});
    },
  });

  registerPart({
    .id = "riothelmet",
    .slot = "hat",
    .filed = filed("modern scifi"),
    .label = "Riot helmet",
    .about = "A public-order helmet: a deep round shell with a thick rim and a flat rib over the crown, a clear visor on two pivots that comes down past the chin, and a padded guard over the nape of the neck.",
    .walks = {"guard"},
    .channels = {{"main", {.label = "Shell", .color = "#20242c", .kind = "plastic"}}, {"visor", {.label = "Visor", .color = "#bfd6e0", .kind = "glass", .opacity = 0.3}}, {"flap", {.label = "Nape guard", .color = "#15181d"}}, {"metal", {.label = "Pivots", .color = "#8d9499", .kind = "metal"}}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double t0 = lineOf(c) - 0.05;
      const double GAP = H::gapOf(c, t0) + 0.011 * hs;
      dome(c, "main", t0, GAP, {}, 36, 16);
      hoop(c, "main", t0 - 0.012, t0 + 0.03, GAP + 0.002, 0.005, 36);
      sweep(c.m("main"), overTop(c, t0 + 0.07, t0 + 0.07, GAP + 0.001, 14), Girth(0.02 * hs, 0.005 * hs), hd, {.cols = 6, .caps = true, .up = H::X});
      if (!c.ragged()) hoop(c, "flap", t0 - 0.3, t0 + 0.005, GAP - 0.004 * hs, 0.006, 18, V2{BACK - 1.3, BACK + 1.3});
      // the visor: round the face from pivot to pivot, standing well off the nose, down past the chin (gone from a torn helmet)
      const double span = 82, near0 = GAP + 0.005 * hs;
      if (!c.torn()) c.loft("visor", "head", {
        .from = [=](double th) { return 0.04 + 0.3 * pow(smoothstep(50, span, fromFront(th)), 1.5); },
        .to = t0 + 0.024,
        .cols = 40,
        .steps = 9,
        .theta = V2{FRONT - span * DEG, FRONT + span * DEG},
        .offset = [=](double, double th) { return lerp(near0, max(near0, 0.062 * hs), pow(cos((min(fromFront(th), span) / span) * 90 * DEG), 0.7)); },
      });
      rivets(c, "metal", "head", t0 + 0.012, {FRONT - span * DEG, FRONT + span * DEG}, GAP + 0.008 * hs, 0.01 * hs);
    },
  });

  registerPart({
    .id = "stabvest",
    .slot = "harness",
    .filed = filed("modern scifi"),
    .label = "Stab vest",
    .about = "A covert-thin protective vest worn over the shirt: a front and a back panel on wide shoulder straps, closed at the sides, with a radio pouch on the chest, a pouch at the belly and a blank strip for a name.",
    .walks = {"guard"},
    .channels = {{"main", {.label = "Cover", .color = "#1f232b"}}, {"pouch", {.label = "Pouches", .color = "#2a2f39"}}, {"strap", {.label = "Side straps", .color = "#15181d"}}, {"patch", {.label = "Name strip", .color = "#d9dde2", .kind = "felt"}}, {"buckle", {.label = "Fastenings", .color = "#0f1114", .kind = "plastic"}}},
    .build = [](Ctx& c) {
      const auto& d = c.d;
      const Tube& t = c.t.torso;
      const Ease ease = topEase(c);
      const double G = topGap(c) + (c.has("cape") ? 0.014 : 0.003);
      const double t0 = t.tOf(d.chestY - 0.2), t1 = t.tOf(d.shoulderY - 0.05);
      const auto off = [=](double k, double th, double tt) { return G + 0.006 + ease(th, tt) + 0.002 * sin(PI * k); };
      c.loft("main", "torso", {.from = t0, .to = t1, .cols = 18, .steps = 12, .theta = V2{FRONT - 0.95, FRONT + 0.95}, .offset = off, .lipStart = 0.007, .lipEnd = 0.007});
      c.loft("main", "torso", {.from = t0, .to = t1 + 0.012 / t.length, .cols = 18, .steps = 12, .theta = V2{BACK - 1.0, BACK + 1.0}, .offset = off, .lipStart = 0.007, .lipEnd = 0.007});
      // two straps close each side
      const Over close = [=](double th, double tt) { return G + 0.004 + ease(th, tt); };
      const List<double> straps{lerp(t0, t1, 0.16), lerp(t0, t1, 0.42)};
      rings(c, "strap", "torso", straps, close, 0.016, FRONT + 0.9, BACK - 0.95);
      rings(c, "strap", "torso", straps, close, 0.016, BACK + 0.95, FRONT + TAU - 0.9);
      const List<V2> keys{{-70, -0.06}, {-60, -0.024}, {-46, 0.008}, {-22, 0.048}, {22, 0.05}, {50, 0.006}, {60, -0.024}, {64, -0.06}};
      const auto sk = torsoSkin(c);
      for (const double sgn : {1, -1}) ribbon(c.m("main"), modern::overShoulder(c, sgn, keys, G + 0.003), 0.03, 0.005, sk);
      // a radio pouch high on the wearer's left, a wide pouch at the belly (gone from a torn one), the name strip on the right
      const Pt a = onTorso(c, FRONT + 0.5, d.chestY + 0.03, G + 0.009);
      pouch(c, "pouch", "pouch", "buckle", a, Y, 0.05, 0.1, 0.03, sk(a.p));
      if (!c.torn()) {
        const Pt b = onTorso(c, FRONT - 0.25, d.chestY - 0.12, G + 0.009);
        pouch(c, "pouch", "pouch", "buckle", b, Y, 0.1, 0.075, 0.024, sk(b.p));
      }
      if (!c.ragged()) c.loft("patch", "torso", {.from = t.tOf(d.chestY + 0.035), .to = t.tOf(d.chestY + 0.062), .cols = 6, .steps = 2, .theta = V2{FRONT - 0.62, FRONT - 0.2}, .offset = [=](double, double th, double tt) { return off(0.5, th, tt) + 0.0014; }});
      for (const double s : {1, -1}) {
        const Pt q = onTorso(c, FRONT + s * 0.98, d.chestY - 0.1, G + 0.006);
        plate(c.m("buckle"), q, Y, 0.024, 0.034, 0.004, sk(q.p));
      }
    },
  });

  registerPart({
    .id = "starbadge",
    .slot = "harness",
    .filed = filed("steam machine frontier | modern wasteland"),
    .label = "Star badge",
    .about = "A tin star pinned on the left of the chest: five points with a ball on each, a raised boss in the middle. A sheriff, a marshal, a deputy sworn in that morning; whoever the town has decided the law is. A torn one has lost two of its balls.",
    .walks = {"guard"},
    .channels = {{"main", {.label = "Star", .color = "#c9ccd0", .kind = "metal"}}, {"trim", {.label = "Boss & balls", .color = "#8d9298", .kind = "metal"}}},
    .build = [](Ctx& c) {
      const Pt a = onTorso(c, FRONT - 0.42, c.d.chestY + 0.07, topGap(c) + 0.002);
      const Skin on = torsoSkin(c)(a.p);
      const Mat4 M = hair::stand(a.p, a.n, {1, 1, 1}, Y).multiply(Mat4().makeRotationY(STAR_TURN));
      const double R = 0.034;
      lathe(c.m("main"), {{0, 0}, {R, 0}, {R, 0.003}, {R * 0.5, 0.0065}, {0, 0.0065}}, M, on, {.cols = 10, .warp = [](Vec3& q, double ang) {
        if (static_cast<int>(round((ang / TAU) * 10)) % 2 == 0) return;
        q.x *= 0.45;
        q.z *= 0.45;
      }});
      lathe(c.m("trim"), {{0.011, 0.005}, {0.011, 0.008}, {0.006, 0.0095}, {0, 0.0095}}, M, on, {.cols = 10});
      for (int i = 0; i < 5; i++) {
        if (c.torn() && (i == 1 || i == 3)) continue;
        const double ang = (i / 5.0) * TAU;
        ball(c.m("trim"), M.clone().multiply(Mat4().makeTranslation(cos(ang) * R, 0.003, sin(ang) * R)).scale(Vec3(0.0052, 0.0045, 0.0052)), on, {.rows = 4, .cols = 6});
      }
    },
  });

  registerPart({
    .id = "medals",
    .slot = "harness",
    .filed = filed("steam-modern scifi"),
    .label = "Medals",
    .about = "A row of three medals on the left of the chest: a bar, three short ribbons and a disc under each. An old soldier on parade day, a general, a veteran at the door of the hall. A torn row has lost one.",
    .walks = {"guard", "gentry"},
    .channels = {{"ribbon", {.label = "Ribbons", .color = "#a8322e", .kind = "cloth"}}, {"stripe", {.label = "Stripes & middle ribbon", .color = "#2f4f8a", .kind = "cloth"}}, {"metal", {.label = "Bar & medals", .color = "#d0a94a", .kind = "metal"}}},
    .build = [](Ctx& c) {
      const Pt a = onTorso(c, FRONT - 0.42, c.d.chestY + 0.09, topGap(c) + 0.002);
      const Skin on = torsoSkin(c)(a.p);
      const Mat4 F = frame(a, Y);
      const auto put = [&](double x, double y, double z) -> Mat4 { return F.clone().multiply(Mat4().makeTranslation(x, y, z)); };
      box(c.m("metal"), put(0, 0, 0.002), {0.078, 0.007, 0.004}, on);
      for (int i = -1; i <= 1; i++) {
        if (c.torn() && i == 1) continue;
        const double x = i * 0.025;
        box(c.m(i ? "ribbon" : "stripe"), put(x, -0.02, 0.0018), {0.02, 0.034, 0.003}, on);
        box(c.m(i ? "stripe" : "ribbon"), put(x, -0.02, 0.0022), {0.005, 0.034, 0.003}, on);
        // the disc hangs flat under its ribbon, a boss raised on it
        const Mat4 disc = put(x, -0.048, 0.001).multiply(Mat4().makeRotationX(90 * DEG));
        lathe(c.m("metal"), {{0, 0}, {0.0125, 0}, {0.0125, 0.003}, {0.008, 0.0045}, {0, 0.0045}}, disc, on, {.cols = i ? 12 : 8});
      }
    },
  });

  inStripes({"top", "longsleeve", "modern", "stripedshirt", "Striped shirt", "A plain pull-on shirt with long sleeves in cloth hooped light and dark, a hand's width from band to band: a convict's issue, a bather's costume of a hundred years ago, a sailor ashore, a burglar in a drawing."});
  inStripes({"bottom", "trousers", "sail-machine europe", "stripedtrousers", "Striped trousers", "The work trousers in the same hooped cloth as the striped shirt: with it a convict's suit; by themselves a pirate's or a clown's."});
  inCamo({"top", "fieldjacket", "modern scifi wasteland", "camojacket", "Camouflage jacket", "The field jacket in cloth printed to break up a shape, three tones of one colour in blotches: green for the woods, sand for the desert, grey for a city. A soldier in the field, a hunter, a militiaman."}, "#6f7550", "#5a6040");
  inCamo({"bottom", "cargo", "modern", "camotrousers", "Camouflage trousers", "The cargo trousers in the same printed cloth as the camouflage jacket: big pockets on the thighs, a web belt. Jungle fatigues with the jacket, half a militia with a vest."}, "#6f7550", "#5a6040");
}

}  // namespace

}  // namespace fx::parts

namespace fx { void bring_parts_service() { parts::bring(); } }
