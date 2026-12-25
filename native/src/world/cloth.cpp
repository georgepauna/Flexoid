#include "cloth.h"

#include "../anim/clips.h"
#include "legs.h"

namespace fx::world {

namespace {

/** The step the cloth is moved by, seconds, and the most of them in one `update`: past that it is behind and is put where it hangs. */
constexpr double H = 1.0 / 120;
constexpr int MOST = 12;
constexpr double G = 9.81;
/** How far to either side of the spine each joint of the cape may be, metres at 1.75 m. */
constexpr double SIDE[] = {0, 0.03, 0.09, 0.2, 0.42};

double smooth(double e0, double e1, double x) {
  const double t = min(max((x - e0) / (e1 - e0), 0), 1);
  return t * t * (3 - 2 * t);
}
/** Gives a bone a turn, over what its clip has it at. */
void lay(Object3D* bone, const Quat& q) {
  const Quat was = bone->quaternion;
  bone->quaternion = q;
  madeOf(bone, was);
}

}  // namespace

Cloth::Cloth(Figure& flex, const Terrain& terrain) : terrain(terrain), flex(flex), K(flex.rig.K), chest(flex.getBone(Chest)), hips(flex.getBone(Hips)) {
  constexpr Bone LEGS[] = {LeftUpperLeg, LeftLowerLeg, LeftFoot, RightUpperLeg, RightLowerLeg, RightFoot};
  for (int i = 0; i < 6; i++) legs[i] = flex.getBone(LEGS[i]);
  refresh();
}

void Cloth::refresh() {
  bool worn = false;
  double tail = 0;
  List<Bone> hang;
  const auto hangs = [&](Bone b) { if (!includes(hang, b)) hang.push_back(b); };
  // per side: the lowest point of the cloth on the hem's bone, and how near the shin's line it comes at the bottom
  double low[] = {INF, INF};
  Vec3 knee[2];
  List<Vec3> pts[2];
  flex.object->traverse([&](Object3D* o) {
    const auto* mesh = dynamic_cast<const SkinnedMesh*>(o);
    if (!mesh || !mesh->skeleton) return;
    const Skeleton& sk = *mesh->skeleton;
    List<Bone> names;
    for (const Joint* j : sk.bones) names.push_back(findBone(j->name));
    const auto indexOf = [&](Bone b) { const auto at = std::find(names.begin(), names.end(), b); return at == names.end() ? -1 : static_cast<int>(at - names.begin()); };
    const int c4 = indexOf(Cape4), c3 = indexOf(Cape3), hem[] = {indexOf(LeftHem), indexOf(RightHem)};
    const int drape[][2] = {{indexOf(LeftFall), indexOf(LeftDrape)}, {indexOf(RightFall), indexOf(RightDrape)}};
    if (c4 < 0 && hem[0] < 0 && hem[1] < 0 && std::none_of(names.begin(), names.end(), [](Bone b) { return includes(HANG_BONES, b); })) return;
    const Geometry& geo = *mesh->geometry;
    if (geo.position.empty() || geo.skinIndex.empty() || geo.skinWeight.empty()) return;
    const auto at = [&](int i) { return Vec3().setFromMatrixPosition(sk.boneInverses[i].clone().invert()); };
    const double end = c4 >= 0 ? at(c4).y : 0;
    for (const int s : {0, 1}) if (hem[s] >= 0) knee[s] = at(hem[s]);
    for (int i = 0; i < geo.count(); i++) {
      const Vec3 p = Vec3().fromBufferAttribute(geo.position, i);
      for (int k = 0; k < 4; k++) {
        const double w = geo.skinWeight[i * 4 + k];
        const int bone = geo.skinIndex[i * 4 + k];
        // (a hem's cloth in front is on the bones that hang it from a lifted knee and lay it on the leg)
        if (w < 0.15) continue;
        for (const int s : {0, 1}) if (bone == hem[s] || bone == drape[s][0] || bone == drape[s][1]) low[s] = min(low[s], p.y), pts[s].push_back(p);
        if (includes(HANG_BONES, names[bone])) hangs(names[bone]);
        if (w < 0.3) continue;
        if (bone == c4 || bone == c3) worn = true, tail = max(tail, end - p.y);
      }
    }
  });
  has.cape = worn;
  cape.clear();
  if (worn) for (const Bone b : {Cape1, Cape2, Cape3, Cape4}) cape.push_back(flex.getBone(b));
  for (int i = 1; i < 4; i++) len[i] = worn ? cape[i]->position.length() : 0;
  len[4] = max(0.06 * K, tail);
  for (const Hem& h : hems) forget(h.bone);
  hems.clear();
  for (const int s : {0, 1}) {
    if (low[s] == INF) continue;
    const double drop = max(knee[s].y - low[s], 0.12 * K);
    // the cloth in front of and behind the shin at the bottom: what it has to cross before the leg takes it along
    double near = INF;
    for (const Vec3& p : pts[s]) if (p.y < low[s] + 0.3 * drop && abs(p.x - knee[s].x) < 0.06 * K) near = min(near, abs(p.z - knee[s].z));
    const double room = near == INF ? 0.1 * K : near;
    const Side side = SIDES[s];
    hems.push_back({.bone = flex.getBone(anim::sided(side, LeftHem)), .lower = flex.getBone(anim::sided(side, LeftLowerLeg)), .knee = s * 3 + 1, .side = s,
      .drop = drop, .slack = min(max(atan2(room - 0.05 * K, drop) + 0.06, 0.1), 0.7)});
  }
  has.hem = !hems.empty();
  for (const Hung& h : hung) forget(h.bone);
  hung.clear();
  // (and what each of them hangs on)
  for (const Bone b : List<Bone>(hang)) if (includes(HANG_BONES, parentOf(b))) hangs(parentOf(b));
  for (int i = 0; i < static_cast<int>(std::size(HANG_BONES)); i++) if (includes(hang, HANG_BONES[i])) hung.push_back({flex.getBone(HANG_BONES[i]), i});
  has.hang = !hung.empty();
  if (has.hang) {
    if (!swing) swing.emplace(flex.rig);
    swing->only(&hang);
  }
  fresh = true;
}

/** Whether other meshes are there than when it last looked. */
bool Cloth::changed() {
  List<std::weak_ptr<Geometry>> now;
  for (const auto& o : flex.object->children) {
    const auto* mesh = dynamic_cast<const Mesh*>(o.get());
    now.push_back(mesh ? mesh->geometry : nullptr);
  }
  const auto same = [](const std::weak_ptr<Geometry>& a, const std::weak_ptr<Geometry>& b) { return !a.owner_before(b) && !b.owner_before(a); };
  if (looked && std::equal(now.begin(), now.end(), seen.begin(), seen.end(), same)) return false;
  looked = true;
  seen = std::move(now);
  return true;
}

/** A point of the cape out of the body: the back, the seat, the legs seen from the side, and last the ground. */
void Cloth::clear(Vec3& p) const {
  const double REST = 0.12 * K;
  // the back: a plane behind the chest that gives way below the waist, and ends at the body's sides
  Vec3 v = p.clone().sub(chestP).applyQuaternion(chestQ.clone().invert());
  double side = 1 - smooth(0.2 * K, 0.32 * K, abs(v.x));
  const double backZ = -REST + 0.004 * K + max(0, -0.26 * K - v.y) * 0.9;
  if (side > 0 && v.y < 0.32 * K && v.z > backZ) {
    v.z += (backZ - v.z) * side;
    p = v.applyQuaternion(chestQ).add(chestP);
  }
  // the seat and the legs, in the hips' side view
  const Quat inv = hipsQ.clone().invert();
  v = p.clone().sub(hipsP).applyQuaternion(inv);
  side = 1 - smooth(0.22 * K, 0.34 * K, abs(v.x));
  if (side > 0) {
    double maxZ = INF;
    if (v.y > -0.24 * K && v.y < 0.3 * K) maxZ = -REST + 0.004 * K + max(0, v.y - 0.12 * K) * 0.9;
    for (int l = 0; l < 2; l++) {
      for (int s = 0; s < 2; s++) {
        const Vec3 a = joint[l * 3 + s].clone().sub(hipsP).applyQuaternion(inv), b = joint[l * 3 + s + 1].clone().sub(hipsP).applyQuaternion(inv);
        const double r = (s ? 0.1 : 0.115) * K, dy = b.y - a.y, dz = b.z - a.z;
        const double u = min(max(((v.y - a.y) * dy + (v.z - a.z) * dz) / either(dy * dy + dz * dz, 1), 0), 1);
        const double off = v.y - (a.y + dy * u);
        if (abs(off) < r) maxZ = min(maxZ, a.z + dz * u - sqrt(r * r - off * off));
      }
    }
    if (v.z > maxZ) {
      v.z += (maxZ - v.z) * side;
      p = v.applyQuaternion(hipsQ).add(hipsP);
    }
  }
  const double floor = terrain.ground(p.x, p.z, p.y + 0.3) + 0.025 * K;
  if (p.y < floor) p.y = floor;
}

/** One point of cloth a step on: what it had of motion, the air's hold on it, its weight. `hold`: how much the air has of it, 1/s. */
void Cloth::fall(Vec3& p, Vec3& prev, double hold, double flutter, double phase) const {
  Vec3 v = p.clone().sub(prev);
  prev = p;
  // the air takes it along: still air stops it, a wind carries it, and where the body is said to be going it is left behind
  const double k = min(1, hold * H);
  v.x += (air.x * H - v.x) * k;
  v.y += (air.y * H - v.y) * k * 0.6;
  v.z += (air.z * H - v.z) * k;
  p.add(v);
  p.y -= G * H * H;
  // a cloth in a stream of air does not hang still in it
  if (flutter > 0) {
    const double f = flutter * H * H;
    const bool along = abs(air.z) > abs(air.x);
    p.x += f * sin(time * 8.2 - phase * 1.3) * (along ? 1 : 0.3);
    p.z += f * cos(time * 11.9 - phase * 1.1) * (along ? 0.3 : 1);
    p.y += f * 0.5 * sin(time * 6.1 - phase);
  }
}

void Cloth::step() {
  std::array<Vec3, 5>& P = points;
  time += H;
  const double wind = air.length();
  if (has.cape) {
    for (int i = 1; i < 5; i++) {
      // a cloth is not a whip: what one joint does more than the one above it dies away
      const double k = min(1, 7 * H);
      prev[i].x += (P[i].x - prev[i].x - (P[i - 1].x - prev[i - 1].x)) * k;
      prev[i].z += (P[i].z - prev[i].z - (P[i - 1].z - prev[i - 1].z)) * k;
    }
    prev[0] = P[0];
    P[0].lerpVectors(from, to, done);
    for (int i = 1; i < 5; i++) {
      const double depth = i / 4.0;
      // the air's hold: enough at a walk to lift a cape a little, at a run to lay it half out
      fall(P[i], prev[i], (1.8 + 0.18 * wind) * (0.6 + 0.4 * depth), min(wind, 8) * 0.5 * depth, i);
    }
    const Quat inv = chestQ.clone().invert();
    for (int round = 0; round < 3; round++) {
      for (int i = 1; i < 5; i++) {
        // each joint as far from the one above as the cloth is long
        Vec3 v = P[i].clone().sub(P[i - 1]);
        const double l = either(v.length(), 1);
        P[i] = P[i - 1].clone().addScaledVector(v, len[i] / l);
        // and not folded back on itself: a cloth this heavy bends, it does not crease
        if (i > 1) {
          const double least = 0.82 * (len[i] + len[i - 1]);
          v = P[i].clone().sub(P[i - 2]);
          const double far = v.length();
          if (far < least && far > 1e-6) P[i].addScaledVector(v, (least - far) / far);
        }
        // (what the body pushes out of itself is moved, not thrown: the push is no speed of the cloth's own)
        Vec3 was = P[i];
        clear(P[i]);
        prev[i].addScaledVector(was.sub(P[i]), -0.9);
        // sewn on along the shoulders, it cannot swing aside as a rope would: more room the further down
        v = P[i].clone().sub(chestP).applyQuaternion(inv);
        const double wide = SIDE[i] * K;
        if (abs(v.x) > wide) {
          was = P[i];
          v.x = sign(v.x) * wide;
          P[i] = v.applyQuaternion(chestQ).add(chestP);
          prev[i].addScaledVector(was.sub(P[i]), -0.9);
        }
      }
    }
    // what lies on the ground or on the body is held by it
    for (int i = 1; i < 5; i++) {
      const double floor = terrain.ground(P[i].x, P[i].z, P[i].y + 0.3) + 0.025 * K;
      if (P[i].y <= floor + 1e-4) prev[i].lerp(P[i], 0.35).setY(P[i].y);
    }
  }
  for (Hem& h : hems) {
    fall(h.at, h.prev, 2.5 + 0.3 * wind, 0, 0);
    const Vec3 &knee = joint[h.knee], shin = joint[h.knee + 1].clone().sub(knee).normalize();
    Vec3 v = h.at.clone().sub(knee).normalize();
    // no further off the shin than the cut leaves room for: past that the leg has it. Where the thighs are lifted
    // the cloth in front lies on the leg (LAP_BONES) and has no room left
    const double off = acos(min(max(v.dot(shin), -1), 1)), slack = h.slack * (1 - lap[h.side]);
    if (off > slack) {
      Vec3 axis = Vec3().crossVectors(shin, v);
      v = shin;
      if (axis.lengthSq() >= 1e-10) v.applyAxisAngle(axis.normalize(), slack);
    }
    h.at = knee.clone().addScaledVector(v, h.drop);
    const double floor = terrain.ground(h.at.x, h.at.z, h.at.y + 0.3) + 0.02 * K;
    if (h.at.y < floor) {
      h.at.y = floor;
      h.prev.lerp(h.at, 0.35).setY(floor);
    }
  }
}

/** What hangs by one end, `n` steps on: two of the cloth's at a time, which is as fine as the clips have it. */
void Cloth::swung(int n) {
  if (!has.hang) return;
  anim::Stand now;
  for (int i = 0; i < n; i++) {
    odd = !odd;
    if (odd) continue;
    const double t = static_cast<double>(i + 1) / n;
    for (const Bone on : anim::ON) now.at[on].lerpVectors(stood.at[on], stand.at[on], t), now.q[on].slerpQuaternions(stood.q[on], stand.q[on], t);
    for (int l = 0; l < 4; l++) now.legs[l].lerpVectors(stood.legs[l], stand.legs[l], t);
    swing->step(2 * H, now, air, terrain.ground);
  }
  for (const Hung& h : hung) {
    clipsOwn(h.bone);
    lay(h.bone, swing->q[h.i]);
  }
}

void Cloth::update(double dt) {
  if (!on) {
    if (wasOn) {
      for (Object3D* bone : cape) forget(bone);
      for (const Hem& h : hems) forget(h.bone);
      for (const Hung& h : hung) forget(h.bone);
    }
    wasOn = false;
    fresh = true;
    return;
  }
  wasOn = true;
  if (changed()) refresh();
  if (!has.cape && !has.hem && !has.hang) return;
  flex.object->updateWorldMatrix(true, true);
  std::array<Vec3, 5>& P = points;
  chestP = chest->getWorldPosition();
  chestQ = chest->getWorldQuaternion();
  hipsP = hips->getWorldPosition();
  hipsQ = hips->getWorldQuaternion();
  for (int i = 0; i < 6; i++) joint[i] = legs[i]->getWorldPosition();
  const auto front = [](Object3D* thigh) { return Vec3(0, 0, 1).applyQuaternion(thigh->getWorldQuaternion()).y; };
  lap = anim::settled(front(legs[0]), front(legs[3]));
  air = wind.clone().sub(going);
  if (has.cape) {
    // what the clip made of the cape is read before it is changed: the chain hangs from where its first bone is
    for (Object3D* bone : cape) clipsOwn(bone);
    const Vec3 was = to;
    to = cape[0]->getWorldPosition();
    const double jump = fresh ? INF : was.distanceTo(to);
    from = jump > 1 ? to : was;
    if (jump > 1) {
      P[0] = to;
      // put somewhere else: the cloth goes with it as it hangs, or (the first time) hangs straight down the back
      if (fresh) {
        Vec3 down = Vec3(0, -1, 0).applyQuaternion(chestQ);
        if (down.y > -0.3) down.set(0, -1, 0);
        for (int i = 1; i < 5; i++) P[i] = P[i - 1].clone().addScaledVector(down, len[i]), clear(P[i]);
      } else {
        for (int i = 1; i < 5; i++) P[i].add(to.clone().sub(was));
      }
      prev = P;
    }
  }
  for (Hem& h : hems) {
    clipsOwn(h.bone);
    const Vec3& knee = joint[h.knee];
    if (fresh || h.at.distanceTo(knee) > 1 + h.drop) h.at = h.prev = joint[h.knee + 1].clone().sub(knee).setLength(h.drop).add(knee);
  }
  if (has.hang) {
    stood = stand;
    for (const Bone b : anim::ON) stand.at[b] = flex.getBone(b)->getWorldPosition(), stand.q[b] = flex.getBone(b)->getWorldQuaternion();
    constexpr int AT[] = {0, 1, 3, 4};
    for (int i = 0; i < 4; i++) stand.legs[i] = joint[AT[i]];
    const Vec3 by = stand.at.chest.clone().sub(stood.at.chest);
    if (fresh || by.length() > 1) {
      // put somewhere else: it goes along as it hangs, or (the first time) is let fall to where it hangs still
      if (!fresh) swing->shift(by);
      stood = stand;
      if (fresh) {
        swing->reset(stand);
        for (int i = 0; i < 60; i++) swing->step(1.0 / 50, stand, air, terrain.ground);
      }
    }
  }
  fresh = false;
  owed += max(dt, 0);
  const double due = floor(owed / H);
  owed -= due * H;
  if (due > MOST) owed = 0;
  const int n = static_cast<int>(min(due, MOST));
  for (int i = 0; i < n; i++) done = static_cast<double>(i + 1) / n, step();
  swung(n);
  if (has.cape) {
    P[0] = to;
    // the bones turned after the points: each from the one above it by the least turn that lays it along its piece
    Quat parentQ = chestQ, worldQ = chestQ;
    Vec3 down = Vec3(0, -1, 0).applyQuaternion(chestQ);
    for (int i = 0; i < 4; i++) {
      const Vec3 d = P[i + 1].clone().sub(P[i]).normalize();
      worldQ.premultiply(Quat().setFromUnitVectors(down, d));
      down = d;
      lay(cape[i], parentQ.clone().invert().multiply(worldQ));
      parentQ = worldQ;
    }
  }
  for (const Hem& h : hems) {
    const Vec3 &knee = joint[h.knee], shin = joint[h.knee + 1].clone().sub(knee).normalize(), d = h.at.clone().sub(knee).normalize();
    const Quat lower = h.lower->getWorldQuaternion(), world = lower.clone().premultiply(Quat().setFromUnitVectors(shin, d));
    lay(h.bone, lower.clone().invert().multiply(world));
  }
  if (has.cape) cape[0]->updateWorldMatrix(false, true);
  for (const Hem& h : hems) h.bone->updateWorldMatrix(false, true);
  for (const Hung& h : hung) h.bone->updateWorldMatrix(false, true);
}

}  // namespace fx::world
