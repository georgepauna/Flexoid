#include "shapes.h"

#include "../core/face.h"
#include "../core/math.h"
#include "../materials.h"
#include "../three/scene.h"
#include "floats.h"

namespace fx::body {
namespace {

double ss(double a, double b, double x) { return smoothstep(a, b, x); }
using S = HeadShape;

/** The shapes of the mouth: what a covered mouth does less of, and what lies on the lips goes along with. */
constexpr HeadShape MOUTH_SHAPES[] = {S::smile, S::frown, S::stretch, S::pucker, S::sneer, S::smirkLeft, S::smirkRight, S::press, S::pout, S::bare, S::puff};
/** What is no more or less for being drawn or real. */
bool WHOLE(HeadShape s) { return s == S::mouthOpen || s == S::blink || s == S::winkLeft || s == S::winkRight || s == S::press; }
bool STIFF(std::string_view kind) { return kind == "metal" || kind == "plastic" || kind == "glass" || kind == "glow"; }
// the chin drops this far with the mouth wide open, on a life-size head: a shout, a yawn, a laugh from the belly
// (speech is half of it at most)
constexpr double JAW_DROP = 0.016;
// the jaw hangs from a hinge in front of the ear, this high above the chin
constexpr double JAW_HINGE = FE * HH - 0.012;
// a covered mouth moves this much of the way: enough to see someone speak behind a mask
constexpr double QUIET = 0.4;
/** How much smaller the irises are at `irisSmall` 1. */
constexpr double IRIS_SMALL = 0.2;

/** How much of the jaw's swing a point takes. `line` is the height of the mouth line over it, `lens` how far the lips part there. */
double jawWeight(const HeadGrid& g, double x, double y, double z, double line, double lens) {
  const double U = g.U;
  const double zf = (z - g.headZ) / U;
  if (zf <= 0) return 0;
  // the jaw ends at the mouth in front and runs up to its hinge at the side
  const double a = atan2(abs(x), z - g.headZ) / DEG;
  const double sep = lerp(line, g.chinY + JAW_HINGE * U, ss(35, 85, a));
  const double ramp = ss(0, 0.014 * U, sep - y);
  // what hangs from the chin swings with it and comes to rest further down
  return (ramp + (1 - ramp) * lens) * ss(0, 0.03, zf) * ss(-0.09, -0.01, (y - g.chinY) / U);
}

/** The jaw's swing at a point, wide open: down by its distance in front of the hinge, and a little back. */
void jawMove(const HeadGrid& g, double y, double z, double w, F32 out, int o) {
  const double U = g.U;
  const double arm = clamp((z - g.headZ) / U / 0.085, 0, 1.2);
  const double hang = clamp((g.chinY + JAW_HINGE * U - y) / U / 0.1, 0, 1.2);
  out[o + 1] = -JAW_DROP * U * w * arm;
  out[o + 2] = -0.3 * JAW_DROP * U * w * hang * min(1, arm * 1.5);
}

/**
 * What an opening mouth does besides the jaw's swing: its corners come in and down, so that it is a round hole and not a
 * slot let down at the front, and the upper lip (`over`) lifts a little off the teeth in the middle. `dy` over the line.
 */
void gape(double x, double dy, double wm, double U, bool over, F32 out, int o) {
  const double ax = abs(x), k = ax / wm;
  if (k > 2.2 || abs(dy) > 0.03) return;
  const double c = (k < 1 ? pow(k, 2.4) : exp(-pow((ax - wm) / 0.013, 2))) * exp(-pow(dy / 0.0095, 2));
  out[o] -= sign(x) * 0.0028 * c * U;
  out[o + 1] += (-0.0042 * c + (over && k < 1 ? 0.0012 * (1 - k * k) * exp(-pow(dy / 0.008, 2)) : 0)) * U;
  out[o + 2] -= 0.0008 * c * U;
}

double g2(double dx, double sx, double dy, double sy) { return exp(-(dx * dx) / (sx * sx) - (dy * dy) / (sy * sy)); }

/** The cheek of a smile, at a place on the face: the ball it is pushed up into, and the fold it ends in, from the wing of the nose round the corner of the mouth (each 0..1). */
struct Cheek { double ball, crease, fx; };
Cheek cheek(const HeadGrid& g, double ax, double y) {
  const double wide = g.look.wide, noseW = g.look.noseW, yF = FN * HH + 0.0063, ym = FM * HH, fx = ax - 0.0165 * noseW - (yF - y) * 0.66 * (g.mouth.w / 0.0272), from = ax - 0.0405 * wide;
  return {
    .ball = g2(from, from > 0 ? 0.023 : 0.0145, y - 0.0735, y > 0.0735 ? 0.0175 : 0.0155) * ss(-0.003, 0.006, fx),
    .crease = exp(-pow(fx / (fx > 0 ? 0.0032 : 0.0075), 2)) * ss(ym - 0.008, ym + 0.012, y) * (1 - ss(yF - 0.002, yF + 0.006, y)),
    .fx = fx,
  };
}

/**
 * What a shape does to the colour of the skin, as a colourist would lay it over the form: a cheek pushed up by a smile
 * is rosier, with shade under it and its fold drawn. Added to the vertex colours of the head, rows × cols × 3.
 */
std::array<Floats, HEAD_SHAPE_COUNT> headTints(const HeadGrid& g) {
  const int rows = g.rows, cols = g.cols;
  const R32 X(g.X), Y(g.Y), F(g.F);
  const Anchors& row = g.row;
  std::array<Floats, HEAD_SHAPE_COUNT> out;
  const auto lay = [&](HeadShape name, const auto& at) {
    Floats& t = out[int(name)];
    t.assign(rows * cols * 3, 0);
    for (int i = 1; i <= row.eyeLo; i++) {
      if (i >= row.lineL && i <= row.lineU) continue;
      for (int j = 0; j < cols; j++) if (F[i * cols + j] > 0) {
        const V3 c = at(X[i * cols + j], Y[i * cols + j]);
        for (int q = 0; q < 3; q++) t[(i * cols + j) * 3 + q] = float(c[q] * F[i * cols + j]);
      }
    }
  };
  // (a drawn fold is lighter-handed on a soft face)
  const double pen = 0.3 * (1 - 0.4 * g.soft), wide = g.look.wide;
  const auto smile = [&](double x, double y, double m) -> V3 {
    const Cheek c = cheek(g, abs(x), y);
    const double ball = c.ball, fx = c.fx, yF = FN * HH + 0.0063;
    const double line = exp(-pow((fx - 0.0004) / 0.0019, 2)) * ss(FM * HH + 0.004, FM * HH + 0.014, y) * (1 - ss(yF - 0.006, yF + 0.003, y));
    const double under = g2(abs(x) - 0.047 * wide, 0.014, y - 0.0535, 0.0075) * ss(0, 0.007, fx), glow = ball * ball;
    return {(0.05 * glow - 0.09 * under - pen * line) * m, (-0.1 * glow - 0.16 * under - 1.25 * pen * line) * m, (-0.12 * glow - 0.16 * under - 1.25 * pen * line) * m};
  };
  lay(S::smile, [&](double x, double y) { return smile(x, y, 1); });
  lay(S::smirkLeft, [&](double x, double y) { return smile(x, y, ss(-0.3 * g.mouth.w, 0.5 * g.mouth.w, x)); });
  lay(S::smirkRight, [&](double x, double y) { return smile(x, y, ss(-0.3 * g.mouth.w, 0.5 * g.mouth.w, -x)); });
  // (blood goes to a cheek that is blown out)
  lay(S::puff, [&](double x, double y) {
    const double k = g2(abs(x) - 0.045 * wide, 0.018, y - 0.055, 0.018);
    return V3{0.03 * k, -0.1 * k, -0.1 * k};
  });
  return out;
}

}  // namespace

/** Where every vertex of the head grid goes for each shape at full strength: offsets in reference space, rows × cols. */
std::array<Floats, HEAD_SHAPE_COUNT> headShapes(const HeadGrid& g) {
  const int rows = g.rows, cols = g.cols;
  const R32 P(g.P), X(g.X), Y(g.Y), F(g.F), N(g.N), ang(g.ang);
  const Anchors& row = g.row;
  const double U = g.U;
  std::array<Floats, HEAD_SHAPE_COUNT> all;
  for (Floats& a : all) a.assign(rows * cols * 3, 0);
  const auto of = [&](HeadShape s) { return F32(all[int(s)]); };
  const F32 mouthOpen = of(S::mouthOpen), blink = of(S::blink);
  const auto at = [&](int i, int j) { return (i * cols + j) * 3; };

  for (int j = 0; j < cols; j++) {
    const double sM = X[row.lineM * cols + j] / g.mouth.w;
    // (an open mouth is round: the lower lip hangs in a bow, not in a point)
    const bool inM = abs(ang[j]) < 90 && abs(sM) < 1;
    const double lens = inM ? pow(1 - sM * sM, 0.6) : 0;
    const double yL = P[at(row.lineL, j) + 1], yU = P[at(row.lineU, j) + 1];
    const auto weigh = [&](int i, bool lower) { return jawWeight(g, P[at(i, j)], P[at(i, j) + 1], P[at(i, j) + 2], lower ? yL : yU, lower ? lens : 0); };
    for (int i = 0; i < rows; i++) {
      const int o = at(i, j);
      if (inM && i > row.lineL && i < row.lineU) continue;
      const double w = weigh(i, i <= row.lineL);
      if (w > 0) jawMove(g, P[o + 1], P[o + 2], w, mouthOpen, o);
      if (abs(ang[j]) < 90) gape(X[i * cols + j], Y[i * cols + j] - Y[row.lineM * cols + j], g.mouth.w, U * F[i * cols + j], i >= row.lineU || !inM, mouthOpen, o);
    }
    if (inM) {
      // the inside of the mouth: the lower teeth and the tongue go with the jaw, the upper teeth stay
      const double e = inside(sM);
      const int oL = at(row.lineL, j), oU = at(row.lineU, j);
      for (int i = row.lineL + 1; i < row.lineU; i++) {
        const int o = at(i, j), lip = i > row.lineM ? oU : oL;
        const double own = i > row.lineM ? 0 : i == row.lineM ? 0.4 : 0.94;
        jawMove(g, P[oL + 1], P[oL + 2], own, mouthOpen, o);
        for (int k = 0; k < 3; k++) mouthOpen[o + k] = lerp(i == row.lineM ? (mouthOpen[oL + k] + mouthOpen[oU + k]) / 2 : double(mouthOpen[lip + k]), mouthOpen[o + k], e);
      }
    }
  }

  // ---- eyelids: each edge goes round the eyeball to where it is sent, and the skin of the lid unfolds after it ----
  const double R = g.eye.radius;
  const double RL = R + LID_GAP * U;
  /** `to`: where the lower and the upper edge go, given where they are (heights) and the fold over the upper one. `shut`: they meet, and the dark between them folds away. */
  const auto lids = [&](F32 out, const auto& to, bool shut, double side = 0) {
    for (int j = 0; j < cols; j++) {
      if (abs(ang[j]) >= 90) continue;
      const double xe = X[row.lidU * cols + j];
      if (abs((abs(xe) - g.eye.xc) / g.eye.w) >= 1 || (side != 0 && xe * side < 0)) continue;
      const Vec3& C = xe >= 0 ? g.eye.centreL : g.eye.centreR;
      const auto ball = [&](double x, double y, double r) {
        const double rr = r * r - (x - C.x) * (x - C.x) - (y - C.y) * (y - C.y);
        return rr > 0 ? C.z + sqrt(rr) : -INF;
      };
      const double yU = P[at(row.lidU, j) + 1], yL = P[at(row.lidL, j) + 1];
      const V2 ends = to(yL, yU, P[at(row.crease, j) + 1]);
      const double tL = ends[0], tU = ends[1];
      // where a point of a lid ends up in depth: on the lid's own sphere where the eyeball is behind it, and far enough
      // out that it clears the ball on the way there (a shape moves in a straight line, and an eyeball is round)
      const auto clear = [&](double x, double y, double z, double y1, double z1) {
        for (const double t : {0.25, 0.5, 0.75}) z1 = max(z1, z + (ball(x, y + (y1 - y) * t, R) + 0.0003 * U - z) / t);
        return z1;
      };
      const auto settle = [&](double x, double y, double z, double y1) { return clear(x, y, z, y1, max(z, ball(x, y1, RL))); };
      const double zU = settle(P[at(row.lidU, j)], yU, P[at(row.lidU, j) + 2], tU), zL = settle(P[at(row.lidL, j)], yL, P[at(row.lidL, j) + 2], tL);
      const int n = row.lidU - row.lidL;
      for (int i = row.eyeLo + 1; i < row.eyeHi; i++) {
        const int o = at(i, j);
        const double x = P[o], y = P[o + 1], z = P[o + 2];
        double y1, z1;
        if (i > row.lidL && i < row.lidU) {
          if (shut) {
            // the dark of the open eye folds away between the two edges
            y1 = tL;
            z1 = lerp(zL, zU, double(i - row.lidL) / n) - 0.0003 * U;
            // (the under side of a lid's edge lies on the ball, in front of it: that goes round the ball as the edge does)
            if (z > ball(x, y, R)) z1 = clear(x, y, z, y1, z1);
          } else {
            // between edges that stay apart each keeps its place: the turn of an edge on the ball, the dark behind it
            y1 = tL + ((y - yL) / max(1e-9, yU - yL)) * (tU - tL);
            const bool turn = n >= 3 && (i == row.lidL + 1 || i == row.lidU - 1);
            const double was = ball(x, y, R), now = ball(x, y1, R);
            // (at a corner of the eye there is no dark: the skin between the ends of the lids is in front of the ball, and stays there)
            z1 = !std::isfinite(was) || !std::isfinite(now) ? z : turn ? now + 0.0001 * U : z > was ? now + (z - was) : min(z, now - 0.0006 * U);
          }
        } else {
          // the edge of a lid travels whole, lashes and all; the skin unfolds from under the brow
          if (i >= row.lidU) y1 = y + (tU - yU) * (1 - pow(double(i - row.lidU) / (row.eyeHi - row.lidU), 1.7));
          else y1 = y + (tL - yL) * (1 - pow(double(row.lidL - i) / (row.lidL - row.eyeLo), 1.7));
          z1 = settle(x, y, z, y1);
        }
        out[o + 1] = y1 - y;
        out[o + 2] = z1 - z;
      }
    }
  };
  // the upper lid comes down to meet the lower, which rises a little
  lids(blink, [](double yL, double yU, double) { return V2{lerp(yL, yU, 0.18), lerp(yL, yU, 0.18)}; }, true);
  lids(of(S::squint), [](double yL, double yU, double) { return V2{lerp(yL, yU, 0.4), lerp(yL, yU, 0.9)}; }, false);
  // (the upper lid goes up under its own fold, most of the way to it)
  lids(of(S::wide), [](double yL, double yU, double yFold) { return V2{yL - 0.06 * (yU - yL), yU + 0.85 * max(0, yFold - yU)}; }, false);
  // a wink: one eye shut, and squeezed, so the lids meet higher than in a blink
  lids(of(S::winkLeft), [](double yL, double yU, double) { return V2{lerp(yL, yU, 0.32), lerp(yL, yU, 0.32)}; }, true, 1);
  lids(of(S::winkRight), [](double yL, double yU, double) { return V2{lerp(yL, yU, 0.32), lerp(yL, yU, 0.32)}; }, true, -1);

  // ---- skin: the features slide over the skull, each by so much to the side, up and out ----
  const double wm = g.mouth.w, ym = FM * HH, yN = FN * HH, ye = g.eye.ye, xc = g.eye.xc;
  const double wide = g.look.wide, noseW = g.look.noseW;
  const auto sm = [](double a, double b, double v) { return a == b ? (v >= a ? 1.0 : 0.0) : ss(a, b, v); };
  for (int j = 0; j < cols; j++) {
    if (abs(ang[j]) >= 90) continue;
    // (how much of this column is an eye's: there the lids are moved by their own rules, and nothing else moves them)
    const double eyed = 1 - ss(1, 1.7, abs((abs(X[row.lidU * cols + j]) - xc) / g.eye.w));
    const double yLine = Y[row.lineM * cols + j];
    // how far round the head a brow reaches, and how far down it can come: not onto the fold of the lid under it
    const double bx = 1 - ss(50, 78, abs(ang[j])), room = (0.9 * (P[at(row.eyeHi, j) + 1] - P[at(row.crease, j) + 1])) / U;
    for (int i = 1; i < rows; i++) {
      const int v = i * cols + j;
      const double fw = F[v];
      if (fw <= 0 || (i > row.lineL && i < row.lineU && abs(X[v]) < wm)) continue;
      const int o = v * 3;
      const double x = X[v], y = Y[v], ax = abs(x), sgn = x >= 0 ? 1 : -1;
      const double nx = N[o], ny = N[o + 1], nz = N[o + 2];
      const double lx = hyp(1 - nx * nx, nx * ny, nx * nz), ly = hyp(nx * ny, 1 - ny * ny, ny * nz);
      if (lx < 0.2 || ly < 0.2) continue;
      // (the rows of an eye: free below it and from the brow up, the lids' own between)
      const double lidded = i <= row.eyeLo ? 1 : i < row.lidL ? sm(row.lidL, row.eyeLo, i) : i <= row.crease ? 0 : i < row.eyeHi ? sm(row.crease, row.eyeHi, i) : 1;
      const double free = (1 - eyed * (1 - lidded)) * fw;
      const auto move = [&](HeadShape s, double dx, double dy, double dn) {
        const F32 out = of(s);
        out[o] += ((dx * (1 - nx * nx)) / lx - (dy * nx * ny) / ly + dn * nx) * U * free;
        out[o + 1] += ((-dx * nx * ny) / lx + (dy * (1 - ny * ny)) / ly + dn * ny) * U * free;
        out[o + 2] += ((-dx * nx * nz) / lx - (dy * ny * nz) / ly + dn * nz) * U * free;
      };

      // ---- brows: the skin from the fold of the lid up to the hairline, most of it at the brow itself ----
      const double br = bx * (i <= row.crease ? 0 : i < row.eyeHi ? 0.9 * sm(row.crease, row.eyeHi, i) : i <= row.brow ? lerp(0.9, 1, double(i - row.eyeHi) / max(1, row.brow - row.eyeHi)) : pow(max(0, 1 - double(i - row.brow) / max(1, row.top - row.brow)), 1.3));
      if (br > 0) {
        // along a brow: 0 at its inner end, 1 at its tail
        const double t = clamp((ax - 0.0075) / 0.045, 0, 1);
        const double inner = 1 - ss(0.05, 0.85, t), tail = ss(0.5, 1, t);
        move(S::browUp, 0, 0.0075 * br * (0.85 + 0.15 * ss(0.008, 0.03, ax)), 0);
        // (knit: down hard at the inner ends, which come together and stand out, and the tails a little up: a slant)
        move(S::browDown, -sgn * 0.0026 * inner * ss(0.0015, 0.008, ax) * br, (0.0012 * tail - min(room, 0.001 + 0.0068 * inner)) * br, 0.0008 * inner * br);
        move(S::browSad, -sgn * 0.0012 * (1 - ss(0, 0.6, t)) * ss(0.0015, 0.008, ax) * br, (0.0075 * (1 - ss(0, 0.62, t)) - min(room, 0.0028 * tail)) * br, 0);
        // one brow cocked: up in an arch, most at its middle and tail, and the other one a little down and in
        const double arch = 0.0088 * br * (0.5 + 0.5 * ss(0.05, 0.55, t)), sink = min(room, 0.0006 + 0.0022 * inner) * br;
        move(sgn > 0 ? S::browLeft : S::browRight, 0, arch, 0);
        move(sgn > 0 ? S::browRight : S::browLeft, -sgn * 0.0008 * inner * ss(0.0015, 0.008, ax) * br, -sink, 0);
        // a wink draws that brow down a little over the eye
        move(sgn > 0 ? S::winkLeft : S::winkRight, 0, -min(room, 0.0018) * br * (1 - 0.5 * tail), 0);
      }

      // ---- mouth: what the corners do, the lips between them follow by how far along they are ----
      const double dy = y - yLine, k = ax / wm;
      if (y < yN + 0.03 && ax < wm + 0.06) {
        const auto past = [&](double r) { return exp(-pow((ax - wm) / r, 2)); };
        const double out1 = k < 1 ? pow(k, 1.7) : past(0.022), out2 = k < 1 ? pow(k, 1.2) : past(0.02), out3 = k < 1 ? k : past(0.02);
        const double corner = g2(ax - wm - 0.002, 0.0075, dy, 0.0085);
        // A smile. The corners go out, back and a little up, and level off as they arrive: a line that is steepest at its
        // very end is a cut in a face, not a smile. The lips draw thin over the teeth. And what makes it one is over
        // them: the cheek is pushed up into a ball under the eye, and ends in a fold from the wing of the nose round the
        // corner of the mouth, which is a dent there.
        const double rise = k < 1 ? 0.45 * k * k + 0.55 * ss(0.1, 1, k) : past(0.021), vs = exp(-pow(dy / (dy > 0 ? 0.02 : 0.016), 2));
        const Cheek ch = cheek(g, ax, y);
        const double ball = ch.ball, crease = ch.crease;
        const double dent = g2(ax - wm - 0.0025, 0.0058, dy, 0.0085);
        const double thin = -0.16 * dy * g2(x, 0.95 * wm, dy, 0.0105), taut = g2(x, 0.9 * wm, dy, 0.012);
        const auto smile = [&](HeadShape out, double m, double more, double side) {
          move(out, sgn * (0.006 * more * out2 * vs + 0.0011 * g2(ax - 0.0125 * noseW, 0.006, y - yN - 0.006, 0.007)) * m + side, (0.0056 * more * rise * vs + 0.0046 * ball + thin) * m, (0.0085 * ball - 0.0019 * crease - 0.0018 * dent - 0.0011 * taut) * m);
        };
        smile(S::smile, 1, 1, 0);
        // a frown: the corners down, the middle of the lower lip up against the upper, the chin bunched under it
        const double vf = exp(-pow(dy / (dy > 0 ? 0.013 : 0.02), 2));
        move(S::frown, sgn * 0.0008 * out2 * vf, -0.0064 * out1 * vf + 0.0016 * g2(x, 0.012, dy + 0.006, 0.009), 0.0012 * g2(x, 0.014, y - 0.02, 0.01));
        // stretched: wide along the teeth and thin
        const double vt = exp(-pow(dy / 0.017, 2));
        move(S::stretch, sgn * 0.006 * out3 * vt, -0.0008 * out1 * vt - 0.2 * dy * g2(x, 0.8 * wm, dy, 0.011), -0.0012 * corner);
        // drawn together: narrow, full and forward, the cheeks sucked in beside it
        const double vp = exp(-pow(dy / 0.015, 2));
        move(S::pucker, -sgn * 0.0085 * (k < 1 ? k : exp(-pow((ax - wm) / 0.016, 2))) * vp, 0.22 * dy * g2(x, 0.016, dy, 0.011), 0.0042 * g2(x, 0.013, dy, 0.0085) - 0.0012 * g2(ax - 0.03, 0.012, dy - 0.004, 0.014));
        // a sneer: the upper lip off the lower, most over the eye teeth; the wings of the nose and the cheeks beside it go up
        const double lip = i >= row.lineU ? 1 : 0, bare = (0.5 + 0.5 * exp(-pow((ax - 0.5 * wm) / (0.38 * wm), 2))) * (1 - ss(0.8, 1.1, k));
        move(S::sneer, 0, 0.0036 * lip * bare * exp(-pow(max(0, dy) / 0.015, 2)) + 0.0026 * g2(ax - 0.0125 * noseW, 0.007, y - yN - 0.005, 0.008) + 0.0018 * g2(ax - 0.024, 0.011, y - yN - 0.014, 0.012), 0.0009 * g2(ax - 0.013 * noseW, 0.006, y - ye + 0.014, 0.008));
        // a smirk: one corner up, out and back as in a smile and a little further, the cheek over it rising, and the
        // whole mouth drawn a little that way; the other corner stays
        for (const double side : {1.0, -1.0}) {
          const double on = ss(-0.3 * wm, 0.5 * wm, x * side);
          smile(side > 0 ? S::smirkLeft : S::smirkRight, on, 1.25, side * 0.0014 * exp(-pow(ax / (1.3 * wm), 2)) * vs);
        }
        // pressed: the lips rolled in against each other, half as thick, a little wider and flat against the teeth,
        // and the chin up under them
        const double flat = g2(x, 0.95 * wm, dy, 0.011);
        move(S::press, sgn * 0.0022 * out3 * vt, -0.7 * dy * flat + 0.0014 * g2(x, 0.014, y - 0.02, 0.01), -0.0018 * flat - 0.0018 * corner);
        // a pout: the lower lip up and out over the upper, which it pushes up a little; the chin bunched, the
        // corners down and in
        const double under = g2(x, 0.017, dy + 0.0065, 0.008), over = g2(x, 0.016, dy - 0.005, 0.007), boss = g2(x, 0.015, y - 0.02, 0.011);
        move(S::pout, -sgn * 0.003 * (k < 1 ? k : exp(-pow((ax - wm) / 0.016, 2))) * vp, 0.0052 * under + 0.0016 * over + 0.003 * boss - 0.0034 * out1 * vf, 0.0062 * under + 0.002 * over + 0.0016 * boss);
      }
      // the teeth bared: the upper lip up off them, evenly nearly to the corners, the lower one a little down, and the wings of the nose spread
      if (y < yN + 0.02 && ax < wm + 0.02) {
        const double all = 1 - ss(0.6, 1.06, ax / wm);
        if (i >= row.lineU) move(S::bare, 0, 0.0056 * all * exp(-pow(dy / 0.0125, 2)) * (1 - ss(0.012, 0.0195, dy)), -0.0008 * all * exp(-pow(dy / 0.008, 2)));
        else move(S::bare, 0, -0.0026 * all * exp(-pow(dy / 0.011, 2)), -0.0006 * all * exp(-pow(dy / 0.008, 2)));
      }
      // the cheeks blown out: round from the lips, which hold it in, to the side of the jaw
      if (y < ye && ax > 0.4 * wm) {
        const double cx = ax - 0.047 * wide, full = g2(cx, cx > 0 ? 0.0225 : 0.0165, y - 0.05, 0.0225) * ss(0.7 * wm, 1.5 * wm, ax + 0.4 * abs(y - ym));
        move(S::puff, 0, 0, 0.012 * full + 0.0012 * g2(ax - 0.5 * wm, 0.012, y - ym - 0.012, 0.006));
      }
      // narrowed eyes push the cheeks up under them
      move(S::squint, 0, 0.0016 * g2(ax - xc, 0.02, y - ye + 0.024, 0.011), 0.0008 * g2(ax - xc, 0.018, y - ye + 0.022, 0.009));
      // and so does an eye that winks, on its own side
      move(sgn > 0 ? S::winkLeft : S::winkRight, 0, 0.0024 * g2(ax - xc, 0.02, y - ye + 0.024, 0.011), 0.001 * g2(ax - xc, 0.018, y - ye + 0.022, 0.009));
    }
  }
  // The inside of the mouth stays where it is while the lips slide over it (or gives way where they are pressed back on
  // it), but comes along at the corners, where the two are one skin. Past them those rows are skin, and stay evenly between the two.
  const auto within = [&](HeadShape name) {
    const F32 out = of(name);
    for (int j = 0; j < cols; j++) {
      const double s = X[row.lineM * cols + j] / wm;
      const int oL = at(row.lineL, j), oU = at(row.lineU, j);
      if (abs(ang[j]) >= 90 || abs(s) >= 1) {
        for (int i = row.lineL + 1; i < row.lineU; i++) for (int k = 0; k < 3; k++) out[at(i, j) + k] = lerp(out[oL + k], out[oU + k], double(i - row.lineL) / (row.lineU - row.lineL));
        continue;
      }
      if (name == S::mouthOpen) continue;
      const double e = inside(s), back = min(0.0, double(out[oL + 2]), double(out[oU + 2]));
      for (int i = row.lineL + 1; i < row.lineU; i++) for (int k = 0; k < 3; k++) out[at(i, j) + k] = lerp((out[oL + k] + out[oU + k]) / 2, k == 2 ? back : 0, e);
    }
  };
  within(S::mouthOpen);
  for (const HeadShape name : MOUTH_SHAPES) within(name);
  // (the falloffs run on for ever, and a file lists every vertex that moves: what goes less than a fiftieth of a millimetre stays)
  const auto still = [&](HeadShape name) {
    const F32 out = of(name);
    for (int o = 0; o < rows * cols * 3; o += 3) if (hyp(out[o], out[o + 1], out[o + 2]) < 0.00002 * U) out[o] = 0, out[o + 1] = 0, out[o + 2] = 0;
  };
  for (const HeadShape name : MOUTH_SHAPES) still(name);
  for (const HeadShape name : {S::browUp, S::browDown, S::browSad, S::browLeft, S::browRight, S::squint, S::winkLeft, S::winkRight}) still(name);
  return all;
}

/**
 * Where the vertices of the eye mesh go for each of the eyes' shapes: the irises (`g.eye.discs`) turn about the middle
 * of their eyeballs, as far as `GAZE` says, or draw in to their own middles. Offsets for every vertex of the mesh, at
 * the character's scale `K`; the white stays where it is.
 */
std::array<Floats, EYE_SHAPE_COUNT> eyeShapes(const HeadGrid& g, double K, int count, const Fn<Vec3(int i)>& pos) {
  std::array<Floats, EYE_SHAPE_COUNT> all;
  for (Floats& a : all) a.assign(count * 3, 0);
  const auto of = [&](EyeShape s) -> Floats& { return all[int(s) - HEAD_SHAPE_COUNT]; };
  // how far turning the eye takes `v`: a point of the iris from the ball's middle, or what a small iris adds to one
  const auto turned = [&](Floats& out, int i, char about, double by, const Vec3& v) {
    const double c = cos(by), s = sin(by);
    Vec3 q;
    if (about == 'y') q.set(v.x * c + v.z * s, v.y, v.z * c - v.x * s);
    else q.set(v.x, v.y * c + v.z * s, v.z * c - v.y * s);
    q.sub(v).multiplyScalar(K).toArray(out, i * 3);
  };
  for (int n = 0; n < int(g.eye.discs.size()); n++) {
    const HeadGrid::Disc& d = g.eye.discs[n];
    const Vec3& C = n == 0 ? g.eye.centreL : g.eye.centreR;
    const Vec3 axis(sign(C.x) * sin(g.eye.turn), 0, cos(g.eye.turn));
    for (int i = d.at; i < d.at + d.rows * (d.cols + 1) && i < count; i++) {
      Vec3 p = pos(i);
      p.multiplyScalar(1 / K).sub(C);
      turned(of(S::lookLeft), i, 'y', GAZE.side, p);
      turned(of(S::lookRight), i, 'y', -GAZE.side, p);
      turned(of(S::lookUp), i, 'x', GAZE.up, p);
      turned(of(S::lookDown), i, 'x', -GAZE.down, p);
      // smaller: every point nearer to the line the eye looks along, and still on the ball
      const double along = p.dot(axis), r = p.length();
      Vec3 off = p;
      off.addScaledVector(axis, -along).multiplyScalar(1 - IRIS_SMALL).addScaledVector(axis, along).setLength(r).sub(p);
      Vec3 q = off;
      q.multiplyScalar(K).toArray(of(S::irisSmall), i * 3);
      // (a shape is added as it lies: on an eye that has turned, what makes the iris small has to turn with it)
      turned(of(S::irisSmallLeft), i, 'y', GAZE.side, off);
      turned(of(S::irisSmallRight), i, 'y', -GAZE.side, off);
      turned(of(S::irisSmallUp), i, 'x', GAZE.up, off);
      turned(of(S::irisSmallDown), i, 'x', -GAZE.down, off);
    }
  }
  return all;
}

namespace {

/** Gives a mesh its shapes, in the order of `FACE_SHAPES`, or takes them all from it. */
void setShapes(Mesh& mesh, List<Morph> shapes) {
  const bool none = shapes.empty();
  mesh.geometry->morphs = std::move(shapes);
  mesh.updateMorphTargets();
  if (none) {
    // the old lists stay otherwise
    mesh.morphTargetInfluences.clear();
    mesh.morphTargetDictionary.clear();
  }
}

}  // namespace

double shapeFace(const HeadGrid& g, double K, const FaceMeshes& meshes) {
  const int rows = g.rows, cols = g.cols;
  const R32 P(g.P), ang(g.ang), X(g.X);
  const Anchors& row = g.row;
  const double U = g.U;
  const int vc = cols + 1;
  const std::array<Floats, HEAD_SHAPE_COUNT> ref = headShapes(g);

  // the skin of the lower face, to tell what lies on it from what stands off it
  Doubles skin;
  for (int i = 0; i <= row.base; i++) for (int j = 0; j < cols; j++) if (abs(ang[j]) < 100 && (i <= row.lineL || i >= row.lineU)) for (int q = 0; q < 3; q++) skin.push_back(P[(i * cols + j) * 3 + q]);
  const auto off = [&](double x, double y, double z) {
    double best = INF;
    for (size_t k = 0; k < skin.size(); k += 3) {
      const double d = (skin[k] - x) * (skin[k] - x) + (skin[k + 1] - y) * (skin[k + 1] - y) + (skin[k + 2] - z) * (skin[k + 2] - z);
      if (d < best) best = d;
    }
    return sqrt(best) / U;
  };

  // is the mouth behind something? Look out from five places along the lips: a microphone hides one, a mask all of them
  List<int> lips;
  for (const double at : {0.0, -0.4, 0.4, -0.8, 0.8}) {
    int best = cols / 2;
    for (int j = 0; j < cols; j++) if (abs(ang[j]) < 90 && abs(X[row.lineM * cols + j] / g.mouth.w - at) < abs(X[row.lineM * cols + best] / g.mouth.w - at)) best = j;
    lips.push_back((row.lineU * cols + best) * 3);
  }
  bool hidden[5] = {};
  for (const Mesh* mesh : meshes.worn) {
    const Material& mat = *mesh->material;
    if (mat.transparent || mat.opacity < 1 || mesh->geometry->index.empty()) continue;
    const R32 pos(mesh->geometry->position);
    const std::vector<uint32_t>& idx = mesh->geometry->index;
    for (size_t t = 0; t < idx.size(); t += 3) {
      const int a = int(idx[t]) * 3, b = int(idx[t + 1]) * 3, c = int(idx[t + 2]) * 3;
      const double d = (pos[b + 1] - pos[c + 1]) * (pos[a] - pos[c]) + (pos[c] - pos[b]) * (pos[a + 1] - pos[c + 1]);
      if (abs(d) < 1e-14) continue;
      for (int k = 0; k < 5; k++) {
        if (hidden[k]) continue;
        const double x = P[lips[k]] * K, y = P[lips[k] + 1] * K;
        const double u = ((pos[b + 1] - pos[c + 1]) * (x - pos[c]) + (pos[c] - pos[b]) * (y - pos[c + 1])) / d;
        const double v = ((pos[c + 1] - pos[a + 1]) * (x - pos[c]) + (pos[a] - pos[c]) * (y - pos[c + 1])) / d;
        if (u >= 0 && v >= 0 && u + v <= 1 && u * pos[a + 2] + v * pos[b + 2] + (1 - u - v) * pos[c + 2] > P[lips[k] + 2] * K) hidden[k] = true;
      }
    }
  }
  // then it only stirs
  const double open = std::count(std::begin(hidden), std::end(hidden), true) >= 4 ? QUIET : 1;
  // (the shapes were cut for a drawn face: a person's stirs less, but shuts its eyes and its mouth all the same)
  const auto calm = [&](HeadShape name) { return g.hairs && !WHOLE(name) ? (name == S::smile || name == S::puff ? 0.66 : 0.78) : 1; };
  const auto scale = [&](HeadShape name) { return (name == S::mouthOpen || includes(MOUTH_SHAPES, name) ? K * open : K) * calm(name); };

  // ---- the head ----
  const int count = meshes.head->geometry->count();
  // (with which way the skin faces once it is there: a cheek that swells is seen by the light on it, hardly by its outline)
  List<Morph> own;
  const std::array<Floats, HEAD_SHAPE_COUNT> tint = headTints(g);
  const Floats N0 = headNormals(g, g.P);
  Floats moved(g.P.size());
  for (int s = 0; s < HEAD_SHAPE_COUNT; s++) {
    const R32 r(ref[s]);
    // (a shape that does nothing to the colour has no list of it, where three.js wants one of noughts)
    const bool hued = !tint[s].empty();
    Morph& m = own.emplace_back(Morph{Str(HEAD_SHAPES[s]), Floats(count * 3), Floats(count * 3), Floats(hued ? count * 3 : 0)});
    const double k = scale(HeadShape(s)), part = k / K;
    for (int q = 0; q < int(moved.size()); q++) moved[q] = float(P[q] + r[q] * part);
    const Floats N1 = headNormals(g, moved);
    const R32 n0(N0), n1(N1);
    for (int i = 0; i < rows; i++)
      for (int j = 0; j < vc; j++) {
        const int from = (i * cols + (j % cols)) * 3, to = (g.base + i * vc + j) * 3;
        for (int q = 0; q < 3; q++) m.position[to + q] = float(r[from + q] * k);
        // (less than a degree is not seen, and a file lists every vertex that turns)
        if (hyp(n1[from] - n0[from], n1[from + 1] - n0[from + 1], n1[from + 2] - n0[from + 2]) > 0.015) for (int q = 0; q < 3; q++) m.normal[to + q] = float(n1[from + q] - n0[from + q]);
        if (hued) for (int q = 0; q < 3; q++) m.color[to + q] = float(double(tint[s][from + q]) * part);
      }
  }
  setShapes(*meshes.head, std::move(own));

  // ---- the eyes ----
  if (meshes.eye && !g.eye.discs.empty()) {
    const Geometry& geo = *meshes.eye->geometry;
    std::array<Floats, EYE_SHAPE_COUNT> eyes = eyeShapes(g, K, geo.count(), [&](int i) { return Vec3().fromBufferAttribute(geo.position, i); });
    List<Morph> shapes;
    for (int s = 0; s < EYE_SHAPE_COUNT; s++) shapes.push_back({Str(EYE_SHAPES[s]), std::move(eyes[s]), {}, {}});
    setShapes(*meshes.eye, std::move(shapes));
  }

  // ---- brows and lashes that are hairs: each goes where the skin it grows from goes ----
  for (const bool brow : {true, false}) {
    Mesh* mesh = brow ? meshes.hairs.brow : meshes.hairs.lash;
    if (!mesh || !g.hairs) continue;
    const List<int>& roots = brow ? g.hairs->brow : g.hairs->lash;
    List<Morph> shapes;
    for (int n = 0; n < HEAD_SHAPE_COUNT; n++) {
      Floats out(roots.size() * 3);
      const R32 r(ref[n]);
      const double s = scale(HeadShape(n));
      double far = 0;
      for (size_t v = 0; v < roots.size(); v++) for (int q = 0; q < 3; q++) {
        const double d = r[roots[v] * 3 + q] * s;
        out[v * 3 + q] = float(d);
        far = max(far, abs(d));
      }
      if (far > 0.0002 * U * K) shapes.push_back({Str(HEAD_SHAPES[n]), std::move(out), {}, {}});
    }
    setShapes(*mesh, std::move(shapes));
  }

  // ---- what rides on the jaw and the lips ----
  const double line = g.chinY + FM * HH * U;
  // the place on the lower face nearest a point: its column by the way round the head, then along that and its neighbours
  const auto nearest = [&](double x, double y, double z) {
    const double a = atan2(x, z - g.headZ) / DEG;
    int lo = 0, hi = cols - 1;
    while (lo < hi) {
      const int mid = (lo + hi) >> 1;
      if (ang[mid] < a) lo = mid + 1;
      else hi = mid;
    }
    int best = -1;
    double bd = INF;
    for (int j = lo - 3; j <= lo + 2; j++)
      for (int i = 1; i <= row.eyeLo; i++) {
        if (i > row.lineL && i < row.lineU) continue;
        const int v = i * cols + ((j + cols) % cols), o = v * 3;
        const double d = (P[o] - x) * (P[o] - x) + (P[o + 1] - y) * (P[o + 1] - y) + (P[o + 2] - z) * (P[o + 2] - z);
        if (d < bd) bd = d, best = v;
      }
    return best;
  };
  const auto ride = [&](Mesh& mesh, bool hair) {
    const R32 pos(mesh.geometry->position);
    const int count = mesh.geometry->count();
    // steel does not smile: what is stiff goes with the jaw it is strapped to, not with the lips and the cheeks
    const bool stiff = !hair && STIFF(mesh.material->kind);
    std::array<Floats, HEAD_SHAPE_COUNT> shapes;
    double far[HEAD_SHAPE_COUNT] = {};
    const auto out = [&](HeadShape name) {
      Floats& f = shapes[int(name)];
      if (f.empty()) f.assign(count * 3, 0);
      return F32(f);
    };
    for (int v = 0; v < count; v++) {
      const double x = pos[v * 3] / K, y = pos[v * 3 + 1] / K, z = pos[v * 3 + 2] / K;
      // within a finger's breadth of the skin it goes all the way; a helmet's chin bar does not go at all
      double lies = hair ? 1 : -1;
      const auto on = [&] { return lies < 0 ? (lies = 1 - ss(0.012, 0.03, off(x, y, z))) : lies; };
      const double jaw = jawWeight(g, x, y, z, line, 0), w = jaw > 0 ? jaw * on() : 0;
      if (w > 1e-4) {
        const F32 mouthOpen = out(S::mouthOpen);
        jawMove(g, y, z, w * K * open, mouthOpen, v * 3);
        if (!stiff && z > g.headZ) gape(x / U, (y - line) / U, g.mouth.w, U * K * open * on(), false, mouthOpen, v * 3);
        far[int(S::mouthOpen)] = max(far[int(S::mouthOpen)], -mouthOpen[v * 3 + 1]);
      }
      // and with the skin under it where the lips and the cheeks move
      if (stiff || z <= g.headZ || y > g.chinY + (FE - 0.07) * HH * U || y < g.chinY - 0.03 * U || on() <= 1e-4) continue;
      const int from = nearest(x, y, z) * 3;
      for (const HeadShape name : MOUTH_SHAPES) {
        const R32 r(ref[int(name)]);
        const double k = K * open * on() * calm(name), dx = r[from] * k, dy = r[from + 1] * k, dz = r[from + 2] * k, d = hyp(dx, dy, dz);
        if (d < 1e-5 * U * K) continue;
        const F32 o = out(name);
        o[v * 3] = dx, o[v * 3 + 1] = dy, o[v * 3 + 2] = dz;
        far[int(name)] = max(far[int(name)], d);
      }
    }
    // what moves less than a millimetre is left as it is: a shape costs memory in every copy of the mesh
    List<Morph> list;
    for (int n = 0; n < HEAD_SHAPE_COUNT; n++) if (far[n] > 0.001 * U * K) list.push_back({Str(HEAD_SHAPES[n]), std::move(shapes[n]), {}, {}});
    setShapes(mesh, std::move(list));
  };
  for (Mesh* mesh : meshes.beard) ride(*mesh, true);
  for (Mesh* mesh : meshes.worn) ride(*mesh, false);
  return open;
}

}  // namespace fx::body
