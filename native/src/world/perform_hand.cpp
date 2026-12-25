// A performer's hands: on the way to a thing, laid where they are sent, and what is in them.
#include "perform_arm.h"

namespace fx::world {

using anim::elbowOf;

namespace {
/** The least time the thumb of a hand laid on a thing takes to come under it, or out from under it, seconds. */
constexpr double LIFT = 0.15;
/** How fast an elbow goes round the line from its shoulder to its hand where what the arm keeps to asks it to another side, radians a second. */
constexpr double SWING = 8;
/** How far round from where it hangs an elbow may have to go on the way to a place, radians, for the place to be one an arm goes to; and where on the way it is asked. */
constexpr double ROUND = 60 * (PI / 180), WAY[] = {1, 0.75, 0.5, 0.25};
/** The rolls a thing at the mouth is tried at, degrees (it is not eaten upside down), and how much better another has to be before the hand changes to it, degrees of wrist. */
constexpr double ROLLS[] = {-80, -60, -40, -20, 0, 20, 40, 60, 80}, ROLL_KEEPS = 8;
/**
 * The furthest the trunk leans to what a hand is sent to, at the waist, radians: bowed to a thing down on a table or
 * the floor (about 46°), to one level with the shoulder (30°: leaning in), to one half an arm over the shoulder or
 * more (10°: nobody bows to reach up), leant back to one that is behind, and aside.
 */
constexpr struct { double down = 0.8, level = 0.52, up = 0.17, back = 0.12, aside = 0.3; } BOW;

using GripPtr = std::shared_ptr<const Grip>;
/** A grip, or the one there was if it is no other: a hand that has its thing so already is not given it again. */
GripPtr anew(const GripPtr& was, Grip grip) {
  if (was->grasp == grip.grasp && was->spin == grip.spin && was->roll == grip.roll && was->lift == grip.lift) return was;
  return std::make_shared<const Grip>(std::move(grip));
}
/** A handle that turns in the fist. */
const HandleGrasp* turning(const Grip& grip) { return grip.grasp && grip.grasp->round() ? grip.grasp->handle() : nullptr; }
}  // namespace

// ---- what they have --------------------------------------------------------------------------------

void Performer::carry(double dt) {
  Flexoid& f = flexoid;
  for (const Hand hand : SIDES) {
    Arm& arm = *arms[hand];
    // (let go of, or another thing put in the hand, by other means than the cast's)
    if (arm.held && arm.held->thing.get() != f.holding(hand)) ended(hand, LetWhy::taken);
    if (!f.holding(hand)) continue;
    const std::shared_ptr<Object3D> thing = f.holding(hand)->shared_from_this();
    if (!arm.held) arm.held = std::make_shared<Holding>(thing, nullptr, false);
    const auto held = arm.held;
    Opt<Mat4> m = f.carried(hand);
    const auto how = handlingOf(thing.get());
    const Object3D* grip = f.grips[hand];
    // (one the hand had as its own that the game has held again in the same hand, left where it is: it is from there now)
    if (m && held->parent == grip && thing->parent != grip) held->parent = thing->parent, held->top = topOf(thing.get()), held->wrote.reset();
    // (moved by anything but the cast: that one's again)
    // (out of this hand only: the scene may have put it in another's)
    if (strayed(hand, *held, thing.get(), m.has_value())) {
      f.release(hand, OPEN), ended(hand, LetWhy::taken, thing.get());
      continue;
    }
    if (!m) held->parent = grip;
    const bool solid = how && how->box && cast.terrain.overlap && !arm.set && !held->out;
    if (m) {
      if (solid) clear(hand, *held, *how, *m, dt);
      cast.write(thing.get(), *m, Written::held);
      held->wrote = thing->position;
    } else if (solid) {
      Mat4 at = heldMatrix(hand);
      clear(hand, *held, *how, at, dt);
    }
    // how fast it goes, from where it has been
    const Vec3 at = thing->getWorldPosition();
    if (held->was && dt > 0) held->velocity.subVectors(at, *held->was).divideScalar(dt);
    held->was = at;
  }
}

bool Performer::strayed(Hand hand, Holding& held, Object3D* thing, bool free) {
  const Object3D* grip = flexoid.grips[hand];
  // (one the hand had as its own that the game has held again in the same hand, left where it is, is not)
  if (!free) return thing->parent != grip;
  if (held.parent == grip) return false;
  if (thing->parent != held.parent) return true;
  // (taken out of the scene with what it is in; not where the scene itself is put in something, or mounted later)
  const Object3D* top = topOf(thing);
  if (top != held.top) {
    if (!inside(thing, held.top) && top != topOf(root.get())) return true;
    held.top = top;
  }
  // (10 cm as the scene measures it, whatever the scale of what it is in)
  Object3D* p = thing->parent;
  if (!held.wrote || !p) return false;
  p->updateWorldMatrix(true, false);
  return thing->position.clone().applyMatrix4(p->matrixWorld).distanceTo(held.wrote->clone().applyMatrix4(p->matrixWorld)) > 0.1;
}
bool Performer::lapsed(Object3D* thing) {
  Flexoid& f = flexoid;
  bool out = false;
  for (const Hand hand : SIDES) {
    const auto h = arms[hand]->held;
    if (f.holding(hand) == thing && h && h->thing.get() == thing && strayed(hand, *h, thing, f.carried(hand).has_value())) f.release(hand, OPEN), ended(hand, LetWhy::taken, thing), out = true;
  }
  return out;
}

void Performer::clear(Hand hand, Holding& held, const Handling& how, Mat4& m, double dt) {
  Flexoid& f = flexoid;
  const Terrain& t = cast.terrain;
  const Skip skip{held.thing.get(), root.get()};
  Box box{.at = Vec3(orElse(how.box->at, P3{})).applyMatrix4(m), .size = Vec3(how.box->size), .turn = {}};
  Vec3 at, scale, need;
  m.decompose(at, box.turn, scale);
  for (int i = 0; i < 3; i++) {
    const Opt<Hit> hit = t.overlap(box, skip);
    if (!hit || hit->depth <= SKIN) break;
    need.addScaledVector(hit->normal, hit->depth - SKIN / 2);
    box.at.addScaledVector(hit->normal, hit->depth - SKIN / 2);
  }
  if (need.lengthSq() >= held.push.lengthSq()) held.push = need;
  else held.push.lerp(need, dt > 0 ? 1 - exp(-dt / 0.12) : 0);
  if (held.push.lengthSq() < 1e-6) {
    held.push.set(0, 0, 0);
    held.fast = 0;
    held.blocked = false;
    return;
  }
  const Vec3 to = f.grips[hand]->getWorldPosition().add(held.push);
  const double left = handTo(f, hand, to, 1, {.turn = f.getBone(sided(hand, LeftHand))->getWorldQuaternion()});
  // (the arm is given back to the clip before the next frame's push: one push is not laid on the last)
  arms[hand]->live = true;
  if (const Opt<Mat4> now = f.carried(hand)) m = *now;
  // (a frame of no time leaves it as it was: held fast, or not)
  if (dt > 0) held.fast = left > 0.05 ? held.fast + dt : 0;
  const bool fast = held.fast > 0.25;
  if (fast && !held.blocked) cast.tell({.kind = CastEvent::Kind::blocked, .who = shared_from_this(), .hand = hand, .thing = held.thing, .by = left});
  held.blocked = fast;
}

anim::PerHand<double> Performer::feeding(double dt) {
  Flexoid& f = flexoid;
  const double K = size(), k = dt > 0 ? 1 - exp(-dt / 0.07) : 0;
  bool clear = false;
  for (const Hand hand : SIDES) {
    double& out = fed[hand];
    const auto how = handlingOf(f.holding(hand));
    if (!how || !how->mouth || !f.feeds(hand)) {
      out = out < 0.01 ? 0 : out * (1 - k);
      continue;
    }
    if (!clear) turnHead(f, root, 0, 0), clear = true;
    handClear(f, hand);
    Object3D* head = f.getBone(Head);
    head->updateWorldMatrix(true, false);
    const Vec3 at = f.grips[hand]->getWorldPosition();
    const double far = at.distanceTo(head->localToWorld(f.mouthAt.clone())) / K;
    // (all the way from where an arm hangs: the thing comes up as the clip's hand does, and is at the lips when that is)
    out += (1 - max(0, min(1, (far - 0.2) / 0.42)) - out) * k;
  }
  return fed;
}

// ---- where they are sent ---------------------------------------------------------------------------

V2 Performer::bowFor(Hand hand, const Vec3& at) {
  Flexoid& f = flexoid;
  const double K = size();
  const Vec3 s = f.getBone(sided(hand, LeftUpperArm))->getWorldPosition(), e = f.getBone(sided(hand, LeftLowerArm))->getWorldPosition(), w = f.getBone(sided(hand, LeftHand))->getWorldPosition();
  const double arm = s.distanceTo(e) + e.distanceTo(w) + w.distanceTo(f.grips[hand]->getWorldPosition());
  // (an arm is all but straight before the trunk goes after the hand)
  const Vec3 to = at.clone().sub(s);
  const double reach = 0.95 * arm;
  if (to.length() <= reach) return {0, 0};
  // the shoulder goes over about the waist it leans from, towards the thing: as far as brings it within reach
  // (a thing low on a table takes a deeper bow than one as far off at the height of the chest), and no further
  // than a body bows to a thing there: deep to what is down on a table or the floor, less to what is level with
  // the shoulder, and hardly to what is over it (nobody bows to reach up). Measured in the plane of the way to
  // the thing and the vertical.
  const double rise = to.y / arm, most = rise > 0 ? BOW.level + (BOW.up - BOW.level) * ease(clamp01(rise / 0.5)) : BOW.level + (BOW.down - BOW.level) * ease(clamp01((-rise - 0.1) / 0.5));
  const double level = either(hyp(to.x, to.z), 1), hx = to.x / level, hz = to.z / level;
  const Vec3 waist = f.getBone(Spine)->getWorldPosition();
  const double rx = s.x - waist.x, rz = s.z - waist.z, ra = rx * hx + rz * hz, ru = max(0.2 * K, s.y - waist.y), rs = rz * hx - rx * hz;
  const double tx = at.x - waist.x, tz = at.z - waist.z, ta = tx * hx + tz * hz, tu = at.y - waist.y, ts = tz * hx - tx * hz;
  const auto far = [&](double t) { return hyp(ta - (ra * cos(t) + ru * sin(t)), tu - (ru * cos(t) - ra * sin(t)), ts - rs); };
  double bow = most;
  if (far(bow) <= reach) {
    double lo = 0;
    for (int i = 0; i < 10; i++) (far((lo + bow) / 2) <= reach ? bow : lo) = (lo + bow) / 2;
  } else for (double t = 0; t < most; t += most / 10) if (far(t) < far(bow)) bow = t;
  // (forward for what is ahead; back, or aside, a body leans little)
  const double yaw = this->yaw(), fwd = (to.x * sin(yaw) + to.z * cos(yaw)) / level, left = (to.x * cos(yaw) - to.z * sin(yaw)) / level;
  return {min(BOW.back, -bow * fwd) / DEG, max(-BOW.aside, min(BOW.aside, bow * left * 0.7)) / DEG};
}

bool Performer::coming(Hand hand) const {
  const auto& g = arms[hand]->grab;
  const Object3D* has = flexoid.holding(hand);
  return g && (g->take ? has != g->thing.get() : !has);
}
void Performer::comeTo(Hand hand, double dt) {
  Flexoid& f = flexoid;
  Arm& arm = *arms[hand];
  Arm::Grab& g = *arm.grab;
  const bool fresh = !g.grip;
  g.thing->updateWorldMatrix(true, false);
  // the grasp that suits the arm as the body is now, until the hand is nearly there; and the hand comes round to it
  // (a hand that only lies on a handle it can turn about goes on turning as the thing moves: a door that swings)
  if (fresh || (arm.on && (arm.weight < 0.6 || (!g.take && turning(*g.grip)))))
    g.grip = std::make_shared<const Grip>(bestGrip(f.rig, hand, g.thing.get(), f.getBone(sided(hand, LeftUpperArm))->getWorldPosition(), Vec3(1, 0, 0).applyQuaternion(root->quaternion), {}, 0));
  const Grip& grip = *g.grip;
  const double k = fresh ? 1 : dt > 0 ? 1 - exp(-dt / 0.09) : 0;
  // (called back, it comes away from where it let go: it does not go on after a thing that moves on, a door still swinging)
  if (arm.on || fresh) {
    g.at.lerp(grip.position, k);
    g.turn.slerp(grip.quaternion, k);
    arm.turn = g.thing->getWorldQuaternion().multiply(g.turn);
    arm.at = f.grips[hand]->position.clone().applyQuaternion(*arm.turn).add(g.thing->localToWorld(g.at.clone()));
  }
  // the fingers: opened for it on the way and, on a thing that is not taken, shut on it once there
  const double w = ease(arm.weight);
  if (!arm.on) f.shape(hand, g.take ? grip.open : grip.fingers, w);
  else if (g.take || w < 0.7) f.shape(hand, grip.open, g.take ? w : w / 0.7);
  else f.shape(hand, grip.fingers, (w - 0.7) / 0.3);
}

void Performer::hand(Hand hand, double dt, double fed) {
  Flexoid& f = flexoid;
  const auto arm = arms[hand];
  const Object3D* thing = f.holding(hand);
  Object3D* const bones[] = {f.getBone(sided(hand, LeftUpperArm)), f.getBone(sided(hand, LeftLowerArm)), f.getBone(sided(hand, LeftHand))};
  Object3D* on = bones[0]->parent;
  on->updateWorldMatrix(true, false);
  // A frame of no time lays nothing again: the arm is as the frame before left it where it is on the same errand
  // with the same thing in the hand, nothing has written its bones since, and the shoulder it hangs from is where
  // it was. What an arm is laid by goes on from frame to frame (the grip coming round in the fist, the elbow
  // swinging to its side), and laid again without time it would go on a step.
  const auto untouched = [&] {
    for (int i = 0; i < 3; i++) if (!(bones[i]->quaternion == arm->laid[i])) return false;
    return true;
  };
  if (dt <= 0 && arm->live && arm->laidFor == arm->errand && arm->laidWith == thing && on->matrixWorld == arm->laidOn && untouched()) return;
  lay(hand, dt, fed);
  arm->laidFor = arm->live ? arm->errand : -1;
  arm->laidWith = thing;
  arm->laidOn = on->matrixWorld;
  for (int i = 0; i < 3; i++) arm->laid[i] = bones[i]->quaternion;
}

void Performer::lay(Hand hand, double dt, double fed) {
  Flexoid& f = flexoid;
  const auto own = arms[hand];
  Arm& arm = *own;
  const std::shared_ptr<Object3D> thing = f.holding(hand) ? f.holding(hand)->shared_from_this() : nullptr;
  const auto how = handlingOf(thing.get());
  const double K = size(), yaw = this->yaw();
  const bool level = how && how->level && *how->level;
  const Keep kept = thing && arm.held && arm.held->thing == thing ? arm.held->keep : nullptr;
  arm.gap = INF;
  arm.carry = level ? min(1, arm.carry + (dt > 0 ? dt / 0.4 : 0)) : 0;
  // (said of a thing in the hand, it comes round to it; not while the fingers close on it or it is still coming out
  // from where it was, unless it was as it is kept from the first: a case taken hanging hangs on the way out)
  arm.keeping = kept && (!(arm.held->out || arm.wait) || arm.keeping >= 1) ? min(1, arm.keeping + (dt > 0 ? dt / 0.4 : 0)) : 0;
  double wr = ease(arm.weight);
  const double c = ease(arm.carry), wa = how ? c + (1 - c) * fed : 0;
  const bool wasOut = arm.sentOn;
  if (wr <= 0 && wa <= 0 && !kept) {
    if (arm.live) handEnd(f, hand), arm.live = false;
    arm.side.reset(), arm.keptSide.reset();
    return;
  }
  arm.live = true;
  const int s = hand == Hand::L ? 1 : -1;
  const Vec3 at = f.grips[hand]->position;
  Object3D *upperBone = f.getBone(sided(hand, LeftUpperArm)), *foreBone = f.getBone(sided(hand, LeftLowerArm)), *wristBone = f.getBone(sided(hand, LeftHand));
  if (wr <= 0 && wa <= 0) handClear(f, hand);
  GripPtr grip = thing ? f.gripOf(hand) : nullptr;
  if (thing && !grip) grip = std::make_shared<const Grip>(gripOn(f.rig, hand, nullptr, nullptr));
  // a thing the fingers lie on is taken, and put down, with the hand over it and the thumb beside it: nothing gets
  // under what lies on a table. The thumb comes under as the hand comes back with the thing, no faster than a thumb
  // does, and stays there; put down, it comes out again over the last of the way
  const std::shared_ptr<const Grasp> laid = grip && grip->grasp && grip->grasp->flat() ? grip->grasp : nullptr;
  if (laid && f.gripOf(hand) == grip) {
    const double to = arm.wait ? 0 : arm.set && arm.on ? min(arm.lift, 1 - ease(clamp01((arm.weight - 0.5) / 0.45))) : arm.on ? 1 : max(arm.lift, 1 - ease(arm.weight));
    if (dt > 0) arm.lift += max(-dt / LIFT, min(dt / LIFT, to - arm.lift));
    const GripPtr was = grip;
    f.regrip(hand, grip = anew(was, gripOn(f.rig, hand, thing.get(), laid, was->spin, was->roll, arm.lift)));
    // (the turn a hand keeps where it took the thing is the thing's, not its own: the hand comes round the thing)
    if (grip != was) for (Opt<Quat>* q : {&arm.turn, arm.stay ? &arm.stay->turn : nullptr}) if (q && *q) (*q)->multiply(was->quaternion.clone().invert()).multiply(grip->quaternion);
  }
  const Vec3 fwd(sin(yaw), 0, cos(yaw)), left(cos(yaw), 0, -sin(yaw)), behind = fwd.clone().negate();
  // where what it has in it would have the hand, `wa` of the way: carried level, or at the mouth
  Vec3 hasAt;
  Quat hasTurn;
  if (wa > 0 && grip) {
    // as it is carried: the way up it stands, the side it is drunk from to whoever carries it (and one that has no
    // such side, the way the hand lies easiest: out before the body and a little across it)
    Quat turn = thingTurn(thing.get(), grip.get(), hand, UP, behind, fwd.clone().addScaledVector(left, -0.35 * s));
    hasTurn = turn.clone().multiply(grip->quaternion);
    handClear(f, hand);
    const Vec3 S = upperBone->getWorldPosition(), E = foreBone->getWorldPosition(), W = wristBone->getWorldPosition();
    hasAt = f.grips[hand]->getWorldPosition();
    if (c > 0) {
      // where the clip has the forearm hanging, or lying another way than this hand needs it, the thing is held in
      // front: the elbow by the side, the forearm out before the body and as steep as the hand lies (no steeper
      // than a forearm is held up: the wrist does the rest)
      Vec3 lies = Vec3(s, 0, 0).applyQuaternion(hasTurn);
      const Vec3 hangs = W.clone().sub(E).normalize();
      const double rise = max(-0.15, min(0.64, lies.y)), aside = max(-0.4, min(0.4, lies.dot(left))) - 0.12 * s;
      lies.copy(fwd).addScaledVector(left, aside).normalize().multiplyScalar(sqrt(1 - rise * rise)).setY(rise);
      const double a = max(ease(clamp01((-hangs.y - 0.25) / 0.5)), ease(clamp01((lies.angleTo(hangs) / DEG - 35) / 35)));
      const double upper = S.distanceTo(E), lower = E.distanceTo(W);
      const Vec3 before = S.clone().addScaledVector(left, 0.03 * s * K).addScaledVector(fwd, 0.03 * K).addScaledVector(UP, -upper).addScaledVector(lies, lower).add(at.clone().applyQuaternion(hasTurn));
      // seated, it is held over the lap and not in it: its base clear of the thighs
      const Vec3 hip = f.getBone(sided(hand, LeftUpperLeg))->getWorldPosition(), knee = f.getBone(sided(hand, LeftLowerLeg))->getWorldPosition();
      const double lap = ease(clamp01(((knee.y - hip.y) / either(knee.distanceTo(hip), 1) + 0.75) / 0.5));
      const double top = max(hip.y, knee.y) + 0.1 * K;
      hasAt.lerp(before, a);
      const double base = hasAt.y - at.clone().applyQuaternion(hasTurn).y + grip->position.clone().negate().add(Vec3(orElse(how->base, P3{}))).applyQuaternion(turn).y;
      hasAt.y += lap * max(0, top - base);
    }
    if (fed > 0) {
      // at the mouth: the part that is drunk from to the lips as the head is now, tipped to them
      Object3D* head = f.getBone(Head);
      head->updateWorldMatrix(true, false);
      Vec3 lips = head->localToWorld(f.mouthAt.clone()), face = Vec3(0, 0, 1).transformDirection(head->matrixWorld).setY(0);
      if (face.lengthSq() < 1e-6) face = fwd;
      face.normalize();
      const double tip = orElse(how->tip, 0) * DEG * ease(clamp01((fed - 0.5) / 0.5));
      const Vec3 part = pointFor(thing.get(), grip.get(), hand, *how->mouth);
      // (a hand comes to a mouth across the face)
      const Vec3 toward = face.clone().multiplyScalar(-cos(tip)).addScaledVector(UP, -sin(tip));
      turn = thingTurn(thing.get(), grip.get(), hand, UP.clone().multiplyScalar(cos(tip)).addScaledVector(face, -sin(tip)), toward, Vec3().crossVectors(UP, face).multiplyScalar(-s).addScaledVector(face, 0.3));
      lips.addScaledVector(face, 0.012 * K);
      Vec3 mouthAt;
      Quat mouthTurn;
      const auto toLips = [&] { handOn(*grip, part.clone().applyQuaternion(turn).negate().add(lips), turn, at, mouthAt, mouthTurn); };
      if (!level) {
        // it goes as the hand does: only the side it is eaten from has to be to the lips. Rolled about the way
        // there it is the same bite, and the roll that leaves the wrist straightest and the elbow lowest is the one
        const Quat base = turn;
        const auto tried = [&](double roll) {
          turn.setFromAxisAngle(toward, roll).multiply(base);
          toLips();
          const double shortBy = handTo(f, hand, mouthAt, 1, {.turn = mouthTurn, .firm = false});
          const double bent = (2 * acos(min(1, abs(wristBone->quaternion.w)))) / DEG, off = wristBone->getWorldQuaternion().angleTo(mouthTurn) / DEG;
          const Vec3 fore = foreBone->getWorldPosition(), upper = upperBone->getWorldPosition();
          const double high = (fore.y - upper.y) / either(fore.distanceTo(upper), 1);
          return bent + 2 * off + 600 * shortBy + 45 * max(0, high + 0.15) + 0.08 * abs(roll / DEG);
        };
        double least = tried(arm.rollTo) - ROLL_KEEPS, best = arm.rollTo;
        for (const double degrees : ROLLS) {
          const double roll = (degrees * PI) / 180, cost = tried(roll);
          if (cost < least) least = cost, best = roll;
        }
        arm.rollTo = best;
        // (fresh to the mouth it is there at once; after that it comes round, it does not jump)
        if (fed < 0.05) arm.roll = best;
        else if (dt > 0) arm.roll += max(-4 * dt, min(4 * dt, best - arm.roll));
        turn.setFromAxisAngle(toward, arm.roll).multiply(base);
      }
      toLips();
      // what the wrist gives of that turn is what the thing gets: the part still goes to the lips
      handTo(f, hand, mouthAt, 1, {.turn = mouthTurn, .firm = level});
      turn = wristBone->getWorldQuaternion().multiply(grip->quaternion.clone().invert());
      toLips();
      if (c > 0) hasAt.lerp(mouthAt, fed / wa), hasTurn.slerp(mouthTurn, fed / wa);
      else hasAt = mouthAt, hasTurn = mouthTurn;
    }
  }
  // ---- where the reach has it ----
  Vec3 to = arm.at, goal = arm.at;
  Opt<Quat> turn, goalTurn;
  const bool plain = !arm.stay && !arm.grab && !(grip && how);
  if (wr > 0) {
    // (a thing that is the same all round is held out, and put down, the way the arm comes: the hand along the reach)
    const auto out = [&] { return arm.at.clone().sub(upperBone->getWorldPosition()).setY(0).normalize(); };
    // (whether it can get there is asked of the hand as it will have the handle there, not as it has it setting out)
    bool asThere = false;
    if (arm.stay) to = arm.stay->at, turn = arm.stay->turn;
    else if (grip && how && arm.set) {
      // put down: its base (or what it lies on) to the place, turned as it is to stand (or lie) there, the side of it
      // that is turned to its holder turned as asked
      Arm::Set& set = *arm.set;
      const Vec3 base(set.base ? *set.base : orElse(how->base, P3{})), side = set.face ? toward(*set.face, arm.at) : behind;
      const Quat lie = set.now = set.turn ? *set.turn : thingTurn(thing.get(), grip.get(), hand, UP, side, set.face ? Opt<Vec3>() : Opt<Vec3>(out()), !set.face, set.up);
      const Vec3 origin = base.clone().applyQuaternion(lie).negate().add(arm.at);
      Opt<Grip> there;
      if ((set.turn || set.up || set.face) && turning(*grip) && f.gripOf(hand) == grip && dt > 0) {
        // told how it is to lie, a handle turns in the fist on the way there: to the side of it the arm comes at it
        // from when it lies so, and the wrist is not left to make up the difference
        there = bestGrip(f.rig, hand, thing.get(), upperBone->getWorldPosition(), left, GripAs{.at = origin, .turn = lie, .grip = grip.get()});
        const double far = there->spin - grip->spin, most = max(3 * dt, DEG);
        if (abs(far) > 1e-6) f.regrip(hand, grip = anew(grip, abs(far) <= most ? *there : gripOn(f.rig, hand, thing.get(), grip->grasp, round((grip->spin + sign(far) * most) / DEG) * DEG, grip->roll)));
      }
      // (and a thing the fingers lie on is put down with the hand over it: so it is there)
      if (laid && f.gripOf(hand) == grip) there = gripOn(f.rig, hand, thing.get(), laid, grip->spin, grip->roll, 0);
      handOn(*grip, origin, lie, at, to, turn.emplace());
      if (there) handOn(*there, origin, lie, at, goal, goalTurn.emplace()), asThere = true;
    } else if (coming(hand)) turn = arm.turn;
    else if (grip && level) turn = thingTurn(thing.get(), grip.get(), hand, UP, behind, out(), true).multiply(grip->quaternion);
    else if (arm.how) turn = arm.how();
    // (the place itself, and the turn there: what is asked of, before the hand sets off, whether it can get there)
    if (!asThere) goal = to, goalTurn = turn;
    // sent on from where it was out to: what it goes to starts from there, and comes to rest at the place it was
    // sent as a hand does, neither there at a stroke nor home first
    if (arm.sentOn && dt > 0) {
      arm.sentOn = false;
      arm.lag = arm.sent.clone().sub(to);
      arm.lagFrom = arm.lag.length();
      if (arm.lagFrom > 0.01 * K) arm.lagTurn = arm.did;
      else arm.arrived();
    } else if (arm.lagFrom > 0 && dt > 0 && arm.on) {
      // (a spring that neither overshoots nor stops dead, there in about the time the hand is given; called back on
      // the way, the hand comes home from where it has got to)
      const double w = 6 / max(arm.ease, 0.05), e = exp(-w * dt);
      const Vec3 v = arm.lagV.clone().addScaledVector(arm.lag, w);
      arm.lag.addScaledVector(v, dt).multiplyScalar(e);
      arm.lagV.addScaledVector(v, -w * dt).multiplyScalar(e);
      if (arm.lag.lengthSq() < 1e-8) arm.arrived();
    }
    if (arm.lagFrom > 0) {
      to.add(arm.lag);
      if (turn) turn = arm.lagTurn.clone().slerp(*turn, ease(clamp01(1 - arm.lag.length() / arm.lagFrom)));
    }
    arm.sent = to;
    arm.sentFor = arm.errand;
    arm.turn = turn;
  }
  double W = wa + (1 - wa) * wr, k = wr / W;
  // (a turn the hand has for the sake of a thing that goes as the hand does gives where the wrist would have to bend far)
  // (and the elbow goes round from the side it was on in the frame before no faster than an elbow swings; the less
  // of the arm is the reach's, the more it is the clip's to say)
  HandHow as{.turn = turn, .pole = plain ? arm.pole : Opt<Vec3>(), .wrist = plain && arm.wrist, .firm = !(wa > 0 && wr <= 0 && !level), .near = arm.side, .most = (SWING * max(dt, 0)) / max(W, 0.1)};
  // sent this frame, it is asked whether it can get there at all: the arm laid as it would lie there, the trunk
  // leant as far as it would lean for it. The same arm and the same lean that take it there, so the two agree
  // (but for what changes on the way, the grasp coming round as the body leans: so it is asked a little more
  // strictly than a hand that has got there is, `SURE`, and what is doubtful is not set out for). And the way there
  // is asked of as well, at a few places on it: one on which the elbow would have to go far round from where it
  // hangs to keep the arm out of the trunk and the shoulder in its range is no way an arm takes.
  const bool asked = arm.fresh && arm.on && wr > 0 && dt > 0;
  if (dt > 0) arm.fresh = false;
  if (asked && !arm.late) {
    Object3D* spine = f.getBone(Spine);
    leanTrunk(f, root, 0, 0);
    spine->updateWorldMatrix(false, true);
    const V2 bow = bowFor(hand, goal);
    HandHow probe = as;
    probe.turn = goalTurn, probe.near.reset();
    for (const double u : WAY) {
      leanTrunk(f, root, bow[0] * ease(u), bow[1] * ease(u), leant[2], about());
      spine->updateWorldMatrix(false, true);
      anim::forced.most = 0;
      // (sent on from another place, it goes from there with the whole of the arm; else out from where the clip has it)
      const double far = arm.lagFrom > 0 ? handTo(f, hand, goal.clone().addScaledVector(arm.lag, 1 - u), 1, probe) : handTo(f, hand, goal, u, probe);
      if (u == 1 && far > SURE * GAP * K) arm.cannot = far;
      else if (anim::forced.most > ROUND) arm.cannot = max(far, GAP * K);
      if (arm.cannot != 0) break;
    }
    leanTrunk(f, root, leant[0], leant[1], leant[2], about());
    spine->updateWorldMatrix(false, true);
    // (and one that cannot does not set out: not by the little a first frame would take it)
    if (arm.cannot > 0 && !wasOut) arm.weight = 0, wr = 0, W = wa, k = 0;
  }
  if (wa > 0 && wr > 0) to = hasAt.lerp(to, k), as.turn = turn ? hasTurn.slerp(*turn, k) : hasTurn;
  else if (wa > 0) to = hasAt, as.turn = hasTurn;
  // (sent on to a place where the hand is as the clip has it: it comes round to that from the turn it had)
  if (arm.lagFrom > 0 && wr > 0 && !as.turn) {
    handTo(f, hand, to, W, as);
    as.turn = arm.lagTurn.clone().slerp(wristBone->getWorldQuaternion(), ease(clamp01(1 - arm.lag.length() / arm.lagFrom)));
  }
  // by a point of what it holds: where the hand has to be for that point to be there depends on how the hand is
  // turned there, which is the arm's to say. So the hand is sent, what the point is off by is taken off, and again
  Opt<P3> point;
  if (wr > 0 && grip && thing && arm.on && !arm.set && !arm.stay && arm.point) {
    if (const P3* p = std::get_if<P3>(&*arm.point)) point = *p;
    else if (const P3* spot = how && how->spots ? how->spots->find(std::get<Str>(*arm.point)) : nullptr) point = *spot;
  }
  if (point) {
    // (from the grip point to that point of the thing, in the hand's own axes)
    const Vec3 off = Vec3(*point).sub(grip->position).applyQuaternion(grip->quaternion.clone().invert()).sub(at), goal = to;
    if (arm.by.lengthSq() != 0) to = arm.by;
    for (int i = 0; i < 4; i++) {
      handTo(f, hand, to, W, as);
      to.lerp(off.clone().applyQuaternion(wristBone->getWorldQuaternion()).negate().add(goal), 0.8);
    }
    arm.by = to;
  } else arm.by.set(0, 0, 0);
  // (the side a solve has put the elbow on: what the next frame's goes on from. The solve's own word for it, not
  // read off the arm, which a shoulder at the end of its range leaves a little off it: a frame of no time is then
  // given the very side it comes to, and is the frame before)
  const auto elbow = [&]() -> Opt<Vec3> {
    const auto e = elbowOf(f, hand);
    return e ? Opt<Vec3>(e->side) : Opt<Vec3>();
  };
  const auto solve = [&](const HandHow& how) {
    const double gap = handTo(f, hand, to, W, how);
    arm.did = wristBone->getWorldQuaternion();
    // (one still on its way to where it was sent on to is not there yet)
    if (wr >= 1) arm.gap = gap + arm.lag.length();
    arm.side = elbow();
  };
  const Opt<Vec3> before = arm.side;
  solve(as);
  // (the thing it has is not kept as the scene has it, from this frame: this arm is the one that is seen now, and
  // goes on from where the one seen in the frame before had its elbow, which was the other solve's)
  const auto alone = [&] {
    if (arm.keptSide && W > 0) as.near = arm.keptSide, solve(as);
    arm.keptSide.reset();
  };
  if (!kept || !grip) return alone();
  // ---- held as the scene has it ----
  // asked with the thing where the hand alone would have it, here and now; the hand goes where that puts the point
  // it has the thing by, and round to suit. A handle that turns in the fist takes what of the turn is about its own
  // length (no faster than a thing swings), the wrist the rest. Being put down, it comes to lie as it is put.
  const Where wants = this->as(hand);
  const Vec3 by = f.grips[hand]->getWorldPosition();
  const Where is = kept(thing.get(), wants, by);
  // (one that is as it is kept already, taken hanging, is kept so from now: there is nothing for it to come round to)
  if (arm.keeping < 1 && !arm.set && wants.turn.angleTo(is.turn) < 2 * DEG && wants.at.distanceToSquared(is.at) < 1e-4) arm.keeping = 1;
  // (being put down, or on its way to take something else, it is the reach's as far as that has the arm)
  const double kw = ease(arm.keeping) * (arm.set || coming(hand) ? 1 - wr : 1);
  if (const HandleGrasp* g = turning(*grip); g && arm.keeping > 0 && !arm.set && !arm.grab && dt > 0 && f.gripOf(hand) == grip) {
    const Vec3 y = Vec3(g->along).normalize();
    const Quat q = wants.turn.clone().invert().multiply(is.turn);
    const double turn = -2 * atan2((q.x * y.x + q.y * y.y + q.z * y.z) * sign(either(q.w, 1)), abs(q.w)), arc = g->arc < 180 ? g->arc * DEG : INF;
    const double far = max(-arc, min(arc, grip->spin + turn)) - grip->spin, most = max(5 * dt, DEG);
    if (abs(far) > DEG / 2) f.regrip(hand, grip = anew(grip, gripOn(f.rig, hand, thing.get(), grip->grasp, round((grip->spin + max(-most, min(most, far))) / DEG) * DEG, grip->roll)));
  }
  if (kw <= 0) return alone();
  Vec3 keptAt;
  Quat keptTurn;
  handOn(*grip, is.at, is.turn, at, keptAt, keptTurn);
  // (this solve goes on from where it had the elbow itself in the frame before; in its first, from where the reach's did)
  handTo(f, hand, keptAt.lerp(by, 1 - kw), 1, {.turn = wristBone->getWorldQuaternion().slerp(keptTurn, kw), .near = arm.keptSide ? arm.keptSide : before && arm.side ? arm.side : before, .most = SWING * max(dt, 0)});
  arm.did = wristBone->getWorldQuaternion();
  arm.keptSide = elbow();
}

Vec3 Performer::toward(const FaceTo& face, const Vec3& from) {
  if (const double* yaw = face.yaw()) return {sin(*yaw), 0, cos(*yaw)};
  // (one who acts is where it stands, not where its head has got to as it bends over)
  const auto& who = face.on()->performer();
  return (who ? who->at().clone() : face.on()->spot()).sub(from).setY(0).normalize();
}

}  // namespace fx::world
