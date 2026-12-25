#include "tops.h"

#include "../core/prims.h"
#include "bottoms.h"
#include "pockets.h"

namespace fx::parts {

using tops::Fit, tops::overShoulder;

Line neckline(Ctx& c, double depth) {
  const Tube* t = &c.t.torso;
  return [=](double theta) { return t->m("neckBase", -0.016 - (0.014 + depth) * near(theta, FRONT, 1.3)); };
}

Line vneck(Ctx& c, double depth, double width) {
  const Tube* t = &c.t.torso;
  return [=](double theta) {
    double d = mod(abs(theta - FRONT), TAU);
    if (d > PI) d = TAU - d;
    return t->m("neckBase", -0.014 - depth * max(0, 1 - d / width));
  };
}

StrapLine strapLine(Ctx& c, double arm, double front, double back, double reach, double strap) {
  const Tube* t = &c.t.torso;
  const double E = 2.3;
  // the armholes are cut well clear of the arm roots, leaving straps that sit nearer the neck
  StrapLine line = [=](double theta) { return t->m("collar", 0.012 - arm * (near(theta, 0, reach) + near(theta, PI, reach)) - front * near(theta, FRONT, 0.9) - back * near(theta, BACK, 0.9)); };
  const double top = 0.052 - strap, mid = (top + 0.012 - arm) / 2, h = (top - 0.012 + arm) / 2, a = 0.84 * reach, wide = strap / 0.15;
  const auto from = [](double th) { const double d = abs(mod(mod(th, PI) + PI, PI)); return min(d, PI - d); };
  const auto arch = [=](double d, double half, double high) { return d >= half ? 0 : high * pow(1 - pow(d / half, E), 1 / E); };
  const double L = t->length, tm = t->m("collar", mid);
  const auto side = [=](double th, double k) { const double d = abs(mod(mod(th - k + PI, TAU) + TAU, TAU) - PI); return arch(d, a, h) / L; };
  auto cut = std::make_shared<tops::Cut>();
  // scooped at the front and the back, and never nearer an armhole than the strap is wide
  cut->neck = [=](double th) {
    const double f = near(th, FRONT, 1.25), b = near(th, BACK, 1.25);
    const double scoop = 0.052 - f * (0.04 + front) - b * (0.04 + back), over = arch(from(th), a + wide, h + strap);
    return t->m("collar", over > 0 ? max(scoop, mid + over) : scoop);
  };
  for (const double k : {0.0, PI}) {
    cut->holes.push_back({.t = tm, .half = [=](double th) { return side(th, k); }});
    cut->rims.push_back([=](double f) {
      const double u = f * TAU, x = cos(u), y = sin(u), q = 2 / E;
      return V2{tm + (sign(y) * h * pow(abs(y), q)) / L, k + sign(x) * a * pow(abs(x), q)};
    });
  }
  cut->over = [=](double th) { return from(th) < a ? tm + arch(from(th), a, h) / L : -1; };
  line.cut = cut;
  return line;
}

StrapLine oneStrap(const StrapLine& line, const Line& edge) {
  const auto cut = line.cut;
  const auto left = [](double th) { return smoothstep(-0.2, 0.4, cos(th)); };
  StrapLine one = [=, line = line.line](double th) { return lerp(edge(th), max(edge(th), line(th)), left(th)); };
  one.cut = std::make_shared<tops::Cut>(tops::Cut{
    .neck = [=](double th) { return lerp(edge(th), max(edge(th), cut->neck(th)), left(th)); },
    .holes = {cut->holes[0]},
    .rims = {cut->rims[0]},
    .over = [=](double th) { return cos(th) > 0 ? cut->over(th) : -1; },
  });
  return one;
}

LoHi overLeft(const StrapLine& line, const Line& lo, const Line& hi) {
  const auto cut = line.cut;
  const Line low = [=](double th) { return max(lo(th), cos(th) > 0 ? cut->over(th) : -1); };
  return {.lo = low, .hi = [=](double th) { return max(low(th) + 0.004, lerp(hi(th), cut->neck(th), smoothstep(0.1, 0.6, cos(th)))); }};
}

LoftOpts tops::overShoulder(Ctx& c, const Off& offset, LoftOpts own) {
  own.offset = offset;
  own.warp = [at = shoulderPoint(c), top = c.d.shoulderY, off = offset](Vec3& p, double k, double th, double t) { if (abs(p.y - top) < 0.15) p = at(th, t, off(k, th, t)); };
  return own;
}

void bodice(Ctx& c, const Str& channel, double hem, const StrapLine& neck, const Off& offset, Opt<V2> theta, double rows, Opt<int> cols) {
  if (!neck.cut) return void(c.loft(channel, "torso", {.from = [=] { return hem; }, .to = neck.line, .rows = rows, .cols = cols, .theta = theta, .offset = offset, .lipStart = 0.007, .lipEnd = 0.006}));
  const tops::Cut& cut = *neck.cut;
  // rows close enough at the shoulders to round them
  const double r = round(rows * 1.5), n = round(r * 0.45), k0 = clamp((c.t.torso.m("chest", 0.04) - hem) / (cut.neck(0) - hem), 0, 0.8);
  Doubles ks;
  for (int i = 0; i < r - n; i++) ks.push_back((k0 * i) / (r - n));
  for (int i = 0; i < n + 1; i++) ks.push_back(k0 + ((1 - k0) * i) / n);
  c.loft(channel, "torso", overShoulder(c, offset, {.from = [=] { return hem; }, .to = cut.neck, .cols = max(orElse(cols, 0), 60), .ks = ks, .theta = theta, .lipStart = 0.007, .lipEnd = 0.004, .holes = cut.holes}));
  rims(c, channel, cut, [&](double th, double t) { return offset(clamp((t - hem) / (cut.neck(th) - hem), 0, 1), th, t) - 0.0012; }, 0.0022);
}

void rims(Ctx& c, const Str& channel, const tops::Cut& cut, const Fit& off, double radius) {
  const auto at = shoulderPoint(c);
  const auto held = c.held(c.t.torso);
  const int N = 40;
  for (const Path& rim : cut.rims) {
    List<Vec3> pts;
    List<Skin> skins;
    for (int i = 0; i < N; i++) {
      const auto [t, th] = rim(double(i) / N);
      const Vec3 p = at(th, t, off(th, t));
      Skin s = skinAt(c.t.torso, t);
      if (held) held(s, 0, th, t, p);
      pts.push_back(p), skins.push_back(s);
    }
    sweep(c.m(channel), pts, radius, [&](const Vec3&, double f) { return skins[static_cast<int>(round(f * N)) % N]; }, {.closed = true, .cols = 5});
  }
}

void edging(Ctx& c, const Str& channel, const StrapLine& neck, double offset, double radius) {
  const double L = c.t.torso.length;
  const Line& line = neck.cut ? neck.cut->neck : neck.line;
  piping(c, channel, "torso", [&](double f) { return V2{line(f * TAU) - 0.002 / L, f * TAU}; }, offset, radius, 48, 4);
  if (neck.cut) rims(c, channel, *neck.cut, [=] { return offset; }, radius);
}

void collarTrim(Ctx& c, const Str& channel, const StrapLine& neck, double offset, double height) {
  const double L = c.t.torso.length;
  const Line line = neck.cut ? neck.cut->neck : neck.line;
  LoftOpts o{.from = [=](double th) { return line(th) - height / L; }, .to = [=](double th) { return line(th) + 0.004 / L; }, .steps = 4, .offset = [=](double k) { return offset + 0.0015 + 0.004 * sin(PI * k); }};
  if (neck.cut) o.cols = 60;
  c.loft(channel, "torso", o);
  if (neck.cut) rims(c, channel, *neck.cut, [=] { return offset + 0.0008; }, min(0.0045, 0.0018 + height * 0.2));
}

void sleeves(Ctx& c, const Str& channel, double to, const Off& offset, double lip, double folds) {
  const Tube& arm = c.t.armL;
  const double elbow = arm.m("elbow");
  // long sleeves crease inside the elbow
  const Ease fold = folds && to > elbow ? creases(arm, elbow, 0, folds, 0.045) : Ease();
  c.sides([&](Side side, double, SideBone) {
    LoftOpts o{.from = 0, .to = to, .rows = 24, .offset = offset, .lipEnd = lip};
    if (fold) o.rows = finer(arm, elbow, 24), o.offset = [=](double k, double th, double t) { return offset(k, th, t) + fold(th, t); };
    c.loft(channel, c.tube("arm", side), o);
  });
}

Fit fitted(Ctx& c, double base, const FittedOpts& o) {
  const Tube& arm = c.t.armL;
  const double L = arm.length;
  const double el = arm.m("elbow");
  const double s0 = arm.m("shoulder", 0.015);
  const double s1 = arm.m("shoulder", 0.085);
  const double tight = o.tight;
  const double slack = o.slack;
  const Ease fold = o.folds ? creases(arm, el, 0, o.folds, 0.04, 0.036) : Ease();
  return [=](double th, double t) {
    const double d = ((t - el) * L) / 0.055;
    return base - tight * smoothstep(s0, s1, t) + slack * exp(-d * d) * (0.3 + 0.7 * near(th, 200 * DEG, 1.7)) + (fold ? fold(th, t) : 0);
  };
}

void fittedSleeves(Ctx& c, const Str& channel, double to, const Fit& off, const FittedSleeves& o) {
  const Tube& arm = c.t.armL;
  const double L = arm.length;
  const double el = arm.m("elbow");
  const bool isLong = to > el;
  const auto cap = [off, arm = &arm, shX = c.d.shX](double ax) { return off(90 * DEG, arm->tOf(max(ax, shX))); };
  if (o.halves) for (const Side side : SIDES) shoulderCaps(c, side == Side::L ? o.halves->L : o.halves->R, cap, o.neck, false, side);
  else shoulderCaps(c, channel, cap, o.neck);
  if (!o.ink.empty()) armholeSeam(c, o.ink, off);
  c.sides([&](Side side, double, SideBone) {
    const Tube& tube = c.tube("arm", side);
    SleeveOpts s{.lip = orElse(o.lip, 0.006)};
    if (isLong) s.rows = finer(arm, el, 24);
    sleeveTube(c, side == Side::R && !o.right.empty() ? o.right : channel, tube, to, off, s);
    if (o.ink.empty()) return;
    // the folds: out of the armpit, round the elbow, bunched above the cuff
    strokes(c, o.ink, tube, off, {
      {arm.m("shoulder", 0.03), arm.m("shoulder", 0.075), 285 * DEG, 372 * DEG},
      {arm.m("shoulder", 0.034), arm.m("shoulder", 0.06), 255 * DEG, 185 * DEG},
    });
    if (!isLong) return;
    joint(c, o.ink, tube, el, 0, off, {.count = 4, .reach = 0.045, .arc = 1.35});
    strokes(c, o.ink, tube, off, {
      {el + 0.012 / L, el + 0.03 / L, 215 * DEG, 150 * DEG},
      {to - 0.07 / L, to - 0.058 / L, -25 * DEG, 85 * DEG},
      {to - 0.05 / L, to - 0.042 / L, 210 * DEG, 320 * DEG},
    });
  });
}

void bodyLines(Ctx& c, const Str& ink, const Fit& off, double hem, const BodyLines& o) {
  const Tube& t = c.t.torso;
  const double w = t.m("waist");
  const double L = t.length;
  const double g = o.front;
  torsoStrokes(c, ink, off, {{hem + 0.012 / L, orElse(o.seam, t.m("chest", o.armpit ? 0.07 : 0.03)), PI / 2, PI / 2}}, {.width = 0.0018, .taper = false});
  List<Stroke> front{
    {w + 0.02 / L, w - 0.012 / L, 1.3, max(g + 0.08, 0.62)},
    {w - 0.03 / L, w - 0.06 / L, 1.36, max(g + 0.12, 0.85)},
  };
  if (o.armpit) front.push_back({t.m("chest", 0.085), t.m("chest", 0.05), 1.38, max(g + 0.12, 0.8)});
  torsoStrokes(c, ink, off, front);
  bustLines(c, ink, off, {.gap = g});
  if (o.back) {
    List<Stroke> back{
      {w + 0.03 / L, w + 0.005 / L, 1.25, 0.45},
      {w - 0.02 / L, w - 0.045 / L, 1.3, 0.7},
    };
    if (o.armpit) back.push_back({t.m("chest", 0.08), t.m("chest", 0.045), 1.35, 0.75});
    torsoStrokes(c, ink, off, back, {}, BACK);
  }
}

void bustLines(Ctx& c, const Str& ink, const Fit& off, const BustLines& o) {
  const Bust* bust = c.rig.bust.get();
  if (!bust || bust->span > 0.5 || bust->depth < 0.014) return;
  const Tube& t = c.t.torso;
  const double a = bust->apexX;
  const double down = bust->apexY - bust->foldY;
  // fainter and shorter on a small one
  const double k = smoothstep(0.014, 0.042, bust->depth);
  const double width = 0.0018 + 0.0007 * k;
  // the angle on the torso of a point of its front, given how far from the middle and how high it is
  const auto at = [&](double x, double y) {
    const double tt = t.tOf(y);
    const Ring ring = t.ring(tt);
    double lo = FRONT - 1.45;
    double hi = FRONT + 1.45;
    for (int i = 0; i < 18; i++) {
      const double mid = (lo + hi) / 2;
      if (t.point(ring, mid).x > x) lo = mid;
      else hi = mid;
    }
    return V2{tt, (lo + hi) / 2};
  };
  // across the hollow a line lies on the cloth's flat faces, which stand over the surface they are cut from
  const auto line = [&](double x0, double y0, double x1, double y1, double bow, double w, double lift = 0.0006, bool faces = true) {
    const auto [t0, a0] = at(x0, y0);
    const auto [t1, a1] = at(x1, y1);
    strokes(c, ink, "torso", [&](double th, double tt) { return off(th, tt) + lift; }, {{t0, t1, a0, a1}}, {.width = w, .bow = bow, .n = 14, .facets = faces ? c.facets : Opt<Facets>()});
  };
  const double y = bust->apexY;
  const double reach = 0.5 + 0.12 * k;
  const double gap = o.gap;
  if (gap > 0) {
    // either side of a placket: pulled from the buttons towards the fullest point, where there is room for it
    const double g = abs(t.pos(t.tOf(y), FRONT + gap).x) + 0.003;
    if (g < (reach - 0.25) * a)
      for (const double s : {1, -1}) {
        line(s * g, y + 0.014, s * reach * a, y + 0.02, 0.004, width);
        line(s * g, y - 0.012, s * (reach - 0.1) * a, y - 0.004, -0.004, width);
      }
  } else {
    // from one form across to the other, each starting where the cloth leaves a form
    line(-reach * a, y + 0.022, 0.36 * a, y + 0.012, -0.005, width);
    line(reach * a, y - 0.004, -0.3 * a, y - 0.014, -0.005, width);
    if (k > 0.4) line(0.42 * a, y + 0.05, -0.12 * a, y + 0.04, -0.003, width * 0.8);
  }
  // under each form, running out before the hollow; the fold there is sharper than the cloth's rows, so it stands a little off
  if (o.under) for (const double s : {1, -1}) line(s * 1.36 * a, y - 0.46 * down, s * 0.5 * a, y - 0.62 * down, -0.38 * down * (0.7 + 0.3 * k), width, 0.002, false);
}

void placket(Ctx& c, const Str& channel, double t0, double t1, double offset, int count) {
  ridge(c, channel, "torso", t0, t1, FRONT, 0.055, offset, 0.0015, 30);
  buttons(c, channel, t0 + (t1 - t0) * 0.08, t1 - (t1 - t0) * 0.04, count, FRONT, offset + 0.0015, 0.0055);
}

void weltPockets(Ctx& c, const Str& channel, double t, const Over& offset, double at, double length) {
  for (const double s : {1, -1}) piping(c, channel, "torso", [&](double f) { return V2{t + 0.045 * (f - 0.5), FRONT + s * (at + length * f)}; }, offset, 0.0035, 6);
}

Named<PartVariant> rolled(const List<Str>& tags, Opt<double> from) {
  PartVariant v{.label = "Sleeves rolled to the elbow", .from = from};
  if (includes(tags, "sleeves")) {
    List<Str> all = tags;
    for (Str& t : all) if (t == "sleeves") t = "halfsleeves";
    v.tags = all;
  }
  return {{"rolled", v}};
}
double rolledTo(Ctx& c) { return c.t.armL.m("elbow", -0.03); }

void sleeveRolls(Ctx& c, const Str& channel, const Str& ink, double to, double offset, double fat) {
  if (c.torn()) return;
  const double AL = c.t.armL.length;
  c.sides([&](Side side, double, SideBone) {
    const Tube& tube = c.tube("arm", side);
    for (const auto& [a, b, h] : List<V3>{{0.046, 0.004, 0.0052}, {0.036, 0.008, 0.0078}}) band(c, channel, tube, to - a / AL, to + b / AL, offset + 0.0004, h * fat);
    strokes(c, ink, tube, offset + 0.0033 + 0.0052 * fat, {{to - 0.03 / AL, to - 0.012 / AL, 40 * DEG, 150 * DEG}, {to - 0.006 / AL, to - 0.022 / AL, 200 * DEG, 310 * DEG}}, {.width = 0.002});
  });
}

void cuffs(Ctx& c, const Str& channel, double to, double offset, double width, double height) {
  const double L = c.t.armL.length;
  c.sides([&](Side side, double, SideBone) { band(c, channel, c.tube("arm", side), to - width / L, to + 0.003 / L, offset, height); });
}

List<Cover> armCover(double to) {
  return {
    {.tube = "armL", .from = 0, .to = to - 0.03},
    {.tube = "armR", .from = 0, .to = to - 0.03},
  };
}
Cover torsoCover(Ctx&, double hem, double upTo) { return {.tube = "torso", .from = hem + 0.012, .to = upTo}; }

void frontEdges(Ctx& c, const Str& channel, double hem, const Line& neck, double gap, double outer, double inner, const Ease& ease, double rows) {
  for (const double sgn : {1, -1}) {
    const double edge = FRONT + sgn * gap;
    loft(c.m(channel), c.t.torso, {
      .from = [=] { return hem; },
      .to = neck,
      .rows = round(rows * c.detail),
      .cols = 3,
      .theta = sgn > 0 ? V2{edge - 0.07, edge} : V2{edge, edge + 0.07},
      .offset = [=](double, double th, double tt) { return lerp(outer + ease(edge, tt), inner, smoothstep(0.012, 0.07, abs(th - edge))); },
    });
  }
}

void buttons(Ctx& c, const Str& channel, double t0, double t1, int count, double theta, double offset, double size) {
  const Tube& torso = c.t.torso;
  for (int i = 0; i < count; i++) {
    const double t = lerp(t0, t1, count == 1 ? 0.5 : double(i) / (count - 1));
    Vec3 p, n;
    torso.surf(t, theta, p, n);
    ball(c.m(channel), facing(p.clone().addScaledVector(n, offset), n, {size, size, size * 0.5}), skinAt(torso, t), {.rows = 4, .cols = 8});
  }
}

void openFront(Ctx& c, const OpenFront& o) {
  const Tube& t = c.t.torso;
  const Line shirtNeck = neckline(c, 0.004);
  // the shirt underneath, kept well inside the shell so it never shows through it
  const double S = LAYER.top - 0.003;
  if (o.shirtFront) {
    // only what shows: the front panel in the opening, and the tail below a short jacket
    bodice(c, "shirt", t.m("hips", 0.035), shirtNeck, S, V2{FRONT - o.shirtFront, FRONT + o.shirtFront}, 28, 8);
    if (o.shirtTail) c.loft("shirt", "torso", {.from = t.m("hips", 0.035), .to = o.hem + 0.03 / t.length, .steps = 5, .offset = S, .lipStart = 0.007});
  } else bodice(c, "shirt", t.m("hips", 0.035), shirtNeck, S);
  collarTrim(c, "shirt", shirtNeck, S, 0.012);
  placket(c, "shirt", t.m("hips", 0.04), shirtNeck(FRONT) - 0.012 / t.length, S);
  if (!o.collar) {
    // the shirt's own turned-down collar, open at the throat
    c.loft("shirt", "torso", {
      .from = t.m("neckBase", -0.03),
      .to = t.m("neckBase", 0.016),
      .steps = 6,
      .theta = V2{FRONT + 0.1, FRONT + TAU - 0.1},
      .offset = [=](double k, double thh) { return LAYER.top + (0.012 + 0.012 * near(thh, FRONT, 0.9)) * pow(1 - k, 1.5) + 0.002 * k; },
      .lipStart = 0.005,
    });
  }
  if (o.shirtSleeves) {
    const Fit sl = fitted(c, LAYER.top - 0.001, {.tight = 0.004, .slack = 0.005, .folds = 0.003});
    fittedSleeves(c, "shirt", o.shirtSleeves, sl, {.ink = "ink", .neck = shirtNeck});
    cuffs(c, "shirt", o.shirtSleeves, sl(0, o.shirtSleeves) - 0.001, 0.03, 0.004);
  }
  const Line line = o.line ? o.line : Line([at = t.m("neckBase", -0.012)] { return at; });
  const V2 th{FRONT + o.gap, FRONT + TAU - o.gap};
  const Ease ez = o.ease ? o.ease : Ease([] { return 0.0; });
  const double offset = o.offset, collar = o.collar;
  const Fit fit = [=](double thh, double tt) { return offset + ez(thh, tt); };
  bodice(c, "main", o.hem, line, [=](double, double thh, double tt) { return fit(thh, tt); }, th, o.rows);
  bodyLines(c, "ink", fit, o.hem + (o.hemBand ? 0.045 / t.length : 0), {.front = o.gap + 0.06, .armpit = o.sleeveTo != 0});
  // centre-back seam
  strokes(c, "ink", "torso", fit, {{o.hem + (o.hemBand ? 0.05 : 0.01) / t.length, t.m("shoulder", o.sleeveTo ? -0.05 : -0.02), BACK, BACK}}, {.width = 0.0018, .taper = false});
  frontEdges(c, "main", o.hem, line, o.gap, o.offset, LAYER.top, ez, o.rows);
  if (o.hemBand) band(c, "trim", "torso", o.hem, o.hem + 0.045 / t.length, o.offset - 0.002, 0.005, {.theta = th, .offset = [=](double k, double thh, double tt) { return offset - 0.002 + ez(thh, tt) + 0.005 * sqrt(max(0, sin(PI * k))); }});
  if (o.sleeveTo) {
    const Fit sl = fitted(c, orElse(o.sleeveOffset, o.offset - 0.004), {.tight = 0.0035, .slack = 0.005, .folds = 0.004});
    fittedSleeves(c, "main", o.sleeveTo, sl, {.ink = "ink", .neck = line});
    cuffs(c, o.cuffChannel, o.sleeveTo, sl(0, o.sleeveTo) - 0.0015, 0.042, 0.0065);
    // yoke seams across the back and down from the shoulders at the front
    const double yoke = t.m("shoulder", -0.05);
    strokes(c, "ink", "torso", fit, {{yoke, yoke, BACK - 1.05, BACK + 1.05}}, {.width = 0.002, .taper = false, .n = 12});
    torsoStrokes(c, "ink", fit, {{yoke - 0.012 / t.length, yoke + 0.004 / t.length, o.gap + 0.07, 1.0}}, {.width = 0.002, .taper = false});
  }
  if (o.collar) {
    // a turned-down collar: stands at the neck, rolls outward, open at the front
    const double cg = o.gap * 0.55;
    c.loft("trim", "torso", {
      .from = [t = &t](double thh) { return t->m("neckBase", -0.036 - 0.03 * near(thh, FRONT, 1.1)); },
      .to = t.m("neckBase", 0.016),
      .steps = 6,
      .theta = V2{FRONT + cg, FRONT + TAU - cg},
      // the leaf lies on the shoulders; only its fold stands a little proud of the neck
      .offset = [=](double k, double thh) { return offset - 0.003 + 0.35 * collar * sin(PI * pow(k, 0.8)) * (1 + 0.4 * near(thh, FRONT, 1.2)) + 0.003 * k; },
      .lipStart = 0.005,
    });
  }
}

namespace {

/** `[one, ...more]`, and the covers of briefs between them where there are any. */
List<Cover> all(const Cover& one, const List<Cover>& more = {}, const List<Cover>& last = {}) {
  List<Cover> l{one};
  l.insert(l.end(), more.begin(), more.end());
  l.insert(l.end(), last.begin(), last.end());
  return l;
}

void bring() {
  // ---- shirts -----------------------------------------------------------------------

  registerPart({
    .id = "tee",
    .slot = "top",
    .filed = filed("modern scifi wasteland"),
    .label = "T-shirt",
    .tags = {"ease", "halfsleeves"},
    .channels = {{"main", {.label = "Fabric", .color = "#d9534a"}}, {"trim", {.label = "Collar", .color = "#f2efe8", .kind = "knit"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Line neck = neckline(c);
      const double hem = t.m("hips", 0.03);
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return LAYER.top + ease(th, tt); };
      bodice(c, "main", hem, neck, [=](double, double th, double tt) { return fit(th, tt); });
      band(c, "main", "torso", hem, hem + 0.02 / t.length, LAYER.top + 0.0005, 0.002);
      collarTrim(c, "trim", neck, LAYER.top);
      bodyLines(c, "ink", fit, hem);
      // short sleeves that hug the arm, with a stitched hem
      const double end = c.t.armL.m("bicep", 0.02);
      const Fit sl = fitted(c, LAYER.top - 0.001, {.tight = 0.003, .slack = 0});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      cuffs(c, "main", end, sl(0, end) + 0.0005, 0.018, 0.002);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.03), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("bicep", 0.02))); },
  });

  registerPart({
    .id = "longsleeve",
    .slot = "top",
    .filed = filed("modern scifi wasteland"),
    .label = "Sweater",
    .tags = {"ease", "sleeves"},
    .channels = {{"main", {.label = "Knit", .color = "#4f7f8a", .kind = "knit"}}, {"trim", {.label = "Ribbing", .color = "#3a626b", .kind = "knit"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const Line neck = neckline(c, -0.006);
      const double hem = t.m("hips", 0.02);
      const Ease ease = torsoEase(c);
      const Fit fit = [=](double th, double tt) { return LAYER.top + 0.002 + ease(th, tt); };
      bodice(c, "main", hem, neck, [=](double, double th, double tt) { return fit(th, tt); });
      band(c, "trim", "torso", hem, t.m("hips", 0.06), LAYER.top + 0.001, 0.004, {.offset = [=](double k, double th, double tt) { return LAYER.top + 0.001 + ease(th, tt) + 0.004 * sqrt(max(0, sin(PI * k))); }});
      collarTrim(c, "trim", neck, LAYER.top + 0.002, 0.02);
      bodyLines(c, "ink", fit, t.m("hips", 0.06));
      const double wrist = arm.m("wrist", -0.012);
      const Fit sl = fitted(c, LAYER.top + 0.001, {.tight = 0.004, .slack = 0.005, .folds = 0.0035});
      fittedSleeves(c, "main", wrist, sl, {.ink = "ink", .neck = neck});
      cuffs(c, "trim", wrist, sl(0, wrist) - 0.0015, 0.035, 0.0045);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.02), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "tank",
    .slot = "top",
    .filed = filed("modern scifi wasteland"),
    .label = "Tank top",
    .tags = {"lowneck", "fitted"},
    .channels = {{"main", {.label = "Fabric", .color = "#e8e4dc", .kind = "knit"}}, {"trim", {.label = "Binding", .color = "#c9c3b6"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const StrapLine line = strapLine(c);
      const double hem = t.m("hips", 0.035);
      // a ribbed vest, skin tight (but clear of the chest it is stretched over)
      const double O = LAYER.top - 0.0005;
      // the hem hangs just clear of a belt
      const Fit fit = [=, b0 = t.m("belt", 0.0), b1 = t.m("belt", 0.07)](double, double tt) { return O + 0.0045 * (1 - smoothstep(b0, b1, tt)); };
      bodice(c, "main", hem, line, [=](double, double th, double tt) { return fit(th, tt); });
      collarTrim(c, "trim", line, O, 0.013);
      band(c, "trim", "torso", hem, hem + 0.018 / L, O + 0.005, 0.0022);
      bodyLines(c, "ink", fit, hem + 0.018 / L, {.armpit = false});
      // pulled tight across the chest (a bust has lines of its own, from bodyLines) and into the small of the back
      if (!c.rig.bust)
        torsoStrokes(c, "ink", fit, {
          // (from under the binding of the armhole)
          {t.m("chest", 0.012), t.m("chest", -0.012), 1.0, 0.45},
          {t.m("ribs", 0.03), t.m("ribs", 0.015), 1.25, 0.55},
        });
      torsoStrokes(c, "ink", fit, {{t.m("ribs", 0.04), t.m("ribs", 0.015), 1.2, 0.4}}, {}, BACK);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.035), c.t.torso.m("chest", -0.03))); },
  });

  registerPart({
    .id = "crop",
    .slot = "top",
    .filed = filed("modern"),
    .label = "Crop top",
    .tags = {"cropped", "fitted"},
    .channels = {{"main", {.label = "Fabric", .color = "#e3a23c"}}, {"trim", {.label = "Trim", .color = "#f4e9d2"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Line neck = neckline(c, 0.02);
      const double hem = t.m("ribs", 0.0);
      const double O = LAYER.top - 0.003;
      const Fit fit = [=] { return O; };
      bodice(c, "main", hem, neck, O);
      // a broad elastic hem and a bound neck
      band(c, "trim", "torso", hem, t.m("ribs", 0.032), O - 0.0005, 0.0045);
      collarTrim(c, "trim", neck, O, 0.012);
      torsoStrokes(c, "ink", fit, {{t.m("ribs", 0.034), t.m("chest", 0.07), PI / 2, PI / 2}}, {.width = 0.0018, .taper = false});
      torsoStrokes(c, "ink", fit, {
        {t.m("chest", 0.085), t.m("chest", 0.05), 1.38, 0.8},
        {t.m("ribs", 0.075), t.m("ribs", 0.05), 1.25, 0.5},
      });
      torsoStrokes(c, "ink", fit, {{t.m("chest", 0.08), t.m("chest", 0.045), 1.35, 0.7}}, {}, BACK);
      bustLines(c, "ink", fit);
      // cap sleeves, cut close, with a turned cuff
      const double end = c.t.armL.m("shoulder", 0.085);
      const Fit sl = fitted(c, O + 0.0005, {.tight = 0.002, .slack = 0});
      fittedSleeves(c, "main", end, sl, {.ink = "ink", .neck = neck});
      cuffs(c, "trim", end, sl(0, end) + 0.0005, 0.016, 0.003);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("ribs"), c.t.torso.m("collar", -0.045)), armCover(c.t.armL.m("shoulder", 0.085))); },
  });

  // ---- outerwear ----------------------------------------------------------------------

  registerPart({
    .id = "hoodie",
    .slot = "top",
    .filed = filed("modern wasteland"),
    .label = "Hoodie",
    .tags = {"outer", "ease", "thicksleeves"},
    .channels = {{"main", {.label = "Fleece", .color = "#5b6b8c", .kind = "knit"}}, {"trim", {.label = "Ribbing & cords", .color = "#e6e2d8", .kind = "knit"}}, {"pocket", {.label = "Pocket", .color = "#52617f", .kind = "knit"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const Tube& arm = c.t.armL;
      const double L = t.length;
      const Line neck = neckline(c, 0.01);
      const double hem = t.m("hips", 0.0);
      const double O = LAYER.outer;
      // a body that follows the torso and breaks over a ribbed hem
      const Ease ease = torsoEase(c);
      const double hemTop = t.m("hips", 0.045);
      const Fit fit = [=](double th, double tt) { return O + ease(th, tt) - 0.007 * (1 - smoothstep(hem, hemTop, tt)) + 0.0035 * sin(PI * smoothstep(hemTop, hemTop + 0.07 / L, tt)); };
      bodice(c, "main", hem, neck, [=](double, double th, double tt) { return fit(th, tt); });
      band(c, "trim", "torso", hem - 0.002, hemTop, O - 0.009, 0.005);
      bodyLines(c, "ink", fit, hemTop);
      const double wrist = arm.m("wrist", -0.01);
      const Fit sl = fitted(c, O - 0.003, {.tight = 0.0035, .slack = 0.006, .folds = 0.004});
      fittedSleeves(c, "main", wrist, sl, {.ink = "ink", .neck = neck});
      cuffs(c, "trim", wrist, sl(0, wrist) - 0.002, 0.035, 0.005);
      // kangaroo pocket: a flat sewn panel with slanted openings
      c.loft("pocket", "torso", {
        .from = t.m("hips", 0.05),
        .to = t.m("waist", 0.02),
        .cols = 10,
        .steps = 6,
        .theta = V2{FRONT - 0.62, FRONT + 0.62},
        .offset = [=](double k, double th, double tt) { return fit(th, tt) - 0.002 + 0.008 * pow(max(0, near(th, FRONT, 0.62 - 0.2 * k) * sin(PI * k)), 0.22); },
      });
      // the hood, lying on the back, and its thick rim around the neck
      Vec3 p, n;
      t.surf(t.m("collar", -0.005), BACK, p, n);
      const double w = t.ring(t.m("shoulder")).r[0];
      const Skin& chest = c.rigid(Chest);
      ball(c.m("main"), xf({0, p.y + 0.012, p.z - 0.03}, {0.5, 0, 0}, {w * 0.74, 0.062, 0.058}), chest, {
        .rows = 10,
        .cols = 16,
        .warp = [](Vec3& q) {
          // a soft sagging pouch: flat against the back, heavier at the bottom
          if (q.z > 0) q.z *= 0.5;
          q.y -= 0.25 * (1 - q.x * q.x);
        },
      });
      c.loft("main", "torso", {
        .from = [=](double th) { return neck(th) - 0.016 / L; },
        .to = [=](double th) { return neck(th) + (0.014 + 0.012 * near(th, BACK, 1.6)) / L; },
        .steps = 6,
        .offset = [=](double k, double th) { return O - 0.004 + (0.012 + 0.01 * near(th, BACK, 1.8)) * sqrt(sin(PI * min(1, k * 1.15))); },
        .lipEnd = 0.012,
      });
      // drawstrings
      for (const double sgn : {1, -1}) {
        List<Vec3> pts;
        for (int i = 0; i <= 5; i++) {
          const double tt = neck(FRONT) - (0.004 + i * 0.02) / L;
          t.surf(tt, FRONT + sgn * (0.2 - 0.012 * i), p, n);
          pts.push_back(p.clone().addScaledVector(n, O + 0.005));
        }
        const Skin tips = skinAt(t, neck(FRONT) - 0.06 / L);
        sweep(c.m("trim"), pts, [](double f) { return f > 0.86 ? 0.0052 : 0.003; }, tips, {.cols = 6, .caps = true});
      }
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.0), c.t.torso.m("collar", -0.04)), armCover(c.t.armL.m("wrist", -0.01))); },
  });

  registerPart({
    .id = "jacket",
    .slot = "top",
    .filed = filed("machine europe | modern wasteland"),
    .label = "Bomber jacket",
    .keeps = INSIDE_POCKETS,
    .tags = {"outer", "open", "ease", "thicksleeves"},
    .channels = {
      {"main", {.label = "Jacket", .color = "#5c4630", .kind = "leather"}},
      {"trim", {.label = "Collar & ribbing", .color = "#2e2a26", .kind = "knit"}},
      {"shirt", {.label = "Shirt", .color = "#e7e3da"}},
      {"zip", {.label = "Zip", .color = "#b8b4a8", .kind = "metal"}},
      {"panel", {.label = "Shoulder & elbow panels", .color = "#3d2e1f", .kind = "leather"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double O = LAYER.outer;
      const double gap = 0.3;
      const double hem = t.m("belt", -0.02);
      const Ease ease = torsoEase(c);
      const Tube& arm = c.t.armL;
      openFront(c, {.hem = hem, .gap = gap, .offset = O, .sleeveTo = arm.m("wrist", -0.012), .sleeveOffset = O - 0.004, .collar = 0.034, .hemBand = true, .ease = ease, .rows = 22, .shirtFront = gap + 0.5, .shirtTail = true});
      for (const double s : {1, -1}) insidePocket(c, t.m("chest", -0.03), FRONT + s * (gap + 0.03), O + ease(FRONT + s * (gap + 0.03), t.m("chest", -0.03)));
      // reinforced panels: a pad on each shoulder, a patch on each elbow, a zipped pocket on the left sleeve
      const Fit sl = fitted(c, O - 0.004, {.tight = 0.0035, .slack = 0.005});
      c.sides([&](Side side, double sgn, SideBone) {
        const Tube& tube = c.tube("arm", side);
        patch(c, "panel", tube, arm.m("shoulder", 0.03), arm.m("shoulder", 0.1), 35 * DEG, 145 * DEG, [=](double, double th, double tt) { return sl(th, tt) + 0.001; }, 0.0045, 5);
        patch(c, "panel", tube, arm.m("elbow", -0.045), arm.m("elbow", 0.055), 125 * DEG, 235 * DEG, [=](double, double th, double tt) { return sl(th, tt) + 0.001; }, 0.0035, 6);
        if (sgn > 0) {
          patch(c, "panel", tube, arm.m("bicep", -0.012), arm.m("bicep", 0.05), 40 * DEG, 110 * DEG, [=](double, double th, double tt) { return sl(th, tt); }, 0.004, 5);
          strokes(c, "zip", tube, [&](double th, double tt) { return sl(th, tt) + 0.0045; }, {{arm.m("bicep", -0.004), arm.m("bicep", 0.042), 62 * DEG, 62 * DEG}}, {.width = 0.0016, .taper = false});
        }
      });
      // zip tape down both edges, with the pull hanging at the bottom of one
      const double zipTop = t.m("neckBase", -0.02);
      for (const double s : {1, -1}) ridge(c, "zip", "torso", hem, zipTop, FRONT + s * (gap + 0.03), 0.03, [=](double, double th, double tt) { return O + ease(th, tt); }, 0.0012, 30);
      Vec3 p, n;
      t.surf(hem + 0.05 / t.length, FRONT + gap + 0.03, p, n);
      ball(c.m("zip"), facing(p.clone().addScaledVector(n, O + 0.004), n, {0.004, 0.011, 0.002}), skinAt(t, hem), {.rows = 4, .cols = 6});
      weltPockets(c, "trim", t.m("belt", 0.07), [&](double th, double tt) { return O + ease(th, tt) + 0.0005; }, 0.62, 0.26);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.035), c.t.torso.m("collar", -0.025)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "vest",
    .slot = "top",
    .filed = filed("steam machine europe | modern wasteland"),
    .label = "Waistcoat",
    .tags = {"outer", "open", "sleeves"},
    .channels = {{"main", {.label = "Vest", .color = "#6e3b2f"}}, {"shirt", {.label = "Shirt", .color = "#efe9dc"}}, {"trim", {.label = "Buttons", .color = "#d2b56a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double O = LAYER.outer - 0.0015;
      // cut away for the arms, and in a deep V at the front like a tailored waistcoat
      const Line line = [t = &t](double th) {
        double dd = mod(abs(th - FRONT), TAU);
        if (dd > PI) dd = TAU - dd;
        return t->m("collar", 0.012 - 0.13 * (near(th, 0, 1.0) + near(th, PI, 1.0)) - 0.2 * max(0, 1 - dd / 0.8) - 0.012 * near(th, BACK, 0.9));
      };
      // it stands a little proud round the armholes, over the shirt's sleeve heads
      const Ease ease = [c0 = t.m("chest", -0.02), c1 = t.m("chest", 0.05)](double th, double tt) { return 0.008 * (near(th, 0, 1.25) + near(th, PI, 1.25)) * smoothstep(c0, c1, tt); };
      openFront(c, {.hem = t.m("belt", -0.015), .gap = 0.16, .offset = O, .line = line, .shirtSleeves = c.t.armL.m("wrist", -0.012), .ease = ease, .rows = 34});
      buttons(c, "trim", t.m("belt", 0.02), t.m("ribs", 0.03), 3, FRONT - 0.2, O + 0.001);
      weltPockets(c, "main", t.m("belt", 0.05), O + 0.0005, 0.42, 0.3);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.035), c.t.torso.m("collar", -0.025)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "coat",
    .slot = "top",
    .filed = filed("renaissance-machine europe | modern wasteland"),
    .label = "Long coat",
    .keeps = INSIDE_POCKETS,
    .tags = {"outer", "open", "skirted", "swept", "thicksleeves"},
    .channels = {{"main", {.label = "Coat", .color = "#3c4350", .kind = "felt"}}, {"trim", {.label = "Collar & cuffs", .color = "#2a2f39"}}, {"shirt", {.label = "Shirt", .color = "#d8d2c4"}}, {"buttons", {.label = "Buttons", .color = "#b9a36a", .kind = "metal"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double O = LAYER.outer;
      const double gap = 0.26;
      const double waistY = t.sOf(t.m("waist", -0.02));
      openFront(c, {.hem = t.m("waist", -0.03), .gap = gap, .offset = O, .sleeveTo = c.t.armL.m("wrist", -0.012), .sleeveOffset = O - 0.004, .collar = 0.048, .rows = 18, .shirtFront = gap + 0.5});
      for (const double s : {1, -1}) insidePocket(c, t.m("chest", -0.03), FRONT + s * (gap + 0.03), O);
      // tails to the knee, open at the front
      const SkirtOpts tails{.top = waistY, .hem = c.d.hipY - c.d.legU - 0.02, .offset = O, .flare = 0.34, .pleats = 5, .pleatDepth = 0.012, .theta = V2{FRONT + gap, FRONT + TAU - gap}, .cols = 36, .stiff = 0.05, .blend = V2{0.07, -0.03}, .clear = 0.046, .seat = 0.09, .sweep = 1};
      skirt(c, "main", tails);
      // the back vent and the folds that hang from the belt
      skirtLines(c, "ink", tails, {BACK}, {0.3, 0.98}, 0.006);
      skirtLines(c, "ink", tails, {BACK - 0.62, BACK + 0.62, BACK - 1.3, BACK + 1.3}, {0.08, 0.8});
      band(c, "trim", "torso", t.m("waist", -0.045), t.m("waist", 0.0), O - 0.001, 0.005, {.theta = V2{FRONT + gap, FRONT + TAU - gap}});
      buttons(c, "buttons", t.m("waist", 0.03), t.m("chest", -0.02), 3, FRONT + gap + 0.09, O + 0.001, 0.009);
      // epaulettes buttoned down on the shoulders
      const Tube& arm = c.t.armL;
      c.sides([&](Side side, double, SideBone) { patch(c, "trim", c.tube("arm", side), arm.m("shoulder", -0.012), arm.m("shoulder", 0.05), 68 * DEG, 112 * DEG, O - 0.002, 0.004, 4); });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.035), c.t.torso.m("collar", -0.025)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  registerPart({
    .id = "duster",
    .slot = "top",
    .filed = filed("steam machine frontier | modern wasteland"),
    .label = "Duster coat",
    .about = "A long, light coat of canvas to the middle of the calf, open in front, with a broad collar and a half belt behind; drovers, coach drivers, drifters, anyone a long time on a dusty road.",
    .walks = {"traveller", "rogue", "labourer"},
    .keeps = INSIDE_POCKETS,
    .tags = {"outer", "open", "skirted", "swept", "sleeved", "thicksleeves"},
    .channels = {{"main", {.label = "Canvas", .color = "#9a8563"}}, {"trim", {.label = "Collar, cuffs & flaps", .color = "#6e5a40"}}, {"shirt", {.label = "Shirt", .color = "#cfc6b2"}}, {"buttons", {.label = "Buttons", .color = "#4a3a2a", .kind = "plastic"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double O = LAYER.outer - 0.002;
      const double gap = 0.3;
      const V2 open{FRONT + gap, FRONT + TAU - gap};
      const double waistY = t.sOf(t.m("waist", -0.02));
      openFront(c, {.hem = t.m("waist", -0.03), .gap = gap, .offset = O, .sleeveTo = c.t.armL.m("wrist", -0.012), .sleeveOffset = O - 0.004, .collar = 0.056, .rows = 18, .shirtFront = gap + 0.5});
      for (const double s : {1, -1}) insidePocket(c, t.m("chest", -0.03), FRONT + s * (gap + 0.03), O);
      // Tails to the middle of the calf. Light cloth: it goes with the legs and has few folds, and its fronts hang
      // further apart than a coat's, so that a stride opens them and does not carry them.
      const SkirtOpts tails{.top = waistY, .hem = c.d.hipY - c.d.legU - 0.5 * c.d.legL, .offset = O, .flare = 0.3, .pleats = 4, .pleatDepth = 0.01, .theta = open, .cols = 40, .stiff = 0, .blend = V2{0.07, -0.03}, .clear = 0.04, .seat = 0.09, .sweep = 1};
      skirt(c, "main", tails);
      // the vent a rider's coat is cut with behind, and the folds that hang from the belt
      skirtLines(c, "ink", tails, {BACK}, {0.22, 0.99}, 0.006);
      skirtLines(c, "ink", tails, {BACK - 0.62, BACK + 0.62, BACK - 1.3, BACK + 1.3}, {0.06, 0.7});
      // the waist seam, and a half belt buttoned across the back
      band(c, "main", "torso", t.m("waist", -0.042), t.m("waist", -0.006), O - 0.0015, 0.003, {.theta = open});
      band(c, "trim", "torso", t.m("waist", -0.05), t.m("waist", 0.0), O, 0.0055, {.cols = 14, .theta = V2{BACK - 0.85, BACK + 0.85}});
      for (const double s : {1, -1}) buttons(c, "buttons", t.m("waist", -0.025), t.m("waist", -0.025), 1, BACK + s * 0.7, O + 0.0055, 0.009);
      buttons(c, "buttons", t.m("waist", 0.03), t.m("chest", -0.02), 3, FRONT + gap + 0.09, O + 0.001, 0.009);
      // a deep pocket on each hip under a flap, sewn on: its sides and its foot are seams
      for (const double s : {1, -1}) {
        const double a = FRONT + s * 0.98;
        skirt(c, "trim", tails.with({.theta = V2{a - 0.31, a + 0.31}, .cols = 6, .range = V2{0.15, 0.2}, .extra = 0.0035, .lip = 0}));
        skirt(c, "ink", tails.with({.theta = V2{a - 0.29, a + 0.29}, .cols = 6, .range = V2{0.33, 0.337}, .extra = 0.0015, .lip = 0}));
        skirtLines(c, "ink", tails, {a - 0.29, a + 0.29}, {0.2, 0.335}, 0.004);
      }
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.035), c.t.torso.m("collar", -0.025)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  // ---- armour -------------------------------------------------------------------------

  registerPart({
    .id = "plate",
    .slot = "top",
    .filed = filed("medieval renaissance europe"),
    .label = "Plate armour",
    .tags = {"armor", "skirted"},
    .channels = {
      {"main", {.label = "Plate", .color = "#9aa3ad", .kind = "metal"}},
      {"trim", {.label = "Trim & rivets", .color = "#c9a94e", .kind = "metal"}},
      {"under", {.label = "Mail / cloth", .color = "#4b505a"}},
      {"strap", {.label = "Straps", .color = "#4a3524", .kind = "leather"}},
      {"ink", {.label = "Engraved lines", .color = "#3a3f47", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      // armour dents and rusts; the cloth under it is held together by the plates
      c.whole();
      const Tube& t = c.t.torso;
      const double L = t.length;
      const Tube& arm = c.t.armL;
      const double AL = arm.length;
      const double A = LAYER.armor;
      // gambeson: sleeves and the strip between cuirass and trousers
      const double wrist = arm.m("wrist", -0.012);
      const double U = LAYER.top - 0.003;
      const Fit usl = fitted(c, U, {.tight = 0.002, .slack = 0.004, .folds = 0.003});
      fittedSleeves(c, "under", wrist, usl);
      cuffs(c, "under", wrist, U, 0.03, 0.003);
      c.loft("under", "torso", {.from = t.m("hips", 0.03), .to = t.m("waist", 0.0), .offset = LAYER.top, .lipStart = 0.006});
      // cuirass: a breastplate with a sharp keel, overlapping the plackart below the ribs
      const double c0 = t.m("belt", 0.0);
      const double c1 = t.m("collar", 0.004);
      const double lap = t.m("ribs", 0.012);
      const Fit plate = [=](double th, double tt) {
        const double k = (tt - c0) / (c1 - c0);
        const double keel = pow(near(th, FRONT, 0.5), 1.6) * sin(PI * min(1, k * 1.1));
        const double upper = smoothstep(lap - 0.006 / L, lap + 0.004 / L, tt + (0.03 / L) * near(th, FRONT, 0.9) + (0.02 / L) * near(th, BACK, 0.9));
        return A - 0.004 + 0.012 * keel + 0.006 * smoothstep(0.25, 0, k) + 0.006 * upper;
      };
      c.loft("main", "torso", {.from = c0, .to = c1, .rows = 56, .cols = 48, .offset = [=](double, double th, double tt) { return plate(th, tt); }, .lipStart = 0.01, .lipEnd = 0.008});
      // engraved borders: the lap of the breastplate, the arm openings, a line either side of the keel
      const Fit edge = [=](double th, double tt) { return plate(th, tt) + 0.001; };
      strokes(c, "ink", "torso", edge, {
        {lap + 0.022 / L, lap - 0.012 / L, FRONT + 1.5, FRONT},
        {lap - 0.012 / L, lap + 0.022 / L, FRONT, FRONT - 1.5},
        {lap + 0.03 / L, lap + 0.004 / L, BACK - 1.4, BACK},
        {lap + 0.004 / L, lap + 0.03 / L, BACK, BACK + 1.4},
      }, {.width = 0.0022, .taper = false, .n = 10});
      torsoStrokes(c, "ink", edge, {{t.m("chest", -0.03), t.m("chest", 0.09), 0.2, 0.34}}, {.width = 0.002});
      band(c, "trim", "torso", t.m("belt", -0.004), t.m("belt", 0.03), A + 0.002, 0.006);
      rivets(c, "trim", "torso", lap + 0.036 / L, spread(FRONT - 1.25, FRONT + 1.25, 7), [&](double th, double tt) { return plate(th, tt) + 0.0015; }, 0.0042);
      // straps and buckles at the sides, where breast and back plates close
      for (const double s : {0.0, PI}) {
        for (const double dy : {0.05, 0.13}) {
          const double tt = t.m("waist", dy);
          band(c, "strap", "torso", tt - 0.011 / L, tt + 0.011 / L, 0, 0, {.cols = 5, .theta = V2{s - 0.34, s + 0.34}, .offset = [=](double k, double th, double t2) { return plate(th, t2) + 0.0015 + 0.002 * pow(max(0, sin(PI * k)), 0.3); }});
          rivets(c, "trim", "torso", tt, {s + (s ? -0.2 : 0.2)}, [&](double th, double t2) { return plate(th, t2) + 0.004; }, 0.006);
        }
      }
      // gorget: two lames
      c.loft("main", "torso", {.from = t.m("collar", -0.014), .to = t.m("neckBase", 0.006), .steps = 4, .offset = [=](double k) { return A - 0.012 + 0.01 * (1 - k) + 0.004 * k * k; }, .lipEnd = 0.007});
      c.loft("main", "torso", {.from = t.m("neckBase", -0.004), .to = t.m("neckBase", 0.026), .steps = 4, .offset = [=](double k) { return A - 0.017 + 0.007 * k * k; }, .lipStart = 0.006, .lipEnd = 0.008});
      band(c, "trim", "torso", t.m("neckBase", 0.012), t.m("neckBase", 0.03), A - 0.012, 0.004);
      // tassets: overlapping hard lames
      const double top = t.sOf(t.m("belt", 0.012));
      const SkirtOpts shape{.top = top, .hem = c.d.hipY - 0.13, .offset = A - 0.004, .flare = 0.14, .pleats = 6, .pleatDepth = 0.014, .sharp = true, .rows = 6, .cols = 36, .stiff = 0.35, .clear = 0.036, .room = false};
      skirt(c, "main", shape);
      skirt(c, "trim", shape.with({.range = V2{0.84, 1}, .extra = 0.003}));
      skirt(c, "ink", shape.with({.range = V2{0.3, 0.345}, .extra = 0.0016, .lip = 0}));
      skirt(c, "ink", shape.with({.range = V2{0.56, 0.605}, .extra = 0.0016, .lip = 0}));
      // arms: layered pauldrons, plates on the upper arm and forearm, a cop on the elbow
      const double r = arm.ring(arm.m("shoulder")).r[2];
      const Dims& d = c.d;
      c.sides([&](Side side, double sgn, SideBone bone) {
        const Tube& tube = c.tube("arm", side);
        const Skin mix = skin({{bone("Deltoid"), 0.6}, {bone("Shoulder"), 0.4}});
        const double R = r + A + 0.01;
        const auto dome = [](Vec3& q) {
          if (q.y < 0) q.y *= 0.4;
          // a ridge over the top, front to back
          q.y += 0.1 * max(0, 1 - abs(q.x) * 3.5) * max(0, q.y);
        };
        ball(c.m("main"), xf({sgn * (d.shX + 0.006), d.shoulderY + 0.01, 0}, {0, 0, -sgn * 0.3}, {R * 1.1, R * 0.92, R * 1.14}), mix, {.rows = 10, .cols = 16, .warp = dome});
        // two lames under the dome, each flaring over the next
        const auto lame = [&](double f0, double f1, double base) {
          c.loft("main", tube, {.from = arm.m("shoulder", f0), .to = arm.m("shoulder", f1), .steps = 4, .offset = [=](double k) { return base + 0.007 * k * k; }, .lipStart = 0.006, .lipEnd = 0.007});
        };
        lame(0.03, 0.082, A - 0.009);
        lame(0.07, 0.122, A - 0.014);
        band(c, "trim", tube, arm.m("shoulder", 0.108), arm.m("shoulder", 0.124), A - 0.007, 0.002);
        rivets(c, "trim", tube, arm.m("shoulder", 0.062), {40 * DEG, 90 * DEG, 140 * DEG}, A - 0.0025, 0.004);
        // rerebrace and vambrace, strapped on
        const auto plateOn = [&](double t0, double t1, double base, double flare) {
          c.loft("main", tube, {.from = t0, .to = t1, .rows = 20, .offset = [=](double k, double th) { return base + flare * (1 - k) * (1 - k) + 0.004 * pow(near(th, 180 * DEG, 0.5), 2); }, .lipStart = 0.006, .lipEnd = 0.006});
          band(c, "trim", tube, t0, t0 + 0.012 / AL, base + flare + 0.0005, 0.002);
          band(c, "trim", tube, t1 - 0.012 / AL, t1, base + 0.0005, 0.002);
          const double mid = (t0 + t1) / 2;
          band(c, "strap", tube, mid - 0.008 / AL, mid + 0.008 / AL, base + 0.0045, 0.0015, {.cols = 5, .theta = V2{-60 * DEG, 60 * DEG}});
        };
        plateOn(arm.m("bicep", -0.005), arm.m("elbow", -0.04), LAYER.top + 0.004, 0.003);
        plateOn(arm.m("elbow", 0.045), arm.m("wrist", -0.05), LAYER.top + 0.005, 0.006);
        // couter: a pointed cop on the back of the elbow, with a wing on the outside
        const double et = arm.m("elbow");
        Vec3 q, m;
        tube.surf(et, 180 * DEG, q, m);
        const double er = 0.04 * pow(c.rig.params.arms, 0.6);
        const Skin es = skinAt(tube, et);
        ball(c.m("main"), facing(q.clone().addScaledVector(m, -0.014), m, {er * 1.15, er, er * 0.85}), es, {.rows = 7, .cols = 12, .warp = [](Vec3& q) { q.z += 0.35 * max(0, q.z) * max(0, 1 - 2.2 * hyp(q.x, q.y)); }});
        ball(c.m("trim"), facing(q.clone().addScaledVector(m, er * 0.78), m, {er * 0.22, er * 0.22, er * 0.16}), es, {.rows = 4, .cols = 8});
        tube.surf(et, 90 * DEG, q, m);
        ball(c.m("main"), facing(q.clone().addScaledVector(m, 0.004), m, {er * 0.95, er * 0.8, er * 0.22}), es, {.rows = 5, .cols = 10});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("hips", 0.03), c.t.torso.m("collar", -0.02)), armCover(c.t.armL.m("wrist", -0.012))); },
  });

  // ---- long garments ------------------------------------------------------------------

  registerPart({
    .id = "robe",
    .slot = "top",
    .filed = filed("ancient medieval renaissance"),
    .label = "Robe",
    .tags = {"outer", "skirted", "thicksleeves"},
    .channels = {{"main", {.label = "Cloth", .color = "#4a3a7a"}}, {"trim", {.label = "Trim", .color = "#d9b95a"}}, {"sash", {.label = "Sash", .color = "#8c2f3f"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const Tube& arm = c.t.armL;
      const double AL = arm.length;
      const double O = LAYER.outer - 0.004;
      const Fit fit = [=] { return O; };
      const Line neck = vneck(c, 0.075, 0.6);
      const double waist = t.m("waist", -0.03);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, O);
      collarTrim(c, "trim", neck, O, 0.022);
      // wrapped left over right: the trimmed edge runs on from the neck to the sash, and down the skirt to the hem
      const double wrap = FRONT - 0.3;
      piping(c, "trim", "torso", [&](double f) { return V2{lerp(neck(FRONT) - 0.004 / L, waist + 0.02 / L, f), lerp(FRONT, wrap, pow(f, 0.8))}; }, O + 0.001, 0.0055, 8, 6);
      torsoStrokes(c, "ink", fit, {{waist + 0.03 / L, t.m("chest", 0.07), PI / 2, PI / 2}}, {.width = 0.0018, .taper = false});
      torsoStrokes(c, "ink", fit, {
        {t.m("chest", 0.085), t.m("chest", 0.045), 1.38, 0.75},
        {t.m("waist", 0.07), t.m("waist", 0.035), 1.3, 0.55},
        {t.m("waist", 0.115), t.m("waist", 0.09), 1.2, 0.7},
      });
      torsoStrokes(c, "ink", fit, {{t.m("chest", 0.08), t.m("chest", 0.04), 1.35, 0.7}, {t.m("waist", 0.08), t.m("waist", 0.04), 1.3, 0.45}}, {}, BACK);
      const double yoke = t.m("shoulder", -0.045);
      strokes(c, "ink", "torso", fit, {{yoke, yoke, BACK - 1.05, BACK + 1.05}}, {.width = 0.002, .taper = false, .n = 12});
      // the skirt hangs in a few heavy knife folds
      // the back stays with the hips over the seat: passed to the legs at the hip joint, a stride brought the trousers' seat through it
      const SkirtOpts shape = ownThigh({.top = t.sOf(waist), .hem = 0.06, .offset = O, .flare = 0.3, .pleats = 6, .pleatDepth = 0.04, .sharp = true, .cols = 48, .bloom = 0.005, .clear = 0.034, .seat = 0.09});
      skirt(c, "main", shape);
      skirt(c, "trim", shape.with({.range = V2{0.945, 1}, .extra = 0.003}));
      skirt(c, "trim", shape.with({.range = V2{0.9, 0.918}, .extra = 0.002, .lip = 0}));
      skirt(c, "trim", shape.with({.theta = V2{wrap - 0.05, wrap + 0.05}, .cols = 2, .range = V2{0.03, 0.945}, .extra = 0.0025, .lip = 0}));
      skirtLines(c, "ink", shape, pleatLines(shape), {0.2, 0.88});
      // a broad sash, wound twice, with a knot and two hanging ends
      band(c, "sash", "torso", t.m("waist", -0.06), t.m("waist", 0.025), O, 0.007);
      band(c, "sash", "torso", t.m("waist", -0.045), t.m("waist", 0.002), O + 0.006, 0.004);
      Vec3 p, n;
      t.surf(t.m("waist", -0.018), FRONT - 0.45, p, n);
      const Vec3 knot = p.clone().addScaledVector(n, O + 0.014);
      ball(c.m("sash"), facing(knot, n, {0.024, 0.028, 0.015}), skinAt(t, t.m("waist", -0.018)), {.rows = 5, .cols = 8, .warp = [](Vec3& q) { q.multiplyScalar(1 / max(abs(q.x), abs(q.y), 0.72)); }});
      for (const double dx : {-0.014, 0.016}) {
        List<Vec3> pts;
        for (const double dy : {0.0, 0.06, 0.12, 0.18 + dx}) pts.push_back(knot.clone().add(Vec3(dx * (1 + dy * 8), -dy, 0.004 + dy * 0.12)));
        sweep(c.m("sash"), pts, Girth(0.004, 0.019), c.rigid(Hips), {.cols = 6, .caps = true, .up = Vec3(0, 0, 1)});
      }
      // sleeves: close on the upper arm, opening into a hanging bell from the elbow
      const double end = arm.m("wrist", 0.0);
      const double el = arm.m("elbow");
      const Fit bell = [=](double th, double tt) {
        const double k = smoothstep(el - 0.06 / AL, end, tt);
        return O - 0.007 + 0.016 * k + 0.075 * pow(k, 1.6) * pow(near(th, 270 * DEG, 1.5), 1.3);
      };
      shoulderCaps(c, "main", bell(90 * DEG, arm.m("shoulder")), neck);
      armholeSeam(c, "ink", bell);
      c.sides([&](Side side, double, SideBone) {
        const Tube& tube = c.tube("arm", side);
        sleeveTube(c, "main", tube, end, bell, {.rows = 28, .lip = 0.008});
        c.loft("trim", tube, {.from = end - 0.03 / AL, .to = end + 0.002 / AL, .steps = 3, .offset = [=](double, double th, double tt) { return bell(th, min(tt, end)) + 0.003; }});
        joint(c, "ink", tube, el, 0, bell, {.count = 3, .reach = 0.04, .arc = 1.2});
        strokes(c, "ink", tube, bell, {
          {el + 0.02 / AL, end - 0.05 / AL, 235 * DEG, 250 * DEG},
          {el + 0.05 / AL, end - 0.04 / AL, 305 * DEG, 292 * DEG},
          {el - 0.01 / AL, el + 0.12 / AL, 185 * DEG, 205 * DEG},
        }, {.width = 0.003});
      });
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.085)), underBriefsCovers(c), armCover(c.t.armL.m("wrist", 0))); },
  });

  registerPart({
    .id = "tunic",
    .slot = "top",
    .filed = filed("ancient medieval"),
    .label = "Tunic",
    .tags = {"skirted", "halfsleeves"},
    .variants = rolled({"skirted", "halfsleeves"}),
    .channels = {
      {"main", {.label = "Cloth", .color = "#5d7f4a"}},
      {"trim", {.label = "Trim", .color = "#d8c48a"}},
      {"belt", {.label = "Belt, laces & pouch", .color = "#4a3524", .kind = "leather"}},
      {"buckle", {.label = "Buckle", .color = "#c9b37a", .kind = "metal"}},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const double O = LAYER.top + 0.001;
      const Fit fit = [=] { return O; };
      const Line neck = vneck(c, 0.05, 0.42);
      const double waist = t.m("waist", -0.03);
      underBriefs(c, "main");
      bodice(c, "main", waist, neck, O);
      collarTrim(c, "trim", neck, O, 0.015);
      // the neck slit is laced
      const double nb = t.m("neckBase", -0.014);
      List<Stroke> lace;
      for (int i = 0; i < 3; i++) {
        const double f0 = 0.22 + i * 0.24;
        const double f1 = f0 + 0.2;
        const double s = i % 2 ? 1 : -1;
        lace.push_back({nb - (0.05 * f0) / L, nb - (0.05 * f1) / L, FRONT + s * 0.42 * (1 - f0) * 1.05, FRONT - s * 0.42 * (1 - f1) * 1.05});
      }
      strokes(c, "belt", "torso", O + 0.0025, lace, {.width = 0.0017, .taper = false, .n = 4});
      torsoStrokes(c, "ink", fit, {{waist + 0.03 / L, t.m("chest", 0.07), PI / 2, PI / 2}}, {.width = 0.0018, .taper = false});
      torsoStrokes(c, "ink", fit, {
        {t.m("chest", 0.085), t.m("chest", 0.05), 1.38, 0.8},
        {t.m("waist", 0.06), t.m("waist", 0.03), 1.3, 0.6},
        {t.m("waist", 0.1), t.m("waist", 0.08), 1.2, 0.75},
      });
      torsoStrokes(c, "ink", fit, {{t.m("chest", 0.08), t.m("chest", 0.045), 1.35, 0.75}, {t.m("waist", 0.07), t.m("waist", 0.035), 1.3, 0.5}}, {}, BACK);
      bustLines(c, "ink", fit);
      const double yoke = t.m("shoulder", -0.045);
      strokes(c, "ink", "torso", fit, {{yoke, yoke, BACK - 1.05, BACK + 1.05}}, {.width = 0.002, .taper = false, .n = 12});
      // the skirt hangs from the belt in stiff knife pleats
      const SkirtOpts shape = hipLength({.top = t.sOf(waist), .hem = c.d.hipY - 0.2, .offset = O, .flare = 0.05, .pleats = 8, .pleatDepth = 0.018, .sharp = true, .cols = 40, .bloom = 0.008});
      skirt(c, "main", shape);
      skirt(c, "trim", shape.with({.range = V2{0.86, 1}, .extra = 0.003}));
      skirtLines(c, "ink", shape, pleatLines(shape), {0.25, 0.84});
      // short sleeves with a band of the trim; or long ones of the same cloth, rolled to the elbow
      const bool up = c.variant == "rolled";
      const double end = up ? rolledTo(c) : c.t.armL.m("bicep", 0.045);
      const Fit sl = fitted(c, O, up ? FittedOpts{.tight = 0.003, .slack = 0.004, .folds = 0.003} : FittedOpts{.tight = 0.003, .slack = 0});
      fittedSleeves(c, "main", end, sl, {.lip = 0.007, .ink = "ink", .neck = neck});
      if (up) sleeveRolls(c, "main", "ink", end, sl(0, end), 1.15);
      else cuffs(c, "trim", end, sl(0, end) + 0.0005, 0.024, 0.003);
      // a heavy belt with a long tail and a pouch on the hip
      const double b0 = t.m("waist", -0.056);
      const double b1 = t.m("waist", -0.008);
      band(c, "belt", "torso", b0, b1, O + 0.001, 0.006);
      bottoms::buckle(c, "buckle", (b0 + b1) / 2, O + 0.008, 1.25);
      piping(c, "belt", "torso", [&](double f) { return V2{(b0 + b1) / 2 - (0.1 * f) / L, FRONT - 0.16 - 0.06 * f}; }, [&](double, double tt) { return O + 0.009 + 0.02 * smoothstep((b0 + b1) / 2, b0 - 0.08 / L, tt); }, [](double f) { return 0.0075 * (1 - 0.5 * f); }, 6, 4);
      const double px = FRONT + 0.95;
      const auto pouch = [=](double k, double th, double w) { return pow(max(0, sin(PI * k) * near(th, px, w)), 0.22); };
      c.loft("belt", "torso", {.from = b0 - 0.075 / L, .to = b0 + 0.012 / L, .cols = 8, .steps = 6, .theta = V2{px - 0.3, px + 0.3}, .offset = [=](double k, double th) { return O + 0.008 + 0.03 * pouch(k, th, 0.3); }});
      c.loft("belt", "torso", {.from = b0 - 0.03 / L, .to = b0 + 0.016 / L, .cols = 8, .steps = 4, .theta = V2{px - 0.33, px + 0.33}, .offset = [=](double k, double th) { return O + 0.01 + 0.034 * pouch(k, th, 0.33); }});
      rivets(c, "buckle", "torso", b0 - 0.022 / L, {px}, O + 0.046, 0.005);
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.03), c.t.torso.m("collar", -0.06)), underBriefsCovers(c), armCover(c.variant == "rolled" ? rolledTo(c) : c.t.armL.m("bicep", 0.045))); },
  });

  registerPart({
    .id = "dress",
    .slot = "top",
    .filed = filed("medieval-machine europe | modern"),
    .label = "Dress",
    .tags = {"skirted", "lowneck", "fitted"},
    .channels = {{"main", {.label = "Fabric", .color = "#c2456b"}}, {"trim", {.label = "Ribbon & hem", .color = "#f3e3c8"}}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& t = c.t.torso;
      const double L = t.length;
      const double O = LAYER.top - 0.0005;
      const Fit fit = [=] { return O; };
      const StrapLine line = strapLine(c, 0.12, 0.075, 0.05);
      const double waist = t.m("waist", -0.02);
      underBriefs(c, "main");
      bodice(c, "main", waist, line, O);
      collarTrim(c, "trim", line, O, 0.009);
      // a tailored bodice: side seams, and a shaping seam from each strap down to the waist, front and back
      torsoStrokes(c, "ink", fit, {{waist + 0.03 / L, t.m("chest", 0.03), PI / 2, PI / 2}}, {.width = 0.0018, .taper = false});
      torsoStrokes(c, "ink", fit, {{waist + 0.022 / L, t.m("chest", 0.075), 0.36, 0.6}}, {.width = 0.0016, .taper = false, .bow = -0.004});
      torsoStrokes(c, "ink", fit, {{waist + 0.022 / L, t.m("chest", 0.06), 0.34, 0.55}}, {.width = 0.0016, .taper = false}, BACK);
      torsoStrokes(c, "ink", fit, {
        {t.m("chest", 0.0), t.m("chest", -0.025), 1.2, 0.62},
        {t.m("waist", 0.05), t.m("waist", 0.03), 1.3, 0.7},
      });
      bustLines(c, "ink", fit, {.under = false});
      // a full skirt in sharp pleats
      const SkirtOpts shape{.top = t.sOf(waist), .hem = c.d.hipY - c.d.legU + 0.03, .offset = O, .flare = 0.5, .pleats = 10, .pleatDepth = 0.032, .sharp = true, .cols = 60, .clear = 0.03};
      skirt(c, "main", shape);
      skirt(c, "trim", shape.with({.range = V2{0.92, 1}, .extra = 0.003}));
      skirtLines(c, "ink", shape, pleatLines(shape), {0.16, 0.9});
      // ribbon at the waist, tied in a bow at the back
      band(c, "trim", "torso", t.m("waist", -0.045), t.m("waist", 0.004), O, 0.0055);
      Vec3 p, n;
      t.surf(t.m("waist", -0.02), BACK, p, n);
      const Skin s = skinAt(t, t.m("waist", -0.02));
      const Vec3 at = p.clone().addScaledVector(n, O + 0.013);
      for (const double sgn : {1, -1}) {
        // flat, creased loops and two tails
        ball(c.m("trim"), facing(at.clone().add(Vec3(sgn * 0.036, 0.006, 0)), n, {0.036, 0.024, 0.009}, sgn * 0.3), s, {
          .rows = 6,
          .cols = 10,
          .warp = [=](Vec3& q) {
            const double pinch = 0.3 + 0.7 * min(1, abs(q.x - sgn * -1) * 0.5);
            q.y *= pinch;
            q.z *= pinch;
            q.multiplyScalar(1 / max(abs(q.y) * 1.25, 0.8));
          },
        });
        List<Vec3> pts;
        for (const double dy : {0.0, 0.05, 0.1}) pts.push_back(at.clone().add(Vec3(sgn * (0.008 + dy * 0.35), -dy, -dy * 0.25)));
        sweep(c.m("trim"), pts, Girth(0.003, 0.015), c.rigid(Hips), {.cols = 6, .caps = true, .up = Vec3(0, 0, -1)});
      }
      ball(c.m("trim"), facing(at, n, {0.013, 0.015, 0.012}), s, {.rows = 5, .cols = 8, .warp = [](Vec3& q) { q.multiplyScalar(1 / max(abs(q.x), abs(q.y), 0.7)); }});
    },
    .covers = [](Ctx& c) { return all(torsoCover(c, c.t.torso.m("waist", -0.02), c.t.torso.m("chest", -0.04)), underBriefsCovers(c)); },
  });
}

}  // namespace

}  // namespace fx::parts

namespace fx { void bring_parts_tops() { parts::bring(); } }
