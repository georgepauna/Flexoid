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
constexpr double TUCK = 0.016;
/** How near the head the neck's normal begins to be the head's, by head size; and how far to each side the way the head faces is felt for. */
constexpr double NEAR_HEAD = 0.007, FELT = 0.0015;
/** From where a column was measured, what is found there says nothing further off than this. */
constexpr double AROUND = 0.03;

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

  /** The lowest of the tube: under that no point is inside. */
  double bottom() const { return y0; }

  double operator()(const Vec3& p) { return away<true>(p); }
  /** The same to within less than `HAIR`, and quicker. `steep`: gets by how much more than the way itself, at the most, this changes on a level way of no more than `along` from the point. */
  double about(const Vec3& p, double along, double& steep) { return away<false>(p, along, &steep); }
  static constexpr double HAIR = 1e-9;

 private:
  template <bool EXACT> double away(const Vec3& p, double along = 0, double* steep = nullptr) {
    double lean = 0;
    // how far out from a point the ring is, along the way from its middle
    const auto out = [&](int i, double px, double pz) {
      const Row& o = row(i);
      const double dx = px - o.x, dz = pz - o.z, a = ((EXACT ? atan2(dz, dx) : angle(dz, dx)) / (PI * 2) + 0.5) * WAYS, away = sqrt(dx * dx + dz * dz);
      const int j = min(WAYS - 1, int(floor(a)));
      if (steep) lean = max(lean, away > along + 1e-3 ? o.turn / (away - along) : 1e6);
      return o.out[j] + (o.out[j + 1] - o.out[j]) * (a - j) - away;
    };
    const double at = (p.y - y0) / STEP, below = floor(at);
    const bool within = below >= 0 && below < n;
    const int i0 = int(clamp(below, 0, n)), i1 = int(clamp(below + 1, 0, n));
    const double a = out(i0, p.x, p.z), b = i1 == i0 ? a : out(i1, p.x, p.z);
    double best = within ? min(far * far, seg((below - at) * STEP, a, b)) : far * far;
    // up from the point and down from it, as long as anything there can be nearer
    const auto nearer = [&](double up) { return EXACT ? pow(up * STEP, 2) < best : up * STEP * (up * STEP) < best; };
    double s0 = b;
    for (int i = i1; i < n && (i <= at || nearer(i - at)); i++) {
      const double s1 = out(i + 1, p.x, p.z);
      best = min(best, seg((i - at) * STEP, s0, s1));
      s0 = s1;
    }
    double s1 = a;
    for (int i = i0; i > 0 && (i >= at || nearer(at - i)); i--) {
      const double under = out(i - 1, p.x, p.z);
      best = min(best, seg((i - 1 - at) * STEP, under, s1));
      s1 = under;
    }
    if (steep) *steep = sqrt(1 + lean * lean);
    return within && a + (b - a) * (at - below) > 0 ? -sqrt(best) : sqrt(best);
  }

  /** `atan2` to a ten thousand millionth: from the next of 65 that are known. */
  static double angle(double z, double x) {
    static const std::array<double, 65> KNOWN = [] { std::array<double, 65> a{}; for (int i = 0; i <= 64; i++) a[i] = atan2(i / 64.0, 1); return a; }();
    const double ax = abs(x), az = abs(z), big = max(ax, az);
    if (big == 0) return 0;
    const double t = min(ax, az) / big, i = floor(t * 64 + 0.5), d = (t - i / 64) / (1 + t * (i / 64));
    double a = KNOWN[int(i)] + d * (1 - d * d / 3);
    if (az > ax) a = PI / 2 - a;
    if (x < 0) a = PI - a;
    return z < 0 ? -a : a;
  }

  struct Row {
    double x = 0, z = 0, turn = 0;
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
    for (int j = 0; j < WAYS; j++) r.turn = max(r.turn, abs(r.out[j + 1] - r.out[j]) * WAYS / (PI * 2));
    return r;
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

/**
 * What is known of the field on a level way: it changes there by no more than so much, so between what was measured it is
 * mostly known on which side of a line it lies. A point is measured only where it is not, and exactly only where that leaves it open.
 */
class Known {
  struct One { double u, a, steep; };
  std::array<One, 64> of;
  int many = 0;
  RingField& field;
  const Vec3& p;
  double dx, dz, along;

 public:
  Known(RingField& field, const Vec3& p, double dx, double dz, double along) : field(field), p(p), dx(dx), dz(dz), along(along) {}
  /** How far a point `u` along the way is from the head. */
  double at(double u) { return field(Vec3(p.x + dx * u, p.y, p.z + dz * u)) + SINK; }
  /** Whether what `of` makes of that is over nought: of two, it may not make less of the greater. */
  template <class Of> bool over(double u, Of&& of) {
    constexpr double HAIR = 2 * RingField::HAIR;
    double lo = -INF, hi = INF;
    for (int i = 0; i < many; i++) {
      const double way = this->of[i].steep * abs(u - this->of[i].u);
      lo = max(lo, this->of[i].a - way), hi = min(hi, this->of[i].a + way);
    }
    if (of(lo - HAIR) > HAIR) return true;
    if (of(hi + HAIR) < -HAIR) return false;
    if (many < int(this->of.size())) {
      double steep;
      const double a = field.about(Vec3(p.x + dx * u, p.y, p.z + dz * u), along, steep) + SINK;
      this->of[many++] = {u, a, steep};
      if (of(a - HAIR) > HAIR) return true;
      if (of(a + HAIR) < -HAIR) return false;
    }
    return of(at(u)) > 0;
  }
};

/** What `napeBlend` keeps: the head as a field, and where each column of the neck lands on it. */
struct Blend {
  const Tube &torso, &skull;
  double headY, hs, natural, from, top, lo, side, under, near, back;
  RingField field;
  int N, steps;
  Doubles ends;

  Blend(Ctx& c, double from)
      : torso(c.t.torso), skull(c.t.head), headY(c.d.headY), hs(c.d.hs), natural(c.natural), from(from), top(0.045 * hs), lo(skull.sOf(0) - top),
        side(napeSide(c)), under(0.011 * natural), near(lerp(NEAR_HEAD, 0.022, natural) * hs), back(lerp(1, 0.55, natural)), field(skull, 0.05 * hs), N(natural ? 288 : 72), steps(natural ? 60 : 20) {}

  /** How far from the head the neck begins to turn out to it, by the way it faces. */
  double reach(double dz) const { return hs * (0.001 + max(side * smoothstep(0.8, 0.02, dz), dz > 0 ? under : 0) + 0.007 * smoothstep(0.1, -0.75, dz)) * lerp(1, back, smoothstep(0.4, -0.2, dz)); }

  // the height at which each column's arc lands on the head: where a point as far out as the arc goes is on its skin
  Doubles land() {
    Doubles e(N);
    // (the same heights for every column)
    List<Ring> rings;
    for (int i = 0; i <= steps; i++) rings.push_back(torso.ring(min(1.0, lerp(from, HIGH, double(i) / steps))));
    for (int j = 0; j < N; j++) {
      const double theta = (double(j) / N) * PI * 2;
      const auto out = [&](double tt, const Ring& ring) {
        Vec3 at = torso.point(ring, theta);
        at.y += max(0.0, tt - 1) * torso.length;
        const double r = either(hyp(at.x, at.z - CZ), 1), dx = at.x / r, dz = (at.z - CZ) / r, k = reach(dz);
        return Vec3(at.x + dx * k, at.y, at.z + dz * k);
      };
      // where the field was measured last, and how far from there it is sure to stay on that side
      Vec3 last;
      double was = 0, steep = 0;
      const auto inside = [&](const Vec3& p) {
        if (p.y < field.bottom()) return false;
        if (was != 0) {
          const double flat = hyp(p.x - last.x, p.z - last.z), way = flat * steep + abs(p.y - last.y) + RingField::HAIR;
          if (flat < AROUND && way < abs(was)) return was < 0;
        }
        last = p, was = field.about(p, AROUND, steep) + SINK;
        return abs(was) > RingField::HAIR ? was < 0 : field(p) + SINK <= 0;
      };
      // (behind the ear of a face with full cheeks a column may pass the head by a hair: it ends where it is nearest, or it
      // would run on to the crown and take its neighbours up with it)
      double a = from, b = HIGH;
      bool hit = false;
      for (int i = 1; i <= steps && !hit; i++) {
        const double m = lerp(from, HIGH, double(i) / steps);
        hit = inside(out(m, rings[i]));
        (hit ? b : a) = m;
      }
      if (!hit) {
        double near = INF;
        for (int i = 1; i <= steps; i++) {
          const double m = lerp(from, HIGH, double(i) / steps), g = field(out(m, rings[i])) + SINK;
          if (g < near) near = g, e[j] = m;
        }
        continue;
      }
      for (int i = 0; i < (natural ? 12 : 7); i++) {
        const double m = (a + b) / 2;
        (inside(out(m, torso.ring(min(1.0, m)))) ? b : a) = m;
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
    // (the arc begins where the head is `k` away)
    if (field.bottom() - p.y > k + RingField::HAIR) return;
    // how far a point `u` out from the neck is from the head alone; and under nought where it is inside the union of the two
    Known head(field, p, dx, dz, k);
    // (the nearer the head, the less)
    const auto within = [&](double u) {
      return !head.over(u, [&](double a) { const double h = max(0.0, k - abs(a - u)) / k; return min(a, u) - (h * h * k) / 4; });
    };
    const auto outside = [&](double u) { return head.over(u, [](double a) { return a; }); };
    double u = 0;
    const int n = natural ? 24 : 6;
    if (outside(k)) {
      // from outside in, to the first of the surface: the foot of the arc may be inside the head already
      if (head.over(0, [&](double a) { return a - std::nextafter(k, 0); })) return;
      u = k;
      for (int i = n - 1; i >= 0; i--) {
        const double u0 = (k * i) / n;
        if (within(u0)) {
          // (it runs along the surface where the head lies flat over it: looked for closely)
          double a = u0;
          for (int m = 0; m < 6; m++) {
            const double mid = (a + u) / 2;
            if (within(mid)) a = mid;
            else u = mid;
          }
          break;
        }
        u = u0;
      }
    } else if (outside(0)) {
      // above where the arc lands: under the head's skin
      for (int i = 1; i <= n; i++) {
        const double u1 = (k * i) / n;
        if (!outside(u1)) {
          const double a0 = head.at(u), a1 = head.at(u1);
          u += (u1 - u) * (a0 / (a0 - a1));
          break;
        }
        u = u1;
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
    p.addScaledVector(Vec3(p.x, p.y - headY - 0.07 * hs, p.z).normalize(), -0.006 * over * over);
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

  double light(Vec3& n, const Vec3& p) {
    if (p.y < lo) return 0;
    const auto& [x, y, z] = p;
    const double off = field(p), w = 1 - smoothstep(0, near, off);
    if (w <= 0) return 0;
    const Vec3 q = Vec3(field(Vec3(x + FELT, y, z)) - field(Vec3(x - FELT, y, z)), field(Vec3(x, y + FELT, z)) - field(Vec3(x, y - FELT, z)), field(Vec3(x, y, z + FELT)) - field(Vec3(x, y, z - FELT))).normalize();
    // (what goes in under the head's skin has turned there, and its own normal says nothing: there it goes by the way out)
    const double k = w * (off > 0 ? smoothstep(0.64, 0.88, n.dot(q)) : smoothstep(0.45, 0.65, (x * q.x + (z - CZ) * q.z) / either(hyp(x, z - CZ), 1)));
    n.lerp(q, k).normalize();
    return k;
  }
};

}  // namespace

double napeSide(Ctx& c) {
  return c.memo("nape:side", [&] { return clamp(0.02 + 0.5 * ((c.t.head.ring(c.t.head.m("ears")).r[0] - c.t.torso.ring(c.t.torso.m("neckTop", -0.02)).r[0]) / c.d.hs - 0.025), 0.02, 0.036); });
}

Nape napeBlend(Ctx& c, double from) {
  // (the neck and the hair that lies on it ask for the same)
  const auto blend = c.memo("nape:" + text(from), [&] { return std::make_shared<Blend>(c, from); });
  return {
    .place = [=](Vec3& p, double theta, double tt, const NapeBare& bare) { blend->place(p, theta, tt, bare); },
    .skin = [=](Skin& s, const Vec3& p) { blend->skin(s, p); },
    .light = [=](Vec3& n, const Vec3& p) { return blend->light(n, p); },
  };
}

Fn<double(double, double)> napeSkin(Ctx& c) {
  return c.memo("nape:out", [&]() -> Fn<double(double, double)> {
    static constexpr int COLS = 40, ROWS = 24;
    /** The skin from the left side round the back to the right; the last rows go in under the skin of the head and are left out. A place is worked out when it is first asked for: hair asks for few of them. */
    struct Skins {
      const Tube& torso;
      double from;
      Nape nape;
      struct Place { double y, r; };
      std::array<std::array<Opt<Place>, ROWS>, COLS + 1> places{};
      Doubles A;

      Vec3 point(int j, int i) const {
        const double th = 0.35 - (double(j) / COLS) * (PI + 0.7);
        Vec3 p;
        nape.place(p, th, lerp(from, 1, (LAST * i) / (ROWS - 1)), [&](Vec3& p, double th, double tt) {
          p = torso.pos(min(1.0, tt), th);
          p.y += max(0.0, tt - 1) * torso.length;
        });
        return p;
      }
      const Place& at(int j, int i) {
        Opt<Place>& is = places[j][i];
        if (!is) { const Vec3 p = point(j, i); is = Place{p.y, hyp(p.x, p.z - CZ)}; }
        return *is;
      }
      double column(int j, double y) {
        if (y > at(j, ROWS - 1).y) return 0;
        int i = ROWS - 2;
        while (i > 0 && at(j, i).y > y) i--;
        const Place &a = at(j, i), &b = at(j, i + 1);
        return lerp(a.r, b.r, clamp((y - a.y) / max(1e-6, b.y - a.y), 0, 1));
      }
      double out(double y, double az) {
        if (A.empty()) for (int j = 0; j <= COLS; j++) {
          const Vec3 p = point(j, ROWS >> 1);
          places[j][ROWS >> 1] = Place{p.y, hyp(p.x, p.z - CZ)};
          A.push_back(-atan2(p.z - CZ, p.x));
          if (j && A[j] < A[j - 1]) A[j] += PI * 2;
        }
        double a = -az;
        if (a < A[0] - 1) a += PI * 2;
        if (a < A[0] || a > A[COLS]) return 0;
        int j = 0;
        while (j < COLS - 1 && A[j + 1] < a) j++;
        const double k = (a - A[j]) / max(1e-6, A[j + 1] - A[j]), u = column(j, y), v = column(j + 1, y);
        return u && v ? lerp(u, v, k) : max(u, v) ? lerp(u, v, k) : max(u, v);
      }
    };
    const Tube& torso = c.t.torso;
    const double from = torso.m("neckTop", -0.055);
    const auto skins = std::make_shared<Skins>(Skins{torso, from, napeBlend(c, from)});
    return [=](double y, double az) { return skins->out(y, az); };
  });
}

}  // namespace fx::body
