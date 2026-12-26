#include "handle.h"

#include "combat.h"
#include "weapons.h"

namespace fx::anim {

namespace {
FootPose mixFoot(const FootPose& a, const FootPose& b, double k) {
  return {.x = lerp(a.x, b.x, k), .y = lerp(a.y, b.y, k), .z = lerp(a.z, b.z, k), .pitch = lerp(a.pitch, b.pitch, k), .yaw = lerp(a.yaw, b.yaw, k), .free = lerp(a.free, b.free, k), .knee = lerp(a.knee, b.knee, k), .along = lerp(a.along, b.along, k)};
}
}  // namespace

Pose mixPose(Pose& p, const Fn<void(Pose&)>& to, double k) {
  Pose o;
  // (posed for the same body, at the same thing)
  o.size = p.size, o.workplace = p.workplace, o.manner = p.manner, o.lens = p.lens;
  to(o);
  for (int i = 0; i < BONE_COUNT; i++) p.q[i].slerp(o.q[i], k);
  p.hipsOffset.lerp(o.hipsOffset, k);
  p.footL = mixFoot(p.footL, o.footL, k);
  p.footR = mixFoot(p.footR, o.footR, k);
  for (const Hand side : {L, R}) {
    const auto one = [&](const Opt<double>& a, const Opt<double>& b) { return a || b ? Opt<double>(lerp(orElse(a, p.curl[side]), orElse(b, o.curl[side]), k)) : std::nullopt; };
    p.index[side] = one(p.index[side], o.index[side]);
    p.thumb[side] = one(p.thumb[side], o.thumb[side]);
    p.curl[side] = lerp(p.curl[side], o.curl[side], k);
    const Opt<Reach> from = p.reachOf(side), &next = o.reachOf(side);
    if (from) p.reach(side, but(*from, [&](Reach& r) { r.mix *= next ? 1 : 1 - k; }));
    if (next) {
      const Reach there = but(*next, [&](Reach& r) { r.mix *= k; });
      from ? p.reachOver(side, there) : p.reach(side, there);
    }
    if (const auto& aim = o.grips[side]) p.grip(side, but(*aim, [&](GripAim& g) { g.mix *= k; }));
    else if (auto& own = p.grips[side]) own->mix *= 1 - k;
  }
  return o;
}

void stepTo(FootPose& f, const FootPose& a, const FootPose& b, double k, double lift) {
  f = mixFoot(a, b, k);
  f.y += hopOver(k, lift);
  f.pitch += 12 * sin(PI * k);
}

namespace {
struct Draw {
  Hand hand = R;
  /** The pose it ends in. */
  Fn<void(Pose&)> ready;
  /** Seconds: the hand has closed on the handle. It leaves for it at 0. */
  double on = 0;
  /** The thing comes out along its way, from when to when. */
  V2 out{};
  struct Via { V3 at{}; Toward elbow{}; V2 span{}; double roll = 0; };
  /** Carried clear through a point (from the chest joint, world axes) on the way to the ready pose: where a long blade leaves its scabbard. `roll` turns the forearm there (`Reach.roll`). */
  Opt<Via> via{};
  /**
   * Once it is clear, the way a blade swings round to where the ready pose has it: where its point goes, in turn,
   * the first as it leaves what kept it. `swung` is when it is round (default a tenth of a second before the hand
   * has settled), `whip` how far past the last it goes before it comes back to it, as a share of the last turn.
   */
  List<V3> swing{};
  /** And where its front (its edge, a shield's face) goes with that, a key to a key of `swing`: for a ready pose that says it. Left out, it is all the while where the ready pose has it. */
  List<V3> face{};
  Opt<double> swung{};
  double whip = 0;
  struct Home { Opt<Via> via{}; List<V3> swing{}; Opt<double> swung{}; };
  /**
   * Putting it away, the way home where that is not the way out backwards: a point to go through and a swing of its
   * own, both written as `via` and `swing` are (in the order of the draw), and when the blade is round. A draw that
   * cuts out and round at shoulder height comes home low, the point dropping past the knee to the mouth.
   */
  Opt<Home> home{};
  /** The body goes over into the ready pose, and the hand settles there. */
  V2 body{};
  V2 into{};
  /** When the thing is free of what kept it, and how long it then takes to be the hand's own, pointing where the swing or the ready pose has it. */
  double clear = 0;
  double free = 0.22;
  /** Where the elbow points with the hand on the handle, and at the end of the pull where that is elsewhere. */
  Toward elbow{};
  Toward elbowOut{};
  /** The side of the handle the wrist comes to (`Reach.from`). */
  Toward from{};
  /** How far the hand turns to lie along the handle (`Reach.hand`, default 1). Less for a thing an arm that hangs lies on as it comes, and which turns into the hand as it leaves. */
  Opt<double> lie{};
  /** The thing hangs in plain sight, outside whatever the outfit lays over the place: nothing is held aside for the hand. */
  bool bare = false;
  /** The trunk helps while the hand is at the handle: the chest turned (degrees, + to the character's left) and bowed, the hips turned the other way to bring the thing round, the shoulder rolled forward. */
  double turn = 0;
  double bow = 0;
  double hips = 0;
  double shoulder = 0;
  /**
   * The body makes room for the hand as it goes for the handle: the shoulder lifted to bring the elbow up behind the
   * thing (`shrug`, degrees), the weight onto the foot of the other side (`weigh`; 1 is all of it), the knees giving
   * by `dip` leg lengths.
   */
  double shrug = 0;
  double weight = 0;
  double dip = 0;
  /** The eyes go to it: pitch and yaw of the head. */
  Opt<V2> look{};
  /** The other hand steadies what keeps the thing: where it holds, in the thing's own axes. */
  Opt<V3> steady{};
  struct Meet { V3 at{}; Toward elbow{}; double roll = 0; };
  /** Where the other hand has nothing to steady, it waits here for the thing (from the chest joint, world axes) and goes on from here to its place in the ready pose. */
  Opt<Meet> meet{};
  /** Or it has no part in it, and swings against the turn of the trunk: its pose with the hand at the handle. */
  Opt<ArmPose> other{};
  struct Tilt { Bone bone; V3 to{}; };
  /**
   * What keeps the thing is turned to meet the hand that takes it, by the other hand where that holds it (`steady`):
   * the bone it hangs on and its turn at the full tilt (pitch, yaw and roll in degrees). A scabbard that hangs steep
   * is laid level, so the blade leaves it forward and not up past the face.
   */
  Opt<Tilt> tilt{};
  /** The feet go over to the ready pose in a step each: from when to when, left and right. Left out, they go with the body. */
  Opt<PerHand<V2>> steps{};
  /**
   * The other hand comes to its place in the ready pose later than the body goes over: from when to when. For a
   * blade that is turned over before the body on its way up, where a fist that rose with the body would be in its way.
   */
  Opt<V2> wait{};
};

/** With `back` the other hand is on what keeps the thing before that comes, and not only until it has left. */
Drawn draw(const Draw& o) {
  const Hand H = o.hand, O = other(H);
  const Curve go = curve({{0, 0}, {o.on * 0.3, 0.12}, {o.on * 0.85, 0.96}, {o.on, 1}});
  const double isRound = orElse(o.swung, o.into[1] - 0.1);
  const Curve past = o.whip != 0 ? curve({{o.clear, 0}, {isRound, 1 + o.whip}, {isRound + 0.22, 1}}) : Curve();
  return [=](Pose& p, double x, double care, bool back) {
    stand(p);
    const FootPose wasL = p.footL, wasR = p.footR;
    const Pose to = mixPose(p, o.ready, smoothstep(o.body[0], o.body[1], x));
    const Draw::Home* home = back && o.home ? &*o.home : nullptr;
    const Opt<Draw::Via>& via = home && home->via ? home->via : o.via;
    const List<V3>& swing = home && !home->swing.empty() ? home->swing : o.swing;
    if (o.steps) {
      // a step with each foot, the hips over the one that stands and giving as the other lands
      const auto [l0, l1] = o.steps->L;
      const auto [r0, r1] = o.steps->R;
      const double kl = smoothstep(l0, l1, x), kr = smoothstep(r0, r1, x);
      stepTo(p.footL, wasL, to.footL, kl);
      stepTo(p.footR, wasR, to.footR, kr);
      // the weight is on the other foot before one leaves the ground, and comes back as it lands
      const double onL = pulse(x, max(0, r0 - 0.14), r0 + 0.04, r1 - 0.08, r1 + 0.08), onR = pulse(x, max(0, l0 - 0.14), l0 + 0.04, l1 - 0.08, l1 + 0.08);
      p.hipsOffset.x += 0.085 * (onL - onR);
      p.hipsOffset.z += (to.footL.z - wasL.z) * 0.3 * onL * kl + (to.footR.z - wasR.z) * 0.3 * onR * kr;
      p.hipsOffset.y -= 0.014 * (pulse(x, l1 - 0.06, l1 + 0.02, l1 + 0.04, l1 + 0.2) + pulse(x, r1 - 0.06, r1 + 0.02, r1 + 0.04, r1 + 0.2));
    }
    // the other hand on what keeps the thing: there before the hand that takes it, and until the thing has left
    const double hold = o.steady ? smoothstep(0.02, o.on * 0.6, x) * (1 - (back ? smoothstep(o.clear + 0.12, o.into[1], x) : smoothstep(o.out[1] - 0.02, o.out[1] + 0.22, x))) : 0;
    if (o.tilt) {
      // laid level as the hand comes for it; let go once the thing is out, it swings back and hangs still
      const auto& [bone, lay] = *o.tilt;
      const double since = x - o.out[1], up = smoothstep(o.on * 0.35, o.on * 0.9, x);
      const double tilt = back ? up * (1 - smoothstep(o.clear + 0.2, o.into[1] - 0.05, x)) : since < 0 ? up : exp(-6 * since) * cos(9 * since) * (1 - smoothstep(o.into[1] - 0.25, o.into[1], x));
      p.q[bone] = ypr(lay[0] * tilt, lay[1] * tilt, lay[2] * tilt);
      // the hand that has drawn is still where the blade left: by what kept it as it was held, not as it swings
      if (!back && since > 0) p.carryTurn = Pose::CarryTurn{bone, ypr(lay[0], lay[1], lay[2])};
    }
    p.aside = o.bare ? 0 : heldAside(x, o.on * 0.1, o.on * 0.75, o.out[1] + 0.04);
    const Opt<Reach>& ready = to.reachOf(H);
    const double grab = smoothstep(o.on - 0.09, o.on + 0.02, x);
    const double out = smoothstep(o.out[0], o.out[1], x);
    const double held = 1 - smoothstep(o.clear, o.clear + o.free, x);
    const double settled = smoothstep(o.into[0], o.into[1], x);
    // the trunk goes with the hand to the handle and comes away as the thing comes out
    // putting it away the trunk is over the mouth before the point comes to it
    const double lean = back && o.home ? pulse(x, 0, o.on * 0.75, o.out[1] + 0.08, o.out[1] + 0.42) : pulse(x, 0, o.on * 0.75, o.out[1] - 0.12, o.out[1] + 0.25);
    const double twist = (o.turn - o.hips) * 0.5 * lean;
    p.q[Hips].premultiply(ry(o.hips * lean));
    p.q[Spine].premultiply(ry(twist)).multiply(rx(o.bow * 0.5 * lean));
    p.q[Chest].premultiply(ry(twist)).multiply(rx(o.bow * 0.5 * lean));
    const double s = H == L ? -1 : 1;
    p.q[sided(H, LeftShoulder)].premultiply(ry(s * o.shoulder * lean)).multiply(rz(-s * o.shrug * lean));
    weigh(p, s * o.weight * lean);
    p.hipsOffset.y -= o.dip * lean;
    if (o.look) {
      // a glance at it on the way out; putting it away, the eyes stay on the mouth until the point is in
      const double last = via ? via->span[1] : o.out[1];
      const double see = pulse(x, 0, o.on * 0.6, lerp(o.out[0], last - 0.1, care), lerp(o.out[1], last + 0.15, care)) * lerp(0.4, 1, care);
      const auto [down, aside] = *o.look;
      p.q[Neck].multiply(ypr(down * 0.4 * see, aside * 0.4 * see, 0));
      p.q[Head].multiply(ypr(down * 0.6 * see, aside * 0.6 * see, 0));
    }
    List<Reach> list{{.space = "carry", .out = out, .hand = o.lie, .from = o.from, .elbow = o.elbow && o.elbowOut ? Toward(mix3(o.elbow.v, o.elbowOut.v, out)) : o.elbow, .mix = go(x)}};
    if (via) list.push_back({.at = via->at, .space = "body", .hand = held, .from = o.from, .elbow = via->elbow, .roll = via->roll, .mix = smoothstep(via->span[0], via->span[1], x)});
    if (ready) list.push_back(but(*ready, [&](Reach& r) { r.hand = held, r.mix = settled; }));
    else for (Reach& r : list) r.mix *= 1 - settled;
    p.reach(H, list[0]);
    p.over[H].assign(list.begin() + 1, list.end());
    // the fingers open on the way to the handle and close on it
    const double open = pulse(x, 0.04, o.on * 0.6, o.on - 0.1, o.on), shut = to.curl[H];
    const Opt<double>& index = to.index[H];
    p.fingers(H, lerp(lerp(0.45, 0.14, open), shut, grab), index ? Opt<double>(lerp(shut, *index, settled)) : std::nullopt);
    // in line with what keeps it until it is clear, then round to where the ready pose points it
    const Opt<GripAim>& end = to.grips[H];
    if (!swing.empty()) {
      List<V3> keys = swing;
      if (end && end->up.isAt()) keys.push_back(end->up.v);
      const int n = int(keys.size());
      // past the last by a share of the last turn, and back; home in one even turn
      const double w = home && !home->swing.empty() ? smoothstep(o.clear, orElse(home->swung, isRound), x) : o.whip != 0 ? past(x) : smoothstep(o.clear, isRound, x);
      const double f = min(w, 1) * (n - 1) + max(0, w - 1);
      const int i = max(0, min(n - 2, toInt(floor(f))));
      GripAim aim{.up = n > 1 ? mix3(keys[i], keys[i + 1], f - i) : keys[0], .mix = end ? 1 : pulse(x, o.clear - 0.1, o.clear, o.into[0] + 0.1, o.into[1]), .stowed = held};
      if (end && end->fwd.isAt()) {
        const auto face = [&](int j) { return j < int(o.face.size()) ? o.face[j] : end->fwd.v; };
        aim.fwd = mix3(face(i), face(i + 1), f - i), aim.firm = end->firm;
      }
      p.grip(H, aim);
    } else {
      GripAim aim;
      if (end) aim = *end, aim.mix = settled;
      aim.stowed = held;
      p.grip(H, aim);
    }
    if (o.wait) {
      const Opt<Reach>& at = to.reachOf(O);
      if (Opt<Reach>& up = p.reachOf(O); up && at) up->mix = at->mix * smoothstep((*o.wait)[0], (*o.wait)[1], x);
    }
    if (o.steady) {
      const Opt<Reach> next = p.reachOf(O);
      p.reach(O, {.at = *o.steady, .space = "carry", .hand = -smoothstep(0.5, 1, hold), .mix = hold});
      p.over[O].clear();
      if (next) p.reachOver(O, but(*next, [&](Reach& r) { r.mix *= 1 - hold; }));
      p.curl[O] = lerp(p.curl[O], 0.85, hold);
    } else if (o.meet) {
      // up before the body while the other hand is still at the handle, and on to the thing as it comes
      const Opt<Reach> next = p.reachOf(O);
      p.reach(O, {.at = o.meet->at, .space = "body", .elbow = o.meet->elbow, .roll = o.meet->roll, .mix = smoothstep(0.02, o.on * 1.1, x) * (next ? 1 : 1 - settled)});
      p.over[O].clear();
      if (next) p.reachOver(O, *next);
    } else if (o.other) {
      // its move away from hanging, on top of what the ready pose asks of that arm: the draw ends in that pose
      Pose moved, hanging;
      moved.arm(O, mixArm(REST, *o.other, pulse(x, 0.06, o.on, o.out[1] - 0.04, o.out[1] + 0.42)));
      hanging.arm(O, REST);
      for (const Bone part : {LeftShoulder, LeftUpperArm, LeftLowerArm, LeftHand}) {
        const Bone n = sided(O, part);
        p.q[n].premultiply(hanging.q[n].invert()).premultiply(moved.q[n]);
      }
    }
  };
}

const Drawn& sword() {
  static const Drawn d = draw({
    .hand = R,
    .ready = [](Pose& p) { guardArmed(p); },
    .on = 0.36,
    .out = {0.42, 0.72},
    .via = Draw::Via{.at = {0.34, 0.2, 0.5}, .elbow = {0.9, -0.4, -0.3}, .span = {0.72, 0.96}},
    .swing = {{0.4, -0.35, -0.85}, {0.95, -0.15, 0.1}, {0.45, 0.15, 0.9}, {-0.1, 0.55, 0.85}},
    .swung = 1.12,
    .whip = 0.25,
    .home = Draw::Home{.via = Draw::Via{.at = {0.12, -0.06, 0.4}, .elbow = {0.6, -1, -0.2}, .span = {0.72, 0.94}}, .swing = {{0.4, -0.35, -0.85}, {0.3, -0.9, -0.25}, {0.1, -0.62, 0.78}}, .swung = 1.16},
    .body = {0.3, 1.1},
    .into = {0.74, 1.22},
    .clear = 0.72,
    .free = 0.14,
    .elbow = {0.7, -0.3, 0.9},
    .elbowOut = {0.9, -0.5, -0.3},
    .from = "arm",
    .turn = 22,
    .bow = 12,
    .hips = -8,
    .shoulder = 18,
    .look = V2{22, 24},
    .steady = V3{0, 0.17, 0},
    .tilt = Draw::Tilt{LeftHipGear, {34, -18, 0}},
    .steps = PerHand<V2>{.L = {0.06, 0.34}, .R = {0.44, 0.72}},
  });
  return d;
}

const Drawn& gun() {
  static const Drawn d = draw({
    .hand = R,
    .ready = [](Pose& p) { pistol(p, 0, 0); },
    .on = 0.24,
    .out = {0.28, 0.42},
    .body = {0.3, 0.78},
    .into = {0.4, 0.8},
    .clear = 0.42,
    .elbow = {0.5, -0.2, -1},
    .from = {0.1, 1, -0.3},
    .turn = -5,
    .shoulder = -8,
    .shrug = 10,
    .weight = 0.45,
    .dip = 0.012,
    .look = V2{12, -16},
    .meet = Draw::Meet{.at = {0.02, 0.0, 0.2}, .elbow = {0.7, -1, -0.2}, .roll = 40},
  });
  return d;
}

// A dagger hangs at the hip of the hand that draws it, hilt up and raked forward. The hand is turned over to take it,
// thumb down to the guard and the elbow out behind, so that the blade leaves past the thumb as it does a fist
// that fights with it; it is lifted its own length, which is all there is to clear, and turned up into the guard.
const Draw& KNIFE() {
  static const Draw d{
    .hand = R,
    .ready = [](Pose& p) { guardArmed(p); },
    .on = 0.3,
    .out = {0.36, 0.5},
    // turned over before the belly, palm down, on its way up: the blade comes round with the fist, its point across the front and never at the body
    .via = Draw::Via{.at = {0.11, -0.03, 0.24}, .elbow = {1, -0.4, -0.3}, .span = {0.5, 0.72}, .roll = -80},
    .swing = {{-0.1, -0.9, -0.42}, {0.4, -0.9, -0.05}, {0.9, -0.35, 0.1}, {0.85, 0.5, 0.2}},
    .swung = 0.94,
    .body = {0.34, 0.94},
    .into = {0.64, 0.98},
    .clear = 0.5,
    .free = 0.06,
    // the elbow behind and out, the wrist at the outer back of the hilt: as far as a forearm turns, and no further
    .elbow = {0.5, 0, 1},
    .from = {0.7, 0, -0.7},
    .turn = -6,
    .shoulder = -6,
    .shrug = 12,
    .dip = 0.01,
    .look = V2{10, -14},
    .other = rest({.raise = -62, .swing = 8}),
    .steps = PerHand<V2>{.L = {0.04, 0.3}, .R = {0.6, 0.84}},
    .wait = V2{0.74, 1.02},
  };
  return d;
}
const Drawn& knife() {
  static const Drawn d = draw(KNIFE());
  return d;
}

/** The same draw for the hand of the other side. */
Draw otherSide(const Draw& d) {
  Draw o = d;
  o.hand = other(d.hand);
  for (List<V3>* keys : {&o.swing, &o.face}) for (V3& v : *keys) v[0] = -v[0];
  return o;
}

// A dagger from each hip, both hands at once: each arm as the one alone, over a trunk that leans to neither.
const Drawn& pair() {
  static const Drawn d = [] {
    const Draw each = but(KNIFE(), [](Draw& e) { e.turn = 0, e.shoulder = -4, e.shrug = 8, e.look = V2{12, 0}, e.other = {}, e.wait = {}; });
    return Drawn([right = draw(each), left = draw(otherSide(each))](Pose& p, double x, double care, bool back) {
      Pose o;
      o.size = p.size, o.workplace = p.workplace, o.manner = p.manner, o.lens = p.lens;
      left(o, x, care, back);
      right(p, x, care, back);
      for (const Bone part : {LeftShoulder, LeftUpperArm, LeftLowerArm, LeftHand}) p.q[part] = o.q[part];
      p.reachOf(L) = o.reachOf(L);
      p.over[L] = o.over[L];
      p.grips[L] = o.grips[L];
      p.fingers(L, o.curl[L], o.index[L], o.thumb[L]);
    });
  }();
  return d;
}

// The scabbard on the back is a cup for the point with an open tray above it (parts/back.cpp): the hilt is pulled up
// along the tray as far as an arm goes, which clears the cup, the blade is lifted out of the tray with its point
// let down behind the shoulder, and brought forward past the ear into the guard. Putting away it is laid in the tray
// and slid home.
const Drawn& back() {
  static const Drawn d = draw({
    .hand = R,
    .ready = [](Pose& p) { guardArmed(p); },
    .on = 0.42,
    .out = {0.48, 0.7},
    .via = Draw::Via{.at = {0.3, 0.3, 0.38}, .elbow = {0.8, 0, -0.3}, .span = {0.68, 1.0}},
    .swing = {{-0.5, -0.55, -0.65}, {0.1, 0.5, -0.85}, {0.12, 1, 0.1}},
    .body = {0.56, 1.26},
    .into = {1.02, 1.38},
    .clear = 0.7,
    .elbow = {0.8, 0.6, 0.2},
    .from = {0.2, 0.4, 1},
    .turn = -8,
    .bow = 10,
    .look = V2{8, 14},
    // the other hand at the baldric where it crosses the body
    .meet = Draw::Meet{.at = {0.05, -0.1, 0.15}, .elbow = {0.7, -1, -0.2}, .roll = 30},
    // tugged a little forward and out over the shoulder, so the hilt is beside the head and not behind it
    .tilt = Draw::Tilt{BackGear, {14, 0, 10}},
  });
  return d;
}
}  // namespace

void carried(Pose& p) {
  stand(p);
  p.fingers(R, 0.6);
}

namespace {
// behind the hip, where an arm that hangs all but has it: the hand lies on the thing as it comes, lifts it off and lets the arm hang with it
const Drawn& hung() {
  static const Drawn d = draw({
    .hand = R,
    .ready = carried,
    .on = 0.34,
    .out = {0.4, 0.6},
    .body = {0.5, 0.95},
    .into = {0.64, 1.02},
    .clear = 0.6,
    .free = 0.3,
    .elbow = {0.6, -0.3, -1},
    .elbowOut = {0.8, 0.1, -1},
    .lie = 0.3,
    .bare = true,
    .turn = -10,
    .bow = 2,
    .hips = 3,
    .shoulder = -10,
    .shrug = 8,
    .weight = 0.5,
    .dip = 0.005,
    .look = V2{24, -50},
    .other = ArmPose{.raise = -66, .swing = 5, .twist = -6, .elbow = 32},
  });
  return d;
}
}  // namespace

void heldSlate(Pose& p) {
  stand(p);
  // where the slate's top and its face go, and its hand from the chest: `TakeNotes`' own, mirrored
  const V3 top{0.21, 0.57, 0.79}, face{-0.15, 0.82, -0.55};
  const auto at = [&](double x, double y, double z) { return V3{-0.02 + (-0.96 * x - 0.21 * y + 0.15 * z) / p.size, -0.04 + (0.57 * y + 0.82 * z) / p.size, 0.285 + (-0.26 * x + 0.79 * y - 0.55 * z) / p.size}; };
  p.arm(R, rest({.shrug = 3, .wrist = V3{45, 0, 0}}));
  p.reach(R, {.at = at(-0.05, -0.02, 0.0096), .space = "body", .point = "grip", .elbow = {0.7, -1, -0.1}, .roll = 88});
  p.grip(R, {.up = top, .fwd = face, .flat = 1});
  p.fingers(R, 0.08);
  p.head(20, -7, 0);
}

namespace {
// in a sleeve behind the hip, its face out: the hand comes in level from the front of it, its back to the hip and its
// fingers toward the spine behind the slate, lifts it out and turns it up before the body as it comes round
const Drawn& slate() {
  static const Drawn d = draw({
    .hand = R,
    .ready = heldSlate,
    .on = 0.5,
    .out = {0.56, 0.8},
    // out round the side of the body on the open hand, as a tray is carried, and in before the belly
    .via = Draw::Via{.at = {0.37, -0.1, 0.06}, .elbow = {0.2, -1, -0.3}, .span = {0.78, 1.1}, .roll = 80},
    .body = {0.7, 1.4},
    .into = {1.02, 1.56},
    .clear = 0.8,
    .free = 0.3,
    .elbow = {0.6, -0.6, 0.5},
    .elbowOut = {0.8, -0.6, 0.1},
    .from = {0.77, 0, 0.64},
    .bare = true,
    .turn = -12,
    .bow = 2,
    .hips = 4,
    .shoulder = -10,
    .weight = 0.5,
    .dip = 0.005,
    .look = V2{26, -52},
    .other = ArmPose{.raise = -66, .swing = 6, .twist = -6, .elbow = 34},
  });
  return d;
}

/** A stance as the pose a draw ends in: the one place each of its hands goes to is where a draw looks for it. */
Fn<void(Pose&)> stance(Str name) {
  return [name](Pose& p) {
    WEAPONS().at(name).fn(p, 0, 0);
    for (const Hand side : {L, R}) {
      auto& over = p.over[side];
      if (over.empty()) continue;
      const Reach r = over.front();
      over.erase(over.begin());
      p.reach(side, r);
    }
  };
}

// An axe in its ring behind the hip hangs as what is on the belt does and is lifted off as that is, some way up its haft;
// from there it comes up at the side of the body, its head going forward over the fist into the guard.
const Drawn& axe() {
  static const Drawn d = draw({
    .hand = R,
    .ready = [](Pose& p) { guardArmed(p); },
    .on = 0.32,
    .out = {0.38, 0.54},
    .via = Draw::Via{.at = {0.42, -0.2, 0.12}, .elbow = {0.6, -0.5, -1}, .span = {0.54, 0.8}},
    .swing = {{0.1, 0.9, -0.2}, {0.2, 1, 0.3}},
    .body = {0.36, 1.0},
    .into = {0.7, 1.08},
    .clear = 0.54,
    .free = 0.2,
    .elbow = {0.6, -0.3, -1},
    .elbowOut = {0.8, 0.1, -1},
    .lie = 0.3,
    .bare = true,
    .turn = -10,
    .bow = 4,
    .hips = 3,
    .shoulder = -10,
    .shrug = -4,
    .weight = 0.3,
    .dip = 0.024,
    .look = V2{20, -40},
    .steps = PerHand<V2>{.L = {0.06, 0.32}, .R = {0.56, 0.82}},
  });
  return d;
}

// A shield on its strap across the back is hitched round to the side of the arm that carries it, by the other hand at the
// strap; the arm goes behind the back to the bar, low, and brings the board out round its own side with its face outward all the way.
const Drawn& shield() {
  static const Drawn d = draw({
    .hand = L,
    .ready = stance("CarryShield"),
    .on = 0.42,
    .out = {0.46, 0.62},
    .via = Draw::Via{.at = {0.5, -0.2, -0.08}, .elbow = {0.7, -0.4, -1}, .span = {0.58, 0.88}},
    .swing = {{0, 1, -0.1}, {0.05, 1, 0}},
    .face = {{0.1, 0, -1}, {0.95, 0, -0.3}},
    .body = {0.5, 1.15},
    .into = {0.84, 1.28},
    .clear = 0.6,
    .free = 0.35,
    .elbow = {1, -1, 0},
    .lie = 0.0,
    .bare = true,
    .turn = 14,
    .bow = 6,
    .hips = -4,
    .shoulder = 6,
    .weight = 0.4,
    .dip = 0.008,
    .look = V2{10, 30},
    .meet = Draw::Meet{.at = {0.02, -0.02, 0.17}, .elbow = {0.7, -1, -0.2}, .roll = 30},
    .tilt = Draw::Tilt{BackGear, {24, -10, 45}},
  });
  return d;
}

// A staff slung over the other shoulder stands its foot behind the hip of the hand that takes it: unhooked backwards,
// swung upright as it comes round the side, and carried.
const Drawn& pole() {
  static const Drawn d = draw({
    .hand = R,
    .ready = stance("CarryStaff"),
    .on = 0.36,
    .out = {0.42, 0.6},
    .via = Draw::Via{.at = {0.42, -0.22, 0}, .elbow = {0.5, -0.5, -1}, .span = {0.58, 0.9}},
    .swing = {{0.5, 0.86, 0}, {0.1, 1, -0.05}},
    .body = {0.46, 1.1},
    .into = {0.82, 1.24},
    .clear = 0.58,
    .free = 0.3,
    .elbow = {0.6, -0.3, -1},
    .lie = 0.5,
    .bare = true,
    .turn = -12,
    .bow = 3,
    .hips = 4,
    .shoulder = -10,
    .weight = 0.4,
    .look = V2{16, -36},
    .meet = Draw::Meet{.at = {0.06, -0.06, 0.16}, .elbow = {0.7, -1, -0.2}, .roll = 30},
  });
  return d;
}

// A crossbow hangs nose down with its butt over the shoulder: taken by the grip from above, lifted, and brought round on
// the outside with the arm out and its palm down, the nose going round from the ground to ahead. (Straight over the
// shoulder the hand would pass so near the joint that the arm turns inside out.)
const Drawn& crossbow() {
  static const Drawn d = draw({
    .hand = R,
    .ready = stance("CarryCrossbow"),
    .on = 0.44,
    .out = {0.5, 0.7},
    .via = Draw::Via{.at = {0.48, 0.34, 0.24}, .elbow = {0.6, -0.8, 0.2}, .span = {0.6, 1.04}},
    .swing = {{0, 0.3, 1}, {0.05, 0.4, 0.9}, {-0.1, 0.8, 0.5}},
    .face = {{-0.25, -1, -0.1}, {-0.95, -0.3, 0.1}, {-0.65, -0.15, 0.75}},
    .body = {0.56, 1.26},
    .into = {1.0, 1.42},
    .clear = 0.7,
    .free = 0.5,
    .elbow = {0.6, 0.9, 0.2},
    .lie = 0.4,
    .turn = -8,
    .bow = 10,
    .shoulder = 10,
    .look = V2{8, 14},
    .meet = Draw::Meet{.at = {0.05, -0.12, 0.2}, .elbow = {0.7, -1, -0.2}, .roll = 30},
    .tilt = Draw::Tilt{BackGear, {10, 0, 8}},
  });
  return d;
}

ClipCarry carryAt(List<CarryId> points, List<Str> holds, Hand hand = R, bool both = false) { return {.hand = hand, .points = std::move(points), .holds = std::move(holds), .both = both}; }
template <class T> List<Str> words(const T& all) { return List<Str>(std::begin(all), std::end(all)); }
}  // namespace

PoseFn away(const Drawn& d, const List<V2>& keys, double care) {
  const Curve x = curve(keys);
  return [=](Pose& p, double t) { d(p, x(t), care, true); };
}

const Named<ClipDef>& HANDLE() {
  static const Named<ClipDef> all = [] {
    Named<ClipDef> d;
    d["DrawSword"] = {.label = "Draw sword", .group = "Fight", .duration = 1.4, .loop = false,
      .carry = carryAt({"hipL"}, {"sword", "mace"}), .into = "Guard",
      .fn = [](Pose& p, double t) { sword()(p, t, 0, false); }};
    d["DrawCut"] = {.label = "Draw and cut", .group = "Fight", .duration = 1.7, .loop = false,
      .carry = carryAt({"hipL"}, {"sword"}), .into = "Guard",
      .fn = [] {
        // the blade is not brought to a guard and then used: it leaves the mouth of the scabbard already on its way, goes flat across
        // in front of the chest over a long step, and is held there a moment before it comes back to the guard
        const Curve x = curve({{0, 0}, {0.12, 0.1}, {0.32, 0.36}, {0.4, 0.44}, {0.58, 0.66}, {0.7, 0.72}, {1.7, 0.72}});
        const Curve swing = curve({{0, 0}, {0.5, 0}, {0.58, 0.18}, {0.66, 0.88}, {0.72, 1.04}, {0.86, 1}, {1.7, 1}});
        const auto cut = [=](Pose& p, double t) {
          const V3 A{-0.1, 0.02, 0.5}, B{0.12, 0.13, 0.68}, C{0.5, 0.16, 0.34};
          const double s = swing(t), on = clamp(s, 0, 1);
          const V3 two = mix3(mix3(A, B, on), mix3(B, C, on), on);
          stand(p);
          p.hips(0, -0.17 * smoothstep(0.42, 0.7, t), 0.16 * smoothstep(0.42, 0.76, t), 8, lerp(20, -26, on), 0);
          p.spine(9, lerp(18, -30, s), 0);
          p.head(-6, lerp(-20, 44, on), 0);
          p.arm(R, rest({.shrug = 5}));
          p.reach(R, {.at = two, .space = "body", .elbow = {lerp(0.4, 0.7, on), -1, -0.2}, .roll = lerp(-62, -30, on)});
          p.grip(R, swung(mix3(mix3({0.95, -0.12, 0.2}, {0.35, 0, 1.2}, on), mix3({0.35, 0, 1.2}, {-0.72, 0.1, 0.7}, on), on), {0, -1, 0}));
          // the other hand has drawn the scabbard back from the blade, and stays with it
          p.arm(L, mixArm(REST, {.raise = -58, .swing = -26, .twist = 6, .elbow = 74}, 1));
          p.fingers(R, 1).fingers(L, 0.8);
          p.foot(L, {.x = 0.07, .y = hopOver((t - 0.42) / 0.24, 0.06), .z = 0.02 + 0.55 * smoothstep(0.42, 0.66, t), .yaw = 4});
          p.foot(R, {.x = -0.1, .z = -0.13 * smoothstep(0.3, 0.5, t), .pitch = 30 * on, .yaw = 34});
        };
        return [=](Pose& p, double t) {
          sword()(p, x(t), 0, false);
          const double k = smoothstep(0.42, 0.62, t);
          if (k > 0) mixPose(p, [&](Pose& o) { cut(o, t); }, k);
          const double home = smoothstep(1.16, 1.6, t);
          if (home > 0) {
            mixPose(p, [](Pose& o) { guardArmed(o); }, home);
            p.footL.y = max(p.footL.y, hopOver((t - 1.2) / 0.32, 0.05));
          }
        };
      }()};
    d["SheatheSword"] = {.label = "Sheathe sword", .group = "Fight", .duration = 2.1, .loop = false,
      .carry = carryAt({"hipL"}, {"sword", "mace"}), .from = "Guard",
      .fn = away(sword(), {{0, 1.4}, {0.5, 0.92}, {1.05, 0.72}, {1.45, 0.41}, {1.62, 0.3}, {2.1, 0}})};
    d["DrawPistol"] = {.label = "Draw pistol", .group = "Ranged", .duration = 0.9, .loop = false,
      .carry = carryAt({"hipR", "thighR"}, {"pistol"}), .into = "AimPistol",
      .fn = [](Pose& p, double t) { gun()(p, t, 0, false); }};
    d["HolsterPistol"] = {.label = "Holster pistol", .group = "Ranged", .duration = 1.4, .loop = false,
      .carry = carryAt({"hipR", "thighR"}, {"pistol"}), .from = "AimPistol",
      .fn = away(gun(), {{0, 0.9}, {0.5, 0.44}, {0.85, 0.29}, {1.0, 0.2}, {1.4, 0}})};
    d["BeltTake"] = {.label = "Take from the belt", .group = "Act", .duration = 1.1, .loop = false,
      .carry = carryAt({"hipR"}, words(HUNG)),
      .fn = [](Pose& p, double t) { hung()(p, t, 0.5, false); }};
    d["BeltPut"] = {.label = "Hang on the belt", .group = "Act", .duration = 1.5, .loop = false,
      .carry = carryAt({"hipR"}, words(HUNG)),
      .fn = away(hung(), {{0, 1.1}, {0.4, 0.72}, {0.74, 0.6}, {1.0, 0.38}, {1.14, 0.28}, {1.5, 0}})};
    d["SlateTake"] = {.label = "Take slate from its sleeve", .group = "Act", .duration = 1.65, .loop = false,
      .carry = carryAt({"hipR"}, words(SLEEVED)),
      .fn = [](Pose& p, double t) { slate()(p, t, 0.6, false); }};
    d["SlatePut"] = {.label = "Put slate in its sleeve", .group = "Act", .duration = 2.05, .loop = false,
      .carry = carryAt({"hipR"}, words(SLEEVED)),
      .fn = away(slate(), {{0, 1.65}, {0.62, 1.04}, {1.06, 0.8}, {1.4, 0.5}, {1.54, 0.4}, {2.05, 0}})};
    d["DrawDagger"] = {.label = "Draw dagger", .group = "Fight", .duration = 1.05, .loop = false,
      .carry = carryAt({"hipR"}, {"dagger"}), .into = "Guard",
      .fn = [](Pose& p, double t) { knife()(p, t, 0, false); }};
    d["SheatheDagger"] = {.label = "Sheathe dagger", .group = "Fight", .duration = 1.6, .loop = false,
      .carry = carryAt({"hipR"}, {"dagger"}), .from = "Guard",
      .fn = away(knife(), {{0, 1.05}, {0.5, 0.6}, {0.95, 0.5}, {1.15, 0.34}, {1.28, 0.25}, {1.6, 0}})};
    d["DrawBack"] = {.label = "Draw from the back", .group = "Fight", .duration = 1.45, .loop = false,
      .carry = carryAt({"backR"}, {"sword"}), .into = "Guard",
      .fn = [](Pose& p, double t) { back()(p, t, 0, false); }};
    d["SheatheBack"] = {.label = "Sheathe on the back", .group = "Fight", .duration = 2.2, .loop = false,
      .carry = carryAt({"backR"}, {"sword"}), .from = "Guard",
      .fn = away(back(), {{0, 1.45}, {0.55, 0.98}, {1.15, 0.7}, {1.55, 0.47}, {1.72, 0.34}, {2.2, 0}}, 0.5)};
    d["DrawDaggers"] = {.label = "Draw two daggers", .group = "Fight", .duration = 1.05, .loop = false,
      .carry = carryAt({"hipR"}, {"dagger"}, R, true), .into = "Guard",
      .fn = [](Pose& p, double t) { pair()(p, t, 0, false); }};
    d["SheatheDaggers"] = {.label = "Sheathe two daggers", .group = "Fight", .duration = 1.6, .loop = false,
      .carry = carryAt({"hipR"}, {"dagger"}, R, true), .from = "Guard",
      .fn = away(pair(), {{0, 1.05}, {0.5, 0.6}, {0.95, 0.5}, {1.15, 0.34}, {1.28, 0.25}, {1.6, 0}})};
    d["DrawAxe"] = {.label = "Draw axe", .group = "Fight", .duration = 1.15, .loop = false,
      .carry = carryAt({"hipR"}, {"axe"}), .into = "Guard",
      .fn = [](Pose& p, double t) { axe()(p, t, 0, false); }};
    d["StowAxe"] = {.label = "Hang up axe", .group = "Fight", .duration = 1.7, .loop = false,
      .carry = carryAt({"hipR"}, {"axe"}), .from = "Guard",
      .fn = away(axe(), {{0, 1.15}, {0.62, 0.55}, {0.94, 0.535}, {1.2, 0.36}, {1.34, 0.26}, {1.7, 0}})};  // (the foot is down before the hand looks for the ring)
    d["DrawShield"] = {.label = "Take shield from the back", .group = "Fight", .duration = 1.35, .loop = false,
      .carry = carryAt({"backL"}, {"shield"}, L), .into = "CarryShield",
      .fn = [](Pose& p, double t) { shield()(p, t, 0, false); }};
    d["StowShield"] = {.label = "Sling shield on the back", .group = "Fight", .duration = 2.1, .loop = false,
      .carry = carryAt({"backL"}, {"shield"}, L), .from = "CarryShield",
      .fn = away(shield(), {{0, 1.35}, {0.6, 0.84}, {1.15, 0.6}, {1.5, 0.46}, {1.66, 0.34}, {2.1, 0}}, 0.4)};
    d["DrawStaff"] = {.label = "Take staff from the back", .group = "Fight", .duration = 1.35, .loop = false,
      .carry = carryAt({"backR"}, {"staff"}), .into = "CarryStaff",
      .fn = [](Pose& p, double t) { pole()(p, t, 0, false); }};
    d["StowStaff"] = {.label = "Sling staff on the back", .group = "Fight", .duration = 1.95, .loop = false,
      .carry = carryAt({"backR"}, {"staff"}), .from = "CarryStaff",
      .fn = away(pole(), {{0, 1.35}, {0.55, 0.84}, {1.05, 0.58}, {1.4, 0.4}, {1.55, 0.28}, {1.95, 0}}, 0.5)};
    d["DrawCrossbow"] = {.label = "Take crossbow from the back", .group = "Ranged", .duration = 1.5, .loop = false, .sized = true,
      .carry = carryAt({"backR"}, {"crossbow"}), .into = "CarryCrossbow",
      .fn = [](Pose& p, double t) { crossbow()(p, t, 0, false); }};
    d["StowCrossbow"] = {.label = "Sling crossbow on the back", .group = "Ranged", .duration = 2.3, .loop = false, .sized = true,
      .carry = carryAt({"backR"}, {"crossbow"}), .from = "CarryCrossbow",
      .fn = away(crossbow(), {{0, 1.5}, {0.6, 1.02}, {1.2, 0.7}, {1.6, 0.48}, {1.76, 0.36}, {2.3, 0}}, 0.5)};
    return d;
  }();
  return all;
}

}  // namespace fx::anim
