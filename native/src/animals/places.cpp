#include "places.h"

namespace fx::animals {
namespace {
/** How thick a person's trunk is, half through: a wound is as large on an animal as it is on a person beside its own. */
constexpr double TRUNK = 0.15;
}  // namespace

double woundSize(const List<AnimalShape>& shapes) {
  double r = 0.02;
  for (const AnimalShape& s : shapes) if (s.name == "body") r = max(r, s.r);
  return r / TRUNK;
}

List<PatchPlace> animalPlaces(const Animal& animal, const List<AnimalShape>& shapes) {
  const Skel& skel = animal.inside().skel;
  const double K = animal.scale(), size = woundSize(shapes), far = 3 * TRUNK * size;
  const Roles& roles = skel.roles;
  List<PatchPlace> out;
  const auto num = [&](const Str& n) { return skel.index[n]; };
  const auto at = [&](int b) { return Vec3(skel.at[b]).multiplyScalar(K); };
  const auto put_ = [&](List<int>& to, const Str& n) { if (const int i = n.empty() ? -1 : num(n); i >= 0) to.push_back(i); };
  const auto both = [](List<int> a, const List<int>& b) { a.insert(a.end(), b.begin(), b.end()); return a; };
  List<int> neck;
  for (const Str& n : roles.neck) put_(neck, n);
  const int head = roles.head.empty() ? -1 : num(roles.head);
  List<int> side{0};
  for (const Str& n : roles.front) put_(side, n);
  for (const Str& n : roles.back) put_(side, n);
  // (what hangs on the trunk and is of no part, a shoulder blade or a rib, has its skin as well, and so has the root of a leg)
  const auto add = [&](int b) { if (!includes(side, b)) side.push_back(b); };
  for (int i = 0; i < int(skel.names.size()); i++) if (includes(side, skel.parent[i]) && !includes(neck, i) && i != head && !includes(roles.tail, skel.names[i])) add(i);
  for (const LegDef& l : skel.legs) add(num(l.bones[0]));
  // (a wound is in the hide under a horn or a slab that may break off, not in that)
  const SpeciesDef& def = animal.species();
  for (const List<Str>* gone : {&def.breaks.hurt, &def.breaks.badly}) for (const Str& n : *gone) std::erase(side, num(n));
  std::sort(side.begin(), side.end());
  const int last = roles.back.empty() ? 0 : num(roles.back.back()), first = roles.front.empty() ? 0 : num(roles.front.back());
  const Vec3 back = at(last).sub(at(first)), level = back.lengthSq() > 0 ? back : Vec3(0, 0, -1);
  for (const int g : {1, -1}) {
    const auto put = [&](const char* where, const Vec3& mid, const Vec3& down, const V3& look, const List<int>& on, const Opt<Vec3>& round = {}) {
      out.push_back({.where = where, .side = g > 0 ? 'L' : 'R', .mid = mid.toArray(), .down = down.toArray(), .out = {look[0] * g, look[1], look[2]}, .round = round ? Opt<V3>(round->toArray()) : std::nullopt, .on = on, .reach = far});
    };
    const auto low = [&](double much) { return Vec3(0, -much * size, 0); };
    const auto along = [&](double k) { return at(first).addScaledVector(level, k); };
    if (!roles.eye.empty() && head >= 0) {
      const Vec3 eye = at(num((g > 0 ? "Left" : "Right") + roles.eye)), joint = at(head);
      List<int> on{head};
      put_(on, roles.jaw), put_(on, "Left" + roles.eye), put_(on, "Right" + roles.eye), put_(on, "Left" + roles.lid), put_(on, "Right" + roles.lid);
      const auto inner = [&](double k) { Vec3 p = Vec3(eye).lerp(joint, k); p.x *= 0.5; return p; };
      put("head", inner(0.35), Vec3(0, -0.1, 0.2).multiplyScalar(size), {0.35, 1, 0.1}, on, Vec3(eye).add(at(num((g > 0 ? "Right" : "Left") + roles.eye))).multiplyScalar(0.5).sub(joint));
      put("cheek", inner(0.6), low(0.2), {1, -0.1, 0.1}, on);
    }
    if (!neck.empty()) {
      Vec3 a = at(neck[0]), way = (head >= 0 ? at(head) : at(neck.back())).sub(a);
      a.addScaledVector(way, 0.5);
      put("neck", a, low(0.25), {1, 0.15, 0}, neck.size() < 3 ? both(neck, side) : neck, way.negate());
    }
    // (under the neck, between its forelegs)
    put("chest", along(-0.05), low(0.3), {0.45, -0.1, 1}, neck.empty() ? side : both(side, {neck[0]}), level);
    put("side", along(0.5), low(0.4), {1, 0, 0}, side, level);
    put("belly", along(0.55), Vec3(-0.3 * g * size, -0.3 * size, 0), {0.75, -0.75, 0}, side, level);
    put("back", along(0.42), Vec3(0.35 * g * size, -0.2 * size, 0), {0.5, 1, 0}, side, level);
    for (const char* kind : {"fore", "hind"}) {
      const auto l = std::find_if(skel.legs.begin(), skel.legs.end(), [&](const LegDef& l) { return l.kind == kind && l.side == g; });
      if (l == skel.legs.end()) continue;
      const List<int> joints = both(mapped(l->bones, num), {num(l->toe)});
      List<int> on = joints;
      put_(on, l->blade);
      const auto way = [&](int i) { return at(joints[i + 1]).sub(at(joints[i])); };
      const auto mid = [&](int i, double k) { return at(joints[i]).addScaledVector(way(i), k); };
      if (l->kind == "fore") {
        put("shoulder", mid(0, 0.1), low(0.3), {1, 0, 0.1}, both(on, side)), put("upperArm", mid(0, 0.65), way(0), {1, 0, 0.2}, on);
        if (joints.size() > 2) put("forearm", mid(1, 0.4), way(1), {1, 0, 0.3}, on);
      } else {
        put("thigh", mid(0, 0.45), way(0), {1, 0, 0.1}, both(on, side));
        if (joints.size() > 2) put("shin", mid(1, 0.4), way(1), {1, 0, 0.2}, on);
      }
    }
  }
  return out;
}

}  // namespace fx::animals
