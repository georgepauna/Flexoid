#include "africa.h"

#include "../config.h"
#include "../core/prims.h"
#include "back.h"
#include "boots.h"
#include "capes.h"
#include "gear.h"
#include "hair.h"
#include "hats.h"
#include "historic.h"
#include "lie.h"
#include "tops.h"
#include "worlds.h"

/**
 * South of the great desert, from the river towns of the grassland to the forest kingdoms and the coast: cotton woven in
 * strips a hand wide and sewn edge to edge, indigo, mud-dyed cloth, brass, glass beads from three continents, leather
 * worked in patches. Horsemen in quilted armour ride for the emperors, hunters go about in shirts nobody dares to count
 * the charms on. (The great gown, the printed wrapper, the head wrap and the veiled turban are in nations.)
 */
namespace fx::parts {

using tops::Fit;

namespace {

constexpr Vec3 X{1, 0, 0}, Y{0, 1, 0}, Z{0, 0, 1};
const char* const BRASS = "#c99a3f";
const char* const SHELL = "#efe6d2";

/** `[one, ...more, ...last]` */
List<Cover> all(const Cover& one, const List<Cover>& more = {}, const List<Cover>& last = {}) {
  List<Cover> l{one};
  l.insert(l.end(), more.begin(), more.end());
  l.insert(l.end(), last.begin(), last.end());
  return l;
}

/** The points a function has at each number of a row: `spread(…).map(…)`. */
template <class F> List<Vec3> through(const List<double>& at, const F& point) {
  List<Vec3> pts;
  pts.reserve(at.size());
  for (const double x : at) pts.push_back(point(x));
  return pts;
}

/** What a profile of [along, value] points has at `x`, straight from one to the next; `past` beyond its end. */
double along(const List<V2>& prof, double x, double past) {
  for (size_t i = 0; i + 1 < prof.size(); i++)
    if (x <= prof[i + 1][0]) return lerp(prof[i][1], prof[i + 1][1], (x - prof[i][0]) / (prof[i + 1][0] - prof[i][0]));
  return past;
}

double breechEnd(const Ctx& c) { return c.t.legL.m("knee", 0.06); }

const BootSpec& TOE() {
  static const BootSpec s{.off = 0.0024, .top = 0, .sole = 0.012, .margin = 0.004, .crisp = 0.24, .toe = Toe::Round};
  return s;
}
const BootSpec& SOFT() {
  static const BootSpec s{
    .off = 0.0075,
    .top = 0.31,
    .topFn = [](double th) { return 0.02 * near(th, FRONT, 1); },
    .shaftOff = [](double k) { return SHAFT + 0.008 * (1 - k); },
    .fit = SHAFT,
    .throat = 0.026,
    .sole = 0.008,
    .margin = 0.002,
    .crisp = 0.4,
    .toe = Toe::Point,
  };
  return s;
}

}  // namespace

void cowrie(Ctx& c, const Vec3& p, const Vec3& n, const Vec3& up, const Skin& s, double k) {
  const Vec3 side = Vec3().crossVectors(up, n).normalize();
  const Vec3 v = Vec3().crossVectors(n, side).normalize();
  const auto shell = [=](double f) {
    const double q = sqrt(max(0.04, 1 - pow(2 * f - 1, 2)));
    return Girth(0.0062 * k * q, 0.0042 * k * q);
  };
  sweep(c.m("shell"), through({-1, -0.5, 0, 0.5, 1}, [&](double f) { return p.clone().addScaledVector(v, f * 0.0078 * k).addScaledVector(n, 0.0012 * k); }), shell, s, {.cols = 7, .caps = true, .up = side});
  sweep(c.m("ink"), {p.clone().addScaledVector(v, -0.0048 * k).addScaledVector(n, 0.0051 * k), p.clone().addScaledVector(v, 0.0048 * k).addScaledVector(n, 0.0051 * k)}, 0.0009 * k, s, {.cols = 4});
}

namespace {

void bring() {
  registerPart({
    .id = "stripsmock",
    .slot = "top",
    .filed = filed("medieval-modern africa"),
    .label = "Smock of woven strips",
    .about = "A smock sewn from strips of thick cotton a hand wide, each woven in its own stripes, plain and close over the shoulders and gathered from the breast down so that it swings out like a bell at the hip, short wide sleeves, a slit at the neck with a cord: farmers, chiefs' sons, dancers who spin in it until it stands out flat.",
    .walks = {"labourer", "townsfolk", "performer", "traveller", "rogue", "gentry", "guard"},
    .tags = {"outer", "skirted", "halfsleeves"},
    .channels = {
      {"main", {.label = "White cotton", .color = "#ece4d0"}},
      {"stripe", {.label = "Dark strips", .color = "#24324f"}},
      {"line", {.label = "Coloured threads", .color = "#b5502c"}},
      {"trim", {.label = "Neck & hem", .color = "#24324f"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.003;
      const double waist = t.m("waist", 0.03), chest = t.m("chest", -0.02);
      const Line neck = [&t](double th) { return t.m("collar", 0.02 - 0.012 * near(th, FRONT, 1.2) - 0.075 * pow(near(th, FRONT, 0.17), 0.8)); };
      const Fit fit = [=](double, double tt) { return O + 0.028 * smoothstep(chest, waist, tt); };
      const int N = 14;
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); }, {}, 26);
      List<double> at;
      for (int i = 0; i < N; i++) at.push_back(FRONT + ((i + 0.5) / N) * TAU);
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = c.d.hipY - (c.torn() ? 0.12 : 0.22), .offset = O + 0.028, .flare = 0.62, .pleats = N, .pleatDepth = 0.03, .rows = 14, .cols = 84, .bloom = 0.012, .clear = 0.03, .seat = 0.05, .crease = 0.01});
      skirt(c, "main", shape);
      // the strips: every other one dark, with two coloured threads down each pale one
      for (int i = 0; i < N; i++) {
        const double a = at[i], w = TAU / N / 2, top = neck(a) - 0.006 / L;
        const auto over = [=](double, double th, double tt) { return fit(th, tt) + 0.0006; };
        if (i % 2) {
          ridge(c, "stripe", t, waist, top, a, w * 0.92, over, 0.0008, 22);
          skirt(c, "stripe", shape.with({.theta = V2{a - w * 0.92, a + w * 0.92}, .cols = 4, .range = V2{0, 0.99}, .extra = 0.0014, .lip = 0}));
        } else {
          for (const double s : {0.42, -0.42}) {
            ridge(c, "line", t, waist, top, a + s * w, 0.014, over, 0.0007, 22);
            skirt(c, "line", shape.with({.theta = V2{a + s * w - 0.014, a + s * w + 0.014}, .cols = 2, .range = V2{0, 0.985}, .extra = 0.0014, .lip = 0}));
          }
        }
      }
      skirtLines(c, "ink", shape.with({.extra = 0.0016}), at, {0.02, 0.42}, 0.005);
      if (!c.ragged()) skirt(c, "trim", shape.with({.range = V2{0.955, 0.99}, .extra = 0.0022, .lip = 0}));
      // the neck: bound, with a worked square under the slit
      piping(c, "trim", t, [&](double f) { return V2{neck(f * TAU + 0.01) - 0.002 / L, f * TAU + 0.01}; }, O + 0.001, 0.0044, 64, 5);
      const double low = neck(FRONT) - 0.012 / L;
      if (!c.torn()) {
        c.loft("trim", t, {.from = low - 0.05 / L, .to = low, .cols = 6, .steps = 4, .theta = V2{FRONT - 0.17, FRONT + 0.17}, .offset = [=](double, double th, double tt) { return fit(th, tt) + 0.0022; }, .tear = false});
        for (const double s : {1, -1}) piping(c, "line", t, [=](double f) { return V2{low - (0.006 + 0.038 * f) / L, FRONT + s * 0.12 * (2 * f - 1)}; }, [=](double th, double tt) { return fit(th, tt) + 0.0036; }, 0.002, 6, 4);
      }
      const double end = arm.m("bicep", -0.05), shoulder = arm.m("shoulder", 0.05);
      const Fit sl = fitted(c, O - 0.002, {.tight = 0.008, .slack = 0.02, .folds = 0.006});
      const Fit wide = [=](double th, double tt) { return sl(th, tt) + 0.024 * smoothstep(shoulder, end, tt); };
      fittedSleeves(c, "main", end, wide, {.lip = 0.009, .ink = "ink", .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const double hs[] = {0.0, 0.052, 0.104};
        for (int i = 0; i < 3; i++) c.loft(i % 2 ? "line" : "stripe", c.tube("arm", side), {.from = end - (hs[i] + 0.036) / AL, .to = end - hs[i] / AL, .cols = 24, .steps = 3, .offset = [=](double, double th, double tt) { return wide(th, tt) + 0.0012; }, .lipStart = 0.001, .tear = false});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", 0.03), c.t.torso.m("collar", -0.08)), underBriefsCovers(c), armCover(c.t.armL.m("bicep", -0.03))); },
  });

  registerPart({
    .id = "charmshirt",
    .slot = "top",
    .filed = filed("medieval-machine africa"),
    .label = "Hunter's shirt with charms",
    .about = "A shirt of coarse cotton dyed in leaves and river mud to the colour of the bush, hung all over with what has kept its owner alive so far: little leather packets with writing sewn up in them, cowries, claws, horn tips, knotted cords, a mirror. It is never washed and nobody has ever asked for it to be.",
    .walks = {"rogue", "guard", "traveller", "performer", "learned", "labourer"},
    .tags = {"outer", "skirted", "halfsleeves", "ease"},
    .channels = {
      {"main", {.label = "Mud-dyed cotton", .color = "#7a5a34"}},
      {"packet", {.label = "Leather packets", .color = "#4a2f1e", .kind = "leather"}},
      {"red", {.label = "Red packets", .color = "#9a3426", .kind = "leather"}},
      {"shell", {.label = "Cowries", .color = SHELL, .kind = "plastic"}},
      {"horn", {.label = "Claws & horn", .color = "#d8c79a", .kind = "plastic"}},
      {"cord", {.label = "Cords", .color = "#d9c08a"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer - 0.004, waist = t.m("waist", -0.02);
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt) + 0.004; };
      const Line neck = vneck(c, 0.06, 0.45);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); });
      piping(c, "cord", t, [&](double f) { return V2{neck(f * TAU) - 0.002 / L, f * TAU}; }, O + 0.005, 0.0034, 48, 5);
      const double end = arm.m("elbow", 0.05);
      const Fit sl = fitted(c, O - 0.003, {.tight = 0.007, .slack = 0.012, .folds = 0.005});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      const auto lose = [&c](double i) { return c.ragged() && c.rand(i) < (c.torn() ? 0.5 : 0.22); };
      const auto packet = [&c](const Vec3& p, const Vec3& n, const Skin& s, int i, double k = 1) {
        const double w = (0.032 + 0.006 * (i % 2)) * k, h = (0.036 + 0.007 * ((i * 7) % 3)) * k;
        slab(c.m(i % 3 == 1 ? "red" : "packet"), {p, n}, Y, w, h, 0.012 * k, s, {.square = 0.75, .rows = 5, .cols = 10});
        const Vec3 u = Vec3().crossVectors(Y, n).normalize();
        sweep(c.m("cord"), {p.clone().addScaledVector(u, -w * 0.36).addScaledVector(n, 0.0092 * k), p.clone().addScaledVector(u, w * 0.36).addScaledVector(n, 0.0092 * k)}, 0.0022 * k, s, {.cols = 4});
      };
      const auto claw = [&c](const Vec3& p, const Vec3& n, const Skin& s, double k = 1) {
        const Vec3 u = Vec3().crossVectors(Y, n).normalize();
        sweep(c.m("horn"), {
          p.clone().addScaledVector(Y, 0.004 * k),
          p.clone().addScaledVector(Y, -0.012 * k).addScaledVector(n, 0.003 * k),
          p.clone().addScaledVector(Y, -0.028 * k).addScaledVector(u, 0.005 * k),
          p.clone().addScaledVector(Y, -0.038 * k).addScaledVector(u, 0.013 * k),
        }, [=](double f) { return 0.0056 * k * (1 - 0.82 * f); }, s, {.cols = 7, .caps = true});
      };
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - (c.torn() ? 0.1 : 0.2), .offset = O + 0.004, .flare = 0.14, .pleats = 5, .pleatDepth = 0.008, .cols = 56, .bloom = 0.006, .sewn = [=, &c](const Sewn& at) {
        for (int r = 0; r < 2; r++) for (int i = 0; i < 9; i++) {
          if (lose(60 + r * 9 + i)) continue;
          const Stitch q = at(FRONT + ((i + (r ? 0.5 : 0)) / 9) * TAU, r ? 0.76 : 0.38, 0.004);
          if ((i + r) % 3 == 0) cowrie(c, q.p, q.n, Y, q.s, 2.5);
          else if ((i + r) % 3 == 1) packet(q.p, q.n, q.s, i, 1.05);
          else claw(q.p, q.n, q.s, 1.5);
        }
        // a fringe of cords at the hem
        for (int i = 0; i < 30; i++) {
          if (lose(100 + i)) continue;
          const Stitch q = at(FRONT + (i / 30.0) * TAU, 0.985, 0.002);
          const double l = 0.034 + 0.02 * c.rand(300 + i);
          sweep(c.m("cord"), {q.p, q.p.clone().addScaledVector(Y, -l * 0.5).addScaledVector(q.n, 0.002), q.p.clone().addScaledVector(Y, -l)}, 0.0024, q.s, {.cols = 4, .caps = true});
        }
      }});
      skirt(c, "main", shape);
      // on the breast and the back: strings of them, each hanging from a stitched cord
      const int rows = 3;
      for (const double mid : {FRONT, BACK}) for (int r = 0; r < rows; r++) {
        const double tt = lerp(t.m("chest", 0.028), t.m("waist", 0.03), double(r) / (rows - 1)), W = 0.92 - 0.06 * r;
        piping(c, "cord", t, [=](double f) { return V2{tt - (0.012 * sin(PI * f)) / L, mid - W + 2 * W * f}; }, [=](double th, double y) { return fit(th, y) + 0.0014; }, 0.0036, 16, 5);
        for (int i = 0; i < 5; i++) {
          const int id = (mid > 3 ? 30 : 0) + r * 5 + i;
          const double f = (i + 0.5) / 5, a = mid - W + 2 * W * f, y = tt - (0.012 * sin(PI * f) + 0.02) / L;
          if (lose(id) || (mid == FRONT && y > neck(a) - 0.03 / L)) continue;
          const Pt q = gear::on(t, y, a, fit(a, y) + 0.0045);
          const Skin s = skinAt(t, y);
          if ((i + r) % 3 == 0) packet(q.p, q.n, s, id);
          else if ((i + r) % 3 == 1) cowrie(c, q.p, q.n, Y, s, 2.4);
          else claw(q.p, q.n, s, 1.45);
        }
      }
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double y = end - 0.05 / AL;
        for (const int a : {40, 90, 140}) {
          if (lose(200 + a + (side == Side::L ? 1 : 0))) continue;
          const Pt q = gear::on(tube, y, a * DEG, sl(a * DEG, y) + 0.0045);
          packet(q.p, q.n, skinAt(tube, y), a / 10, 0.9);
        }
      });
      bustLines(c, "ink", fit, {.under = false});
      torsoStrokes(c, "ink", [=](double th, double tt) { return fit(th, tt) + 0.0004; }, {{t.m("waist", 0.05), t.m("waist", 0.0), -1.4, -1.0}, {t.m("waist", 0.05), t.m("waist", 0.0), 1.4, 1.0}});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.02), c.t.torso.m("collar", -0.09)), underBriefsCovers(c), armCover(c.t.armL.m("elbow", 0.05))); },
  });

  registerPart({
    .id = "quiltarmour",
    .slot = "top",
    .filed = filed("medieval-steam africa"),
    .label = "Quilted horseman's armour",
    .about = "A coat to the shin stuffed with wild cotton as thick as a thumb and covered in patches of every colour the market had, triangles in rows, squares at the shoulder, a stiff collar up to the ears: it turns an arrow, makes its rider twice as wide, and cannot be put on without two friends and a wall.",
    .walks = {"guard"},
    .tags = {"outer", "skirted", "longsleeve", "thicksleeves"},
    .channels = {
      {"main", {.label = "Ground", .color = "#c9a24a"}},
      {"red", {.label = "Red patches", .color = "#a5342a"}},
      {"dark", {.label = "Indigo patches", .color = "#27375c"}},
      {"pale", {.label = "White patches", .color = "#ece2c8"}},
      {"trim", {.label = "Binding", .color = "#4a2f1e", .kind = "leather"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length, AL = arm.length, O = LAYER.outer + 0.006, waist = t.m("waist", -0.02);
      const Fit fit = [=, chest = t.m("chest", 0.02), belly = t.m("waist", 0.06)](double, double tt) { return O + 0.012 * smoothstep(chest, belly, tt); };
      const Line neck = neckline(c, 0.004);
      const int N = 14;
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, [=](double, double th, double tt) { return fit(th, tt); }, {}, 26);
      // the collar
      c.loft("dark", t, {
        .from = [=](double th) { return neck(th) - 0.014 / L; },
        .to = [&t, &c](double th) { return t.m("neckBase", c.torn() ? 0.03 : 0.062 - 0.016 * near(th, FRONT, 0.6)); },
        .steps = 6,
        .theta = V2{FRONT + 0.2, FRONT + TAU - 0.2},
        .offset = [=](double k) { return lerp(O, 0.021, k) + 0.005 * sin(PI * k); },
        .lipEnd = 0.009,
      });
      // rows of triangles: the ground's own colour and three others by turns
      const char* const COL[] = {"red", "pale", "dark"};
      const auto lose = [&](double i) { return c.ragged() && c.rand(i) < (c.torn() ? 0.3 : 0.12); };
      const V2 rows[] = {{t.m("waist", 0.045), 0.062}, {t.m("chest", -0.06), 0.062}, {t.m("chest", 0.012), 0.062}};
      for (int r = 0; r < 3; r++) for (int i = 0; i < N; i++) {
        const auto [y0, h] = rows[r];
        const double a = FRONT + ((i + (r % 2) / 2.0) / N) * TAU, w = TAU / N / 2;
        if (lose(r * N + i) || (r == 2 && abs(cos(a)) > 0.82)) continue;
        c.loft(COL[(i + r) % 3], t, {.from = y0, .to = y0 + h / L, .cols = 6, .steps = 5, .theta = V2{-1, 1}, .offset = 0, .warp = [=, &t](Vec3& p, double k, double x, double tt) {
          const double th = a + x * w * 0.94 * (1 - k);
          Vec3 n;
          t.surf(tt, th, p, n);
          p.addScaledVector(n, fit(th, tt) + 0.0012 + 0.0024 * sqrt(max(0, (1 - x * x) * min(1, 4 * k * (1 - k) + 0.2))));
        }, .tear = false});
      }
      for (const auto& [y0, h] : rows)
        for (const double y : {y0 - 0.005 / L, y0 + (h + 0.004) / L})
          if (y < t.m("chest", 0.075)) piping(c, "trim", t, [=](double f) { return V2{y, f * TAU}; }, [=](double th, double tt) { return fit(th, tt) + 0.0008; }, 0.0027, 44, 4);
      const double end = arm.m("wrist", -0.02);
      const Fit sl = fitted(c, O - 0.004, {.tight = 0.008, .slack = 0.006});
      fittedSleeves(c, "main", end, sl, {.lip = 0.01, .neck = neck});
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        const double hs[] = {0.02, 0.085, 0.15, 0.215, 0.28};
        for (int i = 0; i < 5; i++) {
          const double y = end - hs[i] / AL;
          piping(c, "trim", tube, [=](double f) { return V2{y, f * TAU}; }, [=](double th, double tt) { return sl(th, tt) + 0.0008; }, 0.0026, 24, 4);
          if (i < 4) for (int j = 0; j < 6; j++) {
            if (lose(80 + i * 6 + j)) continue;
            const double a = ((j + (i % 2) / 2.0) / 6) * TAU, w = TAU / 12;
            c.loft(COL[(i + j) % 3], tube, {.from = y - 0.058 / AL, .to = y - 0.007 / AL, .cols = 5, .steps = 4, .theta = V2{-1, 1}, .offset = 0, .warp = [=, &tube](Vec3& p, double k, double x, double tt) {
              const double th = a + x * w * 0.92 * k;
              Vec3 n;
              tube.surf(tt, th, p, n);
              p.addScaledVector(n, sl(th, tt) + 0.0012 + 0.0018 * sqrt(max(0, 1 - x * x)));
            }, .tear = false});
          }
        }
        band(c, "trim", tube, end - 0.012 / AL, end + 0.003 / AL, sl(0, end), 0.003);
      });
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = c.d.hipY - (c.torn() ? 0.44 : 0.58), .offset = O + 0.012, .flare = 0.26, .pleats = 7, .pleatDepth = 0.01, .theta = V2{FRONT + 0.04, FRONT + TAU - 0.04}, .rows = 20, .cols = 84, .bloom = 0.01, .clear = 0.034, .seat = 0.08, .crease = 0.01});
      skirt(c, "main", shape);
      // triangles down the skirt, wider as it widens: strips cut narrower towards their points
      for (int r = 0; r < 4; r++) {
        const double v0 = 0.06 + 0.228 * r, v1 = v0 + 0.2;
        const int M = 14, S = 7;
        skirt(c, "trim", shape.with({.range = V2{v0 - 0.022, v0 - 0.008}, .extra = 0.0022, .lip = 0}));
        for (int i = 0; i < M; i++) {
          const double a = FRONT + ((i + 0.5) / M) * TAU, w = TAU / M / 2;
          const bool up = (i + r) % 2 == 0;
          if (lose(120 + r * M + i)) continue;
          for (int k = 0; k < S; k++) {
            const double f = up ? 1 - (k + 0.5) / S : (k + 0.5) / S;
            skirt(c, COL[(i + r * 2) % 3], shape.with({.theta = V2{a - w * 0.94 * f, a + w * 0.94 * f}, .cols = 2, .range = V2{lerp(v0, v1, double(k) / S), lerp(v0, v1, double(k + 1) / S)}, .extra = 0.0018, .lip = 0}));
          }
        }
      }
      if (!c.ragged()) skirt(c, "trim", shape.with({.range = V2{0.97, 1}, .extra = 0.0026, .lip = 0.006}));
      for (const V2& edge : {V2{FRONT + 0.04, FRONT + 0.1}, V2{FRONT + TAU - 0.1, FRONT + TAU - 0.04}}) skirt(c, "trim", shape.with({.theta = edge, .cols = 2, .range = V2{0, 0.99}, .extra = 0.003, .lip = 0}));
      // a broad sash of leather, and ties down the breast
      c.loft("trim", t, {.from = waist - 0.028 / L, .to = waist + 0.028 / L, .cols = 48, .steps = 5, .offset = [=](double k) { return O + 0.0125 + 0.006 * sqrt(max(0, sin(PI * k))); }});
      for (int i = 0; i < 9; i++) {
        const Pt q = gear::on(t, waist, FRONT + ((i + 0.5) / 9) * TAU, O + 0.0185);
        ball(c.m("pale"), facing(q.p, q.n, {0.0085, 0.0085, 0.003}), skinAt(t, waist), {.rows = 3, .cols = 9});
      }
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.02), c.t.torso.m("collar", -0.03)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", -0.02))); },
  });

  registerPart({
    .id = "tiedcloth",
    .slot = "top",
    .filed = filed("medieval-modern africa"),
    .label = "Two cloths, wrapped and tied",
    .about = "One printed cloth wound round under the arms and tucked in at the side, falling to the calf, and a second, of another pattern, folded and tied over it at the hips with a knot in front: the market, the river, the fields, and with better cloth a wedding. A child can be tied on behind with a third.",
    .walks = {"townsfolk", "labourer", "performer", "gentry", "traveller", "learned"},
    .frame = "feminine",
    .tags = {"skirted", "lowneck"},
    .channels = {
      {"main", {.label = "Cloth", .color = "#c8641f"}},
      {"second", {.label = "Second cloth", .color = "#1f5a5f"}},
      {"figure", {.label = "Printed rings", .color = "#f0d060"}},
      {"dot", {.label = "Printed dots", .color = "#5a1f2c"}},
      {"trim", {.label = "Woven edge", .color = "#f0d060", .kind = "braid"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, O = LAYER.top + 0.002, waist = t.m("waist", -0.03);
      const Fit fit = [=] { return O; };
      const Line line = [&t](double th) { return t.m("chest", 0.062 - 0.012 * near(th, FRONT, 0.5) - 0.012 * near(th, BACK, 1.2)); };
      underBriefs(c, "main");
      bodice(c, "main", waist, line, O);
      c.loft("trim", t, {.from = [=](double th) { return line(th) - 0.02 / L; }, .to = [=](double th) { return line(th) + 0.002 / L; }, .cols = 48, .steps = 3, .offset = [=](double k) { return O + 0.0016 + 0.0016 * sin(PI * k); }, .lipEnd = 0.004, .tear = false});
      bustLines(c, "ink", fit);
      const auto ring = [&c](const Vec3& p, const Vec3& n, const Skin& s, double k = 1) {
        const Mat4 m = facing(p, n);
        const double r = 0.0165;
        sweep(c.m("figure"), through(spread(0, TAU * (11.0 / 12), 12), [&](double a) { return Vec3(r * k * cos(a), r * k * sin(a), 0.0004).applyMatrix4(m); }), Girth(0.0046 * k, 0.0009), s, {.closed = true, .cols = 4, .up = n});
        ball(c.m("dot"), facing(p, n, {0.0082 * k, 0.0082 * k, 0.0012}), s, {.rows = 2, .cols = 8});
      };
      for (int r = 0; r < 3; r++) for (int i = 0; i < 8; i++) {
        const double a = FRONT + ((i + (r % 2) / 2.0) / 8) * TAU, y = lerp(waist + 0.05 / L, line(a) - 0.048 / L, r / 2.0);
        const Pt q = gear::on(t, y, a, O + 0.0008);
        if (!(c.ragged() && c.rand(i + r * 8) < 0.15)) ring(q.p, q.n, skinAt(t, y), 1.05);
      }
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = c.torn() ? 0.46 : 0.26, .offset = O, .flare = 0.13, .pleats = 5, .pleatDepth = 0.009, .rows = 20, .cols = 62, .bloom = 0.004, .clear = 0.02, .seat = 0.07, .sewn = [=](const Sewn& at) {
        for (int r = 0; r < 3; r++) for (int i = 0; i < 11; i++) {
          const Stitch q = at(FRONT + ((i + (r % 2) / 2.0) / 11) * TAU, 0.5 + 0.17 * r, 0.0008);
          ring(q.p, q.n, q.s, 1.5);
        }
      }});
      skirt(c, "main", shape);
      const SkirtOpts plain = shape.with({.sewn = nullptr});
      skirt(c, "trim", plain.with({.range = V2{0.945, 0.985}, .extra = 0.0016, .lip = 0}));
      // where it laps over, at the side
      skirtLines(c, "ink", plain, {0.45, BACK - 0.5, BACK + 0.5, FRONT + 1.0}, {0.36, 0.93}, 0.007);
      // the second cloth: folded double, longest at the side away from the knot
      const SkirtOpts over = plain.with({.range = V2{0, 0.4}, .extra = 0.0062, .lip = 0.004});
      skirt(c, "second", over);
      skirt(c, "trim", over.with({.range = V2{0.36, 0.4}, .extra = 0.0078, .lip = 0}));
      skirt(c, "dot", over.with({.range = V2{0.27, 0.3}, .extra = 0.0074, .lip = 0}));
      c.loft("second", t, {.from = waist - 0.018 / L, .to = waist + 0.024 / L, .cols = 48, .steps = 5, .offset = [=](double k, double th) { return O + 0.003 + 0.0085 * sqrt(max(0, sin(PI * k))) + 0.0012 * sin(th * 4 + k * 6); }});
      for (const double y : {-0.004, 0.012}) strokes(c, "ink", t, O + 0.0128, {{waist + y / L, waist + (y + 0.006) / L, FRONT + 0.6, FRONT + 5.4}}, {.width = 0.0017, .n = 34});
      const Pt k = gear::on(t, waist, FRONT + 0.4, O + 0.013);
      const Skin& hips = c.rigid(Hips);
      ball(c.m("second"), facing(k.p, k.n, {0.021, 0.017, 0.013}), hips, {.rows = 5, .cols = 10});
      if (!c.torn())
        for (const auto& [da, len, lift] : {V3{0.1, 0.12, 0.012}, V3{-0.1, 0.15, 0.014}}) {
          const Vec3 half = onSkirt(c, shape, FRONT + 0.4 + da * 0.6, k.p.y - len * 0.45, lift + 0.004).p, end = onSkirt(c, shape, FRONT + 0.4 + da, k.p.y - len, lift).p;
          sweep(c.m("second"), {k.p, half, end}, [](double f) { return Girth(0.0085 + 0.016 * f, 0.003); }, hips, {.cols = 6, .caps = true, .up = X});
        }
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("chest", 0.03)), underBriefsCovers(c)); },
  });

  // ---- legs and feet --------------------------------------------------------------------------------

  registerPart({
    .id = "drawbreeches",
    .slot = "bottom",
    .filed = filed("medieval-modern africa"),
    .label = "Wide drawstring breeches",
    .about = "Breeches cut from two great squares of cotton, hung in folds from a cord at the waist to just under the knee, a panel of needlework down the outside of each leg: under a gown, under a hunter's shirt, or under nothing at all with the sun where it is.",
    .walks = {"labourer", "rogue", "guard", "traveller", "townsfolk", "performer", "gentry", "learned"},
    .tags = {"trousers", "full"},
    .channels = {{"main", {.label = "Cotton", .color = "#d9c9a4"}}, {"trim", {.label = "Needlework", .color = "#2f6a4a"}}, {"cord", {.label = "Cord", .color = "#a5442c"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      const Tube& T = c.t.torso;
      const double B = LAYER.bottom + 0.001, L = leg.length, TL = T.length;
      const double top = seat(c, "main", B), end = breechEnd(c), robed = c.has("top", "skirted") ? 0.5 : 1;
      const auto stop = [=, torn = c.torn()](double sgn) { return torn && sgn < 0 ? end - 0.07 / L : end; };
      const auto off = [=](double th, double t, double sgn) {
        const double k = smoothstep(0.02, end, t);
        return B + 0.003 + (0.012 + 0.026 * k) * robed * (0.7 + 0.3 * near(th, sgn > 0 ? 0 : PI, 1.5)) * (1 - 0.45 * near(th, sgn > 0 ? PI : 0, 1.2)) * smoothstep(0, 0.12, t) + 0.0055 * k * robed * sin(th * 6 + 0.6 * sgn);
      };
      trouserLegs(c, "main", stop, [=](double, double th, double t, double sgn) { return off(th, t, sgn); }, 0.006, 26, c.torn());
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("leg", side);
        const Fit fit = [=](double th, double t) { return off(th, t, sgn); };
        const double out = sgn > 0 ? 0 : PI, e = stop(sgn);
        if (!c.ragged()) c.loft("trim", tube, {.from = e - 0.03 / L, .to = e - 0.006 / L, .cols = 28, .steps = 2, .offset = [=](double, double th, double t) { return fit(th, t) + 0.0012; }, .tear = false});
        // the panel: a ladder of lozenges between two lines
        const double a = leg.m("hip", 0.12), z = e - 0.045 / L;
        for (const double s : {1, -1}) piping(c, "trim", tube, [=](double f) { return V2{lerp(a, z, f), out + s * 0.22}; }, [=](double th, double t) { return fit(th, t) + 0.0006; }, 0.0021, 12, 4);
        for (int i = 0; i < 5; i++) {
          const double y = lerp(a, z, (i + 0.5) / 5), h = ((z - a) / 5) * 0.42;
          piping(c, "trim", tube, [=](double f) { const double q = f * TAU; return V2{y + h * sin(q), out + 0.17 * cos(q)}; }, [=](double th, double t) { return fit(th, t) + 0.0008; }, 0.0022, 4, 4);
        }
        List<Stroke> folds;
        const List<double> xs = spread(0.4, TAU - 0.5, 6);
        for (int i = 0; i < 6; i++) folds.push_back({e - (0.16 + 0.05 * (i % 2)) / L, e - 0.035 / L, xs[i], xs[i] + 0.06 * sgn});
        strokes(c, "ink", tube, [=](double th, double t) { return fit(th, t) + 0.0006; }, folds, {.width = 0.002});
      });
      band(c, "main", T, top - 0.03 / TL, top + 0.004 / TL, B + 0.001, 0.0055);
      piping(c, "cord", T, [=](double f) { return V2{top - 0.013 / TL, f * TAU}; }, B + 0.0065, 0.0026, 40, 5);
      for (const double s : {1, -1}) piping(c, "cord", T, [=](double f) { return V2{top - (0.014 + 0.1 * f) / TL, FRONT + s * (0.02 + 0.07 * f)}; }, B + 0.0055, 0.0029, 6, 5);
    },
    .covers = [](Ctx& c) {
      const double l = breechEnd(c);
      return List<Cover>{seatCover(c, c.t.torso.m("belt", 0.035)), {"legL", 0, l - 0.02}, {"legR", 0, l - (c.torn() ? 0.12 : 0.02)}};
    },
  });

  registerPart({
    .id = "fibreskirt",
    .slot = "bottom",
    .filed = filed("prehistoric | medieval-machine africa southseas"),
    .label = "Skirt of fibres",
    .about = "A thick skirt of dried palm fibre or split leaf tied in bunches onto a plaited cord, two layers of it, the upper one short and dyed: it whispers when its wearer walks and roars when they dance.",
    .walks = {"performer", "labourer", "townsfolk", "rogue", "gentry"},
    .channels = {
      {"main", {.label = "Fibres", .color = "#d9bf7a", .kind = "straw"}},
      {"second", {.label = "Dyed fibres", .color = "#a5442c", .kind = "straw"}},
      {"cord", {.label = "Plaited cord", .color = "#6a4a2a"}},
      {"shell", {.label = "Shells", .color = SHELL, .kind = "plastic"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length, B = LAYER.bottom + 0.002, top = t.m("belt", 0.045);
      underBriefs(c, "cord");
      const auto tooth = [&c](double n, double s) {
        return [=, &c](double th) { return (0.045 * abs(mod((th * n) / TAU + 40, 1) * 2 - 1) + 0.022 * noise1(th * 11 + s)) * (c.ragged() ? 1.8 : 1); };
      };
      const SkirtOpts shape = ownThigh({.top = t.sOf(top), .hem = c.torn() ? 0.6 : 0.43, .offset = B, .flare = 0.36, .pleats = 24, .pleatDepth = 0.014, .hemFn = tooth(30, 1), .rows = 16, .cols = 120, .lip = 0, .bloom = 0.012, .clear = 0.022, .seat = 0.07, .whole = true});
      skirt(c, "main", shape);
      skirtLines(c, "ink", shape, spread(0, TAU * (29.0 / 30), 30), {0.08, 0.86}, 0.0036);
      const SkirtOpts over = shape.with({.hemFn = HemFn(), .extra = 0.0075, .lip = 0.003});
      // the upper layer: tufts of two lengths
      for (int i = 0; i < 30; i++) {
        if (c.ragged() && c.rand(i) < (c.torn() ? 0.5 : 0.2)) continue;
        const double a = (i / 30.0) * TAU, w = TAU / 60;
        skirt(c, "second", over.with({.theta = V2{a - w * 0.98, a + w * 0.98}, .cols = 2, .range = V2{0.0, 0.26}}));
        skirt(c, "second", over.with({.theta = V2{a - w * 0.55, a + w * 0.55}, .cols = 2, .range = V2{0.25, 0.32 + 0.03 * (i % 2)}}));
      }
      // the cord, plaited, with shells knotted on
      for (const double s : {0, 1, 2}) piping(c, "cord", t, [=](double f) { return V2{top + (0.005 * sin(f * TAU * 14 + (s * TAU) / 3)) / L, f * TAU}; }, [=](double th) { return B + 0.0125 + 0.003 * cos(th * 14 + (s * TAU) / 3); }, 0.0046, 84, 5);
      for (int i = 0; i < 12; i++) {
        if (c.ragged() && c.rand(50 + i) < 0.35) continue;
        const Pt q = gear::on(t, top - 0.012 / L, FRONT + (i / 12.0) * TAU, B + 0.018);
        cowrie(c, q.p, q.n, Y, skinAt(t, top), 1.5);
      }
    },
    .covers = underBriefsCovers,
  });

  registerPart({
    .id = "hidesandals",
    .slot = "boots",
    .filed = filed("ancient medieval-machine africa"),
    .label = "Hide sandals with a tooled strap",
    .about = "A sole cut from the neck of an ox, a loop round the great toe and a broad strap over the foot tooled in checks of red and green, turned out like a wing at each side; a thin thong round the heel for whoever has to run.",
    .walks = {"guard", "rogue", "performer", "traveller", "labourer", "townsfolk", "gentry", "learned"},
    .channels = {
      {"main", {.label = "Straps", .color = "#7a3a24", .kind = "leather"}},
      {"sole", {.label = "Sole", .color = "#a87a4a", .kind = "leather"}},
      {"tool", {.label = "Tooling", .color = "#d9b45a"}},
      {"green", {.label = "Green inlay", .color = "#2f6a4a", .kind = "leather"}},
    },
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, SideBone bone) {
        const Shoe sh = shoe(c, side, sgn, TOE());
        const Tube& foot = sh.foot;
        const double H = TOE().sole, k = sh.ft;
        const Skin& hb = c.rigid(sh.footBone);
        const Skin& tb = c.rigid(bone("Toes"));
        sole(sh, "sole");
        // the broad strap, higher over the instep than at the sides
        c.loft("main", foot, {
          .from = [=, &foot](double th) { return foot.tOf((0.052 - 0.008 * sin(th)) * k); },
          .to = [=, &foot](double th) { return foot.tOf((0.1 + 0.006 * sin(th)) * k); },
          .cols = 20,
          .steps = 6,
          .offset = [](double q) { return 0.0016 + 0.0034 * pow(max(0, sin(PI * q)), 0.35); },
          .warp = [=](Vec3& p) { if (p.y < H * 0.6) p.y = H * 0.6; },
        });
        for (const double z : {0.0555, 0.0965}) seam(sh, "tool", [&](double f) { return V2{sh.fz(z + (z > 0.07 ? 0.005 : -0.006) * sin(PI * f)), lerp(8, 172, f) * DEG}; }, 0.0034, 0.0014, 14);
        Vec3 q, n;
        for (int i = 0; i < 7; i++) {
          const double a = (40 + (i * 100) / 6.0) * DEG, z = 0.076;
          foot.surf(sh.fz(z), a, q, n);
          ball(c.m(i % 2 ? "green" : "tool"), facing(q.clone().addScaledVector(n, 0.0048), n, {0.0056 * k, 0.0075 * k, 0.0014}), skinAt(foot, sh.fz(z)), {.rows = 2, .cols = 4});
        }
        // the loop round the great toe
        Vec3 p;
        foot.surf(sh.fz(0.1285), (sgn > 0 ? 180 - 62 : 62) * DEG, p, n);
        foot.surf(sh.fz(0.1), 95 * DEG, q, n);
        sweep(c.m("main"), {Vec3(p.x, H - 0.003, p.z), Vec3(p.x, p.y + 0.004, p.z), p.clone().lerp(q, 0.5).add(Vec3(0, 0.006, 0)), q.clone().addScaledVector(n, 0.003)}, Girth(0.0042 * k, 0.0022), tb, {.cols = 6, .caps = true, .up = X});
        if (c.torn() && sgn > 0) return;
        // the thong round the heel
        List<Vec3> pts;
        const Vec3 centre(c.d.hipX * sgn, 0.052, -0.004 * k);
        for (int i = 0; i <= 12; i++) {
          const double a = lerp(-26, 206, i / 12.0) * DEG;
          const Vec3 dir(cos(a) * sgn, 0, -sin(a));
          pts.push_back(footEdge(sh, centre, dir).addScaledVector(dir, 0.0018));
        }
        for (const bool last : {false, true}) {
          foot.surf(sh.fz(0.056), ((last ? -1 : 1) * sgn > 0 ? 22 : 158) * DEG, q, n);
          pts.insert(last ? pts.end() : pts.begin(), q.clone().addScaledVector(n, 0.0036));
        }
        boots::strap(c.m("main"), pts, hb, 0.0045, 0.0013, Y);
      });
    },
  });

  registerPart({
    .id = "softboots",
    .slot = "boots",
    .filed = filed("medieval-machine africa | medieval-sail mideast"),
    .label = "Soft red boots",
    .about = "Tall boots of goatskin as thin as cloth, dyed red, without a heel, cut patterns of green and yellow leather laid on the leg and the foot: for the saddle and the audience hall. For walking there are servants.",
    .walks = {"guard", "gentry", "traveller", "performer"},
    .tags = {"tall"},
    .channels = {
      {"main", {.label = "Goatskin", .color = "#a8322a", .kind = "leather"}},
      {"sole", {.label = "Sole", .color = "#5a3b24", .kind = "leather"}},
      {"green", {.label = "Green leather", .color = "#2f6a4a", .kind = "leather"}},
      {"trim", {.label = "Yellow leather", .color = "#d9b04a", .kind = "leather"}},
    },
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, SideBone) {
        const double top = SOFT().top;
        const Shoe sh = shoe(c, side, sgn, SOFT());
        upper(sh, "main", 28);
        sole(sh, "sole");
        welt(sh, "trim", 0.0018);
        shaft(sh, "main");
        collar(sh, "trim", 0.0032, 0.0006, 22);
        shaftBand(sh, "green", top - 0.062, top - 0.026, 0.0006, 0.002);
        for (const double h : {top - 0.066, top - 0.022}) shaftSeam(sh, "trim", [=](double f) { return V2{h, f * TAU}; }, 0.0014, 0.0019, 28);
        shaftSeam(sh, "trim", [=](double f) { const double i = round(f * 24); return V2{top - 0.044 + (mod(i, 2) != 0 ? 0.012 : -0.012), (i / 24) * TAU}; }, 0.0024, 0.0018, 24);
        // a tall lozenge down each side, and a leaf on the foot
        struct Lozenge { const char* channel; double k, w; };
        for (const double a : {0.0, PI})
          for (const auto& [channel, k, w] : {Lozenge{"green", 1, 0.0042}, Lozenge{"trim", 0.55, 0.0032}}) shaftSeam(sh, channel, [a, k = k](double f) { const double q = f * TAU; return V2{0.135 + 0.07 * k * sin(q), a + 0.42 * k * cos(q)}; }, 0.001, w, 4);
        for (const double e : {1, -1}) seam(sh, "trim", [&](double f) { return V2{sh.fz(lerp(0.06, 0.142, f)), (90 + e * 34 * sin(PI * pow(f, 0.8))) * DEG}; }, 0.0007, 0.0024, 12);
        shaftSeam(sh, "trim", [=](double f) { return V2{lerp(top - 0.07, 0.03, f), BACK}; }, 0.0006, 0.002, 12);
        shaftBand(sh, "green", 0.012, 0.03, 0.0006, 0.002);
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, SOFT()); },
  });

  // ---- on the head -----------------------------------------------------------------------------------

  registerPart({
    .id = "herdhat",
    .slot = "hat",
    .filed = filed("medieval-modern africa"),
    .label = "Herder's hat of straw and leather",
    .about = "A wide shallow hat plaited of grass with a peak of red leather in the middle, a leather edge and four leather tongues laid over the straw to hold it all together, a thong under the chin: the shade a herdsman brings with him.",
    .walks = {"labourer", "traveller", "townsfolk", "rogue", "performer"},
    .channels = {
      {"main", {.label = "Straw", .color = "#d9bf82", .kind = "straw"}},
      {"leather", {.label = "Leather", .color = "#8a3426", .kind = "leather"}},
      {"dark", {.label = "Black leather", .color = "#2a211c", .kind = "leather"}},
      {"strap", {.label = "Thong", .color = "#5a3a24", .kind = "leather"}},
    },
    .hat = HatDef{.line = 0.74, .hair = "tuck"},
    .build = [](Ctx& c) {
      const Tube& head = c.t.head;
      const double hs = c.d.hs, line = lineOf(c), g = hats::gapOf(c, line - 0.03) + 0.003, R = 2.05;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, line - 0.01, g, {.tilt = -3});
      const auto wob = [=, ragged = c.ragged(), torn = c.torn()](Vec3& p, double a) {
        const double r = hypot(p.x, p.z);
        p.y += (0.006 * sin(a * 3 + 1) + (ragged ? 0.02 * noise1(a * 1.3) : 0)) * smoothstep(1.1, R, r);
        if (torn) {
          const double w = near(a, 0.4, 0.26) * smoothstep(1.3, R, r);
          p.x *= 1 - 0.28 * w, p.z *= 1 - 0.28 * w;
        }
      };
      const List<V2> prof{{R, -0.052}, {1.7, -0.022}, {1.36, 0.012}, {1.12, 0.05}, {0.9, 0.092}, {0.62, 0.132}, {0.34, 0.166}, {0.12, 0.198}, {0, 0.206}};
      lathe(c.m("main"), prof, m, hd, {.cols = 48, .warp = wob});
      lathe(c.m("main"), {{0.98, 0.02}, {1.2, 0.014}, {1.6, -0.022}, {R - 0.01, -0.06}, {R, -0.052}}, m, hd, {.cols = 48, .warp = wob});
      // rings of plaiting, the edge, the peak and its four tongues
      const auto at = [&](double r, double a, double e = 0) {
        size_t i = 0;
        while (i < prof.size() - 2 && prof[i + 1][0] > r) i++;
        const double f = (r - prof[i][0]) / (prof[i + 1][0] - prof[i][0]);
        Vec3 p(r * cos(a), lerp(prof[i][1], prof[i + 1][1], f) + e, r * sin(a));
        wob(p, a);
        return p.applyMatrix4(m);
      };
      const List<double> round = spread(0, TAU * (39.0 / 40), 40);
      for (const double r : {1.82, 1.58, 1.34}) sweep(c.m("main"), through(round, [&](double a) { return at(r, a, 0.004); }), 0.0034 * hs, hd, {.closed = true, .cols = 4});
      sweep(c.m("leather"), through(round, [&](double a) { return at(R - 0.02, a, 0.0); }), 0.0068 * hs, hd, {.closed = true, .cols = 6});
      lathe(c.m("leather"), {{0.7, 0.127}, {0.68, 0.133}, {0.4, 0.168}, {0.17, 0.2}, {0.07, 0.226}, {0.03, 0.244}, {0, 0.246}}, m, hd, {.cols = 24});
      for (int i = 0; i < 4; i++) {
        const double a = FRONT + ((i + 0.5) / 4) * TAU;
        if (c.torn() && i == 2) continue;
        sweep(c.m("leather"), through(spread(0.62, 1.94, 9), [&](double r) { return at(r, a, 0.006); }), [=](double f) { return Girth((0.021 - 0.009 * sin(PI * f)) * hs, 0.0022 * hs); }, hd, {.cols = 5, .caps = true, .up = Vec3(-sin(a), 0, cos(a))});
        for (const double r : {0.86, 1.22, 1.58}) ball(c.m("dark"), facing(at(r, a, 0.0085), Y, {0.0085 * hs, 0.0085 * hs, 0.002 * hs}), hd, {.rows = 2, .cols = 4});
      }
      // the thong under the chin
      if (c.ragged()) return;
      const double chin = head.m("chin"), under = head.sOf(chin) - 0.012 * hs;
      List<Vec3> pts;
      for (int i = 0; i <= 12; i++) {
        const double f = i / 12.0, a = (f * 2 - 1) * 92, y = lerp(under, head.sOf(line + 0.01), pow(abs(2 * f - 1), 1.5));
        Pt q = onHead(c, max(head.tOf(y), chin - 0.02), FRONT - a * DEG, 0.006);
        q.p.y = y;
        if (abs(a) < 30) q.p.z -= 0.022 * hs * (1 - abs(a) / 30);
        pts.push_back(q.p);
      }
      sweep(c.m("strap"), pts, 0.0026 * hs, hd, {.cols = 5});
    },
  });

  registerPart({
    .id = "roundcap",
    .slot = "hat",
    .filed = filed("medieval-modern africa | medieval-modern mideast southasia"),
    .label = "Embroidered round cap",
    .about = "A brimless cap of stiff cotton with straight sides and a flat crown, worked all over in small patterns of thread so close that it stands up by itself: on the way to market, to prayers, to a wedding, to anything.",
    .walks = {"townsfolk", "learned", "gentry", "labourer", "traveller", "performer"},
    .channels = {{"main", {.label = "Cotton", .color = "#efe7d2"}}, {"trim", {.label = "Needlework", .color = "#b8862f"}}, {"second", {.label = "Second thread", .color = "#2f5f6a"}}},
    .hat = HatDef{.line = 0.76, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), g = hats::gapOf(c, line - 0.02) + 0.002, sag = c.ragged() ? 0.014 : 0;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, line - 0.012, g, {.tilt = -6});
      lathe(c.m("main"), {{1.012, -0.004}, {1.03, 0.0}, {1.02, 0.05}, {0.985, 0.088}, {0.95, 0.098}, {0.88, 0.103}, {0.5, 0.106 - sag}, {0, 0.107 - sag * 1.5}}, m, hd, {.cols = 40});
      const auto V = [&](double r, double a, double y) { return Vec3(r * cos(a), y, r * sin(a)).applyMatrix4(m); };
      const auto ring = [&](const char* ch, double r, double y, double w) { sweep(c.m(ch), through(spread(0, TAU * (35.0 / 36), 36), [&](double a) { return V(r, a, y); }), w * hs, hd, {.closed = true, .cols = 5}); };
      ring("trim", 1.034, 0.006, 0.0032);
      ring("trim", 1.012, 0.082, 0.0026);
      ring("second", 1.036, 0.016, 0.0022);
      // arches round the side with a dot in each, and a star on the crown
      const int n = 18;
      for (int i = 0; i < n; i++) {
        const double a = (double(i) / n) * TAU, w = TAU / n / 2;
        sweep(c.m("trim"), through(spread(-1, 1, 7), [&](double x) { return V(1.03 - 0.01 * (1 - x * x), a + x * w, 0.024 + 0.046 * sqrt(1 - x * x * 0.98)); }), 0.0022 * hs, hd, {.cols = 4});
        ball(c.m("second"), facing(V(1.034, a, 0.042), Vec3(cos(a), 0, sin(a)), {0.0042 * hs, 0.0062 * hs, 0.0016 * hs}), hd, {.rows = 2, .cols = 6});
      }
      for (int i = 0; i < 8; i++) {
        const double a = (i / 8.0) * TAU;
        sweep(c.m(i % 2 ? "second" : "trim"), {V(0.1, a, 0.111 - sag * 1.3), V(0.5, a + 0.12, 0.1095 - sag), V(0.82, a, 0.1065)}, 0.0044 * hs, hd, {.cols = 4, .caps = true});
      }
    },
  });

  registerPart({
    .id = "quilthelm",
    .slot = "hat",
    .filed = filed("medieval-steam africa"),
    .label = "Quilted helmet with plumes",
    .about = "A helmet of stuffed cotton as thick as a loaf, striped in two colours, with a brass plate over the brow, padded flaps to cover the ears and the back of the neck, and a tuft of ostrich feathers on top: it goes with the horse, which wears one as well.",
    .walks = {"guard"},
    .channels = {
      {"main", {.label = "Ground", .color = "#c9a24a"}},
      {"second", {.label = "Second colour", .color = "#a5342a"}},
      {"brass", {.label = "Brass", .color = BRASS, .kind = "metal"}},
      {"trim", {.label = "Binding", .color = "#4a2f1e", .kind = "leather"}},
      {"plume", {.label = "Plumes", .color = "#efe8d8", .kind = "felt"}},
      {"ink", INK},
    },
    .hat = HatDef{.line = 0.71, .hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const Tube& head = c.t.head;
      const double hs = c.d.hs, line = lineOf(c), g = hats::gapOf(c, line - 0.03) + 0.004;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, line - 0.018, g, {.tilt = -3});
      const int G = 12;
      const List<V2> prof{{1.05, -0.012}, {1.13, 0.0}, {1.14, 0.05}, {1.07, 0.1}, {0.9, 0.142}, {0.64, 0.17}, {0.34, 0.184}, {0, 0.188}};
      const auto bulge = [=](Vec3& p, double a) {
        const double s = 1 + 0.045 * (pow(abs(sin((a * G) / 2)), 0.55) - 0.6) * smoothstep(0.186, 0.13, p.y);
        p.x *= s, p.z *= s;
      };
      for (int i = 0; i < G; i++) lathe(c.m(i % 2 ? "second" : "main"), prof, m, hd, {.cols = 7, .arc = V2{(double(i) / G) * TAU, (double(i + 1) / G) * TAU}, .warp = bulge});
      lathe(c.m("trim"), {{1.06, -0.018}, {1.15, -0.014}, {1.15, 0.008}, {1.12, 0.013}}, m, hd, {.cols = 44});
      // the plate over the brow
      const auto plate = [&](double y) {
        for (size_t i = 1; i + 1 < prof.size(); i++)
          if (y <= prof[i + 1][1]) return lerp(prof[i][0], prof[i + 1][0], (y - prof[i][1]) / (prof[i + 1][1] - prof[i][1])) * 1.02 + 0.035;
        return 1.0;
      };
      const auto V = [&](double r, double a, double y) { return Vec3(r * cos(a), y, r * sin(a)).applyMatrix4(m); };
      if (!c.torn()) {
        sheet(c.m("brass"), 5, 12, [&](double u, double v, Vec3& out) {
          const double a = FRONT + (u - 0.5) * 1.3, k = 1 - pow(abs(2 * u - 1), 2);
          const double y = 0.006 + (0.016 + 0.07 * k) * v;
          out = V(plate(y), a, y);
        }, [&] { return hd; }, Z);
        for (const double x : {-0.42, -0.21, 0.0, 0.21, 0.42}) ball(c.m("trim"), facing(V(plate(0.018) + 0.006, FRONT + x, 0.018), Vec3(cos(FRONT + x), 0, sin(FRONT + x)), 0.0068 * hs), hd, {.rows = 3, .cols = 7});
      }
      // the flaps
      const double y0 = line - 0.03, yl = head.sOf(y0 + 0.02), yc = head.sOf(head.m("chin")) + 0.018 * hs;
      const double nape = c.d.shoulderY + (c.torn() ? 0.075 : 0.034);
      curtain(c, "second", {.a0 = 54, .top = y0, .bottom = [=](double a) { return lerp(yl, yc, pow(near(a * DEG, 82 * DEG, 0.52), 0.5)); }, .gap = (g + 0.011) / hs, .thick = 0.013, .hang = 0.1, .rows = 9, .cols = 84, .rigid = true});
      curtain(c, "main", {.a0 = 108, .top = y0, .bottom = [=] { return nape; }, .gap = [=](double a) { return (g + 0.008 + 0.012 * smoothstep(108, 160, a)) / hs; }, .thick = 0.013, .hang = 0.24, .rows = 9, .cols = 36});
      // feathers
      lathe(c.m("brass"), {{0.17, 0.18}, {0.13, 0.192}, {0.09, 0.215}, {0.11, 0.22}, {0, 0.221}}, m, hd, {.cols = 12});
      if (c.torn()) return;
      const Vec3 p = V(0, 0, 0.215);
      for (int i = 0; i < (c.ragged() ? 4 : 8); i++) {
        const double a = (i / 8.0) * TAU + 0.3, r = i % 2 ? 1 : 0.6, h = 0.12 + 0.02 * (i % 3);
        const Vec3 d(cos(a) * r, 0, sin(a) * r);
        const auto at = [&](double o, double y) { return p.clone().addScaledVector(d, o * hs).addScaledVector(Y, y * hs); };
        sweep(c.m("plume"), {p, at(0.012, h * 0.5), at(0.036, h * 0.9), at(0.066, h * 0.92), at(0.082, h * 0.76)}, [=](double f) { return Girth(0.0185 * hs * pow(sin(PI * lerp(0.08, 0.95, f)), 0.65), 0.0052 * hs); }, hd, {.cols = 7, .caps = true, .up = Vec3(-sin(a), 0, cos(a))});
      }
    },
  });

  registerPart({
    .id = "beadcrown",
    .slot = "hat",
    .filed = filed("medieval-modern africa"),
    .label = "Beaded crown with a veil of beads",
    .about = "A tall cone covered in thousands of glass beads, zigzags and faces worked round it in five colours, a beaded bird on the tip and three more on little perches below it, strings of beads hanging before the face, because nobody should look a king in the eye, nor be looked at by one.",
    .walks = {"gentry", "performer"},
    .channels = {
      {"main", {.label = "Blue beads", .color = "#1f4f8a", .kind = "plastic"}},
      {"red", {.label = "Red beads", .color = "#b5302a", .kind = "plastic"}},
      {"yellow", {.label = "Yellow beads", .color = "#e0b02e", .kind = "plastic"}},
      {"white", {.label = "White beads", .color = "#f0ead8", .kind = "plastic"}},
    },
    .hat = HatDef{.line = 0.72, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, line = lineOf(c), g = hats::gapOf(c, line - 0.03) + 0.002;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, line - 0.012, g, {.tilt = -5});
      const List<V2> prof{{1.03, -0.01}, {1.06, 0.0}, {1.0, 0.06}, {0.86, 0.13}, {0.66, 0.2}, {0.42, 0.27}, {0.2, 0.32}, {0.1, 0.338}, {0, 0.342}};
      const auto R = [&](double y) {
        for (size_t i = 0; i + 1 < prof.size(); i++)
          if (y <= prof[i + 1][1]) return lerp(prof[i][0], prof[i + 1][0], (y - prof[i][1]) / (prof[i + 1][1] - prof[i][1]));
        return 0.0;
      };
      const auto V = [&](double a, double y, double e = 0) {
        const double r = R(y) + e;
        return Vec3(r * cos(a), y, r * sin(a)).applyMatrix4(m);
      };
      lathe(c.m("main"), prof, m, hd, {.cols = 40});
      const auto ring = [&](const char* ch, double y, double w) { sweep(c.m(ch), through(spread(0, TAU * (35.0 / 36), 36), [&](double a) { return V(a, y, 0.012); }), w * hs, hd, {.closed = true, .cols = 6}); };
      ring("white", 0.004, 0.0066);
      ring("red", 0.022, 0.006);
      ring("white", 0.1, 0.005);
      ring("yellow", 0.185, 0.005);
      ring("white", 0.255, 0.0045);
      const auto zigs = [&](const char* ch, double y0, double y1, int n, double w) {
        List<Vec3> pts;
        for (int i = 0; i < n * 2; i++) pts.push_back(V((double(i) / (n * 2)) * TAU, i % 2 ? y1 : y0, 0.01));
        sweep(c.m(ch), pts, w * hs, hd, {.closed = true, .cols = 5});
      };
      zigs("yellow", 0.036, 0.086, 9, 0.0056);
      zigs("red", 0.052, 0.098, 9, 0.004);
      zigs("white", 0.115, 0.168, 7, 0.005);
      zigs("red", 0.2, 0.245, 5, 0.0045);
      // a face on the front: brows, eyes, a mouth
      for (const double s : {1, -1}) {
        const double a = FRONT + s * 0.24;
        const Vec3 n = Vec3(cos(a), 0.2, sin(a)).normalize();
        ball(c.m("white"), facing(V(a, 0.142, 0.022), n, {0.0125 * hs, 0.0082 * hs, 0.0042 * hs}), hd, {.rows = 4, .cols = 9});
        ball(c.m("main"), facing(V(a, 0.142, 0.036), n, {0.0052 * hs, 0.0056 * hs, 0.003 * hs}), hd, {.rows = 3, .cols = 7});
      }
      // birds: a body, a head, a tail
      const auto bird = [&](const Vec3& p, const Vec3& out, double k, const char* ch) {
        const auto at = [&](double f, double y) { return p.clone().addScaledVector(out, f * k * hs).addScaledVector(Y, y * k * hs); };
        const auto plump = [=](double f) {
          const double q = pow(sin(PI * lerp(0.05, 0.95, f)), 0.8);
          return Girth((0.003 + 0.0085 * q) * k * hs, (0.003 + 0.008 * q) * k * hs);
        };
        sweep(c.m(ch), {at(-0.03, -0.004), at(-0.012, 0.004), at(0.006, 0.01), at(0.016, 0.022), at(0.026, 0.026)}, plump, hd, {.cols = 7, .caps = true});
        sweep(c.m("red"), {at(0.027, 0.026), at(0.042, 0.021)}, [=](double f) { return 0.0036 * k * hs * (1 - 0.8 * f); }, hd, {.cols = 5, .caps = true});
      };
      if (!c.torn()) bird(V(0, 0.341).add(Vec3(0, 0.008 * hs, 0)), Z, 1.5, "white");
      for (const auto& [a, y] : {V2{FRONT + 1.15, 0.19}, V2{FRONT - 1.15, 0.19}, V2{BACK, 0.19}}) {
        if (c.ragged() && a > FRONT) continue;
        const Vec3 d(cos(a), 0, sin(a));
        sweep(c.m("white"), {V(a, y, -0.02), V(a, y, 0.16)}, 0.004 * hs, hd, {.cols = 5, .caps = true});
        bird(V(a, y + 0.012, 0.17), d, 1.25, "yellow");
      }
      // the strings before the face: they hang from the rim, clear of brow and nose
      const double y0 = -0.004, len = 0.15 * hs;
      const int n = 9;
      const char* const beads[] = {"red", "white", "yellow", "white"};
      for (int i = 0; i < n; i++) {
        if (c.ragged() && c.rand(i) < (c.torn() ? 0.6 : 0.3)) continue;
        const double across = double(i) / (n - 1) - 0.5, a = FRONT + across * 1.7, L = len * (1 - 0.16 * abs(across));
        const Vec3 p = V(a, y0 + 0.004, 0.03);
        Vec3 e = p.clone().addScaledVector(Y, -L);
        e.z = max(e.z, c.d.headZ + (p.z - c.d.headZ) + 0.012 * hs * near(a, FRONT, 0.6));
        sweep(c.m("white"), {p, p.clone().lerp(e, 0.5), e}, 0.0012 * hs, hd, {.cols = 4});
        for (int j = 0; j < 8; j++) ball(c.m(beads[(i + j) % 4]), facing(p.clone().lerp(e, (j + 0.6) / 8), Z, 0.0072 * hs), hd, {.rows = 5, .cols = 7});
        ball(c.m("red"), facing(e, Z, {0.0072 * hs, 0.012 * hs, 0.0072 * hs}), hd, {.rows = 5, .cols = 7});
      }
    },
  });

  // ---- neck, hip and back -----------------------------------------------------------------------------------

  registerPart({
    .id = "beadcollar",
    .slot = "neck",
    .filed = filed("medieval-modern africa"),
    .label = "Flat bead collars",
    .about = "Flat discs of beads strung on wire, one over the other and each a little wider, that lie on the shoulders and rise and fall with every step; the more of them, the more people had an opinion about the marriage.",
    .walks = {"gentry", "performer", "townsfolk", "labourer"},
    .channels = {
      {"main", {.label = "Red beads", .color = "#b8322a", .kind = "plastic"}},
      {"second", {.label = "White beads", .color = "#f0ead8", .kind = "plastic"}},
      {"third", {.label = "Blue beads", .color = "#1f5a8a", .kind = "plastic"}},
      {"fourth", {.label = "Orange beads", .color = "#e08a2a", .kind = "plastic"}},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double g = topGap(c) + 0.003;
      const ShoulderClear clear = shoulderClear(c, g);
      const int rows = c.torn() ? 4 : 9;
      const char* const CH[] = {"main", "second", "main", "third", "fourth", "main", "second", "third", "main"};
      for (int i = 0; i < rows; i++) {
        const auto y = [&](double th) { return t.m("neckBase", 0.018 - 0.0125 * i * (1 + 0.22 * near(th, FRONT, 1.1) - 0.1 * near(th, BACK, 1.1))); };
        const int n = 54;
        if (c.ragged() && i % 4 == 3) continue;
        List<Vec3> pts;
        List<Skin> sk;
        for (int k = 0; k < n; k++) {
          const double th = (double(k) / n) * TAU;
          Vec3 p, out;
          t.surf(y(th), th, p, out);
          p.addScaledVector(out, g + 0.0052 + 0.0008 * (i % 2));
          pts.push_back(clear(p));
          sk.push_back(skinAt(t, y(th)));
        }
        sweep(c.m(CH[i]), pts, [=](double f) { return 0.0064 + 0.0006 * sin(f * TAU * n * 0.5); }, [&](const Vec3& p) {
          int b = 0;
          double d = 1e9;
          for (int k = 0; k < n; k++) {
            const double q = pts[k].distanceToSquared(p);
            if (q < d) d = q, b = k;
          }
          return sk[b];
        }, {.closed = true, .cols = 6});
      }
      // a row of drops down the front
      if (!c.ragged())
        for (int i = 0; i < 7; i++) {
          const double th = FRONT + (i / 6.0 - 0.5) * 1.5, y = t.m("neckBase", 0.018 - 0.0125 * rows * (1 + 0.22 * near(th, FRONT, 1.1)) - 0.012);
          const Pt q = gear::on(t, y, th, g + 0.004);
          ball(c.m(i % 2 ? "second" : "fourth"), facing(q.p, q.n, {0.0085, 0.0145, 0.0055}), hangs(c, q.p), {.rows = 4, .cols = 7});
        }
    },
  });

  registerPart({
    .id = "gourdflask",
    .slot = "hip",
    .filed = filed("prehistoric ancient medieval-machine africa southasia americas"),
    .label = "Gourd flask",
    .about = "A bottle gourd, dried, scraped and scratched with patterns, stopped with a cob and carried at the hip in a net of cord: water for the road, or milk, or millet beer.",
    .walks = {"traveller", "labourer", "performer", "rogue", "townsfolk"},
    .channels = {
      {"strap", {.label = "Belt", .color = "#5a3a22", .kind = "leather"}},
      {"main", {.label = "Gourd", .color = "#c08a4a", .kind = "plastic"}},
      {"mark", {.label = "Scratched patterns", .color = "#5a3318"}},
      {"cord", {.label = "Net", .color = "#d9c08a"}},
      {"stop", {.label = "Stopper", .color = "#8a6a3a", .kind = "straw"}},
    },
    .build = [](Ctx& c) {
      const BeltAt at = hipHang(c, "strap", 0, 0.02);
      const double th = 14 * DEG;
      const Pt a = hung(c, at, th, -0.012, 0.03);
      const Skin& sk = c.rigid(LeftHipGear);
      const Vec3 out = a.n.clone().setY(0).normalize(), side = Vec3().crossVectors(Y, out).normalize();
      const Vec3 top = overSkirts(c, a.p, 0.034), low = overSkirts(c, top.clone().addScaledVector(Y, -0.16), 0.058), lean = low.clone().sub(top).normalize();
      const auto C = [&](double y, double x = 0, double o = 0) { return top.clone().addScaledVector(lean, y).addScaledVector(side, x).addScaledVector(out, o); };
      const List<V2> prof{{0.0, 0.0105}, {0.02, 0.0115}, {0.038, 0.0195}, {0.052, 0.0265}, {0.066, 0.0215}, {0.078, 0.022}, {0.098, 0.0385}, {0.12, 0.0495}, {0.145, 0.0485}, {0.166, 0.031}, {0.174, 0.012}};
      const auto rad = [&](double y) { return along(prof, y, 0.012); };
      List<Vec3> body;
      for (const V2& q : prof) body.push_back(C(q[0]));
      const double last = double(prof.size()) - 1;
      sweep(c.m("main"), body, [=](double f) { return prof[static_cast<size_t>(min(last, round(f * last)))][1]; }, sk, {.cols = 14, .caps = true, .up = side});
      if (!c.torn()) sweep(c.m("stop"), {C(0.004), C(-0.012), C(-0.022)}, [](double f) { return 0.0085 + 0.0022 * f; }, sk, {.cols = 8, .caps = true});
      // a band of zigzags, and the net
      const auto P = [&](double y, double b, double e = 0.0012) { return C(y, cos(b) * (rad(y) + e), sin(b) * (rad(y) + e)); };
      List<Vec3> zigzag;
      for (int i = 0; i < 16; i++) zigzag.push_back(P(i % 2 ? 0.108 : 0.128, (i / 16.0) * TAU, 0.0006));
      sweep(c.m("mark"), zigzag, 0.0021, sk, {.closed = true, .cols = 4});
      for (const double y : {0.1, 0.136}) sweep(c.m("mark"), through(spread(0, TAU * (15.0 / 16), 16), [&](double b) { return P(y, b, 0.0004); }), 0.0017, sk, {.closed = true, .cols = 4});
      for (int i = 0; i < 6; i++) {
        if (c.ragged() && i % 3 == 1) continue;
        const double b = (i / 6.0) * TAU, ys[] = {0.024, 0.052, 0.072, 0.09, 0.12, 0.15, 0.172};
        List<Vec3> pts;
        for (int j = 0; j < 7; j++) pts.push_back(P(ys[j], b + (j % 2 ? 0.2 : -0.2), 0.002));
        sweep(c.m("cord"), pts, 0.0019, sk, {.cols = 4});
      }
      for (const double x : {-1, 1}) sweep(c.m("cord"), {P(0.024, x > 0 ? 0 : PI, 0.002), C(-0.008, x * 0.012, -0.006), at(th + x * 0.09, 0.004).p}, 0.0028, sk, {.cols = 5});
      hanger(c, "strap", at, th, 0.01);
    },
  });

  registerPart({
    .id = "hideshield",
    .slot = "back",
    .filed = filed("medieval-machine africa"),
    .label = "Tall shield of ox hide",
    .about = "A long pointed oval of ox hide with the hair on, black and white as the ox was, two rows of slits down the middle with strips of the other colour threaded through them, a stick behind to stiffen it and a tuft of fur at its top: as tall as it needs to be to crouch behind.",
    .walks = {"guard", "rogue", "traveller", "performer"},
    .channels = {
      {"main", {.label = "Hide", .color = "#e6ddc8", .kind = "fur"}},
      {"patch", {.label = "Dark patches", .color = "#2f2622", .kind = "fur"}},
      {"lace", {.label = "Threaded strips", .color = "#3a2c24", .kind = "leather"}},
      {"stick", {.label = "Stick", .color = "#8a6236", .kind = "plastic"}},
      {"tuft", {.label = "Tuft", .color = "#4a3a2e", .kind = "fur"}},
      {"strap", {.label = "Strap", .color = "#5a3a22", .kind = "leather"}},
      {"metal", {.label = "Ring", .color = BRASS, .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const Skin& chest = c.rigid(Chest);
      const double s = min(1.1, backScale(c)), A = 0.17 * s, H = 0.42 * s;
      baldric(c, "strap", "metal", 0.015);
      const Mat4 M = xf({0.004, c.d.chestY - 0.06, -(back::stand(c) + 0.036)}, {0, 180 * DEG, 0}).multiply(xf({0, 0, 0}, {0, 0, -6 * DEG}));
      const Vec3 away = Vec3(0, 0, 1).transformDirection(M), acr = Vec3(1, 0, 0).transformDirection(M);
      const double curl = c.ragged() ? 0.03 : 0;
      const auto wide = [&](double v) { return A * pow(max(0, 1 - pow(abs(v), 2.1)), 0.62); };
      const auto face = [&](double x, double y) { return 0.008 + 0.026 * (1 - pow(x / A, 2)) + curl * pow(abs(y / H), 3); };
      const auto P = [&](double x, double y, double z = 0) { return Vec3(x, y, face(x, y) + z).applyMatrix4(M); };
      for (const bool back : {false, true})
        sheet(c.m("main"), 18, 10, [&](double u, double v, Vec3& out) {
          const double w = v * 2 - 1, y = w * H, x = (u * 2 - 1) * wide(w);
          out = P(x, y, back ? -0.0055 : 0);
        }, [&] { return chest; }, away.clone().multiplyScalar(back ? -1 : 1));
      List<Vec3> rim;
      for (int i = 0; i <= 18; i++) {
        const double w = (i / 18.0) * 2 - 1;
        rim.push_back(P(wide(w), w * H, -0.0028));
      }
      for (int i = 17; i > 0; i--) {
        const double w = (i / 18.0) * 2 - 1;
        rim.push_back(P(-wide(w), w * H, -0.0028));
      }
      sweep(c.m("main"), rim, 0.0046, chest, {.closed = true, .cols = 5});
      // dark patches as they grew on the ox
      struct Patch { double x, y, rx, ry, q; };
      for (const Patch& o : {Patch{-0.45, 0.42, 0.4, 0.2, 1}, Patch{0.5, 0.12, 0.36, 0.24, 2}, Patch{-0.5, -0.24, 0.36, 0.2, 3}, Patch{0.36, -0.52, 0.34, 0.16, 4}})
        sheet(c.m("patch"), 4, 14, [&](double u, double v, Vec3& out) {
          const double a = u * TAU, r = v * (1 + 0.16 * sin(a * 3 + o.q) + 0.08 * sin(a * 5 + o.q * 2));
          const double px = o.x * A + cos(a) * o.rx * A * r, py = o.y * H + sin(a) * o.ry * H * r, lim = wide(py / H) * 0.985;
          out = P(max(-lim, min(lim, px)), py, 0.0014);
        }, [&] { return chest; }, away, true);
      // the strips through their slits
      for (const double sx : {1, -1}) for (int i = 0; i < 13; i++) {
        if (c.ragged() && c.rand(i + (sx > 0 ? 20 : 0)) < 0.25) continue;
        const double y = lerp(-0.74, 0.74, i / 12.0) * H, x = sx * 0.028 * s;
        sweep(c.m("lace"), {P(x - 0.0145 * s, y, 0.0022), P(x, y, 0.004), P(x + 0.0145 * s, y, 0.0022)}, Girth(0.0068 * s, 0.0018), chest, {.cols = 5, .caps = true, .up = Vec3(0, 1, 0).transformDirection(M)});
      }
      // the stick behind it, showing above and below
      sweep(c.m("stick"), {P(0, -H * 1.12, -0.012), P(0, 0, -0.016), P(0, H * 1.16, -0.012)}, 0.0072 * s, chest, {.cols = 7, .caps = true});
      if (!c.torn())
        for (int i = 0; i < 9; i++) {
          const double a = (i / 9.0) * TAU;
          const Vec3 e = P(0, H * 1.12, -0.012), d = acr.clone().multiplyScalar(cos(a)).addScaledVector(away, sin(a));
          sweep(c.m("tuft"), {e, e.clone().addScaledVector(d, 0.014).addScaledVector(Y, 0.014), e.clone().addScaledVector(d, 0.022).addScaledVector(Y, 0.042)}, [](double f) { return 0.0085 * (1 - 0.7 * f); }, chest, {.cols = 5, .caps = true});
        }
    },
  });

  registerPart({
    .id = "gourdharp",
    .slot = "back",
    .filed = filed("medieval-modern africa"),
    .label = "Gourd harp",
    .about = "Half a great gourd covered with cowhide and nailed round with brass studs, a long neck of polished wood through it with rings of plaited hide for tuning, two hand posts, a tall notched bridge and twenty-one strings: on it hang the names of forty generations of kings, and it takes most of a night to play them.",
    .walks = {"performer", "learned", "traveller"},
    .channels = {
      {"main", {.label = "Gourd", .color = "#a8652c", .kind = "plastic"}},
      {"face", {.label = "Cowhide", .color = "#e6d5ae", .kind = "leather"}},
      {"wood", {.label = "Neck & posts", .color = "#4a2c1a", .kind = "plastic"}},
      {"stud", {.label = "Studs", .color = BRASS, .kind = "metal"}},
      {"ring", {.label = "Tuning rings", .color = "#c99a5a", .kind = "leather"}},
      {"string", {.label = "Strings", .color = "#efe8d8"}},
      {"strap", {.label = "Strap", .color = "#7a3426", .kind = "leather"}},
    },
    .build = [](Ctx& c) {
      const Skin& chest = c.rigid(Chest);
      const double s = 1.02 * min(1.1, backScale(c)), R = 0.145;
      baldric(c, "strap", "stud", 0.017);
      // the gourd's round side lies against the back
      const Mat4 M = slung(c, 0.02, -0.06, 0).multiply(xf({0, 0, -0.06 * s}, {0, 180 * DEG, 0})).multiply(xf({0, -0.04, 0}, {0, 0, 22 * DEG}, s));
      const auto P = [&](double x, double y, double z = 0) { return Vec3(x, y, z).applyMatrix4(M); };
      const Vec3 out = Vec3(0, 0, 1).transformDirection(M), rt = Vec3(1, 0, 0).transformDirection(M);
      const Mat4 B = M.clone().multiply(xf({0, -0.06, 0.012}, {90 * DEG, 0, 0}));
      lathe(c.m("main"), {{0, -0.085}, {R * 0.5, -0.078}, {R * 0.82, -0.05}, {R * 0.97, -0.018}, {R, 0}}, B, chest, {.cols = 28});
      lathe(c.m("face"), {{R * 1.002, -0.026}, {R * 1.012, -0.004}, {R * 0.97, 0.006}, {R * 0.6, 0.01}, {0, 0.011}}, B, chest, {.cols = 28});
      for (int i = 0; i < 20; i++) {
        if (c.ragged() && c.rand(i) < 0.25) continue;
        const double a = (i / 20.0) * TAU;
        ball(c.m("stud"), facing(P(cos(a) * R * 0.9, -0.06 + sin(a) * R * 0.9, 0.0205), out, {0.0062 * s, 0.0062 * s, 0.003}), chest, {.rows = 3, .cols = 7});
      }
      // the sound hole
      ball(c.m("wood"), facing(P(R * 0.52, -0.012, 0.0205), out, {0.0175 * s, 0.0175 * s, 0.0016}), chest, {.rows = 2, .cols = 12});
      // the neck, the two posts and the bar
      sweep(c.m("wood"), {P(0, -0.24, 0.004), P(0, -0.06, 0.0), P(0, 0.18, 0.012), P(0, 0.42, 0.034), P(0, c.torn() ? 0.44 : 0.52, 0.05)}, [=](double f) { return (0.0125 - 0.002 * f) * s; }, chest, {.cols = 9, .caps = true});
      for (const double e : {1, -1}) sweep(c.m("wood"), {P(e * 0.06, -0.19, 0.027), P(e * 0.062, 0.075, 0.03)}, 0.0068 * s, chest, {.cols = 7, .caps = true});
      sweep(c.m("wood"), {P(-0.092, 0.012, 0.0245), P(0.092, 0.012, 0.0245)}, 0.0056 * s, chest, {.cols = 7, .caps = true});
      // the bridge, the rings and the strings between them
      sweep(c.m("wood"), {P(0, -0.075, 0.022), P(0, -0.075, 0.082)}, Girth(0.0145 * s, 0.0036 * s), chest, {.cols = 6, .caps = true, .up = rt});
      const int N = 8;
      for (int i = 0; i < N; i++) {
        const double y = 0.15 + i * 0.042, z = 0.01 + 0.075 * pow(max(0, y) / 0.52, 1.7) * 0.66;
        sweep(c.m("ring"), through(spread(0, TAU * (9.0 / 10), 10), [&](double a) { return P(cos(a) * 0.0138, y, z + sin(a) * 0.0138); }), 0.0042 * s, chest, {.closed = true, .cols = 5});
        if (c.ragged() && i % 3 == 1) continue;
        for (const double e : {1, -1}) sweep(c.m("string"), {P(e * 0.011, y, z + 0.008), P(e * 0.0135, -0.075, 0.034 + i * 0.0058), P(e * 0.004, -0.215, 0.018)}, 0.0011 * s, chest, {.cols = 3});
      }
    },
  });
}

/** A part in colours of its own. */
PartChoice dyed(const char* id, Named<Str> colors) { return PartSelection{.id = id, .colors = std::move(colors)}; }

}  // namespace

const Named<FlexoidConfig>& AFRICA_PRESETS() {
  static const Named<FlexoidConfig> presets{
    // the horse wears the same, and is said to be the better dressed
    {"Quiltrider", {
      .build = "athletic",
      .features = "square",
      .body = {{"height", 1.84}, {"shoulders", 1.06}},
      .colors = {{"skin", "#4a2e1f"}, {"hair", "#120d0b"}, {"eyes", "#24170f"}},
      .face = {.mouth = "neutral", .brows = "thick", .eyes = "narrow", .lines = "light"},
      .parts = {{"hair", "buzz"}, {"beard", "goatee"}, {"hat", "quilthelm"}, {"top", "quiltarmour"}, {"bottom", "drawbreeches"}, {"boots", "softboots"}},
    }},
    // has seventeen lions and one scar, and tells you about the scar
    {"Lionhunter", {
      .age = "adult",
      .build = "average",
      .features = "lean",
      .body = {{"height", 1.78}},
      .colors = {{"skin", "#56361f"}, {"hair", "#1a1512"}, {"eyes", "#24170f"}},
      .face = {.mouth = "smile", .brows = "soft", .eyes = "narrow", .stubble = "light", .lines = "light"},
      .parts = {{"hair", "buzz"}, {"top", "charmshirt"}, {"bottom", "drawbreeches"}, {"boots", "hidesandals"}, {"back", "hideshield"}, {"hip", "gourdflask"}, {"neck", "toothnecklace"}},
    }},
    // knows what your great-grandfather promised, and to whom
    {"Harpkeeper", {
      .age = "elder",
      .build = "slight",
      .features = "long",
      .body = {{"height", 1.74}},
      .colors = {{"skin", "#5e3c28"}, {"hair", "#d8d2c6"}, {"eyes", "#2a1c12"}},
      .face = {.mouth = "smile", .brows = "soft", .lines = "heavy"},
      .parts = {
        {"hair", "buzz"},
        {"beard", "goatee"},
        {"hat", "roundcap"},
        {"top", dyed("widegown", {{"main", "#e9e2cf"}, {"trim", "#b8862f"}, {"thread", "#b8862f"}})},
        {"bottom", "drawbreeches"},
        {"boots", "hidesandals"},
        {"back", "gourdharp"},
      },
    }},
    // nobody has seen the face; somebody once saw the feet and was made a duke to say nothing
    {"Veiledking", {
      .age = "adult",
      .build = "heavy",
      .features = "even",
      .body = {{"height", 1.79}},
      .colors = {{"skin", "#46291b"}, {"hair", "#120d0b"}, {"eyes", "#24170f"}},
      .face = {.mouth = "neutral", .brows = "thick"},
      .parts = {
        {"hair", "buzz"},
        {"hat", "beadcrown"},
        {"top", dyed("wraprobe", {{"main", "#a5342a"}})},
        {"bottom", "drawbreeches"},
        {"boots", dyed("softboots", {{"main", "#1f4f8a"}, {"green", "#b5302a"}})},
        {"neck", "beadcollar"},
        {"arms", "bangles"},
      },
    }},
  };
  return presets;
}

}  // namespace fx::parts

namespace fx { void bring_parts_africa() { parts::bring(); } }
