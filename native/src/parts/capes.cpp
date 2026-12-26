#include "capes.h"

#include "../core/math.h"
#include "../core/prims.h"
#include "folds.h"
#include "worlds.h"

namespace fx::parts {

double topGap(Ctx& c) { return c.wears("top") ? topLayer(c) : 0.004; }

Vec3& ShoulderClear::operator()(Vec3& p, double extra) const {
  const double sx = p.x < 0 ? -shX : shX;
  const double dx = p.x - sx;
  const double dy = p.y - shoulderY;
  const double dist = hyp(dx, dy, p.z);
  const double R = ballR + extra;
  if (dist < R && dist > 1e-5) p.set(sx + (dx * R) / dist, shoulderY + (dy * R) / dist, (p.z * R) / dist);
  return p;
}

ShoulderClear shoulderClear(Ctx& c, double gap) {
  const Tube& arm = c.t.armL;
  Vec3 p, n;
  arm.surf(arm.m("shoulder"), 90 * DEG, p, n);
  return {c.d.shX, c.d.shoulderY, max(0.05, p.y - c.d.shoulderY) + gap};
}

Fn<double(double y)> backLine(Ctx& c) {
  const Tube& torso = c.t.torso;
  const auto& d = c.d;
  const double y0 = d.shoulderY + 0.02;
  const double y1 = d.hipY - 0.09;
  const int N = 24;
  Doubles env;
  List<int> at;
  for (int i = 0; i <= N; i++) {
    const double y = lerp(y0, y1, double(i) / N);
    // a little extra room for whatever is worn on the seat
    env.push_back(-torso.pos(torso.tOf(y), BACK).z + (y < d.hipY + 0.1 ? 0.008 : 0));
    // the corners of the taut line so far: one that lies inside the line past it is not touched
    while (at.size() > 1) {
      const int h = at[at.size() - 2], k = at.back();
      if ((env[k] - env[h]) * (i - h) > (env[i] - env[h]) * (k - h)) break;
      at.pop_back();
    }
    at.push_back(i);
  }
  for (size_t j = 1; j < at.size(); j++) {
    const int h = at[j - 1], k = at[j];
    const double a = env[h], b = max(a, env[k]);
    for (int i = h + 1; i <= k; i++) env[i] = lerp(a, b, double(i - h) / (k - h));
  }
  return [=](double y) {
    const double f = clamp((y0 - y) / (y0 - y1), 0, 1) * N;
    const int i = static_cast<int>(min(N - 1, floor(f)));
    return lerp(env[i], env[i + 1], f - i);
  };
}

Fn<Skin(double y)> capeSkin(Ctx& c) {
  const double y1 = c.J(Cape1).y;
  const double y2 = c.J(Cape2).y;
  const double y3 = c.J(Cape3).y;
  const double y4 = c.J(Cape4).y;
  const double b = 0.1;
  return [=](double y) {
    const double w1 = smoothstep(y1 + 0.02, y1 - 0.1, y);
    const double w2 = smoothstep(y2 + b, y2 - b, y);
    const double w3 = smoothstep(y3 + b, y3 - b, y);
    const double w4 = smoothstep(y4 + b, y4 - b, y);
    return skin({{Chest, 1 - w1}, {Cape1, w1 * (1 - w2)}, {Cape2, w1 * w2 * (1 - w3)}, {Cape3, w1 * w2 * w3 * (1 - w4)}, {Cape4, w1 * w2 * w3 * w4}});
  };
}

Cloak cloak(Ctx& c, const Str& main, const Str& lining, const CloakSpec& s) {
  const Tube& torso = c.t.torso;
  const auto& d = c.d;
  const double gap = topGap(c) + 0.011 + s.over;
  const auto back = backLine(c);
  const auto skinOf = capeSkin(c);

  const ShoulderClear clear = shoulderClear(c, gap);
  const auto yoke = [=, &torso](double t, double theta, double extra) {
    Vec3 p, n;
    torso.surf(t, theta, p, n);
    return clear(p.addScaledVector(n, gap + extra), extra);
  };
  // the yoke reaches lower on the chest and the back than over the shoulders
  const auto edge = [&torso, &d](double theta) {
    const double side = abs(cos(theta));
    const double front = near(theta, FRONT, 0.9);
    return torso.tOf(d.shoulderY + 0.014 + 0.034 * smoothstep(0.35, 1, side) - 0.024 * front);
  };
  const double tNeck = torso.m("neckBase", 0.012);
  if (!s.noYoke) {
    c.loft(main, "torso", {
      .from = edge,
      .to = tNeck,
      .cols = 30,
      .steps = 6,
      .lipStart = 0.007,
      .lipEnd = 0.006,
      // lies flat on the shoulders, stands a little off the neck
      .warp = [=](Vec3& p, double k, double th, double t) { p = yoke(t, th, -0.004 * k); },
      .tear = false,
    });
  }

  // depth of the clothed back at one spot, so the cloth lies on the shoulder blades
  const auto bodyZ = [&torso, gap](double x, double y) {
    const double t = torso.tOf(y);
    const double ax = abs(x);
    double lo = 0;
    double hi = PI / 2;
    Vec3 p, n;
    for (int i = 0; i < 9; i++) {
      const double mid = (lo + hi) / 2;
      torso.surf(t, BACK + mid, p, n);
      if (p.x + n.x * gap < ax) lo = mid;
      else hi = mid;
    }
    torso.surf(t, BACK + (lo + hi) / 2, p, n);
    return p.z + n.z * gap;
  };
  // a skirt or coat tail underneath pushes the cloth out
  const PartDef* bottom = c.wears("bottom");
  const double flare = c.has("top", "skirted") || (bottom && bottom->id.find("skirt") != Str::npos) ? 0.1 : 0;
  const double phi = 74 * DEG;
  const auto top = [=](double a) { return yoke(edge(BACK + a * phi), BACK + a * phi, 0.001); };
  const double topW = top(1).x;
  const double hemW = max(s.hemW, topW + 0.02);
  const double yMid = top(0).y;
  const double lenFull = yMid - s.hemY;
  // worn cloaks fray upward from the hem: every column simply hangs shorter, so linings and fold lines follow
  const HemRag* rag = c.tears.hemRag(main, s.cols, 1);
  const double ragK = rag ? min(0.5, (rag->depth * 1.5) / lenFull) : 0;
  // (in the faceted look folds are in the tones, as a skirt's are, and the lining hangs further in: each of the two is cut for itself)
  const double folds = s.folds, thick = c.facet ? 0.018 : 0.007;
  const folds::Folds* const hung = c.facet ? &folds::folds(int(2 * folds + 1), false) : nullptr;
  const auto point = [=, &d](double a, double v, double set) -> Vec3 {
    const Vec3 from = top(a);
    const double len = (from.y - s.hemY) * (s.hemFn ? s.hemFn(a) : 1) * (rag ? 1 - ragK * rag->rag((a + 1) * PI) : 1);
    const double drop = len * v;
    const double y = from.y - drop;
    const double f = clamp(drop / lenFull, 0, 1), inset = set > 0.007 ? lerp(0.007, set, smoothstep(0, 0.15, drop)) : set;
    // gathered at the yoke, the folds open out and deepen towards the hem
    const double ph = a * PI * folds + 0.5 * sin(a * 5.3 + 1.1);
    const double fold = s.foldDepth * (0.22 + 0.78 * smoothstep(0.0, 0.7, f));
    // folds break in a hard crease where the cloth turns back towards the body
    const double wave = hung ? 0.2 * folds::stands(folds::foldAt(*hung, ((a + 1) / 2) * hung->n, f)) : lerp(0.5 - 0.5 * cos(ph), abs(sin(ph / 2)), 0.8);
    const double w = lerp(topW, hemW, pow(f, 1.35));
    const double xh = w * (a - (0.05 / folds) * sin(ph) * (0.3 + 0.7 * f));
    const double zh = -(back(y) + gap) - s.lean * drop - fold * wave - 0.012 * f * (1 - a * a) - flare * max(0, d.hipY + 0.12 - y);
    // off the yoke the cloth turns from lying on the shoulders to hanging
    const double k = smoothstep(0, 0.14, drop);
    const double x = lerp(from.x, xh, k);
    const double z = lerp(from.z, zh, k);
    Vec3 p(x, y, min(z, y > d.chestY ? bodyZ(x, y) - 0.0005 : 0) + inset);
    if (drop < 0.3) clear(p, inset != 0 ? -inset : 0);
    return p;
  };
  const auto [a0, a1] = s.span;
  const int cols = max(c.n(round((rag ? rag->cols : s.cols) * 1.5 * max(0.5, (a1 - a0) / 2))), hung ? toInt(round((hung->n * folds::COLS * (a1 - a0)) / 2)) : 0);
  const int rows = static_cast<int>(max(6, round(lenFull * 21 * c.detail)));
  const auto bySkin = [&](const Vec3& p) { return skinOf(p.y); };
  const auto hang = [&, a0 = a0, a1 = a1](const Str& channel, int R, int C, const auto& at, double way) {
    Sink& sink = c.m(channel);
    const int first = sink.count();
    sheet(sink, R, C, [&](double u, double v, Vec3& out) { out = at(u, v); }, bySkin, Vec3(0, 0, way));
    // (what is light without is dark within)
    if (hung) sink.hang(first, hung->n, false, [&](int v) { const double i = (v - first) % (C + 1); return V3{((lerp(a0, a1, C > cols ? clamp((i - 1) / cols, 0, 1) : i / cols) + 1) / 2) * hung->n, min(1, double((v - first) / (C + 1)) / (C > cols ? rows : R)), way < 0 ? 1 : -0.7}; });
  };
  // outer face; its border column / row turns in to meet the lining
  hang(main, rows + 1, cols + 2, [&, a0 = a0, a1 = a1](double u, double v) {
    const double j = round(u * (cols + 2));
    const double i = round(v * (rows + 1));
    const bool lip = j == 0 || j == cols + 2 || i == rows + 1;
    const double a = lerp(a0, a1, clamp((j - 1) / cols, 0, 1));
    return point(a, min(1, i / rows), lip ? thick : 0);
  }, -1);
  hang(lining, static_cast<int>(max(4, round(rows * 0.5))), cols, [&, a0 = a0, a1 = a1](double u, double v) { return point(lerp(a0, a1, u), v, thick); }, 1);
  if (!s.ink.empty()) {
    // a pen stroke down every crease, heavy below the shoulders and tapering to nothing above the hem
    const auto phase = [&](double a) { return a * PI * folds + 0.5 * sin(a * 5.3 + 1.1); };
    int n = 0;
    for (int i = 1; i < 400; i++) {
      const double b0 = -1 + (2.0 * (i - 1)) / 400;
      const double b1 = -1 + (2.0 * i) / 400;
      if (floor(phase(b0) / (2 * PI)) == floor(phase(b1) / (2 * PI)) || b1 < a0 + 0.07 || b1 > a1 - 0.07) continue;
      const double v0 = 0.16 + 0.07 * (n % 2);
      const double v1 = 0.93 - 0.1 * ((n + 1) % 2);
      n++;
      sheet(c.m(s.ink), static_cast<int>(max(6, round(rows * 0.6))), 2, [&](double u, double v, Vec3& out) {
        out = point(b1 + (u - 0.5) * 0.03 * pow(sin(PI * min(1, v * 0.85 + 0.15)), 0.7), lerp(v0, v1, v), -0.0012);
      }, bySkin, Vec3(0, 0, -1));
    }
  }
  return {.point = point, .yoke = yoke, .edge = edge, .clear = clear, .gap = gap};
}

void clasp(Ctx& c, const Str& channel, const Cloak& k, double r, double theta) {
  const Tube& t = c.t.torso;
  const Vec3 at = k.yoke(k.edge(theta) + 0.012 / t.length, theta, 0.004);
  Vec3 p, n;
  t.surf(k.edge(theta), theta, p, n);
  const List<V2> profile{{0, 0}, {r, 0}, {r, 0.005}, {r * 0.82, 0.006}, {r * 0.78, 0.0035}, {r * 0.5, 0.006}, {0, 0.007}};
  lathe(c.m(channel), profile, facing(at, n, 1).multiply(xf({0, 0, 0}, {90 * DEG, 0, 0})), c.rigid(Chest), {.cols = 14});
}

double calfHem(const Ctx& c) { return c.d.ankleY + c.d.legL * 0.5; }

Cloak hoodedCloak(Ctx& c) {
  const Tube& t = c.t.torso;
  const Cloak k = cloak(c, "main", "lining", {.hemY = c.d.ankleY + 0.1, .hemW = 0.31, .folds = 3, .foldDepth = 0.03, .lean = 0.02, .cols = 23, .ink = "ink"});
  c.loft("main", "torso", {
    .from = t.m("neckBase", -0.012),
    .to = t.m("neckMid", 0.012),
    .cols = 26,
    .steps = 7,
    // wound in hard folds rather than a smooth roll
    .offset = [gap = k.gap](double kk, double th) { return gap - 0.01 + 0.02 * sqrt(max(0, sin(PI * min(1, kk * 1.1)))) + 0.006 * abs(sin(th * 2.5 + kk * 4)); },
  });
  return k;
}

namespace {

/** The outside of a collar and its lining, by channel and how far in it lies. */
const std::pair<const char*, double> LINED[] = {{"main", 0}, {"lining", 0.004}};

/** A chain from the clasp to a stud on each shoulder: how far it sags, its thickness and the size of the stud. */
void chain(Ctx& c, const Cloak& k, double sag, double thick, double stud) {
  for (const double sgn : {1, -1}) {
    List<Vec3> pts;
    for (int i = 0; i <= 6; i++) {
      const double th = FRONT + sgn * (0.1 + 0.9 * (i / 6.0));
      pts.push_back(k.yoke(k.edge(th) + (0.014 - sag * sin((PI * i) / 6)) / c.t.torso.length, th, 0.004));
    }
    sweep(c.m("clasp"), pts, thick, c.rigid(Chest), {.cols = 5, .caps = true});
    ball(c.m("clasp"), xf({pts[6].x, pts[6].y, pts[6].z}, {0, 0, 0}, stud), c.rigid(Chest), {.rows = 4, .cols = 8});
  }
}

/** The thickness of a pen stroke along a fold of a hood, from its root to where it runs out. */
Fn<Girth(double f)> foldInk(double w) {
  return [=](double f) { return max(0.0005, w * min(1, f * 6 + 0.3) * pow(1 - f, 0.75)); };
}

void bring() {
  registerPart({
    .id = "classic",
    .slot = "cape",
    .filed = filed("ancient medieval-sail"),
    .label = "Classic cape",
    .channels = {{"main", {.label = "Cloth", .color = "#a3282e"}}, {"lining", {.label = "Lining", .color = "#e9c46a"}}, {"clasp", {.label = "Clasp", .color = "#d9b45a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Cloak k = cloak(c, "main", "lining", {.hemY = calfHem(c), .hemW = 0.27, .folds = 3, .foldDepth = 0.03, .lean = 0.02, .ink = "ink"});
      // a stand collar, lined, open at the throat and flaring away from the neck
      const Tube& t = c.t.torso;
      for (const auto& [ch, inset] : LINED)
        c.loft(ch, "torso", {
          .from = t.m("neckBase", -0.006),
          .to = [&t](double th) { return t.m("neckBase", 0.036 + 0.014 * near(th, BACK, 1.6)); },
          .cols = 26,
          .steps = 5,
          .theta = V2{FRONT + 0.42, FRONT + 2 * PI - 0.42},
          .offset = [gap = k.gap, inset = inset](double kk) { return gap - 0.006 - inset + 0.016 * kk * kk; },
          .lipEnd = inset != 0 ? 0 : 0.005,
        });
      clasp(c, "clasp", k, 0.021);
      chain(c, k, 0.02, 0.0028, 0.008);
    },
  });

  registerPart({
    .id = "highcape",
    .slot = "cape",
    .filed = filed("horror"),
    .label = "High-collared cape",
    .about = "A long black cape to the ankle, lined the colour of blood, with a great collar standing up behind the head to a point either side of it and a chain across the throat: a count in his own castle, a stage villain, the guest nobody invited.",
    .walks = {"gentry", "performer"},
    .channels = {{"main", {.label = "Cloth", .color = "#17151a"}}, {"lining", {.label = "Lining", .color = "#8e1f28"}}, {"clasp", {.label = "Chain", .color = "#b9b4a8", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      CloakSpec spec{.hemY = c.d.ankleY + 0.05, .hemW = 0.33, .folds = 4, .foldDepth = 0.034, .lean = 0.025, .ink = "ink"};
      if (c.ragged()) spec.hemFn = [](double a) { return 1 - 0.06 * abs(sin(a * 11)); };
      const Cloak k = cloak(c, "main", "lining", spec);
      const Tube& t = c.t.torso;
      // the collar: as high as the ears behind, cut away to nothing at the throat; a torn one has lost a point
      for (const auto& [ch, inset] : LINED)
        c.loft(ch, "torso", {
          .from = t.m("neckBase", -0.006),
          .to = [&t, &c](double th) { return min(1, t.m("neckBase", 0.03 + 0.085 * pow(near(th, BACK, 1.9), 0.7) + 0.04 * near(th, BACK + 1.05, 0.4) + (c.torn() ? 0 : 0.04) * near(th, BACK - 1.05, 0.4))); },
          .cols = 34,
          .steps = 8,
          .theta = V2{FRONT + 0.5, FRONT + 2 * PI - 0.5},
          .offset = [gap = k.gap, inset = inset](double kk) { return gap - 0.006 - inset + 0.05 * kk * kk; },
          .lipEnd = inset != 0 ? 0 : 0.005,
          // (the neck ends where the head begins: the rest of its height is stood on top of that)
          .warp = [&c](Vec3& p, double kk, double th) { p.y += kk * kk * (0.075 * pow(near(th, BACK, 1.9), 0.7) + 0.035 * near(th, BACK + 1.05, 0.4) + (c.torn() ? 0 : 0.035) * near(th, BACK - 1.05, 0.4)) * c.d.hs; },
        });
      clasp(c, "clasp", k, 0.017);
      chain(c, k, 0.024, 0.0024, 0.007);
    },
  });

  registerPart({
    .id = "capelet",
    .slot = "cape",
    .filed = filed("ancient medieval-steam"),
    .label = "Capelet",
    .channels = {{"main", {.label = "Cloth", .color = "#2f5d50"}}, {"lining", {.label = "Lining", .color = "#d8cfa8"}}, {"clasp", {.label = "Toggles", .color = "#c9b37a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Cloak k = cloak(c, "main", "lining", {.hemY = c.d.chestY - 0.02, .hemW = 0.2, .folds = 2, .foldDepth = 0.014, .lean = 0.07, .hemFn = [](double a) { return 1 - 0.1 * a * a; }, .ink = "ink"});
      // a tall stand-up collar, open at the throat
      const double open = 34 * DEG;
      const auto stand = [gap = k.gap](double kk) { return gap - 0.008 + 0.026 * kk * kk; };
      c.loft("main", "torso", {
        .from = t.m("neckBase", 0.004),
        .to = t.m("neckMid", 0.02),
        .cols = 26,
        .steps = 6,
        .theta = V2{FRONT + open, FRONT + 360 * DEG - open},
        .offset = stand,
        .lipEnd = 0.007,
      });
      c.loft("lining", "torso", {
        .from = t.m("neckBase", 0.012),
        .to = t.m("neckMid", 0.018),
        .cols = 26,
        .steps = 5,
        .theta = V2{FRONT + open + 0.03, FRONT + 360 * DEG - open - 0.03},
        .offset = [=](double kk) { return stand(lerp(0.15, 1, kk)) - 0.005; },
        .flip = true,
      });
      // two toggles and a cord across the throat
      for (const double sgn : {1, -1}) clasp(c, "clasp", k, 0.011, FRONT - sgn * 0.42);
      List<Vec3> pts;
      for (int i = 0; i <= 8; i++) {
        const double th = FRONT + (i / 8.0 - 0.5) * 0.84;
        const double sag = 0.02 * sin((i / 8.0) * PI);
        pts.push_back(k.yoke(k.edge(th) + (0.012 - sag) / t.length, th, 0.006));
      }
      sweep(c.m("clasp"), pts, 0.003, c.rigid(Chest), {.cols = 5});
    },
  });

  registerPart({
    .id = "tattered",
    .slot = "cape",
    .filed = filed("prehistoric ancient medieval-machine wasteland"),
    .label = "Tattered cloak",
    .channels = {{"main", {.label = "Cloth", .color = "#4b4a44"}}, {"lining", {.label = "Inside", .color = "#33322e"}}, {"clasp", {.label = "Cord", .color = "#8a7a5c", .kind = "leather"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const auto& d = c.d;
      // long rags of uneven length, torn into points with deep notches between them
      const auto rag = [](double a) {
        const double x = (a + 1) * 3.5 + 0.3 * sin(a * 9);
        const double i = floor(x);
        const double f = x - i;
        const double tooth = 1 - abs(f - 0.5) * 2;
        return 1 - 0.04 - 0.16 * hash(i + 7) - 0.14 * (1 - pow(tooth, 0.5)) - 0.02 * noise1(a * 23);
      };
      const Cloak k = cloak(c, "main", "lining", {.hemY = d.ankleY + 0.07, .hemW = 0.29, .folds = 4, .foldDepth = 0.03, .lean = 0.02, .hemFn = rag, .cols = 30, .ink = "ink"});
      // a short second layer over the shoulders, just as torn
      const auto rag2 = [](double a) {
        const double x = (a + 1) * 2.5 + 0.4 * sin(a * 7 + 2);
        const double f = x - floor(x);
        return 1 - 0.2 * hash(floor(x) + 31) - 0.22 * pow(abs(f - 0.5) * 2, 2) - 0.03 * noise1(a * 19);
      };
      cloak(c, "main", "lining", {.hemY = d.chestY + 0.03, .hemW = 0.15, .folds = 3, .foldDepth = 0.006, .lean = 0.03, .hemFn = rag2, .cols = 18, .noYoke = true, .over = 0.02});
      // knotted cord at the throat with two hanging ends
      clasp(c, "clasp", k, 0.009);
      const Tube& t = c.t.torso;
      for (const double sgn : {1, -1}) {
        List<Vec3> pts;
        for (int i = 0; i <= 5; i++) {
          const double th = FRONT - sgn * (0.03 + i * 0.012);
          Vec3 p, n;
          t.surf(k.edge(FRONT) - (i * (sgn > 0 ? 0.02 : 0.015)) / t.length, th, p, n);
          pts.push_back(p.addScaledVector(n, k.gap + 0.004 - min(0.006, i * 0.002)));
        }
        sweep(c.m("clasp"), pts, 0.0035, c.rigid(Chest), {.cols = 5, .caps = true});
      }
    },
  });

  registerPart({
    .id = "scrimcloak",
    .slot = "cape",
    .filed = filed("modern scifi wasteland"),
    .label = "Scrim cloak",
    .about = "A short cloak of camouflage netting hung with strips of torn cloth, three ragged layers one over the other from the shoulders to the thigh, tied at the throat with a cord: it breaks up the line of the shoulders and the back of whoever lies still under it. A marksman on a ridge, a scout at the edge of a wood, a hunter who waits.",
    .walks = {"guard", "rogue", "traveller"},
    .channels = {{"main", {.label = "Scrim", .color = "#5f6e48", .kind = "camo"}}, {"lining", {.label = "Netting", .color = "#3a4230"}}, {"clasp", {.label = "Cord", .color = "#6b6248", .kind = "leather"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const auto& d = c.d;
      // strips of uneven length with gaps cut deep between them, narrower the higher the layer
      const auto strips = [](double n, double seed, double deep) {
        return [=](double a) {
          const double x = (a + 1) * n + 0.3 * sin(a * 9 + seed);
          const double i = floor(x), f = x - i;
          return 1 - 0.03 - deep * hash(i + seed) - 0.2 * pow(abs(f - 0.5) * 2, 3) - 0.02 * noise1(a * 23 + seed);
        };
      };
      const Cloak k = cloak(c, "main", "lining", {.hemY = d.hipY - (c.torn() ? 0.02 : 0.14), .hemW = 0.33, .folds = 6, .foldDepth = 0.024, .lean = 0.02, .hemFn = strips(6.5, 7, 0.2), .cols = 34, .ink = "ink"});
      cloak(c, "main", "lining", {.hemY = d.hipY + 0.12, .hemW = 0.28, .folds = 5, .foldDepth = 0.012, .lean = 0.025, .hemFn = strips(5.5, 31, 0.24), .cols = 26, .noYoke = true, .over = 0.012});
      if (!c.torn()) cloak(c, "main", "lining", {.hemY = d.chestY + 0.02, .hemW = 0.22, .folds = 3, .foldDepth = 0.006, .lean = 0.03, .hemFn = strips(4.5, 53, 0.26), .cols = 20, .noYoke = true, .over = 0.024});
      clasp(c, "clasp", k, 0.009);
    },
  });

  registerPart({
    .id = "royal",
    .slot = "cape",
    .filed = filed("medieval-sail europe"),
    .label = "Royal mantle",
    .channels = {
      {"main", {.label = "Velvet", .color = "#7a1f3d"}},
      {"lining", {.label = "Lining", .color = "#efe6d2"}},
      {"fur", {.label = "Ermine", .color = "#f6f1e6", .kind = "fur"}},
      {"spots", {.label = "Ermine tails", .color = "#2a2422", .kind = "fur"}},
      {"clasp", {.label = "Chain", .color = "#e0b84a", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Cloak k = cloak(c, "main", "lining", {.hemY = 0.03, .hemW = 0.37, .folds = 4, .foldDepth = 0.034, .lean = 0.05, .cols = 27, .ink = "ink", .noYoke = true});
      const auto skinOf = capeSkin(c);
      // ermine trim down both edges and along the hem
      List<Vec3> edge;
      for (int i = 0; i <= 9; i++) edge.push_back(k.point(1, 0.16 + (i / 9.0) * 0.84, 0.003));
      for (int i = 1; i <= 19; i++) edge.push_back(k.point(1 - (i / 20.0) * 2, 1, 0.003));
      for (int i = 0; i <= 9; i++) edge.push_back(k.point(-1, 1 - (i / 9.0) * 0.84, 0.003));
      sweep(c.m("fur"), edge, [](double f) { return 0.021 * (0.35 + 0.65 * smoothstep(0, 0.12, min(f, 1 - f))); }, [&](const Vec3& p) { return skinOf(p.y); }, {.cols = 7, .caps = true});
      // deep ermine collar over the shoulders, with its black tails
      const auto pile = [](double th, double kk) { return 0.02 + 0.006 * noise1(th * 7 + kk * 4); };
      c.loft("fur", "torso", {
        .from = [lower = k.edge, &t](double th) { return lower(th) - 0.018 / t.length; },
        .to = t.m("neckBase", 0.016),
        .cols = 24,
        .steps = 6,
        .warp = [yoke = k.yoke, pile](Vec3& p, double kk, double th, double tt) { p = yoke(tt, th, pile(th, kk) * sqrt(max(0, sin(PI * kk))) - 0.004); },
      });
      Vec3 p, n;
      for (int i = 0; i < 11; i++) {
        const double th = (i / 11.0) * 360 * DEG + 0.28;
        const double tt = lerp(k.edge(th), t.m("neckBase"), 0.3 + 0.25 * (i % 2));
        t.surf(tt, th, p, n);
        ball(c.m("spots"), facing(k.yoke(tt, th, 0.018), n, {0.0055, 0.012, 0.006}), c.rigid(Chest), {.rows = 4, .cols = 6});
      }
      // chain of office across the chest, with a pendant
      List<Vec3> pts;
      for (int i = 0; i <= 12; i++) {
        const double u = i / 12.0 - 0.5;
        const double th = FRONT + u * 1.7;
        t.surf(k.edge(th) - (0.02 + 0.06 * (1 - 4 * u * u)) / t.length, th, p, n);
        pts.push_back(p.addScaledVector(n, k.gap + 0.002));
      }
      sweep(c.m("clasp"), pts, 0.0055, c.rigid(Chest), {.cols = 6});
      t.surf(k.edge(FRONT) - 0.092 / t.length, FRONT, p, n);
      lathe(c.m("clasp"), {{0, 0}, {0.024, 0}, {0.024, 0.004}, {0.021, 0.006}, {0.019, 0.003}, {0.012, 0.007}, {0, 0.008}}, facing(p.addScaledVector(n, k.gap), n, 1).multiply(xf({0, 0, 0}, {90 * DEG, 0, 0})), c.rigid(Chest), {.cols = 14});
    },
  });

  registerPart({
    .id = "woolcloak",
    .slot = "cape",
    .filed = filed("ancient medieval-steam wasteland"),
    .label = "Wool cloak, hood down",
    .channels = {{"main", {.label = "Wool", .color = "#6f6453"}}, {"lining", {.label = "Inside", .color = "#3f392f"}}, {"clasp", {.label = "Pin", .color = "#9a8560", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const auto& d = c.d;
      const Tube& t = c.t.torso;
      const Cloak k = hoodedCloak(c);
      clasp(c, "clasp", k, 0.012);
      // the hood thrown back: an empty bag of cloth lying from the nape onto the shoulder blades, its mouth uppermost
      const double phi = 74 * DEG;
      const double s0 = 0.4;
      const double tNeck = t.m("neckBase", 0.03);
      const double vTip = (c.torn() ? 0.15 : 0.215) / (k.point(0, 0, 0).y - (d.ankleY + 0.1));
      const auto half = [&](double s) { return s <= s0 ? lerp(0.86, 0.64, s / s0) : 0.64 * pow(1 - pow((s - s0) / (1 - s0), 2.3), 0.62); };
      const auto base = [&](double a, double s) {
        if (s > s0) return k.point(a, ((s - s0) / (1 - s0)) * vTip, 0);
        const double th = BACK + a * phi;
        return k.yoke(lerp(tNeck, k.edge(th), s / s0), th, 0.001);
      };
      const Vec3 back = Vec3(0, 0.3, -1).normalize();
      // slack cloth: it slumps towards the point, and its edges stand as a thick roll
      const auto lift = [&](double u, double s) { return (0.007 + 0.043 * pow(max(0, 1 - u * u), 0.42) * smoothstep(-0.04, 0.2, s) * lerp(1, 0.45, smoothstep(0.6, 1, s)) * (0.8 + 0.2 * sin(PI * min(1, s * 1.15)))) * (c.ragged() ? 0.85 : 1); };
      const auto at = [&](double u, double s, double extra) -> Vec3 { return base(u * half(s), s).addScaledVector(back, lift(u, s) + extra); };
      const auto skinOf = capeSkin(c);
      const auto bySkin = [&](const Vec3& p) { return skinOf(p.y); };
      const auto hint = [](const Vec3& p) { return Vec3(p.x * 0.6, 0.3, -1); };
      sheet(c.m("main"), 12, 18, [&](double u, double v, Vec3& out) {
        // the border row and columns turn in to the cloak it lies on
        const double j = round(u * 18);
        const double i = round(v * 12);
        const bool rim = j == 0 || j == 18 || i == 12;
        const double uu = clamp((j - 1) / 16, 0, 1) * 2 - 1;
        const double ss = min(1, i / 11);
        out = rim ? base(uu * half(ss) * 1.04, ss).addScaledVector(back, 0.001) : at(uu, ss, 0);
      }, bySkin, hint);
      // the mouth of the hood: the inside showing in a long oval, a rolled hem round it
      const auto mouth = [](double f) -> V2 {
        const double ang = f * 2 * PI;
        return {0.6 * sin(ang), 0.36 - 0.27 * cos(ang)};
      };
      sheet(c.m("lining"), 5, 16, [&](double u, double v, Vec3& out) {
        const auto [mu, ms] = mouth(u);
        out = at(mu * v, lerp(0.36, ms, v), 0.0014 - 0.006 * (1 - v));
      }, bySkin, hint);
      List<Vec3> rim;
      for (int i = 0; i <= 28; i++) {
        const auto [mu, ms] = mouth(i / 28.0);
        rim.push_back(at(mu, ms, 0.003));
      }
      sweep(c.m("main"), rim, 0.0075, bySkin, {.cols = 6});
      // the seam from the mouth down to the point, and a fold to each side of it
      List<Vec3> seam;
      for (int i = 0; i <= 6; i++) seam.push_back(at(0, lerp(0.66, 0.97, i / 6.0), 0.0012));
      sweep(c.m("ink"), seam, 0.0022, bySkin, {.cols = 4, .caps = true});
      for (const double sgn : {1, -1}) {
        List<Vec3> pts;
        for (int i = 0; i <= 6; i++) pts.push_back(at(sgn * lerp(0.7, 0.3, i / 6.0), lerp(0.5, 0.86, i / 6.0), 0.0012));
        sweep(c.m("ink"), pts, foldInk(0.0028), bySkin, {.cols = 4, .caps = true});
      }
    },
  });

  registerPart({
    .id = "hooded",
    .slot = "cape",
    .filed = filed("ancient medieval-sail wasteland"),
    .label = "Hooded cloak",
    .tags = {"hood-up"},
    .channels = {{"main", {.label = "Cloth", .color = "#3c4a3a"}}, {"lining", {.label = "Lining", .color = "#262b25"}}, {"clasp", {.label = "Clasp", .color = "#b9a27a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const auto& d = c.d;
      const Tube& t = c.t.torso;
      const Tube& head = c.t.head;
      const Cloak k = hoodedCloak(c);
      clasp(c, "clasp", k, 0.016);

      // hood: cloth draped from the crown to the shoulders, open in an arch around the face
      const double hs = d.hs / 1.14;
      const double off = 0.03 * max(1, hs);
      const double tE = head.m("ears");
      const double tBrow = head.m("hairline", -0.018);
      const double open = 62 * DEG;
      const double hE = 0.42;  // share of the sheet below the ears
      const double tS = t.m("collar", 0.006);
      const double yLow = d.shoulderY + 0.04;
      const double yEar = head.pos(tE, 0).y;
      const auto hang = [&](const Vec3& p) {
        const double w = smoothstep(yLow, yEar, p.y);
        return skin({{Chest, (1 - w) * (1 - w)}, {Neck, 2 * w * (1 - w)}, {Head, w * w}});
      };
      const auto surface = [&](double th, double h, double inset) {
        const double backness = near(th, BACK, 1.4);
        Vec3 out, n;
        if (h >= hE) {
          const double tt = lerp(tE, 1, (h - hE) / (1 - hE));
          head.surf(tt, th, out, n);
          out.addScaledVector(n, off - inset + 0.012 * hs * backness * smoothstep(tE, 0.9, tt));
          // slack cloth gathers into a soft point behind the crown
          // the slack is cut into a point that hangs behind the crown
          // heavy cloth lies close on the crown
          out.y -= 0.006 * hs * smoothstep(0.7, 1, tt);
        } else {
          const double sK = h / hE;
          const Vec3 a = k.yoke(tS, th, 0.008 - inset);
          Vec3 b;
          head.surf(tE, th, b, n);
          b.addScaledVector(n, off - inset);
          // falls from the head and spreads onto the shoulders
          const double e = 1 - pow(1 - sK, 1.7);
          out.set(lerp(a.x, b.x, e), lerp(a.y, b.y, sK), lerp(a.z, b.z, e));
        }
        // the slack sags in a broad, round bag behind the head and the nape before it settles on the back
        out.z -= 0.06 * hs * backness * pow(sin(PI * pow(h, 1.25)), 0.8);
        // the rim of the opening stands forward to shade the face
        const double dth = abs(angDiff(th, FRONT));
        const double rimK = smoothstep(open + 0.9, open, dth) * smoothstep(0.0, 0.5, h);
        out.z += 0.04 * hs * rimK;
        // and droops a little over the brow under its own weight
        out.y -= 0.012 * hs * rimK * pow(near(th, FRONT, 0.8), 2);
        return out;
      };
      // lower edge of the sheet per column: the arch of the face opening
      const double hTop = hE + (1 - hE) * ((tBrow - tE) / (1 - tE));
      const auto arch = [&](double th) -> double {
        const double dth = abs(angDiff(th, FRONT));
        if (dth >= open) return 0;
        return hTop * pow(1 - pow(dth / open, 2.6), 1 / 2.6);
      };
      // columns crowd towards the sides of the opening, where the arch is steep
      const int nW = 10;
      const int nB = c.n(16);
      const int cols = nW + nB;
      const auto thetaOf = [&](double u) {
        const double j = u * cols;
        if (j <= nW) return FRONT + open * sin((PI / 2) * ((j / nW) * 2 - 1));
        return FRONT + open + ((j - nW) / nB) * (360 * DEG - 2 * open);
      };
      const Vec3 centre(0, d.headY + 0.08, d.headZ);
      const auto grid = [&](const char* channel, double inset, int rows, bool inward) {
        sheet(c.m(channel), rows, cols, [&](double u, double v, Vec3& out) {
          const double th = thetaOf(u);
          out = surface(th, lerp(arch(th), 1, v), inset);
        }, hang, [&](const Vec3& p) { return inward ? Vec3(centre.x - p.x, (centre.y - p.y) * 0.3, centre.z - p.z) : Vec3(p.x - centre.x, (p.y - centre.y) * 0.3, p.z - centre.z); }, true);
      };
      grid("main", 0, 11, false);
      grid("lining", c.facet ? 0.014 : 0.007, 9, true);
      // rolled hem around the face
      List<Vec3> rim;
      const int N = 22;
      for (int i = 0; i <= N; i++) {
        const double th = FRONT + open * sin((PI / 2) * ((double(i) / N) * 2 - 1)) * 0.999;
        rim.push_back(surface(th, arch(th), 0.003));
      }
      sweep(c.m("main"), rim, 0.0095, hang, {.cols = 6, .caps = true});
      // the seam over the top, from the brow to the nape, and fold lines falling from the temples
      List<Vec3> seam;
      for (int i = 0; i <= 8; i++) seam.push_back(surface(FRONT, lerp(arch(FRONT) + 0.02, 1, i / 8.0), -0.0012));
      for (int i = 1; i <= 12; i++) seam.push_back(surface(BACK, lerp(1, 0.12, i / 12.0), -0.0012));
      sweep(c.m("ink"), seam, 0.0024, hang, {.cols = 4, .caps = true});
      for (const double sgn : {1, -1})
        for (const auto& [da, h0, h1] : {V3{0.3, 0.1, 0.5}, V3{0.75, 0.06, 0.36}, V3{1.25, 0.16, 0.62}}) {
          List<Vec3> pts;
          for (int i = 0; i <= 7; i++) pts.push_back(surface(FRONT + sgn * (open + da + 0.12 * (i / 7.0)), lerp(h1, h0, i / 7.0), -0.0012));
          sweep(c.m("ink"), pts, foldInk(0.003), hang, {.cols = 4, .caps = true});
        }
    },
  });
}

}  // namespace

}  // namespace fx::parts

namespace fx { void bring_parts_capes() { parts::bring(); } }
