#include "salon.h"

#include "../config.h"
#include "../core/prims.h"
#include "back.h"
#include "bottoms.h"
#include "capes.h"
#include "casual.h"
#include "drape.h"
#include "gear.h"
#include "hair.h"
#include "hats.h"
#include "homelands.h"
#include "modern.h"
#include "tops.h"

/**
 * Two hundred years of dressing to be seen: the hips a door had to be widened for and the tail a chair had to be bought
 * for, a hussar in more braid than cloth, the coat with three capes, a nurse, a golfer, a student in a duffel coat, a
 * jacket won at school, tartan with zips in it and shoulders for the boardroom.
 */
namespace fx::parts {

using gear::on;
using hats::gapOf;
using tops::Fit;

namespace {

/** `[one, ...more, ...last]`: what a part covers. */
List<Cover> all(const Cover& one, const List<Cover>& more = {}, const List<Cover>& last = {}) {
  List<Cover> l{one};
  l.insert(l.end(), more.begin(), more.end());
  l.insert(l.end(), last.begin(), last.end());
  return l;
}
/** The gap of cloth that lies `more` over another, as a loft takes it. */
Off over(const Fit& fit, double more = 0) { return [=](double, double th, double tt) { return fit(th, tt) + more; }; }
/** The same for what is drawn on it. */
Over above(const Fit& fit, double more) { return [=](double th, double tt) { return fit(th, tt) + more; }; }
/** A ball pressed into a plate with four sides. */
void squared(Vec3& q) { q.multiplyScalar(1 / max(abs(q.x), abs(q.y), 0.7)); }

/** A lozenge that lies on a tube: `hy` high (metres either way), `ha` wide (radians either way). */
void lozenge(Ctx& c, const Str& channel, const Tube& tube, double t, double th, double hy, double ha, const Fit& off) {
  const double L = tube.length;
  c.loft(channel, tube, {.from = t - hy / L, .to = t + hy / L, .rows = 6, .cols = 4, .theta = V2{-1, 1}, .warp = [=, &tube](Vec3& p, double, double u, double tt) {
    const double w = ha * max(0.02, 1 - abs((tt - t) * L) / hy), a = th + u * w;
    p.copy(on(tube, tt, a, off(a, tt)).p);
  }, .tear = false});
}

/** Rows of braid across the breast from a middle row of buttons, each with a loop at its end. */
void frogs(Ctx& c, const Str& braid, const Str& knob, double t0, double t1, int n, const Fn<double(double f)>& wide, const Fit& off) {
  const Tube& t = c.t.torso;
  const double L = t.length;
  for (int i = 0; i < n; i++) {
    const double f = i / (n - 1.0), y = lerp(t0, t1, f), w = wide(f);
    const bool lost = c.ragged() && i % 4 == 2;
    for (const double s : {1, -1}) {
      if (lost && s > 0) continue;
      // out in a pair of cords, round a loop at the end and back
      piping(c, braid, t, [&](double k) {
        const double u = k < 0.5 ? k * 2 : 2 - k * 2, up = (k < 0.5 ? 1 : -1) * (0.0032 + 0.0048 * smoothstep(0.78, 0.93, u)) * (u > 0.995 ? 0 : 1);
        return V2{y + up / L, FRONT + s * (0.03 + w * u)};
      }, above(off, 0.0016), 0.0036 * 0.86, 28, 5);
      if (i % 2 == 0) button(c, knob, y, FRONT + s * (w * 0.55), off(FRONT + s * w * 0.55, y) + 0.0054, 0.0056);
    }
    button(c, knob, y, FRONT, off(FRONT, y) + 0.0054, 0.0066);
  }
}

/** A ring of cloth over the shoulders, open down the front, `drop` long and `gap` off the body. */
void shoulderCape(Ctx& c, const Str& channel, const Str& ink, double drop, double gap, double seed = 0) {
  const Drape dr = drape(c, gap, gap + 0.002, 0.098);
  const auto reach = [&](double phi) { return drop * (1 - 0.1 * abs(cos(phi)) + 0.08 * near(phi, BACK, 1.2)) - (c.ragged() ? 0.02 * abs(noise1(phi * 6 + seed)) : 0); };
  drapeSheet(c, channel, dr, [](double) { return 0.01; }, reach, [](double phi, double v) { return 0.002 * sin(v * 5 + 2 * cos(phi * 3)) * v; }, {.rows = 9, .cols = 72, .lip = 0.005});
  const auto skin = [&](const Vec3& q) { return dr.skin(q); };
  List<Vec3> edge, foot;
  for (const double s : spread(0.02, reach(FRONT), 9)) edge.push_back(dr.at(FRONT, s, 0.0012));
  sweep(c.m(ink), edge, 0.0022, skin, {.cols = 4});
  for (const double u : spread(0, 1, 60)) {
    const double phi = drapePhi(u);
    foot.push_back(dr.at(phi, reach(phi) - 0.012, 0.0012));
  }
  sweep(c.m(ink), foot, 0.0012, skin, {.closed = true, .cols = 3});
}

// ---- hoops, braid and capes ---------------------------------------------------------------------------

void bringOldOrder() {
  registerPart({
    .id = "panniergown",
    .slot = "top",
    .filed = filed("sail europe"),
    .label = "Gown with side hoops",
    .about = "A gown of flowered silk over hoops that hold it out at the hips on both sides and let it fall flat before and behind, open in front over a frilled petticoat, a ladder of bows down the bodice and three falls of lace at each elbow. Its wearer goes through a door sideways and is announced first.",
    .walks = {"gentry", "performer"},
    .frame = "feminine",
    .tags = {"skirted", "lowneck", "halfsleeves", "thicksleeves"},
    .channels = {{"main", {.label = "Silk", .color = "#8fb0b4", .kind = "felt"}}, {"petticoat", {.label = "Petticoat", .color = "#efe3cc"}}, {"bow", {.label = "Bows", .color = "#c4637a"}}, {"lace", {.label = "Lace", .color = "#f6f1e6"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.0014, waist = t.m("waist", -0.02), chest = t.m("chest", 0.03);
      const Fit fit = [=] { return O; };
      underBriefs(c, "petticoat");
      const Line neck = [&t](double th) { return t.m("neckBase", -0.034 - 0.05 * smoothstep(0.3, 0.55, near(th, FRONT, 1.05)) - 0.02 * near(th, BACK, 1.0)); };
      bodice(c, "main", waist, neck, O);
      // a frill of lace round the neck
      c.loft("lace", t, {.from = [=](double th) { return neck(th) - 0.012 / L; }, .to = [=](double th) { return neck(th) + 0.01 / L; }, .rows = 4, .cols = 72, .offset = [=](double k, double th) { return O + 0.0015 + 0.005 * k + 0.0022 * k * sin(th * 26); }, .lipEnd = 0.002, .tear = false});
      // the stomacher runs to a point below the waist, the bows sit on it the smaller the lower
      c.loft("petticoat", t, {.from = waist - 0.045 / L, .to = [=](double th) { return neck(th) - 0.004 / L; }, .rows = 18, .cols = 10, .theta = V2{-1, 1}, .warp = [=, &t](Vec3& p, double, double u, double tt) {
        const double half = lerp(0.08, 0.44, smoothstep(waist - 0.045 / L, chest, tt));
        p.copy(on(t, tt, FRONT + u * half, O + 0.0036 + 0.004 * smoothstep(waist + 0.01 / L, waist - 0.045 / L, tt)).p);
      }, .tear = false});
      for (int i = 0; i < 4; i++) {
        if (c.ragged() && i == 2) continue;
        const double y = lerp(t.m("chest", 0.012), waist + 0.016 / L, i / 3.0), s = 0.026 - 0.004 * i;
        const Pt q = on(t, y, FRONT, O + 0.0072);
        const Skin sk = skinAt(t, y);
        for (const double e : {1, -1}) {
          ball(c.m("bow"), facing(q.p + Vec3(e * s * 0.95, 0.002, -0.0012), q.n, {s, s * 0.55, 0.0056}, e * 0.24), sk, {.rows = 4, .cols = 9});
          sweep(c.m("bow"), {q.p, q.p + Vec3(e * s * 0.45, -s * 0.9, 0.001), q.p + Vec3(e * s * 0.7, -s * 1.35, 0)}, Girth(0.0056, 0.0016), sk, {.cols = 5, .caps = true, .up = q.n});
        }
        ball(c.m("bow"), facing(q.p.clone().addScaledVector(q.n, 0.002), q.n, {0.0066, 0.0078, 0.0056}), sk, {.rows = 4, .cols = 7});
      }
      bustLines(c, "ink", fit, {.under = false});
      torsoStrokes(c, "ink", O + 0.0005, {{waist + 0.01 / L, t.m("chest", 0.01), 0.2, 0.42}}, {.taper = false}, BACK);
      // the hoops: out at the hips to left and right, flat in front and behind
      const double top = t.sOf(waist);
      SkirtOpts shape{.top = top, .hem = c.torn() ? 0.18 : 0.02, .offset = O + 0.004, .flare = 0.34, .pleats = 0, .rows = 22, .cols = 64, .stiff = 0.16, .bloom = 0.0, .over = [=](double th, double y) { return O + 0.004 + (0.03 + 0.17 * pow(abs(cos(th)), 1.5)) * smoothstep(top + 0.005, top - 0.1, y); }, .clear = 0.05};
      if (c.ragged()) shape.hemFn = [](double th) { return -0.03 * abs(sin(th * 4)); };
      skirt(c, "petticoat", shape.with({.theta = V2{FRONT - 0.62, FRONT + 0.62}, .cols = 18}));
      // two flounces on the petticoat
      for (const V2& range : {V2{0.66, 0.78}, V2{0.84, 0.985}}) skirt(c, "lace", shape.with({.pleats = 30, .pleatDepth = 0.007, .theta = V2{FRONT - 0.56, FRONT + 0.56}, .cols = 30, .range = range, .extra = 0.005, .lip = 0.004}));
      skirt(c, "main", shape.with({.theta = V2{FRONT + 0.46, FRONT + TAU - 0.46}, .extra = 0.006, .lip = 0.005}));
      // its edges are gathered up in a ribbon, bows at the bend
      for (const V2& edge : {V2{FRONT + 0.45, FRONT + 0.53}, V2{FRONT - 0.53, FRONT - 0.45}}) skirt(c, "bow", shape.with({.theta = edge, .cols = 2, .extra = 0.0088, .lip = 0}));
      skirtLines(c, "ink", shape.with({.extra = 0.006}), spread(FRONT + 0.95, FRONT + TAU - 0.95, 9), {0.03, 0.6}, 0.0055);
      // sprigs in the silk
      skirt(c, "main", shape.with({.sewn = [&c](const Sewn& at) {
        for (int i = 0; i < 34; i++) {
          const double th = FRONT + 0.66 + (TAU - 1.32) * mod(i * 0.618, 1), v = 0.2 + 0.72 * c.rand(i);
          if (c.ragged() && i % 4 == 0) continue;
          const Stitch m = at(th, v, 0.0092);
          for (int k = 0; k < 3; k++) {
            const double a = (k / 3.0) * TAU + i;
            ball(c.m(k ? "bow" : "lace"), facing(m.p + Vec3(cos(a), sin(a), 0).multiplyScalar(0.0085), m.n, {0.0082, 0.0082, 0.002}), m.s, {.rows = 3, .cols = 6});
          }
        }
      }, .unseen = true}));
      // sleeves to the elbow and the falls of lace
      const double end = arm.m("elbow", 0.0);
      const Fit sl = fitted(c, O, {.tight = 0.003, .slack = 0.005});
      fittedSleeves(c, "main", end, sl, {.lip = 0.003, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        for (int i = 0; i < (c.ragged() ? 2 : 3); i++) {
          const double a = end - (0.006 - 0.004 * i) / AL, b = end + (0.05 + 0.032 * i) / AL;
          c.loft("lace", tube, {.from = a, .to = [=](double th) { return lerp(a, b, 0.72 + 0.28 * near(th, 270 * DEG, 1.6)); }, .rows = 6, .cols = 44, .offset = [=](double k, double th) { return sl(th, end) + 0.0042 - 0.0012 * i + (0.03 - 0.007 * i) * k + 0.003 * k * sin(th * 11 + i); }, .lipEnd = 0.002, .tear = false});
        }
        band(c, "bow", tube, end - 0.016 / AL, end - 0.002 / AL, sl(0, end) + 0.003, 0.003);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.02), c.t.torso.m("collar", -0.09)), underBriefsCovers(c), armCover(c.t.armL.m("elbow", 0.0))); },
  });

  registerPart({
    .id = "grenadiercap",
    .slot = "hat",
    .filed = filed("sail steam europe"),
    .label = "Tall fronted cap",
    .about = "A cap without a brim, so that an arm can swing past it with something lit in the hand, and in front of it a tall stiff plate that comes to a point: worked in braid, topped with a tuft, and meant to make a big soldier bigger. It has no other use, and does it well.",
    .walks = {"guard", "performer"},
    .channels = {{"main", {.label = "Bag", .color = "#a8322c", .kind = "felt"}}, {"plate", {.label = "Front plate", .color = "#24365e", .kind = "felt"}}, {"braid", {.label = "Braid", .color = "#e9e0c6"}}, {"brass", {.label = "Brass", .color = "#c9a44a", .kind = "metal"}}, {"tuft", {.label = "Tuft", .color = "#ece6d4", .kind = "fur"}}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c) - 0.02, H = 0.25, W = 1.12;
      const Skin& hd = c.rigid(Head);
      const bool torn = c.torn();
      const Mat4 m = bandFrame(c, line, gapOf(c, line), {.tilt = -7});
      // the bag behind the plate, drawn up to its point
      lathe(c.m("main"), {{0.99, -0.002}, {1.02, 0.002}, {1.0, 0.05}, {0.86, 0.11}, {0.6, 0.17}, {0.32, 0.215}, {0.1, 0.238}, {0, 0.24}}, m, hd, {.cols = 34, .warp = [=](Vec3& p, double, int) {
        p.z += 0.35 * smoothstep(0.03, 0.23, p.y);
        if (torn) p.x += 0.3 * smoothstep(0.05, 0.24, p.y);
      }});
      lathe(c.m("braid"), {{1.022, 0.001}, {1.045, 0.004}, {1.04, 0.036}, {1.018, 0.04}}, m, hd, {.cols = 36});
      // the plate: k up it, u across
      const auto plate = [&](double u, double k, double out) {
        const double a = FRONT + u * (W * pow(max(0, 1 - pow(k, 2.1)), 0.62)), r = 1.075 + out;
        return Vec3(cos(a) * r, k * H, sin(a) * r + 0.12 * k + (torn ? -0.25 * pow(k, 3) : 0)).applyMatrix4(m);
      };
      const auto face = [&](const char* ch, double out, double dir) { sheet(c.m(ch), 14, 16, [&](double u, double v, Vec3& q) { q.copy(plate(u * 2 - 1, v * 0.995, out)); }, [&] { return hd; }, Vec3(0, 0, dir)); };
      face("plate", 0.0, 1);
      face("main", -0.03, -1);
      List<Vec3> edge;
      for (const double k : spread(0, 1, 16)) edge.push_back(plate(-1, k, -0.012));
      for (const double k : spread(1, 0, 16)) if (k < 1) edge.push_back(plate(1, k, -0.012));
      sweep(c.m("brass"), edge, 0.0046 * hs, hd, {.cols = 6, .caps = true});
      // a second line of braid inside it, a small flap at the brow and a rayed disc over that
      if (!c.ragged()) {
        List<Vec3> second;
        for (const double k : spread(0.27, 0.9, 12)) second.push_back(plate(-0.74, k, 0.012));
        for (const double k : spread(0.9, 0.27, 12)) second.push_back(plate(0.74, k, 0.012));
        sweep(c.m("braid"), second, 0.0034 * hs, hd, {.cols = 5, .caps = true});
      }
      const auto arch = [](double a) { return sqrt(max(0, 1 - a * a * 0.9)); };
      sheet(c.m("main"), 6, 12, [&](double u, double v, Vec3& q) {
        const double a = u * 2 - 1;
        q.copy(plate(a * 0.72, 0.02 + 0.24 * v * arch(a), 0.022));
      }, [&] { return hd; }, Vec3(0, 0, 1));
      List<Vec3> flap;
      for (const double a : spread(-1, 1, 15)) flap.push_back(plate(a * 0.72, 0.02 + 0.24 * arch(a), 0.03));
      sweep(c.m("brass"), flap, 0.003 * hs, hd, {.cols = 5, .caps = true});
      const Vec3 mid = plate(0, 0.52, 0.02), n = Vec3(0, 0.05, 1).normalize();
      for (int i = 0; i < 12; i++) {
        if (c.ragged() && i % 5 == 1) continue;
        const double a = (i / 12.0) * TAU;
        const Vec3 d(cos(a), sin(a), 0);
        sweep(c.m("brass"), {mid.clone().addScaledVector(d, 0.011 * hs), mid.clone().addScaledVector(d, (i % 2 ? 0.027 : 0.034) * hs)}, [&](double f) { return Girth((0.0052 - 0.0036 * f) * hs, 0.0024 * hs); }, hd, {.cols = 5, .caps = true, .up = n});
      }
      ball(c.m("brass"), facing(mid.clone().addScaledVector(n, 0.002), n, {0.014 * hs, 0.014 * hs, 0.005 * hs}), hd, {.rows = 5, .cols = 12});
      if (!torn) ball(c.m("tuft"), facing(plate(0, 1, -0.03) + Vec3(0, 0.012 * hs, 0), Vec3(0, 0, 1), {0.021 * hs, 0.024 * hs, 0.02 * hs}), hd, {.rows = 7, .cols = 12, .warp = [](Vec3& q) { q.multiplyScalar(1 + 0.12 * noise1(q.x * 9 + q.y * 7)); }});
    },
  });

  registerPart({
    .id = "hussarjacket",
    .slot = "top",
    .filed = filed("sail steam europe | fantasy"),
    .label = "Braided jacket",
    .about = "A jacket cut off at the waist and laced shut with row upon row of white cord, a knot of it on each cuff and more down the seams of the back: light cavalry, who rode ahead of everybody else and dressed as if somebody were waiting where they went.",
    .walks = {"guard", "performer", "gentry"},
    .tags = {"outer", "thicksleeves"},
    .channels = {{"main", {.label = "Cloth", .color = "#2b3f78", .kind = "felt"}}, {"braid", {.label = "Cord", .color = "#ece6d4"}}, {"collar", {.label = "Collar & cuffs", .color = "#a8322c", .kind = "felt"}}, {"buttons", {.label = "Buttons", .color = "#d6b04c", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.002, nk = t.m("neckBase", 0.002);
      const Fit fit = [=] { return O; };
      const Line neck = [=] { return nk; }, hem = [&t](double th) { return t.m("belt", 0.012 - 0.03 * near(th, FRONT, 0.7) - 0.02 * near(th, BACK, 0.5)); };
      c.loft("main", t, {.from = hem, .to = neck, .rows = 40, .offset = O, .lipStart = 0.007, .lipEnd = 0.004});
      piping(c, "braid", t, [&](double f) { return V2{hem(f * TAU) + 0.006 / L, f * TAU}; }, O + 0.001, 0.0036, 44, 5);
      band(c, "collar", t, nk - 0.006 / L, nk + 0.036 / L, O + 0.001, 0.003, {.cols = 32, .theta = V2{FRONT + 0.05, FRONT + TAU - 0.05}});
      piping(c, "braid", t, [&](double f) { return V2{nk + 0.034 / L, lerp(FRONT + 0.06, FRONT + TAU - 0.06, f)}; }, O + 0.003, 0.003, 36, 5);
      frogs(c, "braid", "buttons", t.m("belt", 0.03), nk - 0.026 / L, c.torn() ? 6 : 8, [](double f) { return lerp(0.36, 0.86, smoothstep(0, 0.8, f)); }, fit);
      // down the back: two cords that part from the waist to the shoulders
      for (const double s : {1, -1}) piping(c, "braid", t, [&](double f) { return V2{lerp(t.m("belt", 0.0), t.m("shoulder", -0.07), f), BACK + s * (0.16 + 0.55 * f * f)}; }, O + 0.001, 0.0034, 18, 5);
      bodyLines(c, "ink", fit, t.m("waist", -0.02), {.front = 0});
      const double end = arm.m("wrist", -0.01);
      const Fit sl = fitted(c, O - 0.003, {.tight = 0.002, .slack = 0.006, .folds = 0.004});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      struct Knot { double dy, dx, h, w; };
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const auto up = [=](double th) { return end - (0.045 + 0.05 * near(th, 90 * DEG, 0.9)) / AL; };
        c.loft("collar", tube, {.from = up, .to = end + 0.003 / AL, .cols = 26, .steps = 5, .offset = over(sl, 0.0018), .lipStart = 0.002, .lipEnd = 0.003});
        piping(c, "braid", tube, [&](double f) { return V2{up(f * TAU), f * TAU}; }, above(sl, 0.0028), 0.0032, 40, 5);
        // the knot over it: a loop up the arm and one to each side
        if (c.ragged()) return;
        for (const Knot& k : {Knot{0.115, 0, 0.034, 0.2}, Knot{0.095, 0.34, 0.017, 0.2}, Knot{0.095, -0.34, 0.017, 0.2}})
          piping(c, "braid", tube, [&](double f) { return V2{end - (k.dy + k.h * cos(f * TAU)) / AL, 90 * DEG + k.dx + k.w * sin(f * TAU)}; }, above(sl, 0.001), 0.003, 18, 5);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("belt", 0.01), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "pelisse",
    .slot = "cape",
    .filed = filed("sail steam europe | fantasy"),
    .label = "Jacket slung from the shoulder",
    .about = "A second jacket, lined and edged with fur, that is hardly ever put on: it hangs from the left shoulder by a cord, its empty sleeve swinging, and is there for the cold, for a sabre cut from that side, and above all for the look of it.",
    .walks = {"guard", "performer", "gentry"},
    .channels = {{"main", {.label = "Cloth", .color = "#a8322c", .kind = "felt"}}, {"lining", {.label = "Fur lining", .color = "#d9cdb4", .kind = "fur"}}, {"braid", {.label = "Cord", .color = "#ece6d4"}}, {"clasp", {.label = "Buttons", .color = "#d6b04c", .kind = "metal"}}},
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const Cloak k = cloak(c, "main", "lining", {.hemY = d.hipY + (c.torn() ? 0.12 : 0.03), .hemW = 0.17, .folds = 1, .foldDepth = 0.01, .lean = 0.12, .noYoke = true, .span = {-0.22, 1}});
      const Fn<Skin(double y)> skin = capeSkin(c);
      const auto by = [&](const Vec3& p) { return skin(p.y); };
      // fur along the top, the hem and both edges
      List<Vec3> ring;
      const auto fur = [&](double a, double v) { ring.push_back(k.point(a, max(0.004, v), -0.006)); };
      for (const double a : spread(-0.22, 1, 12)) fur(a, 0.0);
      for (const double v : spread(0.06, 1, 12)) fur(1, v);
      for (const double a : spread(0.86, -0.22, 10)) fur(a, 1);
      for (const double v : spread(0.94, 0.06, 12)) fur(-0.22, v);
      sweep(c.m("lining"), ring, [](double f) { return 0.0125 + 0.0028 * noise1(f * 60); }, by, {.closed = true, .cols = 7});
      // rows of cord on what is its breast, turned outward
      for (int i = 0; i < 6; i++) {
        if (c.ragged() && i == 3) continue;
        const double v = 0.12 + i * 0.13;
        List<Vec3> cord;
        for (const double a : spread(0.0, 0.8, 9)) cord.push_back(k.point(a, v, -0.0055));
        sweep(c.m("braid"), cord, 0.0044, by, {.cols = 5, .caps = true});
        const Vec3 q = k.point(0.0, v, -0.009);
        ball(c.m("clasp"), facing(q, Vec3(0, 0, -1), {0.0075, 0.0075, 0.005}), by(q), {.rows = 4, .cols = 8});
      }
      // the empty sleeve down the left side
      const Vec3 sh = k.point(0.92, 0.03, -0.012), low = k.point(1.06, 0.98, -0.02), end = low + Vec3(0.02, 0, 0.008);
      sweep(c.m("main"), {sh, sh.clone().lerp(low, 0.35).add(Vec3(0.024, 0, 0.01)), sh.clone().lerp(low, 0.7).add(Vec3(0.03, 0, 0.012)), end}, [](double f) { return Girth(0.036 - 0.004 * f, 0.013); }, by, {.cols = 10, .caps = true, .up = Vec3(1, 0, 0)});
      ball(c.m("lining"), xf({end.x, end.y, end.z}, {0, 0.3, 0}, {0.041, 0.016, 0.021}), by(low), {.rows = 5, .cols = 12});
      // the cord that carries it, from the left shoulder round the neck under the right arm
      slingStrap(c, "braid", sling(c, {.hi = d.shoulderY + 0.03, .lo = d.chestY - 0.03, .top = 20 * DEG, .extra = 0.004}), 0.0055, 0.0055);
    },
  });

  registerPart({
    .id = "redingote",
    .slot = "top",
    .filed = filed("sail steam europe"),
    .label = "Coat with three capes",
    .about = "A long close coat in two rows of buttons, its collar high enough to turn up round the ears, and on its shoulders three capes one over the other like slates on a roof, so that rain runs off on a box seat for twelve hours: coachmen first, and then anybody who wanted to look like one.",
    .walks = {"traveller", "gentry", "rogue", "labourer", "guard"},
    .tags = {"outer", "skirted", "thicksleeves"},
    .channels = {{"main", {.label = "Broadcloth", .color = "#6b5236", .kind = "felt"}}, {"trim", {.label = "Collar & cuffs", .color = "#3e2f22", .kind = "felt"}}, {"buttons", {.label = "Buttons", .color = "#c9a44a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer;
      const Line neck = [&t](double th) { return t.m("neckBase", -0.002 - 0.03 * pow(near(th, FRONT, 0.5), 1.2)); };
      const LongCoat coat = longCoat(c, {.length = c.torn() ? 0.42 : 0.7, .flare = 0.26, .neck = neck, .O = O});
      const Fit &fit = coat.fit, &sl = coat.sl;
      const SkirtOpts& shape = coat.shape;
      const double waist = coat.waist, edge = FRONT - 0.34;
      ridge(c, "main", t, waist, neck(edge) - 0.01 / L, edge, 0.04, over(fit), 0.003, 40);
      skirt(c, "main", shape.with({.theta = V2{edge - 0.04, edge + 0.04}, .cols = 2, .range = V2{0, 0.98}, .extra = 0.003, .lip = 0}));
      for (const double s : {1, -1}) buttonRow(c, "buttons", waist + 0.015 / L, t.m("chest", -0.01), c.ragged() ? 3 : 4, FRONT + s * 0.25, O + 0.0034, 0.0078, s + 7);
      skirtLines(c, "ink", shape, {BACK, FRONT + 1.5, FRONT - 1.5}, {0.04, 0.96});
      rivets(c, "buttons", t, waist + 0.004 / L, {BACK - 0.2, BACK + 0.2}, O + 0.003, 0.0068);
      bodyLines(c, "ink", fit, waist + 0.02 / L, {.front = 0});
      // the capes: each a ring of cloth that lies on the shoulders and the upper arms, the lowest first
      for (int i = c.torn() ? 1 : 0; i < 3; i++) shoulderCape(c, "main", "ink", 0.225 - 0.045 * i, O + 0.006 + 0.0062 * i, i);
      turnCollar(c, "trim", O + 0.021, {.gap = 0.15, .leaf = 0.05, .point = 0.05, .roll = 0.02, .spread = 0.7});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double w = arm.m("wrist", -0.012);
        band(c, "trim", tube, w - 0.07 / AL, w + 0.002 / AL, sl(0, w) + 0.0004, 0.0036);
        if (!c.ragged()) rivets(c, "buttons", tube, w - 0.035 / AL, {185 * DEG, 215 * DEG}, sl(0, w) + 0.0042, 0.005);
      });
    },
    .covers = coatCovers,
  });
}

// ---- a bustle, a stage and two wards ------------------------------------------------------------------

void bringSteam() {
  registerPart({
    .id = "bustledress",
    .slot = "top",
    .filed = filed("steam europe"),
    .label = "Bustle dress",
    .about = "A walking dress that is all front from the front and all back from the side: a boned bodice buttoned to the chin, a narrow skirt with a pleated foot, an apron of the same silk drawn up over it, and behind, on a cage nobody mentions, a shelf of cloth in puffs with a bow on it. She sits on the edge of the chair.",
    .walks = {"gentry", "learned", "townsfolk", "performer"},
    .frame = "feminine",
    .tags = {"skirted", "longsleeve", "thicksleeves"},
    .channels = {
      {"main", {.label = "Silk", .color = "#54375c", .kind = "felt"}},
      {"drape", {.label = "Apron & bustle", .color = "#7a5884"}},
      {"trim", {.label = "Pleats & bow", .color = "#2a1f30"}},
      {"lace", {.label = "Collar & cuffs", .color = "#f1ebdd"}},
      {"buttons", {.label = "Buttons", .color = "#d2b56a", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.0014, waist = t.m("waist", -0.03), nk = t.m("neckBase", 0.004);
      const Fit fit = [=] { return O; };
      const Line neck = [=] { return nk; };
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, O);
      c.loft("main", t, {.from = nk - 0.01 / L, .to = t.m("neckMid", 0.012), .rows = 6, .cols = 40, .offset = [=](double k) { return lerp(O, 0.006, k); }, .lipEnd = 0.003, .tear = false});
      c.loft("lace", t, {.from = t.m("neckMid", 0.006), .to = t.m("neckMid", 0.024), .rows = 3, .cols = 72, .offset = [](double k, double th) { return 0.0058 + 0.005 * k + 0.0018 * k * sin(th * 24); }, .lipEnd = 0.002, .tear = false});
      buttonRow(c, "buttons", waist + 0.02 / L, nk - 0.012 / L, c.ragged() ? 7 : 10, FRONT, O + 0.0022, 0.0048, 5);
      strokes(c, "ink", t, O + 0.0005, {{waist, nk, FRONT, FRONT}}, {.width = 0.0014, .taper = false, .n = 12});
      for (const double s : {1, -1}) strokes(c, "ink", t, O + 0.0005, {{waist + 0.01 / L, t.m("chest", -0.05), FRONT + s * 0.24, FRONT + s * 0.46}, {waist + 0.01 / L, t.m("chest", 0.02), BACK + s * 0.2, BACK + s * 0.45}}, {.width = 0.0014, .taper = false, .n = 10});
      bustLines(c, "ink", fit, {.under = false});
      // the shelf behind: out a forearm's length below the waist, and down from there in a slope
      const double top = t.sOf(waist), out = c.torn() ? 0.1 : 0.17;
      const Fn<double(double th, double y)> shelf = [=](double th, double y) {
        const double s = pow(near(th, BACK, 1.25), 1.2), d = top - y;
        return O + 0.003 + s * out * smoothstep(0, 0.075, d) * (1 - 0.42 * smoothstep(0.1, 0.6, d));
      };
      SkirtOpts shape{.top = top, .hem = c.torn() ? 0.16 : 0.03, .offset = O + 0.003, .flare = 0.16, .pleats = 8, .pleatDepth = 0.008, .rows = 22, .cols = 60, .stiff = 0.32, .bloom = 0.004, .over = shelf, .clear = 0.05};
      if (c.ragged()) shape.hemFn = [](double th) { return -0.03 * abs(sin(th * 3.5)); };
      skirt(c, "main", shape);
      // the pleated foot, and a band over it
      skirt(c, "trim", shape.with({.pleats = 46, .pleatDepth = 0.006, .sharp = true, .cols = 140, .range = V2{0.86, 1}, .extra = 0.0055, .lip = 0.004}));
      if (!c.ragged()) skirt(c, "drape", shape.with({.pleats = 0, .range = V2{0.838, 0.866}, .extra = 0.0085, .lip = 0.002}));
      // the apron, drawn up at both sides: its edge hangs in a curve from the seat round the front
      const auto apron = [&](const V2& theta, const V2& range) {
        return shape.with({.hem = top - 0.2, .pleats = 0, .theta = theta, .hemFn = [](double th) { return -0.02 + 0.33 * pow(near(th, FRONT, 2.2), 1.3); }, .range = range, .over = [=](double th, double y) { return shelf(th, y) + 0.003; }});
      };
      skirt(c, "drape", apron({FRONT - 2.1, FRONT + 2.1}, {0, 1}).with({.rows = 12, .extra = 0.007, .lip = 0.006}));
      for (const V2& range : {V2{0.32, 0.6}, V2{0.58, 0.95}})
        for (const double s : {1, -1}) {
          const double a = FRONT + s * (1.75 - range[0]);
          skirt(c, "ink", apron({a - 0.008, a + 0.008}, range).with({.rows = 8, .cols = 2, .extra = 0.0082, .lip = 0}));
        }
      // the puffs behind, three down, and the bow where they start
      skirt(c, "main", shape.with({.sewn = [&c](const Sewn& at) {
        for (int i = 0; i < (c.torn() ? 2 : 3); i++)
          for (const double u : {-0.42, 0.0, 0.42}) {
            const Stitch m = at(BACK + u * (1 - 0.1 * i), 0.1 + 0.125 * i, 0.004 + 0.004 * (u ? 0 : 1));
            ball(c.m("drape"), facing(m.p, m.n, {0.094 - 0.004 * i, 0.07, 0.036}), m.s, {.rows = 8, .cols = 14, .warp = [](Vec3& q) {
              q.y -= 0.22 * (1 - q.x * q.x);
              q.z *= 1 + 0.05 * cos(q.x * 9);
            }});
          }
        if (c.ragged()) return;
        const Stitch b = at(BACK, 0.055, 0.035);
        for (const double e : {1, -1}) {
          ball(c.m("trim"), facing(b.p + Vec3(e * 0.058, 0.012, 0), b.n, {0.056, 0.032, 0.015}, e * 0.3), b.s, {.rows = 5, .cols = 12});
          List<Vec3> end;
          for (const double f : {0.0, 0.35, 0.7, 1.0}) end.push_back(at(BACK + e * 0.09 * f, 0.06 + 0.34 * f, 0.036 + 0.012 * sin(PI * f)).p);
          sweep(c.m("trim"), end, Girth(0.021, 0.0026), b.s, {.cols = 6, .caps = true, .up = b.n});
        }
        ball(c.m("trim"), facing(b.p.clone().addScaledVector(b.n, 0.006), b.n, {0.017, 0.021, 0.014}), b.s, {.rows = 5, .cols = 9});
      }, .unseen = true}));
      band(c, "trim", t, waist - 0.012 / L, waist + 0.012 / L, O + 0.002, 0.003);
      // close sleeves, high at the shoulder
      const double w = arm.m("wrist", -0.012);
      const Fit sl = fitted(c, O, {.tight = 0.002, .slack = 0.004, .folds = 0.002});
      fittedSleeves(c, "main", w, sl, {.ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        band(c, "trim", tube, w - 0.05 / AL, w - 0.004 / AL, sl(0, w) + 0.0006, 0.0028);
        c.loft("lace", tube, {.from = w - 0.004 / AL, .to = w + 0.018 / AL, .rows = 3, .cols = 40, .offset = [=](double k, double th) { return sl(th, w) + 0.0005 + 0.006 * k + 0.0016 * k * sin(th * 12); }, .lipEnd = 0.002, .tear = false});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("neckBase", 0.0)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "saloondress",
    .slot = "top",
    .filed = filed("steam frontier | steam europe"),
    .label = "Saloon dress",
    .about = "A satin bodice laced tight, off the shoulders and edged with black frills, and a skirt that is up at the knee in front and down at the heel behind, over more frills than there is skirt. It is for dancing on a stage the size of a door, and it has been mended after most Saturdays.",
    .walks = {"performer", "townsfolk", "rogue"},
    .frame = "feminine",
    .tags = {"skirted", "lowneck", "fitted"},
    .channels = {{"main", {.label = "Satin", .color = "#a31f3a", .kind = "felt"}}, {"frill", {.label = "Frills", .color = "#1f1a20"}}, {"under", {.label = "Underskirt", .color = "#efe3d2"}}, {"lace", {.label = "Lacing", .color = "#e9d9b0"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top + 0.0014, waist = t.m("waist", -0.035);
      const Fit fit = [=] { return O; };
      underBriefs(c, "frill");
      const StrapLine line = strapLine(c, 0.13, 0.115, 0.13, 1.0, 0.0);
      const Line neck = [=, &t](double th) { return min(line(th), t.m("chest", 0.05 + 0.018 * abs(cos(th))) - (0.018 * near(th, FRONT, 0.35)) / L); };
      bodice(c, "main", waist, neck, O);
      c.loft("frill", t, {.from = [=](double th) { return neck(th) - 0.016 / L; }, .to = [=](double th) { return neck(th) + 0.016 / L; }, .rows = 5, .cols = 88, .offset = [=](double k, double th) { return O + 0.002 + 0.006 * k + 0.0028 * k * sin(th * 28); }, .lipEnd = 0.002, .tear = false});
      // the lacing down the front between two bones
      for (const double s : {1, -1}) {
        ridge(c, "frill", t, waist, neck(FRONT) - 0.02 / L, FRONT + s * 0.15, 0.035, O, 0.0026, 20);
        strokes(c, "ink", t, O + 0.0005, {{waist + 0.01 / L, t.m("chest", -0.05), FRONT + s * 0.42, FRONT + s * 0.6}, {waist + 0.01 / L, t.m("chest", 0.0), BACK + s * 0.3, BACK + s * 0.55}}, {.width = 0.0014, .taper = false, .n = 10});
      }
      for (int i = 0; i < 6; i++) {
        if (c.ragged() && i % 3 == 1) continue;
        const double a = lerp(waist + 0.012 / L, neck(FRONT) - 0.045 / L, i / 5.0), b = a + 0.02 / L;
        strokes(c, "lace", t, O + 0.0036, {{a, b, FRONT - 0.15, FRONT + 0.15}, {b, a, FRONT - 0.15, FRONT + 0.15}}, {.width = 0.0022, .taper = false, .n = 5});
      }
      bustLines(c, "ink", fit, {.under = false});
      // short at the knee in front, long behind
      const double front = 0.52;
      const bool ragged = c.ragged();
      const SkirtOpts shape{.top = t.sOf(waist), .hem = front, .offset = O + 0.005, .flare = 0.34, .pleats = 12, .pleatDepth = 0.012, .hemFn = [=](double th) { return (front - 0.12) * pow(1 - near(th, FRONT, 2.4), 1.1) + (ragged ? 0.025 * abs(sin(th * 5)) : 0); }, .rows = 16, .cols = 64, .bloom = 0.025, .clear = 0.04};
      skirt(c, "under", shape.with({.hem = front - 0.03, .pleats = 26, .pleatDepth = 0.009, .cols = 104, .extra = -0.004, .lip = 0.005}));
      skirt(c, "main", shape);
      for (const V2& range : {V2{0.66, 0.76}, V2{0.93, 1.01}}) if (range[0] > 0.9 || !c.torn()) skirt(c, "frill", shape.with({.pleats = 34, .pleatDepth = 0.007, .cols = 120, .range = range, .extra = 0.006, .lip = 0.004}));
      skirtLines(c, "ink", shape, pleatLines(shape), {0.05, 0.62});
      // hitched up on one hip by a bow
      skirt(c, "main", shape.with({.sewn = [&c](const Sewn& at) {
        if (c.torn()) return;
        const Stitch b = at(0.42, 0.24, 0.014);
        const Vec3 along = Vec3().crossVectors(Vec3(0, 1, 0), b.n).normalize();
        for (const double e : {1, -1}) ball(c.m("frill"), facing(b.p.clone().addScaledVector(along, e * 0.036), b.n, {0.034, 0.021, 0.011}, e * 0.3), b.s, {.rows = 5, .cols = 10});
        ball(c.m("lace"), facing(b.p.clone().addScaledVector(b.n, 0.006), b.n, {0.011, 0.013, 0.009}), b.s, {.rows = 4, .cols = 8});
      }, .unseen = true}));
      band(c, "frill", t, waist - 0.014 / L, waist + 0.012 / L, O + 0.002, 0.003);
      // a drop of frill round each upper arm
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double a = c.t.armL.m("shoulder", 0.045), AL = tube.length;
        c.loft("frill", tube, {.from = a - 0.014 / AL, .to = a + 0.026 / AL, .rows = 5, .cols = 40, .offset = [](double k, double th) { return 0.006 + 0.012 * k + 0.0026 * k * sin(th * 13); }, .lipStart = 0.003, .lipEnd = 0.002, .tear = false});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.035), c.t.torso.m("chest", 0.02)), underBriefsCovers(c)); },
  });

  registerPart({
    .id = "nursecape",
    .slot = "cape",
    .filed = filed("steam-modern europe"),
    .label = "Nurse's cape",
    .about = "A short round cape of navy wool with a red lining, buttoned at the throat and held by two straps that cross on the breast, thrown over the uniform to walk from one ward to another across a yard at four in the morning.",
    .walks = {"learned", "labourer"},
    .channels = {{"main", {.label = "Wool", .color = "#22304f", .kind = "felt"}}, {"lining", {.label = "Lining & straps", .color = "#b3262e"}}, {"buttons", {.label = "Buttons", .color = "#c9a44a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const bool ragged = c.ragged();
      const Cloak k = cloak(c, "main", "lining", {.hemY = c.d.hipY + (c.torn() ? 0.16 : 0.07), .hemW = 0.27, .folds = 3, .foldDepth = 0.018, .lean = 0.09, .hemFn = [=](double a) { return ragged ? 1 - 0.05 * abs(noise1(a * 7)) : 1 - 0.05 * a * a; }, .ink = "ink"});
      // the straps: from under each edge of the cape over the breast to the other side of the waist
      const double y0 = t.m("chest", 0.075), y1 = t.m("waist", 0.0), G = topGap(c);
      for (const double s : {1, -1}) {
        if (c.torn() && s < 0) continue;
        List<Pt> strap;
        for (const double f : spread(0, 1, 14)) {
          const double th = FRONT + s * lerp(-0.95, 1.12, f);
          strap.push_back(on(t, lerp(y0, y1, f), th, G + 0.0042 + (s > 0 ? 0.0032 : 0) * near(th, FRONT, 0.3)));
        }
        ribbon(c.m("lining"), strap, 0.0145, 0.0028, [&](const Vec3& p) { return skinAt(t, t.tOf(p.y)); });
      }
      // a stand of the same wool at the neck, two buttons
      c.loft("main", t, {.from = t.m("neckBase", -0.006), .to = t.m("neckBase", 0.032), .rows = 5, .cols = 30, .theta = V2{FRONT + 0.16, FRONT + TAU - 0.16}, .offset = [gap = k.gap](double up) { return gap - 0.003 + 0.004 * up; }, .lipEnd = 0.005, .tear = false});
      for (const double s : {1, -1}) {
        const double e = k.edge(FRONT + s * 0.3) + 0.016 / L;
        Vec3 on, n;
        t.surf(e, FRONT + s * 0.3, on, n);
        ball(c.m("buttons"), facing(k.yoke(e, FRONT + s * 0.3, 0.004), n, {0.0105, 0.0105, 0.006}), skinAt(t, e), {.rows = 5, .cols = 10});
      }
    },
  });

  registerPart({
    .id = "nurseveil",
    .slot = "hat",
    .filed = filed("steam-modern europe"),
    .label = "Nurse's veil",
    .about = "A square of white starched linen folded back from the brow in a broad band, pinned over the hair and hanging to the shoulder blades: from the time when a hospital was half a convent and a clean head was the first rule of both.",
    .walks = {"learned", "labourer"},
    .frame = "feminine",
    .tags = {"hood-up"},
    .channels = {{"main", {.label = "Linen", .color = "#f4f2ec"}}, {"band", {.label = "Fold", .color = "#ffffff"}}, {"mark", {.label = "Mark", .color = "#b3262e"}}, {"ink", INK}},
    .hat = HatDef{.line = 0.74, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, b = lineOf(c), g = gapOf(c, b) + 0.002, foot = c.d.shoulderY + (c.torn() ? 0.05 : -0.13);
      const Tube& head = c.t.head;
      // from the hairline over the crown; behind the ears it goes over into what hangs
      const Line edge = [=](double th) { return lerp(0.3, b + 0.02, pow(hair::near(th, FRONT, 1.75), 0.45)); };
      const auto fold = [](double th) { return pow(hair::near(th, FRONT, 1.85), 0.5); };
      dome(c, "main", edge, [=](double k, double th) { return g + 0.004 * hs + 0.012 * hs * near(th, BACK, 1.8) * (1 - k); }, {}, 40, 18);
      curtain(c, "main", {.a0 = 82, .top = 0.34, .bottom = [=](double) { return foot; }, .gap = [=](double a) { return (g + 0.011 * hs + 0.02 * smoothstep(95, 165, a)) / hs; }, .thick = 0.004, .hang = 0.3, .rows = 10, .cols = 30});
      c.loft("band", head, {.from = [=](double th) { return edge(th) - 0.012; }, .to = [=](double th) { return edge(th) + 0.115 * fold(th); }, .rows = 5, .cols = 34, .theta = V2{FRONT - 1.62, FRONT + 1.62}, .offset = [=](double k) { return g + 0.0065 * hs + 0.004 * hs * sin(PI * k); }, .lipStart = 0.004, .lipEnd = 0.004, .tear = false});
      piping(c, "ink", head, [&](double f) {
        const double th = lerp(FRONT - 1.55, FRONT + 1.55, f);
        return V2{edge(th) + 0.05 * fold(th), th};
      }, g + 0.0108 * hs, 0.0009 * hs, 24, 3);
      // a small plain bar over the brow
      if (c.ragged()) return;
      const Pt m = on(head, edge(FRONT) + 0.055, FRONT, g + 0.011 * hs);
      ball(c.m("mark"), facing(m.p, m.n, {0.017 * hs, 0.0048 * hs, 0.002 * hs}), c.rigid(Head), {.rows = 3, .cols = 8, .warp = squared});
    },
  });
}

// ---- the club, the campus, the club again ------------------------------------------------------------------

void bringCentury() {
  registerPart({
    .id = "plusfours",
    .slot = "bottom",
    .filed = filed("machine europe | modern"),
    .label = "Plus fours & argyle socks",
    .about = "Tweed knickerbockers cut four inches longer than they need be, so that they fall over the band below the knee in a bag, and knitted stockings in lozenges under them. For golf, for grouse, for a bicycle, and for an uncle with a theory.",
    .walks = {"gentry", "learned", "traveller", "performer"},
    .tags = {"trousers", "full"},
    .channels = {
      {"main", {.label = "Tweed", .color = "#8a7350", .kind = "check"}},
      {"sock", {.label = "Stockings", .color = "#c9b78e", .kind = "knit"}},
      {"lozenge", {.label = "Lozenges", .color = "#8c3b2e", .kind = "knit"}},
      {"belt", {.label = "Belt", .color = "#4a3020", .kind = "leather"}},
      {"buckle", {.label = "Buckle", .color = "#c9b37a", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube &leg = c.t.legL, &t = c.t.torso;
      const double B = LAYER.bottom + 0.001, L = leg.length, top = seat(c, "main", B), garter = leg.m("knee", 0.085), end = leg.m("knee", 0.125);
      const double over0 = leg.m("knee", -0.12), over1 = leg.m("knee", 0.07);
      const Fit off = [=](double th, double tt) {
        const double full = pow(max(0, sin(PI * smoothstep(0.02, 1, tt / end) * 0.94)), 0.75);
        return B + full * (0.026 + 0.004 * sin(th * 5 + tt * 22)) * (0.7 + 0.3 * smoothstep(over0, over1, tt));
      };
      trouserLegs(c, "main", end, over(off), 0.012, finer(leg, leg.m("knee"), 28, 0.12));
      const double S = LAYER.under + 0.0014, low = leg.m("ankle", 0.012);
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const bool down = c.ragged() && sgn > 0;
        const double from = down ? leg.m("calf", 0.06) : garter;
        c.loft("sock", tube, {.from = from, .to = low, .rows = 22, .offset = S});
        if (down) for (int i = 0; i < 2; i++) band(c, "sock", tube, from + (i * 0.022 - 0.006) / L, from + (i * 0.022 + 0.02) / L, S, 0.006 - 0.002 * i, {.steps = 5});
        // two rows of lozenges round the calf, a thin line crossing between them
        const double n = 5, y0 = leg.m("calf", -0.02), y1 = leg.m("calf", 0.075), y2 = leg.m("calf", 0.17);
        for (int i = 0; i < n; i++)
          for (const auto& [y, a] : List<V2>{{y0, 0}, {y1, 0.5}, {y2, 0}}) {
            if (y < from + 0.03 / L) continue;
            lozenge(c, "lozenge", tube, y, ((i + a) / n) * TAU, 0.044, TAU / n / 2.35, [=] { return S + 0.0009; });
          }
        List<Stroke> crossed;
        for (int i = 0; i < n; i++) {
          const double a = ((i + 0.5) / n) * TAU, w = TAU / n / 2;
          crossed.insert(crossed.end(), {{y0, y1, a - w, a}, {y0, y1, a + w, a}, {y1, y2, a, a - w}, {y1, y2, a, a + w}});
        }
        if (!down) strokes(c, "ink", tube, S + 0.0014, crossed, {.width = 0.0008, .taper = false, .n = 6});
        legLines(c, "ink", tube, sgn, off, end, {.stack = false});
        List<Stroke> gathers;
        for (int i = 0; i < 9; i++) {
          const double a = (i + 0.5) * (TAU / 9);
          gathers.push_back({end - 0.012 / L, end - (0.05 + 0.02 * (i % 3)) / L, a, a + 0.05 * (i % 2 ? 1 : -1)});
        }
        strokes(c, "ink", tube, off, gathers, {.width = 0.0022});
      });
      tailoring(c, "main", top, LAYER.bottom, {.loops = true, .ink = "ink"});
      band(c, "belt", t, top - 0.03, top - 0.004, LAYER.bottom, 0.003);
      const Pt b = on(t, top - 0.017, FRONT, LAYER.bottom + 0.005);
      ball(c.m("buckle"), facing(b.p, b.n, {0.017, 0.013, 0.003}), skinAt(t, top), {.rows = 3, .cols = 8, .warp = squared});
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(c.ragged() ? c.t.legL.m("knee", 0.1) : c.t.legL.m("ankle", 0.012))); },
  });

  registerPart({
    .id = "argylevest",
    .slot = "top",
    .filed = filed("machine europe | modern"),
    .label = "Argyle pullover",
    .about = "A knitted pullover without sleeves, a row of lozenges across the front, over a shirt and a knotted tie: the golf club, the geography lesson, the uncle at Christmas and, two generations later, a guitarist who means it as a joke.",
    .walks = {"gentry", "learned", "townsfolk", "performer"},
    .tags = {"ease", "sleeves"},
    .channels = {
      {"main", {.label = "Knit", .color = "#d0c096", .kind = "knit"}},
      {"lozenge", {.label = "Lozenges", .color = "#8c3b2e", .kind = "knit"}},
      {"second", {.label = "Second lozenges", .color = "#3f5a4a", .kind = "knit"}},
      {"rib", {.label = "Ribbing", .color = "#8c3b2e", .kind = "knit"}},
      {"shirt", {.label = "Shirt", .color = "#f2efe6"}},
      {"tie", {.label = "Tie", .color = "#3f5a4a"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, O = LAYER.outer - 0.002, S = LAYER.top - 0.002;
      const Ease ease = torsoEase(c, 0.4);
      const Line shirtNeck = neckline(c, 0.004);
      // the shirt: sleeves, collar, and what shows in the V
      bodice(c, "shirt", t.m("chest", -0.05), shirtNeck, S);
      const double w = arm.m("wrist", -0.012);
      const Fit sl = fitted(c, S, {.tight = 0.004, .slack = 0.006, .folds = 0.003});
      fittedSleeves(c, "shirt", w, sl, {.ink = "ink", .neck = shirtNeck});
      cuffs(c, "shirt", w, sl(0, w) - 0.001, 0.032, 0.004);
      // the knit: a V at the neck, cut away at the arms
      const Line line = [&t](double th) {
        double q = mod(abs(th - FRONT), TAU);
        if (q > PI) q = TAU - q;
        return t.m("collar", 0.006 - 0.11 * (near(th, 0, 1.0) + near(th, PI, 1.0)) - 0.17 * max(0, 1 - q / 0.7));
      };
      const double hem = t.m("hips", 0.03), chest0 = t.m("chest", -0.02), chest1 = t.m("chest", 0.05), v = line(FRONT);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt) + 0.006 * (near(th, 0, 1.25) + near(th, PI, 1.25)) * smoothstep(chest0, chest1, tt) - 0.004 * (1 - smoothstep(hem + 0.03 / L, hem + 0.08 / L, tt)); };
      c.loft("main", t, {.from = hem, .to = line, .rows = 40, .cols = 60, .offset = over(fit), .lipStart = 0.007, .lipEnd = 0.005});
      c.loft("rib", t, {.from = [=](double th) { return line(th) - 0.014 / L; }, .to = [=](double th) { return line(th) + 0.004 / L; }, .cols = 72, .steps = 4, .offset = [=](double k, double th, double tt) { return fit(th, tt) + 0.0008 + 0.003 * sin(PI * k); }, .tear = false});
      c.loft("rib", t, {.from = hem - 0.002 / L, .to = hem + 0.045 / L, .cols = 88, .steps = 4, .offset = [=](double k, double th, double tt) { return fit(th, tt) + 0.0006 + 0.0022 * sin(PI * k) + 0.0006 * cos(th * 44); }, .tear = false});
      // two rows of lozenges in front, the second half a step across
      const double y0 = t.m("waist", 0.035), dy = 0.062;
      const auto row = [&](double r, const char* ch, const List<double>& at) {
        const double y = y0 + (r * dy) / L;
        for (const double a : at) if (y + dy / L <= line(FRONT + a) - 0.012 / L) lozenge(c, ch, t, y, FRONT + a, dy * 0.94, 0.29, above(fit, 0.0012));
      };
      row(0, "lozenge", {-0.62, 0, 0.62});
      row(1, "second", {-0.93, -0.31, 0.31, 0.93});
      row(-1, "second", {-0.93, -0.31, 0.31, 0.93});
      bodyLines(c, "ink", fit, hem + 0.05 / L, {.front = 0});
      // the collar and the tie
      c.loft("shirt", t, {.from = t.m("neckBase", -0.028), .to = t.m("neckBase", 0.02), .steps = 6, .theta = V2{FRONT + 0.08, FRONT + TAU - 0.08}, .offset = [](double k, double th) { return LAYER.top + 0.001 + (0.011 + 0.01 * near(th, FRONT, 0.9)) * pow(1 - k, 1.5) + 0.002 * k; }, .lipStart = 0.005, .tear = false});
      if (c.torn()) return;
      const double k0 = t.m("neckBase", -0.012);
      const Pt knot = on(t, k0, FRONT, LAYER.top + 0.008);
      ball(c.m("tie"), facing(knot.p, knot.n, {0.0145, 0.016, 0.01}), skinAt(t, k0), {.rows = 5, .cols = 8, .warp = [](Vec3& q) { q.x *= 1 + 0.28 * q.y; }});
      c.loft("tie", t, {.from = v - 0.02 / L, .to = k0 - 0.006 / L, .rows = 10, .cols = 5, .theta = V2{-1, 1}, .warp = [=, &t](Vec3& p, double, double u, double tt) {
        const double f = (k0 - tt) / (k0 - v);
        p.copy(on(t, tt, FRONT + u * lerp(0.075, 0.17, min(1, f)), S + 0.006 + 0.002 * (1 - u * u)).p);
      }, .tear = false});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.04), c.t.torso.m("collar", -0.025)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "dufflecoat",
    .slot = "top",
    .filed = filed("machine europe | modern"),
    .label = "Duffel coat",
    .about = "A thick shapeless coat of camel wool with a hood, shut with wooden pegs through loops of rope because a hand in a glove can work those: a watch on a small ship's bridge first, a student at a march afterwards, a child whose mother chose it for ever after.",
    .walks = {"learned", "townsfolk", "traveller", "labourer"},
    .tags = {"outer", "skirted", "thicksleeves", "ease"},
    .channels = {{"main", {.label = "Wool", .color = "#b0884f", .kind = "felt"}}, {"rope", {.label = "Loops", .color = "#d9c9a0"}}, {"peg", {.label = "Pegs", .color = "#4f341f", .kind = "plastic"}}, {"patch", {.label = "Peg patches", .color = "#7a5a38", .kind = "leather"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer + 0.003, waist = t.m("hips", 0.0);
      const Line neck = [&t](double th) { return t.m("neckBase", 0.0 - 0.018 * near(th, FRONT, 0.5)); };
      const Fit fit = [=, ease = torsoEase(c, 0.6)](double th, double tt) { return O + ease(th, tt); };
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, over(fit));
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - (c.torn() ? 0.2 : 0.3), .offset = O + 0.004, .flare = 0.05, .pleats = 3, .pleatDepth = 0.008, .cols = 48, .clear = 0.03});
      skirt(c, "main", shape);
      // the front laps over; the yoke is a second layer over the shoulders
      const double e = FRONT - 0.16;
      ridge(c, "main", t, waist, neck(e) - 0.01 / L, e, 0.045, over(fit), 0.0034, 40);
      skirt(c, "main", shape.with({.theta = V2{e - 0.045, e + 0.045}, .cols = 2, .range = V2{0, 0.98}, .extra = 0.003, .lip = 0}));
      c.loft("main", t, {.from = t.m("shoulder", -0.075), .to = [=](double th) { return neck(th) - 0.004 / L; }, .rows = 8, .cols = 44, .theta = V2{FRONT + 0.2, FRONT + TAU - 0.2}, .offset = over(fit, 0.0028), .lipStart = 0.004, .tear = false});
      // four pegs in their loops
      const double pegs[] = {t.m("chest", 0.045), t.m("chest", -0.065), t.m("waist", -0.01), t.m("belt", -0.03)};
      for (int i = 0; i < 4; i++) {
        if (c.ragged() && i == 2) continue;
        const double y = pegs[i];
        for (const double s : {1, -1}) {
          const double a = FRONT + s * 0.3;
          c.loft("patch", t, {.from = y - 0.019 / L, .to = y + 0.019 / L, .cols = 5, .steps = 3, .theta = V2{a - 0.07, a + 0.07}, .offset = over(fit, 0.003), .lipStart = 0.002, .lipEnd = 0.002, .tear = false});
          piping(c, "rope", t, [&](double f) {
            const double u = f < 0.5 ? f * 2 : 2 - f * 2;
            return V2{y + ((f < 0.5 ? 1 : -1) * 0.0048 * (1 - pow(u, 6))) / L, a - s * 0.3 * u};
          }, above(fit, 0.0052), 0.0028, 20, 5);
        }
        const Pt q = on(t, y, FRONT + 0.02, fit(FRONT, y) + 0.011);
        List<Vec3> peg;
        for (const double f : spread(-1, 1, 7)) peg.push_back(q.p + Vec3(0.027 * f, 0.002 * f, -0.002 * f * f));
        sweep(c.m("peg"), peg, [](double f) { return 0.0036 + 0.0034 * sin(PI * lerp(0.1, 0.9, f)); }, skinAt(t, y), {.cols = 7, .caps = true});
      }
      // big square pockets on the skirts, a hood at the back
      for (const double s : {1, -1}) {
        const double m = FRONT + s * 0.82;
        skirt(c, "main", shape.with({.theta = V2{m - 0.3, m + 0.3}, .cols = 8, .range = V2{0.14, 0.82}, .extra = 0.0042, .lip = 0.003}));
        skirt(c, "ink", shape.with({.theta = V2{m - 0.29, m + 0.29}, .cols = 8, .range = V2{0.25, 0.262}, .extra = 0.0055, .lip = 0}));
      }
      bodyLines(c, "ink", fit, t.m("waist", -0.02), {.front = 0});
      restingHood(c, "main", neck, O + 0.002, {}, 1.05);
      const double w = arm.m("wrist", -0.006);
      const Fit sl = fitted(c, O - 0.002, {.tight = 0.005, .slack = 0.009, .folds = 0.004});
      fittedSleeves(c, "main", w, sl, {.lip = 0.007, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) { strokes(c, "ink", c.tube("arm", side), above(sl, 0.0004), {{w - 0.045 / AL, w - 0.045 / AL, 0, TAU}}, {.width = 0.0016, .taper = false, .n = 16}); });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.0), c.t.torso.m("collar", -0.03)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "varsityjacket",
    .slot = "top",
    .filed = filed("machine-modern americas | modern wasteland"),
    .label = "Award jacket",
    .about = "A wool jacket with leather sleeves, striped ribbing at the neck, the cuffs and the hem, and a big patch of chenille on the breast for something won with a ball at seventeen. Lent to somebody the same winter, and not given back.",
    .walks = {"townsfolk", "performer", "rogue"},
    .tags = {"outer", "ease", "sleeved", "thicksleeves"},
    .channels = {
      {"main", {.label = "Wool", .color = "#7a2430", .kind = "felt"}},
      {"sleeve", {.label = "Leather sleeves", .color = "#ece3cc", .kind = "leather"}},
      {"rib", {.label = "Ribbing", .color = "#7a2430", .kind = "knit"}},
      {"stripe", {.label = "Stripes", .color = "#f0e6cd", .kind = "knit"}},
      {"patch", {.label = "Chenille patch", .color = "#f0e6cd", .kind = "fur"}},
      {"buttons", {.label = "Snaps", .color = "#d8d5cc", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer, hem = t.m("belt", -0.035), hemTop = t.m("belt", 0.028);
      const Line neck = [&t](double th) { return t.m("neckBase", -0.01 - 0.022 * near(th, FRONT, 0.5)); };
      const Fit fit = [=, ease = torsoEase(c)](double th, double tt) { return O + ease(th, tt) - 0.006 * (1 - smoothstep(hem, hemTop, tt)) + 0.009 * sin(PI * smoothstep(hemTop - 0.01 / L, hemTop + 0.1 / L, tt)); };
      c.loft("main", t, {.from = hem, .to = neck, .rows = 40, .offset = over(fit), .lipStart = 0.007, .lipEnd = 0.006});
      // ribbing in three stripes: hem, neck, cuffs
      const auto ribbed = [&](const Tube& tube, double a, double b, const Fit& off, int cols, const Opt<V2>& theta = {}) {
        const auto stripe = [&](const char* ch, double f0, double f1, double up, double steps) {
          c.loft(ch, tube, {.from = lerp(a, b, f0), .to = lerp(a, b, f1), .cols = cols, .steps = steps, .theta = theta, .offset = [=](double, double th, double tt) {
            const double f = (tt - a) / (b - a);
            return off(th, tt) + up + 0.0042 * sqrt(max(0, sin(PI * min(0.97, max(0.03, f))))) + 0.0007 * cos(th * (cols / 2.0));
          }, .tear = false});
        };
        stripe("rib", 0, 1, 0, 6);
        stripe("stripe", 0.28, 0.42, 0.0009, 2);
        stripe("stripe", 0.6, 0.74, 0.0009, 2);
      };
      if (!c.torn()) ribbed(t, hem - 0.004 / L, hemTop, [=] { return O - 0.006; }, 88);
      ribbed(t, t.m("neckBase", -0.012), t.m("neckBase", 0.03), [=](double th) { return O - 0.002 + 0.004 * near(th, BACK, 1.5); }, 72, V2{FRONT + 0.14, FRONT + TAU - 0.14});
      ridge(c, "main", t, hem, neck(FRONT) - 0.006 / L, FRONT, 0.1, over(fit), 0.0028, 50);
      buttonRow(c, "buttons", hem + 0.012 / L, neck(FRONT) - 0.02 / L, c.ragged() ? 5 : 6, FRONT, above(fit, 0.0052), 0.0072, 4);
      // the patch: a five-pointed star, thick as a rug
      const double y = t.m("chest", 0.0);
      const Pt m = on(t, y, FRONT + 0.56, fit(FRONT + 0.56, y) + 0.004);
      if (!c.torn()) ball(c.m("patch"), facing(m.p, m.n, {0.042, 0.042, 0.006}), skinAt(t, y), {.rows = 4, .cols = 20, .warp = [](Vec3& q) {
        const double a = atan2(q.y, q.x) - PI / 2, f = 0.42 + 0.58 * pow(abs(cos(a * 2.5)), 1.5);
        q.x *= f;
        q.y *= f;
      }});
      for (const double s : {1, -1}) {
        const auto pocket = [&](double f) { return V2{t.m("belt", 0.05) + (0.07 * (f - 0.5)) / L, FRONT + s * (0.52 + 0.3 * f)}; };
        piping(c, "sleeve", t, pocket, above(fit, 0.001), 0.0065, 6, 5);
        piping(c, "ink", t, pocket, above(fit, 0.0068), 0.0012, 6, 4);
      }
      bodyLines(c, "ink", fit, hemTop + 0.01 / L, {.front = 0});
      const double w = arm.m("wrist", -0.012);
      const Fit sl = fitted(c, O - 0.003, {.tight = 0.004, .slack = 0.007, .folds = 0.005});
      fittedSleeves(c, "sleeve", w, sl, {.ink = "ink", .neck = neck, .halves = Halves{"main", "main"}});
      c.sides([&](Side side, double, SideBone) {
        if (!c.ragged() || side == Side::L) ribbed(c.tube("arm", side), w - 0.045 / AL, w + 0.008 / AL, [=](double th) { return sl(th, w) - 0.004; }, 32);
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("belt", -0.01), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "tartantrousers",
    .slot = "bottom",
    .filed = filed("modern wasteland"),
    .label = "Tartan trousers with straps",
    .about = "Narrow trousers in red tartan with a zip up the back of each calf, one more where nobody needs one, and a strap that joins the knees: the cloth of clan chiefs and golf clubs, worn by somebody who wanted both to notice.",
    .walks = {"rogue", "performer", "townsfolk"},
    .tags = {"trousers"},
    .channels = {{"main", {.label = "Tartan", .color = "#a3282c", .kind = "check"}}, {"strap", {.label = "Straps & belt", .color = "#1d1a1c", .kind = "leather"}}, {"zip", {.label = "Zips & rings", .color = "#c6c8cc", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &leg = c.t.legL, &t = c.t.torso;
      const double B = LAYER.bottom, L = leg.length, top = seat(c, "main", B), end = leg.m("ankle", -0.035), knee = leg.m("knee", 0.01);
      const Fit off = [=, fold = creases(leg, knee, BACK, 0.003)](double th, double tt) {
        const double k = tt / end, x = (tt * L) / 0.03 + 0.2 * sin(th);
        return B + 0.001 + fold(th, tt) + 0.0035 * smoothstep(0.86, 0.93, k) * (1 - smoothstep(0.965, 0.99, k)) * pow(x - floor(x), 1.6);
      };
      trouserLegs(c, "main", end, over(off), 0.005, finer(leg, knee, 26, 0.14));
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const auto zip = [&](double a, double b, double th) {
          ridge(c, "strap", tube, a, b, th, 0.12, over(off), 0.0012, 16);
          strokes(c, "zip", tube, above(off, 0.002), {{a + 0.004 / L, b - 0.004 / L, th, th}}, {.width = 0.0034, .taper = false, .n = 14});
          const Pt q = on(tube, a + 0.012 / L, th, off(th, a) + 0.0045);
          ball(c.m("zip"), facing(q.p, q.n, {0.0048, 0.011, 0.0025}), skinAt(tube, a), {.rows = 4, .cols = 6});
        };
        zip(leg.m("calf", 0.0), end - 0.004 / L, BACK);
        zip(leg.m("hip", 0.13), leg.m("hip", 0.24), FRONT + (sgn > 0 ? -0.75 : 0.75));
        // the strap below the knee, a ring in front
        if (!(c.torn() && sgn < 0)) {
          const double y = leg.m("knee", -0.06);
          band(c, "strap", tube, y - 0.011 / L, y + 0.011 / L, off(0, y) + 0.0008, 0.003);
          const Pt q = on(tube, y, FRONT, off(FRONT, y) + 0.006);
          const Mat4 m = facing(q.p, q.n);
          List<Vec3> ring;
          for (int i = 0; i < 12; i++) {
            const double a = (TAU * i) / 12;
            ring.push_back(Vec3(cos(a) * 0.013, sin(a) * 0.013, 0).applyMatrix4(m));
          }
          sweep(c.m("zip"), ring, 0.0028, skinAt(tube, y), {.closed = true, .cols = 5});
        }
        legLines(c, "ink", tube, sgn, off, end, {.stack = true});
      });
      tailoring(c, "main", top, B, {.loops = true, .ink = "ink"});
      band(c, "strap", t, top - 0.03, top - 0.004, B, 0.0032);
      rivets(c, "zip", t, top - 0.017, spread(FRONT + 0.3, FRONT + TAU - 0.3, 18), B + 0.0036, 0.0058);
      const Pt b = on(t, top - 0.017, FRONT, B + 0.0045);
      ball(c.m("zip"), facing(b.p, b.n, {0.019, 0.0145, 0.003}), skinAt(t, top), {.rows = 3, .cols = 8, .warp = squared});
      // a flap of the same cloth hanging behind
      if (!c.torn()) skirt(c, "main", {.top = t.sOf(top - 0.03), .hem = c.d.hipY - 0.14, .offset = B + 0.004, .flare = 0.02, .pleats = 0, .theta = V2{BACK - 0.85, BACK + 0.85}, .cols = 14, .clear = 0.02});
    },
    .covers = [](Ctx& c) { return all(seatCover(c, c.t.torso.m("belt", 0.035)), legCover(c.t.legL.m("ankle", -0.035))); },
  });

  registerPart({
    .id = "powersuit",
    .slot = "top",
    .filed = filed("modern scifi"),
    .label = "Jacket with wide shoulders",
    .about = "A double-breasted jacket with pads that carry the shoulder out past the arm and a waist drawn in under them, big buttons, a silk blouse in the opening: a wedge of a silhouette, for a corner office with a plant in it and a telephone the size of a shoe.",
    .walks = {"gentry", "learned"},
    .tags = {"outer", "open", "ease", "thicksleeves"},
    .channels = {{"main", {.label = "Wool", .color = "#2f6f78", .kind = "felt"}}, {"trim", {.label = "Lapels", .color = "#275e66", .kind = "felt"}}, {"shirt", {.label = "Blouse", .color = "#f2ead8"}}, {"buttons", {.label = "Buttons", .color = "#d8b04a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer + 0.001, hem = t.m("hips", -0.03), belt = t.m("belt", 0.04);
      const Line neck = [nk = t.m("neckBase", -0.012)] { return nk; };
      const Fit fit = [=, ease = torsoEase(c, 0.3)](double th, double tt) { return O + ease(th, tt) + 0.012 * (1 - smoothstep(hem, belt, tt)); };
      // the blouse in the V
      bodice(c, "shirt", t.m("chest", -0.12), neckline(c, 0.006), LAYER.top - 0.003, V2{FRONT - 0.75, FRONT + 0.75}, 20, 8);
      collarTrim(c, "shirt", neckline(c, 0.006), LAYER.top - 0.003, 0.012);
      // it closes low and to one side
      const double close = t.m("waist", 0.045), high = t.m("shoulder", -0.02);
      const Fn<double(double tt)> open = [=](double tt) { return 0.42 * pow(smoothstep(close, high, tt), 0.8); };
      c.loft("main", t, {.from = hem, .to = neck, .rows = 44, .cols = 44, .theta = V2{0, 1}, .lipStart = 0.008, .lipEnd = 0.004, .warp = [=, &t](Vec3& p, double, double u, double tt) {
        const double g = max(0.004, open(tt)), th = lerp(FRONT + g, FRONT + TAU - g, u);
        p.copy(on(t, tt, th, fit(th, tt)).p);
      }, .tear = false});
      // the overlap from the right front, and its edge
      const Fn<double(double tt)> edge = [=](double tt) { return FRONT - lerp(0.36, 0.0, smoothstep(close - 0.02 / L, close + 0.09 / L, tt)) - open(tt); };
      c.loft("main", t, {.from = hem, .to = close + 0.05 / L, .rows = 18, .cols = 10, .theta = V2{0, 1}, .lipStart = 0.006, .warp = [=, &t](Vec3& p, double, double u, double tt) {
        const double th = lerp(edge(tt), FRONT + 0.2 + open(tt), u);
        p.copy(on(t, tt, th, fit(th, tt) + 0.0035).p);
      }, .tear = false});
      piping(c, "ink", t, [&](double f) {
        const double tt = lerp(hem, close + 0.05 / L, f);
        return V2{tt, edge(tt)};
      }, above(fit, 0.0032), 0.0014, 16, 4);
      for (int r = 0; r < 3; r++)
        for (const double s : {1, -1}) {
          if (c.ragged() && r == 1 && s > 0) continue;
          const double y = lerp(t.m("belt", 0.0), close - 0.004 / L, r / 2.0);
          button(c, "buttons", y, FRONT + s * (0.24 + 0.03 * r), fit(FRONT, y) + 0.0068, 0.0105);
        }
      // broad lapels up to the shoulders
      for (const double s : {1, -1}) c.loft("trim", t, {.from = close + 0.006 / L, .to = t.m("neckBase", -0.002), .rows = 18, .cols = 6, .theta = V2{0, 1}, .lipEnd = 0.002, .warp = [=, &t, tip = t.m("shoulder", 0.0)](Vec3& p, double, double u, double tt) {
        const double f = smoothstep(close, tip, tt), w = 0.5 * pow(sin(PI * min(0.92, 0.12 + f * 0.8)), 0.9) * (f > 0.74 ? 1 - 0.35 * smoothstep(0.74, 0.8, f) : 1), th = FRONT + s * (open(tt) - 0.02 + u * w);
        p.copy(on(t, tt, th, fit(th, tt) + 0.003 + 0.004 * sin(PI * u)).p);
      }, .tear = false});
      bodyLines(c, "ink", fit, hem + 0.02 / L, {.front = 0});
      for (const double s : {1, -1}) {
        const double m = FRONT + s * 0.95, y = t.m("belt", -0.01);
        c.loft("main", t, {.from = y - 0.03 / L, .to = y + 0.022 / L, .cols = 8, .steps = 4, .theta = V2{m - 0.27, m + 0.27}, .offset = over(fit, 0.0036), .lipStart = 0.003, .tear = false});
        strokes(c, "ink", t, above(fit, 0.0042), {{y + 0.022 / L, y + 0.022 / L, m - 0.27, m + 0.27}}, {.width = 0.0014, .taper = false, .n = 8});
      }
      strokes(c, "ink", t, fit, {{t.m("shoulder", -0.04), hem + 0.01 / L, BACK, BACK}}, {.width = 0.0014, .taper = false, .n = 14});
      // the sleeves come out from under a pad: high and far out at the shoulder, straight down from there
      const double w = arm.m("wrist", -0.008), a0 = arm.m("shoulder", -0.02), a1 = arm.m("shoulder", 0.055), pad = c.torn() ? 0.012 : 0.026;
      const Fit sl = [=, base = fitted(c, O - 0.003, {.tight = 0.005, .slack = 0.008, .folds = 0.003})](double th, double tt) {
        return base(th, tt) + pad * pow(max(0, sin(th)), 0.8) * smoothstep(a0 - 0.03 / AL, a0 + 0.012 / AL, tt) * (1 - smoothstep(a1, a1 + 0.1 / AL, tt)) + 0.005 * (1 - smoothstep(a1, a1 + 0.16 / AL, tt)) * smoothstep(a0, a1, tt);
      };
      fittedSleeves(c, "main", w, sl, {.ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) { rivets(c, "buttons", c.tube("arm", side), w - 0.03 / AL, {205 * DEG}, sl(0, w) + 0.001, 0.006); });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.02), c.t.torso.m("chest", -0.02)), armCover(c.t.armL.m("wrist", -0.012))); },
  });
}

}  // namespace

const Named<FlexoidConfig>& SALON_PRESETS() {
  static const Named<FlexoidConfig> presets{
    // has to go through every door sideways, and has never once been seen to hurry
    {"Silkcountess", {
      .age = "adult",
      .build = "slight",
      .frame = "feminine",
      .features = "fine",
      .colors = {{"skin", "#f1d3bf"}, {"hair", "#e6ddcb"}, {"eyes", "#5b6f8c"}, {"mouth", "#b8485a"}},
      .parts = {{"hair", "wig"}, {"top", "panniergown"}, {"bottom", "briefs"}, {"boots", "heels"}, {"neck", "choker"}, {"ears", "drop"}},
    }},
    // picked for height out of six villages, and made taller
    {"Grenadier", {
      .age = "adult",
      .build = "athletic",
      .features = "square",
      .body = {{"height", 1.92}},
      .colors = {{"skin", "#dca98a"}, {"hair", "#3a2a1e"}, {"eyes", "#4a5a6a"}},
      .parts = {{"hair", "ponytail"}, {"beard", "moustache"}, {"hat", "grenadiercap"}, {"top", "linecoat"}, {"bottom", "breeches"}, {"boots", "tall"}, {"harness", "straps"}, {"hip", "scabbard"}},
    }},
    // sleeps in the saddle, and in a good many other places
    {"Hussar", {
      .age = "adult",
      .build = "athletic",
      .features = "hawk",
      .colors = {{"skin", "#d39a72"}, {"hair", "#241811"}, {"eyes", "#3d3026"}},
      .parts = {{"hair", "plaits"}, {"beard", "curledbeard"}, {"hat", "tallfurcap"}, {"top", "hussarjacket"}, {"bottom", "ridingtrousers"}, {"boots", "cuffedboots"}, {"cape", "pelisse"}, {"hip", "scabbard"}},
    }},
    // knows every inn on the road, and what the soup is made of
    {"Nightcoachman", {
      .age = "adult",
      .build = "heavy",
      .features = "heavy",
      .colors = {{"skin", "#d89a80"}, {"hair", "#5a3a26"}, {"eyes", "#4f5b52"}},
      .parts = {{"hair", "short"}, {"beard", "chops"}, {"hat", "tophat"}, {"top", "redingote"}, {"bottom", "breeches"}, {"boots", "tall"}, {"gloves", "short"}, {"neck", "scarf"}},
    }},
    // walks up and down the pier from four to five, against the wind
    {"Promenader", {
      .age = "adult",
      .build = "slight",
      .frame = "feminine",
      .features = "heart",
      .colors = {{"skin", "#efc9b0"}, {"hair", "#6b4128"}, {"eyes", "#4a6a50"}, {"mouth", "#b4555c"}},
      .parts = {{"hair", "chignon"}, {"hat", "bonnet"}, {"top", "bustledress"}, {"bottom", "briefs"}, {"boots", "heels"}, {"gloves", "short"}},
    }},
    // sings the slow one last, when they have all lost their money
    {"Saloonsinger", {
      .age = "adult",
      .build = "average",
      .frame = "feminine",
      .features = "even",
      .colors = {{"skin", "#e9bd9c"}, {"hair", "#8a3d20"}, {"eyes", "#3f7050"}, {"mouth", "#b3283a"}},
      .parts = {{"hair", "ringlets"}, {"hat", "feathered"}, {"top", "saloondress"}, {"bottom", "stockings"}, {"boots", "lacedboots"}, {"gloves", "fingerless"}, {"neck", "choker"}},
    }},
    // has forty beds, two of them quiet
    {"Wardsister", {
      .age = "adult",
      .build = "average",
      .frame = "feminine",
      .features = "long",
      .colors = {{"skin", "#e6b698"}, {"hair", "#4b3527"}, {"eyes", "#5a6b78"}},
      .parts = {{"hair", "bun"}, {"hat", "nurseveil"}, {"top", PartSelection{.id = "teadress", .colors = {{"main", "#8fa6c0"}}}}, {"bottom", "stockings"}, {"boots", "oxfords"}, {"cape", "nursecape"}, {"harness", "apron"}},
    }},
    // is four over, and it was the wind
    {"Fairwayman", {
      .age = "adult",
      .build = "heavy",
      .features = "round",
      .colors = {{"skin", "#e8b08e"}, {"hair", "#a08462"}, {"eyes", "#5b7a86"}},
      .parts = {{"hair", "balding"}, {"beard", "moustache"}, {"hat", "flatcap"}, {"top", "argylevest"}, {"bottom", "plusfours"}, {"boots", "oxfords"}},
    }},
  };
  return presets;
}

}  // namespace fx::parts

namespace fx {
void bring_parts_salon() {
  parts::bringOldOrder();
  parts::bringSteam();
  parts::bringCentury();
}
}  // namespace fx
