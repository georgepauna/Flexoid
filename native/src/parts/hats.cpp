#include "hats.h"

#include "../anim/pose.h"
#include "../core/math.h"
#include "../core/prims.h"
#include "hair.h"
#include "worlds.h"

namespace fx::parts {

using hair::stand, hats::X, hats::Y, hats::Z, hats::gapOf;

double hats::gapOf(Ctx& c, double low) {
  const double line = lineOf(c);
  double m = 0;
  for (const double t : {low, line, line + 0.1}) m = max(m, maxHairAt(c, t));
  // a mask that covers the whole head is one more layer under the hat
  if (const PartDef* mask = c.wears("mask"); mask && mask->hat) m = max(m, 0.0062 * c.d.hs);
  return clamp(m + 0.003, 0.0045, 0.017);
}

double lineOf(Ctx& c) {
  const Opt<double> line = c.hatLine();
  return line ? *line : c.t.head.m("hatLine");
}

Mat4 bandFrame(Ctx& c, double t, double gap, const BandFrameOpts& opts) {
  const Ring r = c.t.head.ring(t);
  const double hs = c.d.hs;
  // the head outline is slightly squarer than an ellipse: +3% covers the corners
  const double rx = (r.r[0] + gap) * 1.03;
  const double rz = ((r.r[2] + r.r[3]) / 2 + gap) * 1.03;
  const double cz = r.c.z + (r.r[2] - r.r[3]) / 2;
  Mat4 m = Mat4().makeTranslation(0, r.c.y + opts.lift * hs, cz);
  if (opts.tilt != 0) m.multiply(Mat4().makeRotationX(opts.tilt * DEG));
  if (opts.roll != 0) m.multiply(Mat4().makeRotationZ(opts.roll * DEG));
  return m.multiply(Mat4().makeScale(rx, hs, rz));
}

void brim(Ctx& c, const Mat4& m, const BrimOpts& o) {
  const Skin& hd = c.rigid(Head);
  const double thick = o.thick;
  const int n = o.n;
  const double r0 = 0.985;
  List<V2> prof;
  for (int i = 0; i <= n; i++) {
    const double r = lerp(r0, o.r1, double(i) / n);
    prof.push_back({r, o.y(r) - thick});
  }
  prof.push_back({o.r1 + thick * 2.2, o.y(o.r1) - thick / 2});
  for (int i = n; i >= 0; i--) {
    const double r = lerp(r0, o.r1, double(i) / n);
    prof.push_back({r, o.y(r)});
  }
  lathe(c.m(o.channel), prof, m, hd, {.cols = o.cols, .warp = o.warp});
  if (!o.edge.empty()) {
    // a ribbon folded over the rim
    const double e = 0.0012;
    const double ri = o.r1 - 0.045;
    const double yi = o.y(ri);
    const double y1 = o.y(o.r1);
    lathe(c.m(o.edge), {{ri, yi - thick - e}, {o.r1, y1 - thick - e}, {o.r1 + thick * 2.2 + e * 3, y1 - thick / 2}, {o.r1, y1 + e}, {ri, yi + e}}, m, hd, {.cols = o.cols, .warp = o.warp});
  }
  if (!o.sweat.empty()) lathe(c.m(o.sweat), {{0.925, 0.03}, {0.925, o.y(r0) - thick * 0.5}, {1.0, o.y(r0) - thick - 0.0006}}, m, hd, {.cols = 28});
}

void dome(Ctx& c, const Str& channel, const Of<double(double theta)>& from, const Off& gap, const Fn<void(Vec3& p, double k, double theta, double t)>& warp, int cols, double rows) {
  c.loft(channel, "head", {.from = from, .to = 1, .rows = rows, .cols = cols, .offset = gap, .lipStart = 0.006, .warp = warp});
}

void hoop(Ctx& c, const Str& channel, double t0, double t1, const Over& off, double bulge, int cols, Opt<V2> theta) {
  c.loft(channel, "head", {
    .from = t0,
    .to = t1,
    .cols = cols,
    .steps = 4,
    .theta = theta,
    .offset = [=](double k, double th, double t) { return off(th, t) + bulge * sqrt(max(0, sin(PI * k))); },
  });
}

List<Vec3> meridian(Ctx& c, double theta, double t0, double t1, const Of<double(double t)>& off, int n) {
  List<Vec3> pts;
  for (int i = 0; i <= n; i++) {
    const double t = lerp(t0, t1, double(i) / n);
    Vec3 p, normal;
    c.t.head.surf(t, theta, p, normal);
    pts.push_back(p.addScaledVector(normal, off(t)));
  }
  return pts;
}

List<Vec3> overTop(Ctx& c, double tFront, double tBack, double off, int n) {
  List<Vec3> line = meridian(c, FRONT, tFront, 1, off, n >> 1);
  const List<Vec3> down = meridian(c, BACK, 1, tBack, off, n >> 1);
  line.insert(line.end(), down.begin() + 1, down.end());
  return line;
}

void hats::rivets(Ctx& c, const Str& channel, int n, const Fn<V2(int i)>& at, double off, double r) {
  const Skin& hd = c.rigid(Head);
  for (int i = 0; i < n; i++) {
    const auto [t, theta] = at(i);
    Vec3 p, normal;
    c.t.head.surf(t, theta, p, normal);
    ball(c.m(channel), stand(p.addScaledVector(normal, off), normal, {r, r * 0.7, r}), hd, {.rows = 3, .cols = 6});
  }
}

namespace {

/** How far out along the brim a point of it is, 0 at the head to 1 at `wide` past it (band units). */
double outward(const Vec3& p, double wide) { return clamp((hyp(p.x, p.z) - 1) / wide, 0, 1); }

void bring() {
  // ---- soft hats ---------------------------------------------------------------

  registerPart({
    .id = "cap",
    .slot = "hat",
    .filed = filed("modern wasteland"),
    .label = "Baseball cap",
    .channels = {
      {"main", {.label = "Crown", .color = "#27405e", .kind = "cloth"}},
      {"brim", {.label = "Peak", .color = "#1f334b", .kind = "cloth"}},
      {"band", {.label = "Sweatband", .color = "#1b1d22", .kind = "cloth"}},
      {"strap", {.label = "Strap", .color = "#1b1d22", .kind = "plastic"}},
      {"button", {.label = "Button & eyelets", .color = "#1f334b", .kind = "cloth"}},
    },
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double t0 = lineOf(c) - 0.04;
      const double GAP = gapOf(c, t0);
      // the stiffened front panels stand a little proud of the skull
      const auto off = [=](double t, double theta) { return GAP + 0.006 * hs * smoothstep(75, 15, fromFront(theta)) * pow(sin(PI * clamp((t - t0) / (1 - t0), 0, 1)), 0.7); };
      // the adjuster opening at the back
      const auto arch = [](double theta) {
        const double b = (180 - fromFront(theta)) / 24;
        return b < 1 ? 0.085 * pow(cos(b * 90 * DEG), 2) : 0;
      };
      dome(c, "main", [=](double th) { return t0 + arch(th); }, [=](double, double th, double t) { return off(t, th); }, {}, 44, 16);
      hoop(c, "strap", t0 + 0.004, t0 + 0.028, GAP - 0.002, 0.001, 8, V2{BACK - 27 * DEG, BACK + 27 * DEG});
      c.loft("band", "head", {.from = t0 + 0.001, .to = t0 + 0.05, .cols = 32, .steps = 2, .offset = GAP - 0.004});
      // six panels: raised seams from the button down to the edge, an eyelet in each
      for (int i = 0; i < 6; i++) {
        const double th = FRONT + i * 60 * DEG;
        sweep(c.m("main"), meridian(c, th, t0 + arch(th) + 0.004, 0.995, [&](double t) { return off(t, th) + 0.0004; }, 9), Girth(0.0011 * hs, 0.0028 * hs), hd, {.cols = 4, .up = th == FRONT || i == 3 ? Z : Y});
        const double e = th + 30 * DEG;
        const double t = lerp(t0, 1, 0.66);
        Vec3 p, n;
        c.t.head.surf(t, e, p, n);
        lathe(c.m("button"), {{0.45, 0}, {1, 0}, {0.85, 0.5}, {0.45, 0.35}}, stand(p.addScaledVector(n, off(t, e) - 0.0002), n, {0.0042 * hs, 0.002 * hs, 0.0042 * hs}), hd, {.cols = 8});
      }
      const Pt top = onHead(c, 1, 0, 0);
      ball(c.m("button"), stand(top.p + Vec3(0, GAP - 0.0005, 0), Y, {0.0095 * hs, 0.0045 * hs, 0.0095 * hs}), hd, {.rows = 5, .cols = 10});
      // the peak: an arc of stiff brim, curved down at the sides, fading out at the temples
      const double reach = 57 * DEG;
      const double thick = 0.0034;
      List<V2> prof;
      const auto yAt = [](double r) { return -0.006 - 0.032 * (r - 1); };
      for (int i = 0; i <= 5; i++) prof.push_back({lerp(0.97, 1.68, i / 5.0), yAt(lerp(0.97, 1.68, i / 5.0)) - thick});
      prof.push_back({1.692, yAt(1.68) - thick / 2});
      for (int i = 5; i >= 0; i--) prof.push_back({lerp(0.97, 1.68, i / 5.0), yAt(lerp(0.97, 1.68, i / 5.0))});
      lathe(c.m("brim"), prof, bandFrame(c, t0, GAP - 0.003, {.lift = 0.006}), hd, {
        .cols = 18,
        .arc = V2{FRONT - reach, FRONT + reach},
        .warp = [&](Vec3& p, double a) {
          const double r = hyp(p.x, p.z);
          const double shape = pow(max(0, cos(((a - FRONT) / reach) * 90 * DEG)), 0.5);
          const double rr = 0.97 + (r - 0.97) * shape;
          p.x = cos(a) * rr;
          p.z = sin(a) * rr;
          p.y -= 0.016 * p.x * p.x * clamp((rr - 0.97) / 0.4, 0, 1);
        },
      });
    },
  });

  registerPart({
    .id = "beanie",
    .slot = "hat",
    .filed = filed("modern scifi wasteland"),
    .label = "Beanie",
    .channels = {{"main", {.label = "Knit", .color = "#3d4347", .kind = "knit"}}, {"cuff", {.label = "Cuff", .color = "#353a3e", .kind = "knit"}}},
    .hat = HatDef{.line = 0.68, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const double line = lineOf(c);
      const double GAP = gapOf(c, line - 0.085);
      const double slack = 0.014 * hs;
      // the crown is gathered into darts at the top
      dome(c, "main", line - 0.06,
           [=](double, double th, double t) { return GAP + 0.001 - 0.0035 * hs * smoothstep(0.86, 1, t) * pow(abs(cos(th * 2)), 3); },
           [=](Vec3& p, double, double, double t) { p.y += slack * smoothstep(line + 0.06, 1, t); }, 36);
      // folded cuff, ribbed
      const int ribs = 40;
      c.loft("cuff", "head", {
        .from = line - 0.085,
        .to = line + 0.045,
        .cols = ribs * 2,
        .steps = 5,
        .offset = [=](double k, double th) { return GAP + 0.002 + 0.0055 * sqrt(max(0, sin(PI * k))) + 0.0009 * hs * cos(th * ribs) * (k > 0.01 && k < 0.99 ? 1 : 0); },
      });
    },
  });

  registerPart({
    .id = "beret",
    .slot = "hat",
    .filed = filed("machine europe | modern"),
    .label = "Beret",
    .channels = {{"main", {.label = "Wool felt", .color = "#5a1f28", .kind = "felt"}}, {"band", {.label = "Binding", .color = "#1c1a19", .kind = "leather"}}},
    .hat = HatDef{.line = 0.71, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const Mat4 m = bandFrame(c, lineOf(c) - 0.015, gapOf(c, lineOf(c) - 0.015), {.tilt = -3});
      // a soft disc pulled down over the character's right ear
      const auto slump = [](Vec3& p) {
        const double h = max(0, p.y - 0.012);
        const double r = hyp(p.x, p.z);
        p.x -= h * 2.6 + 0.1 * smoothstep(1.0, 1.3, r);
        p.z -= h * 0.9;
        if (p.x < 0) p.y -= 0.035 * smoothstep(0.9, 1.5, r) * min(1, -p.x);
      };
      lathe(c.m("main"), {{1.01, 0.014}, {1.16, 0.016}, {1.3, 0.03}, {1.36, 0.05}, {1.3, 0.07}, {1.08, 0.086}, {0.62, 0.096}, {0, 0.1}}, m, hd, {.cols = 32, .warp = slump});
      lathe(c.m("band"), {{0.925, 0.012}, {0.925, -0.001}, {1.0, -0.002}, {1.014, 0.001}, {1.016, 0.011}, {1.0, 0.016}}, m, hd, {.cols = 32});
      Vec3 tip(0, 0.1, 0);
      slump(tip);
      tip.applyMatrix4(m);
      sweep(c.m("main"), {tip + Vec3(0, -0.003 * hs, 0), tip + Vec3(-0.002 * hs, 0.008 * hs, 0)}, 0.0028 * hs, hd, {.cols = 6, .caps = true});
    },
  });

  // ---- brimmed hats ------------------------------------------------------------

  registerPart({
    .id = "tophat",
    .slot = "hat",
    .filed = filed("steam machine europe | modern"),
    .label = "Top hat",
    .channels = {{"main", {.label = "Silk plush", .color = "#17181c", .kind = "felt"}}, {"band", {.label = "Band & binding", .color = "#6b2a34", .kind = "cloth"}}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double GAP = gapOf(c, lineOf(c));
      const Mat4 m = bandFrame(c, lineOf(c), GAP, {.tilt = -4});
      const Skin& hd = c.rigid(Head);
      // the brim curls up at the sides and dips front and back
      brim(c, m, {.r1 = 1.42, .y = [] { return 0.004; }, .warp = [](Vec3& p, double a) { p.y += (0.03 * pow(cos(a), 2) - 0.008 * pow(sin(a), 2)) * pow(outward(p, 0.42), 1.6); }, .edge = "band"});
      const double H = 0.158;
      // waisted sides, flat top with a rolled edge
      lathe(c.m("main"), {{1.022, 0.004}, {1.0, 0.03}, {0.985, 0.075}, {1.0, 0.12}, {1.045, H - 0.004}, {1.04, H}, {0.98, H + 0.0025}, {0.5, H + 0.003}, {0, H + 0.003}}, m, hd, {.cols = 36});
      lathe(c.m("band"), {{1.024, 0.005}, {1.036, 0.007}, {1.016, 0.04}, {1.0, 0.041}}, m, hd, {.cols = 36});
    },
  });

  registerPart({
    .id = "bowler",
    .slot = "hat",
    .filed = filed("steam machine europe | modern scifi wasteland"),
    .label = "Bowler hat",
    .about = "A hard round-crowned felt hat with a narrow brim curled up at the sides and a ribbon with a flat bow: a clerk, a banker, a bailiff, a man from the city on a country road.",
    .walks = {"townsfolk", "gentry", "learned"},
    .channels = {{"main", {.label = "Felt", .color = "#1c1b1d", .kind = "felt"}}, {"band", {.label = "Ribbon & binding", .color = "#2e2a2c", .kind = "cloth"}}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double GAP = gapOf(c, lineOf(c)), hs = c.d.hs;
      const Mat4 m = bandFrame(c, lineOf(c), GAP, {.tilt = -4});
      const Skin& hd = c.rigid(Head);
      // a short brim rolled up hard at the sides; a knocked-about one has lost the roll on one of them
      brim(c, m, {
        .r1 = 1.3,
        .y = [] { return 0.004; },
        .warp = [&](Vec3& p, double a) {
          const double k = outward(p, 0.3), flat = c.ragged() && cos(a) > 0 ? 0.3 : 1;
          p.y += (0.024 * flat * pow(cos(a), 2) - 0.006 * pow(sin(a), 2)) * pow(k, 1.5);
        },
        .edge = "band",
      });
      // the crown: a bowl, round all over; a dent in it once it is torn
      lathe(c.m("main"), {{1.022, 0.004}, {1.03, 0.04}, {1.01, 0.074}, {0.93, 0.103}, {0.76, 0.124}, {0.5, 0.136}, {0.24, 0.141}, {0, 0.142}}, m, hd, {
        .cols = 36,
        .warp = [&](Vec3& p, double a) { if (c.torn()) p.y -= 0.02 * exp(-pow((a - 0.5) / 0.5, 2)) * smoothstep(0.07, 0.13, p.y); },
      });
      lathe(c.m("band"), {{1.024, 0.005}, {1.04, 0.007}, {1.044, 0.034}, {1.03, 0.036}}, m, hd, {.cols = 36});
      // the bow, flat on the wearer's left
      const auto at = [&](double r, double y, double z) -> Vec3 { return Vec3(r, y, z).applyMatrix4(m); };
      for (const double s : {-1, 1}) box(c.m("band"), Mat4().makeRotationX(s * 0.18).setPosition(at(1.052, 0.021, s * 0.13)), {0.004 * hs, 0.022 * hs, 0.026 * hs}, hd);
      box(c.m("band"), Mat4().setPosition(at(1.06, 0.021, 0)), {0.005 * hs, 0.026 * hs, 0.01 * hs}, hd);
    },
  });

  registerPart({
    .id = "cowboy",
    .slot = "hat",
    .filed = filed("steam machine frontier | modern wasteland"),
    .label = "Cowboy hat",
    .channels = {{"main", {.label = "Felt", .color = "#7a6048", .kind = "felt"}}, {"band", {.label = "Hat band", .color = "#2e211b", .kind = "leather"}}, {"buckle", {.label = "Buckle", .color = "#b9b4a8", .kind = "metal"}}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const double GAP = gapOf(c, lineOf(c));
      const Mat4 m = bandFrame(c, lineOf(c), GAP, {.tilt = -5});
      const Skin& hd = c.rigid(Head);
      brim(c, m, {
        .r1 = 1.9,
        .y = [] { return 0.002; },
        .n = 8,
        .warp = [](Vec3& p, double a) {
          const double r = hyp(p.x, p.z);
          const double k = clamp((r - 1) / 0.9, 0, 1);
          // sides roll up, front and back dip
          p.y += 0.085 * pow(abs(cos(a)), 1.5) * pow(k, 1.8) - 0.02 * pow(sin(a), 2) * k;
          const double rr = r * (1 - 0.13 * abs(cos(a)) * k);
          p.x = cos(a) * rr;
          p.z = sin(a) * rr * (1 + 0.1 * k);
        },
      });
      // cattleman crown: a crease down the middle and a dent either side
      const double H = 0.138;
      lathe(c.m("main"), {{1.025, 0.004}, {1.0, 0.045}, {0.965, 0.09}, {0.9, 0.122}, {0.78, H}, {0.62, H + 0.004}, {0.4, H}, {0.2, H - 0.004}, {0, H - 0.006}}, m, hd, {
        .cols = 40,
        .warp = [&](Vec3& p, double a) {
          const double k = clamp(p.y / H, 0, 1);
          const double front = smoothstep(-0.2, 1, sin(a));
          // taper towards the front, pinch above the brow
          p.x *= 1 - 0.2 * k * k * front;
          const double side = exp(-pow((abs(cos(a)) - 0.62) / 0.3, 2)) * smoothstep(0, 1, sin(a));
          const double pinch = 1 - 0.1 * side * sin(PI * clamp((p.y - 0.05) / 0.09, 0, 1));
          p.x *= pinch;
          p.z *= pinch;
          // the top slopes down to the back; a crease runs front to back, with a dent either side
          const double top = smoothstep(0.8, 1, k);
          p.y -= top * (0.02 * exp(-pow(p.x / 0.2, 2)) + 0.012 * smoothstep(0.3, -0.9, p.z) + 0.01 * exp(-pow((abs(p.x) - 0.45) / 0.16, 2)) * smoothstep(-0.3, 0.5, p.z));
        },
      });
      lathe(c.m("band"), {{1.028, 0.005}, {1.04, 0.007}, {1.028, 0.026}, {1.012, 0.027}}, m, hd, {.cols = 36});
      const Vec3 b = Vec3(-1.045, 0.016, 0.1).applyMatrix4(m);
      box(c.m("buckle"), Mat4().makeRotationY(-84 * DEG).setPosition(b), {0.02 * hs, 0.017 * hs, 0.004 * hs}, hd);
    },
  });

  registerPart({
    .id = "wizard",
    .slot = "hat",
    .filed = filed("medieval renaissance fantasy"),
    .label = "Wizard hat",
    .channels = {{"main", {.label = "Felt", .color = "#2c2a4a", .kind = "felt"}}, {"band", {.label = "Band", .color = "#3a2a20", .kind = "leather"}}, {"buckle", {.label = "Buckle", .color = "#b89a55", .kind = "metal"}}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const double GAP = gapOf(c, lineOf(c));
      const Mat4 m = bandFrame(c, lineOf(c), GAP, {.tilt = -6});
      const Skin& hd = c.rigid(Head);
      brim(c, m, {
        .r1 = 1.8,
        .y = [](double r) { return -0.014 * (r - 1); },
        .n = 7,
        .warp = [](Vec3& p, double a) {
          // a soft, uneven edge
          const double k = outward(p, 0.8);
          p.y += (0.014 * sin(a * 3 + 0.7) + 0.008 * sin(a * 5 + 2)) * k * k;
        },
      });
      const double H = 0.4;
      List<V2> cone;
      const int N = 16;
      for (int i = 0; i <= N; i++) {
        const double f = double(i) / N;
        cone.push_back({1.03 * pow(1 - f, 1.1), 0.003 + f * H});
      }
      cone[N][0] = 0;
      // the point slumps over backwards: bend the cone's axis more and more towards the tip
      const auto bend = [](double k) { return 1.9 * pow(smoothstep(0.3, 1, k), 1.5); };
      List<V2> axis{{0, 0}};
      for (int i = 1; i <= 40; i++) {
        const double b = bend((i - 0.5) / 40);
        axis.push_back({axis[i - 1][0] + (cos(b) * H) / 40, axis[i - 1][1] - (sin(b) * H) / 40});
      }
      const double rx = c.t.head.ring(lineOf(c)).r[0] + GAP;
      lathe(c.m("main"), cone, m, hd, {
        .cols = 28,
        .warp = [&](Vec3& p, double a) {
          const double k = clamp((p.y - 0.003) / H, 0, 1);
          const double r = hyp(p.x, p.z) * (1 + 0.06 * sin(a * 3 + k * 11) * sin(PI * k));
          const double b = bend(k);
          const auto [ay, az] = axis[static_cast<int>(round(k * 40))];
          // band units → head units for the part of the ring that leaves the horizontal
          const double zr = sin(a) * r;
          p.x = cos(a) * r;
          p.z = az / (rx / hs) + zr * cos(b);
          p.y = 0.003 + ay + zr * sin(b) * (rx / hs);
        },
      });
      lathe(c.m("band"), {{1.036, 0.004}, {1.048, 0.006}, {1.0, 0.04}, {0.975, 0.041}}, m, hd, {.cols = 28});
      const Vec3 b = Vec3(0, 0.022, 1.04).applyMatrix4(m);
      const Mat4 bm = Mat4().makeRotationX(-22 * DEG).setPosition(b);
      // an open square buckle
      for (const auto& [x, y, w, h] : {V4{0, 0.011, 0.028, 0.004}, V4{0, -0.011, 0.028, 0.004}, V4{0.012, 0, 0.004, 0.026}, V4{-0.012, 0, 0.004, 0.026}})
        box(c.m("buckle"), bm.clone().multiply(Mat4().makeTranslation(x * hs, y * hs, 0)), {w * hs, h * hs, 0.004 * hs}, hd);
    },
  });

  registerPart({
    .id = "straw",
    .slot = "hat",
    .filed = filed("ancient medieval-modern wasteland"),
    .label = "Straw hat",
    .channels = {{"main", {.label = "Straw", .color = "#d8bd7c", .kind = "straw"}}, {"band", {.label = "Ribbon", .color = "#2a2a30", .kind = "cloth"}}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const double GAP = gapOf(c, lineOf(c));
      const Mat4 m = bandFrame(c, lineOf(c), GAP, {.tilt = -3});
      const Skin& hd = c.rigid(Head);
      brim(c, m, {
        .r1 = 2.05,
        .y = [](double r) { return -0.028 * pow(max(0, r - 1), 1.5); },
        .n = 8,
        .warp = [](Vec3& p, double a) {
          const double k = outward(p, 1.05);
          p.y += 0.008 * sin(a * 2 + 0.6) * k * k + 0.012 * k * k * k;
        },
      });
      // pinched "panama" crown
      const double H = 0.118;
      lathe(c.m("main"), {{1.022, 0.002}, {1.01, 0.05}, {0.97, 0.09}, {0.86, 0.112}, {0.6, H}, {0.3, H - 0.002}, {0, H - 0.004}}, m, hd, {
        .cols = 36,
        .warp = [&](Vec3& p, double a, int i) {
          const double k = clamp(p.y / H, 0, 1);
          p.x *= 1 - 0.16 * k * k * smoothstep(-0.1, 1, sin(a));
          if (i >= 3) p.y -= 0.016 * pow(1 - min(1, abs(p.x) / 0.36), 2) * smoothstep(-0.9, 0.2, p.z) + 0.01 * smoothstep(0.4, -0.9, p.z);
        },
      });
      lathe(c.m("band"), {{1.026, 0.004}, {1.036, 0.005}, {1.03, 0.038}, {1.012, 0.039}}, m, hd, {.cols = 36});
      // flat bow on the left side
      const Vec3 b = Vec3(1.045, 0.021, -0.05).applyMatrix4(m);
      for (const double s : {1, -1}) ball(c.m("band"), Mat4().makeTranslation(b.x, b.y, b.z + s * 0.014 * hs).multiply(Mat4().makeRotationX(s * 0.2)).scale(Vec3(0.0035 * hs, 0.011 * hs, 0.015 * hs)), hd, {.rows = 5, .cols = 8});
      ball(c.m("band"), Mat4().makeScale(0.005 * hs, 0.014 * hs, 0.005 * hs).setPosition(b), hd, {.rows = 5, .cols = 8});
    },
  });

  // ---- helmets and regalia --------------------------------------------------------

  registerPart({
    .id = "campaignhat",
    .slot = "hat",
    .filed = filed("steam machine frontier europe | modern"),
    .label = "Campaign hat",
    .about = "A stiff felt hat with a dead flat brim and a tall crown pinched in four dents to a peak, a leather band round it with a buckle in front: a park ranger, a drill sergeant, a mounted constable, a scout leader.",
    .walks = {"guard", "traveller"},
    .channels = {{"main", {.label = "Felt", .color = "#8a7350", .kind = "felt"}}, {"band", {.label = "Hat band", .color = "#3b2a1e", .kind = "leather"}}, {"buckle", {.label = "Buckle", .color = "#c2a04a", .kind = "metal"}}},
    .hat = HatDef{.hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs, GAP = gapOf(c, lineOf(c));
      const Mat4 m = bandFrame(c, lineOf(c), GAP, {.tilt = -3});
      const Skin& hd = c.rigid(Head);
      // (an old one has lost its stiffening: the brim waves)
      BrimOpts flat{.r1 = 1.82, .y = [] { return 0.001; }};
      if (c.ragged()) flat.warp = [](Vec3& p, double a) { p.y += 0.016 * sin(a * 3 + 1) * pow(outward(p, 0.8), 2); };
      brim(c, m, flat);
      // the crown: four dents between front, back and sides, deeper the higher, the top a small peak
      const double H = 0.165;
      lathe(c.m("main"), {{1.02, 0.002}, {1.0, 0.04}, {0.9, 0.085}, {0.66, 0.122}, {0.36, 0.148}, {0.12, H - 0.004}, {0, H}}, m, hd, {
        .cols = 40,
        .warp = [&](Vec3& p, double a) {
          const double k = smoothstep(0.035, 0.125, p.y) * (1 - smoothstep(0.15, H, p.y)), dent = pow(abs(sin(2 * a)), 2.2);
          p.x *= 1 - 0.36 * k * dent;
          p.z *= 1 - 0.36 * k * dent;
        },
      });
      lathe(c.m("band"), {{1.024, 0.004}, {1.032, 0.006}, {1.028, 0.026}, {1.014, 0.028}}, m, hd, {.cols = 36});
      const Vec3 b = Vec3(0, 0.016, 1.036).applyMatrix4(m);
      if (!c.torn()) box(c.m("buckle"), Mat4().makeTranslation(b), {0.016 * hs, 0.013 * hs, 0.004 * hs}, hd);
    },
  });

  registerPart({
    .id = "flyingcap",
    .slot = "hat",
    .filed = filed("machine modern wasteland"),
    .label = "Flying helmet",
    .about = "A leather flying helmet: close over the skull in four panels with a seam down the middle, flaps down over the ears, and a strap under the chin with a buckle at one cheek. An aviator in an open cockpit, a racing driver, a motorcycle despatch rider.",
    .walks = {"traveller", "guard"},
    .channels = {{"main", {.label = "Leather", .color = "#6a4a30", .kind = "leather"}}, {"band", {.label = "Strap & lining", .color = "#3a2a1e", .kind = "leather"}}, {"buckle", {.label = "Buckle", .color = "#b9b4a8", .kind = "metal"}}},
    .hat = HatDef{.hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double t0 = lineOf(c) - 0.035, GAP = gapOf(c, t0);
      const Mat4 m = bandFrame(c, t0, GAP, {.tilt = -10});
      dome(c, "main", t0, GAP + 0.003 * hs, {}, 36, 14);
      // the seam over the top, from brow to nape
      const auto P = [&](double x, double y, double z) -> Vec3 { return Vec3(x, y, z).applyMatrix4(m); };
      lathe(c.m("band"), {{1.012, -0.004}, {1.022, 0}, {1.02, 0.012}, {1.008, 0.014}}, m, hd, {.cols = 36});
      // down over the nape between the flaps, close to the skull, and nothing of it in front of the ears
      const auto nape = [](Vec3& p) {
        const double r = hyp(p.x, p.z), k = smoothstep(-0.5, 0.0, p.z / r);
        p.y = lerp(p.y, 0.004, k);
      };
      lathe(c.m("main"), {{0.9, -0.1}, {0.93, -0.092}, {1.0, -0.05}, {1.016, 0.006}}, m, hd, {.cols = 36, .warp = nape});
      // the flaps: down over each ear to the jaw, lower behind than before
      for (const double s : {1, -1}) {
        const Mat4 turned = Mat4().makeBasis(Vec3(s, 0, 0), Vec3(0, 1, 0), Vec3(0, 0, s));
        ball(c.m("main"), turned.clone().setPosition(P(s * 1.0, -0.05, -0.12)).scale(Vec3(0.012 * hs, 0.068 * hs, 0.058 * hs)), hd, {.rows = 6, .cols = 10});
        ball(c.m("band"), turned.clone().setPosition(P(s * 1.06, -0.045, -0.1)).scale(Vec3(0.006 * hs, 0.02 * hs, 0.02 * hs)), hd, {.rows = 4, .cols = 8});
      }
      if (c.torn()) return;
      // the strap from flap to flap under the chin (undone and hanging on a ragged one)
      if (c.ragged()) {
        for (const double s : {1, -1}) sweep(c.m("band"), {P(s * 1.0, -0.1, -0.06), P(s * 1.02, -0.16, 0.0), P(s * 1.0, -0.2, 0.06)}, Girth(0.007 * hs, 0.0016 * hs), hd, {.cols = 4});
        return;
      }
      // (it lies on the jaw, whatever its shape, and crosses under the chin)
      const auto jaw = [&](double t, double th) -> Vec3 { Pt o = onHead(c, t, th, 0); return o.p.addScaledVector(o.n, 0.0026 * hs); };
      const auto side = [&](double s) {
        const auto th = [&](double deg) { return FRONT - s * deg * DEG; };
        return List<Vec3>{P(s * 1.0, -0.09, -0.06), jaw(0.24, th(72)), jaw(0.12, th(54)), jaw(0.05, th(30))};
      };
      List<Vec3> strap = side(1);
      strap.push_back(jaw(0.03, FRONT));
      const List<Vec3> up = side(-1);
      strap.insert(strap.end(), up.rbegin(), up.rend());
      sweep(c.m("band"), strap, Girth(0.0016 * hs, 0.007 * hs), hd, {.cols = 6, .up = Vec3(0, 1, 0)});
      Pt b = onHead(c, 0.15, FRONT - 60 * DEG, 0);
      box(c.m("buckle"), stand(b.p.addScaledVector(b.n, 0.004 * hs), b.n, {1, 1, 1}), {0.012 * hs, 0.004 * hs, 0.012 * hs}, hd);
    },
  });

  registerPart({
    .id = "crown",
    .slot = "hat",
    .filed = filed("ancient medieval-sail"),
    .label = "Crown",
    .channels = {
      {"main", {.label = "Gold", .color = "#c9a544", .kind = "metal"}},
      {"gem", {.label = "Jewels", .color = "#8a1c2a", .kind = "glass"}},
      {"lining", {.label = "Velvet", .color = "#5a1730", .kind = "felt"}},
    },
    .hat = HatDef{.hair = "keep"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const double t0 = c.t.head.m("hatLine") + 0.04;
      const double hair = maxHairAt(c, t0);
      const double gap = max(0.005, hair + 0.003);
      const Mat4 m = bandFrame(c, t0, gap, {.tilt = -4});
      const Skin& hd = c.rigid(Head);
      const int points = 8;
      const auto peak = [&](double a) {
        const double f = mod(((a - FRONT) / TAU) * points + 100.5, 1);
        return 1 - abs(f * 2 - 1);  // 1 at each point, front centred
      };
      // circlet with two beaded rims; the upper edge rises into fleurons
      lathe(c.m("main"), {{1.0, 0}, {1.022, -0.001}, {1.034, 0.006}, {1.022, 0.012}, {1.022, 0.034}, {1.034, 0.04}, {1.024, 0.046}, {1.04, 0.07}, {1.026, 0.07}, {1.0, 0.046}}, m, hd, {
        .cols = points * 8,
        .warp = [&](Vec3& p, double a, int i) {
          if (i != 7 && i != 8) return;
          const double k = peak(a);
          p.y += 0.05 * pow(k, 1.6) - 0.012 * (1 - k);
        },
      });
      for (int i = 0; i < points; i++) {
        const double a = FRONT + (double(i) / points) * TAU;
        const Vec3 dir(cos(a), 0, sin(a));
        const auto at = [&](double r, double y) -> Vec3 { return Vec3(cos(a) * r, y, sin(a) * r).applyMatrix4(m); };
        ball(c.m("main"), Mat4().makeScale(0.0065 * hs, 0.0065 * hs, 0.0065 * hs).setPosition(at(1.036, 0.128)), hd, {.rows = 5, .cols = 8});
        // jewels in raised collets, alternating size
        const bool big = i % 2 == 0;
        const double r = (big ? 0.0085 : 0.0055) * hs;
        const Vec3 g = at(1.026, 0.023);
        lathe(c.m("main"), {{1.25, 0}, {1.3, 0.5}, {1.0, 0.8}}, stand(g, dir, {r, 0.004 * hs, r * (big ? 1.25 : 1)}, Y), hd, {.cols = 8});
        ball(c.m("gem"), stand(g, dir, {r, 0.0065 * hs, r * (big ? 1.25 : 1)}, Y), hd, {.rows = 5, .cols = 8});
      }
      // velvet cap inside, when there is no big hair to sit on
      if (hair < 0.014) lathe(c.m("lining"), {{1.0, 0.03}, {0.985, 0.075}, {0.8, 0.108}, {0.4, 0.122}, {0, 0.125}}, m, hd, {.cols = 24});
    },
  });

  registerPart({
    .id = "knight",
    .slot = "hat",
    .filed = filed("medieval renaissance europe"),
    .label = "Knight helm",
    .tags = {"closed"},
    .channels = {{"main", {.label = "Steel", .color = "#9aa1aa", .kind = "metal"}}, {"trim", {.label = "Brass trim", .color = "#a8873f", .kind = "metal"}}, {"plume", {.label = "Plume", .color = "#8e1f28", .kind = "fur"}}},
    .hat = HatDef{.hair = "hide", .hidesEars = true},
    .build = [](Ctx& c) {
      const auto& d = c.d;
      const double hs = d.hs;
      const Tube& head = c.t.head;
      const Skin& hd = c.rigid(Head);
      const double gap = 0.012;
      const double brow = head.m("brow") + 0.055;
      const double cheek = head.m("eyes") + 0.05;
      // open-faced (barbute): the bowl dips to cheek plates either side of the face
      const anim::Curve edge = anim::curve({{0, brow}, {27, brow - 0.005}, {40, cheek}, {180, cheek}});
      c.loft("main", "head", {.from = [=](double th) { return edge(fromFront(th)); }, .to = 1, .rows = 15, .cols = 36, .offset = gap, .lipStart = 0.006});
      const double bottom = max(d.chinY + 0.002 * hs, d.shoulderY + 0.074);
      curtain(c, "main", {
        .a0 = 37,
        .top = cheek + 0.04,
        .bottom = [&](double a) { return bottom + 0.02 * hs * smoothstep(64, 37, a) + 0.012 * hs * smoothstep(120, 180, a); },
        .gap = (gap + 0.0012) / hs,
        .thick = 0.006,
        .hang = cheek,
        .rows = 5,
        .cols = 32,
        .rigid = true,
      });
      // riveted brow band, and a nasal bar
      const auto bt0 = [=](double th) { return edge(fromFront(th)) - 0.008; };
      c.loft("trim", "head", {.from = bt0, .to = [=](double th) { return bt0(th) + 0.05; }, .cols = 40, .steps = 3, .offset = [=](double k) { return gap + 0.0015 + 0.0025 * sqrt(max(0, sin(PI * k))); }});
      hats::rivets(c, "main", 16, [&](int i) -> V2 {
        const double th = FRONT + ((i + 0.5) / 16) * TAU;
        return {bt0(th) + 0.025, th};
      }, gap + 0.004, 0.0038 * hs);
      List<Vec3> nose;
      const double tn = head.m("nose");
      for (int i = 0; i <= 5; i++) {
        const double t = lerp(brow + 0.02, tn + 0.015, i / 5.0);
        nose.push_back(onHead(c, t, FRONT, max(gap + 0.001, noseAt(c, head.sOf(t)) + 0.004) / hs).p);
      }
      sweep(c.m("trim"), nose, [&](double f) { return Girth(0.0095 * hs * (1 - 0.3 * f), 0.003 * hs); }, hd, {.cols = 8, .caps = true, .up = X});
      // medial ridge
      sweep(c.m("main"), overTop(c, brow + 0.04, cheek + 0.06, gap + 0.0005), Girth(0.0035 * hs, 0.0032 * hs), hd, {.cols = 6, .up = X});
      // plume holder and a horsehair crest falling down the back
      const Pt base = onHead(c, 1, 0, gap / hs);
      lathe(c.m("trim"), {{1, 0}, {0.75, 0.6}, {0.5, 1}}, stand(base.p, Vec3(0, 1, -0.3), {0.009 * hs, 0.02 * hs, 0.009 * hs}), hd, {.cols = 8});
      List<Vec3> pl;
      const int N = 12;
      for (int i = 0; i <= N; i++) {
        const double f = double(i) / N;
        pl.push_back(Vec3(0, base.p.y + (0.018 + 0.085 * sin(f * 1.9) - 0.2 * f * f) * hs, base.p.z - (0.006 + 0.19 * pow(f, 0.85)) * hs));
      }
      sweep(c.m("plume"), pl, [&](double f) { return Girth((0.008 + 0.03 * pow(sin(PI * min(1, f * 1.25 + 0.05)), 0.7)) * hs, (0.008 + 0.022 * pow(sin(PI * min(1, f * 1.2 + 0.05)), 0.7)) * hs); }, hd, {.cols = 10, .caps = true, .up = X});
    },
  });

  registerPart({
    .id = "viking",
    .slot = "hat",
    .filed = filed("medieval norse"),
    .label = "Viking helmet",
    .channels = {{"main", {.label = "Iron", .color = "#7d848b", .kind = "metal"}}, {"trim", {.label = "Bands", .color = "#8e7a4d", .kind = "metal"}}, {"horn", {.label = "Horns", .color = "#d8cdb4", .kind = "plastic"}}},
    .hat = HatDef{.line = 0.7, .hair = "tuck"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double line = lineOf(c);
      const double g = gapOf(c, line - 0.055) + 0.001;
      dome(c, "main", line - 0.04, g, {}, 36);
      // riveted rim and bands crossing over the crown
      hoop(c, "trim", line - 0.055, line + 0.03, g + 0.001, 0.0025, 36);
      hats::rivets(c, "main", 14, [&](int i) -> V2 { return {line - 0.012, FRONT + ((i + 0.5) / 14) * TAU}; }, g + 0.0035, 0.0036 * hs);
      sweep(c.m("trim"), overTop(c, line + 0.02, line + 0.02, g + 0.001), Girth(0.011 * hs, 0.003 * hs), hd, {.cols = 8, .up = X});
      List<Vec3> across = meridian(c, 0, line + 0.02, 1, g + 0.001, 8);
      const List<Vec3> down = meridian(c, 180 * DEG, 1, line + 0.02, g + 0.001, 8);
      across.insert(across.end(), down.begin() + 1, down.end());
      sweep(c.m("trim"), across, Girth(0.011 * hs, 0.003 * hs), hd, {.cols = 8, .up = Z});
      // nasal
      const double tn = c.t.head.m("nose");
      List<Vec3> nose;
      for (int i = 0; i <= 4; i++) {
        const double t = lerp(line - 0.03, tn + 0.03, i / 4.0);
        nose.push_back(onHead(c, t, FRONT, max(g + 0.001, noseAt(c, c.t.head.sOf(t)) + 0.004) / hs).p);
      }
      sweep(c.m("trim"), nose, [&](double f) { return Girth(0.009 * hs * (1 - 0.35 * f), 0.003 * hs); }, hd, {.cols = 8, .caps = true, .up = X});
      // horns in riveted sockets
      for (const double sgn : {1, -1}) {
        const Pt root = onHead(c, line + 0.07, sgn > 0 ? 0 : 180 * DEG, g / hs);
        List<Vec3> pts;
        for (const auto& [x, y] : {V2{-0.006, -0.002}, V2{0.022, 0.006}, V2{0.05, 0.024}, V2{0.07, 0.052}, V2{0.079, 0.086}, V2{0.075, 0.12}, V2{0.066, 0.142}})
          pts.push_back(Vec3(root.p.x + sgn * x * hs, root.p.y + y * hs, root.p.z - 0.3 * y * y * hs));
        sweep(c.m("horn"), pts, [&](double f) { return 0.02 * hs * (1 - 0.94 * pow(f, 1.25)) * (1 + 0.035 * cos(f * 60)); }, hd, {.cols = 10, .caps = true, .up = Z});
        lathe(c.m("trim"), {{1.25, 0}, {1.3, 0.3}, {1.08, 1}, {0.9, 1}}, stand(root.p.clone().addScaledVector(root.n, -0.002), Vec3(sgn, 0.3, 0), {0.02 * hs, 0.012 * hs, 0.02 * hs}), hd, {.cols = 12});
      }
    },
  });

  // ---- things that sit on the hair -----------------------------------------------

  registerPart({
    .id = "headband",
    .slot = "hat",
    .filed = filed("modern wasteland | medieval-machine americas"),
    .label = "Headband",
    .channels = {{"main", {.label = "Cloth", .color = "#8e1f28", .kind = "cloth"}}},
    .hat = HatDef{.hair = "keep", .band = V2{-0.045, 0.025}},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double t0 = c.t.head.m("hatLine") - 0.045;
      const auto over = [&c](double th, double t) { return hairOffsetAt(c, t, th) + 0.0015; };
      hoop(c, "main", t0, t0 + 0.07, over, 0.002, 36);
      // knot and two tails at the back
      const double tk = t0 + 0.035;
      const Pt knot = onHead(c, tk, BACK, 0);
      const Vec3 kp = knot.p.clone().addScaledVector(knot.n, over(BACK, tk) + 0.004 * hs);
      ball(c.m("main"), stand(kp, knot.n, {0.011 * hs, 0.009 * hs, 0.012 * hs}), hd, {.rows = 6, .cols = 10});
      for (const double sgn : {1, -1}) {
        List<Vec3> pts{kp};
        for (const double f : {0.15, 0.4, 0.7, 1.0}) pts.push_back(kp + Vec3(sgn * (0.006 + 0.022 * f) * hs, -(0.012 + 0.1 * f) * f * hs, -(0.003 + 0.012 * f) * hs));
        sweep(c.m("main"), pts, [&](double f) { return Girth(0.0016 * hs, (0.005 + 0.007 * f) * hs); }, hd, {.cols = 6, .caps = true, .up = Z});
      }
    },
  });

  registerPart({
    .id = "party",
    .slot = "hat",
    .filed = filed("modern"),
    .label = "Party hat",
    .channels = {{"main", {.label = "Cone", .color = "#2f7fa8", .kind = "plastic"}}, {"trim", {.label = "Foil trim", .color = "#c9a544", .kind = "metal"}}, {"strap", {.label = "Elastic", .color = "#e8e6e0", .kind = "rubber"}}},
    .hat = HatDef{.hair = "keep"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Tube& head = c.t.head;
      const Skin& hd = c.rigid(Head);
      // perched on top, tipped slightly to one side
      const double th = 40 * DEG;
      const double t = 0.94;
      const Pt at = onHead(c, t, th, 0);
      const Vec3 base = at.p.clone().addScaledVector(at.n, max(0, hairOffsetAt(c, t, th) - 0.014 * hs));
      const Vec3 up = (at.n + Vec3(0, 0.7, 0)).normalize();
      const double r = 0.046 * hs;
      const double h = 0.14 * hs;
      const Mat4 m = stand(base, up, {r, h, r});
      lathe(c.m("main"), {{1, 0}, {0.5, 0.5}, {0.03, 0.97}, {0, 1}}, m, hd, {.cols = 24});
      // foil fringe round the base and a tassel on the tip
      lathe(c.m("trim"), {{1.0, -0.015}, {1.1, 0.0}, {1.07, 0.05}, {0.95, 0.052}}, m, hd, {.cols = 24, .warp = [](Vec3& p, double a) { p.y += 0.012 * cos(a * 12); }});
      lathe(c.m("trim"), {{0, 0.95}, {0.16, 1.0}, {0.22, 1.06}, {0.1, 1.1}, {0, 1.1}}, m, hd, {.cols = 10, .warp = [](Vec3& p, double a) { p.y += 0.012 * cos(a * 5); }});
      // elastic under the chin
      const double tc = head.m("chin") + 0.035;
      const auto side = [&](double theta) {
        List<Vec3> line = meridian(c, theta, 0.9, tc, 0.0012, 14);
        for (int i = 0; i <= 14; i++) {
          const double tt = lerp(0.9, tc, i / 14.0);
          Vec3 p, n;
          head.surf(tt, theta, p, n);
          line[i].addScaledVector(n, hairOffsetAt(c, tt, theta));
        }
        return line;
      };
      List<Vec3> path = side(24 * DEG);
      const List<Vec3> back = side(156 * DEG);
      path.insert(path.end(), back.rbegin(), back.rend());
      sweep(c.m("strap"), path, 0.001 * hs, hd, {.cols = 4});
    },
  });

  registerPart({
    .id = "catears",
    .slot = "hat",
    .filed = filed("modern"),
    .label = "Cat ears",
    .channels = {{"main", {.label = "Fur", .color = "#1f1f24", .kind = "fur"}}, {"inner", {.label = "Inner ear", .color = "#c98b96", .kind = "cloth"}}, {"band", {.label = "Headband", .color = "#141416", .kind = "plastic"}}},
    .hat = HatDef{.hair = "keep"},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Tube& head = c.t.head;
      const Skin& hd = c.rigid(Head);
      // a slim hoop over the top of the head, ending behind the ears
      const double t0 = head.m("ears") + 0.08;
      List<Vec3> pts;
      for (int i = 0; i <= 18; i++) {
        const double s = i / 18.0;
        const double t = s < 0.5 ? lerp(t0, 1, s * 2) : lerp(1, t0, s * 2 - 1);
        const double th = s < 0.5 ? 0 : 180 * DEG;
        Pt o = onHead(c, t, th, 0);
        pts.push_back(o.p.addScaledVector(o.n, hairOffsetAt(c, t, th) + 0.002 * hs));
      }
      sweep(c.m("band"), pts, Girth(0.0055 * hs, 0.0022 * hs), hd, {.cols = 6, .caps = true, .up = Z});
      for (const double sgn : {1, -1}) {
        const double th = sgn > 0 ? 0 : 180 * DEG;
        const double t = 0.875;
        const Pt o = onHead(c, t, th, 0);
        const Vec3 base = o.p.clone().addScaledVector(o.n, hairOffsetAt(c, t, th) - 0.002 * hs);
        const Vec3 up = (o.n + Vec3(0, 0.9, 0)).normalize();
        // a cupped triangle: fur shell, lining set into the front
        lathe(c.m("main"), {{1, 0}, {0.94, 0.2}, {0.68, 0.58}, {0.3, 0.9}, {0.08, 1}, {0, 1.01}}, stand(base, up, {0.03 * hs, 0.062 * hs, 0.014 * hs}), hd, {.cols = 14, .warp = [](Vec3& p) { p.z += p.z > 0 ? -0.55 * p.z : 0; }});
        lathe(c.m("inner"), {{0.8, 0.06}, {0.74, 0.22}, {0.5, 0.56}, {0.2, 0.84}, {0, 0.9}}, stand(base + Vec3(0, 0, 0.0035 * hs), up, {0.03 * hs, 0.062 * hs, 0.006 * hs}), hd, {.cols = 12, .arc = V2{0, PI}});
      }
    },
  });

  registerPart({
    .id = "goggles",
    .slot = "hat",
    .filed = filed("steam machine scifi wasteland"),
    .label = "Goggles, pushed up",
    .channels = {
      {"main", {.label = "Frames", .color = "#8c8f94", .kind = "metal"}},
      {"lens", {.label = "Lenses", .color = "#c9772a", .kind = "glass", .opacity = 0.62}},
      {"pad", {.label = "Padding", .color = "#3a2a20", .kind = "leather"}},
      {"strap", {.label = "Strap", .color = "#2a2a2e", .kind = "cloth"}},
    },
    .hat = HatDef{.hair = "keep", .band = V2{-0.062, 0.002}},
    .build = [](Ctx& c) {
      const double hs = c.d.hs;
      const Skin& hd = c.rigid(Head);
      const double tk = c.t.head.m("hatLine") - 0.03;
      const auto over = [&c](double th, double t) { return hairOffsetAt(c, t, th) + 0.0015; };
      hoop(c, "strap", tk - 0.032, tk + 0.032, over, 0.002, 36);
      const double R = 0.0215;
      List<Vec3> rims;
      for (const double sgn : {1, -1}) {
        const double th = FRONT - sgn * 0.37;
        const Pt a = onHead(c, tk, th, 0);
        const Vec3 p = a.p.clone().addScaledVector(a.n, over(th, tk) + 0.003 * hs);
        const Mat4 m = stand(p, a.n, {hs, hs, hs}, Y);
        // a padded cup against the head, a threaded rim, and the lens set into it
        lathe(c.m("pad"), {{R * 1.0, -0.004}, {R * 1.22, -0.002}, {R * 1.26, 0.003}, {R * 1.14, 0.008}}, m, hd, {.cols = 18});
        lathe(c.m("main"), {{R * 1.12, 0.006}, {R * 1.12, 0.018}, {R * 1.04, 0.0215}, {R * 0.9, 0.0215}, {R * 0.88, 0.017}}, m, hd, {.cols = 18});
        ball(c.m("lens"), stand(p.clone().addScaledVector(a.n, 0.0165 * hs), a.n, {R * 0.9 * hs, 0.0035 * hs, R * 0.9 * hs}, Y), hd, {.rows = 5, .cols = 14});
        const Pt inner = onHead(c, tk, FRONT - sgn * 0.13, 0);
        rims.push_back(inner.p.clone().addScaledVector(inner.n, over(FRONT, tk) + 0.014 * hs));
      }
      const Pt mid = onHead(c, tk, FRONT, 0);
      sweep(c.m("main"), {rims[0], mid.p.clone().addScaledVector(mid.n, over(FRONT, tk) + 0.017 * hs), rims[1]}, 0.0035 * hs, hd, {.cols = 6});
    },
  });
}

}  // namespace

}  // namespace fx::parts

namespace fx { void bring_parts_hats() { parts::bring(); } }
