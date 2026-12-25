#include "nape.h"

#include "../core/math.h"
#include "../parts/types.h"

namespace fx::body {

namespace {

/** The neck's skin lands this far under the head's, so the two cross at a definite line where they run the same way. */
constexpr double SINK = 0.0007;
constexpr double STEP = 0.004;
/** The share of the neck's rows up to where it lands; the rest go in under the head's skin. */
constexpr double LAST = 0.92;
/** How far up it may land: a little over the end of the torso's tube, which stands inside the skull there. */
constexpr double HIGH = 1.15;
/** What a column goes on under the head's skin. */
constexpr double TUCK = 0.005;

/** The angles its outline is noted at. */
constexpr int WAYS = 180;

/**
 * How far a point is outside a tube that is a stack of rings along Y (metres, under nought inside), up to `far`: to the
 * line that the rings draw in the plane through the point, not to the rings, which are far apart where it lies flat.
 * What each ring is out from its middle is worked out once, by angle: it is asked for some ten thousand times.
 */
class RingField {
 public:
  RingField(const Tube& tube, double far) : tube(&tube), far(far), y0(tube.sOf(0)), n(int(ceil((tube.sOf(1) - y0) / STEP))), rows(n + 1) {}

  double operator()(const Vec3& p) {
    const double at = (p.y - y0) / STEP, below = floor(at);
    const bool within = below >= 0 && below < n;
    const int i0 = int(clamp(below, 0, n)), i1 = int(clamp(below + 1, 0, n));
    const double a = out(i0, p.x, p.z), b = i1 == i0 ? a : out(i1, p.x, p.z);
    double best = within ? min(far * far, seg((below - at) * STEP, a, b)) : far * far;
    // up from the point and down from it, as long as anything there can be nearer
    double s0 = b;
    for (int i = i1; i < n && (i <= at || pow((i - at) * STEP, 2) < best); i++) {
      const double s1 = out(i + 1, p.x, p.z);
      best = min(best, seg((i - at) * STEP, s0, s1));
      s0 = s1;
    }
    double s1 = a;
    for (int i = i0; i > 0 && (i >= at || pow((at - i) * STEP, 2) < best); i--) {
      const double under = out(i - 1, p.x, p.z);
      best = min(best, seg((i - 1 - at) * STEP, under, s1));
      s1 = under;
    }
    return within && a + (b - a) * (at - below) > 0 ? -sqrt(best) : sqrt(best);
  }

 private:
  struct Row {
    double x = 0, z = 0;
    Doubles out;
  };
  const Row& row(int i) {
    Row& r = rows[i];
    if (!r.out.empty()) return r;
    const Ring g = tube->ring(clamp(tube->tOf(y0 + i * STEP), 0, 1));
    r.x = g.c.x, r.z = g.c.z;
    r.out.resize(WAYS + 1);
    for (int j = 0; j <= WAYS; j++) {
      const double a = (double(j) / WAYS - 0.5) * PI * 2, x = cos(a), z = sin(a), e = z >= 0 ? g.e : g.eb;
      r.out[j] = 1 / pow(pow(abs(x) / max(1e-4, x >= 0 ? g.r[0] : g.r[1]), e) + pow(abs(z) / max(1e-4, z >= 0 ? g.r[2] : g.r[3]), e), 1 / e);
    }
    return r;
  }
  /** How far out from a point the ring is, along the way from its middle. */
  double out(int i, double px, double pz) {
    const Row& o = row(i);
    const double dx = px - o.x, dz = pz - o.z, a = (atan2(dz, dx) / (PI * 2) + 0.5) * WAYS;
    const int j = min(WAYS - 1, int(floor(a)));
    return o.out[j] + (o.out[j + 1] - o.out[j]) * (a - j) - sqrt(dx * dx + dz * dz);
  }
  /** The square of how far the line between two rings is, `v0` up from the point to the lower one. */
  static double seg(double v0, double s0, double s1) {
    const double ds = s1 - s0, k = clamp(-(s0 * ds + v0 * STEP) / (ds * ds + STEP * STEP), 0, 1), x = s0 + ds * k, y = v0 + STEP * k;
    return x * x + y * y;
  }

  const Tube* tube;
  double far, y0;
  int n;
  List<Row> rows;
};

/** What `napeBlend` keeps: the head as a field, and where each column of the neck lands on it. */
struct Blend {
  const Tube &torso, &skull;
  double headY, hs, natural, from, top, lo, side, under;
  RingField field;
  int N, steps;
  Doubles ends;

  Blend(Ctx& c, double from)
      : torso(c.t.torso), skull(c.t.head), headY(c.d.headY), hs(c.d.hs), natural(c.natural), from(from), top(0.045 * hs), lo(skull.sOf(0) - top),
        side(napeSide(c)), under(0.011 * natural), field(skull, 0.05 * hs), N(natural ? 288 : 72), steps(natural ? 60 : 20) {}

  /** How far from the head the neck begins to turn out to it, by the way it faces. */
  double reach(double dz) const { return hs * (0.001 + max(side * smoothstep(0.8, 0.02, dz), dz > 0 ? under : 0) + 0.007 * smoothstep(0.1, -0.75, dz)); }

  // the height at which each column's arc lands on the head: where a point as far out as the arc goes is on its skin
  Doubles land() {
    Doubles e(N);
    for (int j = 0; j < N; j++) {
      const auto gap = [&](double tt) {
        Vec3 at = torso.pos(min(1.0, tt), (double(j) / N) * PI * 2);
        at.y += max(0.0, tt - 1) * torso.length;
        const double r = either(hyp(at.x, at.z - CZ), 1), dx = at.x / r, dz = (at.z - CZ) / r, k = reach(dz);
        return field(Vec3(at.x + dx * k, at.y, at.z + dz * k)) + SINK;
      };
      // (behind the ear of a face with full cheeks a column may pass the head by a hair: it ends where it is nearest, or it
      // would run on to the crown and take its neighbours up with it)
      double a = from, b = HIGH, near = INF;
      bool hit = false;
      for (int i = 1; i <= steps && !hit; i++) {
        const double m = lerp(from, HIGH, double(i) / steps), g = gap(m);
        hit = g <= 0;
        if (hit) b = m;
        else {
          if (g < near) near = g, e[j] = m;
          a = m;
        }
      }
      if (!hit) continue;
      for (int i = 0; i < (natural ? 12 : 7); i++) {
        const double m = (a + b) / 2;
        if (gap(m) <= 0) b = m;
        else a = m;
      }
      e[j] = b;
    }
    // where the edge of the jaw climbs to the ear it is steep: a column goes on up inside the head rather than stop far under the next
    const double most = (0.016 * (72.0 / N)) / torso.length;
    for (const int way : {1, N - 1})
      for (int i = 0, j = 0; i < 2 * N; i++, j = (j + way) % N) e[(j + way) % N] = max(e[(j + way) % N], e[j] - most);
    return e;
  }

  /** Move a point of the neck out to the surface of the two together. */
  void warp(Vec3& p) {
    if (p.y < lo) return;
    const double r = either(hyp(p.x, p.z - CZ), 1), dx = p.x / r, dz = (p.z - CZ) / r, k = reach(dz);
    /** Under nought inside the union of the two, `u` out from the neck; and how far that is from the head alone. */
    const auto at = [&](double u) -> V2 {
      const double a = field(Vec3(p.x + dx * u, p.y, p.z + dz * u)) + SINK, h = max(0.0, k - abs(a - u)) / k;
      return {min(a, u) - (h * h * k) / 4, a};
    };
    double u = 0;
    const int n = natural ? 24 : 6;
    if (at(k)[1] > 0) {
      // from outside in, to the first of the surface: the foot of the arc may be inside the head already
      if (at(0)[1] >= k) return;
      u = k;
      for (int i = n - 1; i >= 0; i--) {
        const double u0 = (k * i) / n;
        if (at(u0)[0] <= 0) {
          // (it runs along the surface where the head lies flat over it: looked for closely)
          double a = u0;
          for (int m = 0; m < 6; m++) {
            const double mid = (a + u) / 2;
            if (at(mid)[0] <= 0) a = mid;
            else u = mid;
          }
          break;
        }
        u = u0;
      }
    } else {
      // above where the arc lands: under the head's skin
      double a0 = at(0)[1];
      for (int i = 1; i <= n && a0 > 0; i++) {
        const double u1 = (k * i) / n, a1 = at(u1)[1];
        if (a1 <= 0) {
          u += (u1 - u) * (a0 / (a0 - a1));
          break;
        }
        u = u1, a0 = a1;
      }
    }
    p.x += dx * u;
    p.z += dz * u;
  }

  void lay(Vec3& p, double theta, double tt, const NapeBare& bare) {
    if (ends.empty()) ends = land();
    const double u = mod(mod(theta / (PI * 2), 1) + 1, 1) * N, end = lerp(ends[int(floor(u)) % N], ends[(int(floor(u)) % N + 1) % N], u - floor(u));
    const double f = (tt - from) / (1 - from), over = max(0.0, (f - LAST) / (1 - LAST));
    bare(p, theta, over ? end : lerp(from, end, f / LAST));
    warp(p);
    if (!over) return;
    Vec3 q;
    bare(q, theta, end - 0.0025 / torso.length);
    warp(q);
    p.addScaledVector(q.sub(p).normalize(), -TUCK * over);
    p.addScaledVector(Vec3(p.x, p.y - headY - 0.07 * hs, p.z).normalize(), -0.0015 * over);
  }

  void place(Vec3& p, double theta, double tt, const NapeBare& bare) {
    if (!natural) return lay(p, theta, tt, bare);
    // (under a person's jaw the arc is wide, and one column of it lands on the flat of the jaw and the next beside it: what
    // the arc does to the neck is taken as the mean of the columns about, or there are pleats)
    Vec3 sum;
    for (int i = -3; i <= 3; i++) {
      const double at = theta + i * 0.045, k = (4 - abs(i)) / 16.0;
      Vec3 p1, p2;
      lay(p1, at, tt, bare);
      bare(p2, at, min(tt, 1.0));
      sum.addScaledVector(p1.sub(p2), k);
    }
    bare(p, theta, min(tt, 1.0));
    p.add(sum);
  }

  void skin(Skin& s, const Vec3& p) {
    if (p.y < lo) return;
    const double w = 1 - smoothstep(0, top, field(p));
    if (w <= 0) return;
    for (float& x : s) x = float(x * (1 - w));
    s[Head] = float(s[Head] + w);
  }
};

}  // namespace

double napeSide(Ctx& c) {
  return c.memo("nape:side", [&] { return clamp(0.02 + 0.5 * ((c.t.head.ring(c.t.head.m("ears")).r[0] - c.t.torso.ring(c.t.torso.m("neckTop", -0.02)).r[0]) / c.d.hs - 0.025), 0.02, 0.036); });
}

Nape napeBlend(Ctx& c, double from) {
  const auto blend = std::make_shared<Blend>(c, from);
  return {
    .place = [=](Vec3& p, double theta, double tt, const NapeBare& bare) { blend->place(p, theta, tt, bare); },
    .skin = [=](Skin& s, const Vec3& p) { blend->skin(s, p); },
  };
}

Fn<double(double, double)> napeSkin(Ctx& c) {
  return c.memo("nape:out", [&]() -> Fn<double(double, double)> {
    constexpr int COLS = 40, ROWS = 24;
    const Tube& torso = c.t.torso;
    const double from = torso.m("neckTop", -0.055);
    const Nape nape = napeBlend(c, from);
    const NapeBare bare = [&](Vec3& p, double th, double tt) {
      p = torso.pos(min(1.0, tt), th);
      p.y += max(0.0, tt - 1) * torso.length;
    };
    using Column = std::array<double, ROWS>;
    List<Column> Y(COLS + 1), R(COLS + 1);
    Doubles A(COLS + 1);
    // (from the left side round the back to the right; the last rows go in under the skin of the head and are left out)
    for (int j = 0; j <= COLS; j++) {
      const double th = 0.35 - (double(j) / COLS) * (PI + 0.7);
      for (int i = 0; i < ROWS; i++) {
        Vec3 p;
        nape.place(p, th, lerp(from, 1, (LAST * i) / (ROWS - 1)), bare);
        Y[j][i] = p.y, R[j][i] = hyp(p.x, p.z - CZ);
        if (i == ROWS >> 1) A[j] = -atan2(p.z - CZ, p.x);
      }
      if (j && A[j] < A[j - 1]) A[j] += PI * 2;
    }
    return [=](double y, double az) -> double {
      const auto column = [&](int j) -> double {
        const Column &ys = Y[j], &rs = R[j];
        if (y > ys[ROWS - 1]) return 0;
        int i = ROWS - 2;
        while (i > 0 && ys[i] > y) i--;
        return lerp(rs[i], rs[i + 1], clamp((y - ys[i]) / max(1e-6, ys[i + 1] - ys[i]), 0, 1));
      };
      double a = -az;
      if (a < A[0] - 1) a += PI * 2;
      if (a < A[0] || a > A[COLS]) return 0;
      int j = 0;
      while (j < COLS - 1 && A[j + 1] < a) j++;
      const double k = (a - A[j]) / max(1e-6, A[j + 1] - A[j]), u = column(j), v = column(j + 1);
      return u && v ? lerp(u, v, k) : max(u, v) ? lerp(u, v, k) : max(u, v);
    };
  });
}

}  // namespace fx::body
