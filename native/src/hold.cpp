#include "hold.h"

#include "anim/limits.h"
#include "anim/pose.h"
#include "core/rig.h"
#include "hands.h"
#include "three/scene.h"
#include "userdata.h"

namespace fx {

using anim::Frame;
using anim::Pose;
using anim::Solver;

UserData& said(Object3D* object) {
  if (!object->userData) object->userData = std::make_shared<UserData>();
  return *object->userData;
}
const UserData& saidBy(const Object3D* object) {
  static const UserData nothing;
  return object->userData ? *object->userData : nothing;
}

List<Bone> fingerBones(Hand hand) {
  List<Bone> out;
  for (const Finger f : FINGERS) for (const Phalanx p : PHALANGES) out.push_back(fingerBone(hand == Hand::L, f, p));
  return out;
}

double handSize(const Rig& rig) { return ((rig.dims.handLen / (0.172 * 1.27)) * rig.K) / 0.9632; }

GripFrame gripFrame(const Rig& rig, Hand hand) {
  const double s = hand == Hand::L ? 1 : -1;
  const double hd = (rig.dims.handLen / 0.172) * rig.K;
  const Mat4 basis = Mat4().makeBasis(Vec3(0, s, 0), Vec3(0, 0, 1), Vec3(s, 0, 0));
  return {
    .position = Vec3(GRIP_AT[0] * s * hd, GRIP_AT[1] * hd, GRIP_AT[2] * hd),
    .quaternion = Quat().setFromRotationMatrix(basis).multiply(Quat().setFromAxisAngle(Vec3(1, 0, 0), GRIP_LEAN * DEG)),
  };
}

FingerTurns closedHand(const Rig& rig, Hand hand, double curl, double thumb) {
  // (the thumb round the other way, over the fingers: a closed hand has what it holds between the two)
  Pose p;
  p.fingers(hand, curl, {}, thumb).hand(hand, smoothstep(0.3, 0.7, curl));
  return fingerTurns(hand, Solver(rig, false).solve(p));
}

PinchedHand pinchedHand(const Rig& rig, Hand hand) {
  Pose p;
  p.fingers(hand, PINCH.curl, PINCH.index, PINCH.thumb);
  const Frame frame = Solver(rig, false).solve(p);
  // the two fingertips, from the hand bone
  const auto tip = [&](Finger finger) {
    BentFinger bent = bentFinger(rig, hand, finger, frame);
    // the last bone is about as long as the one before it, and the pad is short of its end
    return bent.joints[2].add(bent.step.multiplyScalar(0.7).applyQuaternion(bent.turn));
  };
  const GripFrame grip = gripFrame(rig, hand);
  const Vec3 at = tip(Finger::Thumb).add(tip(Finger::Index)).multiplyScalar(0.5 * rig.K).sub(grip.position).applyQuaternion(grip.quaternion.clone().invert());
  return {.fingers = fingerTurns(hand, frame), .at = {toFixed(at.x, 5), toFixed(at.y, 5), toFixed(at.z, 5)}};
}

namespace {

/** How far from the grip point the palm of a closed hand is; what a pad sinks into what it presses on; the steps a fist closes by. */
constexpr struct { double palm = 0.0165, press = 0.8, step = 0.04, thumb = GRIP_THUMB, sunk = 0.25, with = 0.08; } FIST;

/** Where along each of its bones a finger is felt for. */
constexpr double SEGS[] = {0, 0.25, 0.5, 0.75, 1};
constexpr int SEG_COUNT = static_cast<int>(std::size(SEGS));

}  // namespace

Opt<FistGirth> girthIn(Object3D* thing, double hand, double reach) {
  double x0 = INF, x1 = -INF, z0 = INF, z1 = -INF;
  const double slab = 0.02 * hand;
  const auto take = [&](const Vec3& p) {
    if (abs(p.y) > slab + 1e-6 || hyp(p.x, p.z) > reach) return;
    x0 = min(x0, p.x), x1 = max(x1, p.x), z0 = min(z0, p.z), z1 = max(z1, p.z);
  };
  thing->updateWorldMatrix(true, true);
  const Mat4 inv = thing->matrixWorld.clone().invert();
  thing->traverse([&](Object3D* o) {
    const Mesh* m = dynamic_cast<const Mesh*>(o);
    if (!m || !m->visible || !m->geometry) return;
    const Mat4 mw = Mat4().multiplyMatrices(inv, m->matrixWorld);
    const Floats& pos = m->geometry->position;
    const auto& ix = m->geometry->index;
    const int n = ix.empty() ? m->geometry->count() : static_cast<int>(ix.size());
    for (int i = 0; i < n; i += 3) {
      Vec3 v[3];
      for (int k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, ix.empty() ? i + k : static_cast<int>(ix[i + k])).applyMatrix4(mw);
      if (min(v[0].y, v[1].y, v[2].y) > slab || max(v[0].y, v[1].y, v[2].y) < -slab) continue;
      // its corners, and its edges where they cross the slab's two faces and its middle, with what lies between two crossings
      for (const Vec3& p : v) take(p);
      for (const double y : {-slab, 0.0, slab}) {
        Opt<Vec3> had;
        for (int k = 0; k < 3; k++) {
          const Vec3 &p = v[k], &q = v[(k + 1) % 3];
          if (p.y == q.y || (p.y - y) * (q.y - y) > 0) continue;
          const Vec3 at = Vec3().lerpVectors(p, q, (y - p.y) / (q.y - p.y));
          if (!had) had = at;
          else for (int j = 0; j <= 8; j++) take(Vec3().lerpVectors(*had, at, double(j) / 8));
        }
      }
    }
  });
  if (!(x1 > x0 || z1 > z0)) return std::nullopt;
  return FistGirth(toFixed(x0, 4), toFixed(x1, 4), toFixed(z0, 4), toFixed(z1, 4));
}

static Fist closeOn(const Rig& rig, Hand hand, const FistGirth& girth) {
  const double s = hand == Hand::L ? 1 : -1, hd = handSize(rig);
  const GripFrame g = gripFrame(rig, hand);
  const Quat back = g.quaternion.clone().invert();
  // a thing no thicker than the hollow of a fist is in the middle of it, at the grip point; a thicker one lies against the
  // palm, which is on the thing's own left in a left hand and on its right in a right one
  const double palm = FIST.palm * hd, seat = s > 0 ? min(0, palm - girth.x1) : max(0, -palm - girth.x0);
  const double cx = (girth.x0 + girth.x1) / 2 + seat, cz = (girth.z0 + girth.z1) / 2, a = (girth.x1 - girth.x0) / 2, b = (girth.z1 - girth.z0) / 2;
  Solver solver(rig, false);
  // the points of a finger's bones, in the grip's axes from where the thing's origin is
  using Line = std::array<Vec3, 3 * SEG_COUNT>;
  const auto line = [&](const Frame& frame, Finger finger) {
    const BentFinger bent = bentFinger(rig, hand, finger, frame);
    const Vec3 joints[4] = {bent.joints[0], bent.joints[1], bent.joints[2], bent.joints[2].clone().add(bent.step.clone().applyQuaternion(bent.turn))};
    Line out;
    for (int i = 0; i < 3; i++) for (int k = 0; k < SEG_COUNT; k++) out[i * SEG_COUNT + k] = joints[i].clone().lerp(joints[i + 1], SEGS[k]).multiplyScalar(rig.K).sub(g.position).applyQuaternion(back);
    return out;
  };
  const auto shape = [&](double curl, double thumb, double span) {
    Pose p;
    p.fingers(hand, curl, {}, thumb).hand(hand, 1, 0, span);
    return solver.solve(p);
  };
  // (in the thing: nearer its middle than its side and the finger's own thickness, a little less)
  const auto inside = [&](const Vec3& p, double r) { return hyp((p.x - cx) / (a + r * FIST.press), (p.z - cz) / (b + r * FIST.press)) < 1; };
  // closing from open, the first step at which it is in the thing; then to where it touches
  const auto close = [](const auto& hits, double from, double most) {
    double lo = from, hi = most;
    for (double v = from + FIST.step; v < most + 1e-6; v += FIST.step) {
      if (hits(v)) {
        hi = v;
        break;
      }
      lo = v;
    }
    if (hi == most && !hits(most)) return most;
    for (int i = 0; i < 5; i++) {
      const double mid = (lo + hi) / 2;
      (hits(mid) ? hi : lo) = mid;
    }
    return lo;
  };
  // each finger closes until it is on the thing: the one nearest it stops first, as fingers do
  constexpr Finger FOUR[] = {Finger::Index, Finger::Middle, Finger::Ring, Finger::Little};
  V4 curls;
  for (int i = 0; i < 4; i++) {
    const Finger f = FOUR[i];
    const double r = rig.fingers[f].radius * rig.K;
    curls[i] = close([&](double c) {
      const Line on = line(shape(c, 0, 0), f);
      return std::any_of(on.begin(), on.end(), [&](const Vec3& p) { return inside(p, r); });
    }, 0.2, 1);
  }
  // (the forefinger and the little finger close with the two between them: short of going round a handle, the tip of one would stand on the front of it)
  curls[0] = max(curls[0], curls[1] - FIST.with), curls[3] = max(curls[3], curls[2] - FIST.with / 2);
  const double curl = (0 + curls[0] + curls[1] + curls[2] + curls[3]) / 4;
  // the thumb, round from the other side. Over a fist it lies on the fingers, sunk in them as a thumb pressed on a fist is; what stops it is the thing
  const double rt = rig.fingers[Finger::Thumb].radius * rig.K * FIST.sunk;
  const auto thumbHits = [&](double span, double t) {
    const Line on = line(shape(curl, t, span), Finger::Thumb);
    return std::any_of(on.begin() + SEG_COUNT, on.end(), [&](const Vec3& p) { return inside(p, rt); });
  };
  // the most it curls and is not in it (closing, it would go through the handle on its way round), stood out from the palm where no curl is free of it
  double span = 0, thumb = -1;
  for (; thumb < 0 && span <= 1; span += 0.25) for (double t = FIST.thumb; t >= -1e-6 && thumb < 0; t -= FIST.step) if (!thumbHits(span, t)) thumb = max(t, 0);
  span -= 0.25;
  if (thumb < 0) thumb = 0;
  // the thumb of that hand, and each finger of one closed as far as it is
  Frame all = shape(curl, thumb, span);
  for (int i = 0; i < 4; i++) {
    const Frame own = shape(curls[i], 0, 0);
    for (const Phalanx p : PHALANGES) {
      const Bone bone = fingerBone(hand == Hand::L, FOUR[i], p);
      all.q[bone] = own.q[bone];
    }
  }
  return {.fingers = fingerTurns(hand, all), .at = {toFixed(seat, 5), 0, 0}, .curl = curl, .thumb = thumb};
}

Fist fistOn(const Rig& rig, Hand hand, const FistGirth& girth) {
  struct Fists : std::map<std::array<double, 5>, Fist> {};
  Fists& fists = knownOf<Fists>(rig);
  const std::array<double, 5> key{double(hand == Hand::R), keyFixed(girth.x0, 3), keyFixed(girth.x1, 3), keyFixed(girth.z0, 3), keyFixed(girth.z1, 3)};
  if (const auto had = fists.find(key); had != fists.end()) return had->second;
  // (a thing made to measure, its thickness dragged on a slider, leaves one behind for every place it passes)
  if (fists.size() > 300) fists.clear();
  return fists[key] = closeOn(rig, hand, girth);
}

HandGrip::HandGrip(Object3D* root, Hand hand, Fingers how, Opt<FingerTurns> fingers) : hand(hand), how(how), fingers(std::move(fingers)) {
  grip = root->getObjectByName(gripName(hand));
  if (!grip) throw Refused("No " + gripName(hand) + " under this object");
  refresh();
}

void HandGrip::refresh() {
  const UserData& says = saidBy(grip);
  const FingerTurns* closed = fingers ? &*fingers : how == Fingers::pinch ? (says.pinched ? &says.pinched->fingers : nullptr) : says.closed ? &*says.closed : nullptr;
  const List<Held> old = std::move(bones);
  bones.clear();
  if (!closed) return;
  for (const auto& [name, q] : *closed) {
    Object3D* bone = grip->parent->getObjectByName(boneName(name));
    if (!bone) continue;
    const auto was = std::find_if(old.begin(), old.end(), [&](const Held& o) { return o.bone == bone; });
    if (was == old.end()) bones.push_back({.bone = bone, .ours = Quat(q), .theirs = bone->quaternion, .last = Quat(q), .from = {}});
    else bones.push_back({.bone = bone, .ours = Quat(q), .theirs = was->theirs, .last = was->last, .from = was->from});
  }
}

HandGrip& HandGrip::after(const HandGrip& was) {
  for (Held& b : bones) {
    const auto o = std::find_if(was.bones.begin(), was.bones.end(), [&](const Held& w) { return w.bone == b.bone; });
    if (o != was.bones.end()) b.theirs = o->theirs, b.last = o->last, b.from = o->last;
  }
  return *this;
}

void HandGrip::arrived() { for (Held& b : bones) b.from.reset(); }

Vec3 HandGrip::pinchAt() const {
  const UserData& says = saidBy(grip);
  return says.pinched ? Vec3(says.pinched->at) : Vec3();
}

void HandGrip::apply(double shut) {
  for (Held& b : bones) {
    // a mixer only writes a bone when its value changes: what it last wrote is kept, to be put back on release
    if (!b.bone->quaternion.equals(b.last)) b.theirs = b.bone->quaternion;
    if (shut >= 1) b.from.reset();
    b.last = shut >= 1 ? b.ours : (b.from ? *b.from : b.theirs).clone().slerp(b.ours, max(0, shut));
    b.bone->quaternion = b.last;
  }
}

void HandGrip::release() { for (Held& b : bones) b.bone->quaternion = b.theirs; }

static const Vec3 DOWN(0, -1, 0);

Quat plumb(Object3D* node, const Quat& rest, double cant) {
  Quat world = node->getWorldQuaternion();
  Quat out = world.clone().multiply(rest);
  if (cant < INF) {
    // about the handle first: its +Z as near down as that gets it
    const Vec3 y = Vec3(0, 1, 0).applyQuaternion(out);
    Vec3 down = DOWN.clone().addScaledVector(y, -DOWN.dot(y));
    if (down.lengthSq() > 1e-8) out.premultiply(Quat().setFromUnitVectors(Vec3(0, 0, 1).applyQuaternion(out), down.normalize()));
  }
  const Vec3 z = Vec3(0, 0, 1).applyQuaternion(out);
  const double left = z.angleTo(DOWN);
  if (left > 1e-5) out.premultiply(Quat().setFromAxisAngle(Vec3().crossVectors(z, DOWN).normalize(), min(left, cant)));
  return out.premultiply(world.invert());
}

Levelled levelBar(Object3D* lower, Object3D* hand, Object3D* grip, bool right, const Opt<Levelled>& last, double k) {
  // (a mixer writes a bone only when its value changes: what is still as this left it is put back first)
  undoLevel(lower, hand, last);
  Levelled s;
  s.lowerWas = lower->quaternion, s.handWas = hand->quaternion;
  grip->updateWorldMatrix(true, false);
  const Vec3 fore = Vec3().setFromMatrixColumn(lower->matrixWorld, 0).normalize();
  const Vec3 bar = Vec3().setFromMatrixColumn(grip->matrixWorld, 1).normalize();
  // how high the bar's one end is over the other as the forearm turns: c + A cos(turn - at)
  const double along = bar.dot(fore), c = along * fore.y, p = bar.y - c, q = Vec3().crossVectors(fore, bar).y, A = hyp(p, q), at = atan2(q, p), most = sin(HANG_LEVEL);
  double turn = 0;
  if (abs(bar.y) > most && A > 1e-5) {
    const double r = (sign(bar.y) * most - c) / A;
    const auto wrap = [](double a) { return atan2(sin(a), cos(a)); };
    if (abs(r) <= 1) {
      const double a = wrap(at + acos(r)), b = wrap(at - acos(r));
      turn = abs(a) < abs(b) ? a : b;
    } else turn = wrap(r > 1 ? at : at + PI);
  }
  if (turn * k != 0) {
    const Quat half = Quat().setFromAxisAngle(Vec3(1, 0, 0), (turn * k) / 2);
    lower->quaternion.multiply(half);
    hand->quaternion.premultiply(half);
    anim::clampForearm(right, lower->quaternion, hand->quaternion, true, 0);
  }
  s.lower = lower->quaternion, s.hand = hand->quaternion;
  return s;
}

void undoLevel(Object3D* lower, Object3D* hand, const Opt<Levelled>& last) {
  if (last && lower->quaternion.equals(last->lower) && hand->quaternion.equals(last->hand)) lower->quaternion = last->lowerWas, hand->quaternion = last->handWas;
}

void hangPlumb(Object3D* object, const Quat& rest, const Opt<V3>& at, const Opt<V3>& spot) {
  if (!object->parent) return;
  // (in a fist the handle stays in the fist; over a bone it hangs free)
  object->quaternion = plumb(object->parent, rest, at && spot ? INF : HANG_CANT);
  if (at && spot) object->position = Vec3(*spot).applyQuaternion(object->quaternion).negate().add(Vec3(*at));
}

}  // namespace fx
