#include "prehistoric.h"

#include "../config.h"
#include "../core/prims.h"
#include "ancient.h"
#include "boots.h"
#include "bottoms.h"
#include "gear.h"
#include "gloves.h"
#include "hair.h"
#include "hats.h"
#include "historic.h"
#include "lie.h"
#include "tops.h"

/**
 * The stone age: hide scraped and sewn with sinew, fur turned out at the edges, thongs for belts and bindings, bone
 * and tooth for ornament. No cloth, no metal, no straight hem: every edge here is the edge of a skin. The rest of
 * a stone-age figure (loincloth, fur cloak and boots, wraps, a bow) is filed under `prehistoric` as well.
 */
namespace fx::parts {

using hats::gapOf;
using tops::Fit;

namespace {

constexpr Vec3 Y(0, 1, 0);
const ChannelDef HIDE{.label = "Hide", .color = "#9a7650", .kind = "leather"};
const ChannelDef FUR{.label = "Fur", .color = "#5f4a38", .kind = "fur"};
const ChannelDef THONG{.label = "Thongs", .color = "#3f2c1e", .kind = "leather"};
const ChannelDef BONE{.label = "Bone", .color = "#e0d6bd", .kind = "plastic"};
/** The same stuff for something else: `{ ...BONE, label: 'Toggle' }`. */
ChannelDef as(ChannelDef d, const Str& label) { d.label = label; return d; }

/** `[one, ...more, ...last]` */
List<Cover> all(const Cover& one, const List<Cover>& more, const List<Cover>& last = {}) {
  List<Cover> l{one};
  l.insert(l.end(), more.begin(), more.end());
  l.insert(l.end(), last.begin(), last.end());
  return l;
}

/** The edge of a skin: a hem that wanders by angle, more when the thing is ragged. (It is asked for again by what hangs over the skirt, and answers as that is worn.) */
Fn<double(double th)> skinEdge(Ctx& c, double seed, double amp = 0.022) {
  return [c = &c, seed, amp](double th) { return (amp * (c->torn() ? 2.2 : c->ragged() ? 1.5 : 1)) * (noise1(th * 3.1 + seed) - 0.35 + 0.5 * noise1(th * 8 + seed * 2)); };
}

/** A strip of fur along an edge of the torso: thick, uneven, standing off what it is sewn to. */
void furEdge(Ctx& c, const Str& channel, const Line& line, double below, double off, double seed = 0, Opt<V2> theta = {}) {
  const double L = c.t.torso.length;
  c.loft(channel, "torso", {
    .from = [=](double th) { return line(th) - below / L; },
    .to = [=](double th) { return line(th) + 0.006 / L; },
    .cols = theta ? 20 : 44,
    .steps = 4,
    .theta = theta,
    .offset = [=](double k, double th) { return off + (0.007 + 0.006 * noise1(th * 7 + seed)) * sqrt(max(0, sin(PI * k))); },
  });
}

double leggingsEnd(Ctx& c) { return c.t.legL.m("ankle", -0.03); }

const BootSpec& HIDEBOOT() {
  static const BootSpec s{.off = 0.007, .top = 0.16, .shaftOff = [] { return SHAFT + 0.002; }, .throat = 0.024, .sole = 0.006, .margin = 0.003, .crisp = 0.22, .toe = Toe::Round};
  return s;
}

}  // namespace

void sinew(Ctx& c, const Str& ink, const Ease& off, double t0, double t1, double theta, int n) {
  List<Stroke> list;
  for (int i = 0; i < n; i++) {
    const double tt = lerp(t0, t1, (i + 0.5) / n), d = 0.012 / c.t.torso.length;
    list.push_back({tt - d, tt + d, theta - 0.07, theta + 0.07});
  }
  strokes(c, ink, "torso", [&](double th, double tt) { return off(th, tt) + 0.0005; }, list, {.width = 0.0019, .taper = false, .n = 3});
}

namespace {

void bring() {
  registerPart({
    .id = "hidetunic",
    .slot = "top",
    .filed = filed("prehistoric"),
    .label = "One-shoulder hide",
    .about = "A single hide worn over the left shoulder and under the right arm, the fur left on along its top edge, belted with a thong, its lower edge the ragged edge of the skin at mid-thigh: a hunter of the stone age.",
    .walks = {"labourer", "guard", "traveller", "rogue", "townsfolk"},
    .tags = {"skirted", "lowneck"},
    .channels = {{"main", HIDE}, {"fur", FUR}, {"belt", THONG}, {"bone", as(BONE, "Toggle")}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top + 0.0015;
      const Fit fit = [=] { return O; };
      const double waist = t.m("waist", -0.03);
      // a strap of the hide over the left shoulder; on the right the edge runs level under the arm
      const StrapLine strap = strapLine(c, 0.12, 0.05, 0.03, 1, 0.044);
      const double low = t.m("chest", 0.035);
      const StrapLine line = oneStrap(strap, [=] { return low; });
      underBriefs(c, "main");
      bodice(c, "main", waist, line, O);
      furEdge(c, "fur", line.cut->neck, 0.024, O, 3);
      // sewn up the right side
      sinew(c, "ink", fit, waist + 0.03 / L, low - 0.04 / L, PI, 5);
      torsoStrokes(c, "ink", O + 0.0004, {{t.m("waist", 0.07), t.m("waist", 0.03), 1.3, 0.7}, {t.m("waist", 0.11), t.m("waist", 0.085), 1.1, 0.3}});
      bustLines(c, "ink", fit, {.under = false});
      const auto edge = skinEdge(c, 5);
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.27, .offset = O, .flare = 0.05, .pleats = 5, .pleatDepth = 0.01, .hemFn = [=](double th) { return edge(th) - 0.05 * near(th, PI - 0.5, 0.7); }, .cols = 48, .bloom = 0.006});
      skirt(c, "main", shape);
      skirtLines(c, "ink", shape, {FRONT - 0.7, FRONT + 0.5, BACK - 0.4, BACK + 0.8}, {0.3, 0.8});
      girdle(c, "belt", t.m("waist", -0.028), O + 0.002, 0.0046, 0.12);
      rivets(c, "bone", "torso", t.m("waist", -0.028), {FRONT + 0.25}, O + 0.006, 0.007);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("chest", 0.0)), underBriefsCovers(c)); },
  });

  registerPart({
    .id = "hideshirt",
    .slot = "top",
    .filed = filed("prehistoric"),
    .label = "Hide shirt",
    .about = "A pull-over shirt of two hides sewn at the shoulders and sides with sinew, short loose sleeves, a fur collar and a slit neck closed with a bone toggle, belted with a thong: winter wear at the edge of the ice.",
    .walks = {"labourer", "townsfolk", "learned", "gentry", "traveller", "guard", "performer"},
    .tags = {"skirted", "halfsleeves"},
    .channels = {{"main", HIDE}, {"fur", FUR}, {"belt", THONG}, {"bone", as(BONE, "Toggles")}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top + 0.002;
      const Fit fit = [=] { return O; };
      const double waist = t.m("waist", -0.03);
      const Line neck = neckline(c, 0.02);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, O);
      furEdge(c, "fur", neck, 0.026, O, 9);
      strokes(c, "ink", "torso", O + 0.0005, {{neck(FRONT) - 0.03 / L, neck(FRONT) - 0.1 / L, FRONT, FRONT}}, {.width = 0.002, .taper = false});
      rivets(c, "bone", "torso", neck(FRONT) - 0.06 / L, {FRONT + 0.035}, O + 0.003, 0.0062);
      for (const double a : {0.0, PI}) sinew(c, "ink", fit, waist + 0.03 / L, t.m("chest", -0.02), a, 5);
      torsoStrokes(c, "ink", O + 0.0004, {{t.m("waist", 0.07), t.m("waist", 0.03), 1.3, 0.7}, {t.m("chest", 0.06), t.m("chest", 0.02), 1.35, 0.85}});
      torsoStrokes(c, "ink", O + 0.0004, {{t.m("waist", 0.08), t.m("waist", 0.04), 1.3, 0.7}}, {}, BACK);
      bustLines(c, "ink", fit);
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.25, .offset = O, .flare = 0.05, .pleats = 5, .pleatDepth = 0.01, .hemFn = skinEdge(c, 11, 0.018), .cols = 48, .bloom = 0.007});
      skirt(c, "main", shape);
      skirtLines(c, "ink", shape, {FRONT - 0.6, FRONT + 0.7, BACK - 0.5, BACK + 0.6}, {0.3, 0.8});
      const double end = c.t.armL.m("bicep", 0.04);
      const Fit sl = fitted(c, O, {.tight = 0.005, .slack = 0.004});
      fittedSleeves(c, "main", end, sl, {.lip = 0.007, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& arm = c.tube("arm", side);
        const double AL = arm.length;
        c.loft("fur", arm, {.from = end - 0.03 / AL, .to = end + 0.008 / AL, .cols = 16, .steps = 4, .offset = [=](double k, double th) { return sl(th, end) + (0.006 + 0.005 * noise1(th * 6)) * sqrt(max(0, sin(PI * k))); }});
      });
      girdle(c, "belt", t.m("waist", -0.028), O + 0.002, 0.0046, 0.12);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.085)), underBriefsCovers(c), armCover(c.t.armL.m("bicep", 0.04))); },
  });

  registerPart({
    .id = "furwrap",
    .slot = "top",
    .filed = filed("prehistoric"),
    .label = "Fur wrap",
    .about = "A band of fur wound round the chest and tied behind with a thong, one end of the skin hanging at the side: what is worn at the fire when the day is warm.",
    .walks = {"labourer", "townsfolk", "performer", "rogue", "traveller"},
    .frame = "feminine",
    .tags = {"lowneck", "fitted"},
    .channels = {{"main", FUR}, {"hide", as(HIDE, "Hide end")}, {"belt", THONG}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top;
      const auto lo = [&t](double th) { return t.m("chest", -0.075 + 0.012 * noise1(th * 5 + 2)); };
      const Line hi = [&t](double th) { return t.m("chest", 0.05 + 0.012 * noise1(th * 6 + 7) - 0.012 * near(th, BACK, 0.9)); };
      c.loft("main", "torso", {.from = lo, .to = hi, .rows = 12, .cols = 44, .offset = [=](double k, double th) { return O + 0.003 + 0.003 * noise1(th * 9 + k * 5); }, .lipStart = 0.006, .lipEnd = 0.006});
      // the tie at the back, and the end of the skin hanging under the left arm
      const double mid = t.m("chest", -0.01);
      piping(c, "belt", t, [=](double f) { return V2{mid, BACK - 0.5 + f}; }, O + 0.008, 0.003, 8, 4);
      Vec3 p, n;
      t.surf(mid, BACK, p, n);
      ball(c.m("belt"), facing(p.clone().addScaledVector(n, O + 0.012), n, {0.011, 0.012, 0.008}), skinAt(t, mid), {.rows = 4, .cols = 7});
      const double len = c.torn() ? 0.06 : 0.11;
      c.loft("hide", "torso", {.from = [=, &t](double th) { return t.m("chest", -0.075) - (len * (0.6 + 0.4 * noise1(th * 11))) / L; }, .to = t.m("chest", -0.06), .rows = 5, .cols = 8, .theta = V2{-0.3, 0.3}, .offset = O + 0.006});
      bustLines(c, "ink", [=] { return O + 0.0065; }, {.under = false});
    },
    .covers = [](Ctx& c) { return List<Cover>{{.tube = "torso", .from = c.t.torso.m("chest", -0.055), .to = c.t.torso.m("chest", 0.03)}}; },
  });

  registerPart({
    .id = "hideskirt",
    .slot = "bottom",
    .filed = filed("prehistoric"),
    .label = "Hide wrap",
    .about = "A hide wrapped round the hips to the knee and held by a thong, its overlap edged with the fur and its lower edge left as the skin was: anyone of the stone age, at any season.",
    .walks = {"labourer", "townsfolk", "learned", "gentry", "performer", "traveller"},
    .channels = {{"main", HIDE}, {"fur", FUR}, {"belt", THONG}, {"bone", as(BONE, "Toggle")}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Dims& d = c.d;
      const double B = LAYER.bottom + 0.001;
      underBriefs(c, "main");
      const double top = t.m("belt", 0.035);
      const bool slip = c.has("top", "skirted");
      const SkirtOpts shape = ownThigh({.top = t.sOf(top), .hem = d.hipY - d.legU + 0.07, .offset = B, .flare = slip ? 0.04 : 0.1, .pleats = 5, .pleatDepth = slip ? 0.002 : 0.012, .hemFn = skinEdge(c, 21), .rows = 12, .cols = 56, .clear = slip ? 0.006 : 0.02});
      skirt(c, "main", shape);
      band(c, "belt", "torso", top - 0.026, top - 0.006, B, 0.004);
      if (slip) return;
      // the overlap runs down the front of the left thigh, fur out
      const double wrap = FRONT - 0.42;
      skirt(c, "fur", shape.with({.pleats = 0, .theta = V2{wrap - 0.07, wrap + 0.07}, .cols = 3, .range = V2{0.02, 0.97}, .extra = 0.006, .lip = 0}));
      skirtLines(c, "ink", shape, {FRONT + 0.5, BACK - 0.6, BACK + 0.5}, {0.25, 0.8});
      rivets(c, "bone", "torso", top - 0.016, {wrap}, B + 0.006, 0.008);
    },
    .covers = underBriefsCovers,
  });

  registerPart({
    .id = "hideleggings",
    .slot = "bottom",
    .filed = filed("prehistoric | medieval-steam americas"),
    .label = "Bound leggings",
    .about = "Close leggings of soft hide sewn up the outside with sinew and bound from the knee to the ankle with crossed thongs, a fur band at the waist: for the hunt, the cold and the long walk.",
    .walks = {"labourer", "guard", "traveller", "rogue", "townsfolk", "learned", "gentry", "performer"},
    .tags = {"trousers"},
    .channels = {{"main", HIDE}, {"fur", FUR}, {"cord", THONG}, {"ink", INK}},
    .build = [](Ctx& c) {
      const double B = LAYER.bottom + 0.001;
      const Tube& leg = c.t.legL;
      const double L = leg.length;
      const double top = seat(c, "main", B);
      const double end = leggingsEnd(c);
      const double knee = leg.m("knee", 0.01);
      const Fit off = [=, fold = creases(leg, knee, BACK, 0.003)](double th, double t) {
        const double k = clamp(t / end, 0, 1);
        return B + 0.004 * smoothstep(0.04, 0.3, k) * (1 - 0.6 * smoothstep(0.55, 0.75, k)) + (t > 0 ? fold(th, t) : 0);
      };
      trouserLegs(c, "main", end, [=](double, double th, double t) { return off(th, t); }, 0.006, finer(leg, knee, 26, 0.14));
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        ridge(c, "main", tube, leg.m("hip", 0.03), end, outer(sgn), 0.08, [=](double, double th, double t) { return off(th, t); }, 0.0024, 26);
        // thongs crossed down the shin
        const double a = leg.m("knee", 0.07);
        const int n = c.torn() && sgn < 0 ? 2 : 4;
        for (int i = 0; i < n; i++) {
          const double t0 = lerp(a, end - 0.03 / L, i / 4.0), t1 = lerp(a, end - 0.03 / L, (i + 1) / 4.0);
          for (const double s : {1, -1}) piping(c, "cord", tube, [=](double f) { return V2{lerp(t0, t1, f), FRONT + s * lerp(-PI, PI, f)}; }, [=](double th, double t) { return off(th, t) + 0.0006; }, 0.0022, 14, 4);
        }
        legLines(c, "ink", tube, sgn, off, end, {.stack = false});
        joint(c, "ink", tube, leg.m("knee", -0.005), BACK, off, {.count = 2, .reach = 0.03, .arc = 1.1});
      });
      const double L2 = c.t.torso.length;
      c.loft("fur", "torso", {.from = top - 0.045 / L2, .to = top + 0.004 / L2, .cols = 40, .steps = 4, .offset = [=](double k, double th) { return B + (0.006 + 0.005 * noise1(th * 7 + 4)) * sqrt(max(0, sin(PI * k))); }});
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(leggingsEnd(c))); },
  });

  registerPart({
    .id = "hideboots",
    .slot = "boots",
    .filed = filed("prehistoric | medieval-steam americas"),
    .label = "Hide boots",
    .about = "Bags of soft hide drawn up round the foot and the ankle, fur turned out at the top, bound on with a thong crossed over the instep: the first shoe there was.",
    .walks = {"labourer", "townsfolk", "learned", "gentry", "guard", "rogue", "traveller", "performer"},
    .channels = {{"main", HIDE}, {"fur", FUR}, {"sole", {.label = "Sole", .color = "#4a3a2a", .kind = "leather"}}, {"strap", THONG}},
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, HIDEBOOT());
        const Tube* leg = &sh.leg;
        const double top = HIDEBOOT().top;
        upper(sh, "main");
        sole(sh, "sole");
        shaft(sh, "main", [=](double, double th, double t) { return 0.0016 * sin(th * 3 + leg->sOf(t) * 60); });
        const double seed = sgn > 0 ? 0 : 31;
        shaft(sh, "fur", [=](double k, double th) { return (0.012 + 0.008 * noise1(th * 5 + seed + k * 3)) * sqrt(max(0, sin(PI * k))); }, {.from = leg->m("ankle", -top - 0.02), .to = leg->m("ankle", -top + 0.035), .cols = 20, .steps = 6, .lipStart = 0});
        // the gathers round the toe, and the thong
        seam(sh, "strap", [&](double f) { return V2{sh.fz(0.1 + 0.06 * sin(PI * f)), lerp(15, 165, f) * DEG}; }, 0.0005, 0.0014, 12);
        shaftBand(sh, "strap", 0.04, 0.052, 0.0008, 0.0018);
        for (const double s : {1, -1}) {
          shaftSeam(sh, "strap", [=](double f) { return V2{lerp(0.046, 0.1, f), FRONT + s * lerp(-1.6, 1.6, f)}; }, 0.0012, 0.0022, 10);
          seam(sh, "strap", [&](double f) { return V2{sh.fz(lerp(0.045, 0.095, f)), (90 + s * lerp(-110, 110, f)) * DEG}; }, 0.0006, 0.0022, 10);
        }
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, HIDEBOOT()); },
  });

  registerPart({
    .id = "featherband",
    .slot = "hat",
    .filed = filed("prehistoric | medieval-steam americas"),
    .label = "Feather band",
    .about = "A band of hide round the brow with a few long feathers standing behind one ear and a row of small bones sewn on: a good hunter, or somebody who wants to be taken for one.",
    .walks = {"guard", "traveller", "performer", "gentry", "rogue", "townsfolk"},
    .channels = {{"main", as(HIDE, "Band")}, {"feather", {.label = "Feathers", .color = "#d9d2c0", .kind = "cloth"}}, {"tip", {.label = "Feather tips", .color = "#2e2620", .kind = "cloth"}}, {"bone", BONE}},
    .hat = HatDef{.hair = "keep", .band = V2{-0.04, 0.02}},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double t0 = c.t.head.m("hatLine") - 0.04;
      const auto over = [&](double th, double t) { return hairOffsetAt(c, t, th) + 0.0015; };
      hoop(c, "main", t0, t0 + 0.06, over, 0.002, 36);
      for (int i = 0; i < 7; i++) {
        const double th = FRONT + (i - 3) * 0.2;
        const Pt q = onHead(c, t0 + 0.03, th, (over(th, t0 + 0.03) + 0.003) / hs);
        ball(c.m("bone"), hair::stand(q.p, q.n, {0.0034 * hs, 0.003 * hs, 0.009 * hs}, Y), hd, {.rows = 3, .cols = 5});
      }
      // the feathers: tucked in behind the left ear, fanned a little, the tips dark
      const int n = c.torn() ? 1 : c.ragged() ? 2 : 3;
      for (int i = 0; i < n; i++) {
        const double th = FRONT + (118 + i * 17) * DEG;
        const Pt q = onHead(c, t0 + 0.03, th, (over(th, t0 + 0.03) + 0.004) / hs);
        const Vec3 up = Vec3(0.12 * (i - 1) + 0.25, 1, -0.2 - 0.18 * i).normalize();
        const double len = (0.115 - 0.012 * i) * hs;
        const Vec3 mid = q.p.clone().addScaledVector(up, len * 0.5), tip = q.p.clone().addScaledVector(up, len * 0.93);
        ball(c.m("feather"), hair::stand(mid, up, {0.014 * hs, len * 0.5, 0.0022 * hs}, q.n), hd, {.rows = 6, .cols = 6});
        ball(c.m("tip"), hair::stand(tip, up, {0.0115 * hs, len * 0.16, 0.0028 * hs}, q.n), hd, {.rows = 4, .cols = 6});
        sweep(c.m("bone"), {q.p.clone().addScaledVector(up, -0.01 * hs), tip}, 0.0011 * hs, hd, {.cols = 3});
      }
    },
  });

  registerPart({
    .id = "antlers",
    .slot = "hat",
    .filed = filed("prehistoric"),
    .label = "Antler headdress",
    .about = "A cap of fur with the ears of the beast still on it and a pair of branching antlers, tied under the chin with a thong: the one who speaks with the herds and the dead.",
    .walks = {"learned", "performer", "gentry"},
    .channels = {{"main", FUR}, {"bone", {.label = "Antlers", .color = "#d6c8a4", .kind = "plastic"}}, {"strap", THONG}},
    .hat = HatDef{.line = 0.72, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double line = lineOf(c);
      const double g = gapOf(c, line - 0.03) + 0.004;
      dome(c, "main", [=](double th) { return line - 0.03 + 0.02 * noise1(th * 5); }, [=](double k, double th) { return g + 0.004 * noise1(th * 8 + k * 6); }, {}, 36, 14);
      piping(c, "strap", "head", [=](double f) { return V2{lerp(line - 0.03, 0.03, sin(PI * f)), FRONT + lerp(-68, 68, f) * DEG}; }, 0.003 * hs, 0.0016, 16, 3);
      for (const double s : {1, -1}) {
        // each antler: a beam that goes up and out and curls in, three tines off its front (a tine or the whole beam broken when it is worn)
        const Vec3 root = onHead(c, 0.88, FRONT - s * 66 * DEG, g / hs).p;  // (+X is at the angles before the front)
        const bool broken = c.torn() && s < 0;
        const V3 way[] = {{0, -0.01, 0}, {0.04, 0.07, -0.015}, {0.11, 0.15, -0.03}, {0.15, 0.25, 0.0}, {0.13, 0.34, 0.04}};
        List<Vec3> beam;
        for (int i = 0; i < (broken ? 3 : 5); i++) beam.push_back(root.clone().add(Vec3(s * way[i][0] * hs, way[i][1] * hs, way[i][2] * hs)));
        sweep(c.m("bone"), beam, [=](double f) { return (0.013 - 0.008 * f) * hs; }, hd, {.cols = 6, .caps = true});
        const V3 tines[] = {{0.02, 0.07, 0.09}, {0.045, 0.08, 0.1}, {0.04, 0.06, 0.085}};
        for (int i = 1; i <= 3; i++) {
          if (i >= static_cast<int>(beam.size()) || (c.ragged() && i == 2 && s > 0)) continue;
          const auto& [x, y, z] = tines[i - 1];
          sweep(c.m("bone"), {beam[i], beam[i].clone().add(Vec3(s * x * 0.5 * hs, y * 0.6 * hs, z * 0.6 * hs)), beam[i].clone().add(Vec3(s * x * hs, (y + 0.03) * hs, z * hs))}, [=](double f) { return (0.008 - 0.0058 * f) * hs; }, hd, {.cols = 5, .caps = true});
        }
        const Pt ear = onHead(c, 0.82, FRONT - s * 100 * DEG, (g + 0.004) / hs);
        ball(c.m("main"), hair::stand(ear.p.clone().add(Vec3(s * 0.012 * hs, 0.012 * hs, 0)), Vec3(s * 0.8, 0.6, 0).normalize(), {0.012 * hs, 0.024 * hs, 0.006 * hs}), hd, {.rows = 4, .cols = 6});
      }
    },
  });

  registerPart({
    .id = "handwraps",
    .slot = "gloves",
    .filed = filed("prehistoric"),
    .label = "Hide hand wraps",
    .about = "Strips of soft hide wound round the palm and the wrist, the fingers free: for the knapper, the scraper of skins and the cold morning.",
    .walks = {"labourer", "guard", "traveller", "rogue"},
    .tags = {"onhand"},
    .channels = {{"main", as(HIDE, "Hide strips")}, {"strap", THONG}},
    .build = [](Ctx& c) {
      const double hs = handScale(c);
      const double base = sleeveGap(c) + PALM;
      c.sides([&](Side side, double, SideBone) {
        const Tube &h = c.tube("hand", side), &arm = c.tube("arm", side);
        c.loft("main", h, {.from = 0, .to = h.m("knuckles", -0.006 * hs), .rows = 24, .offset = [](double k, double th) { return PALM + 0.0008 * sin(k * 22 + th); }, .lipEnd = 0.003});
        for (const double m : {0.018, 0.05}) band(c, "strap", h, h.m("wrist", m * hs), h.m("wrist", (m + 0.007) * hs), PALM + 0.0008, 0.0014);
        const int n = c.torn() ? 1 : 3;
        for (int i = 0; i < n; i++) {
          const double tw = arm.m("wrist", -0.012 - i * 0.022), dt = 0.01 / arm.length;
          c.loft("main", arm, {.from = tw - dt, .to = tw + dt, .steps = 3, .offset = [=](double k) { return base + 0.0006 + 0.0016 * pow(max(0, sin(PI * k)), 0.4); }});
        }
      });
    },
  });

  registerPart({
    .id = "toothnecklace",
    .slot = "neck",
    .filed = filed("prehistoric | medieval-steam americas southseas"),
    .label = "Tooth necklace",
    .about = "A thong round the neck strung with the teeth and claws of what was killed, the biggest in the middle, small bone beads between: every one is a story told at the fire.",
    .walks = {"guard", "traveller", "rogue", "performer", "gentry", "learned", "labourer"},
    .channels = {{"main", as(THONG, "Thong")}, {"tooth", as(BONE, "Teeth")}, {"bead", {.label = "Beads", .color = "#8a3a2a", .kind = "plastic"}}},
    .build = [](Ctx& c) {
      const Loop l = loop(c, {.low = c.d.shoulderY + 0.012, .r = 0.0034, .heavy = 3});
      const int N = static_cast<int>(l.pts.size());
      drawLoop(c, "main", l, 0.0022, 4);
      // strung at even steps along the thong, each tooth hanging plumb from it, or as near to it as the chest lets it
      const int n = c.torn() ? 3 : 7, STEP = 3;
      for (int i = 0; i < n; i++) {
        const double j = i - (n - 1) / 2.0;
        const int k = (l.low + static_cast<int>(round(j * STEP)) + N) % N;
        const Vec3& p = l.pts[k];
        const double len = 0.03 - 0.0035 * abs(j);
        const Drop h = drop(c, p, len, 0.003);
        const Vec3 down = h.down.clone().add(Vec3(j * 0.05, 0, 0)).normalize();
        ball(c.m("tooth"), hair::stand(p.clone().addScaledVector(down, len * 0.5), down, {0.0046, len * 0.55, 0.0042}, h.n), hangs(c, p), {
          .rows = 5,
          .cols = 6,
          .warp = [](Vec3& q) {
            q.x *= 1 - 0.75 * max(0, q.y);
            q.z *= 1 - 0.75 * max(0, q.y);
          },
        });
        if (i < n - 1) {
          const Vec3 b = l.pts[k + 1].clone().lerp(l.pts[k + 2], 0.5);
          ball(c.m("bead"), facing(b, l.out[k + 1], 0.0046), hangs(c, b), {.rows = 3, .cols = 6});
        }
      }
    },
  });

  registerPart({
    .id = "hidepouch",
    .slot = "hip",
    .filed = filed("prehistoric ancient"),
    .label = "Hide pouch on a thong",
    .about = "A round bag of soft hide drawn shut with a thong and hung from another at the hip, a bone toggle to hold it, a flint blade pushed through behind: tinder, a lump of ochre, dried meat, a stone that was too pretty to leave.",
    .walks = {"labourer", "traveller", "learned", "townsfolk", "guard", "rogue", "performer", "gentry"},
    .channels = {{"strap", as(THONG, "Thongs")}, {"main", {.label = "Hide", .color = "#b08a5a", .kind = "leather"}}, {"bone", as(BONE, "Toggle")}, {"flint", {.label = "Flint", .color = "#5f6468", .kind = "plastic"}}, {"grip", {.label = "Bound grip", .color = "#5a3a24", .kind = "leather"}}},
    .build = [](Ctx& c) {
      const BeltAt at = hipHang(c, "strap", 0, 0.02);
      const double th = 14 * DEG;
      const Pt h = hanger(c, "strap", at, th, 0.0055), a = hung(c, at, th, -0.112, 0.03);
      const Skin& sk = c.rigid(LeftBelt);
      const Vec3 out = a.n.clone().setY(0).normalize(), side = Vec3().crossVectors(Y, out).normalize();
      const auto P = [&](double x, double y, double o = 0) { return a.p.clone().addScaledVector(side, x).addScaledVector(out, o).add(Vec3(0, y, 0)); };
      // round below, gathered at the neck, the edge standing up over the thong
      ball(c.m("main"), frame({P(0, -0.006), out}, Y).multiply(xf({0, 0, 0}, {0, 0, 0}, {0.044, 0.05, 0.031})), sk, {
        .rows = 9,
        .cols = 16,
        .warp = [](Vec3& q) {
          const double k = smoothstep(0.25, 0.95, q.y), w = cos(atan2(q.z, q.x) * 7);
          q.x *= 1 - 0.6 * k + 0.05 * w * k;
          q.z *= 1 - 0.55 * k + 0.05 * w * k;
        },
      });
      lathe(c.m("main"), {{0.42, -0.1}, {0.4, 0}, {0.62, 0.55}, {0.8, 0.9}, {0.5, 0.8}, {0, 0.5}}, frame({P(0, 0.035), Y}, out).multiply(xf({0, 0, 0}, {90 * DEG, 0, 0}, {0.032, 0.026, 0.025})), sk, {.cols = 14});
      List<Vec3> ring;
      for (const double q : spread(0, TAU * (11.0 / 12), 12)) ring.push_back(P(cos(q) * 0.0165, 0.037, sin(q) * 0.0125));
      sweep(c.m("strap"), ring, 0.0036, sk, {.closed = true, .cols = 5});
      sweep(c.m("strap"), {h.p.clone().add(Vec3(0, 0.004, 0)), P(0.004, 0.075, -0.006), P(0.0, 0.04, 0.008)}, 0.0036, sk, {.cols = 5, .caps = true});
      if (!c.torn()) {
        sweep(c.m("strap"), {P(0.006, 0.037, 0.013), P(0.012, 0.012, 0.028), P(0.01, -0.016, 0.035)}, 0.003, sk, {.cols = 5, .caps = true});
        sweep(c.m("bone"), {P(-0.008, -0.018, 0.036), P(0.01, -0.02, 0.038), P(0.028, -0.018, 0.034)}, [](double f) { return 0.0042 + 0.0024 * abs(2 * f - 1); }, sk, {.cols = 7, .caps = true});
      }
      if (c.ragged()) return;
      // the blade, behind it
      const Pt b = hung(c, at, th - 32 * DEG, -0.03, 0.012);
      const Vec3 d = Vec3(0, -1, 0).addScaledVector(b.n, 0.08).normalize(), w = Vec3().crossVectors(d, b.n).normalize();
      const auto B = [&](double y) { return b.p.clone().addScaledVector(d, y); };
      sweep(c.m("grip"), {B(-0.045), B(-0.02), B(0.012)}, Girth(0.0105, 0.0078), sk, {.cols = 8, .caps = true, .up = w});
      sweep(c.m("flint"), {B(0.008), B(0.045), B(0.082), B(0.112)}, [](double f) { return Girth(0.0165 * pow(max(0.02, 1 - f * f), 0.7), 0.0044 * (1 - 0.6 * f)); }, sk, {.cols = 6, .caps = true, .up = w});
    },
  });
}

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

}  // namespace

const Named<FlexoidConfig>& PREHISTORIC_PRESETS() {
  static const Named<FlexoidConfig> all{
    // follows the herd for three days and comes back with meat
    {"Hunter", {
      .features = "heavy",
      .body = {{"height", 1.74}, {"shoulders", 1.14}, {"chest", 1.12}, {"waist", 1.0}, {"arms", 1.16}, {"legs", 1.14}, {"jaw", 1.14}},
      .colors = {{"skin", "#b9845c"}, {"hair", "#2a1c12"}, {"eyes", "#3a2a1c"}},
      .face = {.mouth = "neutral", .brows = "thick", .eyes = "narrow", .stubble = "heavy", .lines = "light"},
      .parts = {{"hair", "long"}, {"beard", "full"}, {"hat", "featherband"}, {"top", "hidetunic"}, {"bottom", "hideleggings"}, {"boots", "hideboots"}, {"neck", "toothnecklace"}, {"back", "bow"}, {"gloves", "handwraps"}, {"hip", "horn"}, {"marks", dyed("warpaint", {{"main", "#b5532a"}})}},
      .condition = "worn",
    }},
    // knows every root on the hill and which ones not to eat
    {"Gatherer", {
      .features = "round",
      .body = {{"height", 1.62}, {"bust", 0.42}, {"waist", 0.92}, {"hips", 1.1}, {"shoulders", 0.96}, {"arms", 1.04}, {"legs", 1.06}},
      .colors = {{"skin", "#a8744c"}, {"hair", "#1c140e"}, {"eyes", "#3a2a1c"}, {"mouth", "#8a4238"}},
      .face = {.mouth = "smile", .brows = "thick", .eyes = "round", .lines = "none", .lashes = "full"},
      .parts = {{"hair", "plaits"}, {"top", "furwrap"}, {"bottom", "hideskirt"}, {"boots", "hideboots"}, {"neck", dyed("toothnecklace", {{"bead", "#3f6a5a"}})}, {"gloves", "handwraps"}, {"hip", "pouches"}},
    }},
    // paints the beasts on the wall of the deep cave, and they come
    {"Shaman", {
      .age = "elder",
      .features = "long",
      .body = {{"height", 1.7}, {"shoulders", 0.94}, {"chest", 0.94}, {"waist", 0.9}, {"arms", 0.9}, {"legs", 0.92}},
      .colors = {{"skin", "#a67a56"}, {"hair", "#b9b3a6"}, {"eyes", "#56708c"}},
      .face = {.mouth = "frown", .brows = "thick", .eyes = "narrow", .lines = "heavy"},
      .parts = {{"hair", "long"}, {"beard", "long"}, {"hat", "antlers"}, {"top", dyed("hideshirt", {{"main", "#7d5f42"}})}, {"bottom", "hideskirt"}, {"boots", "hideboots"}, {"cape", dyed("furcloak", {{"main", "#5a4636"}})}, {"neck", "toothnecklace"}, {"back", dyed("staff", {{"crystal", "#d6c8a4"}})}},
      .condition = "worn",
    }},
    // reads a trail two days cold, and says little about it
    {"Tracker", {
      .features = "hawk",
      .body = {{"height", 1.8}, {"shoulders", 1.0}, {"chest", 0.98}, {"waist", 0.9}, {"arms", 1.0}, {"legs", 1.04}, {"legLength", 1.05}},
      .colors = {{"skin", "#9a6a48"}, {"hair", "#16110e"}, {"eyes", "#4a3a22"}},
      .face = {.mouth = "neutral", .brows = "thin", .eyes = "narrow", .stubble = "light", .lines = "light"},
      .parts = {{"hair", "ponytail"}, {"top", dyed("hideshirt", {{"main", "#84603e"}, {"fur", "#3a2e26"}})}, {"bottom", "hideleggings"}, {"boots", "fur"}, {"cape", dyed("tattered", {{"main", "#5a4636"}})}, {"neck", "amulet"}, {"back", "quiver"}, {"belt", "wrap"}, {"legs", "wraps"}},
      .condition = "worn",
    }},
  };
  return all;
}

}  // namespace fx::parts

namespace fx { void bring_parts_prehistoric() { parts::bring(); } }
