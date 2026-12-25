/**
 * The south seas: the islands and their harbours, from the spice ports to the last atoll. Nothing here was woven of
 * wool. Bark is beaten into cloth and stamped with patterns, palm leaf and fibre are plaited into armour, sandals and
 * sails, and what a chief wears comes from birds, whales and the reef. (The wrapped cloth, the conical hat and the tooth
 * necklace are older parts; the skirt of fibres and the garland are shared with their neighbours.)
 */
#include "southseas.h"

#include "../config.h"
#include "../core/prims.h"
#include "africa.h"
#include "americas.h"
#include "back.h"
#include "boots.h"
#include "capes.h"
#include "gear.h"
#include "hair.h"
#include "hats.h"
#include "historic.h"
#include "tops.h"

namespace fx::parts {

using gear::on, hats::gapOf, tops::Fit;

namespace {

constexpr Vec3 X(1, 0, 0), Y(0, 1, 0), Z(0, 0, 1);
const char* const LEAF = "#5f8a3c";
const char* const PEARL = "#ece4d6";
ChannelDef BARK() { return {.label = "Bark cloth", .color = "#d8bf94"}; }
ChannelDef STAMP() { return {.label = "Stamped pattern", .color = "#6e3a22"}; }
ChannelDef BLACK() { return {.label = "Black pattern", .color = "#2a1d16"}; }

/** One list after the other. */
List<Cover> all(const Cover& one, const List<Cover>& more, const List<Cover>& last = {}) {
  List<Cover> out{one};
  out.insert(out.end(), more.begin(), more.end());
  out.insert(out.end(), last.begin(), last.end());
  return out;
}

/** A point for each of a list of numbers. */
template <class F> List<Vec3> points(const List<double>& at, F&& f) {
  List<Vec3> out;
  for (const double x : at) out.push_back(f(x));
  return out;
}

/** Bark cloth stamped in panels: every other one filled, a lozenge in it, two bars across the ones between. */
void stamped(Ctx& c, const SkirtOpts& shape, int cols, const List<V2>& rows, double turn = 0) {
  for (int r = 0; r < static_cast<int>(rows.size()); r++) for (int i = 0; i < cols; i++) {
    if (c.ragged() && c.rand(r * 31 + i) < (c.torn() ? 0.3 : 0.14)) continue;
    const double v0 = rows[r][0], v1 = rows[r][1], a = FRONT + ((i + 0.5 + turn) / cols) * TAU, w = (TAU / cols) * 0.46, h = v1 - v0;
    const auto box = [&](const Str& ch, double k0, double k1, double x, double e) { skirt(c, ch, shape.with({.theta = V2{a - w * x, a + w * x}, .cols = 3, .range = V2{v0 + h * k0, v0 + h * k1}, .extra = shape.extra + e, .lip = 0, .sewn = nullptr})); };
    if ((i + r) % 2) {
      box("stamp", 0.03, 0.97, 1, 0.001);
      const double S = 5;
      for (int k = 0; k < S; k++) box("main", lerp(0.16, 0.84, k / S), lerp(0.16, 0.84, (k + 1) / S), 0.82 * (1 - abs((2 * (k + 0.5)) / S - 1)), 0.0019);
    } else {
      for (const double k : {0.22, 0.5, 0.78}) box("dark", k - 0.055, k + 0.055, 0.86, 0.001);
    }
  }
}

void bringTops() {
  registerPart({
    .id = "barkwrap",
    .slot = "top",
    .filed = filed("medieval-steam southseas"),
    .label = "Wrapped bark cloth",
    .about = "A sheet of bark beaten thin and soft and stamped in panels of brown and black, wound round the body under the arms with its upper edge rolled over, to below the knee, a sash of plaited fibre at the waist: it rustles when new, is worn to every feast, and is not washed, because it is paper.",
    .walks = {"townsfolk", "gentry", "performer", "labourer", "learned", "traveller"},
    .frame = "feminine",
    .tags = {"skirted", "lowneck"},
    .channels = {{"main", BARK()}, {"stamp", STAMP()}, {"dark", BLACK()}, {"sash", {.label = "Plaited sash", .color = "#c9a45a", .kind = "straw"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top + 0.002, waist = t.m("waist", -0.02);
      const Fit fit = [=] { return O; };
      const Line line = [t = &t](double th) { return t->m("chest", 0.06 - 0.01 * near(th, FRONT, 0.5) - 0.012 * near(th, BACK, 1.2)); };
      underBriefs(c, "main");
      bodice(c, "main", waist, line, O);
      c.loft("main", t, {.from = [=](double th) { return line(th) - 0.017 / L; }, .to = [=](double th) { return line(th) + 0.007 / L; }, .cols = 48, .steps = 5, .offset = [=](double k) { return O + 0.001 + 0.0085 * sqrt(max(0, sin(PI * k))); }, .tear = false});
      bustLines(c, "ink", fit, {});
      // panels on the body too
      for (int i = 0; i < 8; i++) {
        const double a = FRONT + ((i + 0.5) / 8) * TAU, w = TAU / 16.5, lo = waist + 0.03 / L, hi = line(a) - 0.024 / L;
        const auto over = [=] { return O + 0.0006; };
        if (i % 2) for (const double f : {0.18, 0.5, 0.82}) ridge(c, "dark", t, lerp(lo, hi, f) - 0.006 / L, lerp(lo, hi, f) + 0.006 / L, a, w * 0.86, over, 0.0006, 2);
        else ridge(c, "stamp", t, lo, hi, a, w * 0.92, over, 0.0006, 12);
      }
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = c.torn() ? 0.56 : 0.38, .offset = O, .flare = 0.12, .pleats = 5, .pleatDepth = 0.006, .rows = 18, .cols = 64, .bloom = 0.004, .clear = 0.02, .seat = 0.07});
      skirt(c, "main", shape);
      stamped(c, shape, 10, {{0.1, 0.36}, {0.38, 0.64}, {0.66, 0.92}});
      if (!c.ragged()) skirt(c, "dark", shape.with({.range = V2{0.945, 0.985}, .extra = 0.001, .lip = 0}));
      // the sash, plaited, tied at the side
      for (const double s : {0, 1, 2}) piping(c, "sash", t, [&](double f) { return V2{waist + (0.009 * sin(f * TAU * 13 + (s * TAU) / 3)) / L, f * TAU}; }, [&](double th) { return O + 0.006 + 0.0025 * cos(th * 13 + (s * TAU) / 3); }, 0.0066, 80, 5);
      const Pt k = on(t, waist, FRONT + 0.9, O + 0.012);
      const Skin& hips = c.rigid(Hips);
      ball(c.m("sash"), facing(k.p, k.n, {0.018, 0.015, 0.012}), hips, {.rows = 5, .cols = 9});
      if (!c.torn()) for (const auto& [da, len] : List<V2>{{0.07, 0.15}, {-0.05, 0.2}}) sweep(c.m("sash"), {k.p, onSkirt(c, shape, FRONT + 0.9 + da, k.p.y - len * 0.5, 0.01).p, onSkirt(c, shape, FRONT + 0.9 + da * 1.6, k.p.y - len, 0.009).p}, [](double f) { return 0.0062 + 0.003 * smoothstep(0.8, 1, f); }, hips, {.cols = 6, .caps = true});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.02), c.t.torso.m("chest", 0.03)), underBriefsCovers(c)); },
  });

  registerPart({
    .id = "fibrearmour",
    .slot = "top",
    .filed = filed("medieval-steam southseas"),
    .label = "Plaited fibre armour",
    .about = "A cuirass as thick as a doormat, plaited of coconut fibre with lozenges of hair worked into it, over a netted shirt of the same cord to the wrists; behind the head stands a high stiff board of plaiting, because on these islands your own side throws stones from the back.",
    .walks = {"guard"},
    .tags = {"outer", "skirted", "longsleeve", "thicksleeves"},
    .channels = {{"main", {.label = "Coconut fibre", .color = "#a8794a", .kind = "straw"}}, {"net", {.label = "Netted shirt", .color = "#8a6238", .kind = "knit"}}, {"hair", {.label = "Hair pattern", .color = "#2a1d16", .kind = "felt"}}, {"trim", {.label = "Bound edges", .color = "#6a4526", .kind = "braid"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, S = LAYER.top + 0.001, O = LAYER.outer + 0.012, waist = t.m("waist", -0.02);
      const Line nk = neckline(c, 0.004);
      const StrapLine line = strapLine(c, 0.108, 0.035, 0.02, 1, 0.055);
      const Fit fit = [=] { return O; };
      underBriefs(c, "net");
      bodice(c, "net", waist, nk, S);
      const double end = arm.m("wrist", -0.01);
      const Fit sl = fitted(c, S, {.tight = 0.003, .slack = 0.004});
      fittedSleeves(c, "net", end, sl, {.neck = nk});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        for (const double y : spread(arm.m("bicep", -0.02), end - 0.03 / AL, 7)) piping(c, "trim", tube, [&](double f) { const double i = round(f * 14); return V2{y + ((mod(i, 2) ? 0.011 : -0.011) / AL), (i / 14) * TAU}; }, [&](double th, double tt) { return sl(th, tt) + 0.0004; }, 0.0019, 14, 4);
        band(c, "trim", tube, end - 0.014 / AL, end + 0.002 / AL, sl(0, end), 0.003);
      });
      // the cuirass
      bodice(c, "main", waist, line, O);
      rims(c, "trim", *line.cut, fit, 0.0056);
      piping(c, "trim", t, [&](double f) { return V2{line.cut->neck(f * TAU), f * TAU}; }, O, 0.0056, 48, 5);
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - (c.torn() ? 0.05 : 0.12), .offset = O, .flare = 0.1, .rows = 8, .cols = 52, .bloom = 0.004});
      skirt(c, "main", shape);
      skirt(c, "trim", shape.with({.range = V2{0.93, 1}, .extra = 0.0026, .lip = 0.005}));
      // lozenges of hair: pairs of zigzags that meet
      const int N = 12, rowsN = 3;
      const double top = t.m("chest", -0.045);
      for (int r = 0; r < rowsN; r++) for (const double s : {1, -1}) {
        if (c.ragged() && c.rand(r * 2 + (s > 0 ? 1 : 0)) < (c.torn() ? 0.4 : 0.16)) continue;
        const double mid = lerp(waist + 0.03 / L, top, double(r) / (rowsN - 1)), amp = ((top - waist - 0.03 / L) / (rowsN - 1)) * 0.46;
        piping(c, "hair", t, [&](double f) { const double i = round(f * N * 2); return V2{mid + s * (mod(i, 2) ? amp : 0.004 / L), FRONT + (i / (N * 2)) * TAU}; }, O + 0.0006, 0.0034, N * 2, 5);
      }
      for (const double mid : {FRONT, BACK}) for (const double x : {-0.42, 0.0, 0.42}) piping(c, "hair", t, [&](double f) { const double q = f * TAU; return V2{t.m("chest", 0.012) + (0.03 * sin(q)) / L, mid + x + 0.15 * cos(q)}; }, O + 0.0006, 0.0034, 4, 5);
      // the board behind the head: from shoulder to shoulder, to the height of the ears, a hand's breadth off
      if (c.torn()) return;
      const Skin& chest = c.rigid(Chest);
      const Dims& d = c.d;
      const double hs = d.hs, y0 = d.shoulderY - 0.02;
      Vec3 p, n;
      t.surf(t.tOf(y0), BACK, p, n);
      const double y1 = c.t.head.sOf(c.t.head.m("chin")) + (c.ragged() ? 0.05 : 0.105) * hs, z0 = p.z - O - 0.004, z1 = min(z0 - 0.02, d.headZ - 0.155 * hs), W = 0.145;
      const auto at = [&](double u, double v, double e) {
        const double x = u * 2 - 1, w = W * (1 - 0.1 * v), h = v * (1 - 0.12 * pow(abs(x), 3));
        return Vec3(x * w, lerp(y0, y1, h), lerp(z0, z1, pow(h, 0.8)) + 0.05 * x * x + e);
      };
      for (const double e : {0.0075, -0.0075}) sheet(c.m("main"), 8, 12, [&](double u, double v, Vec3& q) { q = at(u, v, e); }, [&] { return chest; }, e > 0 ? Z : Vec3(0, 0, -1));
      List<Vec3> rim;
      for (int i = 0; i <= 5; i++) rim.push_back(at(0, double(i) / 5, 0));
      for (int i = 1; i < 10; i++) rim.push_back(at(double(i) / 10, 1, 0));
      for (int i = 5; i >= 0; i--) rim.push_back(at(1, double(i) / 5, 0));
      sweep(c.m("trim"), rim, 0.0098, chest, {.cols = 7, .caps = true});
      for (const double v : {0.42, 0.7}) sweep(c.m("hair"), points(spread(0, 12, 13), [&](double i) { return at(0.06 + 0.88 * (i / 12), v + (mod(i, 2) ? 0.1 : -0.02), -0.009); }), 0.0036, chest, {.cols = 5});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.02), c.t.torso.m("collar", -0.03)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.01))); },
  });

  registerPart({
    .id = "barkponcho",
    .slot = "top",
    .filed = filed("medieval-steam southseas"),
    .label = "Bark-cloth poncho",
    .about = "A long strip of bark cloth with a hole for the head, hanging to the thigh before and behind and tied under the arms with cords, a fringe cut along the hem and leaves and stars stamped down the front in brown and black: to dance in, to paddle in, to be married in, and good for about ten rains.",
    .walks = {"rogue", "performer", "traveller", "learned", "townsfolk", "labourer", "gentry", "guard"},
    .tags = {"outer", "skirted", "sleeveless", "ease"},
    .channels = {{"main", BARK()}, {"stamp", STAMP()}, {"dark", BLACK()}, {"cord", {.label = "Cords", .color = "#c9a45a", .kind = "straw"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top + 0.002, waist = t.m("waist", -0.02), slit = 0.24;
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const StrapLine line = strapLine(c, 0.13, 0.02, 0.0, 1, 0.075);
      underBriefs(c, "main");
      bodice(c, "main", waist, line, [=](double, double th, double tt) { return fit(th, tt); });
      rims(c, "cord", *line.cut, fit, 0.0034);
      piping(c, "cord", t, [&](double f) { return V2{line.cut->neck(f * TAU), f * TAU}; }, fit, 0.0036, 48, 5);
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - (c.torn() ? 0.16 : 0.32), .offset = O + 0.004, .flare = 0.17, .rows = 12, .cols = 44, .bloom = 0.012, .clear = 0.034, .seat = 0.075});
      for (const double mid : {FRONT, BACK}) {
        const double a0 = mid - PI / 2 + slit * 0.5, a1 = mid + PI / 2 - slit * 0.5;
        const SkirtOpts p = shape.with({.theta = V2{a0, a1}, .cols = 24});
        skirt(c, "main", p.with({.hemFn = [](double th) { return 0.03 * abs(mod((th * 30) / PI + 60, 1) * 2 - 1); }}));
        if (c.torn() && mid == BACK) continue;
        skirt(c, "dark", p.with({.range = V2{0.76, 0.8}, .extra = 0.0012, .lip = 0}));
        skirt(c, "dark", p.with({.range = V2{0.05, 0.08}, .extra = 0.0012, .lip = 0}));
        // triangles between the two lines
        const double n = 8;
        for (int i = 0; i < n; i++) for (int k = 0; k < 6; k++) {
          const double a = lerp(a0, a1, (i + 0.5) / n), w = ((a1 - a0) / n) * 0.46 * ((k + 0.5) / 6);
          skirt(c, i % 2 ? "stamp" : "dark", p.with({.theta = V2{a - w, a + w}, .cols = 2, .range = V2{lerp(0.5, 0.74, double(k) / 6), lerp(0.5, 0.74, double(k + 1) / 6)}, .extra = 0.0012, .lip = 0}));
        }
      }
      // stars and leaves down the front and the back
      const auto star = [&](double y, double a, double r, const Str& ch) {
        const Pt q = on(t, y, a, fit(a, y) + 0.001);
        const Mat4 m = facing(q.p, q.n);
        const Skin s = skinAt(t, y);
        const auto V = [&](double x, double z) { return Vec3(x, z, 0.0004).applyMatrix4(m); };
        for (int i = 0; i < 4; i++) {
          const double b = (double(i) / 4) * TAU + TAU / 8;
          const Vec3 u = Vec3(-sin(b), cos(b), 0).transformDirection(m);
          sweep(c.m(ch), {V(0.003 * cos(b), 0.003 * sin(b)), V(r * 0.5 * cos(b), r * 0.5 * sin(b)), V(r * cos(b), r * sin(b))}, [](double f) { return V2{0.0014 + 0.0085 * sin(PI * min(0.97, f)), 0.0009}; }, s, {.cols = 5, .caps = true, .up = u});
        }
      };
      for (const double mid : {FRONT, BACK}) for (int r = 0; r < 3; r++) for (const double x : {-0.36, 0.36}) {
        if (c.ragged() && c.rand(r * 7 + (x > 0 ? 3 : 0) + mid) < 0.2) continue;
        star(lerp(waist + 0.05 / L, t.m("chest", 0.0), double(r) / 2), mid + x * (r == 2 ? 0.9 : 1), 0.031, r % 2 ? "dark" : "stamp");
      }
      for (const double mid : {FRONT, BACK}) ridge(c, "stamp", t, waist + 0.01 / L, line.cut->neck(mid) - 0.03 / L, mid, 0.05, [=](double, double th, double tt) { return fit(th, tt) + 0.0008; }, 0.0006, 16);
      bustLines(c, "ink", fit, {.under = false});
      // a belt of cord, twice round
      for (const double h : {0.004, -0.008}) piping(c, "cord", t, [&](double f) { return V2{waist + (h + 0.0016 * sin(f * TAU * 20)) / L, f * TAU}; }, [&](double th, double tt) { return fit(th, tt) + 0.0036; }, 0.0048, 60, 5);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.02), c.t.torso.m("chest", 0.0)), underBriefsCovers(c)); },
  });

  registerPart({
    .id = "pinnedjacket",
    .slot = "top",
    .filed = filed("renaissance-machine southseas"),
    .label = "Fitted jacket with three brooches",
    .about = "A jacket of thin cotton cut close to the body, narrow in the sleeve and longer to a point at the front, worked with flowers along every edge and held together not by buttons but by three brooches on a chain, over a cloth wound round the breast: the harbour towns, the pepper trade, a lady who owns ships.",
    .walks = {"gentry", "townsfolk", "performer", "learned", "traveller"},
    .frame = "feminine",
    .tags = {"outer", "skirted", "longsleeve", "fitted"},
    .channels = {{"main", {.label = "Cotton", .color = "#e9e0cf"}}, {"trim", {.label = "Worked edge", .color = "#c8485f", .kind = "braid"}}, {"leaf", {.label = "Worked leaves", .color = "#3f7a5a"}}, {"under", {.label = "Breast cloth", .color = "#7a2f4a"}}, {"metal", {.label = "Brooches", .color = "#d9ad4a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, S = LAYER.top - 0.003, O = LAYER.top + 0.003, waist = t.m("waist", -0.015);
      const Fit fit = [=] { return O; };
      const Line neck = vneck(c, 0.17, 0.62), line = [t = &t](double th) { return t->m("chest", 0.05 - 0.008 * near(th, FRONT, 0.5)); };
      underBriefs(c, "under");
      bodice(c, "under", waist, line, S);
      bodice(c, "main", waist, neck, O);
      bustLines(c, "ink", fit, {});
      // the edge, a band of flowers, runs round the neck and down the front
      c.loft("trim", t, {.from = [=](double th) { return neck(th) - 0.021 / L; }, .to = [=](double th) { return neck(th) + 0.001 / L; }, .cols = 60, .steps = 3, .offset = [=](double k) { return O + 0.0012 + 0.0014 * sin(PI * k); }, .tear = false});
      const double low = neck(FRONT) - 0.012 / L;
      ridge(c, "trim", t, waist, low, FRONT, 0.085, [=] { return O + 0.0012; }, 0.0014, 14);
      strokes(c, "ink", t, O + 0.003, {{waist, low, FRONT, FRONT}}, {.width = 0.0018, .taper = false});
      const double end = arm.m("wrist", -0.02);
      const Fit sl = fitted(c, O - 0.001, {.tight = 0.001, .slack = 0.003, .folds = 0.002});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) { band(c, "trim", c.tube("arm", side), end - 0.034 / AL, end + 0.002 / AL, sl(0, end) + 0.0002, 0.002); });
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - (c.torn() ? 0.02 : 0.05), .offset = O, .flare = 0.1, .hemFn = [](double th) { return -0.085 * pow(near(th, FRONT, 0.85), 1.6); }, .rows = 10, .cols = 52, .bloom = 0.005});
      skirt(c, "main", shape);
      skirt(c, "trim", shape.with({.range = V2{0.86, 0.99}, .extra = 0.0014, .lip = 0}));
      skirt(c, "trim", shape.with({.theta = V2{FRONT - 0.075, FRONT + 0.075}, .cols = 3, .range = V2{0, 0.99}, .extra = 0.0013, .lip = 0}));
      // sprigs on the breast and down each side of the front
      for (const V2& sprig : List<V2>{{0.0, 0.34}, {-0.055, 0.4}, {-0.105, 0.34}}) for (const double s : {1, -1}) {
        const double y = sprig[0], x = sprig[1];
        if (c.ragged() && y < -0.08) continue;
        const double yy = t.m("chest", y - 0.02);
        const Pt q = on(t, yy, FRONT + s * x, O + 0.0012);
        const Skin sk = skinAt(t, yy);
        const Vec3 u = Vec3().crossVectors(Y, q.n).normalize();
        ball(c.m("trim"), facing(q.p, q.n, {0.0078, 0.0078, 0.002}), sk, {.rows = 2, .cols = 7});
        for (const double e : {1, -1}) sweep(c.m("leaf"), {q.p.clone().addScaledVector(Y, -0.006), q.p.clone().addScaledVector(Y, -0.014).addScaledVector(u, e * 0.008), q.p.clone().addScaledVector(Y, -0.017).addScaledVector(u, e * 0.016)}, [](double f) { return V2{0.0036 * sin(PI * lerp(0.2, 0.95, f)), 0.0012}; }, sk, {.cols = 5, .caps = true, .up = Y});
      }
      // the brooches and their chain
      const double ys[] = {low - 0.004 / L, lerp(low, waist, 0.42), lerp(low, waist, 0.86)};
      for (int i = 0; i < 3; i++) {
        if (c.torn() && i) continue;
        const double y = ys[i];
        const Pt q = on(t, y, FRONT, O + 0.0045);
        const Skin sk = skinAt(t, y);
        ball(c.m("metal"), facing(q.p, q.n, {0.0155, 0.0155, 0.0036}), sk, {.rows = 4, .cols = 12});
        ball(c.m("trim"), facing(q.p.clone().addScaledVector(q.n, 0.0026), q.n, {0.007, 0.007, 0.004}), sk, {.rows = 4, .cols = 9});
        if (i < 2 && !c.ragged()) piping(c, "metal", t, [&](double f) { return V2{lerp(y, ys[i + 1], f), FRONT + 0.1 * sin(PI * f)}; }, O + 0.004, 0.0024, 10, 5);
      }
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.015), c.t.torso.m("chest", 0.03)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.02))); },
  });
}

// ---- legs and feet --------------------------------------------------------------------------------

void bringLegs() {
  registerPart({
    .id = "barkkilt",
    .slot = "bottom",
    .filed = filed("medieval-steam southseas"),
    .label = "Bark-cloth kilt",
    .about = "A sheet of stamped bark cloth folded round the hips to the knee, a second folded narrow and wound over it as thick as an arm, and one corner hanging down in front: chiefs, fishermen and everybody in between, by the number of layers.",
    .walks = {"labourer", "guard", "rogue", "gentry", "performer", "townsfolk", "traveller", "learned"},
    .channels = {{"main", BARK()}, {"stamp", STAMP()}, {"dark", BLACK()}, {"roll", {.label = "Wound cloth", .color = "#b8623a"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      // (under a top with a skirt it hangs straight and is wound thin, and the corner would only come through)
      const Tube& t = c.t.torso;
      const double L = t.length, B = LAYER.bottom + 0.002, top = t.m("belt", 0.05);
      double worn = 9;
      for (const Hung& h : c.skirts()) if (h.slot == "top") worn = min(worn, h.shape.hem);
      const bool under = worn < c.d.hipY - 0.2;
      const double thin = worn < 9 ? 0.3 : 1;
      underBriefs(c, "main");
      const SkirtOpts shape = ownThigh({.top = t.sOf(top), .hem = c.torn() ? 0.62 : 0.49, .offset = B, .flare = under ? 0.06 : 0.17, .pleats = 6, .pleatDepth = 0.008, .rows = 14, .cols = 60, .bloom = 0.006, .clear = 0.022, .seat = 0.07});
      skirt(c, "main", shape);
      stamped(c, shape, 9, {{0.2, 0.52}, {0.56, 0.88}}, 0.5);
      skirt(c, "dark", shape.with({.range = V2{0.925, 0.97}, .extra = 0.001, .lip = 0}));
      // the corner in front, on the kilt's own lines
      if (!under) skirt(c, "roll", shape.with({.theta = V2{FRONT - 0.3, FRONT + 0.22}, .cols = 8, .range = V2{0, 0.7}, .extra = 0.006, .lip = 0.004}));
      if (!under) skirt(c, "dark", shape.with({.theta = V2{FRONT - 0.3, FRONT + 0.22}, .cols = 8, .range = V2{0.62, 0.665}, .extra = 0.0072, .lip = 0}));
      // the wound cloth
      const double lo = top - 0.045 / L, hi = top + 0.016 / L;
      const auto over = [=](double k) { return B + 0.002 + 0.0165 * thin * pow(max(0, sin(PI * k)), 0.6); };
      c.loft("roll", t, {.from = lo, .to = hi, .cols = 48, .steps = 7, .offset = [=](double k, double th) { return over(k) + 0.0016 * sin(th * 3 + k * 7); }});
      for (const auto& [f0, f1, a0, a1] : List<Stroke>{{0.3, 0.44, 0.3, 2.9}, {0.66, 0.5, 1.2, 3.9}, {0.36, 0.54, 3.5, 6.2}, {0.74, 0.62, 4.4, 6.9}}) strokes(c, "ink", t, [&](double, double tt) { return over((tt - lo) / (hi - lo)) + 0.002; }, {{lerp(lo, hi, f0), lerp(lo, hi, f1), a0, a1}}, {.width = 0.0022, .n = 16});
    },
    .covers = [](Ctx& c) { return underBriefsCovers(c); },
  });

  registerPart({
    .id = "leafskirt",
    .slot = "bottom",
    .filed = filed("prehistoric | medieval-steam southseas"),
    .label = "Skirt of green leaves",
    .about = "Long leaves picked this morning, split, wilted over a fire until they are soft and knotted side by side onto a cord, two rows of them, green over yellow: for a dance, a visit, a harvest. It lasts a day. There are more leaves.",
    .walks = {"performer", "labourer", "townsfolk", "rogue", "traveller"},
    .channels = {{"main", {.label = "Green leaves", .color = LEAF}}, {"second", {.label = "Yellow leaves", .color = "#b9a83f"}}, {"cord", {.label = "Cord", .color = "#8a6238", .kind = "straw"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, B = LAYER.bottom + 0.002, top = t.m("belt", 0.03);
      const int n = 20;
      underBriefs(c, "main");
      const auto tooth = [=, &c](double th) {
        const double x = abs(mod((th * n) / TAU + 40, 1) * 2 - 1);
        return 0.1 * pow(x, 1.7) * (c.ragged() ? 1.5 : 1) + 0.02 * noise1(th * 7);
      };
      const SkirtOpts shape = ownThigh({.top = t.sOf(top), .hem = c.torn() ? 0.64 : 0.49, .offset = B, .flare = 0.24, .pleats = n, .pleatDepth = 0.009, .hemFn = tooth, .rows = 14, .cols = 120, .lip = 0, .bloom = 0.01, .clear = 0.022, .seat = 0.07, .whole = true});
      skirt(c, "second", shape);
      List<double> splits;
      for (const double i : spread(0, n - 1, n)) {
        const double a = ((i + 0.5) / n) * TAU;
        if (!near(a, FRONT, 0.1) && !near(a, BACK, 0.1)) splits.push_back(a);
      }
      skirtLines(c, "ink", shape, splits, {0.4, 0.8}, 0.004);
      // the upper row: broad to two thirds of the way and then to a point
      const SkirtOpts over = shape.with({.hemFn = HemFn(), .extra = 0.007, .lip = 0});
      const double half = TAU / n / 2;
      for (int i = 0; i < n; i++) {
        if (c.ragged() && c.rand(i) < (c.torn() ? 0.45 : 0.18)) continue;
        const double a = (double(i) / n) * TAU, len = 0.62 + 0.05 * noise1(i * 2.7), S = 6;
        skirt(c, "main", over.with({.theta = V2{a - half * 0.97, a + half * 0.97}, .cols = 3, .range = V2{0, len * 0.55}}));
        for (int k = 0; k < S; k++) {
          const double w = half * 0.97 * sqrt(1 - pow((k + 0.6) / S, 2));
          skirt(c, "main", over.with({.theta = V2{a - w, a + w}, .cols = 2, .range = V2{len * lerp(0.55, 1, k / S), len * lerp(0.55, 1, (k + 1) / S)}}));
        }
        if (i % 2 == 0) skirtLines(c, "ink", over, {a}, {0.1, len * 0.86}, 0.0036);
      }
      for (const double s : {0, 1}) piping(c, "cord", t, [&](double f) { return V2{top + (0.004 * sin(f * TAU * 22 + s * PI)) / L, f * TAU}; }, [&](double th) { return B + 0.0125 + 0.003 * cos(th * 22 + s * PI); }, 0.0056, 88, 5);
    },
    .covers = [](Ctx& c) { return underBriefsCovers(c); },
  });

  registerPart({
    .id = "cordsandals",
    .slot = "boots",
    .filed = filed("prehistoric-ancient | medieval-steam southseas"),
    .label = "Plaited sandals",
    .about = "Soles plaited of palm fibre as thick as a finger, a cord up between the toes and out to both sides, another round the heel and twice round the ankle: for the reef and for hot black rock. On sand nobody bothers.",
    .walks = {"labourer", "traveller", "guard", "rogue", "townsfolk", "performer", "learned", "gentry"},
    .channels = {{"main", {.label = "Cord", .color = "#8a6238", .kind = "straw"}}, {"sole", {.label = "Plaited sole", .color = "#c9a45a", .kind = "straw"}}},
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, {.off = 0.0024, .top = 0, .sole = 0.013, .margin = 0.004, .crisp = 0.24, .toe = Toe::Round});
        const Tube &foot = sh.foot, &leg = sh.leg;
        const double H = sh.s.sole, k = sh.ft;
        const Skin &hb = c.rigid(sh.footBone), &tb = c.rigid(side == Side::L ? LeftToes : RightToes);
        sole(sh, "sole");
        const auto surf = [&](double z, double a) { Pt q; foot.surf(sh.fz(z), a * DEG, q.p, q.n); return q; };
        const auto at = [&](double z, double a, double e = 0.003) { const Pt q = surf(z, a); return q.p.clone().addScaledVector(q.n, e); };
        const double toe = sgn > 0 ? 180 - 63 : 63;
        const Vec3 post = at(0.1285, toe, 0.0036);
        sweep(c.m("main"), {Vec3(post.x, H - 0.003, post.z), post}, 0.0042 * k, tb, {.cols = 6, .caps = true});
        // out from between the toes to either side of the foot
        for (const double out : {14, 166}) seam(sh, "main", [&](double f) { return V2{sh.fz(lerp(0.127, 0.052, f)), lerp(toe, out, pow(f, 1.25)) * DEG}; }, 0.0026, 0.0044 * k, 14);
        seam(sh, "main", [&](double f) { return V2{sh.fz(0.066 + 0.008 * sin(PI * f)), lerp(12, 168, f) * DEG}; }, 0.0026, 0.0042 * k, 12);
        ball(c.m("main"), facing(at(0.074, 90, 0.006), surf(0.074, 90).n, {0.0085 * k, 0.0085 * k, 0.005}), hb, {.rows = 4, .cols = 8});
        if (c.torn() && sgn > 0) return;
        const Vec3 centre(c.d.hipX * sgn, 0.046, -0.004 * k);
        List<Vec3> pts{at(0.054, sgn > 0 ? 20 : 160)};
        for (int i = 0; i <= 12; i++) {
          const double a = lerp(-26, 206, double(i) / 12) * DEG;
          const Vec3 dir(cos(a) * sgn, 0, -sin(a));
          pts.push_back(footEdge(sh, centre, dir).addScaledVector(dir, 0.0018));
        }
        pts.push_back(at(0.054, sgn > 0 ? 160 : 20));
        boots::strap(c.m("main"), pts, hb, 0.0045, 0.0018, Y);
        for (const double h : {0.012, 0.0215}) piping(c, "main", c.tube("leg", side), [&](double f) { return V2{leg.m("ankle", -h - 0.004 * sin(f * TAU)), f * TAU}; }, 0.003, 0.0042, 28, 6);
      });
    },
  });
}

// ---- on the head -----------------------------------------------------------------------------------

/** A flower: five petals round a heart. */
void flower(Ctx& c, const Str& petal, const Str& heart, const Vec3& p, const Vec3& n, double r, const Skin& s, double turn = 0) {
  const Mat4 m = facing(p, n);
  for (int i = 0; i < 5; i++) {
    const double a = (double(i) / 5) * TAU + turn;
    const Vec3 q = Vec3(cos(a) * r * 0.62, sin(a) * r * 0.62, r * 0.12).applyMatrix4(m), out = Vec3(cos(a) * -0.4, sin(a) * -0.4, 1).transformDirection(m);
    ball(c.m(petal), facing(q, out, {r * 0.42, r * 0.42, r * 0.16}), s, {.rows = 3, .cols = 7});
  }
  ball(c.m(heart), facing(p.clone().addScaledVector(n, r * 0.2), n, {r * 0.24, r * 0.24, r * 0.24}), s, {.rows = 4, .cols = 7});
}

/** How far out a turned shape stands at a height, by its profile. */
double radiusAt(const List<V2>& prof, double y) {
  for (size_t i = 1; i + 1 < prof.size(); i++) if (y <= prof[i + 1][1]) return lerp(prof[i][0], prof[i + 1][0], (y - prof[i][1]) / (prof[i + 1][1] - prof[i][1]));
  return 0;
}

void bringHats() {
  registerPart({
    .id = "flowerwreath",
    .slot = "hat",
    .filed = filed("prehistoric-ancient medieval-modern southseas"),
    .label = "Wreath of flowers and leaves",
    .about = "White and red flowers and glossy leaves bound onto a vine to fit the head, and one flower larger than the rest over the ear, on the side that says whether anybody need trouble to ask.",
    .walks = {"performer", "townsfolk", "gentry", "labourer", "traveller", "learned"},
    .channels = {{"main", {.label = "White flowers", .color = "#f3ede0"}}, {"second", {.label = "Red flowers", .color = "#cf3a48"}}, {"heart", {.label = "Hearts", .color = "#e8b62c"}}, {"leaf", {.label = "Leaves", .color = LEAF}}},
    .hat = HatDef{.hair = "keep", .band = V2{-0.05, 0.03}},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, t0 = c.t.head.m("hatLine") - 0.02;
      const Skin& hd = c.rigid(Head);
      const auto at = [&](double t, double th, double e) { return onHead(c, t, th, (hairOffsetAt(c, t, th) + 0.002 + e) / hs); };
      const int N = 9;
      sweep(c.m("leaf"), points(spread(0, TAU * (35.0 / 36), 36), [&](double a) { return at(t0 + 0.008 * sin(a * 6), a, 0.004).p; }), 0.0058 * hs, hd, {.closed = true, .cols = 6});
      // leaves lie back along the vine, a flower between each two pairs
      for (int i = 0; i < N * 2; i++) {
        if (c.ragged() && c.rand(i) < (c.torn() ? 0.5 : 0.25)) continue;
        const double a = FRONT + ((i + 0.5) / (N * 2)) * TAU, up = i % 2 ? 1 : -1;
        const List<Vec3> e = points({0, 0.35, 0.75, 1}, [&](double f) { return at(t0 + up * 0.06 * f, a + 0.24 * f, 0.005 + 0.012 * sin(PI * f * 0.8)).p; });
        sweep(c.m("leaf"), e, [&](double f) { return V2{0.0145 * hs * pow(sin(PI * lerp(0.12, 0.97, f)), 0.8), 0.0018 * hs}; }, hd, {.cols = 6, .caps = true, .up = e[3].clone().sub(e[0]).cross(at(t0, a, 0).n).normalize()});
      }
      for (int i = 0; i < N; i++) {
        if (c.ragged() && c.rand(40 + i) < (c.torn() ? 0.6 : 0.3)) continue;
        const double a = FRONT + ((i + 0.0) / N) * TAU;
        const Pt q = at(t0 + 0.006 * (i % 2 ? 1 : -1), a, 0.0095);
        flower(c, i % 3 == 1 ? "second" : "main", "heart", q.p, q.n, 0.0285 * hs, hd, i);
      }
      const Pt b = at(t0 - 0.035, FRONT - 1.12, 0.016);
      if (!c.torn()) flower(c, "second", "heart", b.p, b.n, 0.042 * hs, hd, 0.4);
    },
  });

  registerPart({
    .id = "crestedhelm",
    .slot = "hat",
    .filed = filed("medieval-steam southseas"),
    .label = "Crested feather helmet",
    .about = "A close cap of basketwork netted all over with thousands of tiny red feathers, and over it from the brow to the nape a high crest of yellow ones: a chief's, worn with the cloak, and worth more than the war it is worn to.",
    .walks = {"gentry", "guard"},
    .channels = {{"main", {.label = "Red feathers", .color = "#b3271e", .kind = "fur"}}, {"crest", {.label = "Yellow feathers", .color = "#e6b42a", .kind = "fur"}}, {"dark", {.label = "Black feathers", .color = "#241a16", .kind = "fur"}}, {"trim", {.label = "Plaited edge", .color = "#a8794a", .kind = "straw"}}},
    .hat = HatDef{.line = 0.7, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.03) + 0.004;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, line - 0.014, g, {.tilt = -7});
      const List<V2> prof{{1.03, -0.012}, {1.075, 0.0}, {1.075, 0.045}, {1.01, 0.092}, {0.84, 0.132}, {0.58, 0.157}, {0.3, 0.17}, {0, 0.174}};
      lathe(c.m("main"), prof, m, hd, {.cols = 40});
      lathe(c.m("trim"), {{1.04, -0.016}, {1.095, -0.012}, {1.1, 0.002}, {1.076, 0.008}}, m, hd, {.cols = 40});
      const auto V = [&](double r, double a, double y) { return Vec3(r * cos(a), y, r * sin(a)).applyMatrix4(m); };
      // a black line under a yellow one, sweeping up on each side to the crest
      struct Stripe { Str ch; double h, w; };
      for (const double s : {1, -1}) for (const Stripe& e : {Stripe{"crest", 0.0, 0.0072}, Stripe{"dark", 0.013, 0.005}}) sweep(c.m(e.ch), points(spread(0, 1, 14), [&](double f) {
        const double y = 0.03 + e.h + 0.075 * pow(abs(2 * f - 1), 2);
        return V(radiusAt(prof, y) + 0.012, FRONT + s * lerp(0.16, PI - 0.16, f), y);
      }), e.w * hs, hd, {.cols = 6, .caps = true});
      // the crest: a thick fin that leans over the brow
      const int n = 26;
      List<Vec3> base, top;
      const Vec3 c0 = Vec3(0, 0.03, 0).applyMatrix4(m);
      for (int i = 0; i <= n; i++) {
        const double f = double(i) / n, b = lerp(-0.08, 1.02, f) * PI, y = 0.174 * sin(max(0, min(PI, b))), z = cos(b), rr = abs(z) < 0.02 ? 0 : z;
        const Vec3 p = Vec3(0, y, rr * min(1.08, max(abs(z) * 1.08, 0))).applyMatrix4(m), out = p.clone().sub(c0).setX(0).normalize();
        const double h = (c.torn() ? 0.6 : 1) * hs * (0.008 + 0.064 * pow(sin(PI * lerp(0.07, 0.97, pow(f, 0.85))), 0.8)) * (c.ragged() ? 1 - 0.3 * max(0, noise1(f * 17)) : 1);
        base.push_back(p.clone().addScaledVector(out, -0.006 * hs));
        top.push_back(p.clone().addScaledVector(out, h));
      }
      List<Vec3> middle;
      for (int i = 0; i <= n; i++) middle.push_back(base[i].clone().lerp(top[i], 0.5));
      sweep(c.m("crest"), middle, [&](double f) { const int i = static_cast<int>(round(f * n)); return V2{0.0135 * hs, base[i].distanceTo(top[i]) / 2}; }, hd, {.cols = 10, .caps = true, .up = X});
      for (const double s : {1, -1}) sweep(c.m("dark"), points(spread(2, n - 2, 12), [&](double k) { const int i = static_cast<int>(round(k)); return base[i].clone().lerp(top[i], 0.42).addScaledVector(X, s * 0.0128 * hs); }), 0.0026 * hs, hd, {.cols = 5, .caps = true});
    },
  });

  registerPart({
    .id = "leafvisor",
    .slot = "hat",
    .filed = filed("prehistoric-ancient medieval-modern southseas"),
    .label = "Plaited eye shade",
    .about = "A strip of green palm leaf plaited in five minutes into a band with a wide shade over the eyes and nothing on top: against the glare off the lagoon. Thrown away at sunset.",
    .walks = {"labourer", "traveller", "rogue", "townsfolk"},
    .channels = {{"main", {.label = "Palm leaf", .color = "#9aa552", .kind = "straw"}}, {"dark", {.label = "Darker strips", .color = "#6d7a35", .kind = "straw"}}},
    .hat = HatDef{.hair = "keep", .band = V2{-0.05, 0.02}},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, t0 = c.t.head.m("hatLine") - 0.03;
      const Skin& hd = c.rigid(Head);
      const auto over = [&c](double th, double t) { return hairOffsetAt(c, t, th) + 0.002; };
      hoop(c, "main", t0 - 0.022, t0 + 0.034, over, 0.0036, 40);
      for (const double s : {0, 1}) sweep(c.m("dark"), points(spread(0, TAU * (39.0 / 40), 40), [&](double a) { const double t = t0 + 0.006 + 0.016 * sin(a * 11 + s * PI); return onHead(c, t, a, (over(a, t) + 0.0046) / hs).p; }), 0.0032 * hs, hd, {.closed = true, .cols = 4});
      // the shade: longest before the eyes
      const double A = 1.32;
      const auto at = [&](double u, double v, double e) {
        const double x = u * 2 - 1, a = FRONT + x * A;
        const Pt s = onHead(c, t0 + 0.004, a, (over(a, t0) + 0.002) / hs);
        const Vec3 out = s.p.clone().sub(Vec3(0, 0, c.d.headZ)).setY(0).normalize();
        const double len = 0.102 * hs * pow(max(0, 1 - pow(abs(x), 2.4)), 0.6) * (c.torn() && x > 0.1 && x < 0.5 ? 0.45 : 1);
        return s.p.clone().addScaledVector(out, len * v).addScaledVector(Y, (-0.03 * v * hs - 0.012 * hs * v * v) * (1 - x * x * 0.5) + e + 0.003 * hs * sin(v * 9));
      };
      for (const double e : {0.0022, -0.0022}) sheet(c.m("main"), 6, 26, [&](double u, double v, Vec3& q) { q = at(v, u, e * hs); }, [&] { return hd; }, e > 0 ? Y : Vec3(0, -1, 0));
      sweep(c.m("dark"), points(spread(0.02, 0.98, 22), [&](double u) { return at(u, 1, 0); }), 0.0052 * hs, hd, {.cols = 6, .caps = true});
      for (const double v : {0.35, 0.68}) sweep(c.m("dark"), points(spread(0.06, 0.94, 20), [&](double u) { return at(u, v, 0.0036 * hs); }), 0.003 * hs, hd, {.cols = 4});
      for (int i = 1; i < 8; i++) sweep(c.m("dark"), points({0.05, 0.4, 0.7, 0.98}, [&](double v) { return at(double(i) / 8, v, 0.0036 * hs); }), 0.0026 * hs, hd, {.cols = 4});
      // the loose ends at the back
      if (!c.ragged()) for (const double s : {1, -1}) {
        const Vec3 q = onHead(c, t0, BACK + s * 0.08, (over(BACK, t0) + 0.006) / hs).p;
        sweep(c.m("main"), {q, q.clone().add(Vec3(s * -0.022 * hs, 0.022 * hs, -0.02 * hs)), q.clone().add(Vec3(s * -0.045 * hs, 0.022 * hs, -0.034 * hs))}, [&](double f) { return V2{0.0075 * hs * (1 - 0.7 * f), 0.0016 * hs}; }, hd, {.cols = 5, .caps = true, .up = Y});
      }
    },
  });

  registerPart({
    .id = "spinehelm",
    .slot = "hat",
    .filed = filed("medieval-steam southseas"),
    .label = "Helmet of a spiny fish",
    .about = "The skin of a porcupine fish, blown up, dried hard and set on the head over a cap of plaited fibre, its hundred spines standing out all round and its small fins still on: it is quite light, frightens children and turns a club once.",
    .walks = {"guard", "performer", "rogue"},
    .channels = {{"main", {.label = "Fish skin", .color = "#c9b27e", .kind = "leather"}}, {"spine", {.label = "Spines", .color = "#efe6cd", .kind = "plastic"}}, {"fin", {.label = "Fins", .color = "#8f7446", .kind = "leather"}}, {"lining", {.label = "Fibre cap", .color = "#8a6238", .kind = "straw"}}},
    .hat = HatDef{.line = 0.7, .hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.03) + 0.006;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, line - 0.012, g, {.tilt = -5});
      const List<V2> prof{{1.0, -0.006}, {1.1, 0.004}, {1.19, 0.04}, {1.18, 0.085}, {1.05, 0.128}, {0.8, 0.162}, {0.48, 0.182}, {0.18, 0.19}, {0, 0.191}};
      const auto V = [&](double r, double a, double y) { return Vec3(r * cos(a), y, r * sin(a)).applyMatrix4(m); };
      const Vec3 mid = V(0, 0, 0.05);
      lathe(c.m("main"), prof, m, hd, {.cols = 32});
      curtain(c, "lining", {.a0 = 62, .top = line - 0.02, .bottom = [&] { return c.t.head.sOf(c.t.head.m("chin")) + 0.03 * hs; }, .gap = [&] { return (g + 0.002) / hs; }, .thick = 0.006, .hang = 0.05, .rows = 8, .cols = 48, .rigid = true});
      sweep(c.m("lining"), points(spread(0, TAU * (31.0 / 32), 32), [&](double a) { return V(1.05, a, -0.003); }), 0.0062 * hs, hd, {.closed = true, .cols = 6});
      int i = 0;
      struct Ring { double y; int n; };
      for (const auto& [y, n] : List<Ring>{{0.022, 15}, {0.062, 15}, {0.103, 13}, {0.142, 10}, {0.172, 6}, {0.19, 1}}) for (int k = 0; k < n; k++) {
        i++;
        if (c.ragged() && c.rand(i) < (c.torn() ? 0.5 : 0.22)) continue;
        const double a = ((k + (n % 2 ? 0.5 : 0) + 0.2 * noise1(i)) / n) * TAU;
        const Vec3 p = V(n == 1 ? 0 : radiusAt(prof, y), a, y), out = p.clone().sub(mid).normalize();
        const double l = (0.034 + 0.008 * noise1(i * 3.7)) * hs;
        sweep(c.m("spine"), {p.clone().addScaledVector(out, -0.004 * hs), p.clone().addScaledVector(out, l * 0.4), p.clone().addScaledVector(out, l)}, [&](double f) { return 0.0056 * hs * (1 - 0.88 * f); }, hd, {.cols = 6, .caps = true});
      }
      // a fin on each side, a tail behind
      for (const double s : {1, -1}) {
        const Vec3 p = V(1.14, s > 0 ? 0 : PI, 0.05);
        const auto q = [&](double u, double v) { return p.clone().add(Vec3(s * (0.006 + 0.044 * v) * hs, (u - 0.5) * (0.026 + 0.034 * v) * hs, (-0.012 - 0.012 * v) * hs)); };
        for (const double f : {1, -1}) sheet(c.m("fin"), 3, 6, [&](double u, double v, Vec3& o) { o = q(u, v).addScaledVector(Z, f * 0.0018 * hs); }, [&] { return hd; }, Vec3(0, 0, f));
      }
      if (!c.torn()) {
        const Vec3 p = V(1.12, BACK, 0.035);
        const auto q = [&](double u, double v) { return p.clone().add(Vec3(0, (u - 0.5) * (0.02 + 0.05 * v) * hs, -0.052 * v * hs)); };
        for (const double f : {1, -1}) sheet(c.m("fin"), 3, 6, [&](double u, double v, Vec3& o) { o = q(u, v).addScaledVector(X, f * 0.0018 * hs); }, [&] { return hd; }, Vec3(f, 0, 0));
      }
    },
  });
}

// ---- over the shoulders, round the neck -------------------------------------------------------------------

void bringCloaks() {
  registerPart({
    .id = "feathercloak",
    .slot = "cape",
    .filed = filed("medieval-steam southseas"),
    .label = "Feather cloak",
    .about = "A half circle of fine netting covered edge to edge with red and yellow feathers no longer than a finger joint, crescents of the one on a field of the other: three generations caught the birds, plucked two feathers from each and let it go. The islands count their history by who wore which.",
    .walks = {"gentry", "guard", "performer"},
    .channels = {{"main", {.label = "Red feathers", .color = "#b3271e", .kind = "fur"}}, {"second", {.label = "Yellow feathers", .color = "#e6b42a", .kind = "fur"}}, {"dark", {.label = "Black feathers", .color = "#241a16", .kind = "fur"}}, {"lining", {.label = "Netting", .color = "#a8794a", .kind = "knit"}}, {"tie", {.label = "Cords", .color = "#c9a45a", .kind = "straw"}}},
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const Tube& t = c.t.torso;
      const Cloak k = cloak(c, "main", "lining", {.hemY = d.ankleY + d.legL * (c.torn() ? 0.44 : 0.28), .hemW = 0.34, .folds = 2, .foldDepth = 0.018, .lean = 0.04, .hemFn = [ragged = c.ragged()](double a) { return 1 - (ragged ? 0.05 * noise1(a * 7 + 3) : 0); }, .cols = 32});
      const Fn<Skin(double y)> skinOf = capeSkin(c);
      const auto by = [&](const Vec3& p) { return skinOf(p.y); };
      // a yellow crescent between the shoulders, points of yellow up from the hem, a black line round both
      const auto moon = [](double a, double v) {
        const double x = a * 0.36 * (0.62 + 0.38 * v), y = v * 0.95, r = hypot(x, y - 0.4), q = hypot(x, y - 0.28), z = v - 0.66 - 0.24 * abs(mod((a + 1) * 2.5, 1) * 2 - 1);
        return z > 0.05 ? "second" : z > -0.005 ? "dark" : r < 0.2 && q > 0.16 ? (r > 0.172 || q < 0.186 ? "dark" : "second") : "main";
      };
      const int R = 19, N = 25;
      for (int r = 0; r < R; r++) for (int i = 0; i < N; i++) {
        if (c.ragged() && c.rand(r * 27 + i) < (c.torn() ? 0.3 : 0.14)) continue;
        const double a = lerp(-0.96, 0.96, (i + (r % 2 ? 0.5 : 0) + 0.25) / N), v = 0.012 + (0.955 * r) / R;
        sweep(c.m(moon(a, v + 0.035)), points({0, 0.5, 1}, [&](double f) { return k.point(a, min(0.996, v + 0.068 * f), -0.0042 - 0.003 * sin(PI * f)); }), [](double f) { return V2{0.0142 * pow(sin(PI * lerp(0.22, 0.95, f)), 0.6), 0.0022}; }, by, {.cols = 4, .caps = true, .up = X});
      }
      c.loft("second", t, {.from = t.m("neckBase", -0.026), .to = t.m("neckBase", 0.012), .cols = 36, .steps = 4, .warp = [yoke = k.yoke](Vec3& p, double f, double th, double tt) { p = yoke(tt, th, 0.0028 + 0.0045 * sin(PI * f)); }, .tear = false});
      const Vec3 at = k.yoke(k.edge(FRONT) + 0.012 / t.length, FRONT, 0.007);
      const Skin& chest = c.rigid(Chest);
      if (c.torn()) return;
      ball(c.m("tie"), facing(at, Z, {0.0105, 0.0095, 0.0075}), chest, {.rows = 4, .cols = 8});
      for (const double s : {1, -1}) {
        sweep(c.m("tie"), {at, at.clone().add(Vec3(s * 0.04, 0.012, -0.006))}, 0.0042, chest, {.cols = 5});
        const Vec3 e = on(t, t.tOf(at.y - 0.1), FRONT - s * 0.1, k.gap - 0.004).p;
        sweep(c.m("tie"), {at, at.clone().lerp(e, 0.5).add(Vec3(0, 0, 0.002)), e}, 0.004, chest, {.cols = 5, .caps = true});
      }
    },
  });

  registerPart({
    .id = "leafcloak",
    .slot = "cape",
    .filed = filed("prehistoric | medieval-machine southseas eastasia"),
    .label = "Rain cloak of leaves",
    .about = "Three tiers of long dry leaves tied by the stalk onto a net, each tier hanging over the next like the thatch of a house, to the knee: it sheds a cloudburst, weighs nothing, and the wearer standing still in a field is a haystack.",
    .walks = {"labourer", "traveller", "rogue", "townsfolk"},
    .channels = {{"main", {.label = "Leaves", .color = "#b09a55", .kind = "straw"}}, {"second", {.label = "Darker leaves", .color = "#8a7840", .kind = "straw"}}, {"lining", {.label = "Netting", .color = "#6a5230", .kind = "knit"}}, {"tie", {.label = "Cords", .color = "#8a6238", .kind = "straw"}}},
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const Tube& t = c.t.torso;
      const Cloak k = cloak(c, "second", "lining", {.hemY = d.ankleY + d.legL * (c.torn() ? 0.62 : 0.5), .hemW = 0.33, .folds = 1, .foldDepth = 0.014, .lean = 0.05, .hemFn = [ragged = c.ragged()](double a) { return 1 - 0.03 * abs(mod(a * 12 + 24, 1) * 2 - 1) - (ragged ? 0.06 * noise1(a * 7 + 3) : 0); }, .cols = 28});
      const Fn<Skin(double y)> skinOf = capeSkin(c);
      const auto by = [&](const Vec3& p) { return skinOf(p.y); };
      const double tiers[] = {0.02, 0.27, 0.52};
      for (int r = 0; r < 3; r++) for (int i = 0; i < 19; i++) {
        if (c.ragged() && c.rand(r * 20 + i) < (c.torn() ? 0.4 : 0.2)) continue;
        const double v0 = tiers[r], a = lerp(-0.96, 0.96, (i + (r % 2 ? 0.5 : 0.2)) / 19.2), len = 0.36 + 0.05 * noise1(i * 2.1 + r * 5);
        sweep(c.m((i + r) % 3 == 1 ? "second" : "main"), points({0, 0.3, 0.65, 0.88, 1}, [&](double f) { return k.point(a + 0.02 * f * sin(i * 2.2), min(1.0, v0 + len * f), -0.005 - 0.013 * f * (r < 2 ? 1 : 0.6)); }), [](double f) { return V2{0.0185 * pow(max(0, sin(PI * lerp(0.3, 0.98, f))), 0.55), 0.003}; }, by, {.cols = 5, .caps = true, .up = X});
      }
      c.loft("tie", t, {.from = t.m("neckBase", -0.02), .to = t.m("neckBase", 0.013), .cols = 36, .steps = 4, .warp = [yoke = k.yoke](Vec3& p, double f, double th, double tt) { p = yoke(tt, th, 0.0028 + 0.006 * sin(PI * f)); }, .tear = false});
      const Vec3 at = k.yoke(k.edge(FRONT) + 0.012 / t.length, FRONT, 0.007);
      const Skin& chest = c.rigid(Chest);
      if (c.torn()) return;
      ball(c.m("tie"), facing(at, Z, {0.0105, 0.0095, 0.0075}), chest, {.rows = 4, .cols = 8});
      for (const double s : {1, -1}) sweep(c.m("tie"), {at, at.clone().add(Vec3(s * 0.04, 0.012, -0.006))}, 0.0042, chest, {.cols = 5});
    },
  });

  registerPart({
    .id = "pearlshell",
    .slot = "neck",
    .filed = filed("medieval-steam southseas"),
    .label = "Pearl-shell breastplate",
    .about = "A crescent cut from one great pearl shell and polished until it holds the light like water, a pattern of birds and waves scratched into it and filled with soot, hung on a cord of plaited hair with a row of small shells: it was someone's father's, and his father's.",
    .walks = {"gentry", "guard", "performer", "learned"},
    .channels = {{"main", {.label = "Pearl shell", .color = PEARL, .kind = "plastic"}}, {"mark", {.label = "Scratched pattern", .color = "#3a2a20"}}, {"cord", {.label = "Plaited cord", .color = "#2f221a", .kind = "braid"}}, {"shell", {.label = "Small shells", .color = "#e8dcc0", .kind = "plastic"}}, {"ink", {.label = "Slits", .color = INK.color, .kind = INK.kind, .opacity = INK.opacity, .ink = INK.ink}}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, g = topLayer(c) + 0.0045, W = 0.5, y0 = t.m("chest", 0.03);
      const Ease ease = topEase(c);
      const auto up = [&](double x) { return y0 + (0.012 - 0.05 * sqrt(max(0, 1 - x * x))) / L; };
      const auto lo = [&](double x) { return y0 + (0.01 - (c.torn() && x > 0.35 ? 0.05 : 0.118) * sqrt(max(0, 1 - x * x))) / L; };
      const auto flat = [&](double th, double tt) { return g + ease(th, tt) + 0.0035 * (1 - pow((th - FRONT) / W, 2)); };
      const auto P = [&](double x, double v, double e) {
        const double th = FRONT + x * W, tt = lerp(lo(x), up(x), v);
        Vec3 q, n;
        t.surf(tt, th, q, n);
        return q.addScaledVector(n, flat(th, tt) + e);
      };
      const Skin own = skinAt(t, y0);
      sheet(c.m("main"), 6, 22, [&](double u, double v, Vec3& q) { q = P((v * 2 - 1) * 0.995, u, 0.0052); }, [&] { return own; }, Z);
      List<Vec3> rim;
      for (int i = 0; i <= 18; i++) rim.push_back(P(sin(((double(i) / 18) * 2 - 1) * 1.5), 0, 0.0026));
      for (int i = 17; i > 0; i--) rim.push_back(P(sin(((double(i) / 18) * 2 - 1) * 1.5), 1, 0.0026));
      sweep(c.m("main"), rim, 0.0048, own, {.closed = true, .cols = 6});
      if (!c.ragged()) {
        List<Vec3> waves;
        for (const double x : spread(-0.86, 0.86, 26)) waves.push_back(P(x, 0.3 + (waves.size() % 2 ? 0.14 : -0.04), 0.0056));
        sweep(c.m("mark"), waves, 0.0019, own, {.cols = 4});
        for (const double x : {-0.55, 0.0, 0.55}) sweep(c.m("mark"), {P(x - 0.09, 0.8, 0.0058), P(x, 0.68, 0.0058), P(x + 0.09, 0.8, 0.0058)}, 0.0021, own, {.cols = 4, .caps = true});
      }
      // the cord from its horns round the neck
      const double nb = t.m("neckBase", -0.002);
      const auto lies = [&](double th, double tt) { return g + ease(th, tt) + 0.002; };
      const auto cord = [&](double s, double f) { return V2{lerp(up(0.96), nb, pow(f, 0.8)), FRONT + s * lerp(W * 0.96, 1.3, pow(f, 1.5))}; };
      for (const double s : {1, -1}) piping(c, "cord", t, [&](double f) { return cord(s, f); }, lies, 0.0046, 14, 6);
      piping(c, "cord", t, [&](double f) { return V2{nb, FRONT + 1.3 + (TAU - 2.6) * f}; }, lies, 0.0046, 20, 6);
      for (const double s : {1, -1}) for (int i = 0; i < 4; i++) {
        if (c.ragged() && i % 2) continue;
        const auto [tt, th] = cord(s, 0.16 + 0.2 * i);
        const Pt q = on(t, tt, th, g + ease(th, tt) + 0.005);
        cowrie(c, q.p, q.n, Y, own, 1.7);
      }
    },
  });
}

// ---- limbs, hip and back --------------------------------------------------------------------------------

void bringTheRest() {
  registerPart({
    .id = "tuskarmlet",
    .slot = "arms",
    .filed = filed("prehistoric | medieval-steam southseas"),
    .label = "Tusk armlet and shell rings",
    .about = "A plaited band on the left upper arm with a boar's tusk curling round it and a tuft of feathers, and three white rings cut from giant clam on the right wrist, which went on when the hand was small and do not come off.",
    .walks = {"guard", "gentry", "rogue", "performer", "labourer"},
    .channels = {{"main", {.label = "Plaited band", .color = "#8a6238", .kind = "straw"}}, {"tusk", {.label = "Tusk", .color = "#efe4c8", .kind = "plastic"}}, {"ring", {.label = "Shell rings", .color = "#f1ece2", .kind = "plastic"}}, {"feather", {.label = "Feathers", .color = "#b3271e"}}},
    .build = [](Ctx& c) {
      const Tube& arm = c.t.armL;
      const double AL = arm.length, u = armGap(c) + 0.002, w = armGapH(c, true) + 0.004;
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("arm", side);
        if (sgn < 0) {
          for (int i = 0; i < (c.torn() ? 1 : 3); i++) piping(c, "ring", tube, [&](double f) { return V2{arm.m("wrist", -0.016 - i * 0.019 - 0.002 * cos(f * TAU + i)), f * TAU}; }, w, 0.0078, 28, 8);
          return;
        }
        const double b = arm.m("bicep", 0.005);
        const Skin s = skinAt(tube, b);
        band(c, "main", tube, b - 0.017 / AL, b + 0.017 / AL, u - 0.001, 0.0036);
        for (const double k : {0, 1}) piping(c, "main", tube, [&](double f) { return V2{b + (0.0095 * sin(f * TAU * 8 + k * PI)) / AL, f * TAU}; }, [&](double th) { return u + 0.004 + 0.002 * cos(th * 8 + k * PI); }, 0.0048, 48, 5);
        // the tusk goes three quarters round, thickest behind
        if (!c.torn()) sweep(c.m("tusk"), points(spread(0, 1, 16), [&](double f) { return on(tube, b + (0.004 - 0.02 * f * f) / AL, (-50 + 250 * f) * DEG, u + 0.0125 + 0.006 * f * f).p; }), [](double f) { return 0.0076 * pow(1 - 0.92 * f, 0.6); }, s, {.cols = 8, .caps = true});
        for (const double a : {-30, 0, 30}) {
          if (c.ragged() && a > -30) continue;
          const Pt q = on(tube, b + 0.012 / AL, a * DEG, u + 0.006);
          feather(c, {.blade = "feather"}, q.p, Vec3(0, -1, 0).addScaledVector(q.n, 0.35).normalize(), Vec3().crossVectors(Y, q.n).normalize(), 0.085, 0.0115, q.n.clone().multiplyScalar(-0.25), s);
        }
      });
    },
  });

  registerPart({
    .id = "leafanklets",
    .slot = "legs",
    .filed = filed("prehistoric | medieval-machine southseas africa"),
    .label = "Anklets of leaves",
    .about = "Bunches of long leaves tied round both legs under the knee, hanging over the shin: they hiss together with every stamp of forty feet, and that is half of the music.",
    .walks = {"performer", "guard", "rogue"},
    .channels = {{"main", {.label = "Leaves", .color = LEAF}}, {"second", {.label = "Pale leaves", .color = "#b9b05a"}}, {"cord", {.label = "Cord", .color = "#8a6238", .kind = "straw"}}},
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double L = leg.length, g = shinGap(c) + 0.001, t0 = leg.m("knee", 0.075);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const Skin s = skinAt(tube, t0);
        const int n = 16;
        for (int r = 0; r < 2; r++) for (int i = 0; i < n; i++) {
          if (c.ragged() && c.rand(i + r * 20 + (sgn > 0 ? 50 : 0)) < (c.torn() ? 0.55 : 0.25)) continue;
          const double a = ((i + r / 2.0) / n) * TAU, len = (r ? 0.12 : 0.17) + 0.02 * noise1(i * 3.3 + r), e = r ? 0.016 : 0.005;
          const auto P = [&](double f, double off) {
            Vec3 p, out;
            tube.surf(t0 + (len * f) / L, a + 0.05 * sin(i * 2 + f), p, out);
            return p.addScaledVector(out, g + off);
          };
          sweep(c.m((i + r) % 3 ? "main" : "second"), {P(0, 0.003 + e * 0.4), P(0.35, 0.006 + e), P(0.75, 0.011 + e * 1.4), P(1, 0.017 + e * 1.8)}, [](double f) { return V2{0.0145 * pow(max(0, sin(PI * lerp(0.25, 0.98, f))), 0.6), 0.0024}; }, s, {.cols = 5, .caps = true, .up = Vec3(-sin(a), 0, cos(a))});
        }
        for (const double h : {0.0, 0.011}) piping(c, "cord", tube, [&](double f) { return V2{t0 + (h - 0.004) / L, f * TAU}; }, g + 0.014, 0.0052, 26, 6);
      });
    },
  });

  registerPart({
    .id = "wavydagger",
    .slot = "hip",
    .filed = filed("medieval-machine southseas"),
    .label = "Wavy dagger in a sash",
    .about = "A dagger whose blade runs in waves like a snake in water, in a slim wooden sheath with a mouth carved like the hull of a boat, pushed slantwise into a silk sash; the grip is a small bent figure that nobody will tell you the name of. It is asked before a wedding and before a murder.",
    .walks = {"gentry", "guard", "rogue", "performer", "traveller", "townsfolk"},
    .keeps = {{"hipR", "dagger"}},
    .channels = {{"strap", {.label = "Sash", .color = "#8a2f4a"}}, {"sheath", {.label = "Sheath", .color = "#8a5a32", .kind = "plastic"}}, {"metal", {.label = "Fittings", .color = "#d9ad4a", .kind = "metal"}}, {"grip", {.label = "Grip", .color = "#3f2718", .kind = "plastic"}}, {"blade", {.label = "Blade", .color = "#8f959a", .kind = "metal"}}},
    .build = [](Ctx& c) {
      const BeltAt at = hipHang(c, "strap", 0, 0.004);
      const Skin& hips = c.rigid(Hips);
      const double th = FRONT + 0.62;
      const Pt top = hung(c, at, th, 0.012, 0.0125);
      const Vec3 out = top.n, side = Vec3().crossVectors(Y, out).normalize(), down = Y.clone().multiplyScalar(-0.88).addScaledVector(side, 0.47).normalize(), wide = Vec3().crossVectors(down, out).normalize();
      const auto P = [&](double y, double w = 0, double o = 0) {
        const Vec3 p = top.p.clone().addScaledVector(down, y).addScaledVector(wide, w);
        return y > 0 ? overSkirts(c, p, 0.01 + o) : p.clone().addScaledVector(out, o);
      };
      const bool bare = c.torn() || !c.home("hipR");
      sweep(c.m("sheath"), points(spread(bare ? 0.02 : 0, 1, 8), [&](double f) { return P(f * 0.27); }), [](double f) { return V2{0.0145 * (1 - 0.35 * f), 0.0078 * (1 - 0.3 * f)}; }, hips, {.cols = 9, .caps = true, .up = wide});
      // the mouth like a boat, higher at one end
      sweep(c.m("sheath"), {P(-0.018, -0.056), P(-0.004, -0.034), P(0.004, 0), P(-0.002, 0.034), P(-0.024, 0.05)}, [](double f) { return V2{0.0145 * pow(sin(PI * lerp(0.1, 0.92, f)), 0.7), 0.0098}; }, hips, {.cols = 9, .caps = true, .up = down});
      if (!c.ragged()) for (const double y : {0.05, 0.255}) {
        const double f = y / 0.27;
        sweep(c.m("metal"), {P(y - 0.009), P(y + 0.009)}, Girth(0.0165 * (1 - 0.35 * f), 0.0096 * (1 - 0.3 * f)), hips, {.cols = 9, .caps = true, .up = wide});
      }
      const auto dagger = [&](const Mat4&) {
        ball(c.m("metal"), facing(P(-0.024), down, {0.0125, 0.0125, 0.0085}), hips, {.rows = 5, .cols = 10});
        sweep(c.m("grip"), {P(-0.026), P(-0.052), P(-0.076, 0.004), P(-0.094, 0.018), P(-0.1, 0.034)}, [](double f) { return V2{0.0092 + 0.0052 * sin(PI * min(1, f * 1.25)), 0.0088 + 0.002 * f}; }, hips, {.cols = 9, .caps = true, .up = wide});
        if (!c.alone.empty()) for (const double o : {1, -1}) sheet(c.m("blade"), 2, 22, [&](double u, double v, Vec3& p) {
          const double y = u * 0.255;
          p = P(max(0.0001, y), 0.0075 * sin(u * 22) * (1 - u) + (v * 2 - 1) * 0.0115 * (1 - pow(u, 4)), o * 0.0022 * (1 - abs(v * 2 - 1)));
        }, [&] { return hips; }, out.clone().multiplyScalar(o));
      };
      c.keep("hipR", {.bone = Hips, .at = P(-0.06), .y = down, .z = side.clone().negate(), .pull = {0, -0.15, 0}}, c.torn() ? Fn<void(const Mat4&)>() : Fn<void(const Mat4&)>(dagger));
      hanger(c, "strap", at, th, 0.013);
    },
  });

  registerPart({
    .id = "carvedpaddle",
    .slot = "back",
    .filed = filed("medieval-modern southseas"),
    .label = "Carved paddle",
    .about = "A paddle of dark wood with a blade like a leaf, waves and birds cut into it and rubbed with lime, a small crutch at the head for the upper hand, slung across the back on a cord: whoever has their own is crew, and is fed.",
    .walks = {"labourer", "traveller", "rogue", "guard", "performer", "gentry"},
    .channels = {{"main", {.label = "Wood", .color = "#6a3f24", .kind = "plastic"}}, {"mark", {.label = "Carving", .color = "#e9dfc8"}}, {"cord", {.label = "Bindings", .color = "#c9a45a", .kind = "straw"}}, {"strap", {.label = "Strap", .color = "#8a6238", .kind = "straw"}}, {"buckle", {.label = "Toggle", .color = PEARL, .kind = "plastic"}}},
    .build = [](Ctx& c) {
      const Skin& chest = c.rigid(Chest);
      const double s = min(1.08, backScale(c));
      baldric(c, "strap", "buckle", 0.013);
      const Mat4 M = slung(c, 0.02, -0.02, 0).multiply(xf({0, 0, -0.006}, {0, 180 * DEG, 0})).multiply(xf({0, 0, 0}, {0, 0, -37 * DEG}, s));
      const auto P = [&](double x, double y, double z = 0) { return Vec3(x, y, z).applyMatrix4(M); };
      const Vec3 rt = Vec3(1, 0, 0).transformDirection(M);
      const double B = 0.36;
      const auto wide = [](double f) { return 0.074 * pow(max(0, sin(PI * pow(lerp(0.035, 0.985, f), 0.72))), 0.75); };
      // the blade hangs down, its shaft goes up over the shoulder
      sweep(c.m("main"), points(spread(0, 1, 14), [&](double f) { return P(0, -0.06 - B * f, 0.004 * sin(PI * f)); }), [&](double f) { return V2{max(0.0075, wide(f)) * s, (0.0115 - 0.005 * f) * s}; }, chest, {.cols = 12, .caps = true, .up = rt});
      sweep(c.m("main"), {P(0, -0.11), P(0, 0.12), P(0, c.torn() ? 0.2 : 0.4)}, [&](double f) { return (0.0135 - 0.0015 * f) * s; }, chest, {.cols = 9, .caps = true});
      if (!c.torn()) {
        sweep(c.m("main"), {P(-0.044, 0.392), P(-0.02, 0.404), P(0.02, 0.404), P(0.044, 0.392)}, [&](double f) { return (0.0098 + 0.003 * sin(PI * f)) * s; }, chest, {.cols = 8, .caps = true});
        for (const double y : {0.35, 0.33}) sweep(c.m("cord"), points(spread(0, TAU * (11.0 / 12), 12), [&](double a) { return P(cos(a) * 0.0138, y, sin(a) * 0.0138); }), 0.0036 * s, chest, {.closed = true, .cols = 5});
      }
      // waves cut across the blade and a bird above them
      const auto face = [&](double x, double f) { return P(x, -0.06 - B * f, 0.0125 - 0.005 * f + 0.004 * sin(PI * f) - 0.0085 * pow(x / max(0.02, wide(f)), 2)); };
      for (const double f : {0.36, 0.52, 0.68}) {
        if (c.ragged() && f > 0.6) continue;
        List<Vec3> wave;
        for (const double x : spread(-1, 1, 13)) wave.push_back(face(x * wide(f) * 0.72, f + (wave.size() % 2 ? 0.022 : -0.022)));
        sweep(c.m("mark"), wave, 0.0028 * s, chest, {.cols = 4});
      }
      sweep(c.m("mark"), {face(-0.028, 0.2), face(-0.012, 0.235), face(0, 0.215), face(0.012, 0.235), face(0.028, 0.2)}, 0.003 * s, chest, {.cols = 4, .caps = true});
      sweep(c.m("mark"), {face(0, 0.26), face(0, 0.31)}, 0.003 * s, chest, {.cols = 4, .caps = true});
    },
  });
}

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

}  // namespace

/** Islands and harbours of the south seas. (The Boatman is in `nations.cpp`.) */
const Named<FlexoidConfig>& SOUTHSEAS_PRESETS() {
  static const Named<FlexoidConfig> all{
    // forty islands, one cloak, and nobody may step on its shadow
    {"Reefchief", {
      .age = "adult",
      .build = "heavy",
      .features = "broad",
      .body = {{"height", 1.86}, {"shoulders", 1.08}},
      .colors = {{"skin", "#8f5a38"}, {"hair", "#15100d"}, {"eyes", "#2a1c12"}},
      .face = {.mouth = "neutral", .brows = "thick", .lines = "light"},
      .parts = {{"hair", "curls"}, {"hat", "crestedhelm"}, {"bottom", "barkkilt"}, {"cape", "feathercloak"}, {"neck", "pearlshell"}, {"arms", "tuskarmlet"}},
    }},
    // looks like something out of the sea, and means to
    {"Clubbearer", {
      .build = "athletic",
      .features = "square",
      .body = {{"height", 1.8}, {"shoulders", 1.08}},
      .colors = {{"skin", "#a06a42"}, {"hair", "#15100d"}, {"eyes", "#2a1c12"}},
      .face = {.mouth = "neutral", .brows = "angry", .eyes = "narrow", .stubble = "light"},
      .parts = {{"hair", "short"}, {"hat", "spinehelm"}, {"top", "fibrearmour"}, {"bottom", "barkkilt"}, {"boots", "cordsandals"}, {"back", "carvedpaddle"}},
    }},
    // three ships, two husbands, and the only honest scales in the harbour
    {"Shipmistress", {
      .age = "adult",
      .build = "average",
      .frame = "feminine",
      .features = "fine",
      .body = {{"height", 1.62}},
      .colors = {{"skin", "#b07c50"}, {"hair", "#120d0b"}, {"eyes", "#2a1c12"}, {"mouth", "#a0403c"}},
      .face = {.mouth = "smile", .brows = "thin", .lashes = "full"},
      .parts = {{"hair", "bun"}, {"top", "pinnedjacket"}, {"bottom", "sarong"}, {"boots", "sandals"}, {"hip", "wavydagger"}, {"ears", "hoop"}},
    }},
    // finds an island by the colour under a cloud
    {"Starpilot", {
      .age = "elder",
      .build = "average",
      .features = "long",
      .body = {{"height", 1.76}},
      .colors = {{"skin", "#7d4c2e"}, {"hair", "#ddd7cb"}, {"eyes", "#2a1c12"}},
      .face = {.mouth = "smile", .brows = "soft", .lines = "heavy"},
      .parts = {
        {"hair", "curls"},
        {"beard", "full"},
        {"top", "barkponcho"},
        {"bottom", dyed("barkkilt", {{"main", "#8f6a45"}, {"stamp", "#3a2418"}, {"dark", "#e0cda4"}})},
        {"neck", "toothnecklace"},
        {"back", "carvedpaddle"},
      },
    }},
  };
  return all;
}

}  // namespace fx::parts

namespace fx { void bring_parts_southseas() { parts::bringTops(), parts::bringLegs(), parts::bringHats(), parts::bringCloaks(), parts::bringTheRest(); } }
