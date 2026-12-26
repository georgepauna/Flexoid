#include "aim.h"

#include "../anim/clips.h"
#include "../anim/limits.h"
#include "../core/math.h"
#include "legs.h"

namespace fx::world {

namespace {

/** The clips that have a gun or a crossbow on its line: its nose is what is aimed. */
constexpr const char* BARREL[] = {"AimPistol", "FirePistol", "AimRifle", "FireRifle", "AimKneel", "FireKneel", "AimCrossbow", "ShootCrossbow", "AimBehind", "ShootBehind", "AimGun", "FireGun", "ShoulderFire", "DownFire", "ViewFire", "ViewFireAim"};

constexpr Bone ARMS[] = {LeftUpperArm, RightUpperArm}, HANDS[] = {LeftHand, RightHand};

/** The way of a line: `yaw` degrees to the left of straight ahead and `pitch` up. */
Vec3 ahead(double yaw, double pitch) {
  const double y = yaw * DEG, p = pitch * DEG;
  return {sin(y) * cos(p), sin(p), cos(y) * cos(p)};
}
/** Upright along it. */
Quat along(double yaw, double pitch) {
  const double y = yaw * DEG;
  const Vec3 fwd = ahead(yaw, pitch), side(cos(y), 0, -sin(y));
  return Quat().setFromRotationMatrix(Mat4().makeBasis(side, Vec3().crossVectors(fwd, side), fwd));
}

/** Past so much to a side a target is behind, and the arms go back to their clip; and are aimed again once it is less than the other: degrees. */
constexpr double LOST = 120, FOUND = 100;
/** Seconds before a launch from which the arm goes over to its line, how long it stays on it, and in how many it leaves it again; and how soon it is on it in a clip with no such moment. */
constexpr double HOMES = 0.3, HOLDS = 0.06, LEAVES = 0.35, COMES = 0.25;
/** Seconds: how soon an aim is laid on and let go of, and how soon it follows one that has jumped; and degrees a second that it keeps up with. */
constexpr double EASE = 0.07, FOLLOW = 0.05, SWINGS = 180;

}  // namespace

const Named<AimLine>& AIM_LINES() {
  static const Named<AimLine> all{{"Cast", {40, -15}}, {"WandCast", {-1, -5}}, {"Channel", {0, -7}}, {"CastQuick", {8, -5}}, {"BurstQuick", {0, -8}}, {"ChannelQuick", {0, -8}}};
  return all;
}

Opt<AimWay> aimWay(const Str& clip) {
  if (std::any_of(std::begin(BARREL), std::end(BARREL), [&](const char* c) { return clip == c; })) return AimWay::barrel;
  if (clip == "Channel" || clip == "ChannelQuick") return AimWay::both;
  const anim::ClipInfo& info = anim::CLIP_INFO().at(clip);
  const auto does = [&](Bone b) { return std::any_of(info.marks.begin(), info.marks.end(), [&](const anim::ClipMark& m) { return (m.kind == "launch" || m.kind == "strike") && m.bone == b; }); };
  const auto steadies = [&](Hand h) { return info.hands[h] && info.hands[h]->grip == "support"; };
  const bool l = does(LeftHand), r = does(RightHand);
  if (!l && !r) return {};
  return steadies(Hand::L) || steadies(Hand::R) || clip == "Shoot" ? AimWay::trunk : l && r ? AimWay::both : l ? AimWay::L : AimWay::R;
}

void Aimer::update() {
  Object3D *spine = f.getBone(Spine), *chest = f.getBone(Chest), *grip = f.grips[hand];
  clipsOwn(spine);
  clipsOwn(chest);
  shortBy = 0;
  for (const Bone b : ARMS) if (stillOurs(f.getBone(b))) forget(f.getBone(b));
  if (weight <= 0) return forget(spine), forget(chest), f.turnShoulders();
  f.object->updateWorldMatrix(true, true);
  // the way it should lie, in the scene: along the line asked for, upright but for the lean
  const Quat root = f.object->getWorldQuaternion();
  Quat want = along(yaw, pitch).multiply(Quat().setFromAxisAngle({0, 0, 1}, -lean * DEG)).premultiply(root);
  // the way it lies: its barrel, and upright about it (how the clip has the gun laid over is the clip's)
  const auto barrel = [&] {
    const Vec3 now = Vec3(0, 0, 1).applyQuaternion(grip->getWorldQuaternion()).applyQuaternion(root.clone().invert());
    const Vec3 left = Vec3(now.z, 0, -now.x).normalize(), over = Vec3().crossVectors(now, left);
    return Quat().setFromRotationMatrix(Mat4().makeBasis(left, over, now));
  };
  const Quat lies = (way == AimWay::barrel ? barrel() : along(line.yaw, line.pitch)).premultiply(root);
  Quat delta = want.multiply(lies.clone().invert());
  if (weight < 1) delta.slerp(Quat(), 1 - weight);
  const Quat all = delta;
  const bool arms = way != AimWay::barrel && way != AimWay::trunk;
  if (arms) delta.slerp(Quat(), 0.5);
  // the waist takes half of the turn and the chest the rest of it, and all that hangs on the chest goes along
  const Quat spineWas = spine->quaternion, chestWas = chest->quaternion;
  const Quat hips = spine->parent->getWorldQuaternion();
  const Quat before = hips.clone().multiply(spine->quaternion).multiply(chest->quaternion);
  want = delta.clone().multiply(before);
  const Quat waist = hips.clone().multiply(spine->quaternion);
  spine->quaternion = delta.slerp(Quat(), 0.5).multiply(waist).premultiply(hips.clone().invert());
  chest->quaternion = hips.clone().multiply(spine->quaternion).invert().multiply(want);
  if (anim::limiting.on) anim::clampSpine(spine->quaternion, chest->quaternion);
  // what a back would not do
  const Quat got = hips.clone().multiply(spine->quaternion).multiply(chest->quaternion);
  shortBy = got.angleTo(want) / DEG;
  spine->updateWorldMatrix(false, true);
  madeOf(spine, spineWas);
  madeOf(chest, chestWas);
  if (arms) {
    // and what the trunk has not done of it, the arm does at its shoulder: the line from there to the hand is turned by just as much as was asked
    Quat rests = all.clone().multiply(got.clone().multiply(before.clone().invert()).invert());
    const auto acts = [&](int i) { return way != (i ? AimWay::L : AimWay::R); };
    if (home > 0) {
      // (of two arms, the line between them)
      Vec3 now;
      for (int i = 0; i < 2; i++) if (acts(i)) now.add(f.getBone(HANDS[i])->getWorldPosition().sub(f.getBone(ARMS[i])->getWorldPosition()).normalize());
      rests.premultiply(Quat().setFromUnitVectors(now.normalize().applyQuaternion(rests), ahead(yaw, pitch).applyQuaternion(root)).slerp(Quat(), 1 - home * weight));
    }
    shortBy = 0;
    for (int i = 0; i < 2; i++) {
      if (!acts(i)) continue;
      Object3D* a = f.getBone(ARMS[i]);
      const Quat was = a->quaternion;
      turnBone(a, rests);
      if (anim::limiting.on) {
        const Quat asked = a->quaternion;
        anim::clampShoulder(i == 1, a->parent->quaternion, a->quaternion);
        shortBy = max(shortBy, asked.angleTo(a->quaternion) / DEG);
        a->updateWorldMatrix(false, true);
      }
      madeOf(a, was);
    }
  }
  f.turnShoulders();
  if (shortBy < 0.01) shortBy = 0;
}

void Aimer::release() {
  for (const Bone b : {Spine, Chest, LeftUpperArm, RightUpperArm}) if (stillOurs(f.getBone(b))) forget(f.getBone(b));
  f.turnShoulders();
}

void Pointer::update(double dt) {
  const auto e = [&](double s) { return dt > 0 ? 1 - exp(-dt / s) : 0; };
  // what there is to aim: the gesture that came last of those that do, or else the clip under them
  Opt<AimWay> now;
  AimLine line;
  bool turned = false;
  double home = 0, soon = 0;
  const List<Str> names = f.gestures();
  const List<ActionPtr> actions = f.gestureActions();
  for (int i = int(names.size()) - 1; i >= -1 && !now; i--) {
    const Opt<Str> clip = i < 0 ? f.playing() : Opt<Str>(names[i]);
    if (!clip || !(now = aimWay(*clip))) continue;
    turned = i < 0 ? f.clipMirrored() : actions[i]->getClip()->userData && actions[i]->getClip()->userData->mirrored;
    const AimLine* own = AIM_LINES().find(*clip);
    if (!own) continue;
    line = *own;
    // (one that sends nothing off at a moment of its own comes onto its line and stays there)
    const auto& marks = anim::CLIP_INFO().at(*clip).marks;
    const auto m = std::find_if(marks.begin(), marks.end(), [](const anim::ClipMark& m) { return m.kind == "launch"; });
    const bool sends = m != marks.end();
    const double late = sends ? (i < 0 ? f.clipTime() : actions[i]->time) - m->t : 0;
    home = sends ? smoothstep(0, 1, late < 0 ? 1 + late / HOMES : 1 - (late - HOLDS) / LEAVES) : 1;
    soon = sends ? 0 : COMES;
  }
  const bool begins = aimer.weight == 0 || !way;
  if (begins) aimer.home = soon ? 0 : home;
  else if (now != way) aimer.home *= 1 - e(EASE);
  else aimer.home = soon ? aimer.home + (home - aimer.home) * e(soon) : home;
  if (turned) {
    line.yaw = -line.yaw;
    if (now == AimWay::L) now = AimWay::R;
    else if (now == AimWay::R) now = AimWay::L;
  }
  const bool wants = at || on;
  if (aimer.weight == 0) {
    if (!wants || !now) return way.reset(), aimer.update();
    lost = false;
  }
  if (now && (begins || now == way)) {
    way = now;
    aimer.way = *now;
    aimer.hand = turned ? Hand::L : Hand::R;
    aimer.line = begins ? line : AimLine{aimer.line.yaw + (line.yaw - aimer.line.yaw) * e(EASE), aimer.line.pitch + (line.pitch - aimer.line.pitch) * e(EASE)};
  }
  f.object->updateWorldMatrix(true, true);
  if (begins) start = origin();
  if (at) {
    const Vec3 to = at->clone().sub(f.object->localToWorld(start.clone())).applyQuaternion(f.object->getWorldQuaternion().invert());
    yaw = atan2(to.x, to.z) / DEG;
    pitch = atan2(to.y, hyp(to.x, to.z)) / DEG;
  }
  lost = abs(yaw) > (lost ? FOUND : LOST);
  // (a line that is no longer to be followed is let go of from where it was)
  const bool goes = wants && !lost && now == way;
  if (goes) {
    // (what moves no faster than a target does is kept up with; a jump is eased)
    const double k = begins ? 1 : e(FOLLOW);
    const auto nears = [&](double d) { return abs(d) * k > SWINGS * dt ? d * k : clamp(d, -SWINGS * dt, SWINGS * dt); };
    aimer.yaw += nears(clamp(yaw, -90, 90) - aimer.yaw);
    aimer.pitch += nears(clamp(pitch, -85, 85) - aimer.pitch);
  }
  aimer.weight += ((goes ? 1 : 0) - aimer.weight) * e(EASE);
  if (goes ? aimer.weight > 0.999 : aimer.weight < 0.002) aimer.weight = goes ? 1 : 0;
  aimer.update();
  start = origin();
}

Vec3 Pointer::origin() const {
  if (way == AimWay::barrel) return f.object->worldToLocal(f.grips[aimer.hand]->getWorldPosition());
  const Vec3 l = f.getBone(LeftUpperArm)->getWorldPosition(), r = f.getBone(RightUpperArm)->getWorldPosition();
  return f.object->worldToLocal(way == AimWay::R ? r.clone() : way == AimWay::L ? l.clone() : l.clone().lerp(r, 0.5));
}

void Pointer::release() {
  at.reset();
  on = lost = false;
  way.reset();
  aimer.weight = 0;
  aimer.release();
}

}  // namespace fx::world
