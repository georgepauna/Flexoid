#include "hang.h"
#include "../core/math.h"

namespace fx::anim {
namespace {

constexpr double FALL = 9.81;

/** The fastest anything turns on what it hangs from, radians a second: in a somersault a weight is thrown round, not from one side to the other. */
constexpr double QUICK = 26;
/** What is closer than this to how it hung a round ago has come round with its loop: the cosine of half of 12 degrees. */
const double ROUND = cos(6 * DEG);

constexpr int HUNG = static_cast<int>(std::size(HANG_BONES));
/** Where a bone stands in `HANG_BONES`. */
int hungAt(Bone b) {
  for (int i = 0; i < HUNG; i++) if (HANG_BONES[i] == b) return i;
  return -1;
}

}  // namespace

struct Swing::Weight {
  bool still = false;
  Bone bone;
  Bone on;
  /** The bone above it, where it hangs on another of these. */
  int over;
  /** Its joint from that of the part it is on (or of the bone above it), and the way it hangs at rest; metres. */
  Vec3 from;
  Vec3 rest;
  /** How long the string is, how fast a swing dies away (1/s), how much of the air's speed it takes on (1/s), and how far off its rest it may ever be. */
  double length;
  /** What hair has of a stiffness of its own, towards its rest: 1/s². */
  double stiff;
  double damp;
  /** What a loop takes out of its swing besides (1/s), where it would not come round (`Swing::calm`). */
  double slow = 0;
  double air;
  double most;
  /** Which way is off the body, and how much of the string has to lie that way: a wall it does not go behind. */
  Vec3 off;
  double least;
  /** Lies on the chest or the back (`outline`), with that much room at rest; the other end of the trunk counts as well for what is long. */
  struct Lies { double side, room; };
  Opt<Lies> lies;
  /** Is pushed out by the thighs, with that much room at rest. */
  Opt<V2> lap;
  /** Lies before one thigh and stays before it: which, the way off that thigh there, and how far its middle is from the thigh's at least. */
  struct Before { int leg; Vec3 n; double r; };
  Opt<Before> before;
};

/** How far the trunk stands out in front (1) or behind (-1), by height and distance from its middle, reference metres: a table made once a body. */
struct Swing::Outline {
  static constexpr int NX = 6, NY = 40;
  static constexpr double DX = 0.03;
  double y0, DY;
  std::array<std::array<float, NX * NY>, 2> table{};

  explicit Outline(const Rig& rig) {
    const Tube& t = rig.tubes.torso;
    y0 = rig.dims.hipY - 0.06, DY = (rig.dims.neckY - y0) / (NY - 1);
    Bust* bust = rig.bust.get();
    const double span = bust ? bust->span : 0;
    if (bust) bust->span = 0.3;
    for (const double side : {1.0, -1.0}) {
      auto& z = table[side > 0 ? 0 : 1];
      for (int j = 0; j < NY; j++) {
        // (points of the ring from the middle out to the side, and the depth between them at even steps)
        int k = 0;
        double px = 0, pz = 0;
        for (int i = 0; i <= 18 && k < NX; i++) {
          const Vec3 p = t.pos(t.tOf(y0 + j * DY), side * (PI / 2) - side * (i / 18.0) * (PI / 2));
          const double pzz = side * p.z;
          while (k < NX && (p.x >= k * DX - 1e-6 || i == 18)) z[j * NX + k] = static_cast<float>(p.x > px + 1e-6 ? lerp(pz, pzz, clamp((k * DX - px) / (p.x - px), 0, 1)) : pzz), k++;
          px = p.x, pz = pzz;
        }
      }
    }
    if (bust) bust->span = span;
  }

  double operator()(double side, double x, double y) const {
    const auto& z = table[side > 0 ? 0 : 1];
    const double f = clamp(abs(x) / DX, 0, NX - 1.001), g = (y - y0) / DY;
    if (g < 0 || g > NY - 1) return -1;
    const int i = static_cast<int>(floor(f)), j = min(NY - 2, static_cast<int>(floor(g)));
    const double u = f - i, w = g - j;
    return lerp(lerp(z[j * NX + i], z[j * NX + i + 1], u), lerp(z[(j + 1) * NX + i], z[(j + 1) * NX + i + 1], u), w);
  }
};

Swing::Swing(const Swing&) = default;
Swing& Swing::operator=(const Swing&) = default;
Swing::~Swing() = default;
Swing::Swing(const Rig& rig) : line(std::make_shared<const Outline>(rig)), K(rig.K) {
  const auto& J = rig.joints;
  const Dims& D = rig.dims;
  const Outline& line = *this->line;
  spots = {J[Chest], J[Head], J[Hips]};
  legR = rig.tubes.legL.ring(rig.tubes.legL.tOf(0.12)).r[2] + 0.012;
  struct How { double damp, air, most; Vec3 off; double stiff = 0; Opt<double> least{}; Opt<double> lies{}; bool lap = false; Opt<int> before{}; };
  const auto add = [&](Bone bone, Bone on, int over, const Vec3& to, const How& o) {
    const Vec3 root = over < 0 ? J[on] : J[weights[over].bone];
    Vec3 rest = to.clone().sub(J[bone]);
    const double length = rest.length();
    rest.divideScalar(length);
    Weight w{.bone = bone, .on = on, .over = over, .from = J[bone].clone().sub(root).multiplyScalar(K), .rest = rest, .length = length * K, .stiff = o.stiff, .damp = o.damp, .air = o.air, .most = cos(o.most * DEG), .off = o.off, .least = o.least ? *o.least : rest.dot(o.off) - 1e-4};
    if (o.lies) w.lies = Weight::Lies{*o.lies, *o.lies * to.z - line(*o.lies, to.x, to.y)};
    if (o.lap) {
      const auto gap = [&](double s) { return hypot(to.x - s * D.hipX, to.z) - legR; };
      w.lap = V2{min(0, gap(1)), min(0, gap(-1))};
    }
    if (o.before) {
      Vec3 n(to.x - (*o.before ? -1 : 1) * D.hipX, 0, to.z);
      const double r = n.length();
      n.divideScalar(r);
      w.before = Weight::Before{*o.before, n, (min(r, legR + 0.01) - 0.014) * K};
    }
    weights.push_back(w);
    p.emplace_back();
    v.emplace_back();
    touch.push_back(false);
  };
  const Vec3 Z(0, 0, 1), N(0, 0, -1);
  const double chest = D.shoulderY - 0.12;
  add(Pendant, Chest, -1, Vec3(0, chest, line(1, 0, chest) + 0.014), {.damp = 1.6, .air = 0.05, .most = 95, .off = Z});
  const double low = J[PendantTip].y - 0.2;
  add(PendantTip, Chest, 0, Vec3(0, low, max(J[PendantTip].z, line(1, 0, low) + 0.012)), {.damp = 2, .air = 0.7, .most = 100, .off = Z, .least = -0.5, .lies = 1});
  add(BeltFront, Hips, -1, J[BeltFront].clone().add(Vec3(0, -0.12, 0)), {.damp = 3.2, .air = 0.05, .most = 82, .off = Z, .lap = true});
  for (const Hand s : {L, R}) {
    const Bone belt = sided(s, LeftBelt);
    const Vec3 j = J[belt];
    add(belt, Hips, -1, j.clone().add(Vec3(0, -0.12, 0)), {.damp = 3.2, .air = 0.05, .most = 82, .off = Vec3(j.x, 0, j.z).normalize(), .before = s == L ? 0 : 1});
  }
  for (const Hand s : {L, R}) {
    const Bone ring = sided(s, LeftEarring);
    add(ring, Head, -1, J[ring].clone().add(Vec3(0, -0.026, 0)), {.damp = 6, .air = 0.05, .most = 80, .off = Vec3(s == L ? 1 : -1, 0, 0), .least = -0.12});
  }
  add(Tail, Head, -1, J[TailTip], {.damp = 2.6, .air = 1.6, .most = 100, .off = N, .stiff = 6, .lies = -1});
  add(TailTip, Head, static_cast<int>(weights.size()) - 1, J[TailTip].clone().add(Vec3(0, -0.14, 0)), {.damp = 3, .air = 2.2, .most = 110, .off = N, .stiff = 6, .least = -0.6, .lies = -1});
  for (const Hand side : {L, R}) {
    const Bone tail = sided(side, LeftTail);
    const double s = side == L ? 1 : -1;
    add(tail, Head, -1, J[tail].clone().add(Vec3(s * 0.012, -0.12, -0.01)), {.damp = 3, .air = 1.4, .most = 92, .off = Vec3(s, 0, 0), .stiff = 6});
  }
}

void Swing::reset(const Stand& s) {
  for (size_t i = 0; i < weights.size(); i++) {
    Weight& w = weights[i];
    const Hung on = root(static_cast<int>(i), s);
    p[i] = on.at.clone().addScaledVector(w.rest.clone().applyQuaternion(on.q), w.length);
    v[i].set(0, 0, 0);
    w.slow = 0;
    q[hungAt(w.bone)].identity();
  }
}
bool Swing::calm(const std::array<Quat, std::size(HANG_BONES)>& was) {
  bool any = false;
  for (Weight& w : weights) {
    const int i = hungAt(w.bone);
    if (abs(q[i].dot(was[i])) >= ROUND) continue;
    w.slow = w.slow ? w.slow * 2 : 6;
    any = true;
  }
  return any;
}
void Swing::only(const List<Bone>* names) {
  List<Bone> want;
  if (names) want = *names;
  if (includes(want, PendantTip)) want.push_back(Pendant);
  if (includes(want, TailTip)) want.push_back(Tail);
  for (Weight& w : weights) w.still = names && !includes(want, w.bone);
}
void Swing::shift(const Vec3& by) {
  for (Vec3& at : p) at.add(by);
}

/** Where the `i`th hangs from, and how what it hangs on is turned. */
Swing::Hung Swing::root(int i, const Stand& s) const {
  const Weight& w = weights[i];
  if (w.over < 0) {
    const Quat& qw = s.q[w.on];
    return {w.from.clone().applyQuaternion(qw).add(s.at[w.on]), qw};
  }
  Hung on = root(w.over, s);
  on.q.multiply(q[hungAt(weights[w.over].bone)]);
  on.at.add(w.from.clone().applyQuaternion(on.q));
  return on;
}

void Swing::step(double h, const Stand& s, const Vec3& air, const Fn<double(double, double, double)>& floor) {
  for (size_t i = 0; i < weights.size(); i++) {
    const Weight& w = weights[i];
    Vec3 &p = this->p[i], &vel = this->v[i];
    if (w.still) continue;
    const auto [at, qw] = root(static_cast<int>(i), s);
    const Vec3 was = p;
    // the air holds it, its string's own stiffness and what it rubs on take the swing out of it
    const double k = exp(-(w.damp + w.slow + (touch[i] ? 14 : 0)) * h), u = w.air * h;
    vel.multiplyScalar(k).addScaledVector(air, u);
    vel.y -= FALL * h;
    if (w.stiff != 0) vel.addScaledVector(w.rest.clone().applyQuaternion(qw).multiplyScalar(w.length).add(at).sub(p), w.stiff * h);
    p.addScaledVector(vel, h);
    Vec3 d = p.clone().sub(at).normalize();
    touch[i] = keep(w, s, floor, at, qw, d);
    p.copy(at).addScaledVector(d, w.length);
    vel.copy(p).sub(was).divideScalar(h);
    // (how it is turned from its rest: the least turn that lays the one along the other)
    d.applyQuaternion(qw.clone().invert());
    q[hungAt(w.bone)].rotateTowards(Quat().setFromUnitVectors(w.rest, d), QUICK * h);
  }
}

/** `d` no further off its rest than it goes. */
void Swing::within(const Weight& w, Vec3& d, const Quat& qw, const Quat& qi) {
  d.applyQuaternion(qi);
  const double c = d.dot(w.rest);
  if (c < w.most) {
    const Vec3 v = d.clone().addScaledVector(w.rest, -c);
    const double l = v.length();
    if (l > 1e-6) d.copy(w.rest).multiplyScalar(w.most).addScaledVector(v, sqrt(1 - w.most * w.most) / l);
    else d.copy(w.rest);
  }
  d.applyQuaternion(qw);
}

/** Keeps `d`, the way a string goes from `at`, off the body and the ground; tells whether it touches. */
bool Swing::keep(const Weight& w, const Stand& s, const Fn<double(double, double, double)>& floor, const Vec3& at, const Quat& qw, Vec3& d) const {
  bool hit = false;
  const Quat qi = qw.clone().invert();
  for (int n = 0; n < 4; n++) {
    bool more = false;
    // in the frame of what it hangs on: not behind its wall, and not further than it goes
    within(w, d, qw, qi);
    const Vec3 a = w.off.clone().applyQuaternion(s.q[w.on]);
    const double o = d.dot(a);
    if (o < w.least) {
      d.addScaledVector(a, w.least - o).normalize();
      hit = true;
    }
    if (w.lies) {
      // the trunk is one piece from the hips up as far as this goes, and another from the chest down: off the both of them
      for (const Bone on : {Chest, Hips}) {
        if (on == Hips && w.over < 0) break;
        const Quat& qc = s.q[on];
        const Vec3 b = at.clone().addScaledVector(d, w.length).sub(s.at[on]).applyQuaternion(qc.clone().invert()).divideScalar(K).add(spots[on]);
        const double side = w.lies->side, z = (*line)(side, b.x, b.y);
        const double need = z + min(w.lies->room, 0.012) - side * b.z;
        if (z > -1 && need > 0 && abs(b.x) < 0.17) {
          d.multiplyScalar(w.length).addScaledVector(Vec3(0, 0, side).applyQuaternion(qc), need * K).normalize();
          more = hit = true;
        }
      }
    }
    if (w.lap)
      for (int l = 0; l < 2; l++) {
        // the nearest point of the thigh, and out from it
        const Vec3 &hip = s.legs[l * 2], &knee = s.legs[l * 2 + 1];
        const double reach = (legR + (*w.lap)[l]) * K;
        const Vec3 b = knee.clone().sub(hip);
        Vec3 v = at.clone().addScaledVector(d, w.length);
        const double t = clamp(v.clone().sub(hip).dot(b) / b.lengthSq(), 0, 1);
        v.sub(hip.clone().addScaledVector(b, t));
        const double l1 = v.length();
        if (l1 < reach && l1 > 1e-6) {
          d.multiplyScalar(w.length).addScaledVector(v, (reach - l1) / l1).normalize();
          more = hit = true;
        }
      }
    if (w.before) {
      // it goes up with the front of a thigh that is lifted, and ends on top of it
      const Vec3& hip = s.legs[w.before->leg * 2];
      const Quat& q = s.q[Hips];
      const Vec3 b = s.legs[w.before->leg * 2 + 1].clone().sub(hip).normalize();
      const Quat turn = Quat().setFromUnitVectors(Vec3(0, -1, 0).applyQuaternion(q), b);
      const Vec3 a = w.before->n.clone().applyQuaternion(q).applyQuaternion(turn);
      const double need = w.before->r - at.clone().addScaledVector(d, w.length).sub(hip).dot(a);
      if (need > 0) {
        // (along the thigh, from the hip on: not up against the belly)
        const double o1 = d.dot(a), o2 = min(0.62, o1 + need / w.length);
        d.addScaledVector(a, -o1).addScaledVector(b, 0.6).normalize().multiplyScalar(sqrt(1 - o2 * o2)).addScaledVector(a, o2);
        more = hit = true;
      }
    }
    // (of who lies on it, it lies on the ground as well, the way it goes at rest where nothing else says which)
    const double y = at.y + d.y * w.length, g = min(floor(at.x, at.z, at.y) + 0.012 * K, at.y);
    if (y < g - 1e-6) {
      const double dy = (g - at.y) / w.length;
      if (hypot(d.x, d.z) < 0.2) d.add(w.rest.clone().applyQuaternion(qw).setY(0).multiplyScalar(0.3));
      const double r = either(hypot(d.x, d.z), 1), k = sqrt(1 - dy * dy) / r;
      d.set(d.x * k, dy, d.z * k);
      hit = true;
    }
    if (!more) break;
  }
  within(w, d, qw, qi);
  return hit;
}

void swingAll(List<Frame>& frames, const Rig& rig, double dt, bool loop, double speed, double heading, Opt<double> travels) {
  Swing swing(rig);
  const auto& J = rig.joints;
  const double K = rig.K;
  const int n = static_cast<int>(frames.size());
  const int sub = static_cast<int>(max(1, round(dt * RATE)));
  const double h = dt / sub;
  const Vec3 air = Vec3(-sin(heading * DEG), 0, -cos(heading * DEG)).multiplyScalar(speed), still;
  const auto off = [&](Bone to, Bone from) { return J[to].clone().sub(J[from]).multiplyScalar(K); };
  const Vec3 neck = off(Neck, Chest), head = off(Head, Neck), hip[] = {off(LeftUpperLeg, Hips), off(RightUpperLeg, Hips)}, thigh[] = {off(LeftLowerLeg, LeftUpperLeg), off(RightLowerLeg, RightUpperLeg)};
  List<Stand> stands;
  for (const Frame& f : frames) {
    Stand s;
    const Quat& hq = f.q[Hips];
    s.at[Chest] = f.chestP;
    s.q[Chest] = f.chestQ;
    s.at[Hips] = f.hips;
    s.q[Hips] = hq;
    const Quat qc = f.chestQ.clone().multiply(f.q[Neck]);
    s.at[Head] = neck.clone().applyQuaternion(f.chestQ).add(f.chestP).add(head.clone().applyQuaternion(qc));
    s.q[Head] = qc.clone().multiply(f.q[Head]);
    for (const int l : {0, 1}) {
      s.legs[l * 2] = hip[l].clone().applyQuaternion(hq).add(f.hips);
      s.legs[l * 2 + 1] = thigh[l].clone().applyQuaternion(hq.clone().multiply(f.q[l == 0 ? LeftUpperLeg : RightUpperLeg])).add(s.legs[l * 2]);
    }
    stands.push_back(s);
  }
  const Fn<double(double, double, double)> ground = [] { return 0.0; };
  const auto between = [](const Stand& p, const Stand& q, double t) {
    Stand now;
    for (const Bone on : ON) now.at[on].lerpVectors(p.at[on], q.at[on], t), now.q[on].slerpQuaternions(p.q[on], q.q[on], t);
    for (int l = 0; l < 4; l++) now.legs[l].lerpVectors(p.legs[l], q.legs[l], t);
    return now;
  };
  // it hangs still on the body as that begins; a loop goes round until it swings as it did the time before
  swing.reset(stands[0]);
  for (int i = 0; i < 70; i++) swing.step(h * 1.2, stands[0], travels ? still : air, ground);
  const int rounds = loop ? static_cast<int>(max(1, ceil(3 / ((n - 1) * dt)))) : 0;
  const auto keep = [&](Frame& f) { for (int i = 0; i < HUNG; i++) f.q[HANG_BONES[i]] = swing.q[i]; };
  // (some never do: thrown to one side on one round and to the other on the next. Those are held back until they come round)
  for (int tries = 0; tries < 6; tries++) {
    for (int r = 0; r <= rounds; r++) {
      if (r == rounds) keep(frames[0]);
      for (int f = 1; f < n; f++) {
        for (int k = 1; k <= sub; k++) swing.step(h, between(stands[f - 1], stands[f], double(k) / sub), !travels || (f - 1) * dt + k * h <= *travels ? air : still, ground);
        if (r == rounds) keep(frames[f]);
      }
    }
    if (!loop) break;
    std::array<Quat, HUNG> was;
    for (int i = 0; i < HUNG; i++) was[i] = frames[0].q[HANG_BONES[i]];
    if (!swing.calm(was)) break;
  }
  if (loop) for (const Bone b : HANG_BONES) frames[n - 1].q[b] = frames[0].q[b];
}

}  // namespace fx::anim
