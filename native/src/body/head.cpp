#include "head.h"

#include "../core/face.h"
#include "../core/math.h"
#include "../host.h"
#include "../parts/types.h"
#include "../textures.h"
#include "body.h"
#include "person.h"

namespace fx::body {
using parts::Ctx;
namespace {

double ss(double a, double b, double x) { return smoothstep(a, b, x); }

/** A list of floats as it is reckoned with: read as doubles, and rounded only where something is written. */
class F32 {
  float* a;
  struct Place {
    float& f;
    operator double() const { return f; }
    void operator=(double x) const { f = float(x); }
    void operator=(const Place& o) const { f = o.f; }
    void operator+=(double x) const { f = float(double(f) + x); }
    void operator-=(double x) const { f = float(double(f) - x); }
    void operator/=(double x) const { f = float(double(f) / x); }
  };

 public:
  explicit F32(Floats& v) : a(v.data()) {}
  Place operator[](int i) const { return {a[i]}; }
};
/** And one that is only read. */
class R32 {
  const float* a;

 public:
  explicit R32(const Floats& v) : a(v.data()) {}
  double operator[](int i) const { return a[i]; }
};

/** The eyeball is drawn as a piece of a ball this many times as wide as half the eye: a big, flattish one, so that the lids lie on it from corner to corner. */
constexpr double EYE_BALL = 1.6;
/** How far along the line of the mouth, from its middle to a corner, the lips themselves reach. */
constexpr double LIP_REACH = 0.92;
/** The iris, against half the width of the eye; and how far out it lies in the eye's texture, as a share of the angle the texture spans. */
constexpr double IRIS = 0.55, IRIS_AT = 0.247;

}  // namespace

double irisRho(double size) { return pow(IRIS_AT * (1 + round(clamp(size - 1, 0, 0.3) * 10) / 10), 0.6) * 0.5; }

namespace {

/** How far under the ball the white lies, `al` off the eye's line of sight: deep as far as an iris with its rim `rim` off that line gets when the eye turns, shallow past that. */
double whiteUnder(double al, double R, double rim, double U) { return lerp(WHITE_DEEP * R, WHITE_UNDER * U, ss(rim + 20 * DEG, rim + 30 * DEG, al)); }
/** How far the tip of a nose of the usual size stands out of the face, and the foot of a nose on the lip, as a height over the chin. */
constexpr double NOSE = 0.0198, NOSE_FOOT = FN * HH - 0.0025;
/** The height of a nose's tip over the chin: turned up, or hooked and hanging. */
double noseTipY(double bridge) { return (FN + 0.037 + 0.012 * max(0, -bridge) - 0.018 * max(0, bridge)) * HH; }
/** The arch the teeth stand in, which the lips lie on: how far it carries the face out along the skull's normal. */
double teeth(double x, double y) { return 0.0034 * exp(-(x * x) / (0.034 * 0.034) - pow((y - (FM * HH + 0.003)) / 0.022, 2)); }

/** Row anchors: fractions of the head height where feature rows nominally sit. */
namespace A {
enum : int { pole0, chin, lipB, lineL, gumL, bitL, lineM, bitU, gumU, lineU, lipT, base, tip, eyeLo, lidL, lidU, crease, eyeHi, brow, top, pole1 };
}
constexpr int ANCHORS = 21, STRETCHES = 20;
// (away from an eye its two lids lie close together: rows that part at once beside the corner cross the side of the nose askew)
constexpr double NOM[ANCHORS] = {0, 0.071, FM - 0.038, FM - 0.004, FM - 0.0027, FM - 0.0013, FM, FM + 0.0013, FM + 0.0027, FM + 0.004, FM + 0.034, FN, FN + 0.057, FE - 0.068, FE - 0.012, FE + 0.012, FE + 0.036, FE + 0.076, FE + 0.116, 0.733, 1};
constexpr int COUNTS[STRETCHES] = {7, 5, 6, 1, 1, 2, 1, 1, 1, 6, 7, 24, 9, 5, 4, 3, 3, 3, 6, 8};
// how much of the paint each stretch of the mouth's inside gets, beside the head's height as 1: the teeth are seen, the rest is dark
double INSIDE(int k) { return k == A::lineL ? 0.005 : k == A::gumL ? 0.02 : k == A::bitL ? 0.018 : k == A::lineM ? 0.006 : k == A::bitU ? 0.032 : k == A::gumU ? 0.005 : 0; }

}  // namespace

V2 beforeEyes(const MeshBuilder& b, const Rig& rig) {
  const Vec3 E = eyeOf(rig);
  const double r = EYEPIECE / rig.K, far = 0.12, near = 0.05;
  // the line of sight, a ring halfway out and the rim: how far out each of them meets something
  List<V2> ring = {{0, 0}};
  for (int n = 0; n < 2; n++)
    for (int i = 0; i < 8; i++) {
      const double k = n ? 1 : 0.5, a = (i + double(n) / 2) * TAU / 8;
      ring.push_back({k * r * cos(a), k * r * sin(a)});
    }
  Doubles met[2] = {Doubles(ring.size()), Doubles(ring.size())};
  for (const auto& [name, s] : b.sinks) {
    const Doubles& p = s->pos;
    const List<int>& ix = s->idx;
    for (size_t t = 0; t < ix.size(); t += 3) {
      const int i = ix[t] * 3, j = ix[t + 1] * 3, k = ix[t + 2] * 3;
      if (max(p[i + 2], p[j + 2], p[k + 2]) <= E.z || min(p[i + 2], p[j + 2], p[k + 2]) - E.z > far || max(p[i + 1], p[j + 1], p[k + 1]) < E.y - r || min(p[i + 1], p[j + 1], p[k + 1]) > E.y + r) continue;
      for (int side = 0; side < 2; side++) {
        const double ex = side ? -E.x : E.x;
        if (max(p[i], p[j], p[k]) < ex - r || min(p[i], p[j], p[k]) > ex + r) continue;
        const double ux = p[j] - p[i], uy = p[j + 1] - p[i + 1], vx = p[k] - p[i], vy = p[k + 1] - p[i + 1], d = ux * vy - uy * vx;
        if (abs(d) < 1e-12) continue;
        for (size_t n = 0; n < ring.size(); n++) {
          const double qx = ex + ring[n][0] - p[i], qy = E.y + ring[n][1] - p[i + 1], u = (qx * vy - qy * vx) / d, v = (ux * qy - uy * qx) / d;
          if (u < 0 || v < 0 || u + v > 1) continue;
          const double at = p[i + 2] + u * (p[j + 2] - p[i + 2]) + v * (p[k + 2] - p[i + 2]) - E.z;
          if (at > met[side][n] && at <= far) met[side][n] = at;
        }
      }
    }
  }
  V2 out{0, 0};
  for (int side = 0; side < 2; side++) {
    const bool across = std::all_of(met[side].begin(), met[side].end(), [](double z) { return z > 0; });
    for (const double z : met[side]) if (across || z <= near) out[side] = max(out[side], z);
  }
  return out;
}

Vec3 noseTip(Ctx& c) {
  const Tube& head = c.t.head;
  const Dims& d = c.d;
  const double U = d.hh / HH;
  const BodyParams& P0 = c.rig.params;
  Vec3 p, n;
  head.surf(head.tOf(d.chinY + (NOSE_FOOT / HH) * d.hh), PI / 2, p, n);
  return Vec3(0, d.chinY + (noseTipY(P0.noseBridge) / HH) * d.hh, p.z + (teeth(0, NOSE_FOOT) * n.z + NOSE * (0.35 + 0.65 * P0.noseSize) + 0.0012) * U);
}

HeadGrid buildHeadGrid(Ctx& c, const FaceOptions& face) {
  const Tube& head = c.t.head;
  const BodyParams& P0 = c.rig.params;
  const Dims& d = c.d;
  const double U = d.hh / HH;
  const double chinY = d.chinY;
  const double D = clamp(c.headDetail.value_or(c.detail), 0.5, 2);
  const double ns = 0.35 + 0.65 * P0.noseSize;

  // ---- columns: dense across the face, sparse round the back ---------------------
  const int half = static_cast<int>(max(16, round(66 * D)));
  const int cols = half * 2;
  const auto dens = [](double a) { return 1 + 5 * exp(-((a / 48) * (a / 48))) + 3.5 * exp(-((a / 10) * (a / 10))) + 6 * exp(-((a / 7) * (a / 7))); };
  Doubles cdf = {0};
  for (int a = 0; a < 180; a++) cdf.push_back(cdf[a] + dens(a + 0.5));
  const auto angleAt = [&](int k) {
    // k in 0..half → angle from the front in degrees
    const double target = (double(k) / half) * cdf[180];
    int a = 0;
    while (a < 179 && cdf[a + 1] < target) a++;
    return a + (target - cdf[a]) / (cdf[a + 1] - cdf[a]);
  };
  Floats angF(cols);  // column 0 is the back seam; angles run -180 → 180
  const F32 ang(angF);
  for (int j = 0; j < cols; j++) {
    const int k = j - half;
    ang[j] = k < 0 ? -angleAt(-k) : angleAt(k);
  }

  // texture u: the face gets about twice the texels of the back of the head, not the five times its columns would give it
  Floats ucF(cols + 1);
  const F32 uc(ucF);
  for (int j = 0; j < cols; j++) {
    const double a0 = ang[j], a1 = j + 1 < cols ? double(ang[j + 1]) : 180;
    const double mid = (a0 + a1) / 2;
    uc[j + 1] = uc[j] + (a1 - a0) * (1 + 1.1 * exp(-((mid / 52) * (mid / 52))));
  }
  for (int j = 1; j <= cols; j++) uc[j] /= uc[cols];

  // ---- rows -----------------------------------------------------------------------
  // (a real head is seen against the light: more rows over the crown)
  int counts[STRETCHES];
  for (int k = 0; k < STRETCHES; k++) counts[k] = COUNTS[k] == 1 ? 1 : static_cast<int>(max(2, round((c.combed && k >= STRETCHES - 2 ? 1.9 * COUNTS[k] : COUNTS[k]) * D)));
  List<int> rowSeg = {0};
  Doubles rowQ = {0};
  int at[ANCHORS] = {};
  for (int k = 0; k < STRETCHES; k++) {
    for (int i = 1; i <= counts[k]; i++) {
      double q = double(i) / counts[k];
      if (k == 0) q = pow(q, 1.8);
      if (k == STRETCHES - 1) q = 1 - pow(1 - q, 1.8);
      rowSeg.push_back(k);
      rowQ.push_back(q);
    }
    at[k + 1] = static_cast<int>(rowSeg.size()) - 1;
  }
  const Anchors row{at[0], at[1], at[2], at[3], at[4], at[5], at[6], at[7], at[8], at[9], at[10], at[11], at[12], at[13], at[14], at[15], at[16], at[17], at[18], at[19], at[20]};
  const int rows = static_cast<int>(rowSeg.size());
  Floats vrF(rows);
  const F32 vr(vrF);
  for (int i = 1; i < rows; i++) {
    const double f0 = i == 1 ? 0 : lerp(NOM[rowSeg[i - 1]], NOM[rowSeg[i - 1] + 1], rowQ[i - 1]);
    const double f1 = lerp(NOM[rowSeg[i]], NOM[rowSeg[i] + 1], rowQ[i]);
    const double mid = (f0 + f1) / 2;
    // half as many texels again for the face as for the crown and under the chin
    // (and twice that for the rows that go in under the nose: they are a longer way than their height on the face)
    if (INSIDE(rowSeg[i]) != 0) vr[i] = vr[i - 1] + INSIDE(rowSeg[i]) / counts[rowSeg[i]];
    else vr[i] = vr[i - 1] + (f1 - f0) * (1 + 0.5 * ss(0.03, 0.1, mid) * (1 - ss(0.62, 0.72, mid))) * (rowSeg[i] == A::base ? 2 : 1);
  }
  for (int i = 1; i < rows; i++) vr[i] /= vr[rows - 1];

  // ---- feature layout ---------------------------------------------------------------
  const auto [w0, hu0, hl0] = EYE_SHAPE[face.eyes];
  // a round, young face has round eyes: less wide, more open, and more iris than white
  const double rounded = ss(1.12, 1.4, P0.cheeks);
  // how deep the eyes are set: deeper on a hard face, hardly at all on a round one
  const double deepSet = (1 - 0.5 * rounded) * lerp(0.6, 1.6, ss(0.85, 1.15, P0.jaw));
  // (`toon`: a storybook's eye is rounder, a cartoon's an egg on its end, open all round the iris)
  const double toon = c.toon, flat = ss(0.5, 1, toon), tale = min(1, 2 * toon);
  const EyePlace place = eyePlace(P0, w0);
  const double xc = place.xc, w = place.w, es = place.es, tall = place.tall;  // (a drawn eye is wide open; a person's lid lies over the top of the iris)
  const double hu = lerp(hu0 * tall * (1 + 0.2 * rounded) * (1 - 0.27 * c.natural) * (1 + 0.24 * tale), 1.12 * w * pow(hu0 / 0.0084, 0.5), flat),
    hl = lerp(hl0 * tall * (1 + 0.1 * rounded) * (1 - 0.1 * c.natural) * (1 + 0.24 * tale), 1.04 * w * pow(hl0 / 0.006, 0.5), flat);
  // (and so has any wide-open eye, or it is all white and stares)
  const double iris = lerp(1 + min(0.3, 0.25 * max(0, es - 1) + 0.1 * rounded), 1, flat);
  // (a broad face has its eyes and cheekbones further apart)
  const double wide = lerp(1, P0.faceWidth, 0.8);
  const double ye = FE * HH;
  const double ym = FM * HH;
  // a narrow jaw carries a smaller mouth
  const double wm = 0.0272 * lerp(1, P0.jaw, 0.7) * P0.mouthWidth;
  const double noseW = lerp(1, P0.noseWidth, 0.9);
  // the nose in profile: scooped and turned up, or high and hooked
  const double snub = max(0, -P0.noseBridge), hook = max(0, P0.noseBridge);
  // (a mouth drawn full is a duck's on a person)
  const double lips = lerp(lerp(P0.lips, 0.62 + 0.3 * P0.lips, c.natural), 0.3 * P0.lips, max(flat, 0.45 * tale));
  const double cheeks = P0.cheeks;
  // hollow cheeks sink further in, full ones not at all
  const double hollow = clamp(1 - 1.6 * (cheeks - 1), 0, 1.7);
  const double chin = lerp(0.72, 1.36, (P0.chin - 0.6) / 0.8);
  const bool open = face.mouth == "open";
  // (at rest the line rises a little to the corners, as a pleasant face's does)
  const double cv = face.mouth == "smile" ? 0.0068 : face.mouth == "frown" ? -0.0036 : 0.0013 * (1 - 0.85 * c.natural) + 0.0035 * toon;
  const auto tOf = [&](double f) { return head.tOf(chinY + f * d.hh); };
  const auto baseX = [&](double f, double theta) {
    Vec3 p, n;
    head.surf(tOf(f), theta, p, n);
    return p.x / U;
  };
  // the skull's own surface at a height, so far from the middle
  const auto skullZ = [&](double f, double at) {
    double prevX = 0, prevZ = 0;
    for (int a = 0; a <= 84; a += 2) {
      Vec3 p, n;
      head.surf(tOf(f), (90 - a) * DEG, p, n);
      const double x = p.x / U;
      if (x >= at) return lerp(prevZ, p.z, a == 0 ? 0 : (at - prevX) / max(1e-6, x - prevX));
      prevX = x;
      prevZ = p.z;
    }
    return prevZ;
  };
  // The lids are a piece of a sphere a lid's thickness over the ball, and the sphere is hung by the corners of the eye:
  // the inner one sits deep beside the root of the nose, the outer one only a little behind the bone that turns to the
  // temple there (both further on a hard face), so an eye faces nearly forward under its brow. So the ball's middle is nearer the nose than the
  // eye's, and the eye looks out of the face a little to its side, as eyes do.
  // (a person's iris is a third smaller against the eye than the comic's, and the ball rounder)
  const double eyeBall = lerp(EYE_BALL, 1.28, c.natural), irisK = lerp(lerp(IRIS, 0.375, c.natural), 0.56, flat);
  const double ball = eyeBall * w;
  const double R = ball * U;
  const double RL = (ball + LID_GAP) * U;
  const double cy = chinY + FE * d.hh;
  const double zIn = skullZ(FE, xc - w) - (0.0042 + 0.0024 * deepSet) * U, zOut = skullZ(FE, xc + w) - (0.0002 + 0.001 * deepSet) * U;
  const double chord = hyp(w * U, (zOut - zIn) / 2), behind = sqrt(RL * RL - chord * chord);
  const double turnX = (-((zOut - zIn) / 2) / chord) * behind;
  const double cz = (zIn + zOut) / 2 - ((w * U) / chord) * behind;
  const Vec3 centreL(xc * U - turnX, cy, cz);
  const double eyeCap = asin(irisK / eyeBall) / IRIS_AT, irisRim = eyeCap * pow(2 * irisRho(iris) * IRIS_EDGE, 1 / 0.6);
  const Vec3 centreR(-(xc * U - turnX), cy, cz);
  // how steeply the skull itself goes back past the outer corner
  const double slopeOut = (skullZ(FE, xc + w) - skullZ(FE, xc + w + 0.012)) / (0.012 * U);
  // (the lower lid is thin and lies close on the ball; the upper one is thicker, and its edge shades the eye. Towards
  // the outer corner the ball turns away under the lids faster than the side of the head does: there they leave it
  // and run straight, a little steeper than the bone they come to, or the corner is a pit with a ridge behind it.)
  const auto lidZ = [&](const Vec3& C, double px, double py, double gap) {
    const double r = R + gap * U, side = sign(C.x), dx = side * (px - C.x), dy = py - C.y;
    const double x0 = sqrt(max(0, r * r - dy * dy)) * sin(atan(slopeOut) + 0.1);
    if (dx <= x0) return C.z + sqrt(max(0, r * r - dx * dx - dy * dy));
    return C.z + sqrt(max(0, r * r - x0 * x0 - dy * dy)) - tan(atan(slopeOut) + 0.1) * (dx - x0);
  };

  const int many = rows * cols;
  Floats PF(many * 3), XF(many), YF(many), FF(many), underF(many), holeF(many), inEyeF(many), NF(many * 3);
  const F32 P(PF), X(XF), Y(YF), F(FF), under(underF), hole(holeF), N(NF);
  // (how much a place is an eye's: all of it between the lids and on them, none a little way off)
  const F32 inEye(inEyeF);
  double act[ANCHORS];
  // The lids across an eye, from -1 at the inner corner to 1 at the outer one, as heights over the eye line. The
  // corners lie on a slant, the inner one low, and the opening is a leaf between them: the upper lid climbs quickly out
  // of the inner corner, is highest a third of the way across and comes down long to a point at the outer one; the
  // lower one hangs between the two in a shallower belly, deepest a little to the outside.
  const double yt = w * lerp(0.15 + 0.32 * P0.eyeTilt, 0.12 * P0.eyeTilt, flat);
  const auto arch = [=](double s) { return lerp((pow(1 - s, 1.1) * sqrt(1 + s)) / 1.1222, sqrt(1 - s * s), max(flat, 0.35 * tale)); };
  // (`over`: the edge of the upper lid; the fold over the lid keeps to it)
  const auto over = [&](double s) { return yt * clamp(s, -1, 1) + hu * arch(clamp(s, -1, 1)); };
  const auto lids = [=](double s) -> V2 {
    const double sc = clamp(s, -1, 1), yc = yt * sc;
    return {yc - hl * pow(1 - sc * sc, lerp(0.8, 0.5, flat)) * (1 + 0.12 * sc * (1 - flat)), yc + hu * arch(sc)};
  };
  Floats eyeSF(cols, 9.f);
  const F32 eyeS(eyeSF);
  const auto g2 = [](double x, double sx, double y, double sy) { return exp(-(x * x) / (sx * sx) - (y * y) / (sy * sy)); };
  // a heavy jaw comes with a heavy brow; a slight one with a smooth forehead, full cheeks and lips and a round chin
  // (and so does a face with full cheeks, whatever its jaw: a child's)
  const double browK = clamp(0.2 + 3.2 * (P0.jaw - 0.82), 0.2, 1.15) * (1 - 0.8 * rounded);
  const double soft = max(1 - ss(0.86, 1, P0.jaw), rounded);
  // how far over its edge the upper lid folds (a sleepy eye is hooded)
  const double fold = (face.eyes == "sleepy" ? 0.0017 : 0.0026) * es;
  // (nearer to the edge at the corners)
  const auto foldAt = [&](double s) { return fold * (0.45 + 0.55 * (1 - pow(clamp(s, -1, 1), 2))); };
  // a big eye wants room: the brow and the skin under it ride up over one that would not fit under them
  const double browUp = max(0, hu + fold - 0.0132);

  // The broad forms of a face (brow, sockets, cheeks, the arch of the teeth, the chin), at a place on the head and so far
  // round it: out along the skull's normal and straight forward.
  const double nat = c.natural;
  const Marks marks{.xc = xc, .ye = ye, .w = w, .hl = hl, .ym = ym, .wm = wm, .yN = FN * HH, .noseW = noseW, .hard = ss(0.88, 1.05, P0.jaw) * (1 - rounded), .aged = face.lines == "aged" ? 1 : face.lines == "heavy" ? 0.4 : 0, .round = rounded, .cheeks = cheeks};
  const double yN0 = FN * HH + 0.0063, aged = face.lines == "aged" ? 1 : face.lines == "heavy" ? 0.5 : 0;
  struct Broad { double out, ahead; };
  const auto broad = [&](double x, double y, double a) -> Broad {
    const double ax = abs(x), ex = ax - xc, ey = y - ye;
    double dn = 0, dz = 0;
    // the brow: a soft ridge that arches over each eye and falls away to the temple
    const double tb = clamp((ax - 0.006) / 0.052, 0, 1);
    const double yb = ye + 0.0252 + browUp + 0.003 * sin(PI * pow(tb, 0.8)) - 0.0035 * tb * tb;
    dn += 0.002 * browK * exp(-((y - yb) * (y - yb)) / (0.0125 * 0.0125)) * ss(0.002, 0.02, ax) * (1 - ss(0.04, 0.068, ax));
    dn += 0.0019 * browK * g2(x, 0.013, y - (ye + 0.027), 0.0095);
    // (the smoothest forehead still turns at the brow: a line of bone over the eye, and the lid lies back under it)
    dn += 0.0011 * exp(-((y - yb + 0.002) * (y - yb + 0.002)) / (0.0065 * 0.0065)) * ss(0.004, 0.02, ax) * (1 - ss(0.042, 0.066, ax));
    // (its outer end, where the forehead turns to the temple: the widest a face is seen from the front quarter)
    dn += 0.0034 * exp(-pow((abs(a) - 48) / 13, 2) - pow((y - (ye + 0.017)) / 0.019, 2));
    // under it the socket, hollow over the inner half of the eye on a hard face
    dz -= (0.0016 + 0.0016 * deepSet) * (1 - rounded) * g2(ex + 0.2 * w, 0.018, ey - hu - fold - 0.0045, 0.0055);
    // the root of the nose sits back between the eyes
    dz -= 0.0028 * (1 - 0.8 * hook) * (1 - min(1, 2 * snub)) * (1 - 0.5 * rounded) * g2(x, 0.014, y - (ye + 0.004), 0.011);
    // The face is not the front of an egg. Either side of the nose it lies well back at the height of the eyes: they
    // are in that plane, the nose stands out of it, and the brow and the cheeks are what is left standing round it.
    // (deepest at the eyes themselves: under an eye the cheek comes forward as it goes down, and takes the light)
    dz -= 0.0065 * g2(ax - 0.03, 0.019, y - (ye - 0.004), y > ye - 0.004 ? 0.027 : 0.021);
    // (and behind the outer corner of the eye the side of the head falls in, between the end of the brow and the
    // cheekbone: measured round the head, or it is a groove all the way to the ear)
    dn -= 0.0012 * exp(-pow((abs(a) - 62) / 13, 2) - pow((ey + 0.008) / 0.017, 2));
    // the cheekbone, below the outer corner of the eye, and the cheek falling in under it
    dn += 0.0027 * (1 - 0.6 * rounded) * g2(ax - 0.049 * wide, 0.018, y - 0.0835, 0.0135);
    dn -= 0.0024 * (1 - 0.5 * soft) * hollow * g2(ax - 0.047 * wide, 0.016, y - 0.052, 0.02);
    // (the cheek ends in a fold that runs from the wing of the nose out past the corner of the mouth: hardly there on the young)
    const double fx = ax - 0.0165 * noseW - (yN0 - y) * 0.5;
    dn -= (0.0005 + 0.0011 * aged) * (1 - 0.7 * rounded) * exp(-pow(fx / (fx > 0 ? 0.0035 : 0.007), 2)) * ss(ym - 0.012, ym + 0.006, y) * (1 - ss(yN0, yN0 + 0.007, y));
    // full cheeks: an apple under each eye
    if (cheeks > 1) dn += 0.007 * (cheeks - 1) * g2(ax - 0.039 * wide, 0.021, y - 0.068, 0.024);
    // the teeth stand in an arch, and the lips lie on it
    dn += teeth(x, y);
    // the groove under the lower lip, then the chin: a small ball
    dn -= 0.0026 * lerp(0.55, 1, min(1.4, chin)) * g2(x, 0.017, y - (ym - 0.0165), 0.0065);
    dn += 0.0058 * chin * (1 - 0.3 * soft) * g2(x, 0.0155, y - 0.0135, 0.0125);
    if (nat != 0) dn += nat * (0.0018 * g2(x, 0.014, y - 0.016, 0.009) - 0.0022 * g2(x, 0.021, y - (ym - 0.0175), 0.0055));
    if (nat != 0) dn += nat * flesh(ax, y, abs(a), marks);
    // (a cartoon's face is a ball with a nose on it)
    return {dn * (1 - 0.7 * flat), dz * (1 - 0.75 * flat)};
  };
  // the middle line of the face at a height, in the head's own depth
  const auto midZ = [&](double y) {
    Vec3 p, n;
    head.surf(tOf(y / HH), PI / 2, p, n);
    const Broad b = broad(0, y, 0);
    return p.z + (b.out * n.z + b.ahead) * U;
  };

  // The nose is a solid in the head's own space, and the grid of the face is drawn over it. Its upper part stands
  // straight out of the face: a ridge from the root between the eyes down to the tip, and the tip, the end of an egg.
  // Its lower part is a body, widest at the wings, cut off underneath by the surface one sees in under a nose. The
  // forms run into each other and into the face softly. Under the tip the rows of the grid turn in and run back along
  // the underside to the lip: it is a surface of its own, which a height over the face cannot be, and the nostrils are
  // places on it.
  // (heights over the chin and widths at U = 1; depths from the face's middle line at the foot of the nose and at its root)
  // a big nose is longer more than it is wider (a caricature's is thick as well, or it is a thorn)
  const double nk = 0.75 + 0.25 * ns + 0.3 * max(0, ns - 1.49);
  const double yS = NOSE_FOOT, yT = noseTipY(P0.noseBridge), yNas = (FE + 0.03) * HH;
  const double zS = midZ(yS), zNas = midZ(yNas) + 0.0006 * (1 - snub) * U, zT = zS + NOSE * ns * U;
  const auto smax = [](double p, double q, double k) {
    const double h = max(0, k - abs(p - q)) / k;
    return max(p, q) + 0.25 * h * h * k;
  };
  // (the tip: the end of an egg, so wide, so high and so deep)
  const double tX = lerp(0.0068, 0.0084, nat) * noseW * nk, tY = lerp(0.0076, 0.0082, nat) * nk, tZ = 0.0092 * nk;
  // (the ridge: from the top of the tip to the root)
  // (it ends in a round over the tip, of radius rD; yD is where that round begins)
  const double hump = (0.0004 * (1 - snub) + 0.0046 * hook) * ns, sag = (0.0009 + 0.0016 * soft + 0.005 * snub) * (1 - hook) * min(ns, 1.5), rD = 0.0045 * nk;
  double slopeD = 1.3, yD = yT, zD = zT;
  for (int n = 0; n < 3; n++) {
    yD = yT + slopeD * rD;
    zD = zT - (0.0003 + 0.5 * slopeD * slopeD * rD) * U;
    // (a caricature's no steeper than so: the round would begin over the root)
    slopeD = min(lerp(6, 2.4, ss(1.49, 1.65, ns)), ((zD - zNas) / U + 6.75 * sag) / (yNas - yD));
  }
  const auto upper = [&](double x, double y) {
    // the ridge: straight, sagging (a snub nose) or over a hump (a hooked one); round on top, and its sides slopes that
    // are steeper toward the tip
    const double t = (y - yD) / (yNas - yD), tc = clamp(t, 0, 1);
    // (the sag is deepest a third of the way up from the tip)
    double ridge = t < 0 ? zD + (slopeD * (yD - y) - ((yD - y) * (yD - y)) / (2 * rD)) * U : lerp(zD, zNas, t) + (hump * exp(-pow((t - 0.45) / 0.27, 2)) - sag * 6.75 * tc * (1 - tc) * (1 - tc)) * U - 0.5 * max(0, y - yNas) * U;
    // (between the eyes it is broad and nearly flat on top: a saddle the brow comes down into, not a ridge-pole)
    const double ra = lerp(0.0048, 0.006, pow(tc, 2)) * noseW;
    // (a big nose stands higher, not as much wider: its sides are steeper)
    ridge -= lerp(1.6, 0.6, tc) * max(1, pow(ns, 0.8)) * (hyp(x, ra) - ra) * U;
    // the tip
    const double r2 = pow(x / tX, 2) + pow((y - yT + 0.0003) / tY, 2);
    const double ball = zT + tZ * U * ((r2 < 1 ? sqrt(1 - r2) : -2 * (sqrt(r2) - 1)) - 1);
    return smax(ridge, ball, 0.003 * U);
  };
  // The lower nose in its own measure: v up from its foot, w out of the face there.
  // (a nostril: a place on the underside between the middle and a wing, its front end nearer the middle. It is
  // painted there, dark, and not dug: seen from in front the far wall of any pit under a nose faces the light, and the
  // pit is a lump.)
  const double hX = lerp(0.0062, 0.0073, nat) * noseW * nk, hW = lerp(0.0066, 0.006, nat) * ns, hA = lerp(0.0026, 0.0028, nat) * noseW * nk, hB = lerp(0.0047, 0.0052, nat) * ns, toeC = cos(22 * DEG), toeS = sin(22 * DEG);
  // (underneath it rises to the tip: a nose turned up shows more of that, a hooked one none. Across, it is a keel:
  // lowest along the middle, where the tip stands on the lip, and rising either way to the rim of a wing. One plain
  // surface that faces down all over, for the same reason.)
  const double tanB = lerp(0.4, 0.27, nat) + 0.12 * snub - 0.34 * hook, cosB = 1 / hyp(1, tanB);
  const auto floorAt = [&](double ax, double w) { return tanB * w * (1 - 0.2 * ss(0.004 * noseW, 0.011 * noseW, ax)) + 0.0028 * nk * ss(0.002 * noseW, 0.0105 * noseW * nk, ax); };
  // (the tip again, as what it is underneath: the egg's end stood on the underside, round where it turns in to it. As
  // wide all the way down: narrower under the tip it overhangs, and the columns of the grid cannot follow a wall that
  // leans over beside them.)
  const double tW = (zT - zS) / U - tZ, vT = yT - 0.0003 - yS;
  // (the body: a wedge lying on the underside, broad across the foot and narrowing forward into the tip; and on either
  // end of it a wing, a lobe of its own with a groove over it)
  const double bX = 0.0108 * noseW * nk, bY = 0.0065 * nk, bZ = 0.0205 * max(ns, 0.05), bV = 0.0035 * nk, bW = -0.003;
  // (a small nose has small wings, or it is three buttons in a row)
  const double na = min(1, pow(max(ns, 0.05), 0.8)) * nk;
  const double aX = (0.0058 * nk + lerp(0.0044, 0.0058, nat) * na * (1 - 0.35 * max(0, noseW - 1))) * noseW, aV = 0.0052 * na, aW = 0.0022 * ns, broadK = max(1, noseW), aRx = lerp(0.0041, 0.0045, nat) * noseW * sqrt(broadK) * na, aRv = lerp(0.0058, 0.0074, nat) * broadK * na, aRw = lerp(0.0084, 0.0098, nat) * na;
  // (how far inside the lower nose a place is; `up`: how far inside the upper. Where its sides turn in underneath
  // they are round: a big round under the tip, a smaller one along the rim of a wing.)
  const auto lower = [&](double x, double v, double w, double up) {
    const double ax = abs(x);
    const double tip = 0.0085 * nk * (1 - hyp(ax / tX, max(0, v - vT) / tY, max(0, w - tW) / tZ));
    // (the wedge's powers are dear, and it is of no account where it is this far under the other two)
    const double bx = ax / bX, bz = abs(w - bW) / bZ, bv = (v - bV) / bY, most = smax(up, tip, 0.003);
    const double body = bY * (1 - max(bx, bz, abs(bv))) < most - 0.0035 ? -1 : bY * (1 - hyp(pow(pow(bx, 1.15) + pow(bz, 1.15), 1 / 1.15), bv));
    const double ala = 0.0048 * na * (1 - hyp((ax - aX) / aRx, (v - aV) / aRv, (w - aW) / aRw));
    const double n = smax(smax(most, body, 0.0035), ala, lerp(0.0045, 0.0022, nat) * broadK), f = (v - floorAt(ax, w)) * cosB;
    const double r = lerp(0.0052, 0.0028, ss(0.0035 * noseW, 0.009 * noseW, ax)) * nk;
    return max(r, min(n, f)) - hyp(max(r - n, 0), max(r - f, 0));
  };
  // (it comes out of the cheeks and the brow softly, and stands on the lip with a crease)
  const auto kJ = [&](double y) { return lerp(0.003, 0.005, ss(yT - 0.004, yT + 0.012, y)) * max(1, ns) * lerp(1, lerp(0.6, 1, ss(yT - 0.002, yT + 0.008, y)), nat); };
  // The face down one column of the grid, by height, from under the foot of the nose to over its tip; and with it the
  // solid there: the face and the nose, run together (heights over the chin and depths at U = 1; more than 0 inside).
  // (and the upper nose with them: asked for at every step of every ray, it is a table too)
  constexpr int TN = 72;
  const double T0 = yS - 0.01, TS = 0.0005;
  double tz[TN] = {}, tx[TN] = {}, tu[TN] = {}, tk[TN] = {};
  const auto solid = [&](double y, double z) {
    const double n = clamp((y - T0) / TS, 0, TN - 1.001);
    const int n0 = static_cast<int>(floor(n));
    const double fr = n - n0;
    const double x = tx[n0] + (tx[n0 + 1] - tx[n0]) * fr;
    return smax(tz[n0] + (tz[n0 + 1] - tz[n0]) * fr - z, lower(x, y - yS, z - zS / U, tu[n0] + (tu[n0 + 1] - tu[n0]) * fr - z), tk[n0] + (tk[n0 + 1] - tk[n0]) * fr);
  };
  // (how far from a place inside it, in a direction, its surface is: in steps of half as far as the place is inside,
  // and of under a millimetre near the surface, where a groove between two forms is narrow)
  const auto reach = [&](double y, double z, double dy, double dz) -> double {
    double t0 = 0, t1 = 0.00075;
    for (double s = 0; t1 < 0.05 && (s = solid(y + dy * t1, z + dz * t1)) > 0;) t0 = t1, t1 += clamp(0.5 * s, 0.00075, 0.004);
    if (t1 >= 0.05) return -1;
    for (int n = 0; n < 10; n++) {
      const double tm = (t0 + t1) / 2;
      if (solid(y + dy * tm, z + dz * tm) > 0) t0 = tm;
      else t1 = tm;
    }
    return (t0 + t1) / 2;
  };

  for (int j = 0; j < cols; j++) {
    const double a = ang[j];
    const double theta = (90 - a) * DEG;
    const bool front = abs(a) < 90;
    // (rows crowd to the tip of the nose and its wings, where the forms are small)
    const double nb = exp(-(a / 14) * (a / 14)), mb = exp(-(a / 30) * (a / 30));
    for (int k = 0; k < ANCHORS; k++) act[k] = NOM[k];
    double sE = 9, sM = 9, lineY = 0, tU = 0, away = 1;
    if (front) {
      // eyelids
      const double xe = baseX(FE, theta);
      sE = (abs(xe) - xc) / w;
      eyeS[j] = sE;
      const double bl = ss(1, 2, abs(sE));
      away = bl;
      const auto [lo, up] = lids(sE);
      act[A::lidU] = lerp(FE + up / HH, NOM[A::lidU], bl);
      act[A::lidL] = lerp(FE + lo / HH, NOM[A::lidL], bl);
      // the fold of the upper lid runs along its edge, nearer to it at the corners
      act[A::crease] = lerp(FE + (over(sE) + foldAt(sE)) / HH, NOM[A::crease], bl);
      // (and a cartoon's eye reaches down past where the cheek begins on others)
      if (toon != 0) act[A::eyeLo] = min(NOM[A::eyeLo], lerp(FE + lo / HH - 0.016, NOM[A::eyeLo], bl));
      act[A::eyeHi] = NOM[A::eyeHi] + ((1 - bl) * browUp) / HH;
      act[A::brow] = NOM[A::brow] + ((1 - bl) * browUp) / HH;
      // lips
      const double xm = baseX(FM, theta);
      sM = xm / wm;
      const double blm = ss(1, 1.6, abs(sM));
      const double sm = clamp(sM, -1, 1);
      // the line dips where the middle of the upper lip rests on the lower
      lineY = cv * (pow(abs(sm), 1.3) - 0.35) - 0.00015 * exp(-(sm * sm) / (0.2 * 0.2));
      // upper lip: a bow with two peaks and a dip between them, and from the peaks a long taper to the corners
      // (the red of the lips stops short of the corners, and the line runs on alone into the cheek)
      const double am = min(1, abs(sm) / LIP_REACH);
      tU = am < 0.25 ? 1 - 0.24 * pow(cos((PI / 2) * (am / 0.25)), 1.4) : pow(1 - pow((am - 0.25) / 0.75, 1.3), 0.95);
      const double gap = open ? 0.0075 * pow(1 - sm * sm, 0.8) : 0;
      const double yU = lineY + 0.00005;
      const double yM = lineY - gap * 0.5;
      const double yL = lineY - gap - 0.00005;
      const auto set = [&](int k, double y) { act[k] = lerp(FM + y / HH, NOM[k], blm); };
      set(A::lineU, yU);
      set(A::lineM, yM);
      set(A::lineL, yL);
      set(A::lipT, yU + 0.0004 + 0.0072 * lips * (0.86 + 0.29 * soft) * tU);
      // (the lower edge of the lower lip is level across the middle, whatever the line does, and comes up to it at the ends)
      const double yL0 = -0.35 * cv - 0.0008 - 0.0092 * lips * (0.9 + 0.2 * soft), toLine = pow(am, 2.3);
      set(A::lipB, min(yL - 0.0004, lerp(yL0, yL - 0.0004, toLine)));
      // the nose tip hangs lower than its row would sit: lower still on a hooked nose, and hardly on one turned up
      const double xt = baseX(NOM[A::tip], theta);
      act[A::tip] = lerp(NOM[A::tip], yT / HH, exp(-(xt * xt) / (0.017 * 0.017)));
      // (and the row at its foot lies on the lip under it, clear of the turn into the underside)
      act[A::base] = lerp((yS - 0.0028) / HH, NOM[A::base], ss(0.013, 0.028, abs(xt)));
    }
    for (int i = 0; i < rows; i++) {
      const int k = rowSeg[i];
      const double q = rowQ[i];
      // (over an eye a row lies close beside the edge of either lid, or the edge's turn shades the whole lid)
      const double qf = k == A::eyeLo ? lerp(1 - pow(1 - q, 1.7), q, away) : k == A::lidU ? lerp(pow(q, 1.7), q, away) : k == A::tip ? lerp(q, pow(q, 1.3), nb) : k == A::lipT ? lerp(q, q - (0.6 * sin(TAU * q)) / TAU, mb) : k == A::lineU ? lerp(q, pow(q, 1.25), mb) : k == A::lipB ? lerp(q, 1 - pow(1 - q, 1.25), mb) : k == A::crease ? lerp(pow(q, 2.6), q, away) : q;
      const double f = i == 0 ? 0 : lerp(act[k], act[k + 1], qf);
      Vec3 _p, _n;
      head.surf(tOf(f), theta, _p, _n);
      const int vi = i * cols + j;
      N[vi * 3] = _n.x;
      N[vi * 3 + 1] = _n.y;
      N[vi * 3 + 2] = _n.z;
      const double x = _p.x / U;
      const double y = (_p.y - chinY) / U;
      const double ax = abs(x);
      const double sgn = x >= 0 ? 1 : -1;
      // (how much of a face there is here: by the way round the head, the same all the way up, to the turn under the chin. By the lie of the skull
      // it changes from ring to ring where the skull is square, and every form on the face is banded with it.)
      const double fw = front ? (1 - ss(58, 86, abs(a))) * (1 - ss(0.45, 0.85, -_n.y)) : 0;
      X[vi] = x;
      Y[vi] = y;
      F[vi] = fw;
      if (fw > 0) {
        const Broad forms = broad(x, y, a);
        double dn = forms.out;
        const double dz = forms.ahead;
        const double ex = ax - xc;
        const double ey = y - ye;
        // ---- mouth ----
        const bool inM = abs(sM) < 1;
        const double tapM = inM ? pow(1 - sM * sM, 0.75) : 0;
        const double tap = abs(sM) < LIP_REACH ? pow(1 - (sM / LIP_REACH) * (sM / LIP_REACH), 0.75) : 0;
        const double plump = lerp(1, lips, 0.6) * (1 + 0.15 * soft);
        // A lip is a form of its own, and its border is what draws a mouth. The upper lip leads at its border, where the
        // skin under the nose comes forward to it, and from there is a plane that faces down to the line between the
        // lips, with a small bead in the middle. The lower one is a fuller cushion: its top is a shelf under the upper
        // lip, and it rolls under into the groove over the chin with no border to speak of.
        const double lipU = plump * (0.0034 + 0.0007 * exp(-(sM * sM) / (0.18 * 0.18))) * tap, lipL = plump * 0.0038 * pow(tap, 1.3);
        const double rimU = 0.88 * lipU, rimL = 0.12 * lipL;
        // (from its border the upper lip goes down and back to the line: a plane that faces a little down, and is seen)
        // (fullest a quarter of the way down from the border, and round there: seen from the side a lip is no wedge)
        if (k == A::lineU && inM) dn += lipU * (qf > 0.72 ? 1 - 0.12 * pow((qf - 0.72) / 0.28, 2) : 0.1 + 0.9 * (1 - pow(1 - qf / 0.72, 1.5)));
        if (k >= A::lipT && inM && y < yS) {
          // (the skin over the border comes forward to it a long way up, and turns there: the border is a ridge; under
          // the nose it is the face again)
          const double above = max(0, y - act[A::lipT] * HH);
          dn += rimU * (0.25 * exp(-pow(above / 0.0012, 1.5)) + 0.75 * exp(-pow(above / 0.007, 1.5))) * (1 - ss(-0.007, -0.0005, y - yS));
        }
        // (the lower lip is fullest two fifths of the way down from the line, and rolls under from there)
        if (k == A::lipB && inM) dn += lipL * (qf > 0.58 ? 0.15 + 0.85 * pow(sin((PI / 2) * ((1 - qf) / 0.42)), 0.8) : lerp(1, 0.12, pow(ss(0.42, 1, 1 - qf), 0.9)));
        if (k == A::chin && inM) dn += rimL * exp(-pow(max(0, act[A::lipB] * HH - y) / 0.004, 2));
        const bool onLine = i >= row.lineL && i <= row.lineU;
        if (onLine && inM) dn -= 0.0003 * tapM;
        // the corners tuck back into the cheeks
        dn -= 0.0015 * g2(ax - wm - 0.001, 0.0058, y - (ym + lineY), 0.0055);
        // philtrum: a shallow channel between two ridges, from the nose to the bow of the lip
        dn -= (0.0009 * exp(-(x * x) / (0.0042 * 0.0042)) - 0.0003 * exp(-((ax - 0.0072) * (ax - 0.0072)) / (0.004 * 0.004))) * (1 - flat) * ss(ym + lineY + 0.004, ym + lineY + 0.009, y) * (1 - ss(yS - 0.002, yS + 0.0025, y));
        _p.addScaledVector(_n, dn * U * fw);
        _p.z += dz * U * fw;

        // ---- eyes ----
        if (abs(sE) < 3) {
          const Vec3& C = sgn > 0 ? centreL : centreR;
          const auto [lo, up] = lids(sE);
          if (k == A::lidL && q > 0.001 && q < 0.999 && abs(sE) < 1) {
            // Between the lids. A lid has a thickness: its edge turns in onto the ball, and only behind that is the dark
            // of the opening, which the ball fills.
            const int n = row.lidU - row.lidL, at = i - row.lidL;
            inEye[vi] = 1;
            if (n >= 3 && (at == 1 || at == n - 1)) {
              const double lip = min(at == 1 ? 0.0003 : 0.0006, 0.3 * (up - lo));
              _p.y = cy + (at == 1 ? lo + lip : up - lip) * U;
              _p.z = C.z + sqrt(max(0, R * R - (_p.x - C.x) * (_p.x - C.x) - (_p.y - C.y) * (_p.y - C.y))) + 0.0001 * U;
            } else {
              // (the hollow behind the ball: as deep as the eye is open there, so none at the corners, or its mouth is a
              // wall of skin across the end of the eye. No shallower: the skin goes in through the ball's surface on its
              // way from a lid's edge, and where it does so at a slant, the line it draws on the ball follows every
              // facet of the two.)
              const double zb = C.z + sqrt(max(0, R * R - (_p.x - C.x) * (_p.x - C.x) - (_p.y - C.y) * (_p.y - C.y)));
              // (the white of the eye lies under the ball's surface, deeper where the iris turns: the hollow is behind that too)
              const double off = acos(clamp((sgn * (_p.x - C.x) * turnX + (zb - C.z) * sqrt(R * R - turnX * turnX)) / (R * R), -1, 1));
              _p.z = max(C.z + 0.55 * R, zb - max(0.0005 * U + whiteUnder(off, R, irisRim, U), (up - lo) * U));
            }
          } else {
            // The lids are the sphere, as far as the fold of the upper one. Round them the face comes to the depth the
            // lids' edge has there: down from the brow, up from the cheek, in from the temple, and steeply back from the
            // side of the nose. So the eye lies in a socket, and there is no hollow of its own between.
            // (past the outer corner that depth goes back as the side of the head does)
            const double mid = (lo + up) / 2, tl = clamp(0.5 + (0.5 * (ey - mid)) / max(0.002, (up - lo) / 2), 0, 1);
            // (the upper lid has its thickness over the eye, not where it climbs out of the inner corner: there it would be a wall)
            const double apart = clamp((up - lo) / 0.006, 0, 1) * lerp(0.25, 1, ss(-1, -0.45, sE)), thin = lerp(0.0003, 0.0007, apart), thick = lerp(0.0003, lerp(0.0017, 0.0009, nat), apart);
            const double top = over(sE) + foldAt(sE);
            const double hold = lidZ(C, sgn * (xc + clamp(ex, -w, w)) * U, cy + clamp(ey, lo - 0.0015, min(top, up + 0.0025)) * U, lerp(thin, thick, tl * tl * (3 - 2 * tl))) - slopeOut * max(0, ex - w) * U;
            // how far out of the eye, as a part of the way to where the face is itself again
            // (inward that is the ridge of the nose itself: its side is one plane from the ridge down into the corner of
            // the eye, not a wall beside a broad bridge)
            const double fx = ex < 0 ? max(0, -ex - w) / max(0.0105, xc - w - 0.001) : max(0, ex - w) / 0.01;
            const double fy = ey > up ? max(0, ey - top) / (0.0145 + 0.5 * browUp) : max(0, lo - 0.0015 - ey) / 0.016;
            const double t = min(1, hyp(fx, fy));
            inEye[vi] = 1 - ss(0.04, 0.45, t);
            // (over the lid the skin comes forward at once, as a fold that lies on it, and from there goes up to the brow
            // more and more upright: a full lid, with no ledge of brow over it; beside the eye and under it the lids run out evenly)
            const double slant = ey > up && t > 1e-6 ? fy / t : 0;
            const double inward = ex < -w && t > 1e-6 ? (fx / t) * (1 - slant) : 0;
            const double even = 1 - t * t * (3 - 2 * t);
            const double wl = lerp(lerp(even, pow(1 - t, lerp(1.3, 2.2, ss(-1, 0.1, sE))), slant), lerp(even, 1 - t, 0.35), inward) * fw;
            if (wl > 0) _p.z = lerp(_p.z, hold, wl);
            // (the fold: the lid goes in under the skin over it, and that skin stands a little proud of it)
            const double fo = (1 - ss(0.5, 0.95, -sE)) * (1 - ss(0.8, 1.15, sE)) * U * fw * (1 - flat);
            if (i == row.crease) _p.z -= lerp(0.0005, 0.0013, nat) * fo;
            else if (ey > top) _p.z += 0.0018 * fo * ss(0, 0.0003, ey - top) * (1 - t) * (1 - t);
            // (and nowhere is the face behind the ball: small eyes set close and tilted up have the cheek under their
            // outer corners as deep as the ball is there, and a facet of it comes through)
            const double r2 = R * R - (_p.x - C.x) * (_p.x - C.x) - (_p.y - C.y) * (_p.y - C.y);
            if (r2 > 0) _p.z = max(_p.z, C.z + sqrt(r2) + 0.00025 * U);
          }
        }
      }
      P[vi * 3] = _p.x;
      P[vi * 3 + 1] = _p.y;
      P[vi * 3 + 2] = _p.z;
    }
    // ---- the inside of the mouth: behind the lips, and all in one place with them at the corners ----
    if (front && abs(sM) < 1) {
      const int oL = (row.lineL * cols + j) * 3, oU = (row.lineU * cols + j) * 3;
      const double e = inside(sM), as = abs(sM);
      // (shut, the two lips meet: their edges are one line)
      if (!open)
        for (const int k : {1, 2}) {
          const double one = (P[oL + k] + P[oU + k]) / 2;
          P[oU + k] = one;
          P[oL + k] = one;
        }
      const double z0 = min(double(P[oL + 2]), double(P[oU + 2])) / U, yLo = P[oL + 1], yHi = P[oU + 1];
      const auto put = [&](int i, double y, double back) {
        const int p = (i * cols + j) * 3;
        P[p] = (P[oL] + P[oU]) / 2;
        P[p + 1] = y;
        P[p + 2] = (z0 - back * e) * U;
      };
      // (the arch of the teeth turns back faster than the lips do: beside them, towards the corners, is a dark gap)
      const double arc = 0.0034 + 0.006 * pow(as, 3);
      put(row.gumU, yHi + 0.0072 * e * U, arc);
      put(row.bitU, yHi - 0.0009 * e * U, arc + 0.0003);
      put(row.bitL, yLo - 0.0002 * e * U, arc + 0.0019);
      put(row.gumL, yLo - 0.0062 * e * U, arc + 0.0016);
      put(row.lineM, (yLo + yHi) / 2, 0.026);
      // the tongue lies in the lower jaw, its tip behind the teeth, highest along the middle
      for (int i = row.bitL + 1; i < row.lineM; i++) {
        const double q = rowQ[i];
        put(i, yLo + (-0.0034 + 0.0042 * sin(PI * min(1, q * 1.1)) * max(0, 1 - pow(as / 0.7, 2))) * e * U, arc + 0.003 + 0.013 * q);
      }
    }
    // (past the corners there is no mouth, and those rows are skin between the two that part the lips: evenly, or they fold over)
    else
      for (int i = row.lineL + 1; i < row.lineU; i++) {
        const double q = double(i - row.lineL) / (row.lineU - row.lineL);
        const int v = i * cols + j, l = row.lineL * cols + j, u = row.lineU * cols + j;
        for (int k = 0; k < 3; k++) P[v * 3 + k] = lerp(P[l * 3 + k], P[u * 3 + k], q);
        X[v] = lerp(X[l], X[u], q);
        Y[v] = lerp(Y[l], Y[u], q);
      }
    // ---- nose ----
    // (as far to either side as the biggest nose comes out of the cheeks)
    const double xn = abs(double(X[row.tip * cols + j])), xLim = min(0.052, 0.03 * max(1, pow(ns, 1.3)));
    if (front && xn < xLim) {
      const double edge = 1 - ss(xLim - 0.005, xLim, xn);
      for (int n = 0, i = row.lipT; n < TN; n++) {
        const double y = T0 + n * TS;
        while (i < row.eyeLo && (P[((i + 1) * cols + j) * 3 + 1] - chinY) / U < y) i++;
        const int p = (i * cols + j) * 3, q = p + cols * 3;
        const double y0 = (P[p + 1] - chinY) / U, fr = clamp((y - y0) / max(1e-6, (P[q + 1] - chinY) / U - y0), 0, 1);
        tz[n] = lerp(P[p + 2], P[q + 2], fr) / U;
        tx[n] = lerp(P[p], P[q], fr) / U;
        tu[n] = upper(tx[n], y) / U;
        tk[n] = kJ(y);
      }
      // from the tip up the rows stand straight out of the face
      for (int i = row.tip; i < row.brow; i++) {
        const int p = (i * cols + j) * 3;
        const double x = P[p] / U, y = (P[p + 1] - chinY) / U, z = P[p + 2] / U;
        if (y > yNas + 0.012) break;
        const double t = y < yS + 0.017 ? reach(y, z - 0.001, 0, 1) - 0.001 : smax(z, upper(x, y) / U, kJ(y)) - z;
        // (an eye set near the nose has its inner corner in the nose's side: there the side gives way to the eye,
        // whose lids lie on the eyeball, and comes up out of the corner)
        if (t > 0) P[p + 2] += t * U * F[i * cols + j] * edge * (1 - inEye[i * cols + j]);
      }
      // Under it they are a fan, from a place inside the nose and over its nostrils: from the row on the lip round to
      // the one through the tip, each to where the solid ends that way.
      const int pa = (row.base * cols + j) * 3, pt = (row.tip * cols + j) * 3;
      const double yA = (P[pa + 1] - chinY) / U, zA = P[pa + 2] / U, yE = (P[pt + 1] - chinY) / U, zE = P[pt + 2] / U;
      const double yO = lerp(yA, yE, 0.72), nO = clamp((yO - T0) / TS, 0, TN - 1), zF = tz[toInt(round(nO))];
      const double zO = zF - 0.006;
      for (int i = row.base + 1; i < row.tip; i++) {
        // (more of them where the underside turns down onto the lip)
        const int p = (i * cols + j) * 3;
        const double q = pow(rowQ[i], 1.2);
        const double dy = lerp(yA, yE, q) - yO, dz = lerp(zA, zE, q) - zO, dl = hyp(dy, dz), t = reach(yO, zO, dy / dl, dz / dl);
        if (t < 0) continue;
        const double y = yO + (dy / dl) * t, z = zO + (dz / dl) * t;
        const double n = clamp((y - T0) / TS, 0, TN - 1.001);
        const int n0 = static_cast<int>(floor(n));
        const double wt = F[i * cols + j] * edge, x = lerp(tx[n0], tx[n0 + 1], n - n0);
        const double ax = abs(x), w = z - zS / U, dx = ax - hX, dw = w - hW, r2 = pow((dx * toeC + dw * toeS) / hA, 2) + pow((dw * toeC - dx * toeS) / hB, 2);
        if (r2 < 1) hole[i * cols + j] = (1 - r2) * (1 - ss(0.001, 0.003, y - yS - floorAt(ax, w))) * wt;
        P[p] = lerp(P[p], x * U, wt);
        P[p + 1] = lerp(P[p + 1], chinY + y * U, wt);
        P[p + 2] = lerp(P[p + 2], z * U, wt);
        // (the paint is laid on the face as it is seen from in front: under the nose that is where a place has come to)
        X[i * cols + j] = lerp(X[i * cols + j], x, wt);
        Y[i * cols + j] = lerp(Y[i * cols + j], y, wt);
      }
      for (int i = row.base + 1; i <= row.tip; i++) {
        const int p = (i * cols + j) * 3;
        const double dy = P[p + cols * 3 + 1] - P[p - cols * 3 + 1], dz = P[p + cols * 3 + 2] - P[p - cols * 3 + 2];
        under[i * cols + j] = clamp(dz / hyp(dy, dz), 0, 1) * F[i * cols + j] * edge;
      }
    }
  }
  // arc length along each row, so paint can be laid down at real size
  Floats SF(many);
  const F32 S(SF);
  for (int i = 0; i < rows; i++)
    for (int j = 1; j < cols; j++) {
      const int a = (i * cols + j) * 3, b = a - 3;
      S[i * cols + j] = S[i * cols + j - 1] + hyp(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]) / U;
    }
  Str key = face.eyes + "|" + face.mouth + "|" + face.brows + "|" + face.stubble + "|" + face.lines + "|" + face.lashes;
  for (const double v : {P0.headSize, P0.jaw, P0.eyeSize, P0.eyeSpacing, P0.noseSize, P0.faceWidth, P0.cheeks, P0.chin, P0.noseWidth, P0.noseBridge, P0.lips, P0.mouthWidth, P0.eyeTilt, double(rows), double(cols)}) key += "|" + text(v);
  if (c.natural != 0) key += "|" + text(c.natural);
  if (toon != 0) key += "|t" + text(toon);
  // the columns an eye cannot do without: at either corner the first where the lids have met and the last where they are apart, and two between
  List<List<int>> frame;
  for (const double side : {-1, 1}) {
    List<int> mine, of;
    for (int j = 0; j < cols; j++) if (ang[j] * side > 0 && eyeS[j] < 8) mine.push_back(j);
    // (of those that will do, the nearest to a place across the eye, and the first of two as near)
    const auto near = [&](double to, const auto& ok) {
      int best = -1;
      for (const int j : mine) if (ok(double(eyeS[j])) && (best < 0 || abs(eyeS[j] - to) < abs(eyeS[best] - to))) best = j;
      if (best >= 0 && !std::count(of.begin(), of.end(), best)) of.push_back(best);
    };
    near(-1, [](double s) { return s <= -1; });
    for (const double to : {-1.0, -0.4, 0.4, 1.0}) near(to, [](double s) { return abs(s) < 1; });
    near(1, [](double s) { return s >= 1; });
    frame.push_back(std::move(of));
  }
  HeadGrid g;
  g.rows = rows, g.cols = cols;
  g.P = std::move(PF), g.X = std::move(XF), g.Y = std::move(YF), g.F = std::move(FF), g.N = std::move(NF);
  g.under = std::move(underF), g.hole = std::move(holeF), g.S = std::move(SF), g.ang = std::move(angF), g.uc = std::move(ucF), g.vr = std::move(vrF);
  g.row = row;
  g.U = U, g.chinY = chinY, g.headZ = d.headZ, g.base = 0;
  g.frame = std::move(frame);
  g.eye = {.xc = xc, .ye = ye, .w = w, .hu = hu, .hl = hl, .browUp = browUp, .lids = lids, .centreL = centreL, .centreR = centreR, .radius = R, .turn = asin(turnX / R), .cap = eyeCap, .iris = iris, .tallIris = 1 + 0.3 * flat, .discs = {}};
  g.mouth = {.w = wm, .open = open};
  g.soft = soft;
  g.look = {.wide = wide, .noseW = noseW, .nose = ns, .cheeks = cheeks, .chin = P0.chin, .lips = lips};
  g.key = std::move(key);
  return g;
}

double inside(double s) { return 1 - ss(0.72, 0.99, abs(s)); }

Floats headNormals(const HeadGrid& g, const Floats& PF) {
  const int rows = g.rows, cols = g.cols;
  const Anchors& row = g.row;
  Floats outF(PF.size());
  const R32 P(PF), ang(g.ang), X(g.X);
  const F32 out(outF);
  for (int i = 0; i < rows; i++)
    for (int j = 0; j < cols; j++) {
      const bool inner = i > row.lineL && i < row.lineU;
      const int r = inner ? (i < row.lineM ? row.lineL : row.lineU) : i, up = (min(r + 1, r == row.lineL ? r : rows - 1) * cols + j) * 3, dn = (max(r - 1, r == row.lineU ? r : 0) * cols + j) * 3;
      const int rt = (r * cols + ((j + 1) % cols)) * 3, lt = (r * cols + ((j + cols - 1) % cols)) * 3;
      const double ux = P[rt] - P[lt], uy = P[rt + 1] - P[lt + 1], uz = P[rt + 2] - P[lt + 2], vx = P[up] - P[dn], vy = P[up + 1] - P[dn + 1], vz = P[up + 2] - P[dn + 2];
      double nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (inner) nx = -uz, ny = 0, nz = ux;
      const double l = either(hyp(nx, ny, nz), 1);
      const int o = (i * cols + j) * 3;
      out[o] = nx / l, out[o + 1] = ny / l, out[o + 2] = nz / l;
    }
  // where the two lips have met there is one skin, whichever row it is on
  for (int j = 0; j < cols; j++) {
    if (abs(ang[j]) < 90 && abs(X[row.lineM * cols + j] / g.mouth.w) < 1) continue;
    const int a = (row.lineL * cols + j) * 3, b = (row.lineU * cols + j) * 3;
    const double n[3] = {out[a] + out[b], out[a + 1] + out[b + 1], out[a + 2] + out[b + 2]}, l = either(hyp(n[0], n[1], n[2]), 1);
    for (int i = row.lineL; i <= row.lineU; i++) for (int k = 0; k < 3; k++) out[(i * cols + j) * 3 + k] = n[k] / l;
  }
  return outF;
}

void drawHead(Ctx& c, HeadGrid& g) {
  const Skin& hd = c.rigid(Head);
  const auto onHead = [&](int, int) -> const Skin& { return hd; };
  const int rows = g.rows, cols = g.cols;
  const R32 P(g.P), ang(g.ang), X(g.X);
  // hint: away from the head centre line
  Floats HF(g.P.size());
  const F32 H(HF);
  const double cx = 0, cy = c.d.chinY + c.d.hh * 0.5, cz = c.d.headZ;
  for (int i = 0; i < rows * cols; i++) {
    H[i * 3] = P[i * 3] - cx;
    H[i * 3 + 1] = P[i * 3 + 1] - cy;
    H[i * 3 + 2] = P[i * 3 + 2] - cz;
  }
  Floats uvs(rows * (cols + 1) * 2);
  for (int i = 0; i < rows; i++)
    for (int j = 0; j <= cols; j++) {
      uvs[(i * (cols + 1) + j) * 2] = g.uc[j];
      uvs[(i * (cols + 1) + j) * 2 + 1] = g.vr[i];
    }
  Sink& sink = c.m("head");
  sink.uniqueUV = true;
  // the face is painted along its own forms: the shading every mesh gets in its hollows would lie over that as grime
  sink.relief = 0;
  sink.ownShade = true;
  g.base = sink.count();
  // thinned (a game build), an eye stays an eye: both lids and the columns that frame it stay, and a row of the hollow
  // behind the eyeball between the lids, or the hollow closes and its walls lie across the eye. (The hollow is seen: at
  // the corners one looks past the eyeball into it.)
  const int at = static_cast<int>(sink.grids.size() / 3);
  sink.frame.insert(sink.frame.end(), {at, 0, g.row.lidL, at, 0, g.row.lidU, at, 0, g.row.brow});
  for (const List<int>& eye : g.frame) for (const int j : eye) sink.frame.insert(sink.frame.end(), {at, 1, j});
  sink.pockets.insert(sink.pockets.end(), {at, 0, g.row.lidL, g.row.lidU});
  // (one side of the face is cut into triangles as the other is in a mirror, or a light falls on the two differently)
  addGrid(sink, rows, cols, g.P, onHead, {.closed = true, .hint = &HF, .uvs = &uvs, .turned = [&](int j, int) { return ang[j] < 0; }});

  const Floats lip = headNormals(g, g.P);
  const int vc = cols + 1;
  for (int i = g.row.lineL; i <= g.row.lineU; i++)
    for (int j = 0; j < vc; j++) for (int k = 0; k < 3; k++) sink.nor[(g.base + i * vc + j) * 3 + k] = lip[(i * cols + (j % cols)) * 3 + k];
  // (out of sight behind the lips, and there when they part: a game build with a face keeps it, teeth and all)
  sink.shown.insert(sink.shown.end(), {g.base + g.row.lineL * vc, g.base + (g.row.lineU + 1) * vc});
  // (with the edges of the lips, the first column past either corner, where the two are one skin: without it a slit runs
  // on into the cheek; and the edge the teeth bite with)
  const double grid = at;
  sink.moving.insert(sink.moving.end(), {grid, 0, double(g.row.lineL), 1, grid, 0, double(g.row.lineU), 1});
  for (const double side : {-1, 1}) {
    int past = -1;
    for (int j = 0; j < cols; j++) if (abs(ang[j]) < 90 && X[g.row.lineM * cols + j] * side >= g.mouth.w && (past < 0 || abs(ang[j]) < abs(ang[past]))) past = j;
    if (past >= 0) sink.moving.insert(sink.moving.end(), {grid, 1, double(past), 1});
  }
  sink.moving.insert(sink.moving.end(), {grid, 0, double(g.row.bitU), 0.035, grid, 0, double(g.row.bitL), 0.035, grid, 0, double(g.row.bitL + 1), 0.02});

  // ---- eyeballs: the front of a sphere, with a radial texture layout ----
  // In a build that is thinned an eyeball is the piece of the ball that the lids show, with a skirt that falls away into
  // the head behind them: a whole ball comes through skin that has gone flat over it. Rays run from the middle to the
  // edge of the opening, the first to the outer corner and one to the inner (the two lie opposite each other).
  Sink& eye = c.m("eye");
  eye.uniqueUV = true;
  g.eye.discs.clear();
  const bool patch = c.headDetail.has_value();
  const int er = patch ? 5 : c.detail >= 1 ? 9 : 7;
  const int ec = patch ? 16 : c.n(18);
  const double R = g.eye.radius, W = g.eye.w * g.U, amax = g.eye.cap;
  // under the iris the white is white: it is drawn with the texture as it is just outside the iris
  const double rho0 = 1.08 * irisRho(g.eye.iris), aIris = amax * pow(2 * irisRho(g.eye.iris) * IRIS_EDGE, 1 / 0.6);
  const auto white = [&](double al) { return R - whiteUnder(al, R, aIris, g.U); };
  const int dr = patch ? 3 : 5, dc = patch ? 12 : c.n(24);
  // as much of the ball as the opening can show, and a little under the lids
  const double acut = asin(min(0.97, (W + 0.004 * g.U) / R));
  const double tip = atan2(g.eye.lids(1)[0] * g.U, W);
  for (const Vec3& C : {g.eye.centreL, g.eye.centreR}) {
    const double side = sign(C.x), cb = cos(g.eye.turn), sb = side * sin(g.eye.turn);
    // `al` off the gaze and `ph` round it; the gaze is turned outward with the eye, and goes through the middle of the opening
    const auto dir = [&](double al, double ph) -> V3 {
      const double sx = sin(al) * cos(ph), sz = cos(al);
      return {sx * cb + sz * sb, sin(al) * sin(ph), sz * cb - sx * sb};
    };
    const auto open = [&](double al, double ph) {
      const V3 v = dir(al, ph);
      const double s = (side * (C.x + R * v[0]) - g.eye.xc * g.U) / W, y = R * v[1];
      const auto [lo, up] = g.eye.lids(s);
      return abs(s) < 1 && y < up * g.U && y > lo * g.U;
    };
    Floats EPF(er * ec * 3), EHF(er * ec * 3), EUVF(er * (ec + 1) * 2);
    const F32 EP(EPF), EH(EHF), EUV(EUVF);
    for (int j = 0; j <= ec; j++) {
      const double ph = (patch ? (side > 0 ? tip : PI - tip) : 0) + (double(j) / ec) * TAU;
      double edge = 0, far = acut;
      for (int k = 0; patch && k < 16; k++) {
        const double m = (edge + far) / 2;
        if (open(m, ph)) edge = m;
        else far = m;
      }
      for (int i = 0; i < er; i++) {
        const bool skirt = patch && i == er - 1;
        const double al = patch ? (skirt ? min(acut, edge + (0.0035 * g.U) / R) : (double(i) / (er - 2)) * edge) : (double(i) / (er - 1)) * acut;
        const double rho = max(rho0, pow(al / amax, 0.6) * 0.5);
        if (j < ec) {
          const int o = (i * ec + j) * 3;
          const V3 way = dir(al, ph);
          for (int k = 0; k < 3; k++) EH[o + k] = way[k];
          EP[o] = C.x + EH[o] * white(al);
          EP[o + 1] = C.y + EH[o + 1] * white(al);
          EP[o + 2] = C.z + EH[o + 2] * white(al) - (skirt ? 0.25 * R : 0);
        }
        const int u = (i * (ec + 1) + j) * 2;
        EUV[u] = 0.5 + rho * cos(ph);
        EUV[u + 1] = 0.5 + rho * sin(ph);
      }
    }
    // the ring at the opening's edge stays, and the rays to its corners
    const int at = static_cast<int>(eye.grids.size() / 3);
    if (patch) eye.frame.insert(eye.frame.end(), {at, 0, er - 2, at, 1, 0, at, 1, ec / 2});
    addGrid(eye, er, ec, EPF, onHead, {.closed = true, .hint = &EHF, .uvs = &EUVF});
    // the iris: rings from its middle out to its rim
    Floats DPF(dr * dc * 3), DHF(dr * dc * 3), DUVF(dr * (dc + 1) * 2);
    const F32 DP(DPF), DH(DHF), DUV(DUVF);
    for (int i = 0; i < dr; i++)
      for (int j = 0; j <= dc; j++) {
        const double al = (double(i) / (dr - 1)) * aIris, ph = (double(j) / dc) * TAU, rho = pow(al / amax, 0.6) * 0.5;
        if (j < dc) {
          const int o = (i * dc + j) * 3;
          const V3 way = dir(atan(tan(al) * (1 + (g.eye.tallIris - 1) * pow(sin(ph), 2))), ph);
          for (int k = 0; k < 3; k++) DH[o + k] = way[k];
          DP[o] = C.x + DH[o] * R;
          DP[o + 1] = C.y + DH[o + 1] * R;
          DP[o + 2] = C.z + DH[o + 2] * R;
        }
        DUV[(i * (dc + 1) + j) * 2] = 0.5 + rho * cos(ph);
        DUV[(i * (dc + 1) + j) * 2 + 1] = 0.5 + rho * sin(ph);
      }
    // (thinned, it keeps its rim and every ray to it: fewer sides than that is no round)
    const int di = static_cast<int>(eye.grids.size() / 3);
    if (patch) {
      eye.frame.insert(eye.frame.end(), {di, 0, dr - 1});
      for (int j = 0; j < dc; j++) eye.frame.insert(eye.frame.end(), {di, 1, j});
    }
    g.eye.discs.push_back({.at = eye.count(), .rows = dr, .cols = dc});
    addGrid(eye, dr, dc, DPF, onHead, {.closed = true, .hint = &DHF, .uvs = &DUVF});
  }
}

// ---- paint -----------------------------------------------------------------------
namespace {

double fr(double v) { return v - floor(v); }
double h2(double x, double y, int seed) {
  int32_t n = imul(toInt(x), 374761393) ^ imul(toInt(y), 668265263) ^ imul(seed, 1274126177);
  n = imul(n ^ static_cast<int32_t>(static_cast<uint32_t>(n) >> 13), 1103515245);
  n ^= static_cast<int32_t>(static_cast<uint32_t>(n) >> 16);
  return static_cast<uint32_t>(n) / 4294967296.0;
}
double sm3(double t) { return t * t * (3 - 2 * t); }
/** Value noise of one seed. It is asked along a row of texels, many of them in one cell: a cell's corners are kept till the next. */
class Noiser {
 public:
  explicit Noiser(int seed) : seed(seed) {}
  double operator()(double x, double y) {
    const double ix = floor(x), iy = floor(y);
    if (ix != cx || iy != cy) {
      cx = ix;
      cy = iy;
      a = h2(ix, iy, seed);
      b = h2(ix + 1, iy, seed);
      c = h2(ix, iy + 1, seed);
      d = h2(ix + 1, iy + 1, seed);
    }
    const double tx = sm3(x - ix), ty = sm3(y - iy);
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  }

 private:
  int seed;
  double cx = NaN, cy = NaN, a = 0, b = 0, c = 0, d = 0;
};
/** How far the nearest pore is, 0 to 1; the nine about a cell are kept till the next. */
class Porer {
 public:
  double operator()(double x, double y) {
    const double ix = floor(x), iy = floor(y);
    if (ix != cx || iy != cy) {
      cx = ix;
      cy = iy;
      for (int dy = -1, k = 0; dy <= 1; dy++)
        for (int dx = -1; dx <= 1; dx++) {
          at[k++] = ix + dx + h2(ix + dx, iy + dy, 5);
          at[k++] = iy + dy + h2(ix + dx, iy + dy, 6);
        }
    }
    double f1 = 81;
    for (int k = 0; k < 18; k += 2) {
      const double px = at[k] - x, py = at[k + 1] - y, dd = px * px + py * py;
      if (dd < f1) f1 = dd;
    }
    return min(1, sqrt(f1) * 1.6);
  }

 private:
  double cx = NaN, cy = NaN;
  double at[18] = {};
};

Texture finish(std::vector<uint8_t> data, int size, bool srgb, Str name, bool round = true) {
  auto t = std::make_shared<DataTexture>();
  t->data = std::move(data);
  t->width = t->height = size;
  t->srgb = srgb;
  t->repeatS = round;
  t->repeatT = false;
  t->anisotropy = 4;
  t->name = std::move(name);
  return t;
}

/** The faces painted last, of this thread: a painted face is told by all that went into it. */
struct Painted {
  Str key;
  int size = 0;
  FaceTextures tex;
};
thread_local List<Painted> faceCache;

Str faceKey(const HeadGrid& g, const FaceColors& colors) {
  return g.key + "|" + colors.skin + "|" + colors.brows + "|" + colors.mouth + "|" + text(colors.real) + (colors.hairs ? "h" : "") + (colors.toon != 0 ? "t" + text(colors.toon) : "");
}
/** A face already painted for this head at `size` or finer (`exact`: at `size`), if there is one. */
Opt<FaceTextures> cachedFace(const HeadGrid& g, const FaceColors& colors, int size, bool exact = false) {
  const Str key = faceKey(g, colors);
  const Painted* best = nullptr;
  for (const Painted& e : faceCache) if (e.key == key && (exact ? e.size == size : e.size >= size) && (!best || e.size > best->size)) best = &e;
  return best ? Opt<FaceTextures>(best->tex) : std::nullopt;
}

// (a bell curve is nothing a byte can show from four widths out, and most of a face is that far from any one of them)
double bell(double q) { return q > 16 ? 0 : exp(-q); }
double g2(double dx, double sx, double dy, double sy) { return bell((dx * dx) / (sx * sx) + (dy * dy) / (sy * sy)); }

// a brush pen, not a fineliner: the lines have to read from across a room
constexpr double PW = 1.2;

class FacePainter {
 public:
  FacePainter(const HeadGrid& grid, const FaceColors& colors, const FaceOptions& face, int size);
  FacePainter(const FacePainter&) = delete;
  void rowsOf(int y0, int y1);
  FaceTextures finished();

 private:
  // (its own copy of the grid: a face in slices is painted long after whoever asked for it has gone on)
  const HeadGrid g;
  const FaceColors colors;
  const FaceOptions face;
  const Str key = faceKey(g, colors);
  const int S;
  const int rows = g.rows, cols = g.cols;
  const Anchors& row = g.row;
  const R32 X{g.X}, Y{g.Y}, F{g.F}, SA{g.S}, ang{g.ang}, uc{g.uc}, vr{g.vr}, under{g.under}, hole{g.hole};
  const double stub = face.stubble == "heavy" ? 0.62 : face.stubble == "light" ? 0.34 : 0;
  const Color skin{colors.skin}, brow{colors.brows}, lipC{colors.mouth};
  std::vector<uint8_t> alb;
  Floats hgt;
  const double toon = colors.toon, flat = ss(0.5, 1, toon), tale = min(1, 2 * toon) * (1 - flat);
  const double real = colors.real;
  std::vector<uint8_t> orm;
  const double xc = g.eye.xc, ye = g.eye.ye, w = g.eye.w;
  const double wm = g.mouth.w;
  const double yN = FN * HH;
  const double yM = FM * HH;
  const double soft = g.soft;
  const double wide = g.look.wide, noseW = g.look.noseW, cheeks = g.look.cheeks;
  // a small nose is drawn with a light hand, or its ink is all there is of it; a small chin and thin lips likewise
  const double noseK = ss(0.45, 0.85, g.look.nose);
  const double chinK = lerp(0.45, 1, ss(0.6, 1, g.look.chin));
  const double hollow = clamp(1 - 1.6 * (cheeks - 1), 0, 1.35);
  // a round face is a young one: no shadows round the eyes
  const double rounded = ss(1.12, 1.4, cheeks);
  const double lashes = face.lashes == "full" ? 1 : 0;
  // a soft face has a lighter, more arched brow, whichever kind it is
  const double thick = (face.brows == "thick" ? 1.4 : face.brows == "thin" ? 0.46 : 0.88) * (1 - 0.26 * soft * (1 - toon));
  // a thin brow is a drawn arch, set a little higher
  const double lift = (face.brows == "thin" ? 0.0022 : 0) + 0.0012 * soft + g.eye.browUp + 0.0022 * tale + 0.001 * flat;
  const double tilt = face.brows == "angry" ? -1 : face.brows == "worried" ? 1 : 0;
  const bool browed = face.brows != "none";
  // how much of the face is drawn in: nothing but the features, the main planes, or every furrow
  const bool aged = face.lines == "aged";
  const bool heavy = face.lines == "heavy" || aged;
  const double lined = face.lines == "none" ? 0 : 1;
  // lips are skin with blood in it: lean towards the mouth colour, keep the skin's lightness in mind
  // (on dark skin less of it shows: what is a blush on fair skin would be lipstick there)
  const double lipK = (1 - 0.95 * flat) * (1 - 0.3 * tale) * (0.5 + 0.28 * soft) * lerp(0.72, 1, ss(0.6, 1, g.look.lips)) * lerp(0.6, 1, ss(0.02, 0.24, 0.3 * skin.r + 0.6 * skin.g + 0.1 * skin.b));
  const double lr = lerp(skin.r, lipC.r, lipK), lg = lerp(skin.g, lipC.g, lipK), lb = lerp(skin.b, lipC.b, lipK);
  // (where an eye lies in its socket, a nose has its sides and a cheek its hollow: how deep a colourist lays the shade)
  const double deep = lerp(1, 0.75, soft) * (1 - 0.45 * rounded);

  int midJ = 0;
  const double bare = colors.hairs ? 1 : 0;
  Noiser veinA{18}, tint1{19}, tint2{20}, mottC{14}, mottA{1}, mottB{2}, creases{3}, hairs{4}, hand{11};
  Porer moles, freckles, pores, bristles;
  // the pen: a slightly unsteady hand
  double wob = 0;
  double pen(double d, double wd) const { return 1 - ss(wd * PW - 0.00016, wd * PW + 0.00016, abs(d + wob)); }
  // (a stroke is pressed in the middle and lifted at either end: it tapers, it does not fade)
  double stroke(double d, double wd, double v, double a0, double a1) const {
    return v <= a0 || v >= a1 || abs(d + wob) > wd * PW + 0.00016 ? 0 : pen(d, wd * pow(sin((PI * (v - a0)) / (a1 - a0)), 0.7)) * ss(0, 0.12, min(v - a0, a1 - v) / (a1 - a0));
  }

  // which column each texel lies in (u is not uniform in columns), and how many columns one texel spans
  Floats colAt, colsPerTexel, rowAt;
  /**
   * The soft shading of the face, one row of a lattice `Q` texels apart: what red, green and blue are multiplied by, and
   * how deep the bag under the eye and the fold beside the nose are. It is all far broader than a texel, and the
   * dearest thing to work out: so it is worked out on the lattice, and read between its points.
   */
  const int Q = max(1, S / 256), QN = (S + Q - 1) / Q + 1;
  void softRow(int q, Floats& outF) const;
  Floats above, below;
  int latticeRow = -1;
};

FacePainter::FacePainter(const HeadGrid& grid, const FaceColors& colors, const FaceOptions& face, int size) : g(grid), colors(colors), face(face), S(size), alb(size * size * 4), hgt(size * size), orm(colors.real != 0 ? size * size * 4 : 0), colAt(size), colsPerTexel(size), rowAt(size) {
  for (int j = 0; j < cols; j++) if (abs(ang[j]) < abs(ang[midJ])) midJ = j;
  for (int tx = 0, j = 0; tx < S; tx++) {
    const double u = (tx + 0.5) / S;
    while (j < cols - 1 && uc[j + 1] < u) j++;
    colAt[tx] = float(j + (u - uc[j]) / (uc[j + 1] - uc[j]));
    colsPerTexel[tx] = float(1.0 / S / (uc[j + 1] - uc[j]));
  }
  for (int ty = 0, i = 0; ty < S; ty++) {
    const double v = (ty + 0.5) / S;
    while (i < rows - 2 && vr[i + 1] < v) i++;
    rowAt[ty] = float(i + (v - vr[i]) / (vr[i + 1] - vr[i]));
  }
  above.resize(QN * 5), below.resize(QN * 5);
}

void FacePainter::softRow(int q, Floats& outF) const {
  const F32 out(outF);
  const int ty = min(S - 1, q * Q);
  const double gi = rowAt[ty];
  const int i0 = min(rows - 2, static_cast<int>(floor(gi)));
  const double fi = gi - i0;
  for (int k = 0; k < QN; k++) {
    const double gj = colAt[min(S - 1, k * Q)];
    const int j0 = static_cast<int>(floor(gj)) % cols, j1 = (j0 + 1) % cols;
    const double fj = gj - floor(gj);
    const int a = i0 * cols + j0, b = i0 * cols + j1, c2 = a + cols, d2 = b + cols, o = k * 5;
    const double fw = lerp(lerp(F[a], F[b], fj), lerp(F[c2], F[d2], fj), fi);
    if (fw <= 0) {
      out[o] = 1, out[o + 1] = 1, out[o + 2] = 1;
      out[o + 3] = 0, out[o + 4] = 0;
      continue;
    }
    const double x = lerp(lerp(X[a], X[b], fj), lerp(X[c2], X[d2], fj), fi), y = lerp(lerp(Y[a], Y[b], fj), lerp(Y[c2], Y[d2], fj), fi);
    const double ax = abs(x), axc = ax / wide;
    const double blush = fw * ((0.75 + 0.5 * max(0, cheeks - 1)) * g2(axc - 0.043, 0.02, y - 0.089 + 0.016 * max(0, cheeks - 1), 0.02) + 0.45 * g2(x, 0.012, y - yN - 0.0093, 0.011) + 0.2 * g2(x, 0.02, y - 0.016, 0.014));
    // deep-set and shadowed only on a hard face: on any other the sockets are a light wash, or the eyes look bruised
    const double sock = (heavy ? 0.85 : 0.18) * (1 - 0.65 * rounded) * fw * g2(ax - xc - 0.002, heavy ? 0.02 : 0.016, y - ye - 0.002, 0.0125);
    // ---- painted light and shade: the planes of the face, as a colourist would block them in ----
    const double nx = ax / noseW, turnA = abs(lerp(ang[j0], ang[j1 == 0 ? j0 : j1], fj));
    const double lit =
      fw *
      (0.13 * (0.4 + 0.6 * noseK) * bell(pow(nx / 0.0036, 2)) * ss(yN + 0.004, yN + 0.014, y) * (1 - ss(ye - 0.01, ye + 0.006, y)) +
       0.1 * noseK * g2(x, 0.0045, y - (yN + 0.0095), 0.0042) +
       0.11 * g2(axc - 0.041, 0.014, y - 0.093, 0.0085) +
       0.08 * g2(x, 0.034, y - (ye + 0.05), 0.017) +
       0.09 * g2(x, 0.011, y - 0.0175, 0.0075) +
       // the light on the lid's fold under the brow, and the edge of skin over the border of the lip
       0.06 * g2(ax - xc - 0.004, 0.012, y - (ye + 0.0135 + g.eye.browUp), 0.0035));
    const double shade =
      fw *
      (0.17 * g2(x, 0.0125, y - (yM - 0.0165), 0.0042) +
       (heavy ? 0.18 : 0.12) * (1 - 0.45 * soft) * hollow * g2(axc - 0.05, 0.014, y - 0.058, 0.017) +
       // either side of the nose, from the corner of the eye down to the wing; and the groove round the wing
       (heavy ? 0.17 : 0.13) * deep * noseK * (x > 0 ? 1.15 : 0.9) * g2(nx - 0.0118, 0.0052, y - (yN + 0.023), 0.021) +
       0.16 * deep * g2(ax - (xc - w) + 0.0015, 0.0055, y - (ye + 0.0095), 0.0085) +
       0.15 * lerp(0.6, 1, noseK) * min(1, 1.15 / noseW) * bell(pow((sqrt(pow((nx - 0.0092) / 0.0068, 2) + pow((y - yN - 0.0028) / 0.0082, 2)) - 1) / 0.36, 2)) * ss(0.009, 0.0145, nx) * ss(yN - 0.0035, yN + 0.001, y) +
       // the dent over the lip, the corners of the mouth, the temples, and the side of the face going away under the cheekbone
       0.07 * g2(x, 0.0026, y - (yM + 0.0135), 0.0045) +
       0.12 * g2(ax - wm - 0.0015, 0.0042, y - yM, 0.0042) +
       0.07 * bell(pow((turnA - 62) / 15, 2)) * g2(0, 1, y - ye - 0.018, 0.026) +
       0.1 * (1 - 0.6 * rounded) * ss(44, 76, turnA) * (1 - ss(0.066, 0.094, y)) +
       0.24 * (1 - ss(0.002, 0.02, y)));
    if (toon != 0) {
      // paint laid on evenly: a rosy cheek and the tip of the nose, and of the shade what a storybook has
      const double pink = fw * (0.9 * g2(axc - 0.043, 0.017, y - 0.078, 0.0125) + 0.55 * g2(x, 0.012, y - yN - 0.009, 0.011)), keep = tale * 0.8;
      out[o] = (1 - 0.2 * sock * keep) * (1 + lit * keep) * (1 - 0.5 * shade * keep);
      out[o + 1] = (1 - 0.24 * pink) * (1 - 0.3 * sock * keep) * (1 + lit * keep) * (1 - 1.05 * shade * keep);
      out[o + 2] = (1 - 0.24 * pink) * (1 - 0.3 * sock * keep) * (1 + 0.8 * lit * keep) * (1 - 1.1 * shade * keep);
    } else if (real != 0) {
      // the light is the scene's: what is left is where blood lies near the skin, and where a hollow never sees the sky
      const double keep = 1 - 0.8 * real, sk = sock * (1 - 0.4 * real), warm = blush + real * fw * (0.35 * g2(x, 0.013, y - yN - 0.004, 0.012) - 0.35 * blush);
      out[o] = (1 - 0.2 * sk) * (1 + lit * keep) * (1 - 0.6 * shade * keep);
      out[o + 1] = (1 - 0.2 * warm) * (1 - 0.3 * sk) * (1 + lit * keep) * (1 - 1.02 * shade * keep);
      out[o + 2] = (1 - 0.24 * warm) * (1 - 0.3 * sk) * (1 + 0.9 * lit * keep) * (1 - 0.98 * shade * keep);
    } else {
      out[o] = (1 - 0.2 * sock) * (1 + lit) * (1 - 0.6 * shade);
      out[o + 1] = (1 - 0.2 * blush) * (1 - 0.3 * sock) * (1 + lit) * (1 - 1.02 * shade);
      out[o + 2] = (1 - 0.24 * blush) * (1 - 0.3 * sock) * (1 + 0.9 * lit) * (1 - 0.98 * shade);
    }
    out[o + 3] = lined * fw * g2(ax - xc + 0.001, 0.012, y - (ye - 0.0128), 0.003);
    out[o + 4] = lined * fw * g2(ax - 0.0165 * noseW - (yN + 0.0063 - y) * 0.5, 0.0024, y - yN + 0.0067, 0.013);
  }
}

void FacePainter::rowsOf(int y0, int y1) {
  double soft4[5] = {};
  // the rows an eye and the mouth are drawn between: nothing of them reaches further
  const double eyeFrom = row.lidL - 3, eyeTo = max(row.crease + 1.6, row.lidU + 6.2), lipFrom = row.lipB - 0.7, lipTo = row.lipT + 0.5;
  for (int ty = y0; ty < y1; ty++) {
    const int q0 = ty / Q;
    const double qf = double(ty) / Q - q0;
    if (q0 != latticeRow) {
      if (q0 == latticeRow + 1 && latticeRow >= 0) std::swap(above, below);
      else softRow(q0, above);
      softRow(q0 + 1, below);
      latticeRow = q0;
    }
    const R32 over4(above), under4(below);
    const double gi = rowAt[ty];
    const int i0 = min(rows - 2, static_cast<int>(floor(gi)));
    const double fi = gi - i0;
    // (counted from the back seam a way round is a little longer or shorter from row to row, and what is small is drawn out in streaks by it: a real skin counts from the middle of the face)
    const double from = real != 0 ? 0.3 - lerp(SA[i0 * cols + midJ], SA[(i0 + 1) * cols + midJ], fi) : 0;
    for (int tx = 0; tx < S; tx++) {
      const double gj = colAt[tx];
      const int j0 = static_cast<int>(floor(gj)) % cols;
      const int j1 = (j0 + 1) % cols;
      const double fj = gj - floor(gj);
      const int a = i0 * cols + j0, b = i0 * cols + j1, c2 = a + cols, d2 = b + cols;
      const double x = lerp(lerp(X[a], X[b], fj), lerp(X[c2], X[d2], fj), fi);
      const double y = lerp(lerp(Y[a], Y[b], fj), lerp(Y[c2], Y[d2], fj), fi);
      const double fw = lerp(lerp(F[a], F[b], fj), lerp(F[c2], F[d2], fj), fi);
      const double ax = abs(x);
      // the cheeks' own places, on a face of any width
      const double axc = ax / wide;

      // ---- skin: uneven, warmer where blood is close ----
      // arc position round the head; the back seam is where it wraps, so extend it there instead of blending across
      const bool wrap = j1 == 0;
      const double sa0 = wrap ? SA[a] + fj * (SA[a] - SA[a - 1]) : lerp(SA[a], SA[b], fj);
      const double sa1 = wrap ? SA[c2] + fj * (SA[c2] - SA[c2 - 1]) : lerp(SA[c2], SA[d2], fj);
      const double sa = lerp(sa0, sa1, fi) + from;
      // metres per texel: fine detail fades where the texture is stretched (back of the head)
      const double span = abs(wrap ? SA[a] - SA[a - 1] : SA[b] - SA[a]) * double(colsPerTexel[tx]);
      const double fine = 1 - ss(0.3, 0.85, span * 620);
      const double mott = mottA(sa * 60, y * 60) * 0.6 + mottB(sa * 170, y * 170) * 0.4;
      const double tone = 0.96 + 0.04 * (toon != 0 ? lerp(mott, 1, 0.4 + 0.6 * flat) : mott);
      double ink = 0;
      double r = skin.r * (tone + 0.02);
      double gC = skin.g * (tone - 0.03 * (1 - mott) * (1 - toon) - 0.03 * real);
      double bC = skin.b * (tone - 0.045 * (1 - mott) * (1 - toon));
      double h = 0.5;
      if (fine > 0.02 && fw > 0.01) h += 0.02 * fine * (pores(sa * 620, y * 620) - 0.6);
      double shine = 0, open = 0.3;
      if (real != 0) {
        // blotches a finger wide, spots here and there, and the plates and pores of the skin itself
        const double m2 = mottC(sa * 34 + 9, y * 34) - 0.5, spot = (1 - ss(0.1, 0.34, freckles(sa * 210, y * 210))) * ss(0.5, 0.75, mottA(sa * 45 + 30, y * 45));
        r *= 1 + real * 0.09 * m2;
        gC *= 1 + real * (0.19 * m2 - 0.09 * spot);
        bC *= 1 + real * (0.2 * m2 - 0.12 * spot);
        // where blood shows and where it does not: a yellower forehead, a redder nose and cheeks, a cooler mouth and jaw, lids like thin paper
        const double zone = fw * real, red = zone * (0.55 * g2(axc - 0.04, 0.019, y - 0.075, 0.017) + 0.7 * g2(x, 0.013, y - yN - 0.008, 0.012) + 0.35 * g2(x, 0.018, y - 0.014, 0.013)) * (0.7 + 0.6 * tint1(sa * 75, y * 75));
        const double gold = zone * g2(x, 0.05, y - ye - 0.05, 0.026), cool = zone * (0.6 * ss(0.062, 0.045, y) * (1 - ss(0.05, 0.07, axc)) + 0.4 * g2(ax - xc + 0.002, 0.016, y - ye + 0.011, 0.007)), lid = zone * g2(ax - xc, 0.017, y - ye - 0.006, 0.0085);
        r *= 1 + 0.03 * red - 0.035 * cool - 0.05 * lid;
        gC *= 1 - 0.13 * red + 0.012 * gold - 0.035 * cool - 0.12 * lid;
        bC *= 1 - 0.13 * red - 0.05 * gold + 0.02 * cool - 0.09 * lid;
        // small unevenness of every size, a mole here and there, fine red threads on the cheeks and the wings of the nose
        const double m3 = tint2(sa * 300, y * 300) - 0.5, m4 = tint1(sa * 900 + 7, y * 900) - 0.5, big = mottB(sa * 11 + 23, y * 11), mole = (1 - ss(0.4, 1, moles(sa * 42 + 3, y * 42) / lerp(0.025, 0.085, big * big))) * ss(0.64, 0.66, mottA(sa * 5 + 57, y * 5)) * lerp(0.45, 1, tint1(sa * 23, y * 23)), thread = max(0, 1 - abs(veinA(sa * 420, y * 240) - 0.5) * 18) * red;
        const double uneven = real * (0.085 * m3 + 0.06 * m4 * fine);
        r *= 1 + 0.7 * uneven - 0.45 * mole * fw * real;
        gC *= 1 + uneven - 0.62 * mole * fw * real - 0.1 * thread;
        bC *= 1 + 1.1 * uneven - 0.68 * mole * fw * real - 0.09 * thread;
        // how open the pores are (they are the shader's): wide on the nose and the cheeks beside it, hardly there elsewhere
        open = 0.22 + zone * (0.62 * g2(axc - 0.022, 0.017, y - 0.08, 0.02) + 0.7 * g2(x, 0.012, y - yN - 0.012, 0.02) + 0.25 * g2(x, 0.03, y - ye - 0.045, 0.02) + 0.3 * g2(x, 0.015, y - 0.015, 0.012)) * (1 - 0.35 * soft) - 0.12 * lid;
        h += real * (0.028 * m3 + 0.03 * (tint1(sa * 130, y * 130 + 9) - 0.5) + 0.1 * (tint2(sa * 560 + 3, y * 560) - 0.5));
        // oily down the middle of the forehead, on the nose and the chin
        shine = fw * (0.5 * g2(x, 0.03, y - ye - 0.045, 0.022) + 0.9 * g2(x, 0.011, y - yN - 0.012, 0.024) + 0.45 * g2(x, 0.012, y - 0.016, 0.01) + 0.4 * g2(axc - 0.04, 0.014, y - 0.093, 0.009));
      }
      if (fw > 0.01) {
        const int kq = tx / Q;
        const double kf = double(tx) / Q - kq;
        for (int c = 0, o = kq * 5; c < 5; c++, o++) soft4[c] = lerp(lerp(over4[o], over4[o + 5], kf), lerp(under4[o], under4[o + 5], kf), qf);
        // (the soft shading: read off the lattice)
        r *= soft4[0];
        gC *= soft4[1];
        bC *= soft4[2];
        // ---- lips ----
        const double sM = x / wm;
        if (abs(sM) < 1.08 && gi > lipFrom && gi < lipTo) {
          const double edge = 1 - ss(0.9, 1.06, abs(sM));
          const double band = ss(row.lipB - 0.7, row.lipB + 1.1, gi) * (1 - ss(row.lipT - 0.6, row.lipT + 0.5, gi));
          const double m = band * edge;
          if (m > 0) {
            const double crease = creases(sa * (real != 0 ? 1250 : 3400), y * (real != 0 ? 60 : 120));
            const double v = 0.86 + 0.2 * crease;
            // darker towards the line between the lips, lighter on the lower lip's belly
            const double toLine = 1 - clamp((1 + max(0, gi > row.lineM ? gi - row.lineU : row.lineL - gi)) / 3.2, 0, 1);
            // the upper lip faces down, so it is drawn in shadow; the lower one catches the light, on a cushion either side of its middle
            const double belly = bell(pow((gi - lerp(row.lipB, row.lineL, 0.56)) / (0.24 * (row.lineL - row.lipB)), 2)) * (bell(pow((abs(sM) - 0.2) / 0.2, 2)) + 0.25 * bell(pow(sM / 0.5, 2)));
            const double k = v * (1 - 0.34 * toLine * toLine) * (gi > row.lineM ? 0.78 : 1.0) * (1 - 0.18 * ss(0.5, 1, abs(sM))) * (1 + (0.16 + 0.2 * soft) * belly);
            // (a real lip is nearer the skin, and its border is soft)
            const double kr = flat != 0 ? 1 : real != 0 ? lerp(k, 1.02 - 0.2 * toLine * toLine + 0.1 * (crease - 0.5), 0.7 * real) : k, mr = m * (1 - 0.3 * real);
            r = lerp(r, lr * kr * (1 + 0.1 * real), mr);
            gC = lerp(gC, lg * kr * (1 - 0.2 * real), mr);
            bC = lerp(bC, lb * kr * (1 - 0.1 * real), mr);
            if (real != 0) shine = lerp(shine, 0.7, m), open = lerp(open, 0.05, m);
            h += m * (0.16 * (crease - 0.5) + 0.05);
          }
          const double line = ss(row.lineL - 0.4, row.lineL - 0.05, gi) * (1 - ss(row.lineU + 0.1, row.lineU + 0.45, gi)) * (1 - ss(0.93, 1, abs(sM))) * (1 - 0.25 * bell(pow((abs(sM) - 0.5) / 0.22, 2)));
          if (line > 0) {
            r = lerp(r, lipC.r * 0.05, line);
            gC = lerp(gC, lipC.g * 0.015, line);
            bC = lerp(bC, lipC.b * 0.015, line);
            h -= 0.2 * line;
          }
          // ---- inside: teeth, the tongue, and the dark ----
          if (gi > row.lineL && gi < row.lineU && abs(sM) < 1) {
            const double as = abs(sM);
            const bool up = gi > row.lineM;
            // (how far along a tooth: 0 where it bites, 1 at the gum)
            const double q = up ? (gi - row.bitU) / (row.gumU - row.bitU) : (row.bitL - gi) / (row.bitL - row.gumL);
            const double wideT = up ? 0.0078 : 0.0056, n = ax / wideT, tone = (up ? 1 : 0.74) * (1 - 0.8 * (1 - 0.8 * flat) * ss(0.4, 0.95, as));
            // a row of teeth: rounded off where they bite, a thin line between one and the next, the gum over them
            const double cut = 0.05 + 0.1 * (1 - flat) * pow(abs(fr(n) - 0.5) * 2, 4), tooth = ss(cut - 0.05, cut + 0.04, q) * (1 - (1 - flat) * ss(0.8, 0.9, q + 0.1 * cos(TAU * fr(n)))), gum = (1 - flat) * ss(0.8, 0.9, q) * (1 - ss(1.1, 1.6, q)) * (1 - ss(0.45, 0.65, as));
            const double gapT = (1 - flat) * (1 - ss(0.015, 0.07, min(fr(n), 1 - fr(n)))) * (n > 0.5 || up ? 1 : 0.7), k = tone * (1 - 0.34 * gapT) * (1 - 0.3 * ss(0.35, 0.85, q));
            const double back = (gi - row.bitL) / (row.lineM - row.bitL), tongue = back > 0 && back < 1 ? ss(0.12, 0.25, back) * (1 - ss(real != 0 ? 0.75 : 0.55, real != 0 ? 1 : 0.95, back)) * (1 - ss(0.42, 0.72, as)) * (1 - 0.3 * bell(pow(sM / 0.05, 2))) : 0;
            r = lerp(lerp(lerp(0.022, real != 0 ? 0.36 : 0.3, tongue), 0.2 * tone, gum), 0.8 * k, tooth);
            gC = lerp(lerp(lerp(0.006, real != 0 ? 0.11 : 0.062, tongue), 0.045 * tone, gum), 0.755 * k, tooth);
            bC = lerp(lerp(lerp(0.007, real != 0 ? 0.1 : 0.06, tongue), 0.045 * tone, gum), 0.67 * k, tooth);
            if (real != 0) open = 0, shine = 0.8, h = 0;
          }
        }
        // ---- under the nose: its own shadow, with an edge where the tip turns in, and the dark of the nostrils ----
        const double un = lerp(lerp(under[a], under[b], fj), lerp(under[c2], under[d2], fj), fi);
        const double ho = lerp(lerp(hole[a], hole[b], fj), lerp(hole[c2], hole[d2], fj), fi);
        if (un > 0.02 || ho > 0.01) {
          // (what faces down, not the lower half of a wing; and deepest under the tip)
          const double k = ss(0.5, 0.85, un) * (1 - 0.6 * max(flat, 0.6 * tale)) * lerp(0.7, 1, noseK) * lerp(0.55, 1, bell(pow(x / (0.0075 * noseW), 2))), n = ss(0.03, 0.3, ho) * (1 - flat) * (1 - 0.35 * tale);
          r *= (1 - 0.22 * k) * (1 - 0.9 * n);
          gC *= (1 - 0.34 * k) * (1 - 0.95 * n);
          bC *= (1 - 0.36 * k) * (1 - 0.95 * n);
          h -= 0.12 * n;
        }
        // ---- eyes: pocket, lash line, lid crease ----
        const double sE = (ax - xc) / w;
        if (flat != 0) {
          // a cartoon's mouth is one line with a tick at either end, and its eye an egg with a line round it, heavier over the top
          if (abs(sM) < 1.12 && abs(y - yM) < 0.03 && (gi <= row.lineL + 0.2 || gi >= row.lineU - 0.2 || abs(sM) > 0.99)) {
            const double yl = lerp(Y[row.lineM * cols + j0], Y[row.lineM * cols + j1], fj), s1 = min(1, abs(sM) / 1.04), wd = 0.00125 * pow(max(0, 1 - pow(s1, 6)), 0.6);
            ink = max(ink, 1 - ss(wd - 0.0002, wd + 0.0002, abs(y - yl)));
          }
          // the nose is a ball with one line round its foot, up one side of it
          if (ax < 0.024 && y > yN - 0.012 && y < yN + 0.03) {
            const double nX = 0.0128 * noseW, dn = sqrt(pow(x / nX, 2) + pow((y - yN - 0.0085) / 0.0118, 2)), an = atan2(y - yN - 0.0085, x) / PI;
            const double v = an > 0.5 ? an - 2 : an, wd = 0.0011 * sqrt(max(0, sin(PI * clamp((v + 1.3) / 1.05, 0, 1))));
            if (wd > 0) ink = max(ink, 1 - ss(wd - 0.0002, wd + 0.0002, abs(dn - 1) * nX));
          }
          if (abs(sE) < 1.3 && abs(y - ye) < 0.05) {
            const auto [lo, up] = g.eye.lids(sE);
            const bool over = y > ye;
            const double h = over ? g.eye.hu : g.eye.hl, e = sqrt(sE * sE + pow((y - ye) / h, 2));
            const double d = (e - 1) * min(w, h), wd = over ? 0.0006 + 0.0002 * ss(-0.3, 0.7, sE) : 0;
            if (e > 0.9 && (y > ye + up - 0.0002 || y < ye + lo + 0.0002 || abs(sE) >= 1)) ink = max(ink, 1 - ss(wd - 0.0002, wd + 0.0002, d));
          }
        }
        if (abs(sE) < 1.45 && gi > eyeFrom && gi < eyeTo) {
          const double inX = 1 - ss(0.94, 1.03, abs(sE));
          const double pocket = ss(row.lidL + 0.2, row.lidL + 0.75, gi) * (1 - ss(row.lidU - 0.75, row.lidU - 0.2, gi)) * inX;
          if (pocket > 0) {
            // (dark under the upper lid; along the lower one, and in the inner corner, it is the wet pink of the lid's own
            // rim, and behind that the white, or the ball seems to stop short of the lid beside the iris)
            const double rim = max(1 - ss(row.lidL + 1.1, row.lidL + 1.5, gi), 1 - ss(-0.97, -0.86, sE)) * (1 - 0.75 * lashes * ss(0.1, 0.8, sE));
            const double eyeW = 1 - ss(row.lidL + 2, row.lidL + 2.6, gi);
            r = lerp(r, lerp(lerp(lerp(0.05, 0.42 * skin.r, bare), 0.42, eyeW), skin.r * lerp(0.52, 0.8, bare), rim), pocket);
            gC = lerp(gC, lerp(lerp(lerp(0.012, 0.2 * skin.g, bare), 0.39, eyeW), skin.g * lerp(0.3, 0.55, bare), rim), pocket);
            bC = lerp(bC, lerp(0.012 + 0.368 * eyeW, skin.b * lerp(0.3, 0.55, bare), rim), pocket);
            if (flat != 0) r = lerp(r, 0.012, pocket), gC = lerp(gC, 0.006, pocket), bC = lerp(bC, 0.004, pocket);
          }
          // the upper lid is one heavy brush line, thickest at the outer corner, where it runs on into a short wing
          const double out = clamp(sE * 0.5 + 0.5, 0, 1.2), full = flat != 0 ? 0 : max(lashes, 0.55 * tale);
          // (plain lashes: a thinner line that stops at the corner of the eye, and next to nothing along the lower lid)
          const double lashU = bell(pow((gi - row.lidU - 0.3) / (full != 0 ? 0.7 + 0.6 * out : 0.46 + 0.2 * out), 2)) * (sE > 0 ? 1 - (full != 0 ? ss(1 + 0.0017 / w, 1 + 0.0058 / w, sE) : ss(0.96, 1.08, sE)) : 1 - ss(0.98, 1.1, -sE)) * (0.8 + 0.2 * out);
          const double lashL = bell(pow((gi - row.lidL) / 0.46, 2)) * inX * (full != 0 ? 0.1 + 0.42 * ss(-0.2, 0.8, sE) : 0.05 + 0.2 * ss(-0.2, 0.8, sE));
          // (hairs, not a brush line: they stand apart, and next to none grow below)
          const double comb = real != 0 ? 1 - real * (0.3 + 0.45 * (1 - full) * hairs(sa * 5200, y * 300)) : 1;
          const double lash = 1 - pow(1 - clamp(lashU * 1.25 * comb + lashL * (1 - 0.6 * real), 0, 1), 3);
          const double drawn = lash * (1 - 0.86 * bare) * (1 - flat);
          r = lerp(r, 0.009, drawn);
          gC = lerp(gC, 0.006, drawn);
          bC = lerp(bC, 0.006, drawn);
          // the rim of the lower lid is wet and light
          const double wet = 0.5 * bell(pow((gi - row.lidL + 0.75) / 0.5, 2)) * inX * (1 - 0.5 * full * ss(0, 0.8, sE));
          r *= 1 + 0.16 * wet;
          gC *= 1 + 0.06 * wet;
          bC *= 1 + 0.08 * wet;
          const double crease = (1 - flat) * bell(pow((gi - row.crease) / 0.34, 2)) * (1 - ss(0.55, 0.95, abs(sE)));
          r *= 1 - 0.3 * crease;
          gC *= 1 - 0.38 * crease;
          bC *= 1 - 0.38 * crease;
          h -= 0.22 * crease;
        }
        // ---- brows: short hairs along an arch ----
        if (toon != 0 && browed && ax > 0.004 && ax < 0.066 && abs(y - ye - 0.0205 - lift) < 0.0235) {
          // a brow is one shape, blunt at the nose and drawn out to a point
          const double t = clamp((ax - (xc - 0.95 * w)) / (2.05 * w), 0, 1), arc = lerp(0.0065, 0.008, flat);
          const double yb = ye + lerp(0.0215, 0.0195, flat) + lift + arc * sin(PI * pow(t, 1.1)) - 0.0045 * t * t + 0.0012 * (1 - t) + tilt * 0.0052 * (0.45 - t);
          const double th = lerp(0.0048, 0.0052, flat) * thick * pow(max(0, 1 - pow(abs(t - 0.3) / (t > 0.3 ? 0.7 : 0.31), t > 0.3 ? 1.7 : 3)), 0.6);
          const double hair = hairs(sa * 1500 + y * 900 * (x > 0 ? 1 : -1), y * 300), m = ax < xc - 0.97 * w || ax > xc + 1.12 * w ? 0 : (1 - ss(th - 0.0005 - 0.0012 * tale * hair, th + 0.0003, abs(y - yb))) * fw, k = lerp(0.42 + 0.3 * hair, 0.5, flat);
          r = lerp(r, brow.r * k, m), gC = lerp(gC, brow.g * k * 0.95, m), bC = lerp(bC, brow.b * k * 0.95, m);
        }
        if (toon == 0 && browed && ax > 0.004 && ax < 0.06 && abs(y - ye - 0.0196 - lift) < 0.0215) {
          const double t = clamp((ax - 0.0075) / 0.045, 0, 1);
          const double yb = ye + 0.0196 + lift + (0.0052 + 0.0014 * soft) * sin(PI * pow(t, 1.2)) * (1 - 0.35 * t) - 0.0028 * t * t + tilt * 0.0042 * (0.45 - t) - (tilt < 0 ? 0.001 : 0);
          const double th = lerp(0.0062, 0.0014, pow(t, 1.3)) * lerp(0.62, 1, ss(0, 0.22, t)) * thick;
          const double dist = abs(y - yb) / th;
          if (dist < 1.3) {
            // (it begins in single hairs, and is full a quarter of the way out)
            const double body = (1 - ss(0.4, 1.2, dist)) * lerp(0.42, 1, ss(0, 0.26, t)) * (1 - ss(0.9, 1.0, t)) * ss(0.0045, 0.0105, ax);
            // hairs lean outwards: stretch the noise along a slanted direction
            const double hair = hairs(sa * 2600 + y * 1500 * (x > 0 ? 1 : -1), y * 420);
            const double m = (1 - pow(1 - clamp(body * (0.62 + 0.75 * hair) * (1 - 0.1 * t), 0, 1), 2)) * fw;
            if (bare != 0) {
              // (hairs stand over it: what is under them is skin in their shade)
              const double under = 0.42 * body * fw;
              r = lerp(r, brow.r * 0.8, under), gC = lerp(gC, brow.g * 0.8, under), bC = lerp(bC, brow.b * 0.8, under);
            } else {
              const double one = real != 0 ? hairs(sa * 5200 + y * 3400 * (x > 0 ? 1 : -1), y * 700 + 50) : 0, mr = real != 0 ? m * lerp(1, 0.5 + 0.6 * ss(0.3, 0.7, one), real) : m, dye = 0.4 * real;
              r = lerp(r, brow.r * (0.34 + dye), mr);
              gC = lerp(gC, brow.g * (0.31 + dye), mr);
              bC = lerp(bC, brow.b * (0.31 + dye), mr);
              h += m * 0.2 * (hair - 0.3);
            }
          }
        }
        // bags under the eyes and the fold from nose to mouth keep the skin from looking airbrushed
        const double bag = soft4[3] * (1 - flat), fold = soft4[4] * (1 - flat);
        const double age = (heavy ? 0.1 : 0.05) * bag + (heavy ? 0.1 : 0.06) * (1 - 0.5 * soft) * fold;
        r *= 1 - 0.7 * age;
        gC *= 1 - age;
        bC *= 1 - age;
        h -= 0.08 * fold + 0.05 * bag;

        // ---- ink: the face is drawn as well as modelled ----
        if (ax < 0.08 && y > 0.004 && y < ye + 0.055) {
          wob = (hand(sa * 70, y * 70) - 0.5) * 0.001;
          // cheekbone: a line from below the temple towards the mouth corner, with the side of the face in flat shadow
          const double xl = (y > 0.056 ? 0.041 + (y - 0.056) * 0.46 : 0.041 - (0.056 - y) * 0.22) * wide;
          // (a hard face has it cut in with a line; on any other it is a soft turn of the cheek, or it reads as a scar)
          const double hardEdge = heavy ? 0.003 : 0.009;
          const double side = (1 - real) * (1 - toon) * (heavy ? 1 : 0.55 * (1 - 0.5 * soft)) * min(1, hollow) * fw * ss(-hardEdge, hardEdge, ax - xl + wob) * (1 - ss(0.1, 0.104, y)) * ss(0.012, 0.03, y);
          r *= 1 - 0.1 * side;
          gC *= 1 - 0.16 * side;
          bC *= 1 - 0.16 * side;
          if (heavy) {
            ink = max(ink, (aged ? 0.42 * (1 - 0.8 * soft) : 0.6) * stroke(ax - xl, 0.0008, y, 0.066, 0.099));
            // the fold from nose to mouth
            ink = max(ink, (0.75 - 0.25 * soft) * stroke(ax - 0.0165 * noseW - (yN + 0.0063 - y) * 0.5, 0.001, y, yN - 0.0157, yN + 0.0043));
            // jaw hatching
            const double hatch = fr((y + ax * 0.9) / 0.0052);
            if (!aged) ink = max(ink, 0.45 * (1 - ss(0.07, 0.17, abs(hatch - 0.5))) * ss(0.4, 0.75, g2(axc - 0.06, 0.008, y - 0.041, 0.013)));
            // frown ticks between the brows
            ink = max(ink, (0.8 - 0.45 * soft) * stroke(ax - 0.0042 - (y - ye - 0.016) * 0.25, 0.0009, y, ye + 0.014, ye + 0.028));
            // one broken line across the forehead
            ink = max(ink, (0.6 - 0.25 * soft) * stroke(y - ye - 0.045 - 0.002 * cos(x * 60), 0.0009, x, -0.03, 0.024));
            // under the eyes
            ink = max(ink, 0.7 * stroke(y - (ye - 0.0135) - 30 * (ax - xc) * (ax - xc), 0.0008, ax, xc - 0.011, xc + 0.011));
          }
          if (aged) {
            // old age: crow's feet fanning from the outer corner of the eye
            const double x0 = xc + w + 0.0035;
            for (int q = -1; q <= 1; q++) ink = max(ink, 0.75 * stroke(y - ye - 0.0012 - q * (0.003 + 0.42 * (ax - x0)), 0.0008, ax, x0, x0 + 0.0105 - 0.002 * abs(double(q))));
            // bags: a second, lower arc under each eye
            ink = max(ink, 0.45 * stroke(y - (ye - 0.0195) - 20 * (ax - xc) * (ax - xc), 0.0008, ax, xc - 0.012, xc + 0.013));
            // two long furrows across the forehead, above and below the broken one
            for (const auto& [fy, seed] : {V2{0.036, 21}, V2{0.055, 22}})
              ink = max(ink, (0.6 - 0.25 * soft) * stroke(y - ye - fy - 0.0016 * cos(x * 55 + seed), 0.0009, x, -0.036, 0.036));
            // the fold that runs down from each corner of the mouth, and a crease in the cheek beside it
            ink = max(ink, (0.45 - 0.2 * soft) * stroke(ax - wm - 0.0035 - (yM - y) * 0.22, 0.0007, y, yM - 0.017, yM - 0.001));
            ink = max(ink, 0.4 * (1 - 0.7 * soft) * stroke(ax - 0.034 - (yN - y) * 0.3, 0.0009, y, yM - 0.006, yN + 0.004));
          }
          // the nose: on a hard face its shadow side is a line from the bridge down. (On any other the nose is told by its
          // own shade: a short stroke beside it floats on the cheek, and is a scratch.)
          const double nl = (0.0064 + 0.0012 * sin((y - yN - 0.009) * 60)) * noseW;
          if (heavy && !aged) ink = max(ink, 0.5 * stroke(x - nl, 0.0008, y, yN + 0.012, ye - 0.008));
          // under the lower lip, and the chin
          if (heavy) ink = max(ink, (0.6 - 0.45 * soft) * chinK * stroke(y - yM + 0.0172 - 14 * x * x, 0.0008, x, -0.0095, 0.0095));
          // outline the lips
          if (abs(sM) < 1.08 && gi > lipFrom && gi < lipTo) {
            const double edge = 1 - ss(0.9, 1.06, abs(sM));
            const double band = ss(row.lipB - 0.45, row.lipB + 0.5, gi) * (1 - ss(row.lipT - 0.5, row.lipT + 0.45, gi));
            const double m = band * edge;
            // only the bow of the upper lip is outlined; the lower lip is told by the shadow under it
            if (gi > row.lineM && toon == 0) ink = max(ink, 0.5 * ss(0.12, 0.4, m) * (1 - ss(0.5, 0.8, m)) * (1 - ss(0.3, 0.6, abs(sM))));
          }
          ink *= fw;
        }
      }
      // ---- beard shadow: jaw, chin and upper lip, rising to the sideburns ----
      if (stub > 0) {
        const double aa = abs(lerp(ang[j0], ang[j1 == 0 ? j0 : j1], fj));
        const double yTop = lerp(yN + 0.0003, 0.135, ss(38, 78, aa));
        double m = (1 - ss(yTop - 0.014, yTop, y)) * (1 - ss(84, 100, aa)) * ss(0.004, 0.02, y) * (1 - lerp(lerp(under[a], under[b], fj), lerp(under[c2], under[d2], fj), fi));
        const double sM = x / wm;
        // not on the lips
        if (abs(sM) < 1.05 && aa < 60) m *= 1 - ss(row.lipB - 0.5, row.lipB + 0.6, gi) * (1 - ss(row.lipT - 0.6, row.lipT + 0.5, gi));
        if (m > 0) {
          const double dots = 1 - bristles(sa * 1500, y * 1500);
          const double k = m * stub * (0.5 + 0.9 * dots);
          const double grey = (brow.r + brow.g + brow.b) / 3;
          // (white stubble hardly shows)
          const double kk = clamp(k * (1 - 0.75 * real * ss(0.12, 0.4, grey)), 0, 0.85);
          r = lerp(r, lerp(brow.r, grey, 0.4) * 0.5 + r * 0.22, kk);
          gC = lerp(gC, lerp(brow.g, grey, 0.4) * 0.5 + gC * 0.22, kk);
          bC = lerp(bC, lerp(brow.b, grey, 0.4) * 0.5 + bC * 0.24, kk);
          h += 0.1 * m * stub * (dots - 0.4);
        }
      }
      if (ink > 0) {
        // colours are mixed in linear light, where nine parts black to one of skin is still a mid grey: press harder
        const double k = (1 - pow(1 - min(1, ink), 3)) * (1 - 0.92 * min(1, 1.7 * real));
        // (what the pen would draw is a furrow in the skin)
        h -= 0.13 * real * min(1, ink);
        r = lerp(r, 0.01 + skin.r * 0.012, k);
        gC = lerp(gC, 0.006 + skin.g * 0.006, k);
        bC = lerp(bC, 0.006 + skin.b * 0.006, k);
      }
      const int o = (ty * S + tx) * 4;
      alb[o] = toSRGB(r);
      alb[o + 1] = toSRGB(gC);
      alb[o + 2] = toSRGB(bC);
      alb[o + 3] = 255;
      hgt[ty * S + tx] = float(h);
      if (!orm.empty()) orm[o] = static_cast<uint8_t>(round(255 * clamp(open, 0, 1))), orm[o + 1] = static_cast<uint8_t>(round(255 * clamp(1 - 0.3 * shine, 0.4, 1))), orm[o + 2] = 0, orm[o + 3] = 255;
    }
  }
}

FaceTextures FacePainter::finished() {
  FaceTextures tex;
  tex.map = finish(std::move(alb), S, true, "face_albedo");
  tex.normalMap = finish(normalsFromHeight(hgt, S, S, 5 * (double(S) / 1024), true), S, false, "face_normal");
  if (!orm.empty()) tex.roughnessMap = finish(std::move(orm), S, false, "face_rough");
  faceCache.insert(faceCache.begin(), {key, S, tex});
  if (faceCache.size() > 8) faceCache.resize(8);
  return tex;
}

}  // namespace

// (head.ts paints a row from every height of the first face beforehand, so that the engine has compiled what it needs: there is nothing to warm up here)
FaceTextures faceTextures(const HeadGrid& g, const FaceColors& colors, const FaceOptions& face, int size, bool exact) {
  if (const Opt<FaceTextures> hit = cachedFace(g, colors, size, exact)) return *hit;
  FacePainter p(g, colors, face, size);
  p.rowsOf(0, size);
  return p.finished();
}

FaceJob faceTexturesSliced(const HeadGrid& g, const FaceColors& colors, const FaceOptions& face, int size) {
  struct Job {
    std::unique_ptr<FacePainter> p;
    int y = 0;
    Opt<FaceTextures> done;
  };
  const auto job = std::make_shared<Job>();
  job->done = cachedFace(g, colors, size);
  if (!job->done) job->p = std::make_unique<FacePainter>(g, colors, face, size);
  return {[job, size](double budget) {
    if (job->done) return job->done;
    const double t0 = now();
    while (job->y < size && now() - t0 < budget) {
      const int y1 = min(size, job->y + 8);
      job->p->rowsOf(job->y, y1);
      job->y = y1;
    }
    if (job->y >= size) {
      job->done = job->p->finished();
      job->p.reset();
    }
    return job->done;
  }};
}

namespace {

/** A person's eye, as a lens and the light will have it (`eyed`): fibres that run in from a dark rim to a paler ring round the pupil, and a white that is none. */
Texture realEye(const Str& irisColor, double rIris) {
  constexpr int S = 512;
  std::vector<uint8_t> data(S * S * 4);
  Color base(irisColor);
  const HSL hsl = base.getHSL();
  // (a dyed colour is no iris: greyed, and in the range eyes have)
  // (and a brown one is brown: darker than its colour in a list, and as full)
  const double brown = ss(0.02, 0.05, hsl.h) * (1 - ss(0.1, 0.14, hsl.h));
  base.setHSL(hsl.h, lerp(min(0.42, hsl.s * 0.6), min(0.62, hsl.s * 1.15), brown), clamp(hsl.l * lerp(0.95, 0.72, brown), 0.12, 0.42));
  const Color amber = Color("#8a5a2c").lerp(base, 0.45);
  Noiser web(12), wide(8), fib[3] = {Noiser(9), Noiser(10), Noiser(13)}, mott(17);
  const auto around = [](Noiser& n, double a, double f, double y) {
    // (round the ring and back to where it began)
    const double u = (a / TAU + 0.5) * f, k = ss(0.9, 1, a / TAU + 0.5);
    return lerp(n(u + 40, y), n(u - f + 40, y), k);
  };
  for (int y = 0; y < S; y++)
    for (int x = 0; x < S; x++) {
      const double u = (x + 0.5) / S - 0.5, v = (y + 0.5) / S - 0.5, rad = sqrt(u * u + v * v), a = atan2(v, u), k = rad / rIris;
      // the white: warm and grey, redder and yellower toward its corners, a few veins coming in from there
      const double e = ss(rIris * 1.1, 0.44, rad), bend = 1.6 * (wide(double(x) / 34 + 9, double(y) / 34) - 0.5);
      const double v1 = max(0, 1 - abs(around(web, a, 26, rad * 9 + bend) - 0.5) * 22) * ss(0.25, 0.36, rad), v2 = max(0, 1 - abs(around(web, a, 58, 30 + rad * 26 + bend) - 0.5) * 14) * ss(0.23, 0.38, rad);
      const double vein = min(1, 0.55 * v1 + 0.28 * v2), blot = mott(double(x) / 60, double(y) / 60) - 0.5;
      double r = 0.47 - 0.07 * e + 0.03 * blot, g = 0.42 - 0.15 * e - 0.17 * vein, b = 0.385 - 0.15 * e - 0.16 * vein - 0.03 * blot;
      if (k < 1.16) {
        const double f1 = around(fib[0], a, 70, k * 2.2 + 0.7 * bend), f2 = around(fib[1], a, 150, k * 3.4), f3 = around(fib[2], a, 22, k * 1.6 + 7);
        const double thread = 0.5 * f1 + 0.32 * f2 + 0.18 * f3, pits = ss(0.62, 0.8, f3) * ss(0.45, 0.6, k) * (1 - ss(0.75, 0.95, k));
        // the paler, frayed ring a third of the way out, and the dark rim
        const double ring = bell(pow((k - 0.5 - 0.07 * (f1 - 0.5)) / 0.075, 2)), warm = (1 - ss(0.44, 0.72, k + 0.12 * (f3 - 0.5))) * 0.55, rim = ss(0.74, 1.0, k);
        const double lit = (0.42 + 1.05 * thread * thread + 0.3 * ring) * (1 - 0.45 * pits) * (1 - 0.82 * rim);
        const double ir = lerp(base.r, amber.r, warm) * lit, ig = lerp(base.g, amber.g, warm) * lit, ib = lerp(base.b, amber.b, warm) * lit;
        const double pupil = 1 - ss(0.345, 0.385, k + 0.012 * (f1 - 0.5)), m = 1 - ss(0.93, 1.12, k);
        r = lerp(r, lerp(ir, 0.002, pupil), m), g = lerp(g, lerp(ig, 0.002, pupil), m), b = lerp(b, lerp(ib, 0.002, pupil), m);
      }
      // what the lids keep from it of the light from all round
      const double shade = 1 - 0.62 * ss(0.02, 0.26, v) - 0.2 * ss(0.12, 0.3, -v), side = 1 - 0.4 * ss(0.24, 0.44, abs(u));
      const int o = (y * S + x) * 4;
      data[o] = toSRGB(r * shade * side), data[o + 1] = toSRGB(g * shade * side), data[o + 2] = toSRGB(b * shade * side), data[o + 3] = 255;
    }
  return finish(std::move(data), S, true, "eye_albedo", false);
}

/** A storybook's eye (`toon` 0.5), deep and warm with the light coming through it from below, or a cartoon's (1): a dark egg on white. Both have their glint painted in. */
Texture toonEye(const Str& irisColor, double rIris, double toon) {
  constexpr int S = 256;
  std::vector<uint8_t> data(S * S * 4);
  const Color base(irisColor);
  const bool flat = toon > 0.75;
  Noiser fib(9);
  if (flat) rIris *= 1.14;
  for (int y = 0; y < S; y++)
    for (int x = 0; x < S; x++) {
      const double u = (x + 0.5) / S - 0.5, v = (y + 0.5) / S - 0.5, rad = sqrt(u * u + v * v), k = rad / rIris, soft = 1.5 / S / rIris, a = atan2(v, u);
      double r = 0.9, g = 0.88, b = 0.85;
      // (the lid's shadow on the white)
      const double lid = flat ? 0 : 0.42 * ss(0.02, 0.24, v) + 0.16 * ss(0.28, 0.46, abs(u));
      r *= 1 - 0.8 * lid, g *= 1 - 0.95 * lid, b *= 1 - lid;
      const double m = 1 - ss(0.98 - soft, 0.98 + soft, k);
      if (m > 0) {
        const double pupil = 1 - ss((flat ? 0.7 : 0.5) - soft, (flat ? 0.7 : 0.5) + soft, k), rim = flat ? 0 : ss(0.7, 0.96, k), up = v / rIris;
        const double glow = flat ? 0.3 : (0.5 + 0.85 * ss(0.35, -0.75, up)) * (0.85 + 0.3 * fib(a * 9 + 20, k * 3)) * (1 - 0.8 * rim);
        r = lerp(r, lerp(base.r * glow, 0.006, pupil), m), g = lerp(g, lerp(base.g * glow, 0.006, pupil), m), b = lerp(b, lerp(base.b * glow, 0.006, pupil), m);
      }
      // the glint, up and to the character's right, and in a storybook a small one across from it
      const auto spot = [&](double cx, double cy, double R) { return 1 - ss(R - 0.09, R + 0.09, hypot(u / rIris - cx, v / rIris - cy)); };
      const double glint = max(spot(-0.32, 0.36, flat ? 0.2 : 0.21), flat ? 0 : 0.6 * spot(0.34, -0.36, 0.1));
      r = lerp(r, 1, glint), g = lerp(g, 1, glint), b = lerp(b, 0.98, glint);
      const int o = (y * S + x) * 4;
      data[o] = toSRGB(r), data[o + 1] = toSRGB(g), data[o + 2] = toSRGB(b), data[o + 3] = 255;
    }
  return finish(std::move(data), S, true, "eye_albedo", false);
}

/** A painted eye: sclera, iris fibres, limbal ring, pupil and a soft lid shadow. */
Texture drawnEye(const Str& irisColor, double big, double real) {
  constexpr int S = 128;
  std::vector<uint8_t> data(S * S * 4);
  const Color iris(irisColor);
  Color iris2 = iris;
  const double luma = 0.25 * iris.r + 0.65 * iris.g + 0.1 * iris.b;
  const Color greyed(luma, luma, luma);
  // texture radius 0.5 ↔ the whole angle the texture spans (`eye.cap`); rho = (angle / cap)^0.6 / 2
  const double rIris = pow(IRIS_AT * (1 + big), 0.6) * 0.5;
  const double rPupil = rIris * lerp(0.56, 0.46, real);
  Noiser veined(8), web(12), fibA(9), fibB(10);
  for (int y = 0; y < S; y++)
    for (int x = 0; x < S; x++) {
      const double u = (x + 0.5) / S - 0.5;
      const double v = (y + 0.5) / S - 0.5;
      const double rad = sqrt(u * u + v * v);
      const double angle = atan2(v, u);
      // sclera: off-white, pinker and darker towards the corners, shaded under the upper lid
      const double edge = ss(rIris, 0.4, rad);
      const double veins = veined(double(x) / 3 + 40, double(y) / 7) * edge;
      double r = 0.54 - 0.45 * edge;
      double g = 0.52 - 0.45 * edge - 0.02 * veins;
      double b = 0.51 - 0.44 * edge - 0.02 * veins;
      if (real != 0) {
        // the white is a warm grey with a few fine veins, and goes on round the ball
        const double e2 = ss(rIris, 0.46, rad), vein = max(0, 1 - abs(web(angle * 7 + 60, rad * 22 + 1.5 * veined(double(x) / 9, double(y) / 9)) - 0.5) * 16) * ss(rIris * 1.15, 0.4, rad);
        r = lerp(r, 0.62 - 0.2 * e2, real);
        g = lerp(g, 0.58 - 0.26 * e2 - 0.13 * vein, real);
        b = lerp(b, 0.545 - 0.25 * e2 - 0.13 * vein, real);
      }
      const double k = rad / rIris;
      if (k < 1.08) {
        const double fib = fibA(angle * 9 + 20, k * 3) * 0.6 + fibB(angle * 23 + 5, k * 6) * 0.4;
        const double ring = ss(lerp(0.6, 0.78, real), lerp(0.94, 1.04, real), k) * lerp(1, 0.8, real);
        const double inner = 1 - ss(0.44, 0.7, k);
        // (dye-bright in a drawing; in a real eye the colour is greyed, and deep)
        if (real != 0) iris2.copy(iris).lerp(greyed, 0.42 * real).multiplyScalar(1 - 0.3 * real);
        double ir = iris2.r * (0.55 + 0.6 * fib) * (1 - 0.94 * ring) * (1 + 0.3 * inner);
        double ig = iris2.g * (0.55 + 0.6 * fib) * (1 - 0.94 * ring) * (1 + 0.26 * inner);
        double ib = iris2.b * (0.55 + 0.6 * fib) * (1 - 0.94 * ring) * (1 + 0.14 * inner);
        const double pup = 1 - ss(rPupil * 0.92, rPupil * 1.08, rad);
        ir = lerp(ir, 0.004, pup);
        ig = lerp(ig, 0.004, pup);
        ib = lerp(ib, 0.005, pup);
        const double m = 1 - ss(0.97, 1.08, k);
        r = lerp(r, ir, m);
        g = lerp(g, ig, m);
        b = lerp(b, ib, m);
      }
      // lid shadow from above (+v is up on the eyeball)
      const double shade = 1 - lerp(0.62, 0.5, real) * ss(-0.03, 0.2, v) * ss(0.02, 0.2, rad + 0.1);
      // a small painted catch-light, up and to one side of the pupil
      const double cl = 0.85 * (1 - real) * exp(-pow((pow(u - rIris * 0.4, 2) + pow(v - rIris * 0.4, 2)) / pow(rIris * 0.2, 2), 2));
      const int o = (y * S + x) * 4;
      data[o] = toSRGB(r * shade + cl * 0.9);
      data[o + 1] = toSRGB(g * shade + cl * 0.9);
      data[o + 2] = toSRGB(b * shade + cl * 0.9);
      data[o + 3] = 255;
    }
  return finish(std::move(data), S, true, "eye_albedo", false);
}

}  // namespace

Texture eyeTexture(const Str& irisColor, double irisSize, double real, double toon) {
  // (the last 48 of this thread, the oldest first)
  thread_local List<std::pair<Str, Texture>> eyeCache;
  // the iris against the eyeball, 1 to 1.3 (in steps, so that a crowd shares a few textures)
  const double big = round(clamp(irisSize - 1, 0, 0.3) * 10) / 10;
  const Str id = irisColor + "|" + text(big) + "|" + text(real) + (toon != 0 ? "|t" + text(toon) : "");
  for (const auto& [name, t] : eyeCache) if (name == id) return t;
  const Texture t = toon != 0 ? toonEye(irisColor, irisRho(1 + big), toon) : real > 0 ? realEye(irisColor, irisRho(1 + big)) : drawnEye(irisColor, big, real);
  eyeCache.push_back({id, t});
  if (eyeCache.size() > 48) eyeCache.erase(eyeCache.begin());
  return t;
}

EarFrame earFrame(Ctx& c, double sgn) { return earOn(c.t.head, c.d, c.rig.params.earSize, sgn); }

void drawEar(Ctx& c, double sgn) {
  const Tube& head = c.t.head;
  const BodyParams& P0 = c.rig.params;
  const double U = c.d.hh / HH;
  const double point = P0.earPoint;
  const Skin& hd = c.rigid(Head);
  const EarFrame frame = earFrame(c, sgn);
  const Vec3 &O = frame.O, &eUp = frame.up, &eOut = frame.out, &eBack = frame.back;
  const double es = frame.es;
  const int nr = static_cast<int>(max(8, round((c.combed ? 28 : 15) * c.detail)));
  const int nb = static_cast<int>(max(4, round(5 * c.detail)));
  const int rowsN = nr + nb + 1;
  const int ni = toInt(round(nr * 0.45));
  const int colsN = static_cast<int>(max(20, round((c.combed ? 64 : 34) * c.detail)));
  Floats EP(rowsN * colsN * 3), EH(rowsN * colsN * 3);
  const auto bump = [](double x, double w) { return exp(-(x * x) / (w * w)); };
  // nothing of an ear's face goes in through the side of the head: where the bowl would, its floor is the skull
  const auto clear = [&](Vec3& o) {
    const double t = head.tOf(o.y);
    Vec3 p, n;
    head.surf(t, PI / 2, p, n);
    const double zf = p.z;
    head.surf(t, -PI / 2, p, n);
    const double cz = (zf + p.z) / 2, at = atan2(o.z - cz, o.x);
    double th = at;
    for (int k = 0; k < 3; k++) {
      head.surf(t, th, p, n);
      const double off = at - atan2(p.z - cz, p.x);
      th += off > PI ? off - TAU : off < -PI ? off + TAU : off;
    }
    head.surf(t, th, p, n);
    // (softly: where the ear comes down onto the head there is no edge)
    const double ro = hyp(o.x, o.z - cz), rs = hyp(p.x, p.z - cz) + (c.combed ? 0.0016 : 0.0004) * U, k = 0.0024 * U, hk = max(0, k - abs(ro - rs)) / k;
    const double r = max(ro, rs) + 0.25 * hk * hk * k;
    o.set((o.x * r) / ro, o.y, cz + ((o.z - cz) * r) / ro);
  };
  // A person's ear, by the way out from the bowl (0 to 1) and the angle round it: the rim is a roll with a groove under it,
  // that starts as a ridge inside the bowl over the canal (the crus) and runs out down the back; inside it a second fold
  // stands up from the lobe and parts in two legs over the top, with a hollow between them; the bowl is deep, and a flap
  // and a knob stand over it before and below.
  const bool real = c.combed, hood = real && c.hoodUp();
  const auto realFront = [&](double v, double deg, double helix, double lobe, double attach) {
    double h = 0.0005;
    const double bowl = 0.5 + 0.1 * bump(deg - 95, 60) - 0.12 * bump(deg + 75, 40) - 0.12 * bump(deg - 200, 45);
    h -= 0.0105 * pow(max(0, 1 - pow(v / bowl, 2)), 0.8) * (1 - 0.55 * lobe * ss(0, 0.3, v));
    // the second fold and its two legs
    const double body = ss(-72, -40, deg) * (1 - ss(48, 78, deg)), up = ss(45, 72, deg) * (1 - ss(108, 128, deg)), low = ss(60, 85, deg) * (1 - ss(138, 162, deg));
    h += 0.0052 * bump(v - lerp(0.6, 0.66, ss(0, 60, deg)), 0.1) * body;
    h += 0.0034 * bump(v - lerp(0.68, 0.74, ss(50, 120, deg)), 0.075) * up + 0.0044 * bump(v - lerp(0.62, 0.55, ss(60, 140, deg)), 0.065) * low;
    // the groove under the rim, and the rim, thickest over the top
    h -= 0.003 * bump(v - 0.81, 0.06) * helix;
    h += (0.0046 + 0.0014 * bump(deg - 95, 50)) * helix * ss(0.83, 0.93, v) * (1 - 0.35 * ss(0.96, 1, v));
    // where the rim begins: a ridge back into the bowl
    h += 0.0052 * bump(deg - (168 - 26 * (0.75 - v)), 13) * ss(0.12, 0.45, v) * (1 - ss(0.86, 1, v));
    // the flap before the canal and the knob over the lobe, with a notch between
    h += 0.0078 * bump(v - 0.56, 0.19) * bump(deg - 200, 27);
    h += 0.0046 * bump(v - 0.53, 0.12) * bump(deg + 64, 17);
    h += 0.0026 * lobe * sin(PI * min(1, v * 1.05)) * ss(0.45, 0.75, v);
    return lerp(h, -0.004, attach * ss(0.62, 0.95, v));
  };
  // the bowl of the ear sits forward of and a little below the middle of the outline
  constexpr double CA = -0.0015, CB = -0.002;
  for (int j = 0; j < colsN; j++) {
    const double ph = (double(j) / colsN) * TAU;  // 0 = rear, 90° = top, 180° = front (attached), 270° = lobe
    const double cs = cos(ph), sn = sin(ph);
    const double deg = ph / DEG > 270 ? ph / DEG - 360 : ph / DEG;  // -90 … 270
    // outline: a rounded oblong, widest behind and above the middle, with a smaller round lobe
    // (squarer below, so the lobe ends in a round, not a point)
    const double sq = sn < 0 ? (real ? 0.78 : 0.55) : 0.85;
    const double ce = sign(cs) * pow(abs(cs), sq);
    const double se = sign(sn) * pow(abs(sn), sq);
    const double a0 = (ce > 0 ? lerp(real ? 0.0135 : 0.0098, 0.0204, ss(-0.9, 0.35, se)) : lerp(real ? 0.0108 : 0.0086, 0.0116, ss(-0.9, 0.4, se))) * ce + 0.0028 + 0.002 * max(0, se);
    const double b0 = (se > 0 ? 0.031 : 0.0285) * se;
    // where things are round the ear
    const double helix = ss(-75, -35, deg) * (1 - ss(150, 185, deg));
    const double lobe = ss(-0.45, -0.8, sn);
    const double attach = real ? ss(125, 160, deg) * (1 - ss(228, 262, deg)) : ss(135, 175, deg) * (1 - ss(215, 250, deg));
    const double anti = ss(-70, -25, deg) * (1 - ss(118, 158, deg));
    // (over the top the inner ridge parts in two legs with a hollow between: taken broadly, it spreads and flattens there)
    const double over = ss(40, 100, deg);
    const auto front = [&](double v) {
      if (real) return realFront(v, deg, helix, lobe, attach);
      double h = 0.001;
      // concha: a round bowl, shallower toward the lobe (but one depth in the middle, where every line of the ear's net meets)
      h -= 0.0075 * pow(max(0, 1 - (v / 0.54) * (v / 0.54)), 1.5) * (1 - 0.7 * lobe * ss(0, 0.3, v));
      // antihelix: the inner ridge, then the groove between it and the rim
      // (kept broad and low: fine relief turns into speckle under the ink lines)
      h += 0.003 * (1 - 0.4 * over) * bump(v - lerp(0.56, 0.62, over), lerp(0.13, 0.19, over)) * anti;
      h -= 0.0012 * bump(v - 0.77, 0.07) * helix;
      // helix: the rolled rim, from above the ear canal round the top and down the back
      h += 0.0038 * helix * ss(0.8, 0.92, v) * (1 - 0.5 * ss(0.95, 1, v));
      // tragus: the flap in front of the canal, and the small one that faces it over the lobe: soft, both of them
      h += 0.0028 * bump(v - 0.45, 0.24) * bump(deg - 185, 28);
      h += 0.0018 * bump(v - 0.5, 0.17) * bump(deg + 62, 24);
      // the lobe is a plain soft pad
      h += 0.0012 * lobe * sin(PI * v);
      // the front edge runs into the cheek (down to the skull: `clear` stops it there)
      return lerp(h, -0.004, attach * ss(0.68, 1, v));
    };
    const double hRim = front(1);
    // the edge of the bowl, drawn as its own darker patch: it keeps clear of the lobe and opens towards the cheek
    const double vB = 0.5 + 0.08 * max(0, sn) - 0.2 * max(0, -sn) + 0.1 * max(0, -cs);
    for (int i = 0; i < rowsN; i++) {
      const bool frontFace = i <= nr;
      // v: 0 at the bowl, 1 at the rim, then back to 0 behind
      const double v = frontFace ? (i <= ni ? (double(i) / ni) * vB : vB + (double(i - ni) / (nr - ni)) * (1 - vB)) : 1 - double(i - nr - 1) / (nb - 1);
      // the back: the thickness of the rim, then in towards the skull
      const double h = frontFace ? front(v) : lerp(-0.0105, hRim - 0.0044 * (1 - 0.4 * attach), pow(v, 3));
      double a = CA + (a0 - CA) * v;
      double b = CB + (b0 - CB) * v;
      if (point > 0 && b > 0) {
        const double k = (b / 0.031) * (b / 0.031) * point;
        b += k * 0.03;
        a = a * (1 - 0.45 * k) + k * 0.012;
      }
      Vec3 q = O.clone().addScaledVector(eBack, a * es).addScaledVector(eUp, b * es).addScaledVector(eOut, (h * (hood ? 0.6 : 1) + (real && !hood ? 0.0034 * (1 - attach * ss(0.6, 1, v)) : 0)) * es);
      if (frontFace) clear(q);
      const int o = (i * colsN + j) * 3;
      EP[o] = float(q.x), EP[o + 1] = float(q.y), EP[o + 2] = float(q.z);
      const double s2 = frontFace ? 1 : -1;
      EH[o] = float(eOut.x * s2), EH[o + 1] = float(eOut.y * s2), EH[o + 2] = float(eOut.z * s2);
    }
  }
  // the bowl and the rest are separate surfaces, so the ink draws the line between them
  const auto onHead = [&](int, int) -> const Skin& { return hd; };
  const int cut = (ni + 1) * colsN * 3, o0 = ni * colsN * 3;
  const Floats bowlP(EP.begin(), EP.begin() + cut), bowlH(EH.begin(), EH.begin() + cut), restP(EP.begin() + o0, EP.end()), restH(EH.begin() + o0, EH.end());
  addGrid(c.m("earIn"), ni + 1, colsN, bowlP, onHead, {.closed = true, .hint = &bowlH});
  addGrid(c.m("ear"), rowsN - ni, colsN, restP, onHead, {.closed = true, .hint = &restH});
}

}  // namespace fx::body
