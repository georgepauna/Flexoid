#include "climb.h"

#include "../Flexoid.h"
#include "../anim/clips.h"
#include "legs.h"

namespace fx::world {

namespace {

double ease(double k) { return k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k); }

/** The four that hold a ladder: a hand and the foot of the other side go up together. */
struct Limb { Side side; bool hand; double phase; };
constexpr Limb LIMBS[] = {{Side::L, true, 0}, {Side::R, false, 0}, {Side::R, true, 0.5}, {Side::L, false, 0.5}};
/** The share of the `Climb` loop a hand or a foot is on its rung, and where in the loop it takes hold (see the clip). */
constexpr double HOLD = 0.65, TAKES = 0.25;

}  // namespace

Play playOf(Flexoid& f) {
  return [f = &f](const Str& name, const StartOptions& opts) { return f->play(name, PlayOptions{opts}); };
}

LadderClimb::LadderClimb(Figure& f, const Ladder& ladder, Play play) : ladder(ladder), f(f), play(std::move(play)) {}
LadderClimb::LadderClimb(Flexoid& f, const Ladder& ladder) : LadderClimb(f, ladder, playOf(f)) {}

/** How far the body's own spot is from the rungs. */
double LadderClimb::gap() const { return 0.27 * f.rig.K; }
/** Rungs to a loop of the clip: each hand past the other for a grown body, hand to hand on every rung for a small one. */
double LadderClimb::rungs() const { return min(max(round((0.5 * f.rig.K) / ladder.spacing), 1), 3); }
/** How high it stands when the climb is done. */
double LadderClimb::high() const { return ladder.top - ladder.base.y - 0.3 * f.rig.K; }

void LadderClimb::start() {
  s = t = w = 0;
  stage = Stage::on;
  done.reset();
  yaw = atan2(ladder.facing.x, ladder.facing.z);
  action = play("Climb", {.fade = 0.3, .speed = 0});
  place();
}
void LadderClimb::place() {
  const Ladder& l = ladder;
  at.set(l.base.x - l.facing.x * gap(), l.base.y + s, l.base.z - l.facing.z * gap());
  if (action && (stage == Stage::on || stage == Stage::climb)) {
    const double u = s / (rungs() * l.spacing);
    action->time = (u - floor(u)) * action->getClip()->duration;
  }
}

void LadderClimb::update(double dt, double up) {
  const Ladder& l = ladder;
  const double K = f.rig.K;
  if (done) return;
  t += dt;
  if (stage == Stage::on) {
    w = ease(t / 0.35);
    if (t >= 0.35) stage = Stage::climb;
  } else if (stage == Stage::climb) {
    s += up * speed * K * dt;
    if (s <= 0 && up < 0) {
      s = 0;
      stage = Stage::down;
      t = 0;
      play("Idle", {.fade = 0.3});
    } else if (s >= high() && up > 0) {
      s = high();
      stage = Stage::off;
      t = 0;
      play("Walk", {.fade = 0.3, .speed = 0.9});
    }
  } else if (stage == Stage::down) {
    w = 1 - ease(t / 0.3);
    if (t >= 0.3) finish(End::bottom);
  } else {
    // off the top: up the last of the way and a step onto the floor there, the hands letting go of the rails
    const double k = ease(t / 0.75), on = gap() + 0.4 * K;
    w = 1 - ease(t / 0.45);
    place();
    at.y = l.base.y + high() + (l.top - l.base.y - high()) * ease(t / 0.5);
    at.x += l.facing.x * on * k;
    at.z += l.facing.z * on * k;
    if (t >= 0.75) finish(End::top);
    return;
  }
  place();
}
void LadderClimb::finish(End where) {
  done = where;
  w = 0;
  for (const Hand h : SIDES) handEnd(f, h), stepEnd(f, h);
  contacts.clear();
}

/** The rung a hand or a foot is on (or the two it is between, and how far), at the height climbed. */
LadderClimb::Rungs LadderClimb::rung(double phase, double reach) const {
  const Ladder& l = ladder;
  const double n = rungs(), u = s / (n * l.spacing) + phase - TAKES;
  const double c = floor(u), w = u - c;
  // the rung nearest where the clip has the limb as it takes hold; the other pair takes hold half a loop later
  const double first = round((reach - l.first) / l.spacing + n * (TAKES - phase) + 1e-6) + n * c;
  if (w < HOLD) return {first, first, 0};
  return {first, first + n, ease((w - HOLD) / (1 - HOLD))};
}

void LadderClimb::pose() {
  if (done || w <= 0) return;
  const Ladder& l = ladder;
  const double K = f.rig.K, last = floor((l.top - l.base.y - l.first) / l.spacing + 1e-6);
  f.object->updateWorldMatrix(true, false);
  f.getBone(Hips)->updateWorldMatrix(true, true);
  contacts.clear();
  for (const Limb& limb : LIMBS) {
    const bool hand = limb.hand;
    const auto [from, to, k] = rung(limb.phase, (hand ? 1.62 : 0.33) * K);
    const double side = (limb.side == Side::L ? 1 : -1) * (hand ? min(l.width / 2 - 0.05 * K, 0.17 * K) : min(l.width / 2 - 0.06 * K, 0.1 * K));
    const auto on = [&](double n) -> Vec3 {
      // a foot below the first rung is on the ground; a hand above the last is on the rail, which goes on up
      if (!hand && n < 0) return Vec3(at.x + l.facing.z * side, l.base.y, at.z - l.facing.x * side).addScaledVector(l.facing, 0.1 * K);
      if (hand && n > last) return onRung(l, 0, sign(side) * (l.width / 2)).setY(min(rungHeight(l, n), l.top + l.over.value_or(0)));
      return onRung(l, min(n, last), side);
    };
    Vec3 a = on(from);
    // off the rung towards the body, up, and onto the next
    if (to != from) a.lerp(on(to), k).addScaledVector(l.facing, -0.07 * K * sin(PI * k));
    const Contact pin{.bone = anim::sided(limb.side, hand ? LeftHand : LeftFoot), .part = hand ? Contact::Part::grip : Contact::Part::ball, .at = a, .holds = Contact::Holds::pin};
    if (hand) {
      handTo(f, limb.side, a, w);
    } else {
      // the ball of the foot on the rung (or on the ground): the ankle goes where that leaves it, the foot turned as the clip has it
      const Vec3 ankle = f.getBone(anim::sided(limb.side, LeftFoot))->getWorldPosition();
      a.add(ankle).sub(f.getBone(anim::sided(limb.side, LeftToes))->getWorldPosition());
      a.y += f.rig.joints[LeftToes].y * K;
      stepTo(f, limb.side, a.lerp(ankle, 1 - w));
    }
    if (k == 0 && w > 0.99) contacts.push_back(pin);
  }
}

// ---- ledges ---------------------------------------------------------------------------------------

LedgeClimb::LedgeClimb(Figure& f, Play play) : f(f), play(std::move(play)) {}
LedgeClimb::LedgeClimb(Flexoid& f) : LedgeClimb(f, playOf(f)) {}

Opt<LedgeWay> LedgeClimb::start(const Ledge& ledge, const Vec3& standing) {
  const double K = f.rig.K, body = f.rig.params.height;
  h = ledge.a.y - standing.y;
  way = h > 0.05 * K ? ledgeWay(h, body) : Opt<LedgeWay>();
  done = false;
  if (!way || way == LedgeWay::step) return way;
  // the place on the edge in front of it, clear of the ends
  const Vec3 ab = ledge.b.clone().sub(ledge.a);
  const double len = ab.length(), keep = min(0.3 * K, len / 2);
  const double along = min(max(standing.clone().sub(ledge.a).dot(ab) / (len * len), keep / len), 1 - keep / len);
  edge = ledge.a.clone().addScaledVector(ab, along);
  in = ledge.inward;
  yaw = atan2(in.x, in.z);
  from = at = standing;
  t = 0;
  hung = false;
  if (way == LedgeWay::vault) {
    // where `ClimbUp` stands: its hands come down a hand's breadth past an edge 0.37 m ahead
    foot = edge.clone().addScaledVector(in, -0.37 * K).setY(standing.y);
    action = play("ClimbUp", {.fade = 0.2});
  } else {
    // where `Mantle` hangs from: its ledge is 2.2 m up and 0.1 m ahead; it is joined where its feet are at the ground
    foot = edge.clone().addScaledVector(in, -0.1 * K).setY(ledge.a.y - 2.2 * K);
    const double need = (2.2 * K - h) / (0.88 * K);
    t0 = min(max((0.68 * (need - 0.3)) / 1.15, 0), 0.62);
    if (way == LedgeWay::hang) action = play("Jump", {.fade = 0.15, .at = 0.3});
    else action = play("Mantle", {.fade = 0.25, .at = t0}), hung = true;
  }
  return way;
}

void LedgeClimb::update(double dt) {
  if (done || !way || way == LedgeWay::step) return;
  const double K = f.rig.K;
  const ActionPtr a = action;
  t += dt;
  if (way == LedgeWay::vault) {
    // up to the thing while the hands go down on it; in the air, as much higher or lower as the thing is than the clip's
    const double now = a ? a->time : 0;
    at.lerpVectors(from, foot, ease(t / 0.25));
    at.y = from.y + (h - 0.8 * K) * ease((now - 0.42) / 0.42);
    if (a && now >= a->getClip()->duration - 1e-3) end(foot, h, 0.42 * K);
    return;
  }
  if (!hung) {
    // the jump for it: under the edge by the time the feet leave, and the hands on it at the top
    at.lerpVectors(from, foot.clone().setY(from.y), ease(t / 0.4));
    const auto& marks = anim::CLIP_INFO().at("Jump").marks;
    const auto leap = std::find_if(marks.begin(), marks.end(), [](const anim::ClipMark& m) { return m.kind == "leap"; });
    if (a && a->time >= (leap != marks.end() ? leap->t : 0.7) + 0.14) {
      from = at;
      action = play("Mantle", {.fade = 0.2, .at = t0});
      hung = true;
      t = 0;
    }
    return;
  }
  // the body is where the two clips have it between them while one fades into the other
  at.lerpVectors(from, foot, min(1, t / (way == LedgeWay::hang ? 0.2 : 0.25)));
  if (a && a->time >= a->getClip()->duration - 1e-3) end(foot, 2.2 * K, 0.32 * K);
}
void LedgeClimb::end(const Vec3& foot, double up, double ahead) {
  at = foot.clone().addScaledVector(in, ahead);
  at.y += up;
  done = true;
  handEnd(f, Hand::L);
  handEnd(f, Hand::R);
  play("Idle", {.fade = 0});
}

void LedgeClimb::pose() {
  if (done || !action) return;
  for (const Side side : SIDES) legWithin(f, side);
  const double t = action->time, K = f.rig.K, w = way != LedgeWay::vault ? 0 : ease((t - 0.08) / 0.22) * (1 - ease((t - 0.95) / 0.3));
  // (the clips are faded into each other, and in from whatever the body was doing: the limbs between two are still limbs)
  if (w <= 0) {
    for (const Hand hand : SIDES) armWithin(f, hand);
    return;
  }
  f.object->updateWorldMatrix(true, true);
  for (const Hand hand : SIDES) {
    const double s = hand == Hand::L ? 1 : -1;
    Vec3 a = edge.clone().addScaledVector(in, 0.07 * K);
    a.x += in.z * s * 0.24 * K;
    a.z -= in.x * s * 0.24 * K;
    a.y += 0.03 * K;
    handTo(f, hand, a, w);
  }
}

}  // namespace fx::world
