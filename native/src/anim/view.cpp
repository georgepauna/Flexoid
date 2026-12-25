#include "view.h"

#include "../core/math.h"

/**
 * What the one who plays sees of their own hands: clips for a camera between the figure's eyes (`FirstPerson`,
 * `GameOptions::only` "arms"). The figure stands still under them and only the arms act, so that the camera has no
 * movement it did not ask for: no breath, no sway, no recoil. Those are the game's.
 *
 * Everything is placed from the middle between the eyes, in metres (a gun has its own size): x to the left, y up, z
 * ahead. The gun is posed as a thing, frame by frame, and the hands go where they are on it. Which gun that is the
 * character is told (`Workplace::gun`, `Flexoid::armed`), and the clip is baked for it: its own fore-end, magazine and
 * sights. A frame of a hand is that of its grip point: +Y out of the fist past the thumb, +Z the knuckles' way, and
 * the palm faces the right (-X) in a left hand.
 */
namespace fx::anim {

using props::Gun;
using props::GUNS;

namespace {

/** The turn whose axes these are. */
Quat turnOf(const Vec3& x, const Vec3& y, const Vec3& z) { return Quat().setFromRotationMatrix(Mat4().makeBasis(x, y, z)); }

}  // namespace

Frame3 view::fr(const V3& p, const V3& fwd, const V3& up) {
  const Vec3 z = Vec3(fwd).normalize();
  Vec3 y(up);
  y.addScaledVector(z, -y.dot(z)).normalize();
  return {Vec3(p), turnOf(Vec3().crossVectors(y, z), y, z)};
}
Frame3 view::on(const Frame3& a, const Frame3& b) { return {Vec3(b.p).applyQuaternion(a.q).add(a.p), Quat(a.q).multiply(b.q)}; }
Frame3 view::moved(const Frame3& a, const V3& d, double k) { return {Vec3(a.p).addScaledVector(Vec3(d), k), a.q}; }

Fn<Frame3(double)> view::path(List<Key> keys) {
  const auto along = [&](int c) {
    List<V2> way;
    for (const Key& k : keys) way.push_back({k.t, k.frame.p.getComponent(c)});
    return curve(way);
  };
  return [x = along(0), y = along(1), z = along(2), keys = std::move(keys)](double t) -> Frame3 {
    const int last = int(keys.size()) - 1;
    int i = 0;
    while (i < last - 1 && t >= keys[i + 1].t) i++;
    const Key &a = keys[i], &b = keys[std::min(last, i + 1)];
    return {Vec3(x(t), y(t), z(t)), Quat(a.frame.q).slerp(b.frame.q, &a == &b ? 0 : smoothstep(a.t, b.t, t))};
  };
}

void view::hand(Pose& p, Hand side, const Frame3& f, const V3& elbow, double roll, Space space) {
  const double s = side == L ? 1 : -1, K = p.size;
  const Vec3 y = Vec3(0, 1, 0).applyQuaternion(f.q), z = Vec3(0, 0, 1).applyQuaternion(f.q);
  p.reach(side, {.at = {(s * f.p.x) / K, f.p.y / K, f.p.z / K}, .space = space, .point = "grip", .elbow = elbow, .roll = roll});
  p.grip(side, {.up = y.toArray(), .fwd = z.toArray(), .lead = "fwd"});
}

namespace {

using view::fr;
using view::moved;
using view::on;
using view::path;

// ---- the hands on a gun -------------------------------------------------------------------------

/** The palm of a closed hand from its grip point. */
constexpr double PALM = 0.0165;
/** A left hand under a thing, its palm up and a little to the right: where it is on a fore-end. It lies across it aslant, the fingers ahead and to the right, as a forearm from behind brings it (square to the barrel the wrist would bend 77 degrees). */
Frame3 under(const V3& at) {
  const Vec3 palm = Vec3(-0.42, 0.9, 0).normalize(), x = Vec3(palm).negate(), y = Vec3(0, 0, 1).applyAxisAngle(palm, 34 * DEG), z = Vec3().crossVectors(x, y);
  return {Vec3(at).addScaledVector(palm, -PALM * 0.6), turnOf(x, y, z)};
}
/** Over a thing from the left and above, the fingers to its right and the thumb back: on a charging handle, on a slide. */
Frame3 over(const V3& at) { return {Vec3(at).add(Vec3(0.012, PALM * 0.7, 0)), turnOf(Vec3(0, 1, 0), Vec3(0, 0, -1), Vec3(-1, 0, 0))}; }
/** The other side of the fist on a pistol: the palm on the left of the grip, the fingers round the front of the first hand's. */
Frame3 beside(const V3& at) { return fr({at[0] + 0.03, at[1] - 0.012, at[2] - 0.002}, {-0.35, -0.12, 0.93}, {0.12, 0.95, 0.2}); }

/**
 * Where a gun is before the eyes: at the hip, at the eye, out of sight, across the body on the run, up and rolled to be
 * worked on, turned over to be fed from below, and held off for its handle to be reached.
 */
struct Held { Frame3 hip, sights, low, sprint, work, tipped, cock; };
Held heldAt(const Gun& g, double size) {
  // (a small body's arms are short and its gun as long: it is held nearer)
  const double n = 0.5 * min(0, size - 1.02);
  const Frame3 sights{Vec3(-g.eye[0], -g.eye[1], -g.eye[2]), Quat()};
  if (g.isLong) return {
    .hip = fr({-0.086, -0.205, 0.172 + n}, {0.05, 0.035, 1}, {0.03, 1, 0}),
    .sights = sights,
    .low = fr({-0.1, -0.46, 0.14}, {0.12, -0.75, 1}, {0, 1, 0}),
    .sprint = fr({-0.085, -0.235, 0.24}, {0.86, 0.16, 0.6}, {0.05, 1, 0.1}),
    .work = fr({-0.095, -0.095, 0.25 + n}, {0.2, 0.3, 1}, {-0.55, 1, 0}),
    .tipped = fr({-0.085, -0.1, 0.25 + n}, {0.3, 0.16, 1}, {-1, 0.6, 0}),
    .cock = fr({-0.055, -0.175, 0.37 + n}, {0.12, 0.12, 1}, {-0.3, 1, 0}),
  };
  return {
    .hip = fr({-0.055, -0.165, 0.4}, {0.04, 0.03, 1}, {0.03, 1, 0}),
    .sights = sights,
    .low = fr({-0.08, -0.45, 0.28}, {0.1, -0.8, 1}, {0, 1, 0}),
    .sprint = fr({-0.05, -0.2, 0.34}, {0.35, 0.75, 0.7}, {0.1, 0.6, -0.75}),
    .work = fr({-0.05, -0.055, 0.35}, {0.2, 0.36, 1}, {-0.3, 1, 0}),
    .tipped = fr({-0.05, -0.055, 0.35}, {0.2, 0.36, 1}, {-0.3, 1, 0}),
    .cock = fr({-0.04, -0.12, 0.4}, {0.16, 0.2, 1}, {-0.25, 1, 0}),
  };
}
/** One of those places. */
using Where = Frame3 Held::*;

/** The pouches on the belt, under the picture on the left: where a magazine, a shell or a grenade comes from. */
const Frame3& BELT() { static const Frame3 f = fr({0.17, -0.52, 0.14}, {0.1, -0.35, 1}, {0, 1, 0.3}); return f; }

/** The body under the arms: standing and still, the left shoulder brought forward for a long gun, the head level. */
void still(Pose& p, bool isLong) {
  p.spine(0, isLong ? -30 : -6, 0);
  p.head(0, isLong ? 30 : 6, 0);
  p.headLevel = 1;
  p.arm(L, {.raise = -70, .elbow = 20, .shrug = 6}).arm(R, {.raise = -70, .elbow = 20, .shrug = 4});
}
/** Both hands on a gun at `g`: the first round its grip with a finger on the trigger (`pull` 0..1, or off it: -1), the other at `l`, its fingers as far shut as `curl`. */
void holdGun(Pose& p, const Gun& gun, const Frame3& g, const Frame3& l, double pull, double curl = 0.72) {
  still(p, gun.isLong);
  view::hand(p, R, g, {0.75, -1, -0.35});
  view::hand(p, L, l, {0.55, -1, -0.1}, 60);
  p.fingers(R, 0.88, pull < 0 ? 0.22 : 0.46 + 0.16 * pull).fingers(L, curl);
}

/** What hauls the action of a gun back: its handle, or its bolt where it has none. */
const V3& hauled(const Gun& gun) {
  const props::PropMove* handle = gun.moves.find("handle");
  return *(handle ? *handle : gun.moves.at("bolt")).slide;
}

// ---- the clips ----------------------------------------------------------------------------------

/** The left hand by its stations: on the gun (which moves under it), or in a place before the eyes; and how far off that. */
struct Stop {
  double t = 0;
  Frame3 frame;
  Opt<GunSpot> spot;
  V3 off{};
  Stop(double t, const Frame3& frame) : t(t), frame(frame) {}
  Stop(double t, GunSpot spot, const V3& off = {}) : t(t), spot(spot), off(off) {}
};
/** Where that hand is at `t`, with the gun at `gun` then: a hand on its way to a gun that turns goes to where that is now. */
Frame3 other(const GunId& id, const List<Stop>& stops, const Frame3& gun, double t) {
  List<view::Key> keys;
  for (const Stop& s : stops) keys.push_back({s.t, s.spot ? on(gun, moved(handOn(id, *s.spot), s.off)) : s.frame});
  return path(std::move(keys))(t);
}

/** From one place of the gun to another with both hands on it, there `after` seconds before the end. */
ClipDef shift(const char* label, double duration, Where from, Where to, bool holds = true, double after = 0) {
  return {.label = label, .group = "View", .duration = duration, .loop = false, .holds = holds, .sized = true, .fine = true,
    .fn = [=](Pose& p, double t) {
      const GunId id = gunOf(p);
      const Gun& gun = GUNS().at(id);
      const Held at = heldAt(gun, p.size);
      const Frame3 g = path(after ? List<view::Key>{{0, at.*from}, {duration - after, at.*to}, {duration, at.*to}} : List<view::Key>{{0, at.*from}, {duration, at.*to}})(t);
      holdGun(p, gun, g, on(g, handOn(id, "fore")), to == &Held::sprint || to == &Held::low ? -1 : 0);
    }, .body = 0};
}
ClipDef hold(const char* label, double duration, Where at) {
  return {.label = label, .group = "View", .duration = duration, .loop = true, .sized = true,
    .fn = [=](Pose& p) {
      const GunId id = gunOf(p);
      const Gun& gun = GUNS().at(id);
      const Frame3 g = heldAt(gun, p.size).*at;
      holdGun(p, gun, g, on(g, handOn(id, "fore")), at == &Held::sprint ? -1 : 0);
    }, .body = 0};
}

constexpr double FIRE = 0.2;
/** One round: the trigger and the bolt, and the hands where they are. */
ClipDef fire(const char* label, Where at) {
  const Curve k = curve({{0, 1}, {0.07, 1}, {FIRE, 0}});
  return {.label = label, .group = "View", .duration = FIRE, .loop = false, .sized = true, .fine = true,
    .works = {{.part = "trigger", .keys = {{0, 1}, {0.07, 1}, {0.16, 0}}}, {.part = "bolt", .keys = {{0, 0}, {0.034, 1}, {0.05, 1}, {0.1, 0}}}},
    .fn = [=](Pose& p, double t) {
      const GunId id = gunOf(p);
      const Gun& gun = GUNS().at(id);
      const Frame3 g = heldAt(gun, p.size).*at;
      holdGun(p, gun, g, on(g, handOn(id, "fore")), k(t));
    }, .body = 0};
}

constexpr double RACK = 0.55;
/** The pump hauled back and shoved home by the hand on it (of a gun with none: the handle that cocks it). */
ClipDef rack(const char* label, Where at) {
  const List<V2> pump{{0, 0}, {0.08, 0}, {0.21, 1}, {0.26, 1}, {0.4, 0}, {RACK, 0}};
  const Curve k = curve(pump);
  return {.label = label, .group = "View", .duration = RACK, .loop = false, .sized = true, .fine = true,
    .works = {{.part = "handle", .keys = pump}, {.part = "bolt", .keys = pump}},
    .fn = [=](Pose& p, double t) {
      const GunId id = gunOf(p);
      const Gun& gun = GUNS().at(id);
      const Frame3 g = heldAt(gun, p.size).*at, fore = handOn(id, "fore"), handle = handOn(id, "handle");
      const double back = hauled(gun)[2];
      const Frame3 l = id == "pumpgun" ? moved(fore, {0, 0, back * k(t)}) : path({{0, fore}, {0.08, handle}, {0.21, moved(handle, {0, 0, back})}, {0.3, moved(handle, {0.02, 0.02, back})}, {RACK, fore}})(t);
      holdGun(p, gun, g, on(g, l), -1);
    }, .body = 0};
}

ClipDef reload(const char* label, bool empty) {
  constexpr auto T = RELOAD;
  constexpr double last = 2.3;
  const double D = empty ? T.empty : T.whole;
  // the magazine going home lifts the gun, the handle hauled back tugs it: what the hands do to it, no recoil
  const Curve seat = curve({{T.home - 0.05, 0}, {T.home, 1}, {T.home + 0.16, 0}}), tug = curve({{T.grab, 0}, {T.back, 1}, {T.back + 0.16, 0}}), rip = curve({{T.on, 0}, {T.out + 0.03, 1}, {T.clear + 0.1, 0}});
  ClipDef d{.label = label, .group = "View", .duration = D, .loop = false, .sized = true, .fine = true,
    .works = {{.part = "magazine", .held = {{T.out, T.gone}, {T.had, T.home}}, .gone = {{T.gone, T.had}}}},
    .fn = [=](Pose& p, double t) {
      const GunId id = gunOf(p);
      const Gun& gun = GUNS().at(id);
      const Held at = heldAt(gun, p.size);
      List<view::Key> way{{0, at.hip}, {0.36, at.work}, {1.62, at.work}};
      if (empty) way.push_back({1.92, at.cock}), way.push_back({last, at.cock});
      way.push_back({D - 0.06, at.hip}), way.push_back({D, at.hip});
      const Frame3 g = moved(path(way)(t), {0, 0.012 * seat(t) - 0.008 * rip(t), empty ? -0.014 * tug(t) : 0});
      const auto down = [&](double k) -> V3 { return {gun.out[0] * k, gun.out[1] * k, gun.out[2] * k}; };
      List<Stop> stops{
        {0, "fore"}, {0.08, "fore"}, {T.on, "magazine"}, {T.out, "magazine"}, {T.clear, "magazine", down(0.13)}, {T.gone, BELT()}, {T.had, BELT()},
        {1.3, "magazine", down(0.14)}, {T.at, "magazine", down(0.05)}, {T.home, "magazine"}, {T.home + 0.08, "magazine"},
      };
      if (empty) {
        const V3 back = hauled(gun);
        for (const Stop& s : List<Stop>{{T.grab - 0.04, "handle", {0.02, 0.02, 0}}, {T.grab, "handle"}, {T.back, "handle", back}, {T.back + 0.12, "handle", {0.035, 0.03, back[2] - 0.03}}}) stops.push_back(s);
      }
      stops.push_back({D - 0.14, "fore"}), stops.push_back({D, "fore"});
      // the fingers open on their way to a magazine, and to the fore-end again
      const double grab = clamp(smoothstep(0.08, 0.2, t) * (1 - smoothstep(0.3, T.on, t)) + smoothstep(T.gone - 0.1, T.gone, t) * (1 - smoothstep(T.gone, T.had, t)) + smoothstep(T.home + 0.08, T.home + 0.2, t) * (1 - smoothstep(empty ? T.grab - 0.1 : D - 0.24, empty ? T.grab : D - 0.12, t)), 0, 1);
      holdGun(p, gun, g, other(id, stops, g, t), -1, 0.74 - 0.42 * grab);
    }, .body = 0};
  if (empty) {
    d.works.push_back({.part = "bolt", .keys = {{0, 1}, {T.back, 1}, {T.shut, 0}, {T.empty, 0}}});
    d.works.push_back({.part = "handle", .keys = {{0, 0}, {T.grab, 0}, {T.back, 1}, {T.shut + 0.02, 0}, {T.empty, 0}}});
  }
  return d;
}

/** The moments of a shell, and how long the round of one is. */
constexpr struct { double had = 0.12, at = 0.44, home = 0.56, all = 0.76; } SHELL;
/** Turning the gun over to be loaded, a shell into it, and turning it back. */
enum class Loading { begins, goesOn, ends };
ClipDef shell(const char* label, double duration, Loading part) {
  ClipDef d{.label = label, .group = "View", .duration = duration, .loop = part == Loading::goesOn, .holds = part == Loading::begins, .sized = true, .fine = true,
    .fn = [=](Pose& p, double t) {
      constexpr auto S = SHELL;
      const GunId id = gunOf(p);
      const Gun& gun = GUNS().at(id);
      const Held at = heldAt(gun, p.size);
      const Frame3 g = part == Loading::goesOn ? at.tipped : part == Loading::begins ? path({{0, at.hip}, {duration, at.tipped}})(t) : path({{0, at.tipped}, {duration, at.hip}})(t);
      const props::PropMove* move = gun.moves.find("shell");
      const V3 in = move && move->slide ? *move->slide : V3{0, 0.02, 0.05};
      const List<Stop> stops = part == Loading::begins ? List<Stop>{{0, "fore"}, {duration, BELT()}}
        : part == Loading::ends ? List<Stop>{{0, BELT()}, {duration, "fore"}}
        : List<Stop>{{0, BELT()}, {S.had, BELT()}, {S.at, "shell", {0, -0.03, -0.03}}, {S.at + 0.05, "shell"}, {S.home, "shell", in}, {S.all, BELT()}};
      holdGun(p, gun, g, other(id, stops, g, t), -1, part == Loading::goesOn ? 0.8 - 0.3 * smoothstep(S.home, S.home + 0.08, t) * (1 - smoothstep(S.all - 0.08, S.all, t)) : 0.6);
    }, .body = 0};
  if (part == Loading::goesOn) d.works = {{.part = "shell", .held = {{SHELL.had, SHELL.home}}}};
  return d;
}

/** The clips with a gun in the hands. */
void guns(Named<ClipDef>& d) {
  d["ViewIdle"] = hold("View: ready", 3, &Held::hip);
  d["ViewRaise"] = shift("View: gun up", 0.45, &Held::low, &Held::hip, false, 0.06);
  d["ViewLower"] = shift("View: gun down", 0.35, &Held::hip, &Held::low);
  d["ViewAim"] = shift("View: into the sights", 0.22, &Held::hip, &Held::sights);
  d["ViewUnaim"] = shift("View: out of the sights", 0.22, &Held::sights, &Held::hip, false);
  d["ViewFire"] = fire("View: fire", &Held::hip);
  d["ViewFireAim"] = fire("View: fire, in the sights", &Held::sights);
  d["ViewRack"] = rack("View: work the pump", &Held::hip);
  d["ViewRackAim"] = rack("View: work the pump, in the sights", &Held::sights);
  d["ViewReload"] = reload("View: reload, a round left", false);
  d["ViewReloadEmpty"] = reload("View: reload, empty", true);
  d["ViewShellIn"] = shell("View: turn the gun over to load", 0.4, Loading::begins);
  d["ViewShell"] = shell("View: load a shell", SHELL.all, Loading::goesOn);
  d["ViewShellOut"] = shell("View: done loading", 0.4, Loading::ends);
  d["ViewSprintIn"] = shift("View: into the sprint", 0.25, &Held::hip, &Held::sprint);
  d["ViewSprint"] = hold("View: sprint carry", 2, &Held::sprint);
  d["ViewSprintOut"] = shift("View: out of the sprint", 0.22, &Held::sprint, &Held::hip, false);

  d["ViewMelee"] = {.label = "View: strike with the gun", .group = "View", .duration = 0.7, .loop = false, .sized = true, .fine = true,
    .fn = [](Pose& p, double t) {
      const GunId id = gunOf(p);
      const Gun& gun = GUNS().at(id);
      const Frame3 hip = heldAt(gun, p.size).hip;
      // drawn back to the right shoulder, and the butt driven out across the picture; a pistol goes out in the fist
      const Frame3 wound = gun.isLong ? fr({-0.15, -0.2, 0.12}, {0.55, 0.35, 0.8}, {-0.2, 1, 0}) : fr({-0.13, -0.06, 0.24}, {0.1, 0.7, 0.7}, {0, 0.7, -0.7});
      const Frame3 hit = gun.isLong ? fr({-0.02, -0.12, 0.34}, {0.96, 0.34, -0.16}, {-0.3, 1, 0.2}) : fr({0.02, -0.06, 0.5}, {0.55, -0.1, 0.85}, {0.35, 0.95, 0});
      const Frame3 past = gun.isLong ? fr({0.04, -0.15, 0.31}, {0.93, 0.24, -0.36}, {-0.3, 1, 0.2}) : fr({0.08, -0.15, 0.44}, {0.75, -0.35, 0.6}, {0.45, 0.9, 0});
      const Frame3 g = path({{0, hip}, {0.13, wound}, {0.24, hit}, {0.33, past}, {0.64, hip}, {0.7, hip}})(t);
      holdGun(p, gun, g, on(g, handOn(id, "fore")), -1);
    }, .body = 0};

  d["ViewThrow"] = {.label = "View: throw a grenade", .group = "View", .duration = 1.75, .loop = false, .sized = true, .fine = true,
    .works = {{.part = "pin", .keys = {{0, 0}, {0.72, 0}, {0.84, 1}}, .gone = {{0.86, 9}}}, {.part = "lever", .keys = {{0, 0}, {1.2, 0}, {1.26, 1}}}},
    .fn = [](Pose& p, double t) {
      const GunId id = gunOf(p);
      const Gun& gun = GUNS().at(id);
      const Frame3 hip = heldAt(gun, p.size).hip;
      // the gun stays in its fist, low and laid over; the other hand has a grenade from the belt, the pin drawn on the
      // finger that lies along the gun, and throws it from beside the ear
      const Frame3 aside = gun.isLong ? fr({-0.115, -0.25, 0.19}, {0.24, 0.42, 1}, {0.35, 1, 0}) : fr({-0.1, -0.2, 0.36}, {0.25, 0.5, 1}, {0.3, 1, 0});
      const Frame3 g = path({{0, hip}, {0.35, aside}, {1.4, aside}, {1.75, hip}})(t);
      const Frame3 before = fr({0.03, -0.12, 0.38}, {-0.55, 0.1, 0.8}, {-0.1, 1, -0.1}), pulled = fr({0.1, -0.085, 0.35}, {-0.5, 0.15, 0.8}, {0, 1, -0.1});
      const Frame3 back = fr({0.2, 0.02, 0.1}, {-0.15, 0.65, 0.75}, {0.1, 0.8, -0.6}), off = fr({0.1, 0.05, 0.47}, {-0.15, 0.1, 1}, {0.05, 0.9, 0.42}), after = fr({0.0, -0.2, 0.46}, {-0.4, -0.65, 0.65}, {-0.1, 0.6, 0.8});
      const Frame3 l = other(id, {{0, "fore"}, {0.06, "fore"}, {0.32, BELT()}, {0.4, BELT()}, {0.66, before}, {0.72, before}, {0.86, pulled}, {1.02, back}, {1.08, back}, {1.2, off}, {1.33, after}, {1.66, "fore"}, {1.75, "fore"}}, g, t);
      const double open = smoothstep(1.17, 1.22, t) * (1 - smoothstep(1.45, 1.6, t)), grab = smoothstep(0.08, 0.2, t) * (1 - smoothstep(0.32, 0.4, t));
      holdGun(p, gun, g, l, -1, 0.72 - 0.55 * open - 0.4 * grab);
    }, .body = 0};

  for (auto& [name, def] : d) def.armed = true;
}

/** The clips with something else in them. */
void bare(Named<ClipDef>& d) {
  d["ViewInject"] = {.label = "View: inject", .group = "View", .duration = 2.1, .loop = false, .sized = true, .fine = true,
    .fn = [] {
      // the left arm laid across before the eyes, the inside of it up, and the injector put to it with the right
      const Frame3 lowL = fr({0.2, -0.55, 0.2}, {0, 0, 1}), lowR = fr({-0.2, -0.55, 0.2}, {0, 0, 1}, {0, 1, 0});
      const Frame3 arm = fr({-0.12, -0.13, 0.43}, {-0.92, 0.2, 0.3}, {-0.2, 0.25, -0.95});
      const Frame3 above = fr({-0.085, 0.005, 0.37}, {0.2, 0.05, 1}, {0.62, -0.78, 0.05}), to = fr({-0.058, -0.05, 0.4}, {0.2, 0.05, 1}, {0.62, -0.78, 0.05});
      const auto left = path({{0, lowL}, {0.45, arm}, {1.62, arm}, {2.05, lowL}, {2.1, lowL}});
      const auto right = path({{0, lowR}, {0.55, above}, {0.68, above}, {0.78, to}, {1.4, to}, {1.56, above}, {2.0, lowR}, {2.1, lowR}});
      return [=](Pose& p, double t) {
        still(p, false);
        view::hand(p, L, left(t), {0.9, -0.75, 0}, 60);
        view::hand(p, R, right(t), {1, -0.2, -0.2});
        const double squeeze = smoothstep(0.8, 0.9, t) * (1 - smoothstep(1.35, 1.45, t));
        p.fingers(R, 0.8, 0.55 + 0.3 * squeeze).fingers(L, 0.4 + 0.35 * smoothstep(0.6, 0.8, t) * (1 - smoothstep(1.4, 1.7, t)));
      };
    }(), .body = 0};

  d["ViewPlant"] = {.label = "View: stick a charge to a door", .group = "View", .duration = 2.3, .loop = false, .sized = true, .fine = true,
    .works = {{.part = "switch", .keys = {{0, 0}, {1.47, 0}, {1.54, 1}}}},
    .fn = [] {
      // carried up by its handle with the other hand on its edge, pressed on flat, the switch on it thrown
      constexpr double X = VIEW_DOOR[0], Y = VIEW_DOOR[1], Z = VIEW_DOOR[2], face = props::CHARGE_FACE;
      const Frame3 lowR = fr({-0.1, -0.6, 0.24}, {0, 0.4, 1}), lowL = fr({0.18, -0.6, 0.22}, {0, 0, 1});
      const Frame3 near = fr({X, Y - 0.05, Z - face - 0.14}, {0, 0.1, 1}), set = fr({X, Y, Z - face}), done = fr({X - 0.02, Y - 0.06, Z - face - 0.13}, {0.1, 0.1, 1});
      const Frame3 edge = fr({0.125, 0.0, face - 0.03}, {-0.25, 0.25, 0.95}, {0.1, 1, 0}), knob = fr({X + 0.022, Y + 0.075, Z - face - 0.03}, {-0.55, 0.25, 0.8}, {0.3, 0.9, -0.2});
      const auto charge = path({{0, lowR}, {0.5, near}, {0.62, near}, {0.8, set}, {2.3, set}});
      const auto right = path({{0, lowR}, {0.5, near}, {0.62, near}, {0.8, set}, {1.02, set}, {1.25, done}, {1.7, lowR}, {2.3, lowR}});
      return [=](Pose& p, double t) {
        const Frame3 held = on(charge(t), edge);
        const auto left = path({{0, lowL}, {0.5, held}, {1.05, held}, {1.36, moved(knob, {0.02, 0.015, -0.03})}, {1.46, knob}, {1.54, moved(knob, {0, -0.012, 0})}, {1.66, moved(knob, {0.02, 0, -0.06})}, {2.25, lowL}, {2.3, lowL}});
        still(p, false);
        view::hand(p, R, right(t), {0.9, -0.8, -0.3});
        view::hand(p, L, left(t), {0.9, -0.7, 0}, 10);
        const double flip = smoothstep(1.1, 1.3, t) * (1 - smoothstep(1.75, 1.95, t));
        p.fingers(R, 0.8 - 0.45 * smoothstep(1.0, 1.1, t)).fingers(L, 0.3 + 0.5 * flip, 0.3 - 0.1 * flip);
      };
    }(), .body = 0};
}

}  // namespace

Frame3 handOn(const GunId& id, GunSpot spot) {
  const Gun& g = GUNS().at(id);
  if (spot == GunSpot::fore) return g.isLong ? under(g.fore) : beside(g.fore);
  if (spot == GunSpot::handle) return id == "pumpgun" ? under(g.fore) : over(g.handle);
  // (a shell stands out of the front of the fist, or there would be none to see)
  if (spot == GunSpot::shell) return under({g.magazine[0], g.magazine[1], g.magazine[2] - 0.05});
  if (id == "lmg" || !g.isLong) return under(g.magazine);
  // (round the magazine from its left, in line with it)
  return fr(g.magazine, {0, 0.12, 1}, {-g.out[0], -g.out[1], -g.out[2]});
}

GunId gunOf(const Pose& p) { return p.work().gun.empty() ? "carbine" : p.work().gun; }

const Named<ClipDef>& VIEW() {
  static const Named<ClipDef> all = [] {
    Named<ClipDef> d;
    guns(d);
    bare(d);
    return d;
  }();
  return all;
}

const Named<List<ClipMark>>& VIEW_MARKS() {
  constexpr auto T = RELOAD;
  static const Named<List<ClipMark>> all{
    {"ViewFire", {{0, "launch", RightHand}}},
    {"ViewFireAim", {{0, "launch", RightHand}}},
    {"ViewRack", {{0.21, "reach", LeftHand}, {0.4, "stow", LeftHand}}},
    {"ViewRackAim", {{0.21, "reach", LeftHand}, {0.4, "stow", LeftHand}}},
    {"ViewReload", {{T.on, "reach", LeftHand}, {T.out, "take", LeftHand}, {T.gone, "release", LeftHand}, {T.had, "take", LeftHand}, {T.home, "stow", LeftHand}}},
    {"ViewReloadEmpty", {{T.on, "reach", LeftHand}, {T.out, "take", LeftHand}, {T.gone, "release", LeftHand}, {T.had, "take", LeftHand}, {T.home, "stow", LeftHand}, {T.grab, "reach", LeftHand}, {T.shut, "stow", LeftHand}}},
    {"ViewShell", {{SHELL.had, "take", LeftHand}, {SHELL.home, "stow", LeftHand}}},
    {"ViewMelee", {{0.24, "strike", RightHand}}},
    {"ViewThrow", {{0.4, "take", LeftHand}, {0.72, "reach", LeftHand}, {1.2, "launch", LeftHand}}},
    {"ViewInject", {{0.78, "reach", RightHand}, {1.4, "release", RightHand}}},
    {"ViewPlant", {{0.8, "reach", RightHand}, {1.02, "release", RightHand}, {1.47, "reach", LeftHand}}},
  };
  return all;
}

}  // namespace fx::anim
