#include "southasia.h"

#include "../config.h"
#include "../core/prims.h"
#include "back.h"
#include "boots.h"
#include "caravan.h"
#include "gear.h"
#include "hair.h"
#include "hats.h"
#include "historic.h"
#include "lie.h"
#include "steppe.h"
#include "tops.h"
#include "util.h"
#include "worlds.h"

/**
 * From the snows to the spice coast: cotton so fine that a coat of it goes through a ring, printed, painted and dyed in
 * every colour there is, silk for the court and brass for the temple. Coats tie under the arm and flare from the waist,
 * trousers bunch at the ankle, skirts are gathered from ten yards. (The long shirt, the draped cloths and the full
 * trousers are in nations, the wound turban and the veil in historic.)
 */
namespace fx::parts {

using gear::on;
using hats::gapOf;
using tops::Fit;

namespace {

constexpr Vec3 X{1, 0, 0}, Y{0, 1, 0};
const char* const GOLD = "#d9a640";

ChannelDef thread(const char* label = "Gold thread") { return {.label = label, .color = "#dca24a", .kind = "braid"}; }

/** What a garment covers, put together from its pieces. */
List<Cover> all(const Cover& one, const List<Cover>& more, const List<Cover>& last) {
  List<Cover> covers{one};
  covers.insert(covers.end(), more.begin(), more.end());
  covers.insert(covers.end(), last.begin(), last.end());
  return covers;
}

/** Rings of bunched cloth where a sleeve or a trouser leg cut a hand too long is pushed up: a ripple that fades out up the limb. */
Fit bunched(double L, double end, double reach, double depth, double pitch = 0.019) {
  return [=](double th, double t) {
    const double h = (end - t) * L;
    return h > reach ? 0 : depth * (1 - smoothstep(reach * 0.45, reach, h)) * (0.5 + 0.5 * sin((h / pitch) * TAU + 0.9 * sin(th * 2 + h * 40)));
  };
}
/** The lines drawn in its folds. */
List<Stroke> bunchLines(double L, double end, double reach, double pitch = 0.019) {
  List<Stroke> lines;
  const int n = toInt(floor(reach / pitch));
  for (const double i : spread(0, n - 1, n)) {
    const double h = (i + 0.72) * pitch, a = 0.7 * i + 0.4;
    lines.push_back({end - h / L, end - (h + 0.004) / L, a, a + 2.1});
  }
  return lines;
}
/** `fittedSleeves` for a sleeve that is bunched: as many rows as its ripples ask for. */
void bunchedSleeves(Ctx& c, const Str& channel, double end, const Fit& sl, const Line& neck, double reach, double pitch, const Str& ink) {
  const Tube* arm = &c.t.armL;
  const double AL = arm->length, elbow = arm->m("elbow");
  shoulderCaps(c, channel, [=, shX = c.d.shX](double ax) { return sl(90 * DEG, arm->tOf(max(ax, shX))); }, neck);
  armholeSeam(c, ink, sl);
  c.sides([&](Side side, double, SideBone) { sleeveTube(c, channel, c.tube("arm", side), end, sl, {.rows = [=](double t) { return (end - t) * AL < reach + 0.015 ? 5.2 / (pitch / AL) : abs(t - elbow) * AL < 0.1 ? 90 : 26; }}); });
}

void onTheBody() {
  registerPart({
    .id = "courtcoat",
    .slot = "top",
    .filed = filed("renaissance-sail southasia"),
    .label = "Court coat with a flared skirt",
    .about = "A coat of the finest white cotton with small flowers woven into it, crossed over the breast and tied with ribbons under the arm, close to the waist and from there down one great gathered skirt to the shin, the sleeves so long that they lie in rings on the forearm; round it a sash of gold thread with its two broad ends hanging before.",
    .walks = {"gentry", "learned", "townsfolk", "performer", "traveller"},
    .tags = {"skirted", "longsleeve"},
    .channels = {{"main", {.label = "Fine cotton", .color = "#f0e7d2"}}, {"trim", thread("Edges & sash ends")}, {"sash", {.label = "Sash", .color = "#a8322f"}}, {"sprig", {.label = "Woven flowers", .color = "#b8483a"}}, {"leaf", {.label = "Leaves", .color = "#4f7a4a"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.003, waist = t.m("waist", -0.022), W = FRONT - 1.12;
      const Fit fit = [=](double, double) { return O; };
      const Line neck = vneck(c, 0.055, 0.5);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); }, {}, 30);
      collarTrim(c, "trim", neck, O, 0.014);
      const auto slant = lapStrip(c, "trim", fit, {.W = W, .neck = neck, .waist = t.m("chest", -0.095), .half = 0.05, .lift = [](double, double) { return 0.0016; }, .from = FRONT - 0.02, .cols = 3});
      // the ribbons it is tied with, at the breast and at the waist
      for (const double drop : {-0.03, -0.095}) {
        if (c.torn() && drop < -0.05) continue;
        const double tt = t.m("chest", drop), a = slant(tt);
        const Pt p = on(t, tt, a - 0.04, O + 0.005);
        const Skin sk = skinAt(t, tt);
        ball(c.m("sash"), facing(p.p, p.n, {0.0085, 0.007, 0.0055}), sk, {.rows = 4, .cols = 8});
        for (const double s : {1, -1}) {
          const Vec3 e = on(t, tt - 0.055 / L, a - 0.04 + s * 0.07, O + 0.004).p, m = on(t, tt - 0.022 / L, a - 0.04 + s * 0.05, O + 0.008).p;
          sweep(c.m("sash"), {p.p, m, e}, Girth(0.0058, 0.0014), sk, {.cols = 5, .caps = true, .up = X});
        }
      }
      const double end = arm.m("wrist", -0.004);
      const Fit base = fitted(c, O - 0.003, {.tight = 0.002, .slack = 0.003, .folds = 0.002}), ring = bunched(AL, end, 0.15, 0.0062), sl = [=](double th, double tt) { return base(th, tt) + ring(th, tt); };
      bunchedSleeves(c, "main", end, sl, neck, 0.15, 0.019, "ink");
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        strokes(c, "ink", tube, [&](double th, double tt) { return sl(th, tt) + 0.0006; }, bunchLines(AL, end, 0.14), {.width = 0.0015, .n = 12});
        band(c, "trim", tube, end - 0.012 / AL, end + 0.002 / AL, O + 0.001, 0.0024);
      });
      // the woven flowers, five petals on a leaf
      const auto sprig = [&c](const Vec3& p, const Vec3& n, const Skin& sk) {
        const Vec3 u = Vec3().crossVectors(Y, n).normalize(), v = Vec3().crossVectors(n, u).normalize();
        const auto at = [&](double x, double y) { return p.clone().addScaledVector(u, x).addScaledVector(v, y); };
        ball(c.m("sprig"), facing(at(0, 0.009), n, {0.0122, 0.0112, 0.0016}), sk, {.rows = 2, .cols = 10, .warp = [](Vec3& q) { const double k = 1 + 0.24 * cos(5 * atan2(q.y, q.x)); q.x *= k, q.y *= k; }});
        ball(c.m("leaf"), facing(at(0, -0.011), n, {0.0044, 0.0112, 0.0013}), sk, {.rows = 2, .cols = 6});
      };
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = c.torn() ? 0.4 : 0.24, .offset = O, .flare = 0.42, .pleats = 15, .pleatDepth = 0.026, .rows = 24, .cols = 92, .bloom = 0.005, .clear = 0.022, .seat = 0.08});
      // (the woven flowers on it, in rows that shift by half)
      skirt(c, "main", shape.with({.sewn = [=](const Sewn& at) {
        for (int r = 0; r < 4; r++) for (int i = 0; i < 9; i++) {
          const double a = ((i + (r % 2) / 2.0) / 9) * TAU;
          if (r < 2 && min(a, TAU - a) < 0.32) continue;
          const auto q = at(FRONT + a, 0.24 + 0.2 * r, 0.0012);
          sprig(q.p, q.n, q.s);
        }
      }}));
      skirtLines(c, "ink", shape, pleatLines(shape), {0.06, 0.88}, 0.007);
      if (!c.ragged()) skirt(c, "trim", shape.with({.range = V2{0.955, 0.99}, .extra = 0.0018, .lip = 0}));
      for (int r = 0; r < 3; r++) for (int i = 0; i < 6; i++) {
        const double th = FRONT + ((i + (r % 2) / 2.0 + 0.25) / 6) * TAU, tt = lerp(waist + 0.075 / L, t.m("chest", 0.03), r / 2.0);
        if (abs(cos(th)) > 0.88 || abs(th - slant(tt)) < 0.2 || tt > neck(th) - 0.05 / L) continue;
        const Pt q = on(t, tt, th, O + 0.001);
        sprig(q.p, q.n, skinAt(t, tt));
      }
      bustLines(c, "ink", fit, {.under = false});
      // the sash: wound flat, with two broad ends down the front
      band(c, "sash", t, waist - 0.026 / L, waist + 0.026 / L, O + 0.002, 0.006, {.cols = 48});
      for (const double y : {-0.009, 0.008}) strokes(c, "ink", t, O + 0.0086, {{waist + y / L, waist + (y + 0.005) / L, 0.4, 5.6}}, {.width = 0.0014, .n = 30});
      if (c.torn()) return;
      for (const auto& [da, f, ex] : {V3{0.05, 0.62, 0.0065}, V3{-0.17, 0.54, 0.009}}) {
        const V2 th{FRONT + da - 0.095, FRONT + da + 0.095};
        skirt(c, "sash", shape.with({.theta = th, .cols = 5, .range = V2{0.0, f - 0.13}, .extra = ex, .lip = 0}));
        skirt(c, "trim", shape.with({.theta = th, .cols = 5, .range = V2{f - 0.135, f}, .extra = ex + 0.0004, .lip = 0.001}));
        if (c.ragged()) continue;
        for (const double x : spread(-0.08, 0.08, 6)) {
          const double y = shape.top - (shape.top - shape.hem) * f;
          const Vec3 a = onSkirt(c, shape, FRONT + da + x, y + 0.004, ex).p, b = onSkirt(c, shape, FRONT + da + x, y - 0.024, ex).p;
          sweep(c.m("trim"), {a, b}, [](double q) { return 0.0019 + 0.0009 * q; }, c.rigid(Hips), {.cols = 4, .caps = true});
        }
      }
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.022), c.t.torso.m("collar", -0.09)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.01))); },
  });

  registerPart({
    .id = "studcoat",
    .slot = "top",
    .filed = filed("medieval-sail southasia"),
    .label = "Quilted coat with gilt nails",
    .about = "A coat to the knee of velvet over a hand's breadth of wadding, stitched in lozenges with a gilt nail at every crossing, a plate of steel laced to each breast and one between the shoulders, sleeves of mail coming out from under the short quilted ones, a shawl round the waist: a gate guard, an elephant's rider, a hired blade between employers.",
    .walks = {"guard", "rogue", "traveller"},
    .tags = {"outer", "skirted", "ease", "longsleeve", "thicksleeves"},
    .channels = {{"main", {.label = "Velvet", .color = "#7c2430"}}, {"nail", {.label = "Gilt nails & rims", .color = GOLD, .kind = "metal"}}, {"plate", {.label = "Plates", .color = "#a9afb3", .kind = "metal"}}, {"mail", {.label = "Mail sleeves", .color = "#868d95", .kind = "mail"}}, {"trim", thread()}, {"sash", {.label = "Shawl", .color = "#3f6a4f"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      constexpr int N = 10;
      constexpr double H = 0.082;
      const double L = t.length, AL = arm.length, O = LAYER.outer, waist = t.m("waist", -0.03);
      const Ease ease = torsoEase(c);
      // the wadding stands up between the lines of stitches, which cross
      const auto puff = [](double th, double y, double n = 10) { return 0.0042 * pow(abs(sin((th - FRONT) * n * 0.5 + (y / H) * PI) * sin((th - FRONT) * n * 0.5 - (y / H) * PI)), 0.5); };
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt) + puff(th, (tt - waist) * L); };
      const Line neck = neckline(c, 0.004);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); }, {}, 44, 80);
      c.loft("main", t, {.from = [=](double th) { return neck(th) - 0.012 / L; }, .to = t.m("neckBase", 0.036), .steps = 5, .theta = V2{FRONT + 0.18, FRONT + TAU - 0.18}, .offset = [=](double k) { return lerp(O + 0.001, 0.0125, k) + 0.004 * sin(PI * k); }, .lipEnd = 0.006});
      piping(c, "trim", t, [&](double f) { return V2{t.m("neckBase", 0.035), lerp(FRONT + 0.18, FRONT + TAU - 0.18, f)}; }, 0.0125, 0.0034, 40, 5);
      // stitches and nails
      const double chest = t.m("chest", 0.07);
      const int rows = toInt(floor(((chest - waist) * L) / H));
      List<Stroke> lines;
      for (int i = 0; i < N; i++) for (int r = 0; r <= rows; r++) for (const double s : {1, -1}) {
        const double a = FRONT + (double(i) / N) * TAU, y0 = waist + (r * H) / L, y1 = min(y0 + H / L, chest + 0.02 / L), k = (y1 - y0) * L / H;
        if (y1 > y0 + 0.01 / L) lines.push_back({y0 + 0.002 / L, y1, a, a + (s * k * TAU) / N});
      }
      strokes(c, "ink", t, [&](double th, double tt) { return O + ease(th, tt) + 0.0012; }, lines, {.width = 0.0016, .taper = false, .n = 8});
      const auto lose = [&c](int i) { return c.ragged() && c.rand(i) < (c.torn() ? 0.55 : 0.25); };
      const auto nail = [&c](const Vec3& p, const Vec3& n, const Skin& sk, double r, double h) { ball(c.m("nail"), facing(p, n, {r, r, h}), sk, {.rows = 3, .cols = 7}); };
      int id = 0;
      for (int r = 0; r <= rows * 2 + 1; r++) for (int i = 0; i < N; i++) {
        const double tt = waist + ((r + 0.02) * H * 0.5) / L, a = FRONT + ((i + (r % 2) / 2.0) / N) * TAU;
        if (tt > neck(a) - 0.02 / L - 0.02 / L || lose(id++) || (tt > t.m("chest", -0.02) && abs(cos(a)) > 0.93)) continue;
        const Pt p = on(t, tt, a, O + ease(a, tt) + 0.0046);
        nail(p.p, p.n, skinAt(t, tt), 0.0062, 0.004);
      }
      // sleeves: quilted to above the elbow, mail from there
      const double cut = arm.m("elbow", 0.07), end = arm.m("wrist", -0.006);
      const Fit qs = fitted(c, O - 0.001, {.tight = 0.003, .slack = 0.003}), ml = fitted(c, LAYER.top, {.tight = 0.002, .slack = 0.003, .folds = 0.002});
      fittedSleeves(c, "main", cut, [=](double th, double tt) { return qs(th, tt) + puff(th, (tt - cut) * AL, 6); }, {.lip = 0.008, .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        c.loft("mail", tube, {.from = cut - 0.03 / AL, .to = end, .rows = 26, .offset = [=](double, double th, double tt) { return ml(th, tt); }, .lipEnd = 0.005});
        band(c, "trim", tube, cut - 0.02 / AL, cut + 0.002 / AL, qs(0, cut) + 0.003, 0.003);
        band(c, "trim", tube, end - 0.02 / AL, end + 0.002 / AL, ml(0, end) + 0.0004, 0.0026);
        for (int i = 0; i < 6; i++) {
          if (lose(200 + i)) continue;
          const Pt p = on(tube, cut - H / AL, (i / 6.0) * TAU + FRONT, qs(0, cut) + 0.0024);
          nail(p.p, p.n, skinAt(tube, cut - H / AL), 0.0046, 0.0032);
        }
      });
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - (c.torn() ? 0.32 : 0.42), .offset = O, .flare = 0.16, .pleats = 6, .pleatDepth = 0.01, .theta = V2{FRONT + 0.05, FRONT + TAU - 0.05}, .rows = 18, .cols = 72, .bloom = 0.01});
      skirt(c, "main", shape.with({.sewn = [=](const Sewn& at) {
        for (int r = 0; r < 5; r++) for (int i = 0; i < 13; i++) {
          const double a = ((i + (r % 2) / 2.0 + 0.25) / 13) * TAU;
          if (lose(300 + r * 20 + i) || min(a, TAU - a) < 0.24) continue;
          const auto q = at(FRONT + a, 0.2 + 0.15 * r, 0.001);
          nail(q.p, q.n, q.s, 0.0062, 0.0036);
        }
      }}));
      if (!c.ragged()) skirt(c, "trim", shape.with({.range = V2{0.93, 0.985}, .extra = 0.002, .lip = 0}));
      for (const V2& edge : {V2{FRONT + 0.05, FRONT + 0.15}, V2{FRONT + TAU - 0.15, FRONT + TAU - 0.05}}) skirt(c, "trim", shape.with({.theta = edge, .cols = 2, .range = V2{0, 0.99}, .extra = 0.0022, .lip = 0}));
      // the plates: one on each breast, one behind, each with a gilt rim, a boss and four laces
      struct Plate { double mid, tt, w, h; };
      for (const Plate& plate : {Plate{FRONT - 0.48, t.m("chest", -0.012), 0.35, 0.115}, Plate{FRONT + 0.48, t.m("chest", -0.012), 0.35, 0.115}, Plate{BACK, t.m("chest", -0.005), 0.5, 0.15}}) {
        const double mid = plate.mid, tt = plate.tt, w = plate.w, h = plate.h;
        if (c.torn() && mid < FRONT) continue;
        const double a = tt - (h * 0.55) / L, b = tt + (h * 0.45) / L;
        const auto up = [=](double th, double y) { return O + ease(th, y) + 0.0066 + 0.0032 * (1 - pow(abs(th - mid) / w, 2)); };
        c.loft("plate", t, {.from = a, .to = b, .cols = 10, .steps = 6, .theta = V2{mid - w, mid + w}, .offset = [=](double, double th, double y) { return up(th, y); }, .lipStart = 0.004, .lipEnd = 0.004, .tear = false});
        const auto rim = [&](double f) {
          const double q = f * 4, k = mod(q, 1);
          return q < 1 ? V2{a, mid - w + 2 * w * k} : q < 2 ? V2{lerp(a, b, k), mid + w} : q < 3 ? V2{b, mid + w - 2 * w * k} : V2{lerp(b, a, k), mid - w};
        };
        piping(c, "nail", t, [&](double f) { return rim(min(0.9999, f)); }, [&](double th, double y) { return up(th, y) + 0.0008; }, 0.0036, 40, 5);
        const Pt p = on(t, tt, mid, up(mid, tt));
        ball(c.m("nail"), facing(p.p, p.n, {0.0135, 0.0135, 0.0075}), skinAt(t, tt), {.rows = 4, .cols = 11});
      }
      girdleShawl(c, "sash", "sash", waist - 0.034 / L, waist + 0.034 / L, O + 0.006, shape.with({.theta = Opt<V2>(), .extra = 0.005}), {.knot = FRONT - 0.7, .drop = 0.2});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.03)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.006))); },
  });

  registerPart({
    .id = "fandress",
    .slot = "top",
    .filed = filed("medieval-sail southasia"),
    .label = "Dancer's silks with a pleated fan",
    .about = "Ten yards of stiff silk with a broad gold border, made up for dancing: a close bodice with short sleeves, one end drawn across the breast to the shoulder, the skirt parted over the knees and between them a fan of sharp pleats that opens when she bends, a shorter fan at the hips, a girdle of gold plates.",
    .walks = {"performer", "gentry", "townsfolk"},
    .frame = "feminine",
    .tags = {"skirted", "halfsleeves"},
    .channels = {{"main", {.label = "Silk", .color = "#b52a55"}}, {"second", {.label = "Bodice & fans", .color = "#1f7a6d"}}, {"trim", thread("Gold border")}, {"gold", {.label = "Girdle", .color = GOLD, .kind = "metal"}}, {"stone", {.label = "Stones", .color = "#c9302c", .kind = "glass"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.001, waist = t.m("waist", -0.035);
      const Line neck = neckline(c, 0.032);
      underBriefs(c, "main");
      bodice(c, "second", waist, neck, O);
      collarTrim(c, "trim", neck, O, 0.016);
      const double end = arm.m("bicep", 0.02);
      const Fit sl = fitted(c, O - 0.002, {.tight = 0.002, .slack = 0.001});
      fittedSleeves(c, "second", end, sl, {.ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) { band(c, "trim", c.tube("arm", side), end - 0.034 / AL, end + 0.002 / AL, sl(0, end) + 0.0004, 0.0026); });
      bustLines(c, "ink", [=](double, double) { return O; });
      // the end drawn across: from the right hip over the left shoulder, folded, its border below
      constexpr double A0 = PI - 0.25, A1 = 0.95;
      const double lo = waist + 0.01 / L, hi = neck(A1) - 0.004 / L;
      struct Fold { double u; const char* channel; double w; };
      for (const Fold& fold : {Fold{-0.028, "trim", 0.0125}, Fold{-0.008, "main", 0.0115}, Fold{0.0095, "main", 0.0115}, Fold{0.0265, "main", 0.0105}}) {
        const double u = fold.u;
        List<Vec3> pts;
        List<Skin> skins;
        for (const double f : spread(0, 1, 22)) {
          const double tt = lerp(lo, hi, pow(f, 1.12)) + (u * (0.8 + 0.2 * (1 - f))) / L, a = lerp(A0, A1, smoothstep(-0.12, 1.05, f)) + u * 1.6 * (1 - 0.4 * f);
          pts.push_back(on(t, tt, a, O + 0.0058 + 0.0012 * (u > 0 ? 1 : 0)).p);
          skins.push_back(skinAt(t, tt));
        }
        const auto nearest = [&](const Vec3& p) {
          int best = 0;
          for (int i = 1; i < static_cast<int>(pts.size()); i++) if (pts[i].distanceToSquared(p) < pts[best].distanceToSquared(p)) best = i;
          return skins[best];
        };
        sweep(c.m(fold.channel), pts, Girth(fold.w, 0.0034), nearest, {.cols = 7, .caps = true, .up = Y});
      }
      // the skirt, close, with a border at the foot; and the fans
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = c.torn() ? 0.34 : 0.17, .offset = O, .flare = 0.14, .pleats = 7, .pleatDepth = 0.01, .rows = 22, .cols = 70, .bloom = 0.003, .clear = 0.02, .seat = 0.07});
      skirt(c, "main", shape);
      skirt(c, "trim", shape.with({.range = V2{0.9, 0.985}, .extra = 0.0018, .lip = 0}));
      skirtLines(c, "ink", shape, {FRONT + 1.0, FRONT - 1.0, FRONT + 1.7, FRONT - 1.7, BACK - 0.4, BACK + 0.4}, {0.12, 0.88}, 0.007);
      const auto fan = [&](double half, int n, double to, double ex) {
        const double a0 = FRONT - half, a1 = FRONT + half;
        for (int i = 0; i < n; i++) {
          const double m = abs((i + 0.5) / n - 0.5) * 2, len = to * (1 - 0.1 * m * m), extra = ex + 0.0011 * (i % 2 ? 1 : 0);
          const SkirtOpts o = shape.with({.theta = V2{lerp(a0, a1, double(i) / n), lerp(a0, a1, (i + 1.3) / n)}, .cols = 3, .extra = extra, .lip = 0});
          skirt(c, "second", o.with({.range = V2{0.0, len - 0.045}}));
          skirt(c, "trim", o.with({.range = V2{len - 0.05, len}, .extra = extra + 0.0004}));
        }
        skirtLines(c, "ink", shape.with({.extra = ex + 0.0014}), spread(a0, a1, n + 1), {0.03, to * 0.9}, 0.0024);
      };
      fan(0.52, 11, c.torn() ? 0.7 : 0.94, 0.0045);
      if (!c.torn()) fan(0.68, 13, 0.3, 0.0085);
      // the girdle: plates on a chain, a drop before
      band(c, "gold", t, waist - 0.02 / L, waist + 0.008 / L, O + 0.0085, 0.0034, {.cols = 48});
      for (int i = 0; i < 15; i++) {
        if (c.ragged() && c.rand(i) < 0.3) continue;
        const double a = FRONT + (i / 15.0) * TAU, tt = waist - 0.006 / L, big = i == 0 ? 1.7 : 1;
        const Pt p = on(t, tt, a, O + 0.013);
        ball(c.m("gold"), facing(p.p, p.n, {0.0125 * big, 0.0125 * big, 0.004}), skinAt(t, tt), {.rows = 3, .cols = 10});
        ball(c.m("stone"), facing(p.p.clone().addScaledVector(p.n, 0.003), p.n, {0.0055 * big, 0.0055 * big, 0.0035}), skinAt(t, tt), {.rows = 3, .cols = 7});
      }
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.035), c.t.torso.m("collar", -0.06)), underBriefsCovers(c), armCover(c.t.armL.m("bicep", 0.01))); },
  });

  registerPart({
    .id = "tiedjacket",
    .slot = "top",
    .filed = filed("medieval-machine southasia"),
    .label = "Short jacket tied at the side",
    .about = "A thin cotton jacket to the hip, one front crossed over the other in a curve and tied with strings at the breast and the side, block-printed along its edges, the sleeves pushed up: carters, boatmen, jugglers, pickpockets and everybody's cousin.",
    .walks = {"labourer", "performer", "rogue", "traveller", "townsfolk", "guard"},
    .tags = {"skirted", "longsleeve"},
    .channels = {{"main", {.label = "Cotton", .color = "#e9dcbd"}}, {"trim", {.label = "Printed edges", .color = "#2f4f86", .kind = "braid"}}, {"print", {.label = "Printed dots", .color = "#a5392c"}}, {"tie", {.label = "Strings", .color = "#c98a35"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &t = c.t.torso, &arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.top + 0.004, waist = t.m("waist", -0.03), W = FRONT + 0.85;
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt); };
      const Line neck = vneck(c, 0.1, 0.6);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); }, {}, 28);
      collarTrim(c, "trim", neck, O, 0.02);
      const auto slant = lapStrip(c, "trim", fit, {.W = W, .neck = neck, .waist = waist, .half = 0.07, .lift = [](double, double) { return 0.0018; }, .from = FRONT + 0.02});
      const double end = arm.m("elbow", -0.09);
      const Fit sl = fitted(c, O - 0.002, {.tight = 0.004, .slack = 0.008, .folds = 0.004}), ring = bunched(AL, end, 0.07, 0.006, 0.022);
      bunchedSleeves(c, "main", end, [=](double th, double tt) { return sl(th, tt) + ring(th, tt); }, neck, 0.07, 0.022, "ink");
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - (c.torn() ? 0.06 : 0.13), .offset = O, .flare = 0.13, .pleats = 9, .pleatDepth = 0.013, .cols = 60, .bloom = 0.006});
      skirt(c, "main", shape);
      if (!c.ragged()) skirt(c, "trim", shape.with({.range = V2{0.84, 0.98}, .extra = 0.0018, .lip = 0}));
      skirt(c, "trim", shape.with({.theta = V2{W - 0.07, W + 0.07}, .cols = 3, .range = V2{0, 0.98}, .extra = 0.0022, .lip = 0}));
      skirtLines(c, "ink", shape, pleatLines(shape), {0.04, 0.6}, 0.006);
      piping(c, "tie", t, [&](double f) { return V2{waist, f * TAU}; }, [&](double th, double tt) { return fit(th, tt) + 0.0016; }, 0.0034, 44, 5);
      for (const bool atWaist : {false, true}) {
        const double tt = atWaist ? waist : t.m("chest", -0.05), a = slant(tt) + 0.09;
        const Pt p = on(t, tt, a, fit(a, tt) + 0.005);
        const Skin sk = skinAt(t, tt);
        ball(c.m("tie"), facing(p.p, p.n, {0.008, 0.0065, 0.005}), sk, {.rows = 4, .cols = 7});
        if (c.torn()) continue;
        for (const double s : {1, -1}) {
          const double y = p.p.y - 0.075 - 0.02 * (s > 0 ? 1 : 0);
          const Vec3 e = atWaist ? onSkirt(c, shape, a + s * 0.09, y, 0.007).p : on(t, tt - 0.06 / L, a + s * 0.07, O + ease(a, tt) + 0.004).p;
          sweep(c.m("tie"), {p.p, p.p.clone().lerp(e, 0.45).addScaledVector(p.n, 0.005), e}, [](double f) { return 0.0028 + (f > 0.85 ? 0.0018 : 0); }, sk, {.cols = 5, .caps = true});
        }
      }
      // dots printed in rows
      for (int r = 0; r < 6; r++) for (int i = 0; i < 14; i++) {
        const double th = FRONT + ((i + (r % 2) / 2.0) / 14) * TAU, tt = lerp(waist + 0.03 / L, t.m("chest", 0.075), r / 5.0);
        if (abs(cos(th)) > 0.88 || tt > neck(th) - 0.03 / L || abs(th - slant(tt)) < 0.14) continue;
        const Pt q = on(t, tt, th, fit(th, tt) + 0.0008);
        ball(c.m("print"), facing(q.p, q.n, {0.0036, 0.0044, 0.0009}), skinAt(t, tt), {.rows = 2, .cols = 6});
      }
      bustLines(c, "ink", fit, {.under = false});
      torsoStrokes(c, "ink", [&](double th, double tt) { return fit(th, tt) + 0.0004; }, {{t.m("waist", 0.07), t.m("waist", 0.03), -1.3, -0.8}, {t.m("waist", 0.07), t.m("waist", 0.03), 1.3, 0.8}}, {}, BACK);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.13)), underBriefsCovers(c), armCover(c.t.armL.m("elbow", -0.07))); },
  });
}

// ---- legs and feet --------------------------------------------------------------------------------

constexpr double BUNCH = 0.21;
double bunchEnd(const Ctx& c) { return c.t.legL.m("ankle", 0.004); }

const BootSpec WORKED{.off = 0.0055, .top = 0.004, .topFn = [](double th) { return 0.006 * near(th, BACK, 1.1) - 0.016 * near(th, FRONT, 1.4); }, .shaftOff = [](double k) { return SHAFT - 0.001 + 0.0006 * (1 - k); }, .throat = 0.056, .sole = 0.0075, .margin = 0.0024, .crisp = 0.4, .toe = Toe::Point};
constexpr double KNOB_SOLE = 0.024, KNOB_MARGIN = 0.003;
const BootSpec KNOB{.off = 0.0022, .top = 0, .sole = KNOB_SOLE, .margin = KNOB_MARGIN, .crisp = 0.24, .toe = Toe::Round};

void onTheLegs() {
  registerPart({
    .id = "bunchtrousers",
    .slot = "bottom",
    .filed = filed("medieval-modern southasia"),
    .label = "Trousers bunched at the ankle",
    .about = "Trousers easy at the hip, tight from the knee down and cut half an arm's length too long, so that they sit in a stack of rings from the calf to the heel: under a long coat at court, under a short jacket on the parade ground, on anyone who rides.",
    .walks = {"guard", "gentry", "performer", "traveller", "rogue", "townsfolk", "learned", "labourer"},
    .tags = {"trousers"},
    .channels = {{"main", {.label = "Cotton", .color = "#e8dfc9"}}, {"band", {.label = "Drawstring", .color = "#a8432e"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube &leg = c.t.legL, &T = c.t.torso;
      const double B = LAYER.bottom, L = leg.length, TL = T.length, top = seat(c, "main", B), end = bunchEnd(c), knee = leg.m("knee"), above = leg.m("knee", -0.2), below = leg.m("knee", 0.02);
      const auto ring = bunched(L, end, BUNCH, 0.0075, 0.0215);
      const Fit off = [=](double th, double t) { return B + 0.001 + 0.012 * smoothstep(0.03, 0.2, t) * (1 - smoothstep(above, below, t)) * (0.7 + 0.3 * near(th, BACK, 1.5)) + ring(th, t); };
      trouserLegs(c, "main", [=, torn = c.torn()](double sgn) { return torn && sgn < 0 ? below : end; }, [=](double, double th, double t) { return off(th, t); }, 0.005, [=](double t) { return (end - t) * L < BUNCH + 0.02 ? 5 / (0.0215 / L) : abs(t - knee) * L < 0.12 ? 100 : 28; });
      c.sides([&](Side side, double sgn, SideBone) {
        if (c.torn() && sgn < 0) return;
        const Tube& tube = c.tube("leg", side);
        strokes(c, "ink", tube, [&](double th, double t) { return off(th, t) + 0.0006; }, bunchLines(L, end, BUNCH - 0.02, 0.0215), {.width = 0.0018, .n = 14});
        strokes(c, "ink", tube, [&](double th, double t) { return off(th, t) + 0.0005; }, {{leg.m("knee", -0.02), leg.m("knee", -0.035), BACK - 0.9, BACK + 0.7}, {leg.m("knee", 0.02), leg.m("knee", 0.03), BACK - 0.6, BACK + 0.9}, {0.09, 0.16, sgn > 0 ? 2.4 : 0.7, sgn > 0 ? 1.7 : 1.4}}, {.width = 0.002});
      });
      band(c, "main", T, top - 0.024 / TL, top + 0.002 / TL, B, 0.004);
      piping(c, "band", T, [&](double f) { return V2{top - 0.011 / TL, FRONT - 0.3 + 0.6 * f}; }, B + 0.0045, 0.0022, 8, 5);
      for (const double s : {1, -1}) piping(c, "band", T, [&](double f) { return V2{top - (0.013 + 0.09 * f) / TL, FRONT + s * (0.02 + 0.06 * f)}; }, B + 0.0048, 0.0026, 5, 5);
    },
    .covers = [](Ctx& c) {
      const double low = bunchEnd(c);
      return List<Cover>{seatCover(c, c.t.torso.m("belt", 0.035)), {.tube = "legL", .from = 0, .to = low - 0.02}, {.tube = "legR", .from = 0, .to = (c.torn() ? c.t.legL.m("knee", -0.01) : low) - 0.02}};
    },
  });

  registerPart({
    .id = "mirrorskirt",
    .slot = "bottom",
    .filed = filed("medieval-machine southasia"),
    .label = "Gathered skirt with little mirrors",
    .about = "A skirt to the ankle gathered from ten yards of cotton onto a cord, dyed in one strong colour with a printed border a foot deep, and sewn all over with coin-sized mirrors that throw spots of light on the wall when she turns: a market in the desert, a well, a wedding.",
    .walks = {"townsfolk", "performer", "labourer", "gentry", "traveller"},
    .frame = "feminine",
    .channels = {{"main", {.label = "Cotton", .color = "#c8542c"}}, {"border", {.label = "Broad border", .color = "#7a1f3a"}}, {"trim", thread("Needlework")}, {"mirror", {.label = "Mirrors", .color = "#dfe8ec", .kind = "metal"}}, {"cord", {.label = "Cord & tassels", .color = "#2f6a5a"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, B = LAYER.bottom + 0.001, top = t.m("belt", 0.05);
      underBriefs(c, "main");
      const SkirtOpts shape = ownThigh({.top = t.sOf(top), .hem = c.torn() ? 0.24 : 0.09, .offset = B, .flare = 0.5, .pleats = 16, .pleatDepth = 0.027, .rows = 24, .cols = 96, .bloom = 0.008, .clear = 0.02, .seat = 0.08});
      // (each mirror in a ring of needlework)
      skirt(c, "main", shape.with({.sewn = [&c](const Sewn& at) {
        int r = 0;
        for (const double v : {0.29, 0.4, 0.62, 0.86}) {
          for (int i = 0; i < 10; i++) {
            if (c.ragged() && c.rand(r * 16 + i) < (c.torn() ? 0.6 : 0.3)) continue;
            const auto q = at(FRONT + ((i + (r % 2) / 2.0 + 0.25) / 10) * TAU, v, 0.0022);
            const double k = v > 0.8 ? 1.25 : 1;
            ball(c.m("trim"), facing(q.p, q.n, {0.0178 * k, 0.0178 * k, 0.0026}), q.s, {.rows = 2, .cols = 12});
            ball(c.m("mirror"), facing(q.p.clone().addScaledVector(q.n, 0.0016), q.n, {0.0115 * k, 0.0115 * k, 0.003}), q.s, {.rows = 2, .cols = 10});
          }
          r++;
        }
      }}));
      skirt(c, "border", shape.with({.range = V2{0.75, 0.985}, .extra = 0.0014, .lip = 0}));
      for (const V2& r : {V2{0.735, 0.765}, V2{0.955, 0.988}, V2{0.5, 0.52}}) skirt(c, "trim", shape.with({.range = r, .extra = 0.0022, .lip = 0}));
      // (none in the middle, where the cloth between two parted legs draws a line out into a strip)
      List<double> folds;
      for (const double a : pleatLines(shape)) if (!near(a, FRONT, 0.12) && !near(a, BACK, 0.12)) folds.push_back(a);
      skirtLines(c, "ink", shape.with({.extra = 0.0012}), folds, {0.05, 0.93}, 0.0075);
      band(c, "trim", t, top - 0.03 / L, top + 0.003 / L, B, 0.0046);
      if (c.torn()) return;
      // the ends of the cord, each with its tassel
      for (const auto& [da, len] : {V2{-0.06, 0.15}, V2{0.05, 0.2}}) {
        const double a = FRONT + 0.75;
        const Vec3 p = on(t, top - 0.012 / L, a, B + 0.007).p, e = onSkirt(c, shape, a + da, p.y - len, 0.007).p;
        const Skin& hips = c.rigid(Hips);
        sweep(c.m("cord"), {p, p.clone().lerp(onSkirt(c, shape, a + da * 0.5, p.y - len * 0.5, 0.007).p, 1), e}, 0.0026, hips, {.cols = 5});
        sweep(c.m("cord"), {e.clone().addScaledVector(Y, 0.008), e, e.clone().addScaledVector(Y, -0.034)}, [](double f) { return 0.0048 + 0.003 * min(1, f * 2); }, hips, {.cols = 7, .caps = true});
      }
    },
    .covers = underBriefsCovers,
  });

  registerPart({
    .id = "workedshoes",
    .slot = "boots",
    .filed = filed("medieval-modern southasia"),
    .label = "Shoes worked in gold thread",
    .about = "Flat shoes of soft leather cut low round the foot, no left and no right to them, covered to the edge in flowers of gold and coloured thread, the toe drawn out into a thin tongue that curls back over it: they take a week to stop hurting.",
    .walks = {"guard", "gentry", "performer", "traveller", "rogue", "townsfolk", "learned", "labourer"},
    .channels = {{"main", {.label = "Leather", .color = "#8a3a26", .kind = "leather"}}, {"sole", {.label = "Sole", .color = "#5a3b24", .kind = "leather"}}, {"trim", {.label = "Gold thread", .color = "#d9b04a"}}, {"flower", {.label = "Coloured thread", .color = "#2f7a78"}}},
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, WORKED);
        const double k = sh.ft;
        upper(sh, "main", 28);
        sole(sh, "sole");
        welt(sh, "trim", 0.0017);
        shaft(sh, "main");
        collar(sh, "trim", 0.0026, 0.0004, 20);
        // a flower over the toes with a stem either side of it, and a line back along both quarters
        const auto at = [&](double z, double a) { return V2{sh.fz(z), a * DEG}; };
        constexpr int petals = 6;
        for (int i = 0; i < petals; i++) {
          const double a = (double(i) / petals) * TAU;
          seam(sh, "flower", [&](double f) {
            const double r = 0.0175 * sin(PI * f), b = a + (f - 0.5) * 1.1;
            return at(0.119 + r * sin(b), 90 + r * 1900 * cos(b));
          }, 0.0009, 0.0026, 8);
        }
        seam(sh, "trim", [&](double f) { return at(0.1195 + 0.0026 * sin(f * TAU), 90 + 5 * cos(f * TAU)); }, 0.0014, 0.0022, 8);
        for (const double s : {1, -1}) seam(sh, "trim", [&](double f) { return at(lerp(0.142, 0.03, f), 90 + s * (20 + 44 * sin(min(1, f * 1.25) * PI * 0.5))); }, 0.0007, 0.0021, 14);
        if (c.torn() && sgn > 0) return;
        const Vec3 tip = toeTip(sh);
        List<Vec3> tongue;
        for (const auto& [y, z] : {V2{-0.003, -0.016}, V2{0.003, 0.0}, V2{0.014, 0.007}, V2{0.0245, 0.003}, V2{0.0275, -0.008}, V2{0.0215, -0.014}}) tongue.push_back(tip.clone().add(Vec3(0, y * k, z * k)));
        sweep(c.m("main"), tongue, [&](double f) { return Girth(0.0082 * k * (1 - 0.62 * f), 0.0042 * k * (1 - 0.5 * f)); }, c.rigid(side == Side::L ? LeftToes : RightToes), {.cols = 7, .caps = true, .up = X});
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, WORKED); },
  });

  registerPart({
    .id = "knobsandals",
    .slot = "boots",
    .filed = filed("ancient medieval-machine southasia"),
    .label = "Wooden sandals with a toe knob",
    .about = "A sole of light wood carved to the shape of the foot, standing on two low blocks, and nothing to hold it on but a post with a knob between the great toe and the next: teachers, hermits, bathers coming up from the river. The clack can be heard from the next street.",
    .walks = {"learned", "labourer", "townsfolk", "gentry"},
    .channels = {{"main", {.label = "Wood", .color = "#9a6a3e", .kind = "plastic"}}, {"knob", {.label = "Post & knob", .color = "#d9b04a", .kind = "metal"}}, {"inlay", {.label = "Inlay", .color = "#ead9ae"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, SideBone) {
        const Shoe sh = shoe(c, side, sgn, KNOB);
        const Skin &toes = c.rigid(side == Side::L ? LeftToes : RightToes), &foot = c.rigid(sh.footBone);
        const double k = sh.ft, cx = c.d.hipX * sgn;
        sole(sh, "main");
        // hollowed out between two blocks: an arch in shadow on either side
        for (const double e : {1, -1}) {
          const Vec3 q = footEdge(sh, Vec3(cx, 0.008, 0.038 * k), Vec3(e, 0, 0));
          ball(c.m("ink"), facing(Vec3(q.x + e * KNOB_MARGIN, 0.0035, 0.038 * k), Vec3(e, 0, 0), {0.034 * k, 0.0105, 0.0024}), foot, {.rows = 4, .cols = 12});
        }
        // the post comes up between the toes
        Vec3 p, n;
        sh.foot.surf(sh.fz(0.1295), (sgn > 0 ? 180 - 63 : 63) * DEG, p, n);
        const double top = p.y + 0.0075;
        sweep(c.m("knob"), {Vec3(p.x, KNOB_SOLE - 0.004, p.z), Vec3(p.x, top, p.z)}, [&](double f) { return (0.0034 + 0.001 * (1 - f)) * k; }, toes, {.cols = 7, .caps = true});
        if (!(c.torn() && sgn > 0)) ball(c.m("knob"), xf({p.x, top + 0.004, p.z}, {0, 0, 0}, {0.0098 * k, 0.0072 * k, 0.0098 * k}), toes, {.rows = 6, .cols = 12});
        if (!c.ragged()) rimLine(sh, "inlay", -0.0045, [](double) { return KNOB_SOLE + 0.0003; }, 0.0013, 30);
      });
    },
  });
}

// ---- on the head -----------------------------------------------------------------------------------

void onTheHead() {
  registerPart({
    .id = "plumeturban",
    .slot = "hat",
    .filed = filed("medieval-machine southasia"),
    .label = "Tight turban with a jewelled plume",
    .about = "A turban wound flat and close in bands of two colours, low over the ears and rising to the back, a broad gold ribbon tied across it and, standing at the front, a jewel with a heron's plume nodding over it: a prince on a bad day, a wrestler on a good one.",
    .walks = {"gentry", "guard", "performer", "rogue", "traveller", "townsfolk"},
    .channels = {{"main", {.label = "Wound cloth", .color = "#c9782c"}}, {"second", {.label = "Second cloth", .color = "#e8cf8e"}}, {"trim", thread("Ribbon")}, {"gold", {.label = "Jewel setting", .color = GOLD, .kind = "metal"}}, {"stone", {.label = "Stone", .color = "#2f8a6a", .kind = "glass"}}, {"plume", {.label = "Plume", .color = "#1f1d22", .kind = "felt"}}},
    .hat = HatDef{.line = 0.66, .hair = "tuck"},
    .build = [](Ctx& c) {
      const Skin& hd = c.rigid(Head);
      const double hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.06) + 0.002;
      const Mat4 m = bandFrame(c, line - 0.045, g, {.tilt = -9});
      const auto V = [&](double r, double a, double y) { return Vec3(r * cos(a), y, r * sin(a)).applyMatrix4(m); };
      // the cap underneath, and rolls of cloth laid round it, each tilted its own way
      lathe(c.m("main"), {{1.0, -0.015}, {1.05, 0.0}, {1.08, 0.05}, {1.02, 0.1}, {0.86, 0.142}, {0.55, 0.168}, {0, 0.176}}, m, hd, {.cols = 40});
      struct Roll { double r, y, amp, ph, w; const char* channel; };
      constexpr Roll rolls[] = {{1.055, 0.012, 0.004, 1.2, 0.021, "main"}, {1.085, 0.038, 0.014, 2.6, 0.02, "second"}, {1.085, 0.05, 0.02, 0.5, 0.022, "main"}, {1.045, 0.083, 0.018, 3.6, 0.021, "main"}, {0.985, 0.103, 0.02, 1.4, 0.02, "second"}, {0.875, 0.13, 0.017, 4.4, 0.022, "main"}, {0.69, 0.151, 0.012, 2.0, 0.021, "main"}, {0.46, 0.166, 0.008, 5.2, 0.02, "second"}, {0.22, 0.174, 0.004, 1.0, 0.02, "main"}};
      for (const Roll& roll : rolls) {
        const double loose = c.ragged() ? 0.006 * noise1(roll.ph * 3) : 0;
        List<Vec3> pts;
        for (const double a : spread(0, TAU * (35 / 36.0), 36)) {
          const double u = cos(a - roll.ph), h = roll.y + roll.amp * u;
          pts.push_back(V(roll.r - 0.1 * roll.amp * u * (roll.y > 0.09 ? 4 : 0) + loose * sin(a * 2), a, h));
        }
        sweep(c.m(roll.channel), pts, Girth(roll.w * hs, 0.0095 * hs), hd, {.closed = true, .cols = 7, .up = Y});
      }
      // the ribbon, up from both temples to a point over the brow
      const auto rib = [&](double s, double f) { return V(1.135 - 0.02 * f, FRONT + s * lerp(0.02, 1.35, f), 0.088 - 0.055 * pow(f, 0.8)); };
      List<Vec3> ribbon;
      for (const double f : spread(1, 0, 9)) ribbon.push_back(rib(-1, f));
      const List<double> over = spread(0, 1, 9);
      for (size_t i = 1; i < over.size(); i++) ribbon.push_back(rib(1, over[i]));
      sweep(c.m("trim"), ribbon, Girth(0.0125 * hs, 0.0024 * hs), hd, {.cols = 6, .caps = true, .up = Y});
      if (c.torn()) return;
      const Vec3 p = V(1.16, FRONT, 0.09), n = Vec3(0, 0.12, 1).normalize();
      ball(c.m("gold"), facing(p, n, {0.0165 * hs, 0.0205 * hs, 0.006 * hs}), hd, {.rows = 4, .cols = 14});
      ball(c.m("stone"), facing(p.clone().addScaledVector(n, 0.0045 * hs), n, {0.0092 * hs, 0.0125 * hs, 0.006 * hs}), hd, {.rows = 5, .cols = 10});
      for (int i = 0; i < 9; i++) {
        const double a = (i / 9.0) * TAU;
        ball(c.m("gold"), facing(p.clone().add(Vec3(cos(a) * 0.0185 * hs, sin(a) * 0.0225 * hs, 0.001)), n, 0.0034 * hs), hd, {.rows = 3, .cols = 6});
      }
      // the stem and the plume
      const Vec3 s0 = p.clone().addScaledVector(Y, 0.018 * hs), s1 = s0.clone().add(Vec3(0, 0.03 * hs, -0.004 * hs));
      sweep(c.m("gold"), {s0, s1}, [&](double f) { return (0.0036 + 0.0022 * f) * hs; }, hd, {.cols = 7, .caps = true});
      const auto barb = [&](double x, double y, double z) { return s1.clone().add(Vec3(x, y, z).multiplyScalar(hs)); };
      for (int i = 0; i < (c.ragged() ? 3 : 7); i++) {
        const double x = (i / 6.0 - 0.5) * 0.052, h = 0.16 - 0.025 * abs(i / 3.0 - 1);
        sweep(c.m("plume"), {s1, barb(x * 0.5, h * 0.45, 0.004), barb(x, h * 0.85, -0.012), barb(x * 1.4, h, -0.045), barb(x * 1.6, h * 0.86, -0.07)}, [&](double f) { return Girth(0.0072 * hs * pow(sin(PI * lerp(0.12, 0.93, f)), 0.6), 0.003 * hs); }, hd, {.cols = 5, .caps = true, .up = X});
      }
    },
  });

  registerPart({
    .id = "studcap",
    .slot = "hat",
    .filed = filed("medieval-sail southasia"),
    .label = "Quilted war cap",
    .about = "A thick cap of quilted velvet drawn up to a brass knob, a flap to cover each cheek and a long one for the neck, gilt nails at every crossing of the stitches and a short brass bar before the nose: lighter than iron, cooler than iron, and it floats.",
    .walks = {"guard", "rogue"},
    .channels = {{"main", {.label = "Velvet", .color = "#7c2430"}}, {"nail", {.label = "Nails & knob", .color = GOLD, .kind = "metal"}}, {"trim", thread()}, {"ink", INK}},
    .hat = HatDef{.line = 0.71, .hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const Skin& hd = c.rigid(Head);
      const double hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.03) + 0.003;
      const Mat4 m = bandFrame(c, line - 0.02, g, {.tilt = -4});
      constexpr int G = 12;
      const List<V2> prof{{1.02, -0.01}, {1.055, 0.02}, {1.05, 0.07}, {0.97, 0.115}, {0.8, 0.155}, {0.56, 0.188}, {0.3, 0.211}, {0.1, 0.223}, {0, 0.224}};
      lathe(c.m("main"), prof, m, hd, {.cols = 72, .warp = [](Vec3& p, double a) {
        const double s = 1 + 0.032 * (pow(abs(sin((a * G) / 2)), 0.6) - 0.5) * smoothstep(0.215, 0.12, p.y);
        p.x *= s, p.z *= s;
      }});
      const auto at = [&](double a, double i, double e = 0) {
        const double f = min(static_cast<double>(prof.size()) - 1.001, i);
        const int j = toInt(floor(f));
        const double r = lerp(prof[j][0], prof[j + 1][0], f - j) + e, y = lerp(prof[j][1], prof[j + 1][1], f - j);
        return Vec3(r * cos(a), y, r * sin(a)).applyMatrix4(m);
      };
      for (int i = 0; i < G; i++) {
        const double a = (double(i) / G) * TAU;
        List<Vec3> pts;
        for (const double q : spread(0.6, 7, 10)) pts.push_back(at(a, q, -0.009));
        sweep(c.m("ink"), pts, 0.0018 * hs, hd, {.cols = 4});
        for (const double q : {1.6, 2.7, 3.8}) {
          if (c.ragged() && c.rand(i * 3 + q) < 0.3) continue;
          ball(c.m("nail"), facing(at(a, q, 0.004), Vec3(cos(a), 0.4 * (q - 1), sin(a)).normalize(), {0.005 * hs, 0.005 * hs, 0.0036 * hs}), hd, {.rows = 3, .cols = 7});
        }
      }
      lathe(c.m("trim"), {{1.03, -0.016}, {1.085, -0.012}, {1.085, 0.014}, {1.05, 0.019}}, m, hd, {.cols = 44});
      lathe(c.m("nail"), {{0.2, 0.218}, {0.17, 0.228}, {0.07, 0.234}, {0.1, 0.246}, {0.09, 0.256}, {0, 0.262}}, m, hd, {.cols = 14});
      // the bar before the nose
      if (!c.torn()) {
        const Vec3 b = at(FRONT, 1, 0.03);
        sweep(c.m("nail"), {b.clone().add(Vec3(0, 0.022 * hs, -0.002)), b, b.clone().add(Vec3(0, -0.03 * hs, 0.004 * hs)), b.clone().add(Vec3(0, -0.06 * hs, 0.011 * hs))}, [&](double f) { return Girth((0.0056 + 0.004 * smoothstep(0.7, 0.9, f)) * hs, 0.0026 * hs); }, hd, {.cols = 7, .caps = true, .up = X});
      }
      // flaps over the cheeks, and the neck-piece
      const Tube& head = c.t.head;
      const double y0 = line - 0.035, chin = head.m("chin"), yl = head.sOf(y0 + 0.02), yc = head.sOf(chin) + 0.01 * hs;
      curtain(c, "main", {.a0 = 52, .top = y0, .bottom = [=](double a) { return lerp(yl, yc, pow(near(a * DEG, 78 * DEG, 0.48), 0.55)); }, .gap = [=](double) { return (g + 0.0075) / hs; }, .thick = 0.0085, .hang = 0.1, .rows = 9, .cols = 84, .rigid = true});
      curtain(c, "main", {.a0 = 106, .top = y0, .bottom = [low = c.d.shoulderY + (c.torn() ? 0.07 : 0.022)](double) { return low; }, .gap = [=](double a) { return (g + 0.005 + 0.012 * smoothstep(106, 160, a)) / hs; }, .thick = 0.0085, .hang = 0.24, .rows = 10, .cols = 40});
      for (const double s : {1, -1}) for (const auto& [a, y] : {V2{66, 0.32}, V2{82, 0.32}, V2{74, 0.6}, V2{92, 0.6}}) {
        if (c.ragged() && c.rand(a + y + s) < 0.3) continue;
        const Pt q = onHead(c, lerp(y0, chin + 0.02, y), FRONT - s * a * DEG, (g + 0.0125) / hs);
        ball(c.m("nail"), facing(q.p, q.n, {0.0048 * hs, 0.0048 * hs, 0.0034 * hs}), hd, {.rows = 3, .cols = 7});
      }
    },
  });

  registerPart({
    .id = "tieredcrown",
    .slot = "hat",
    .filed = filed("medieval-sail southasia southseas"),
    .label = "Tiered dance crown",
    .about = "A tall crown of gilded paste and tin in rings that grow smaller to a bud at the top, a fringe of gold leaves over the brow, a round flower over each ear with a tassel under it: somebody is a queen, a god or a monkey king from sundown until the lamps go out.",
    .walks = {"performer", "gentry"},
    .channels = {{"main", {.label = "Gilding", .color = GOLD, .kind = "metal"}}, {"stone", {.label = "Stones", .color = "#c9302c", .kind = "glass"}}, {"green", {.label = "Green stones", .color = "#2f8a6a", .kind = "glass"}}, {"tassel", {.label = "Tassels", .color = "#c9302c"}}},
    .hat = HatDef{.line = 0.74, .hair = "tuck"},
    .build = [](Ctx& c) {
      const Skin& hd = c.rigid(Head);
      const double hs = c.d.hs, line = lineOf(c), g = gapOf(c, line - 0.03) + 0.002;
      const Mat4 m = bandFrame(c, line - 0.012, g, {.tilt = -6});
      const auto V = [&](double r, double a, double y) { return Vec3(r * cos(a), y, r * sin(a)).applyMatrix4(m); };
      const auto out = [](double a, double u = 0) { return Vec3(cos(a), u, sin(a)).normalize(); };
      const auto round = [](double a) { return Vec3(-sin(a), 0, cos(a)); };
      lathe(c.m("main"), {{1.02, -0.01}, {1.07, -0.004}, {1.075, 0.03}, {1.04, 0.035}, {1.03, 0.062}, {0.92, 0.07}, {0.95, 0.086}, {0.86, 0.095}, {0.8, 0.125}, {0.7, 0.13}, {0.735, 0.146}, {0.65, 0.155}, {0.58, 0.183}, {0.48, 0.188}, {0.51, 0.202}, {0.43, 0.21}, {0.34, 0.236}, {0.24, 0.24}, {0.27, 0.252}, {0.17, 0.262}, {0.2, 0.284}, {0.1, 0.312}, {0.03, 0.334}, {0, 0.336}}, m, hd, {.cols = 36});
      int id = 0;
      const auto lose = [&] { return c.ragged() && c.rand(id++) < (c.torn() ? 0.55 : 0.25); };
      // a leaf standing on every ring, stones between them
      struct Ring { double r, y; int n; double k; };
      for (const Ring& ring : {Ring{1.0, 0.046, 11, 1.25}, Ring{0.865, 0.11, 9, 1.15}, Ring{0.655, 0.168, 7, 1}, Ring{0.42, 0.222, 6, 0.8}}) {
        const double r = ring.r, y = ring.y, k = ring.k;
        for (int i = 0; i < ring.n; i++) {
          const double a = FRONT + (double(i) / ring.n) * TAU;
          if (!lose()) sweep(c.m("main"), {V(r + 0.045, a, y - 0.012), V(r + 0.05, a, y + 0.008 * k), V(r + 0.02, a, y + 0.034 * k)}, [&](double f) { return Girth(0.0135 * k * hs * pow(sin(PI * lerp(0.3, 0.97, f)), 0.7), 0.0024 * hs); }, hd, {.cols = 6, .caps = true, .up = round(a)});
          if (!lose()) ball(c.m(i % 2 ? "green" : "stone"), facing(V(r + 0.075, a, y - 0.004), out(a), {0.0064 * k * hs, 0.0064 * k * hs, 0.0044 * hs}), hd, {.rows = 4, .cols = 8});
        }
      }
      // little leaves that hang over the brow
      for (const double a : spread(FRONT - 1.05, FRONT + 1.05, 13)) {
        if (!lose()) sweep(c.m("main"), {V(1.08, a, 0.0), V(1.1, a, -0.014), V(1.085, a, -0.028)}, [&](double f) { return Girth(0.0068 * hs * sin(PI * lerp(0.35, 0.96, f)), 0.0014 * hs); }, hd, {.cols = 5, .caps = true, .up = round(a)});
      }
      // the flowers at the ears
      for (const double s : {1, -1}) {
        if (c.torn() && s > 0) continue;
        const double a = FRONT + s * 1.42;
        const Vec3 p = V(1.13, a, -0.022), n = out(a, 0.05), u = Vec3().crossVectors(Y, n).normalize();
        for (int i = 0; i < 9; i++) {
          const double b = (i / 9.0) * TAU;
          ball(c.m("main"), facing(p.clone().addScaledVector(u, cos(b) * 0.0165 * hs).addScaledVector(Y, sin(b) * 0.0165 * hs), n, {0.0074 * hs, 0.0074 * hs, 0.004 * hs}), hd, {.rows = 3, .cols = 7});
        }
        ball(c.m("stone"), facing(p.clone().addScaledVector(n, 0.002 * hs), n, {0.0105 * hs, 0.0105 * hs, 0.0062 * hs}), hd, {.rows = 5, .cols = 10});
        const Vec3 e = p.clone().addScaledVector(Y, -0.026 * hs).addScaledVector(n, 0.002 * hs);
        ball(c.m("main"), facing(e, n, 0.0058 * hs), hd, {.rows = 4, .cols = 7});
        sweep(c.m("tassel"), {e, e.clone().addScaledVector(Y, -0.03 * hs), e.clone().addScaledVector(Y, -0.058 * hs)}, [&](double f) { return (0.0042 + 0.0032 * smoothstep(0, 0.4, f)) * hs; }, hd, {.cols = 8, .caps = true});
      }
    },
  });
}

// ---- arms, ankles, neck, hip and back ---------------------------------------------------------------------

void besides() {
  registerPart({
    .id = "bangles",
    .slot = "arms",
    .filed = filed("ancient-machine mideast southasia africa"),
    .label = "Stacked bangles",
    .about = "Bangles of glass on each forearm, a gold one at either end of the row to hold it in, and a band with a stone round the left upper arm: they ring at every gesture, which is the idea.",
    .walks = {"performer", "gentry", "townsfolk", "labourer"},
    .channels = {{"main", {.label = "Gold", .color = GOLD, .kind = "metal"}}, {"glass", {.label = "Glass", .color = "#b5283f", .kind = "glass"}}, {"second", {.label = "Second glass", .color = "#2f7a5a", .kind = "glass"}}, {"stone", {.label = "Stone", .color = "#c9302c", .kind = "glass"}}},
    .build = [](Ctx& c) {
      const Tube& arm = c.t.armL;
      const double AL = arm.length, w = armGapH(c, true) + 0.0036, u = armGap(c) + 0.003;
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const int n = c.torn() ? 2 : c.ragged() ? 4 : 6;
        for (int i = 0; i < n; i++) {
          const bool edge = i == 0 || i == n - 1;
          const double h = 0.014 + i * 0.0142, tilt = 0.0016 * sin(i * 2.3 + sgn);
          piping(c, edge ? "main" : i % 2 ? "glass" : "second", tube, [&](double f) { return V2{arm.m("wrist", -h - tilt * cos(f * TAU + i)), f * TAU}; }, w + 0.0005 * (i % 2), edge ? 0.0058 : 0.005, 28, 7);
        }
        if (sgn < 0) return;
        const double b = arm.m("bicep", 0.01);
        band(c, "main", tube, b - 0.007 / AL, b + 0.007 / AL, u - 0.002, 0.0042);
        const Pt p = on(tube, b, 0, u + 0.0035);
        const Skin sk = skinAt(tube, b);
        ball(c.m("main"), facing(p.p, p.n, {0.0135, 0.0135, 0.0045}), sk, {.rows = 4, .cols = 11});
        ball(c.m("stone"), facing(p.p.clone().addScaledVector(p.n, 0.003), p.n, {0.008, 0.008, 0.005}), sk, {.rows = 4, .cols = 9});
      });
    },
  });

  registerPart({
    .id = "anklebells",
    .slot = "legs",
    .filed = filed("medieval-machine southasia africa"),
    .label = "Dancer's ankle bells",
    .about = "A pad of leather buckled round each shin above the foot with three rows of small brass bells sewn to it, a hundred to a leg for somebody who has earned them: every step is heard, and every wrong one.",
    .walks = {"performer"},
    .channels = {{"main", {.label = "Pad", .color = "#7a2430", .kind = "leather"}}, {"bell", {.label = "Bells", .color = GOLD, .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const double g = shinGap(c) + 0.001;
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        band(c, "main", tube, leg.m("ankle", -0.094), leg.m("ankle", -0.03), g, 0.0042);
        for (int r = 0; r < 3; r++) for (int i = 0; i < 15; i++) {
          if (c.ragged() && c.rand(i + r * 15 + (sgn > 0 ? 50 : 0)) < (c.torn() ? 0.6 : 0.3)) continue;
          constexpr double heights[] = {0.043, 0.06, 0.077};
          const double a = ((i + (r % 2) / 2.0) / 15) * TAU, tt = leg.m("ankle", -heights[r]);
          const Pt p = on(tube, tt, a, g + 0.0082);
          const Skin sk = skinAt(tube, tt);
          ball(c.m("bell"), facing(p.p, p.n, 0.0064), sk, {.rows = 5, .cols = 8});
          // the slit it rings through
          const Vec3 q = p.p.clone().addScaledVector(p.n, 0.0052).addScaledVector(Y, -0.0022), u = Vec3().crossVectors(Y, p.n).normalize();
          sweep(c.m("ink"), {q.clone().addScaledVector(u, -0.0036).addScaledVector(p.n, -0.0008), q, q.clone().addScaledVector(u, 0.0036).addScaledVector(p.n, -0.0008)}, 0.0009, sk, {.cols = 4, .caps = true});
        }
      });
    },
  });

  registerPart({
    .id = "flowergarland",
    .slot = "neck",
    .filed = filed("ancient medieval-modern southasia | medieval-modern southseas"),
    .label = "Garland of flowers",
    .about = "A thick rope of orange and yellow blossoms threaded that morning, down to the waist, with a white one at every hand's breadth and a tassel of petals at the bottom: for a guest, a winner, a bride, a politician or a bullock.",
    .walks = {"performer", "townsfolk", "learned", "gentry", "labourer", "traveller"},
    .channels = {{"main", {.label = "Orange blossoms", .color = "#e0761f", .kind = "felt"}}, {"second", {.label = "Yellow blossoms", .color = "#e8b62c", .kind = "felt"}}, {"white", {.label = "White blossoms", .color = "#f2ede0", .kind = "felt"}}, {"leaf", {.label = "Leaves & thread", .color = "#4f7a3a", .kind = "felt"}}},
    .build = [](Ctx& c) {
      // round the nape as a necklace lies, and from the collarbones down as two heavy ropes that meet at the waist
      constexpr double R = 0.0125;
      const Loop l = loop(c, {.low = c.d.shoulderY - 0.09, .r = R, .heavy = 6, .n = 30, .start = -0.02});
      const double low = c.t.torso.sOf(c.t.torso.m("waist", 0.04));
      List<Vec3> side;
      for (int i = 0; i <= l.low; i++) {
        side.push_back(l.pts[i]);
        if (l.pts[i].z > 0 && l.pts[i].y < c.d.shoulderY - 0.004) break;
      }
      const Vec3 a = side.back();
      const List<Vec3> F = fall(c, [&](double f) { return a.x * (1 - pow(f, 1.35)); }, a.y, low, R, 26);
      side.insert(side.end(), F.begin() + 1, F.end());
      // the other side is this one in a mirror, back up from the bottom
      List<Vec3> rope = side;
      for (int i = static_cast<int>(side.size()) - 2; i >= 1; i--) rope.push_back(Vec3(-side[i].x, side[i].y, side[i].z));
      const int M = static_cast<int>(rope.size());
      List<double> run{0};
      for (int i = 1; i <= M; i++) run.push_back(run[i - 1] + rope[i % M].distanceTo(rope[i - 1]));
      const double len = run[M];
      const int N = toInt(round(len / 0.0215));
      const auto put = [&](double s) {
        int i = 0;
        while (i < M - 1 && run[i + 1] < s) i++;
        return rope[i].clone().lerp(rope[(i + 1) % M], (s - run[i]) / max(1e-6, run[i + 1] - run[i]));
      };
      const auto away = [&](const Vec3& q) {
        Vec3 n;
        dressed(c).off(q, &n);
        return n;
      };
      sweep(c.m("leaf"), rope, 0.0045, [&](const Vec3& q) { return hangs(c, q); }, {.closed = true, .cols = 6});
      for (int i = 0; i < N; i++) {
        if (c.ragged() && c.rand(i) < (c.torn() ? 0.6 : 0.3)) continue;
        const Vec3 q = put((double(i) / N) * len);
        const int k = min(i, N - i);
        const bool white = k % 9 == 5;
        const double r = white ? 0.0148 : 0.0134 + 0.0012 * noise1(i * 2.3);
        ball(c.m(white ? "white" : k % 9 < 5 ? "main" : "second"), facing(q, away(q), {r, r, r * 0.92}), hangs(c, q), {.rows = 6, .cols = 10, .warp = [&](Vec3& p) { p.multiplyScalar(1 + 0.13 * sin(p.x * 11 + i) * sin(p.y * 10) * cos(p.z * 9 + i)); }});
      }
      if (c.torn()) return;
      const Vec3 p = F.back(), n = away(p);
      const Skin sk = hangs(c, p);
      int j = 0;
      for (const double y : {0.022, 0.042, 0.058}) {
        ball(c.m(j == 1 ? "white" : "main"), facing(p.clone().addScaledVector(Y, -y).addScaledVector(n, 0.002), n, 0.0135 - 0.0022 * j), sk, {.rows = 6, .cols = 10, .warp = [](Vec3& q) { q.multiplyScalar(1 + 0.12 * sin(q.x * 11) * cos(q.y * 9)); }});
        j++;
      }
      for (const double x : {-0.006, 0.0, 0.006}) sweep(c.m("leaf"), {p.clone().addScaledVector(Y, -0.064).addScaledVector(X, x * 0.4), p.clone().addScaledVector(Y, -0.092).addScaledVector(X, x)}, [](double f) { return Girth(0.0036 * (1 - 0.6 * f), 0.0014); }, sk, {.cols = 5, .caps = true, .up = X});
    },
  });

  registerPart({
    .id = "punchdagger",
    .slot = "hip",
    .filed = filed("medieval-sail southasia"),
    .label = "Punch dagger in the sash",
    .about = "A short broad blade with two bars set across it for a grip, so that the fist goes behind the point and not beside it, pushed into a folded sash in a sheath of green velvet: worn by people who are hardly ever robbed.",
    .walks = {"guard", "rogue", "gentry", "traveller"},
    .channels = {{"strap", {.label = "Sash", .color = "#c9a24a"}}, {"main", {.label = "Sheath", .color = "#2f5f4a"}}, {"metal", {.label = "Grip & fittings", .color = GOLD, .kind = "metal"}}, {"stone", {.label = "Stone", .color = "#c9302c", .kind = "glass"}}},
    .build = [](Ctx& c) {
      const BeltAt at = hipHang(c, "strap", 0, 0.004);
      const Skin& hips = c.rigid(Hips);
      constexpr double th = FRONT - 0.62;
      const Pt top = hung(c, at, th, 0.014, 0.0125);
      const Vec3& out = top.n;
      const Vec3 side = Vec3().crossVectors(Y, out).normalize(), down = Y.clone().multiplyScalar(-0.94).addScaledVector(side, -0.34).normalize(), wide = Vec3().crossVectors(down, out).normalize();
      // down along the sheath, across it, and off it; below the belt it lies on whatever hangs there
      const auto P = [&](double y, double w = 0, double o = 0) {
        const Vec3 p = top.p.clone().addScaledVector(down, y).addScaledVector(wide, w);
        return y > 0 ? overSkirts(c, p, 0.0105 + o) : p.clone().addScaledVector(out, o);
      };
      List<Vec3> sheath;
      for (const double f : spread(0, 1, 7)) sheath.push_back(P(f * 0.142));
      sweep(c.m("main"), sheath, [](double f) { return Girth(0.0275 * (1 - 0.86 * pow(f, 1.35)) + 0.0025, 0.0082 * (1 - 0.45 * f)); }, hips, {.cols = 10, .caps = true, .up = wide});
      for (const V2& fitting : {V2{-0.002, 0.014}, V2{0.118, 0.146}}) {
        const double a = fitting[0], b = fitting[1];
        if (c.ragged() && a > 0) continue;
        sweep(c.m("metal"), {P(a), P((a + b) / 2), P(b)}, [&](double f) {
          const double y = lerp(a, b, f) / 0.142;
          return Girth(0.0275 * (1 - 0.86 * pow(max(0, y), 1.35)) + 0.0045, 0.0098 * (1 - 0.45 * y));
        }, hips, {.cols = 10, .caps = true, .up = wide});
      }
      ball(c.m("stone"), facing(P(0.036, 0, 0.0085), out, {0.0066, 0.0088, 0.004}), hips, {.rows = 4, .cols = 9});
      if (!c.torn()) {
        for (const double s : {1, -1}) sweep(c.m("metal"), {P(-0.002, s * 0.0225), P(-0.05, s * 0.024), P(-0.108, s * 0.029)}, [](double f) { return Girth(0.0042, 0.0034 - 0.001 * f); }, hips, {.cols = 6, .caps = true, .up = wide});
        for (const double y : {-0.036, -0.056}) sweep(c.m("metal"), {P(y, -0.024), P(y, 0, 0.001), P(y, 0.024)}, [](double f) { return 0.0042 + 0.0022 * sin(PI * f); }, hips, {.cols = 7, .caps = true});
      }
      hanger(c, "strap", at, th, 0.013);
    },
  });

  registerPart({
    .id = "bossshield",
    .slot = "back",
    .filed = filed("medieval-sail southasia mideast"),
    .label = "Round hide shield with bosses",
    .about = "A round shield of hide boiled and lacquered till it shines, curved like a shallow bowl, four gilt bosses at the corners of a square, a painted sun between them and a border of leaves: light enough to wave about, tough enough for a sword.",
    .walks = {"guard", "rogue", "traveller"},
    .channels = {{"main", {.label = "Lacquered hide", .color = "#2b2422", .kind = "leather"}}, {"boss", {.label = "Bosses & rim", .color = GOLD, .kind = "metal"}}, {"paint", {.label = "Painted border", .color = "#b8862f"}}, {"back", {.label = "Lining", .color = "#8a3a2e"}}, {"strap", {.label = "Strap", .color = "#5a3a22", .kind = "leather"}}},
    .build = [](Ctx& c) {
      const Skin& chest = c.rigid(Chest);
      const double R = 0.22 * min(1.15, backScale(c));
      baldric(c, "strap", "boss", 0.016);
      const Mat4 M = xf({0.004, c.d.chestY + 0.0, -(back::stand(c) + 0.034)}, {-90 * DEG, 0, 0}).multiply(xf({0, 0, 0}, {0, 10 * DEG, 0}));
      const auto face = [&](double r) { return 0.004 + 0.05 * (1 - pow(r / R, 2.2)); };
      const auto V = [&](double r, double a, double e = 0) { return Vec3(r * cos(a), face(r) + e, r * sin(a)).applyMatrix4(M); };
      const auto n = [&](double r, double a) { return Vec3(cos(a) * (r / R) * 0.5, 1, sin(a) * (r / R) * 0.5).normalize().transformDirection(M); };
      // dented at one place of the rim, and split there when torn
      const auto bent = [&](Vec3& p, double a) {
        if (c.ragged()) p.y += 0.016 * near(a, 0.7, 0.5) * smoothstep(R * 0.7, R, hypot(p.x, p.z));
        if (!c.torn()) return;
        const double w = near(a, 0.7, 0.24) * smoothstep(R * 0.6, R, hypot(p.x, p.z));
        p.x *= 1 - 0.3 * w, p.z *= 1 - 0.3 * w;
      };
      constexpr double rs[] = {0.2, 0.4, 0.58, 0.74, 0.88, 0.96, 1};
      List<V2> front, behind{{0, face(0) - 0.009}};
      for (int i = 6; i >= 0; i--) front.push_back({rs[i] * R, face(rs[i] * R)});
      front.push_back({0, face(0)});
      for (const double f : rs) behind.push_back({f * R, face(f * R) - 0.009});
      lathe(c.m("main"), front, M, chest, {.cols = 40, .warp = bent});
      lathe(c.m("back"), behind, M, chest, {.cols = 40, .warp = bent});
      lathe(c.m("boss"), {{0.985 * R, face(R) - 0.011}, {1.012 * R, face(R) - 0.006}, {1.012 * R, face(R) + 0.001}, {0.98 * R, face(R) + 0.0055}}, M, chest, {.cols = 40, .warp = bent});
      for (int i = 0; i < 4; i++) {
        if (c.torn() && i == 1) continue;
        const double a = (i / 4.0) * TAU + PI / 4, r = R * 0.4;
        for (const auto& [k, h, e] : {V3{0.031, 0.006, 0.001}, V3{0.021, 0.013, 0.004}}) ball(c.m("boss"), facing(V(r, a, e), n(r, a), {k, k, h}), chest, {.rows = 4, .cols = 16});
        ball(c.m("boss"), facing(V(r, a, 0.018), n(r, a), 0.0066), chest, {.rows = 4, .cols = 8});
      }
      // a painted sun in the middle, and leaves round the border
      for (int i = 0; i < 12; i++) {
        const double a = (i / 12.0) * TAU, l = i % 2 ? 0.2 : 0.25;
        sweep(c.m("paint"), {V(R * 0.09, a, 0.001), V(R * l, a, 0.001)}, [](double f) { return Girth(0.0012, 0.0062 * (1 - 0.9 * f)); }, chest, {.cols = 4, .caps = true, .up = n(R * 0.1, a)});
      }
      ball(c.m("boss"), facing(V(0, 0, 0.002), n(0, 0), {0.0165, 0.0165, 0.0075}), chest, {.rows = 4, .cols = 14});
      if (c.ragged()) return;
      for (int i = 0; i < 30; i++) {
        const double a = (i / 30.0) * TAU, s = i % 2 ? 1 : -1;
        sweep(c.m("paint"), {V(R * (0.865 - 0.035 * s), a - 0.05, 0.001), V(R * 0.87, a, 0.0014), V(R * (0.865 + 0.035 * s), a + 0.05, 0.001)}, [](double f) { return Girth(0.0012, 0.0052 * sin(PI * lerp(0.1, 0.95, f))); }, chest, {.cols = 4, .caps = true, .up = n(R * 0.87, a)});
      }
    },
  });
}

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

void bring() {
  onTheBody();
  onTheLegs();
  onTheHead();
  besides();
}

}  // namespace

/** Kingdoms of South Asia. (The Cowherd, the Dyer and the Clothseller are in nations and everyday.) */
const Named<FlexoidConfig>& SOUTHASIA_PRESETS() {
  static const Named<FlexoidConfig> all{
    // has the best stables in three kingdoms and has not paid for them
    {"Princeling", {
      .build = "average",
      .features = "fine",
      .body = {{"height", 1.76}},
      .colors = {{"skin", "#a06a42"}, {"hair", "#15100d"}, {"eyes", "#2e2018"}},
      .face = {.mouth = "smile", .brows = "thick"},
      .parts = {
        {"hair", "short"},
        {"beard", "moustache"},
        {"hat", "plumeturban"},
        {"top", "courtcoat"},
        {"bottom", "bunchtrousers"},
        {"boots", "workedshoes"},
        {"neck", dyed("coralbeads", {{"main", "#efe9dc"}, {"blue", "#2f8a5a"}, {"amber", "#c9302c"}, {"box", "#d9a640"}})},
        {"hip", "punchdagger"},
        {"ears", "stud"},
      },
    }},
    // stands at the elephant door; the elephant likes them
    {"Fortguard", {
      .build = "heavy",
      .features = "square",
      .body = {{"height", 1.83}, {"shoulders", 1.08}},
      .colors = {{"skin", "#8a5836"}, {"hair", "#15100d"}, {"eyes", "#2a1c14"}},
      .face = {.mouth = "neutral", .brows = "thick", .eyes = "narrow", .lines = "light"},
      .parts = {
        {"hair", "short"},
        {"beard", "full"},
        {"hat", "studcap"},
        {"top", "studcoat"},
        {"bottom", "bunchtrousers"},
        {"boots", "workedshoes"},
        {"back", "bossshield"},
      },
    }},
    // forty years of practice for the way she lifts one finger
    {"Templedancer", {
      .build = "average",
      .frame = "feminine",
      .features = "heart",
      .body = {{"height", 1.64}},
      .colors = {{"skin", "#96613c"}, {"hair", "#120d0b"}, {"eyes", "#2e2018"}, {"mouth", "#9a3a3a"}},
      .face = {.mouth = "smile", .brows = "thin", .lashes = "full"},
      .parts = {
        {"hair", "bun"},
        {"hat", "tieredcrown"},
        {"top", "fandress"},
        {"bottom", "briefs"},
        {"arms", "bangles"},
        {"legs", "anklebells"},
      },
    }},
    // walked here from the snows, and will walk back when somebody asks a good question
    {"Wanderingteacher", {
      .age = "elder",
      .build = "slight",
      .features = "long",
      .body = {{"height", 1.72}},
      .colors = {{"skin", "#8f5c3a"}, {"hair", "#e6e2da"}, {"eyes", "#2e2018"}},
      .face = {.mouth = "smile", .brows = "thin", .lines = "heavy"},
      .parts = {
        {"hair", "long"},
        {"beard", "long"},
        {"top", dyed("wraprobe", {{"main", "#d9862c"}})},
        {"bottom", "dhoti"},
        {"boots", "knobsandals"},
        {"neck", "flowergarland"},
      },
    }},
  };
  return all;
}

}  // namespace fx::parts

namespace fx {
void bring_parts_southasia() { parts::bring(); }
}  // namespace fx
