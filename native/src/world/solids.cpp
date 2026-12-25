#include "solids.h"

namespace fx::world {

namespace {

/** Whether `o` is `of` or inside it. */
bool inside(const Object3D* o, const Object3D* of) {
  for (const Object3D* p = o; p; p = p->parent) if (p == of) return true;
  return false;
}

/** What `solidWorld` answers from. */
class Boxes {
  std::shared_ptr<const Entries> entries;
  /** What is solid of each box on something: the same for as long as that is there. */
  mutable std::map<std::weak_ptr<Mounted>, std::shared_ptr<Solid>, std::owner_less<>> made;

  /** The deepest the box is in any of them, if it is in one. */
  Opt<Hit> deepest(const Box& box, const Skip& skip) const {
    Opt<Hit> out;
    for (const auto& s : solids(skip)) {
      const Opt<Hit> h = boxIn(box, *s);
      if (h && h->depth > (out ? out->depth : 0)) out = h, out->by = s.get();
    }
    return out;
  }

 public:
  explicit Boxes(std::shared_ptr<const Entries> entries) : entries(std::move(entries)) {}

  Solids solids(const Skip& skip) const {
    Solids list;
    std::erase_if(made, [](const auto& m) { return m.first.expired(); });
    for (const Entry& e : *entries) {
      if (const auto* solid = std::get_if<std::shared_ptr<Solid>>(&e)) {
        list.push_back(*solid);
        continue;
      }
      const auto& box = std::get<std::shared_ptr<Mounted>>(e);
      // (a box on what is in somebody's hands, or on somebody, is not in that one's way)
      if (std::any_of(skip.begin(), skip.end(), [&](const Object3D* s) { return inside(box->on.get(), s); })) continue;
      std::shared_ptr<Solid>& s = made[box];
      if (!s) s = std::make_shared<Solid>();
      box->on->updateWorldMatrix(true, false);
      Vec3 p, scale;
      Quat q;
      box->on->matrixWorld.decompose(p, q, scale);
      s->at = Vec3(box->at).applyMatrix4(box->on->matrixWorld);
      // (a thing that is mirrored is as big as ever)
      s->size = Vec3(box->size).multiply({abs(scale.x), abs(scale.y), abs(scale.z)});
      const Vec3 v = Vec3(1, 0, 0).applyQuaternion(q);
      s->yaw = atan2(-v.z, v.x);
      list.push_back(s);
    }
    return list;
  }

  Opt<Hit> overlap(const Box& box, const Skip& skip) const { return deepest(box, skip); }

  Opt<Hit> sweep(const Box& from, const Vec3& to, const Skip& skip) const {
    Box box = from;
    const auto deep = [&](double t) {
      box.at.lerpVectors(from.at, to, t);
      const Opt<Hit> h = deepest(box, skip);
      return h && h->depth > SKIN;
    };
    const double n = max(1, ceil(from.at.distanceTo(to) / 0.02));
    double lo = 0, hit = -1;
    for (int i = 1; i <= n && hit < 0; i++) {
      if (deep(i / n)) hit = i / n;
      else lo = i / n;
    }
    if (hit < 0) return {};
    for (int k = 0; k < 6; k++) {
      const double mid = (lo + hit) / 2;
      (deep(mid) ? hit : lo) = mid;
    }
    box.at.lerpVectors(from.at, to, hit);
    Opt<Hit> out = deepest(box, skip);
    out->t = hit;
    return out;
  }
};

}  // namespace

Terrain solidWorld(std::shared_ptr<const Entries> entries, const Terrain& ground) {
  const auto boxes = std::make_shared<const Boxes>(std::move(entries));
  return {
    .ground = ground.ground,
    .motion = ground.motion,
    .near = ground.near,
    .solids = [boxes](const Skip& skip) { return boxes->solids(skip); },
    .sweep = [boxes](const Box& box, const Vec3& to, const Skip& skip) { return boxes->sweep(box, to, skip); },
    .overlap = [boxes](const Box& box, const Skip& skip) { return boxes->overlap(box, skip); },
  };
}

Opt<Hit> boxIn(const Box& box, const Solid& solid) {
  const double tall = solid.tall(), yaw = solid.size ? solid.yaw : 0;
  const Vec3 middle = solid.at.clone().setY(solid.at.y + tall / 2);
  const V3 ha = box.size.clone().multiplyScalar(0.5).toArray();
  const V3 hb = solid.size ? V3{solid.size->x / 2, tall / 2, solid.size->z / 2} : V3{solid.radius, tall / 2, solid.radius};
  const std::array<Vec3, 3> A{Vec3(1, 0, 0).applyQuaternion(box.turn), Vec3(0, 1, 0).applyQuaternion(box.turn), Vec3(0, 0, 1).applyQuaternion(box.turn)};
  const std::array<Vec3, 3> B{Vec3(cos(yaw), 0, -sin(yaw)), Vec3(0, 1, 0), Vec3(sin(yaw), 0, cos(yaw))};
  const Vec3 d = box.at.clone().sub(middle);
  Hit out;
  double least = INF;
  for (int k = 0; k < 15; k++) {
    Vec3 l = k < 3 ? A[k] : k < 6 ? B[k - 3] : Vec3().crossVectors(A[(k - 6) / 3], B[(k - 6) % 3]);
    const double len = l.length();
    if (len < 1e-6) continue;
    l.divideScalar(len);
    double ra = 0, rb = 0;
    for (int i = 0; i < 3; i++) ra += ha[i] * abs(A[i].dot(l)), rb += hb[i] * abs(B[i].dot(l));
    const double dist = d.dot(l), over = ra + rb - abs(dist);
    if (over <= 0) return {};
    // (an edge against an edge only where it is clearly the least: a face is the steadier way out)
    const double by = k < 6 ? over : over * 1.05;
    if (by < least) least = by, out.depth = over, out.normal = l.multiplyScalar(dist < 0 ? -1 : 1);
  }
  return out;
}

}  // namespace fx::world
