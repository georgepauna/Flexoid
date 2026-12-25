#include "gait.h"
#include <mutex>
#include "../core/math.h"

namespace fx::anim {
namespace {

/** Seconds within which a time is a mark's own: fixed steps add up a hair short, and a file keeps its times in 32 bits. */
constexpr double NEAR_BY = 1e-6;

const Vec3 X(1, 0, 0), Y(0, 1, 0), Z(0, 0, 1);

double ease(double k) { return k * k * (3 - 2 * k); }
double hermite(double t, double t0, double v0, double m0, double t1, double v1, double m1) {
  const double h = t1 - t0, k = (t - t0) / h, k2 = k * k, k3 = k2 * k;
  return (2 * k3 - 3 * k2 + 1) * v0 + (k3 - 2 * k2 + k) * h * m0 + (-2 * k3 + 3 * k2) * v1 + (k3 - k2) * h * m1;
}
Quat lean(const Vec3& axis, double angle) { return Quat().setFromAxisAngle(axis, angle); }

}  // namespace

double whirlTurn(const ClipWhirl& w, double t) {
  const auto [v0, v1, T] = w.turns;
  const auto gone = [&, v0 = v0, v1 = v1, T = T](double at) {
    const double s = max(0, at - w.from), u = min(s, T);
    return v0 * u + ((v1 - v0) * u * u) / (2 * T) + v1 * (s - u);
  };
  return (gone(t) - gone(w.to)) * 2 * PI + (w.leaves * PI) / 180;
}

Whirled whirlAt(const ClipWhirl& w, double t) {
  const double much = t < w.from || t > w.to ? 0 : min((t - w.from) / 0.45, 1), a = whirlTurn(w, t), low = 0.16 + 0.9 * pow(1 - much, 2), level = cos(low);
  return {w.round == "over" ? V3{-cos(a) * level, -sin(low), sin(a) * level} : V3{-0.12, -cos(a), sin(a)}, much};
}

List<ClipMark> marksPassed(const List<ClipMark>& marks, double from, double to) {
  if (marks.empty() || from == to) return {};
  const double lo = from > 0 ? from + NEAR_BY : -1;
  List<ClipMark> out;
  if (to > from) {
    for (const ClipMark& m : marks) if (m.t > lo && m.t <= to + NEAR_BY) out.push_back(m);
    return out;
  }
  // round the loop; one that lands on 0 exactly leaves the start's marks to the step that begins there
  for (const ClipMark& m : marks) if (m.t > lo) out.push_back(m);
  if (to > 0) for (const ClipMark& m : marks) if (m.t <= to + NEAR_BY) out.push_back(m);
  return out;
}

Fn<double(double)> stride(double stance, double front, double back, const List<V2>& swing) {
  const double v = -(front + back) / stance;
  List<V3> keys;
  keys.push_back({stance, -back, v});
  for (const V2& k : swing) keys.push_back({k[0], k[1], 0});
  keys.push_back({1, front, v});
  for (size_t i = 1; i + 1 < keys.size(); i++) keys[i][2] = (keys[i + 1][1] - keys[i - 1][1]) / (keys[i + 1][0] - keys[i - 1][0]);
  return [=](double u) -> double {
    u -= floor(u);
    if (u < stance) return front + v * u;
    size_t i = 0;
    while (i + 2 < keys.size() && u >= keys[i + 1][0]) i++;
    const auto [t0, v0, m0] = keys[i];
    const auto [t1, v1, m1] = keys[i + 1];
    return hermite(u, t0, v0, m0, t1, v1, m1);
  };
}

Fn<double(double)> strideThrown(double stance, double front, double back, double carry, double reach, double open) {
  const double v = -(front + back) / stance, T = 1 - stance, W = v * T, D = front + back;
  // going at the ground's speed and easing off it over `over`: how far that takes it
  const auto coast = [](double k, double over) -> double {
    if (over <= 0) return 0;
    const double x = min(k / over, 1);
    return over * (x - x * x * x + (x * x * x * x) / 2);
  };
  const double thrown = D - W * (carry + reach) / 2;
  return [=](double u) -> double {
    u -= floor(u);
    if (u < stance) return front + v * u;
    const double k = (u - stance) / T, sn = sin(PI * k);
    const double w = k - open * sin(2 * PI * k) * sn * sn;
    return -back + W * (coast(k, carry) - coast(1 - k, reach) + reach / 2) + thrown * w * w * w * (10 - 15 * w + 6 * w * w);
  };
}

double limbs(const Pose& p) {
  double up = 0;
  for (const Hand side : {L, R}) {
    const double s = side == L ? 1 : -1;
    const FootPose& foot = side == L ? p.footL : p.footR;
    // (the leg by where its ankle is from its hip, the knee ahead of that line; the arm by its own turns, from the shoulder)
    const double a = foot.pitch * (PI / 180), free = foot.free, z0 = foot.pitch >= 0 ? 0.15 : -0.082, y0 = foot.pitch >= 0 ? 0.023 : 0;
    const double dy = foot.y + (1 - free) * (y0 + (0.091 - y0) * cos(a) + z0 * sin(a) - 0.091) - 1 - p.hipsOffset.y, dz = foot.z + (1 - free) * (z0 + (0.091 - y0) * sin(a) - z0 * cos(a)) - p.hipsOffset.z;
    const double far = min(sqrt(dy * dy + dz * dz), 0.9995), ky = -0.512 * cos(acos(min(1, (0.0242 + far * far) / (1.024 * far))) + atan2(dz, -dy));
    up += 0.043 * ky + 0.0465 * (ky + (dy - ky) * 0.43) + 0.0145 * dy;
    const Quat q = p.q[Hips].clone().multiply(p.q[Spine]).multiply(p.q[Chest]).multiply(p.q[sided(side, LeftShoulder)]).multiply(p.q[sided(side, LeftUpperArm)]);
    const double upper = Vec3(s * 0.306, 0, 0).applyQuaternion(q).y, fore = Vec3(s * 0.283, 0, 0).applyQuaternion(q.clone().multiply(p.q[sided(side, LeftLowerArm)])).y;
    up += 0.0123 * upper + 0.016 * (upper + 0.43 * fore) + 0.006 * (upper + fore);
  }
  return up;
}

namespace {

/** What the legs and the arms take up of a leap's flight (see `leapFrom`): by how much the hips go down, and how much the speed at its two ends is less for it. */
struct Sunk {
  List<double> over;
  double off = 0, h = 0;
  V2 dip{};
  double operator()(double t) const {
    const int N = static_cast<int>(over.size()) - 1;
    const double x = min(max((t - off) / h, 0), N - 1e-6), i = floor(x);
    const size_t k = static_cast<size_t>(i);
    return over[k] + (over[k + 1] - over[k]) * (x - i);
  }
};

struct Leap {
  Leaping o;
  double stride, off, land, T, G, v0, v1, t0, bottom, m;

  explicit Leap(const Leaping& given) : o(given) {
    stride = o.stride, off = o.off * stride, land = off + o.air, T = land + 0.5 * stride;
    G = 9.81 / 0.88;
    // it comes down higher than it left, on a leg that reaches for the ground: the speed it left with and the speed it lands with
    v0 = o.high / o.air + 0.5 * G * o.air, v1 = o.high / o.air - 0.5 * G * o.air;
    // the push begins where the gait's hips are lowest over the foot
    t0 = max(0, off - o.load), bottom = land + 0.5 * min(o.down, 0.5) * stride;
    // the gait hangs at one moment of its stride while the body is up; no quicker at the ends of that than it was going
    m = min(1 / stride, (3 * (0.5 - o.off)) / o.air);
  }

  /** The gait's own hips, asked of it at any moment of its stride. */
  double own(const Pose& p, double u) const {
    Pose probe;
    probe.manner = p.manner;
    probe.size = p.size;
    o.gait(probe, u * stride, u - floor(u));
    return probe.hipsOffset.y;
  }
  /** [height, speed] */
  V2 going(const Pose& p, double u) const { return {own(p, u), (own(p, u + 0.004) - own(p, u - 0.004)) / (0.008 * stride)}; }

  static double ramp(double t, double a, double b) { return ease(min(1, max(0, (t - a) / (b - a)))); }
  /** A tall one: the arms are on their way up before the foot has left, and down again before the other lands. */
  void reached(Pose& p, double t, double y) const {
    const double tall = o.tall;
    const double arms = tall * ramp(t, off - 0.12, off + 0.12) * (1 - ramp(t, land - 0.2, land + 0.12)), s = (t - off) / o.air;
    // (thrown up past the head, the one across from the driven knee the higher; they float out as it hangs)
    const double wide = ramp(t, off, land);
    Pose up;
    up.arm(L, {.raise = -70 + 16 * wide, .swing = 128 - 30 * wide, .twist = 0, .elbow = 52 - 16 * wide, .shrug = 12});
    up.arm(R, {.raise = -66 + 18 * wide, .swing = 104 - 36 * wide, .twist = 0, .elbow = 66 - 18 * wide, .shrug = 9});
    for (const Hand side : {L, R}) for (const Bone b : {LeftShoulder, LeftUpperArm, LeftLowerArm, LeftHand}) p.q[sided(side, b)].slerp(up.q[sided(side, b)], 0.85 * arms);
    if (s <= 0 || s >= 1) return;
    // the legs: drawn up under the body as it rises, let down for the ground from its top
    const auto leg = [&](FootPose& foot, double w, double thigh, double knee, double point) {
      const double a = thigh * DEG, b = (knee - thigh) * DEG, pitch = knee - thigh + point;
      foot.z += (0.512 * sin(a) - 0.488 * sin(b) - foot.z) * w;
      foot.y += (y + 1 - 0.512 * cos(a) - 0.488 * cos(b) - foot.y) * w;
      foot.pitch += (pitch - foot.pitch) * w;
      foot.free = max(foot.free, w);
    };
    const double lead = tall * ramp(s, 0, 0.36) * (1 - ramp(s, 0.5, 0.96)), trail = tall * ramp(s, 0.04, 0.5) * (1 - ramp(s, 0.72, 1.15));
    leg(p.footR, 0.92 * lead, 88, 96, 14);
    leg(p.footL, 0.9 * trail, 12, 98, 22);
    p.q[Hips].multiply(lean(X, -6 * lead * DEG));
    p.q[Chest].multiply(lean(X, (-6 * ramp(s, 0, 0.3) * (1 - ramp(s, 0.3, 0.6)) + 8 * lead) * tall * DEG));
  }

  void shape(Pose& p, double t, const Sunk* sunk) const {
    const V2 dip = sunk ? sunk->dip : V2{0, 0};
    const double thrown = o.thrown, tall = o.tall;
    const double u = t < off ? t / stride : t < land ? hermite(t, off, o.off, m, land, 0.5, m) : 0.5 + (t - land) / stride;
    o.gait(p, t, u >= 1 ? 0 : u);
    const double k = ease(min(1, max(0, (t - off) / 0.1))) * (1 - ease(min(1, max(0, (t - land + 0.1) / 0.1))));
    // the hips: the gait's own to the push, thrown, a flight, a landing that gives, and the gait's again
    const double had = p.hipsOffset.y;
    double y = had;
    if (t > t0) {
      const double up = own(p, o.off), down = own(p, 0.5), top = down + o.high;
      if (t < off) {
        const V2 at = going(p, t0 / stride);
        y = hermite(t, t0, at[0], at[1], off, up, v0 - dip[0]);
      } else if (t < land) y = up + (top - up) * ((t - off) / o.air) + 0.5 * G * (t - off) * (land - t) - (sunk ? (*sunk)(t) : 0);
      else if (t < bottom) y = hermite(t, land, top, v1 - dip[1], bottom, down - o.give, 0);
      else {
        // (a deep landing is not risen out of in the one step: what is left of it goes over the rest of the clip)
        const double k = (t - bottom) / (T - bottom), at = 0.5 + (bottom - land) / stride;
        const auto [low, rate] = going(p, at);
        y = had + (down - o.give - low) * (1 - k * k * k * (10 - 15 * k + 6 * k * k)) - rate * (t - bottom) * pow(1 - k, 3);
      }
    }
    p.hipsOffset.y = y;
    const double fly = t > off && t < land ? y - had : 0;
    // the feet go up with the body, the one that pushed off trailing, the one that will land drawn up under it and let down again
    p.footL.y += fly + 0.05 * k;
    p.footR.y += fly * (1 - 0.12 * k) + 0.07 * k;
    // in the air the back comes up and the arms go out from the body
    p.q[Spine].multiply(lean(X, -5 * k * DEG));
    p.q[LeftShoulder].multiply(lean(Z, 10 * k * DEG));
    p.q[RightShoulder].multiply(lean(Z, -10 * k * DEG));
    if (tall > 0) reached(p, t, y);
    if (thrown <= 0 || t <= off || t >= land) return;
    // a leap's own shape, from the push to where the foot is let down again: it is thrown open, hangs, and gathers
    const double s = (t - off) / o.air, w = thrown * ease(min(1, s / 0.34)) * (1 - ease(min(1, max(0, (s - 0.62) / 0.38))));
    // the leg that will land reaches out ahead, knee up and toes up; the one that pushed off trails long, its toes pointed
    p.footR.z += 0.36 * w;
    p.footR.y += 0.155 * w;
    p.footR.pitch -= 18 * w;
    p.footL.z -= 0.03 * w;
    p.footL.y += 0.155 * w;
    p.footL.pitch += 18 * w;
    // the body comes up out of the gait's lean, the eyes stay on where it will come down
    p.q[Hips].multiply(lean(X, -7 * w * DEG));
    p.q[Chest].multiply(lean(X, -8 * w * DEG));
    p.q[Head].multiply(lean(X, 9 * w * DEG));
    // and the arms are thrown wide and open, the hands with them
    p.q[LeftUpperArm].premultiply(lean(Z, 32 * w * DEG));
    p.q[RightUpperArm].premultiply(lean(Z, -32 * w * DEG));
    p.q[LeftLowerArm].multiply(lean(Y, 22 * w * DEG));
    p.q[RightLowerArm].multiply(lean(Y, -22 * w * DEG));
    p.curl.L += (0.12 - p.curl.L) * w;
    p.curl.R += (0.12 - p.curl.R) * w;
  }

  Sunk measured(const Pose& p) const {
    Pose q;
    q.manner = p.manner;
    q.size = p.size;
    const auto at = [&](double t) { q.reset(); shape(q, t, nullptr); return limbs(q); };
    const int N = 24;
    const double h = o.air / N;
    List<double> w, over;
    for (int i = 0; i <= N; i++) w.push_back(at(off + i * h + (i != 0 ? (i == N ? -1e-6 : 0) : 1e-6)));
    for (int i = 0; i <= N; i++) over.push_back(w[i] - w[0] - ((w[N] - w[0]) * i) / N);
    const V2 dip{(over[2] - over[0]) / (2 * h), (over[N] - over[N - 2]) / (2 * h)};
    return {std::move(over), off, h, dip};
  }
};

}  // namespace

Leapt leapFrom(const Leaping& o) {
  const Leap leap(o);
  // it is the body's weight that flies as a thrown thing does, not its hips: what the legs and the arms take up of it
  // takes them down. Measured on the leap's own poses, for each manner of body
  struct Made { std::mutex lock; std::map<V3, std::shared_ptr<const Sunk>> by; };
  const auto made = std::make_shared<Made>();
  const PoseFn fn = [leap, made](Pose& p, double t) {
    const V3 key{p.manner.old, p.manner.heavy, p.manner.young};
    std::shared_ptr<const Sunk> m;
    {
      const std::lock_guard held(made->lock);
      if (const auto found = made->by.find(key); found != made->by.end()) m = found->second;
    }
    if (!m) {
      m = std::make_shared<const Sunk>(leap.measured(p));
      const std::lock_guard held(made->lock);
      made->by[key] = m;
    }
    leap.shape(p, t, m.get());
  };
  return {fn, leap.T, leap.off, leap.land};
}

}  // namespace fx::anim
