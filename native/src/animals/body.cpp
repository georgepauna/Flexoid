#include "body.h"

#include "../core/math.h"
#include "Animal.h"

namespace fx::animals {
namespace {

/** How a leg holds the ground in a turn, in g: a small one goes round like a hare, one of some tonnes leans and is carried out. */
double grip(double height) { return lerp(0.9, 0.35, smoothstep(0.4, 3.5, height)); }

/** Which of the four bones of a point has the most of it. */
template <class W> int most(const W& sw, size_t i) {
  int k = 0;
  for (int e = 1; e < 4; e++) if (sw[i * 4 + e] > sw[i * 4 + k]) k = e;
  return k;
}

struct Room { double length, width; };
/** What it takes up as it stands: each point of it goes with the bone that has the most of it. */
Room room(const Animal& animal) {
  const Skel& skel = animal.inside().skel;
  const double K = animal.scale();
  List<Quat> q(skel.names.size());
  List<Vec3> at = skel.at;
  const List<Str> names = animal.clipNames();
  if (std::find(names.begin(), names.end(), "Stand") != names.end()) {
    const AFrame f = animal.frame("Stand", 0);
    for (size_t i = 0; i < skel.names.size(); i++) {
      const int up = skel.parent[i];
      q[i] = f.q[i];
      if (up < 0) at[i] = f.root;
      else q[i].premultiply(q[up]), at[i] = Vec3(skel.at[i]).sub(skel.at[up]).applyQuaternion(q[up]).add(at[up]);
    }
  }
  double lo[2] = {INF, INF}, hi[2] = {-INF, -INF};
  for (const Animal::Piece& m : animal.pieces()) {
    const auto& g = *m.mesh->geometry;
    for (size_t i = 0; i < g.position.size() / 3; i++) {
      const int b = g.skinIndex[i * 4 + most(g.skinWeight, i)];
      const Vec3& j = skel.at[b];
      const Vec3 v = Vec3(g.position[i * 3] / K - j.x, g.position[i * 3 + 1] / K - j.y, g.position[i * 3 + 2] / K - j.z).applyQuaternion(q[b]).add(at[b]);
      lo[0] = min(lo[0], v.x), hi[0] = max(hi[0], v.x), lo[1] = min(lo[1], v.z), hi[1] = max(hi[1], v.z);
    }
  }
  return {.length = (hi[1] - lo[1]) * K, .width = (hi[0] - lo[0]) * K};
}

struct Capsule { Vec3 from, to; double r; };
/** The capsule along `way` that has most of these points in it and little else; `way` nought: from the joint to the middle of them. */
Opt<Capsule> around(const Doubles& p, const Vec3& way, const Vec3& joint) {
  const int n = int(p.size() / 3);
  if (n < 6) return std::nullopt;
  Vec3 mid;
  for (int i = 0; i < n; i++) mid.x += p[i * 3], mid.y += p[i * 3 + 1], mid.z += p[i * 3 + 2];
  mid.multiplyScalar(1.0 / n);
  Vec3 w = way.lengthSq() > 0 ? way : Vec3(mid).sub(joint);
  if (w.lengthSq() < 1e-12) w.set(0, 0, 1);
  w.multiplyScalar(1 / w.length());
  Doubles along(n), off(n);
  for (int i = 0; i < n; i++) {
    const Vec3 v = Vec3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]).sub(mid);
    const double t = v.dot(w);
    along[i] = t, off[i] = sqrt(max(0.0, v.lengthSq() - t * t));
  }
  std::sort(along.begin(), along.end()), std::sort(off.begin(), off.end());
  const auto share = [&](const Doubles& a, double k) { return a[size_t(floor(k * (n - 1)))]; };
  const double r = share(off, 0.85), lo = share(along, 0.02), hi = share(along, 0.98);
  // (its ends are rounder than a body's: they stand out a little)
  const double half = max(0.0, (hi - lo) / 2 - r * 0.8), m = (hi + lo) / 2;
  return Capsule{Vec3(mid).addScaledVector(w, m - half), Vec3(mid).addScaledVector(w, m + half), r};
}

/** The line a piece of a chain runs along, and what is carried by it. */
struct Run { Str name; List<int> bones, also; Vec3 way; };

List<AnimalShape> shapes(const Animal& animal) {
  const auto in = animal.inside();
  const Skel& skel = in.skel;
  const double K = animal.scale();
  const Roles& roles = skel.roles;
  List<Run> runs;
  const auto num = [&](const Str& n) { return skel.index[n]; };
  const auto way = [&](int a, int b) { return Vec3(skel.at[b]).sub(skel.at[a]); };
  /** A chain of joints in so many pieces, to the joint after its last (-1: there is none, and it goes on as it went). */
  const auto chain = [&](const char* name, const List<int>& bones, int end, int pieces) {
    const int n = int(bones.size()), count = std::min(pieces, n);
    for (int i = 0; i < count; i++) {
      const int a = i * n / count, b = (i + 1) * n / count, next = b < n ? bones[b] : end;
      const List<int> own(bones.begin() + a, bones.begin() + b);
      const Vec3 w = next >= 0 ? way(own[0], next) : own.size() > 1 ? way(own[0], own.back()) : a > 0 ? way(bones[a - 1], own[0]) : Vec3(0, 0, 1);
      runs.push_back({name, own, {}, w});
    }
  };
  const int head = roles.head.empty() ? -1 : num(roles.head);
  if (head >= 0) {
    Run& r = runs.emplace_back(Run{"head", {head}, {}, {}});
    const auto put = [&](const Str& n) { if (const int b = num(n); b >= 0) r.also.push_back(b); };
    if (!roles.jaw.empty()) put(roles.jaw);
    for (const char* s : {"Left", "Right"}) {
      if (!roles.eye.empty()) put(s + roles.eye);
      if (!roles.lid.empty()) put(s + roles.lid);
    }
  }
  chain("neck", mapped(roles.neck, num), head, 4);
  // (from behind to the front; a trunk of a few bones is one barrel in two halves, and one of many a row of them)
  List<int> trunk = mapped(roles.back, num);
  std::reverse(trunk.begin(), trunk.end());
  if (head != 0) trunk.push_back(0);
  for (const Str& n : roles.front) trunk.push_back(num(n));
  const bool few = trunk.size() <= 6;
  chain("body", trunk, -1, few ? 2 : 8);
  if (few && trunk.size() > 1) for (Run& r : runs) if (r.name == "body") r.way = way(trunk[0], trunk.back());
  for (const LegDef& l : skel.legs) {
    chain("legs", mapped(l.bones, num), num(l.toe), int(l.bones.size()));
    runs.back().also.push_back(num(l.toe));
  }
  chain("tail", mapped(roles.tail, num), -1, roles.tail.size() > 9 ? 8 : 4);
  for (const char* side : {"Left", "Right"}) chain("wing", mapped(roles.wing, [&](const Str& w) { return num(side + w); }), -1, 3);

  List<int> whose(skel.names.size(), -1);
  const auto claim = [&] { for (size_t i = 0; i < runs.size(); i++) for (const List<int>* some : {&runs[i].bones, &runs[i].also}) for (const int b : *some) if (whose[b] < 0) whose[b] = int(i); };
  claim();
  // (and what the pose language has no name for: three bones long it is a part, as a trunk is or the arm of an octopus; and else, a
  // shoulder blade or a rib, it is of the part it is on, but for what stands about a head)
  const auto ear = [&](const Str& n) { return std::any_of(roles.ears.begin(), roles.ears.end(), [&](const Str& e) { return n == "Left" + e || n == "Right" + e; }); };
  for (int i = 1; i < int(skel.names.size()); i++) {
    const int up = whose[skel.parent[i]];
    if (whose[i] >= 0 || up < 0 || ear(skel.names[i])) continue;
    List<int> more{i};
    for (;;) {
      const auto next = std::find(skel.parent.begin(), skel.parent.end(), more.back());
      if (next == skel.parent.end() || whose[next - skel.parent.begin()] >= 0) break;
      more.push_back(int(next - skel.parent.begin()));
    }
    if (more.size() > 2) {
      chain(skel.names[i].find("Wing") != Str::npos ? "wing" : runs[up].name == "head" ? "head" : "legs", more, -1, 3);
      claim();
    } else if (runs[up].name != "head") runs[up].also.push_back(i), whose[i] = up;
  }
  List<Doubles> points(runs.size());
  const FleshMesh& skin = in.skin;
  for (size_t i = 0; i < skin.pos.size() / 3; i++) {
    const int r = whose[skin.si[i * 4 + most(skin.sw, i)]];
    if (r >= 0) points[r].insert(points[r].end(), {skin.pos[i * 3], skin.pos[i * 3 + 1], skin.pos[i * 3 + 2]});
  }
  List<AnimalShape> out;
  for (size_t i = 0; i < runs.size(); i++) {
    const Run& r = runs[i];
    if (auto s = around(points[i], r.way, skel.at[r.bones[0]])) out.push_back({r.name, r.bones[r.bones.size() / 2], s->from.multiplyScalar(K).toArray(), s->to.multiplyScalar(K).toArray(), s->r * K});
  }
  return out;
}

}  // namespace

AnimalBody animalBody(const Animal& animal, double height) {
  const Room of = room(animal);
  AnimalBody out{.length = of.length, .width = of.width, .bar = height * 1.12 - animal.inside().skel.at[0].y * animal.scale()};
  for (const Str& n : animal.clipNames()) {
    const AnimalClipInfo& i = animal.info(n);
    if (i.loop && i.speed > 0 && !i.heading) out.gaits.push_back({i.name, i.speed, max(0.35 * of.length, (i.speed * i.speed) / (9.81 * grip(height)))});
  }
  out.shapes = shapes(animal);
  return out;
}

AnimalAim aimOf(const List<AnimalShape>& shapes, const List<Vec3>& at, double K) {
  List<AnimalShape> all;
  for (const AnimalShape& s : shapes) if (s.name == "body") all.push_back(s);
  if (all.empty()) all = shapes;
  if (all.empty()) return {};
  const int n = int(all.size());
  const AnimalShape& fore = all[std::min(n - 1, (n + 1) / 2)];
  V3 sum{};
  for (const AnimalShape& s : all) for (int e = 0; e < 3; e++) sum[e] += (s.from[e] + s.to[e]) / (2 * n);
  const Vec3& j = at[fore.bone];
  return {fore.bone, {sum[0] - j.x * K, sum[1] - j.y * K, sum[2] - j.z * K}};
}

}  // namespace fx::animals
