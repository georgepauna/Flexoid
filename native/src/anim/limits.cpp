#include "limits.h"
#include "../core/math.h"

namespace fx::anim {
namespace {

constexpr double DEG = 180 / PI;
const Vec3 AX(1, 0, 0), AY(0, 1, 0);

/** A right-hand bone seen as the left one: the same joint, mirrored, so that one set of signs serves both sides. */
Quat mirrored(const Quat& q) { return {q.x, -q.y, -q.z, q.w}; }

/**
 * A rotation as a turn about `axis` (degrees, `[0]`) after which a swing takes the axis where it goes: the
 * swing as its rotation vector, degrees (`[1..3]`), which has nothing along the axis.
 */
V4 apartAbout(const Quat& q, const Vec3& axis) {
  V4 out;
  const double p = q.x * axis.x + q.y * axis.y + q.z * axis.z;
  Quat t(axis.x * p, axis.y * p, axis.z * p, q.w);
  if (t.lengthSq() < 1e-12) t.identity();
  else t.normalize();
  if (t.w < 0) t.set(-t.x, -t.y, -t.z, -t.w);
  out[0] = 2 * atan2(t.x * axis.x + t.y * axis.y + t.z * axis.z, t.w) * DEG;
  Quat s = q;
  s.multiply(t.clone().invert());
  if (s.w < 0) s.set(-s.x, -s.y, -s.z, -s.w);
  const double n = hyp(s.x, s.y, s.z), k = n < 1e-9 ? 0 : (2 * atan2(n, s.w) * DEG) / n;
  out[1] = s.x * k;
  out[2] = s.y * k;
  out[3] = s.z * k;
  return out;
}
/** And back: the swing of a rotation vector (degrees), then the turn about `axis` under it. */
Quat together(double turn, double sx, double sy, double sz, const Vec3& axis) {
  Quat out;
  const double n = hyp(sx, sy, sz);
  if (n >= 1e-9) out.setFromAxisAngle(Vec3(sx / n, sy / n, sz / n), n / DEG);
  return out.multiply(Quat().setFromAxisAngle(axis, turn / DEG));
}

/**
 * How far the upper arm may be turned about itself, for where it points (`d`, in the left arm's frame: x out to the
 * side, y up, z ahead). Read against the T-pose the turn only means what anatomy means by it while the arm hangs or is
 * held out: lifted overhead or brought across the chest, the same arm has another turn by the way it got there, so
 * the range is opened as it rises or crosses and says nothing overhead.
 */
Range rollRange(const Vec3& d) {
  Range r = rangeOf("shoulder", "roll");
  const double up = min(1.0, max(0.0, (d.y + 0.2) / 0.7)), over = min(1.0, max(0.0, -d.x / 0.5)), open = 100 * max(up * up * (3 - 2 * up), over * over * (3 - 2 * over));
  if (open > 0) r.min = r.min - open, r.max = r.max + open;
  return r;
}

double acos1(double w) { return 2 * acos(min(1.0, abs(w))); }
double asin1(double v) { return asin(min(1.0, max(-1.0, v))) * DEG; }

double held(const Range& range, double v, double soft = SOFT) { return eased(v, range.min, range.max, soft); }
double held(std::string_view joint, std::string_view what, double v, double soft = SOFT) { return held(rangeOf(joint, what), v, soft); }

/** Two bones that share a bend (spine and chest, neck and head) brought into the joint's range; each keeps its share. Gives true if it moved them. */
bool clampPair(Quat& first, Quat& second, std::string_view joint, const std::array<std::string_view, 3>& names) {
  const V4 m = apartAbout(first.clone().multiply(second), AY);
  const double bend = held(joint, names[0], m[1]), side = held(joint, names[1], m[3]), turn = held(joint, names[2], m[0]);
  if (abs(bend - m[1]) + abs(side - m[3]) + abs(turn - m[0]) < 1e-4) return false;
  const Quat whole = together(turn, bend, m[2], side, AY);
  const double a1 = acos1(first.w), a2 = acos1(second.w);
  first.identity().slerp(whole, a1 + a2 < 1e-6 ? 0.5 : a1 / (a1 + a2));
  second.copy(first).invert().multiply(whole);
  return true;
}

}  // namespace

double rollMost(double flex, double knee) { return 65 + 23 * smoothstep(55, 80, flex) * smoothstep(60, 95, knee); }
const Range& rangeOf(std::string_view joint, std::string_view what) {
  for (const Range& r : JOINT_LIMITS) if (r.joint == joint && r.what == what) return r;
  throw Refused("no such joint: " + Str(joint) + " " + Str(what));
}

List<Turn> measure(const BoneTurns& get) {
  List<Turn> out;
  const auto put = [&out](std::string_view joint, std::string_view side, std::string_view what, double value, const Range& range) { out.push_back({Str(side) + Str(joint), Str(what), value, range}); };
  const auto as = [&put](std::string_view joint, std::string_view side, std::string_view what, double value) { put(joint, side, what, value, rangeOf(joint, what)); };
  V4 m = apartAbout(get(Neck).clone().multiply(get(Head)), AY);
  as("neck", "", "nod", m[1]), as("neck", "", "tilt", m[3]), as("neck", "", "turn", m[0]);
  m = apartAbout(get(Spine).clone().multiply(get(Chest)), AY);
  as("spine", "", "bend", m[1]), as("spine", "", "side", m[3]), as("spine", "", "twist", m[0]);
  for (const bool right : {false, true}) {
    const std::string_view side = right ? "right " : "left ";
    const auto bone = [&](Bone left) { return right ? mirrored(get(mirrorBone(left))) : get(left); };
    const Quat collar = bone(LeftShoulder);
    as("collar", side, "shrug", acos1(collar.w) * DEG);
    // the upper arm against the chest: where it points, and how far it is turned about itself
    Quat a = collar;
    a.multiply(bone(LeftUpperArm));
    Vec3 d(1, 0, 0);
    d.applyQuaternion(a);
    as("shoulder", side, "behind", asin1(-d.z));
    as("shoulder", side, "across", asin1(-d.x));
    put("shoulder", side, "roll", apartAbout(a, AX)[0], rollRange(d));
    m = apartAbout(bone(LeftLowerArm), AX);
    const double fore = m[0];
    as("elbow", side, "flex", -m[2]), as("elbow", side, "side", m[3]);
    m = apartAbout(bone(LeftHand), AX);
    as("forearm", side, "turn", fore + m[0]);
    as("wrist", side, "bend", -m[3]), as("wrist", side, "side", -m[2]);
    // the thigh on the pelvis
    m = apartAbout(bone(LeftLowerLeg), AX);
    const double knee = m[0];
    const double kneeSide = hyp(m[2], m[3]);
    a = bone(LeftUpperLeg);
    d.set(0, -1, 0).applyQuaternion(a);
    Range flexRange = rangeOf("hip", "flex");
    if (knee < STRAIGHT) flexRange.max = HIP_STRAIGHT;
    const double flex = atan2(d.z, -d.y) * DEG;
    put("hip", side, "flex", flex, flexRange);
    as("hip", side, "out", asin1(d.x));
    Range roll = rangeOf("hip", "roll");
    roll.max = rollMost(flex, knee);
    put("hip", side, "roll", apartAbout(a, AY)[0], roll);
    as("knee", side, "flex", knee), as("knee", side, "side", kneeSide);
    m = apartAbout(bone(LeftFoot), AY);
    as("ankle", side, "point", m[1]), as("ankle", side, "roll", m[3]), as("ankle", side, "turn", m[0]);
    m = apartAbout(bone(LeftToes), AY);
    as("toes", side, "curl", m[1]);
  }
  return out;
}

List<Strain> strains(const BoneTurns& get, double slack) {
  List<Strain> out;
  for (const Turn& t : measure(get)) {
    const double over = max(t.range.min - t.value, t.value - t.range.max);
    if (over > slack) out.push_back({t, over});
  }
  std::stable_sort(out.begin(), out.end(), [](const Strain& a, const Strain& b) { return b.over < a.over; });
  return out;
}

double eased(double v, double lo, double hi, double soft) {
  const double k = min(soft, (hi - lo) / 2);
  if (k <= 0) return min(max(v, lo), hi);
  if (v > hi - k) return hi - k + k * tanh((v - (hi - k)) / k);
  if (v < lo + k) return lo + k - k * tanh((lo + k - v) / k);
  return v;
}

bool clampSpine(Quat& spine, Quat& chest) { return clampPair(spine, chest, "spine", {"bend", "side", "twist"}); }
bool clampNeck(Quat& neck, Quat& head) { return clampPair(neck, head, "neck", {"nod", "tilt", "turn"}); }

bool clampArm(bool right, Quat& collar, Quat& upper, Quat& lower, Quat& hand) {
  const bool a = clampShoulder(right, collar, upper), b = clampForearm(right, lower, hand);
  return a || b;
}
bool clampShoulder(bool right, Quat& collar, Quat& upper, double soft) {
  bool moved = false;
  Quat c = right ? mirrored(collar) : collar;
  const double shrug = acos1(c.w) * DEG, most = held("collar", "shrug", shrug, soft);
  if (shrug - most > 1e-4) c.slerp(Quat(), 1 - most / shrug), moved = true;
  Quat u = c;
  u.multiply(right ? mirrored(upper) : upper);
  Vec3 d(1, 0, 0);
  d.applyQuaternion(u);
  const double behind = asin1(-d.z), across = asin1(-d.x);
  const double b1 = held("shoulder", "behind", behind, soft), a1 = held("shoulder", "across", across, soft);
  if (behind - b1 > 1e-4 || across - a1 > 1e-4) {
    // where it points, taken to the nearest place it can: what is left of its length goes to the way up or down it had
    const double z = -sin(b1 / DEG), x = -sin(a1 / DEG);
    Vec3 e(across - a1 > 1e-4 ? x : d.x, d.y, behind - b1 > 1e-4 ? z : d.z);
    const double rest = sqrt(max(0.0, 1 - (across - a1 > 1e-4 ? x * x : 0) - (behind - b1 > 1e-4 ? z * z : 0)));
    if (across - a1 > 1e-4 && behind - b1 > 1e-4) e.y = either(sign(d.y), -1) * rest;
    else {
      const double free = across - a1 > 1e-4 ? hyp(d.y, d.z) : hyp(d.x, d.y), k = free < 1e-6 ? 0 : rest / free;
      if (across - a1 > 1e-4) e.y = d.y * k, e.z = d.z * k;
      else e.x = d.x * k, e.y = d.y * k;
    }
    u.premultiply(Quat().setFromUnitVectors(d, e.normalize()));
    moved = true;
  }
  const V4 m = apartAbout(u, AX);
  const double roll = held(rollRange(d.set(1, 0, 0).applyQuaternion(u)), m[0], soft);
  if (abs(roll - m[0]) > 1e-4) u = together(roll, m[1], m[2], m[3], AX), moved = true;
  if (moved) {
    const Quat local = c.clone().invert().multiply(u);
    upper = right ? mirrored(local) : local;
    collar = right ? mirrored(c) : c;
  }
  return moved;
}
bool clampForearm(bool right, Quat& lower, Quat& hand, bool wrist, double soft) {
  bool moved = false;
  const V4 m = apartAbout(right ? mirrored(lower) : lower, AX);
  const double fore = m[0], flex = held("elbow", "flex", -m[2], soft), side = 0;
  const V4 hm = apartAbout(right ? mirrored(hand) : hand, AX);
  // the forearm's turn is shared between the elbow's bone and the wrist's: what is too much is taken off both alike
  const double turn = fore + hm[0], turned = wrist ? held("forearm", "turn", turn, soft) : turn, k = abs(turn) < 1e-6 ? 1 : turned / turn;
  if (abs(flex + m[2]) + abs(side - m[3]) > 1e-4 || abs(k - 1) > 1e-6) {
    const Quat l = together(fore * k, m[1], -flex, side, AX);
    lower = right ? mirrored(l) : l;
    moved = true;
  }
  if (!wrist) return moved;
  const double bend = held("wrist", "bend", -hm[3], soft), aside = held("wrist", "side", -hm[2], soft);
  if (abs(bend + hm[3]) + abs(aside + hm[2]) > 1e-4 || abs(k - 1) > 1e-6) {
    const Quat h = together(hm[0] * k, hm[1], -aside, -bend, AX);
    hand = right ? mirrored(h) : h;
    moved = true;
  }
  return moved;
}

double leastReach(double upper, double lower, double most) { return sqrt(upper * upper + lower * lower - 2 * upper * lower * cos(((180 - most) * PI) / 180)); }

double shoulderOver(const Quat& arm, bool right) {
  const Quat q = right ? mirrored(arm) : arm;
  Vec3 d(1, 0, 0);
  d.applyQuaternion(q);
  const double behind = asin1(-d.z), across = asin1(-d.x);
  const Range range = rollRange(d);
  const double roll = apartAbout(q, AX)[0];
  return max(0, behind - rangeOf("shoulder", "behind").max, across - rangeOf("shoulder", "across").max, roll - range.max, range.min - roll);
}
double shoulderWrung(const Quat& arm, bool right) {
  const Quat q = right ? mirrored(arm) : arm;
  const Range range = rollRange(Vec3(1, 0, 0).applyQuaternion(q));
  const double roll = apartAbout(q, AX)[0];
  return eased(roll, range.min, range.max) - roll;
}
double wristStrain(bool right, const Quat& lower, const Quat& hand) {
  const double fore = apartAbout(right ? mirrored(lower) : lower, AX)[0];
  const V4 m = apartAbout(right ? mirrored(hand) : hand, AX);
  const auto over = [](std::string_view joint, std::string_view what, double v) { const Range& r = rangeOf(joint, what); return max(0, r.min - v, v - r.max); };
  return over("forearm", "turn", fore + m[0]) + over("wrist", "bend", -m[3]) + over("wrist", "side", -m[2]);
}
void forearmTakes(Quat& lower, Quat& hand) {
  const double turn = apartAbout(hand, AX)[0] / DEG;
  if (abs(turn) < 1e-5) return;
  Quat q;
  lower.multiply(q.setFromAxisAngle(AX, turn));
  hand.premultiply(q.invert());
}
bool easeWrist(bool right, Quat& hand) {
  const V4 m = apartAbout(right ? mirrored(hand) : hand, AX);
  const double bend = eased(-m[3], -WRIST_EASY.bend, WRIST_EASY.bend), aside = eased(-m[2], -WRIST_EASY.side, WRIST_EASY.side);
  if (abs(bend + m[3]) + abs(aside + m[2]) < 1e-3) return false;
  const Quat h = together(m[0], m[1], -aside, -bend, AX);
  hand = right ? mirrored(h) : h;
  return true;
}
double forearmTurn(const Quat& lower) { return apartAbout(lower, AX)[0]; }
double hipRoll(const Quat& thigh, bool right) { return apartAbout(right ? mirrored(thigh) : thigh, AY)[0]; }
double hipFlex(const Quat& thigh) {
  const Vec3 d = Vec3(0, -1, 0).applyQuaternion(thigh);
  return atan2(d.z, -d.y) * DEG;
}
double anklePoint(const Quat& foot) { return apartAbout(foot, AY)[1]; }
double ankleTurn(const Quat& foot) { return apartAbout(foot, AY)[0]; }
bool clampFoot(Quat& foot, Quat& toes, bool firm) {
  bool moved = false;
  V4 m = apartAbout(foot, AY);
  const double point = held("ankle", "point", m[1]), roll = held("ankle", "roll", m[3]), turn = firm ? min(max(m[0], -ANKLE_TURN), ANKLE_TURN) : held("ankle", "turn", m[0]);
  if (abs(point - m[1]) + abs(roll - m[3]) + abs(turn - m[0]) > 1e-4) foot = together(turn, point, m[2], roll, AY), moved = true;
  m = apartAbout(toes, AY);
  const double curl = held("toes", "curl", m[1]);
  if (abs(curl - m[1]) > 1e-4) toes = together(m[0], curl, m[2], m[3], AY), moved = true;
  return moved;
}

thread_local Limiting limiting;

}  // namespace fx::anim
