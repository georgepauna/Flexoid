#include "limbs.h"

#include <span>

#include "core/math.h"
#include "hold.h"
#include "parts/types.h"

namespace fx {

namespace {

constexpr double DOME = 0.55;

std::string_view cut(std::span<const std::string_view> all, const Str& at) { return std::find(all.begin(), all.end(), at) != all.end() ? std::string_view(at) : all[0]; }

/** The weight a vertex has on the bone its stump is on. */
double limbOn(const Stump& st, const List<int>& si, const Doubles& sw, int v) {
  double w = 0;
  for (int k = 0; k < 4; k++) if (si[v * 4 + k] == st.bone) w += sw[v * 4 + k];
  return w;
}

/**
 * How each hand hangs in `Idle`, as its hand bone sees it (x is out along the arm on either side): the way down,
 * the way to the body, forward, the shoulder joint from the grip point (for an arm of 0.604 to the grip), and the
 * share of the arm's length the grip point is under the shoulder. An aid held by a handle is stiff in the hand, so it
 * is drawn to stand upright with its tip on the floor in that pose; `scripts/dev/aid-frame.ts` prints these.
 */
struct IdleHand { V3 down, in, fwd, shoulder; double drop; };
constexpr IdleHand IDLE_R{{0.826, -0.152, -0.543}, {-0.009, -0.966, 0.258}, {0.564, 0.208, 0.799}, {-0.571, -0.006, 0.158}, 0.972};
constexpr IdleHand IDLE_L{{0.836, -0.369, -0.407}, {-0.238, -0.911, 0.337}, {0.495, 0.185, 0.849}, {-0.582, -0.007, 0.143}, 0.892};

}  // namespace

Opt<Missing> cleanMissing(const Opt<Missing>& m) {
  Missing out;
  if (m && m->leg) out.leg = m->leg, out.legAt = cut(LEG_CUTS, m->legAt);
  if (m && m->hand) out.hand = m->hand, out.handAt = cut(HAND_CUTS, m->handAt);
  if (!out.leg && !out.hand) return {};
  return out;
}

List<Stump> stumpsOf(const Rig& rig, const Opt<Missing>& missing) {
  const Opt<Missing> m = cleanMissing(missing);
  List<Stump> out;
  if (!m) return out;
  const auto make = [&](const char* limb, const Str& at, Side side, const Tube& tube, const Tube& end, double t, const char* bone, const List<Str>& gone, const List<Str>& rest) {
    Stump s;
    const Str S = leftRight(side);
    s.limb = limb, s.at = at, s.side = side, s.sgn = side == Side::L ? 1 : -1;
    s.tube = &tube, s.t = t, s.end = &end;
    const Ring ring = tube.ring(t);
    s.centre = ring.c;
    s.dir = tube.ring(min(1, t + 0.02)).c;
    s.dir.sub(tube.ring(max(0, t - 0.02)).c).normalize();
    s.r = (ring.r[0] + ring.r[1] + ring.r[2] + ring.r[3]) / 4;
    s.bone = boneOf(S + bone);
    for (const Str& n : gone) s.gone[boneOf(S + n)] = s.whole[boneOf(S + n)] = true;
    for (const Str& n : rest) s.whole[boneOf(S + n)] = true;
    s.whole[s.bone] = true;
    s.plane = !(s.limb == "hand" && at == "wrist");
    out.push_back(std::move(s));
  };
  if (m->leg) {
    const bool left = *m->leg == Side::L;
    const Tube &leg = left ? rig.tubes.legL : rig.tubes.legR, &foot = left ? rig.tubes.footL : rig.tubes.footR;
    if (m->legAt == "thigh") make("leg", "thigh", *m->leg, leg, foot, leg.m("knee", -0.14), "UpperLeg", {"LowerLeg", "Foot", "Toes", "Hem", "Fall", "Drape", "Bend", "BendLap"}, {"Lap"});
    else make("leg", "shin", *m->leg, leg, foot, leg.m("calf", 0.035), "LowerLeg", {"Foot", "Toes"}, {"UpperLeg", "Hem", "Fall", "Drape", "Bend", "BendLap", "Lap"});
  }
  if (m->hand) {
    const bool left = *m->hand == Side::L;
    const Tube &arm = left ? rig.tubes.armL : rig.tubes.armR, &end = left ? rig.tubes.handL : rig.tubes.handR;
    make("hand", m->handAt, *m->hand, arm, end, m->handAt == "forearm" ? arm.m("forearm", 0.01) : arm.m("wrist", -0.04), "LowerArm", {"Hand"}, {});
    for (const Finger f : FINGERS) for (const Phalanx p : PHALANGES) out.back().gone[fingerBone(left, f, p)] = out.back().whole[fingerBone(left, f, p)] = true;
  }
  return out;
}

List<parts::Cover> stumpCovers(const List<Stump>& stumps) {
  List<parts::Cover> out;
  for (const Stump& s : stumps) {
    out.push_back({s.tube->name, s.t, 1.01});
    out.push_back({s.end->name, -0.01, 1.01});
  }
  return out;
}

bool stumpCap(Sink& sink, const Stump& st, const LoftOpts& o, int cols, int steps) {
  const Tube& tube = *st.tube;
  const bool closed = !o.theta;
  const double th0 = o.theta ? (*o.theta)[0] : 0;
  const double th1 = o.theta ? (*o.theta)[1] : TAU;
  const int nCols = closed ? cols : cols + 1;
  List<Vec3> ring;
  List<Skin> skins;
  Skin row{};
  Vec3 p, n;
  for (int j = 0; j < nCols; j++) {
    const double theta = th0 + ((th1 - th0) * j) / cols;
    const double a = o.from.isFn() ? o.from(theta) : o.from.orElse(0);
    const double b = o.to.isFn() ? o.to(theta) : o.to.orElse(1);
    if (a > st.t - 1e-4 || b < st.t - 1e-4) return false;
    if (o.tearEnd && b - max(0, o.tearEnd(theta)) < st.t - 1e-4) return false;
    const double k = (st.t - a) / either(b - a, 1e-9);
    tube.surf(st.t, theta, p, n);
    p.addScaledVector(n, o.offset.isFn() ? o.offset(k, theta, st.t) : o.offset.orElse(0));
    if (o.warp) o.warp(p, k, theta, st.t);
    tube.skin(st.t, row);
    if (o.skin) o.skin(row, k, theta, st.t, p);
    ring.push_back(p);
    skins.push_back(row);
  }
  Vec3 c;
  for (const Vec3& q : ring) c.add(q);
  c.multiplyScalar(1.0 / nCols);
  double r = 0;
  for (const Vec3& q : ring) r += q.distanceTo(c);
  r /= nCols;
  Floats P((steps + 1) * nCols * 3), H((steps + 1) * nCols * 3);
  for (int i = 0; i <= steps; i++) {
    const double a = (double(i) / steps) * (PI / 2);
    for (int j = 0; j < nCols; j++) {
      p = ring[j];
      p.sub(c).multiplyScalar(cos(a));
      n = p;
      n.addScaledVector(st.dir, r * (0.25 + sin(a)));
      p.add(c).addScaledVector(st.dir, r * DOME * sin(a));
      const int k = (i * nCols + j) * 3;
      P[k] = float(p.x), P[k + 1] = float(p.y), P[k + 2] = float(p.z);
      H[k] = float(n.x), H[k + 1] = float(n.y), H[k + 2] = float(n.z);
    }
  }
  addGrid(sink, steps + 1, nCols, P, [&](int, int j) -> const Skin& { return skins[j]; }, {.closed = closed, .hint = &H, .flip = o.flip});
  return true;
}

Opt<Trimmed> trimLoft(const List<Stump>& stumps, std::string_view slot, const Tube& tube, const LoftOpts& o) {
  for (const Stump& st : stumps) {
    if (&tube == st.end) return {};
    if (&tube != st.tube) continue;
    // nothing is worn on a foot or a hand that is not there, however far up it reached
    if (slot == (st.limb == "leg" ? "boots" : "gloves")) return {};
    if (!st.plane) continue;
    const double mid = o.theta ? ((*o.theta)[0] + (*o.theta)[1]) / 2 : 1.5 * PI;
    const auto toAt = [to = o.to](double th) { return to.isFn() ? to(th) : to.orElse(1); };
    if ((o.from.isFn() ? o.from(mid) : o.from.orElse(0)) > st.t - 0.012 / abs(tube.length)) return {};
    if (toAt(mid) <= st.t) continue;
    LoftOpts cut = o;
    cut.tearEnd = [torn = o.tearEnd, toAt, t = st.t](double th) { return max(torn ? torn(th) : 0.0, toAt(th) - t); };
    return Trimmed{std::move(cut), &st};
  }
  return Trimmed{o, nullptr};
}

void amputate(const List<Stump>& stumps, std::string_view slot, MeshBuilder& b, const Spared& spared) {
  for (const Stump& st : stumps) {
    const bool all = slot == (st.limb == "leg" ? "boots" : "gloves");
    for (auto& [channel, held] : b.sinks) {
      Sink& sink = *held;
      const auto kept = spared.find(&sink);
      const auto within = [](const List<int>& ranges, int v) {
        for (size_t i = 0; i + 1 < ranges.size(); i += 2) if (v >= ranges[i] && v < ranges[i + 1]) return true;
        return false;
      };
      const auto gone = [&](int v) {
        if (within(sink.loose, v) || (kept != spared.end() && within(kept->second, v))) return false;
        double past = 0, limb = 0;
        for (int k = 0; k < 4; k++) {
          const double w = sink.sw[v * 4 + k];
          const int bone = sink.si[v * 4 + k];
          if (st.gone[bone]) past += w;
          if (st.whole[bone]) limb += w;
        }
        if (all) return limb > 0.5;
        if (past > 0.5) return true;
        if (!st.plane || past + limbOn(st, sink.si, sink.sw, v) <= 0.5) return false;
        const double* p = &sink.pos[v * 3];
        return (p[0] - st.centre.x) * st.dir.x + (p[1] - st.centre.y) * st.dir.y + (p[2] - st.centre.z) * st.dir.z > 0.008;
      };
      List<int> out;
      const List<int>& idx = sink.idx;
      for (size_t i = 0; i < idx.size(); i += 3) if (!(gone(idx[i]) || gone(idx[i + 1]) || gone(idx[i + 2]))) out.insert(out.end(), {idx[i], idx[i + 1], idx[i + 2]});
      sink.idx = std::move(out);
    }
  }
}

Hand aidHand(const Opt<Missing>& missing, const List<Str>& tags, bool mirrored) {
  Hand hand = missing && missing->leg ? (includes(tags, "crutch") ? *missing->leg : other(*missing->leg)) : Hand::R;
  if (missing && missing->hand == hand) hand = other(hand);
  return mirrored ? other(hand) : hand;
}

AidFrame aidFrame(const Rig& rig, Side side, bool staff) {
  const double sgn = side == Side::L ? 1 : -1;
  const Dims& d = rig.dims;
  AidFrame f;
  f.side = side, f.sgn = sgn;
  f.wrist = rig.joints[side == Side::L ? LeftHand : RightHand];
  f.hd = d.handLen / 0.172;
  f.grip = Vec3(f.wrist.x + GRIP_AT[0] * sgn * f.hd, f.wrist.y + GRIP_AT[1] * f.hd, f.wrist.z + GRIP_AT[2] * f.hd);
  const double arm = abs(f.grip.x) - d.shX;
  const IdleHand& idle = side == Side::L ? IDLE_L : IDLE_R;
  const auto v = [&](const V3& a, double k = 1) { return Vec3(a[0] * sgn * k, a[1] * k, a[2] * k); };
  if (staff) {
    // the fist's own axis, out past the thumb, is up; the arm's own way is forward, and the palm faces the body
    f.down = Vec3(0, -1, 0);
    f.down.applyQuaternion(gripFrame(rig, side).quaternion);
    f.fwd = Vec3(sgn, 0, 0);
    f.fwd.addScaledVector(f.down, -sgn * f.down.x).normalize();
    f.inward.crossVectors(f.fwd, f.down);
    if (f.inward.y > 0) f.inward.negate();
    f.front = f.fwd;
    // (a body at ease stands some centimetres under its full height)
    f.reach = d.shoulderY - 0.04 - (STAFF_HOLD.down * arm) / 0.604;
    return f;
  }
  f.down = v(idle.down), f.inward = v(idle.in);
  // the fist closes round the hand's own forward; a handle lies between that and square to the shaft
  f.fwd = Vec3(0, 0, 1);
  f.fwd.addScaledVector(f.down, -0.5 * f.down.z).normalize();
  f.front = v(idle.fwd);
  f.reach = d.shoulderY - arm * idle.drop;
  f.shoulder = f.grip;
  f.shoulder.add(v(idle.shoulder, arm / 0.604));
  return f;
}

Aid aidOf(const Rig& rig, const Opt<Missing>& missing, const List<Str>& tags, bool mirrored) {
  const Hand hand = aidHand(missing, tags, mirrored);
  const bool staff = includes(tags, "staff");
  const AidFrame f = aidFrame(rig, hand, staff);
  Vec3 tip = f.grip;
  tip.addScaledVector(f.down, f.reach).sub(f.wrist);
  return {hand, staff ? Aid::staff : Aid::hang, includes(tags, "crutch") ? hand : other(hand), {tip.x * f.sgn, tip.y, tip.z}, {f.front.x * f.sgn, f.front.y, f.front.z}};
}

}  // namespace fx
