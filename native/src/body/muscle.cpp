#include "muscle.h"

#include "../core/math.h"

namespace fx::body {

namespace {

/** A belly on a limb: from `x0` to `x1` along it (metres), round it from `a0` to `a1` (degrees), `w` degrees to either side where it is fullest, `h` metres high, fullest at `at` of its length. */
struct Belly {
  double x0, x1, a0, a1, w, h, at;
};
Belly belly(double x0, double x1, double a0, double a1, double w, double h, double at = 0.5) { return {x0, x1, a0 * DEG, a1 * DEG, w * DEG, h, log(0.5) / log(at)}; }

double around(double a, double b) {
  const double d = mod(mod(a - b, TAU) + TAU, TAU);
  return d > PI ? TAU - d : d;
}

/** The bellies of a limb together: the highest at each place, run into the next one over a rounded valley. */
class Heave {
 public:
  explicit Heave(List<Belly> bellies) : ms(std::move(bellies)), M(int(ms.size())), kept(std::make_shared<Kept>(M)) {}
  double operator()(double x, double a) const {
    const int slot = int(uint32_t(imul(toInt(x * 1e7), int32_t(0x9e3779b1))) >> 23), from = slot * M;
    Kept& k = *kept;
    int n = k.many[slot];
    if (x != k.at[slot]) {
      k.at[slot] = x, n = 0;
      for (const Belly& m : ms) {
        if (x <= m.x0 || x >= m.x1) continue;
        const double u = (x - m.x0) / (m.x1 - m.x0), full = sin(PI * pow(u, m.at));
        k.on[from + n++] = {m.a0 + (m.a1 - m.a0) * u, m.w * pow(full, 0.55) + 1e-6, m.h * pow(full, 0.85)};
      }
      k.many[slot] = uint8_t(n);
    }
    double s = 0;
    for (int i = from; i < from + n; i++) {
      const On& o = k.on[i];
      const double q = around(a, o.mid) / o.wide;
      if (q >= 1) continue;
      const double r = o.high * (1 - q * q) * (1 - q * q);
      s += r * r * r;
    }
    return s ? cbrt(s) : s;
  }

 private:
  // what a belly is at a length of the limb is the same all round it, and a surface asks for the same few lengths over and
  // over, column by column: what was worked out for one is kept, in a slot by where it lies, till another needs the slot
  static constexpr int SLOTS = 512;
  struct On { double mid, wide, high; };
  struct Kept {
    Doubles at = Doubles(SLOTS, NaN);
    std::array<uint8_t, SLOTS> many{};
    List<On> on;
    explicit Kept(int M) : on(SLOTS * M) {}
  };
  List<Belly> ms;
  int M;
  std::shared_ptr<Kept> kept;
};

// (three widths off it is a thousandth of a millimetre)
double bump(double x, double x0, double s) {
  const double q = (x - x0) / s;
  return q > 3 || q < -3 ? 0 : exp(-q * q);
}
/** A mark at a place: `sx` metres along, `sa` degrees round. */
double spot(double x, double x0, double sx, double a, double a0, double sa) {
  const double h = bump(x, x0, sx);
  return h ? h * bump(around(a, a0 * DEG), 0, sa * DEG) : h;
}
double run(double x, double a, double b, double s) { return smoothstep(a, a + s, x) * (1 - smoothstep(b - s, b, x)); }

}  // namespace

double tone(const BodyParams& P, double limb) { return (0.4 + 0.6 * smoothstep(0.6, 1, limb)) * (1 - 0.5 * P.belly) * (1 - 0.45 * smoothstep(0, 0.25, P.bust)); }

namespace {

/** The bellies of an arm, by how far out from the joint (T-pose, palm down: 0 is the front, where the biceps are, 90 the top, 180 the back, 270 below). */
List<Belly> armBellies(const Dims& d) {
  const double E = d.elbowX - d.shX, F = d.wristX - d.elbowX;
  return {
    // the three heads of the deltoid, which come together in a point half way down the arm
    belly(-0.03, E * 0.6, 22, 78, 34, 0.0065, 0.36),
    belly(-0.03, E * 0.62, 90, 88, 34, 0.008, 0.4),
    belly(-0.03, E * 0.58, 158, 102, 34, 0.006, 0.36),
    // biceps, what shows of the brachialis beside it, and the horseshoe of the triceps
    belly(E * 0.2, E * 1.0, 2, 0, 50, 0.0105, 0.56),
    belly(E * 0.5, E * 1.02, 66, 60, 20, 0.004, 0.55),
    belly(E * 0.14, E * 0.86, 136, 150, 40, 0.0085, 0.5),
    belly(E * 0.08, E * 0.92, 214, 202, 42, 0.008, 0.52),
    // the forearm: the long muscle that starts over the elbow, the extensors on top, the flexors under it
    belly(E * 0.8, E + F * 0.62, 56, 26, 36, 0.0085, 0.46),
    belly(E - 0.01, E + F * 0.7, 112, 92, 36, 0.0065, 0.36),
    belly(E - 0.02, E + F * 0.72, -46, -24, 40, 0.0075, 0.36),
    belly(E - 0.01, E + F * 0.74, 246, 262, 36, 0.0055, 0.34),
  };
}
/** How high the muscle of an arm stands `x` out from the joint, `a` round it. */
auto armForm(const Dims& d, const BodyParams& P) {
  const Heave m(armBellies(d));
  const double k = tone(P, P.arms);
  // (by the chest the skin is the chest's too, and the two have to lie on one another)
  return [=](double x, double a) { return k * m(x, a) * smoothstep(-0.005, 0.05, x); };
}

}  // namespace

Fn<void(Vec3&)> armAnatomy(const Dims& d, const BodyParams& P, double sgn, bool whole) {
  const double E = d.elbowX - d.shX, W = d.wristX - d.shX, k = tone(P, P.arms), own = whole ? 1 : 1 - FORM;
  return [=, form = armForm(d, P), shX = d.shX, shoulderY = d.shoulderY](Vec3& p) {
    const double xa = sgn * p.x - shX;
    if (xa < -0.03 || xa > W + 0.01) return;
    const double dy = p.y - shoulderY, q = hyp(dy, p.z);
    if (q < 1e-5) return;
    const double a = atan2(dy, p.z);
    double h = own * form(xa, a);
    // the point of the elbow with a hollow to either side, and the crease in front of it
    h += 0.0065 * spot(xa, E + 0.002, 0.015, a, 180, 26) - 0.0025 * k * (spot(xa, E - 0.004, 0.016, a, 138, 13) + spot(xa, E - 0.004, 0.016, a, 222, 13));
    h -= 0.0025 * spot(xa, E - 0.002, 0.012, a, 0, 40);
    // the edge of the bone down the back of the forearm, two tendons on the inside of the wrist, the knob outside it
    if (xa > E + 0.03) h -= 0.002 * k * run(xa, E + 0.03, W - 0.05, 0.04) * bump(around(a, 178 * DEG), 0, 12 * DEG);
    h += 0.0035 * spot(xa, W - 0.012, 0.011, a, 140, 24);
    p.y += (dy / q) * h;
    p.z += (p.z / q) * h;
  };
}

namespace {

/** The bellies of a leg, by how far down from the hip joint: 0 is its outside, 90 the front, 180 the inside, 270 the back. */
List<Belly> legBellies(const Dims& d) {
  const double K = d.legU, L = d.legL;
  return {
    // the front of the thigh: the long one down the middle, the outer sweep, the teardrop over the inside of the knee
    belly(0.03, K - 0.035, 78, 88, 27, 0.006, 0.45),
    belly(0.08, K - 0.02, 22, 48, 40, 0.0085, 0.56),
    belly(K * 0.4, K + 0.004, 142, 128, 32, 0.0095, 0.66),
    // inside it the adductors; behind, the two hamstrings, which part over the hollow of the knee
    belly(0.05, K * 0.72, 184, 172, 40, 0.0045, 0.4),
    belly(0.09, K + 0.03, 286, 326, 32, 0.0075, 0.48),
    belly(0.09, K + 0.03, 250, 212, 32, 0.0075, 0.48),
    // the calf: the inner head lower and fuller than the outer, the flat muscle that shows either side under them
    belly(K + 0.01, K + L * 0.53, 238, 236, 40, 0.0105, 0.5),
    belly(K + 0.01, K + L * 0.48, 303, 306, 36, 0.0085, 0.48),
    belly(K + L * 0.2, K + L * 0.78, 196, 222, 26, 0.0045, 0.5),
    belly(K + L * 0.2, K + L * 0.78, 344, 318, 26, 0.0045, 0.5),
    // beside the shin, and down the outside
    belly(K + 0.025, K + L * 0.8, 58, 84, 26, 0.0065, 0.34),
    belly(K + 0.03, K + L * 0.8, 14, 4, 22, 0.004, 0.36),
  };
}
/** How high the muscle of a leg stands `x` down from the hip joint, `a` round it: none by the hip, which is a form of its own, nor at the ankle. */
auto legForm(const Dims& d, const BodyParams& P) {
  const Heave m(legBellies(d));
  const double k = tone(P, P.legs), end = d.hipY - d.ankleY;
  return [=](double x, double a) { return k * m(x, a) * smoothstep(0.05, 0.13, x) * (1 - smoothstep(end - 0.05, end - 0.02, x)); };
}

}  // namespace

Fn<void(Vec3&)> legAnatomy(const Dims& d, const BodyParams& P, double sgn, bool whole) {
  const double K = d.legU, L = d.legL, cx = d.hipX * sgn, own = whole ? 1 : 1 - FORM;
  return [=, form = legForm(d, P), hipY = d.hipY, ankleY = d.ankleY](Vec3& p) {
    const double dn = hipY - p.y;
    if (dn < 0.05 || p.y < ankleY + 0.02) return;
    const double dx = (p.x - cx) * sgn, q = hyp(dx, p.z);
    if (q < 1e-5) return;
    const double a = atan2(p.z, dx);
    double h = 0;
    // the kneecap, the tendon under it, and the hollows round them
    h += 0.0085 * spot(dn, K - 0.006, 0.021, a, 90, 25) + 0.003 * spot(dn, K + 0.045, 0.014, a, 92, 14);
    h -= 0.003 * (spot(dn, K + 0.002, 0.026, a, 42, 12) + spot(dn, K + 0.002, 0.026, a, 138, 12) + spot(dn, K + 0.024, 0.008, a, 90, 26));
    // the hollow of the knee, between the tendons
    h -= 0.004 * spot(dn, K + 0.002, 0.032, a, 270, 26);
    // the edge of the shin
    if (dn > K + 0.05) h += 0.0028 * run(dn, K + 0.05, K + L - 0.06, 0.05) * bump(around(a, 108 * DEG), 0, 11 * DEG);
    // the tendon of the heel, with a hollow to either side of it
    const double low = run(dn, K + L * 0.6, K + L + 0.03, 0.08);
    if (low) h += low * (0.0035 * bump(around(a, 270 * DEG), 0, 20 * DEG) - 0.004 * (bump(around(a, 222 * DEG), 0, 17 * DEG) + bump(around(a, 318 * DEG), 0, 17 * DEG)));
    h = h * smoothstep(0.05, 0.13, dn) * smoothstep(ankleY + 0.02, ankleY + 0.05, p.y) + own * form(dn, a);
    p.x += sgn * (dx / q) * h;
    p.z += (p.z / q) * h;
  };
}

namespace {

/** How high a belly drawn straight on the front or the back of the trunk stands at a point: from (x0, y0) to (x1, y1), `w` metres to either side. */
double strap(double x, double y, double x0, double y0, double x1, double y1, double w, double h, double ends = 0.75) {
  const double dx = x1 - x0, dy = y1 - y0, l = hyp(dx, dy);
  const double u = ((x - x0) * dx + (y - y0) * dy) / (l * l);
  // (past its ends it is round)
  const double s = clamp(u, 0, 1), out = hyp(x - x0 - s * dx, y - y0 - s * dy);
  const double q = out / (w * (ends + (1 - ends) * sin(PI * s)));
  return q >= 1 ? 0 : h * (1 - q * q) * (1 - q * q);
}
/** A line cut along the same. */
double cut(double x, double y, double x0, double y0, double x1, double y1, double w) {
  const double dx = x1 - x0, dy = y1 - y0, l = hyp(dx, dy), u = ((x - x0) * dx + (y - y0) * dy) / (l * l);
  const double v = ((x - x0) * dy - (y - y0) * dx) / l;
  return exp(-(v * v) / (w * w)) * smoothstep(-0.05, 0.2, u) * (1 - smoothstep(0.8, 1.05, u));
}

}  // namespace

TrunkMuscle::TrunkMuscle(const BodyParams& P) : k(tone(P, 0.5 * (P.chest + P.arms))), lean(1 - 0.85 * P.belly), w(P.waist), s(P.shoulders), abs(k * lean * (1 - 0.6 * smoothstep(0, 0.25, P.bust))) {}

double TrunkMuscle::operator()(double ax, double y, bool front, bool cloth) const {
  if (y < -0.1 || y > 0.5) return 0;
  double h = 0;
  if (front) {
    // (cloth hangs over all of this)
    if (cloth) return 0;
    // the stomach: a column to either side of the middle, crossed by three tendons, broader over the navel than under it
    const double half = 0.058 * (0.55 + 0.45 * w) * (0.72 + 0.28 * smoothstep(0, 0.2, y)), mid = half * 0.54;
    const double across = pow(max(0.0, 1 - pow(fx::abs(ax - mid) / (half * 0.58), 3)), 1.4);
    double tendon = 0;
    for (const auto& [at, drop] : {V2{0.176, 0}, V2{0.226, 0.06}, V2{0.276, 0.12}}) tendon = max(tendon, bump(y + drop * ax, at, 0.0085));
    h += abs * 0.0062 * across * (1 - 0.8 * tendon) * smoothstep(-0.03, 0.09, y) * (1 - smoothstep(0.3, 0.335, y));
    // the arch of the ribs over it, the flank that hangs over the crest of the hip, and the line from there to the groin
    h += abs * strap(ax, y, 0.128 * w, 0.16, 0.118 * w, 0.062, 0.036, 0.0055);
    h -= k * 0.004 * cut(ax, y, 0.142, 0.05, 0.05, -0.062, 0.015);
    // the fingers of the serratus, down the side under the chest
    for (int i = 0; i < 3; i++) h += abs * strap(ax, y, 0.168 - 0.004 * i, 0.338 - 0.036 * i, 0.136 + 0.002 * i, 0.304 - 0.036 * i, 0.017, 0.0032, 0.45);
  } else {
    // the back: the trapezius, a kite from the neck to the middle of the spine; the shoulder blade and what lies on
    // it; the lat, that comes in from the armpit to the small of the back; two cords beside the spine
    const double kite = max(0.0, 0.03 + 0.62 * (y - 0.27)) * (0.6 + 0.4 * s);
    const double trap = 0.0055 * (1 - smoothstep(kite - 0.02, kite + 0.004, ax)) * smoothstep(0.27, 0.33, y) * (1 - smoothstep(0.44, 0.5, y));
    const double blade = strap(ax, y, 0.158 * s, 0.425, 0.092 * s, 0.375, 0.05, 0.0085);
    const double lat = strap(ax, y, 0.158 * s, 0.31, 0.082, 0.17, 0.062, 0.0075, 0.6);
    const double cord = strap(ax, y, 0.026, 0.33, 0.032, 0.03, 0.028, 0.0075, 0.8) * smoothstep(0.02, 0.13, y) * (1 - smoothstep(0.24, 0.36, y));
    h += (0.35 + 0.65 * k) * cbrt(pow(trap, 3) + pow(blade, 3) + pow(lat, 3) + pow(cord, 3));
    if (cloth) return h * smoothstep(0.1, 0.16, y) * (1 - smoothstep(0.4, 0.46, y));
    // over the seat, under the crest of the hip
    h += k * strap(ax, y, 0.128, 0.045, 0.1, -0.005, 0.042, 0.004);
  }
  return h;
}

/** Fades the drawing of the neck out where it goes up under the jaw. */
static double lengthOn(double y, double y0, double y1) { return 1 - smoothstep(y1 - 0.015, y1 + 0.005, y) * (y1 > y0 ? 1 : 0); }

Fn<double(double, double)> neckMuscle(const BodyParams& P, double top) {
  const double k = 0.45 + 0.55 * tone(P, 0.5 * (P.chest + P.arms)), man = 1 - smoothstep(0, 0.25, P.bust);
  const double y0 = 0.05, y1 = top + 0.03;
  const Heave cord({belly(y0 - 0.012, y1 + 0.02, 76, -6, 17, 0.0055, 0.45), belly(y0 - 0.012, y1 + 0.02, 104, 186, 17, 0.0055, 0.45)});
  const Heave back({belly(y0 - 0.03, y1 + 0.03, -46, -66, 26, 0.004, 0.4), belly(y0 - 0.03, y1 + 0.03, 226, 246, 26, 0.004, 0.4)});
  return [=](double y, double a) -> double {
    if (y < 0.04) return 0;
    const double f = lengthOn(y, y0, y1);
    double h = k * (cord(y, a) + back(y, a));
    h += (0.0012 + 0.0035 * man * k) * spot(y, y0 + (y1 - y0) * 0.52, 0.011, a, 90, 17);
    // the hollow over the collar bone, between the cord and the shoulder (wide and slight: a deep one is inked in as a mole)
    h -= 0.001 * k * (spot(y, y0 + 0.016, 0.022, a, 28, 26) + spot(y, y0 + 0.016, 0.022, a, 152, 26));
    // (nothing where a shoulder strap lies)
    return h * f * smoothstep(0.04, 0.095, y);
  };
}

namespace {

/** A height over a surface, looked up: worked out once, on first use, over `x0`..`x1` and a second way, `b0`..`b1`. */
template <class F> auto chart(double x0, double x1, int nx, double b0, double b1, int nb, F f) {
  return [=, table = std::make_shared<Floats>()](double x, double b) -> double {
    const double u = ((x - x0) / (x1 - x0)) * nx, v = ((b - b0) / (b1 - b0)) * nb;
    if (u <= 0 || u >= nx || v < 0 || v > nb) return 0;
    Floats& t = *table;
    if (t.empty()) {
      t.resize((nx + 1) * (nb + 1));
      for (int i = 0; i <= nx; i++) for (int j = 0; j <= nb; j++) t[i * (nb + 1) + j] = float(f(x0 + ((x1 - x0) * i) / nx, b0 + ((b1 - b0) * j) / nb));
    }
    const int i = min(nx - 1, int(floor(u))), j = min(nb - 1, int(floor(v)));
    const double fu = u - i, fv = v - j;
    const int a = i * (nb + 1) + j, c = a + nb + 1;
    return (t[a] * (1 - fv) + t[a + 1] * fv) * (1 - fu) + (t[c] * (1 - fv) + t[c + 1] * fv) * fu;
  };
}

}  // namespace

Fn<void(Vec3&)> armRelief(const Dims& d, const BodyParams& P) {
  const auto h = chart(-0.01, d.wristX - d.shX, 88, -PI, PI, 60, [f = armForm(d, P)](double x, double a) { return FORM * f(x, a); });
  return [=, shoulderY = d.shoulderY, shX = d.shX](Vec3& p) {
    const double dy = p.y - shoulderY, q = hyp(dy, p.z);
    if (q < 1e-5) return;
    const double k = 1 + h(p.x - shX, atan2(dy, p.z)) / q;
    p.y = shoulderY + dy * k;
    p.z *= k;
  };
}
Fn<void(Vec3&)> legRelief(const Dims& d, const BodyParams& P) {
  const auto h = chart(0.05, d.hipY - d.ankleY, 110, -PI, PI, 60, [f = legForm(d, P)](double x, double a) { return FORM * f(x, a); });
  return [=, hipX = d.hipX, hipY = d.hipY](Vec3& p) {
    const double dx = p.x - hipX, q = hyp(dx, p.z);
    if (q < 1e-5) return;
    const double k = 1 + h(hipY - p.y, atan2(p.z, dx)) / q;
    p.x = hipX + dx * k;
    p.z *= k;
  };
}
Fn<double(double, double, double)> trunkCloth(const BodyParams& P) {
  const auto h = chart(0.1, 0.46, 60, 0, 0.32, 48, [m = trunkMuscle(P)](double y, double ax) { return FORM * m(ax, y, false, true); });
  return [=](double ax, double y, double z) { return z >= 0.03 ? 0 : h(y, ax) * (1 - smoothstep(-0.03, 0.03, z)); };
}
Fn<void(Vec3&)> trunkRelief(const Dims& d, const BodyParams& P) {
  return [h = trunkCloth(P), hipY = d.hipY](Vec3& p) {
    const double r = hyp(p.x, p.z);
    if (r < 1e-4) return;
    const double k = 1 + h(abs(p.x), p.y - hipY, p.z) / r;
    p.x *= k;
    p.z *= k;
  };
}

}  // namespace fx::body
