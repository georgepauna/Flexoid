#include "pockets.h"

#include "../carry.h"
#include "../hold.h"

namespace fx::parts {

namespace {
/** A flat hand from the middle of its palm to its fingertips, life size. */
constexpr double FINGERS = 0.09;
/** A hand over a mouth (`keepIn`'s `over`): how far its palm turns to the ground, how far its own line is above the mouth, and how far the way out leans away from the body. */
constexpr struct { double roll = 50, up = 0.018, away = 0.6; } OVER;
}  // namespace

void keepIn(Ctx& c, const Str& id, Bone bone, const Mouth& mouth, const Where& o) {
  const double hs = c.rig.dims.handLen / 0.172;
  const double over = o.over;
  const Vec3 f = orElse(o.down, Vec3(0, -1, 0)).normalize();
  const Vec3 n = mouth.n.clone().addScaledVector(f, -mouth.n.dot(f)).normalize();
  const double tilt = orElse(o.tilt, 26) * DEG;
  // the way the fingers point, and the way the palm faces
  const Vec3 along = f.clone().multiplyScalar(cos(tilt)).addScaledVector(n, -sin(tilt));
  Vec3 palm = n.clone().multiplyScalar(-cos(tilt)).addScaledVector(f, -sin(tilt));
  if (o.open) palm.negate();
  if (over != 0) {
    const Vec3 down(0, -1, 0);
    const Vec3 under = down.clone().addScaledVector(along, -down.dot(along));
    palm.applyAxisAngle(along, either(sign(Vec3().crossVectors(palm, under).dot(along)), 1) * OVER.roll * over * DEG);
  }
  const Side hand = o.hand ? *o.hand : endsWith(id, "L") ? Side::L : Side::R;
  const Vec3 thumb = hand == Side::R ? Vec3().crossVectors(along, palm) : Vec3().crossVectors(palm, along);
  // the grip's own axes lean across the palm (hold.h)
  const double lean = GRIP_LEAN * DEG;
  const Vec3 y = thumb.clone().multiplyScalar(cos(lean)).addScaledVector(along, sin(lean));
  const Vec3 z = along.clone().multiplyScalar(cos(lean)).addScaledVector(thumb, -sin(lean));
  const double deep = orElse(o.deep, 0.05) * hs;
  const double way = deep + FINGERS * hs;
  // the grip point is off the hand's own line, on the palm side
  Vec3 at = mouth.p.clone().addScaledVector(along, deep).addScaledVector(palm, -GRIP_AT[1] * hs);
  at.y += OVER.up * over;
  const Vec3 out = along.clone().negate().lerp(Vec3(0, 1, 0).addScaledVector(mouth.n, OVER.away), over).setLength(way);
  c.keep(id, {.bone = bone, .at = at, .y = y, .z = z, .pull = {out.dot(Vec3().crossVectors(y, z)), out.dot(y), out.dot(z)}, .inside = true});
}

void keepAt(Ctx& c, const BothSides& ids, Bone bone, const Mouth& mouth, const Where& o) {
  const Side side = o.side ? *o.side : mouth.p.x > 0 ? Side::L : Side::R;
  const Str& id = side == Side::L ? ids.L : ids.R;
  if (id.empty() || !c.part || !c.part->keeps.has(id) || std::any_of(c.kept.begin(), c.kept.end(), [&](const Kept& k) { return k.id == id; })) return;
  Where w = o;
  const V2 lean = orElse(o.lean, V2{0, 0});
  if (!w.down) w.down = Vec3(lean[0] * (side == Side::L ? -1 : 1), -1, lean[1]);
  if (!w.hand) w.hand = o.across ? other(side) : side;
  keepIn(c, id, bone, mouth, w);
}

void keepOn(Ctx& c, const BothSides& ids, Bone bone, const Tube& tube, double t, double theta, double off, const Where& o) {
  Vec3 p, n;
  tube.surf(t, theta, p, n);
  keepAt(c, ids, bone, {p.addScaledVector(n, off), n}, o);
}

namespace {
const BothSides BREAST{"breastL", "breastR"}, INSIDE{"insideL", "insideR"}, POUCH{"pouchL", "pouchR"};
}  // namespace

void breastPocket(Ctx& c, double t, double theta, double off) {
  Vec3 p, n;
  c.t.torso.surf(t, theta, p, n);
  // the mouth is on the cloth, so the knuckles need their room off it
  p.addScaledVector(n, off + 0.022);
  keepAt(c, BREAST, Chest, {p, n}, {.deep = -0.03, .tilt = 8, .down = Vec3(sign(p.x), 0.6, 0), .over = 1, .across = true});
}

void insidePocket(Ctx& c, double t, double theta, double off) {
  Vec3 p, n;
  c.t.torso.surf(t, theta, p, n);
  // round the chest away from the middle, and a little down
  const Vec3 round = Vec3(n.z, 0, -n.x).multiplyScalar(p.x > 0 ? 1 : -1);
  keepAt(c, INSIDE, Chest, {p.addScaledVector(n, off), n}, {.deep = 0.075, .tilt = 10, .down = round.clone().add(Vec3(0, -0.3, 0)), .across = true});
}

void beltPouch(Ctx& c, const Mouth& at, double h, double d, const Where& o) {
  const Vec3 up = Vec3(0, 1, 0).addScaledVector(at.n, -at.n.y).normalize();
  const Vec3 p = at.p.clone().addScaledVector(up, h / 2).addScaledVector(at.n, d * 0.55);
  const double deep = orElse(o.deep, -0.02);
  Where w = o;
  w.over = 0;
  if (!(deep > 0)) {
    const Across arm = acrossTo(c, p, at.n, o.side);
    w.over = arm.over;
    if (!w.down) w.down = arm.down;
  }
  if (!w.tilt) w.tilt = 6;
  w.deep = lerp(deep, -0.03, w.over);
  keepAt(c, POUCH, Hips, {p, at.n}, w);
}

Across acrossTo(Ctx& c, const Vec3& p, const Vec3& n, Opt<Side> side) {
  const Dims& d = c.rig.dims;
  const Vec3 elbow((side ? (*side == Side::L ? 1 : -1) : sign(p.x)) * (d.shX + 0.15), d.shoulderY - 0.2, -0.03);
  Vec3 a = p.clone().sub(elbow);
  a.y *= 0.5;
  a.normalize();
  a.addScaledVector(n, -a.dot(n)).normalize();
  const double over = smoothstep(0.2, 0.55, n.z);
  return {Vec3(0, -1, 0).lerp(a, over).normalize(), over};
}

}  // namespace fx::parts
