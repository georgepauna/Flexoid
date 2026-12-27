#include "look.h"

#include "../core/math.h"
#include "legs.h"

namespace fx::world {

namespace {

/** How far a head goes for something to look at: to a side of the chest, and up and down from where the clip has it, degrees. */
constexpr double SIDE = 85, UP = 40, DOWN = 46;
/** Past so much to a side it is behind, and is let go of; and looked at again once it is less than the other. */
constexpr double LOST = 128, FOUND = 110;
/** Where a chest that helps begins to, how much of what is more it takes, and the most. */
constexpr struct { double from, share, most; } HELPS{30, 0.5, 32};
/** Seconds: the head is nine tenths of the way in 0.16 of them, the chest takes twice as long, and what the clip does with the head counts as where it looks once it has gone on for a while: a nod and a shake stay a nod and a shake. */
constexpr double HEAD = 0.07, CHEST = 0.14, KEPT = 0.16;
/** A look that takes its time: the eyes are off this much of it before the head is (seconds at the most), the chest as much again after that; the neck has its share of it. A point that jumps further than `ANEW` metres is another look. */
constexpr struct { double share, most; } LEAD{0.15, 0.15};
constexpr double NECK = 0.4, ANEW = 0.3;
/** From standing still to standing still. */
double eased(double k) { return k = clamp(k, 0, 1), k * k * k * (10 - 15 * k + 6 * k * k); }

/** `v` on its way to `to`, in about `over` seconds. */
double nearer(double v, double to, double over, double dt) {
  if (!(dt > 0)) return v;
  v += (to - v) * (1 - exp(-dt / over));
  return abs(v) < 0.05 && to == 0 ? 0 : v;
}
double around(double a) { return a > 180 ? a - 360 : a < -180 ? a + 360 : a; }

}  // namespace

void Watcher::turn(const Opt<Vec3>& to, double time) {
  const bool anew = to ? !on || on->distanceTo(*to) > ANEW : on.has_value();
  on = to;
  if (!anew) return;
  way.reset();
  if (time > 0) way = Way{0, time, yaw, down, chestYaw}, neck = NECK;
}

void Watcher::update(double dt) {
  Object3D *head = f.getBone(Head), *trunk = f.getBone(Chest);
  if (!on && yaw == 0 && down == 0 && chestYaw == 0) return neck = 0, way.reset(), kept.reset();
  if (!over) clipsOwn(trunk);
  clipsOwn(f.getBone(Neck)), clipsOwn(head);
  f.object->updateWorldMatrix(true, true);
  const Quat root = f.object->getWorldQuaternion(), now = head->getWorldQuaternion().premultiply(root.clone().invert());
  const Vec3 from = f.eyePoint();
  // where it is, to the left of and down from the way the clip looks; and a clip that looks elsewhere by and by takes nothing off it
  double to = 0, low = 0, turn = 0, side = 0;
  const auto seen = [&] {
    if (!on) return;
    const Vec3 at = on->clone().sub(from).applyQuaternion(root.clone().multiply(*kept).invert());
    to = atan2(at.x, at.z) / DEG;
    low = atan2(-at.y, hyp(at.x, at.z)) / DEG;
  };
  if (!kept) kept = now;
  else if (dt > 0) {
    seen();
    const double was = to, lowWas = low;
    kept->slerp(now, 1 - exp(-dt / KEPT));
    seen();
    if (!lost && (yaw != 0 || down != 0)) yaw += around(to - was), down += low - lowWas;
    if (!lost && way) way->yaw += around(to - was), way->down += low - lowWas;
  }
  seen();
  const Quat looks = root.clone().multiply(*kept);
  if (on) {
    lost = abs(to) > (lost ? FOUND : LOST);
    if (lost) to = low = 0;
    else {
      turn = sign(to) * min(HELPS.most, max(0, abs(to) - HELPS.from) * HELPS.share) * (over ? 0 : chest);
      // (how far round on the chest the clip has it already)
      const Vec3 at = Vec3(0, 0, 1).applyQuaternion(looks).applyQuaternion(trunk->getWorldQuaternion().invert());
      side = atan2(at.x, at.z) / DEG;
    }
  }
  // the head is there first, and comes back on the chest as that gets round under it
  const auto aside = [&] { return clamp(to - chestYaw, min(0, -SIDE - side), max(0, SIDE - side)); };
  low = clamp(low, -UP, DOWN);
  if (way) {
    Way& w = *way;
    w.t += dt;
    const double lead = min(LEAD.share * w.over, LEAD.most), k = eased((w.t - lead) / (w.over - lead)), after = eased((w.t - 2 * lead) / (w.over - 2 * lead));
    chestYaw = w.chest + (turn - w.chest) * after;
    yaw = w.yaw + (aside() - w.yaw) * k;
    down = w.down + (low - w.down) * k;
    if (w.t >= w.over) way.reset();
  } else {
    chestYaw = nearer(chestYaw, turn, CHEST, dt);
    yaw = nearer(yaw, aside(), HEAD, dt);
    down = nearer(down, low, HEAD, dt);
  }
  // (about the way the head looks from: one that lies turns about its own length)
  const Mat4 frame = Mat4().makeRotationFromQuaternion(looks);
  const Framed about(frame);
  turnChest(f, about, chestYaw, 0, over);
  turnHead(f, about, yaw, down, neck);
}

void Watcher::release() {
  on.reset();
  kept.reset(), way.reset();
  yaw = down = chestYaw = neck = 0;
  lost = false;
  for (const Bone b : {Chest, Neck, Head}) forget(f.getBone(b));
}

}  // namespace fx::world
