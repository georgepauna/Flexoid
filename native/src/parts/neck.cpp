#include "neck.h"

#include "../core/builder.h"
#include "../core/prims.h"

namespace fx::parts {

using neck::fringe, neck::on, neck::strip;

Vec3 neck::on(Ctx& c, double t, double theta, double gap, Vec3* n) {
  Vec3 p, nor;
  c.t.torso.surf(t, theta, p, nor);
  // loose tops hang off the body below the chest; lie on them, not in them
  const double loose = gap >= topLayer(c) || !c.has("top", "open") ? topEase(c)(theta, t) : 0;
  if (n) *n = nor;
  return p.addScaledVector(nor, gap + loose);
}

void neck::strip(Ctx& c, const Str& channel, const Of<double(double f)>& theta, double t0, double t1, double gap, const Fn<double(double f)>& width, double thick) {
  const Tube& torso = c.t.torso;
  List<Vec3> pts;
  List<Skin> skins;
  const int n = 9;
  for (int i = 0; i <= n; i++) {
    const double f = double(i) / n;
    const double t = lerp(t0, t1, f);
    pts.push_back(on(c, t, theta(f), gap));
    skins.push_back(skinAt(torso, t));
  }
  sweep(c.m(channel), pts, [&](double f) { return Girth(thick, max(0.002, width(f) / 2)); }, [&](const Vec3&, double f) { return skins[toInt(round(f * n))]; }, {.cols = 8, .caps = true, .up = FWD});
}

Fallen stripLine(Ctx& c, const Of<double(double f)>& theta, double t0, double t1, double gap) {
  const Tube& t = c.t.torso;
  const auto x = [&](double f) { return t.pos(lerp(t0, t1, f), theta(f)).x; };
  return fallen(c, x, t.sOf(t0), t.sOf(t1), max(0.004, gap - frontLayer(c)));
}

Fallen hangStrip(Ctx& c, const Str& channel, const Of<double(double f)>& theta, double t0, double t1, double gap, const Fn<double(double f)>& width, double thick) {
  const Fallen l = stripLine(c, theta, t0, t1, gap);
  const int n = 12;
  List<Vec3> pts;
  for (int i = 0; i <= n; i++) pts.push_back(l.at(double(i) / n));
  sweep(c.m(channel), pts, [&](double f) { return Girth(thick, max(0.002, width(f) / 2)); }, [&](const Vec3& p) { return hangs(c, p); }, {.cols = 8, .caps = true, .up = FWD});
  return l;
}

void neck::fringe(Ctx& c, const Str& channel, const Fallen& l, double long_, int n, double half, double len) {
  const auto on = [&](const Vec3& p) { return hangs(c, p); };
  sweep(c.m(channel), {l.at(1 + 0.002 / long_), l.at(1 + 0.012 / long_), l.at(1 + 0.024 / long_)}, Girth(0.0045, half), on, {.cols = 8, .caps = true, .up = FWD});
  for (int i = 0; i < n; i++) {
    const double x = ((i + 0.5) / n - 0.5) * 2 * half;
    const auto at = [&](double k) { return Vec3(l.at(1 + (0.022 + len * k) / long_, 0.001).add(Vec3(x + 0.003 * sin(i * 2.1) * k, 0, 0))); };
    sweep(c.m(channel), {at(0), at(0.5), at(1)}, [](double f) { return 0.0036 * (1 - 0.45 * f); }, on, {.cols = 4, .caps = true});
  }
}

void neckBand(Ctx& c, const Str& channel, double base, double height, double width) {
  const Tube& t = c.t.torso;
  band(c, channel, "torso", t.m("neckBase", 0.002), t.m("neckBase", 0.002 + width), base, height);
}

namespace {

void bring() {
  registerPart({
    .id = "scarf",
    .slot = "neck",
    .filed = filed("ancient medieval-modern wasteland"),
    .label = "Scarf",
    .tags = {"wound"},
    .channels = {{"main", {.label = "Wool", .color = "#c94f3d", .kind = "knit"}}, {"trim", {.label = "Fringe", .color = "#f0e6d0", .kind = "knit"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double g = topLayer(c);
      // two thick turns resting on the shoulders
      c.loft("main", "torso", {
        .from = t.m("neckBase", -0.044),
        .to = t.m("neckMid", 0.03),
        .cols = 20,
        .steps = 12,
        .offset = [=](double k, double th) {
          const double wrap = pow(abs(sin(PI * (k * 2 + 0.07 * sin(th * 2)))), 0.55);
          return max(0.01, (g + 0.004) * (1 - k * 1.3)) + 0.009 + 0.021 * wrap * (1 - 0.3 * k);
        },
        .lipStart = 0.014,
        .lipEnd = 0.014,
      });
      // one end hangs down the front, off to the character's right
      const double gap = g + 0.011;
      const double th = FRONT + 0.3;
      const double t0 = t.m("neckBase", -0.026);
      const double t1 = t.m("chest", -0.07);
      const Fallen l = hangStrip(c, "main", [=](double f) { return th - 0.06 * f; }, t0, t1, gap, [](double f) { return 0.066 + 0.012 * f; }, 0.007);
      fringe(c, "trim", l, (t0 - t1) * t.length, 6, 0.036, 0.034);
      // the folds of the turns, and the creases where the end leaves the knot
      const double c0 = t.m("neckBase", -0.044);
      const double c1 = t.m("neckMid", 0.03);
      const auto roll = [=](double thh, double tt) {
        const double k = (tt - c0) / (c1 - c0);
        const double wrap = pow(abs(sin(PI * (k * 2 + 0.07 * sin(thh * 2)))), 0.55);
        return max(0.01, (g + 0.004) * (1 - k * 1.3)) + 0.009 + 0.021 * wrap * (1 - 0.3 * k) + 0.001;
      };
      List<Stroke> list;
      for (int i = 0; i < 7; i++) {
        const double a = FRONT + 0.75 + i * 0.82;
        list.push_back({lerp(c0, c1, 0.12 + 0.5 * (i % 2)), lerp(c0, c1, 0.36 + 0.5 * (i % 2)), a, a + 0.5});
      }
      strokes(c, "ink", "torso", roll, list, {.width = 0.0026});
      for (const auto& [f0, f1, x0, x1] : {V4{0.08, 0.3, 0.004, -0.012}, V4{0.12, 0.5, 0.016, 0.022}, V4{0.62, 0.8, 0.004, 0.022}}) {
        List<Vec3> pts;
        for (int i = 0; i < 6; i++) pts.push_back(l.at(lerp(f0, f1, double(i) / 5), 0.0068).add(Vec3(lerp(x0, x1, double(i) / 5), 0, 0)));
        sweep(c.m("ink"), pts, [](double f) { return 0.0004 + 0.0013 * sin(PI * f); }, [&](const Vec3& p) { return hangs(c, p); }, {.cols = 4, .caps = true});
      }
    },
  });

  registerPart({
    .id = "tie",
    .slot = "neck",
    .filed = filed("machine europe | modern"),
    .label = "Tie",
    .channels = {
      {"main", {.label = "Silk", .color = "#2f4f8f"}},
      {"band", {.label = "Collar", .color = "#f2efe8"}},
      {"stripe", {.label = "Stripes", .color = "#d8c36a"}},
      {"clip", {.label = "Tie bar", .color = "#c9c4b8", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double g = frontLayer(c) + 0.005;
      const double thick = 0.0048;
      neckBand(c, "band", 0.003, 0.004, 0.026);
      const double t0 = t.m("neckBase", -0.022);
      const double t1 = t.m("belt", 0.05);
      // a broad blade that widens to the tip and ends in a point
      const auto width = [](double f) { return lerp(0.034, 0.082, smoothstep(0, 0.84, f)) * (1 - smoothstep(0.88, 1.02, f)); };
      const Fallen l = hangStrip(c, "main", FRONT, t0, t1, g, width, thick);
      // the knot: a fat wedge, wider at the top, with the dimple drawn under it
      Vec3 n;
      const Vec3 knot = on(c, t.m("neckBase", -0.02), FRONT, max(g, 0.01), &n);
      const Skin ks = skinAt(t, t0);
      ball(c.m("main"), facing(knot, n.clone().setY(0.2), {0.027, 0.023, 0.014}), ks, {
        .rows = 6,
        .cols = 10,
        .warp = [](Vec3& q) {
          q.x *= 0.62 + 0.38 * (q.y + 1) * 0.5;
          q.multiplyScalar(1 / max(abs(q.x) * 1.05, abs(q.y), 0.74));
        },
      });
      const auto line = [&](double f0, double x0, double f1, double x1, const Str& channel, const Girth& r, double lift = 0) {
        // a flat bar across the blade, from one edge fraction to another
        List<Vec3> pts;
        for (int i = 0; i <= 4; i++) {
          const double u = double(i) / 4, f = lerp(f0, f1, u), x = lerp(x0, x1, u);
          Vec3 p = l.at(f, thick * sqrt(max(0, 1 - x * x)) + lift);
          p.x += x * (width(f) / 2) * 0.96;
          pts.push_back(p);
        }
        sweep(c.m(channel), pts, r, [&](const Vec3& p) { return hangs(c, p); }, {.cols = 6, .caps = true, .up = FWD});
      };
      // diagonal stripes, a bar clipped across, and the creases that run out of the knot
      for (const double f : {0.2, 0.36, 0.52, 0.68, 0.82}) line(f - 0.035, -1, f + 0.035, 1, "stripe", {0.0011, 0.0058});
      line(0.44, -1.12, 0.44, 0.7, "clip", {0.0022, 0.0042}, 0.0012);
      line(0.065, -0.1, 0.16, -0.32, "ink", {0.0011, 0.0014});
      line(0.065, 0.16, 0.13, 0.3, "ink", {0.0011, 0.0012});
    },
  });

  registerPart({
    .id = "bowtie",
    .slot = "neck",
    .filed = filed("steam machine europe | modern"),
    .label = "Bow tie",
    .channels = {{"main", {.label = "Silk", .color = "#8c2338"}}, {"band", {.label = "Collar", .color = "#f2efe8"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double g = max(frontLayer(c) + 0.009, 0.013);
      neckBand(c, "band", 0.003, 0.004, 0.026);
      Vec3 n;
      const Vec3 at = on(c, t.m("neckBase", -0.014), FRONT, g, &n);
      const Skin s = skinAt(t, t.m("neckBase", -0.014));
      const Vec3 dir = n.clone().setY(0.15).normalize();
      for (const double sgn : {1, -1}) {
        // each wing is a flat, hard-edged fan: pinched at the knot, cut square at the tip
        const Mat4 wing = facing(at.clone().add(Vec3(sgn * 0.034, 0, -0.002)), dir, {0.036, 0.027, 0.008}, sgn * -0.06);
        ball(c.m("main"), wing, s, {
          .rows = 6,
          .cols = 12,
          .warp = [&](Vec3& q) {
            const double out = q.x * sgn;
            const double pinch = 0.26 + 0.74 * smoothstep(-1, 0.55, out);
            q.y *= pinch;
            q.z *= 0.55 + 0.45 * pinch;
            if (out > 0.5) q.x = sgn * (0.5 + (out - 0.5) * 0.45);
            // squared corners
            q.y = sign(q.y) * pow(abs(q.y), 0.6);
          },
        });
        // two creases fanning out of the knot
        for (const double dy : {0.35, -0.3}) {
          List<Vec3> pts;
          for (const double u : {0.16, 0.4, 0.62}) pts.push_back(Vec3(sgn * (0.01 + 0.05 * u), dy * 0.03 * u * 1.3, 0.0078 - 0.004 * u * u).applyMatrix4(facing(at, dir, 1)));
          sweep(c.m("ink"), pts, [](double f) { return max(0.0005, 0.0016 * pow(1 - f, 0.7)); }, s, {.cols = 4, .caps = true});
        }
      }
      ball(c.m("main"), facing(at.clone().addScaledVector(dir, 0.004), dir, {0.011, 0.015, 0.011}), s, {.rows = 5, .cols = 8, .warp = [](Vec3& q) { q.multiplyScalar(1 / max(abs(q.x), abs(q.y), 0.75)); }});
    },
  });

  registerPart({
    .id = "stringtie",
    .slot = "neck",
    .filed = filed("steam machine frontier | modern wasteland"),
    .label = "String tie",
    .about = "A braided cord round the collar, drawn up under the chin by an oval slide with a stone set in it, its two ends hanging a hand and a half down the shirt front and tipped with metal. A card player on a river boat, a rancher dressed for town, a preacher, a lawman on a Sunday. A ragged one has lost a tip; a torn one hangs by one end.",
    .walks = {"gentry", "rogue", "townsfolk", "performer"},
    .channels = {{"main", {.label = "Cord", .color = "#1c1a1c", .kind = "leather"}}, {"band", {.label = "Collar", .color = "#f2efe8"}}, {"metal", {.label = "Slide & tips", .color = "#b9b4a8", .kind = "metal"}}, {"gem", {.label = "Stone", .color = "#3f9aa8", .kind = "plastic"}}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double g = max(frontLayer(c) + 0.007, 0.011);
      neckBand(c, "band", 0.003, 0.004, 0.026);
      neckBand(c, "main", 0.0075, 0.003, 0.008);
      const double t0 = t.m("neckBase", -0.016);
      const Skin s = skinAt(t, t0);
      Vec3 n;
      const Vec3 at = on(c, t0, FRONT, g, &n), dir = n.clone().setY(0.12).normalize();
      // the slide: an oval plate with a stone in a raised rim
      ball(c.m("metal"), facing(at, dir, {0.013, 0.017, 0.005}), s, {.rows = 5, .cols = 12});
      ball(c.m("gem"), facing(at.clone().addScaledVector(dir, 0.003), dir, {0.0075, 0.011, 0.004}), s, {.rows = 4, .cols = 10});
      // the two ends, lying on the shirt and spreading as they fall, each with its tip
      const auto hung = [&](const Vec3& p) { return hangs(c, p); };
      for (const double sgn : {1, -1}) {
        if (c.torn() && sgn < 0) continue;
        const double len = 0.15 - (sgn > 0 ? 0 : 0.012), y = t.sOf(t0);
        const int n = 8;
        const Fallen l = fallen(c, [&](double f) { return sgn * (0.004 + 0.016 * f); }, y, y - len, 0.0045);
        List<Vec3> pts;
        for (int i = 0; i <= n; i++) pts.push_back(l.at(double(i) / n));
        sweep(c.m("main"), pts, 0.0034, hung, {.cols = 5, .caps = true});
        if (c.ragged() && sgn < 0) continue;
        const Vec3 &a = pts[n], b = a.clone().add(a.clone().sub(pts[n - 1]).normalize().multiplyScalar(0.024));
        sweep(c.m("metal"), {a, b}, [](double f) { return 0.0042 * (1 - 0.6 * f * f); }, hung, {.cols = 6, .caps = true});
      }
    },
  });

  registerPart({
    .id = "necklace",
    .slot = "neck",
    .filed = filed("ancient medieval-modern"),
    .label = "Necklace",
    .channels = {{"main", {.label = "Chain", .color = "#d6b85a", .kind = "metal"}}, {"gem", {.label = "Pendant", .color = "#3fb7a1", .kind = "plastic"}}},
    .build = [](Ctx& c) {
      // a heavy chain: over the shoulders close to the neck, hanging to the breastbone by the weight of its stone
      const Loop l = loop(c, {.low = c.d.shoulderY - 0.05, .r = 0.0046, .heavy = 7});
      const int n = int(l.pts.size());
      drawLoop(c, "main", l, 0.0034);
      // chunky links down the front
      for (int i = -7; i <= 7; i++) {
        const int k = (l.low + i + n) % n;
        if (i) ball(c.m("main"), facing(l.pts[k], l.out[k], {0.0062, 0.0062, 0.0052}), hangs(c, l.pts[k]), {.rows = 4, .cols = 6});
      }
      // a faceted stone in a metal setting, hung from the lowest link
      const Vec3& p = l.pts[l.low];
      const Drop h = drop(c, p, 0.05, 0.004);
      const Skin s = hangs(c, p);
      const auto at = [&](double y, double z = 0) { return Vec3(p.clone().addScaledVector(h.down, y).addScaledVector(h.n, z)); };
      ball(c.m("main"), facing(at(0.006), h.n, 0.006), s, {.rows = 4, .cols = 8});
      const auto kite = [](Vec3& q) {
        if (q.y > 0) q.x *= 1 - 0.55 * q.y;
        else q.x *= 1 + 0.5 * q.y;
      };
      ball(c.m("main"), facing(at(0.027), h.n, {0.0165, 0.021, 0.005}), s, {.rows = 5, .cols = 6, .warp = kite});
      ball(c.m("gem"), facing(at(0.027, 0.003), h.n, {0.0125, 0.017, 0.008}), s, {.rows = 4, .cols = 6, .warp = kite});
    },
  });

  registerPart({
    .id = "bandana",
    .slot = "neck",
    .filed = filed("sail-modern wasteland"),
    .label = "Bandana",
    .channels = {{"main", {.label = "Cloth", .color = "#b8402e"}}, {"trim", {.label = "Border", .color = "#f2e8cf"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double g = topLayer(c);
      const double top = t.m("neckBase", 0.02);
      // rolled band round the neck
      c.loft("main", "torso", {
        .from = t.m("collar", 0.012),
        .to = top,
        .steps = 6,
        .offset = [=](double k) { return max(0.006, (g + 0.004) * (1 - k)) + 0.005 + 0.008 * sin(PI * k); },
        .lipStart = 0.008,
        .lipEnd = 0.008,
      });
      // knotted at the nape, with two short ends
      Vec3 kn, n;
      t.surf(t.m("neckBase", 0.0), BACK, kn, n);
      kn.addScaledVector(n, g + 0.016);
      const Skin ks = skinAt(t, t.m("neckBase", 0.0));
      ball(c.m("main"), facing(kn, n, {0.016, 0.014, 0.011}), ks, {.rows = 5, .cols = 8, .warp = [](Vec3& q) { q.multiplyScalar(1 / max(abs(q.x), abs(q.y), 0.72)); }});
      for (const double sgn : {1, -1}) {
        List<Vec3> pts;
        for (const double dy : {0.0, 0.03, 0.062}) pts.push_back(kn.clone().add(Vec3(sgn * (0.006 + dy * 0.5), -dy, -0.004 - dy * 0.1)));
        sweep(c.m("main"), pts, Girth(0.003, 0.012), ks, {.cols = 6, .caps = true, .up = Vec3(0, 0, -1)});
      }
      // drawn folds fanning from the neck across the triangle
      List<Stroke> fl;
      for (const double a : {-0.34, -0.12, 0.1, 0.3}) fl.push_back({t.m("collar", 0.004), t.m("collar", -0.05 - 0.02 * cos(a * 7)), FRONT + a, FRONT + a * 0.55});
      strokes(c, "ink", "torso", [&](double, double tt) { return g + lerp(0.0155, 0.0085, smoothstep(t.m("collar", 0.016), t.m("collar", -0.06), tt)); }, fl, {.width = 0.0024});
      // the triangle hanging over the chest, with a border peeking out behind it
      const double tTop = t.m("collar", 0.016);
      const auto tri = [&](const Str& channel, double half, double tTip, double lift) {
        sheet(
          c.m(channel),
          8,
          12,
          [&](double u, double v, Vec3& out) {
            const double theta = FRONT + (u - 0.5) * 2 * half * (1 - v);
            const double tt = lerp(tTop, tTip, v);
            // puffed where it leaves the neck band, lying flat on the chest lower down
            out = on(c, tt, theta, g + lerp(0.014, 0.006, smoothstep(0, 0.6, v)) + lift);
          },
          [&](const Vec3& p) { return skinAt(t, t.tOf(p.y)); },
          [](const Vec3& p) { return Vec3(p.x, 0, p.z + 0.2); });
      };
      tri("main", 0.78, t.m("shoulder", -0.075), 0);
      tri("trim", 0.86, t.m("shoulder", -0.09), -0.0025);
      // knot at the nape
      const Vec3 knot = on(c, t.m("neckBase", 0.006), BACK, max(g * 0.5, 0.004) + 0.014, &n);
      const Skin s = skinAt(t, t.m("neckBase", 0.006));
      ball(c.m("main"), facing(knot, n, {0.016, 0.013, 0.012}), s, {.rows = 5, .cols = 8});
      for (const double sgn : {1, -1}) {
        const Vec3 end = knot.clone().add(Vec3(sgn * 0.03, -0.03, -0.012));
        sweep(c.m("main"), {knot, knot.clone().lerp(end, 0.5).add(Vec3(0, 0, -0.006)), end}, [](double f) { return Girth(0.004, 0.006 + 0.008 * f); }, s, {.cols = 6, .caps = true, .up = FWD});
      }
    },
  });
}

}  // namespace

}  // namespace fx::parts

namespace fx {
void bring_parts_neck() { parts::bring(); }
}  // namespace fx
