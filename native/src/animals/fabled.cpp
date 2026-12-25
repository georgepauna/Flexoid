#include "fabled.h"
#include "birds.h"
#include "tallbirds.h"
#include "wear.h"

namespace fx::animals::fabled {

using namespace quadruped_clips;
using birds::feather, birds::FeatherOptions;
using tallbirds::fixed;
using A = ClipContext;

namespace {

struct Side { Str name; int g; };
const Side SIDES[] = {{"Left", 1}, {"Right", -1}};
const Str ARM[] = {"WingArm", "WingFore", "WingHand"};
/** Which way something goes in the side view, degrees: 0 down, 90 ahead, -90 back, 180 up. */
double way(const Vec3& a, const Vec3& b) { return atan2(b.z - a.z, -(b.y - a.y)) / DEG; }
double near(double a, double to) { return a + 360 * fx::round((to - a) / 360); }
void put(Floats& to, int at, const Vec3& p) { for (int e = 0; e < 3; e++) to[at * 3 + e] = static_cast<float>(p[e]); }
Skin blended(const Skin& a, const Skin& b, double t) {
  Skin s;
  for (size_t n = 0; n < s.size(); n++) s[n] = static_cast<float>(lerp(a[n], b[n], t));
  return s;
}
List<double> mixed(const List<double>& a, const List<double>& b, double k) { return mapped(a, [&](double v, int i) { return lerp(v, b[i], k); }); }
/** Whether it stands on its wings. */
bool walks(const APose& p) { const WingRig* rig = rigOf(p.skel); return rig && rig->plan.walks; }
double neckOf(const A& a) { const double* n = a.body.find("neck"); return n ? *n : 1; }

}  // namespace

// ---- the skeleton ------------------------------------------------------------------------------------------------------------------------------
Skel beast(const QuadJoints& q, const BeastMore& o) {
  Skel s;
  const auto mid = [](const YZ& p) { return V3{0, p[0], p[1]}; };
  /** A chain of bones on the middle line: `Neck1`, `Neck2` … */
  const auto chain = [&](const Str& name, const Str& from, const YZ* at, int n) {
    List<Str> all = filled(n, [&](int i) { return name + std::to_string(i + 1); });
    for (int i = 0; i < n; i++) s.bone(all[i], i ? all[i - 1] : from, mid(at[i]));
    return all;
  };
  s.bone("Body", nullptr, mid(q.body));
  const List<Str> back = chain("Back", "Body", o.back.data(), static_cast<int>(o.back.size()));
  s.bone("Loin", back.empty() ? Str("Body") : back.back(), mid(q.loin)).bone("Hips", "Loin", mid(q.hips));
  const List<Str> front = chain("Front", "Body", o.front.data(), static_cast<int>(o.front.size()));
  s.bone("Chest", front.empty() ? Str("Body") : front.back(), mid(q.chest));
  const List<Str> neck = chain("Neck", "Chest", q.neck.data(), static_cast<int>(q.neck.size()));
  s.bone("Head", neck.back(), mid(q.head)).bone("Jaw", "Head", mid(q.jaw)).pair("Eye", "Head", q.eye.v()).pair("Lid", "Head", q.eye.v());
  List<Str> ears;
  for (int i = 0; i + 1 < static_cast<int>(q.ear.size()); i++) {
    ears.push_back(i ? "Ear" + std::to_string(i + 1) : Str("Ear"));
    s.pair(ears[i], i ? ears[i - 1] : Str("Head"), q.ear[i]);
  }
  const List<Str> tail = chain("Tail", "Hips", q.tail.data(), static_cast<int>(q.tail.size()) - 1);
  // (a leg goes from where it hangs out to where it stands)
  const auto out = [](const auto& l, double top, double low) {
    return [x = l.x, foot = l.foot.value_or(l.x), top, low](const YZ& p) { return V3{lerp(x, foot, clamp((top - p[0]) / (top - low), 0, 1)), p[0], p[1]}; };
  };
  const QuadJoints::Fore& f = q.fore;
  const QuadJoints::Hind& h = q.hind;
  if (!o.noFore) {
    const auto F = out(f, f.shoulder[0], f.ball[0]);
    s.pair("Blade", "Chest", {f.x * 0.8, f.blade[0], f.blade[1]});
    s.pair("UpperArm", "Blade", F(f.shoulder)).pair("Forearm", "UpperArm", F(f.elbow)).pair("Hand", "Forearm", F(f.wrist)).pair("Paw", "Hand", F(f.ball));
  }
  const auto H = out(h, h.hip[0], h.ball[0]);
  s.pair("Thigh", "Hips", H(h.hip)).pair("Shin", "Thigh", H(h.knee)).pair("Foot", "Shin", H(h.hock)).pair("Toe", "Foot", H(h.ball));
  for (const auto& [side, g] : SIDES) {
    if (!o.noFore) s.legs.push_back({.id = Str("F") + side[0], .side = g, .kind = "fore", .bones = {side + "UpperArm", side + "Forearm", side + "Hand"}, .toe = side + "Paw", .blade = side + "Blade", .fold = {1, 0.12}, .axis = {-1, 0, 0}});
    s.legs.push_back({.id = Str("H") + side[0], .side = g, .kind = "hind", .bones = {side + "Thigh", side + "Shin", side + "Foot"}, .toe = side + "Toe", .fold = {1, 0.85}, .axis = {1, 0, 0}});
  }
  s.roles = {.front = listOf<Str>(front, "Chest"), .back = listOf<Str>(back, "Loin", "Hips"), .neck = neck, .head = "Head", .jaw = "Jaw", .tail = tail, .ears = ears, .eye = "Eye", .lid = "Lid"};
  return s;
}

const WingRig* rigOf(const Skel& s) { return s.kept.find<WingRig>(); }

Skel wingBones(Skel s, const WingPlan& w, const Str& bone) {
  const Vec3 J[] = {v3(w.shoulder), v3(w.elbow), v3(w.wrist), v3(w.tip.value_or(w.wrist))};
  WingRig rig{.plan = w, .beat = w.beat};
  if (w.walks) s.pair("WingRoot", bone, w.shoulder);
  s.pair(ARM[0], w.walks ? Str("WingRoot") : bone, w.shoulder).pair(ARM[1], ARM[0], w.elbow).pair(ARM[2], ARM[1], w.wrist);
  const double rest[] = {way(J[0], J[1]), way(J[1], J[2]), w.tip ? way(J[2], J[3]) : way(J[1], J[2])};
  for (int i = 0; i < 3; i++) rig.bones.push_back({.name = ARM[i], .up = i - 1, .rest = near(rest[i], w.open[i]), .open = w.open[i], .kind = i == 0 ? 0 : 1});
  for (size_t i = 0; i < w.rays.size(); i++) {
    const Ray& r = w.rays[i];
    const int a = static_cast<int>(min(2, floor(r.from)));
    Vec3 p = J[a].clone().lerp(J[a + 1], r.from - a);
    WingRig::Line ray{.line = {p}};
    for (size_t k = 0; k < r.rest.size(); k++) {
      const Str name = "Ray" + std::to_string(i + 1) + (k ? Str(1, "bcd"[k - 1]) : Str());
      const double d = r.rest[k], l = r.len[k];
      if (k < r.x.size()) p.x = r.x[k];
      s.pair(name, k ? ray.bones[k - 1] : ARM[a], p.toArray());
      ray.bones.push_back(name);
      rig.bones.push_back({.name = name, .up = k ? static_cast<int>(rig.bones.size()) - 1 : a, .rest = near(d, r.open[k]), .open = r.open[k], .kind = 2});
      p.add({0, -cos(d * DEG) * l, sin(d * DEG) * l});
      if (k + 1 < r.x.size()) p.x = r.x[k + 1];
      ray.line.push_back(p);
    }
    ray.line[0].x = s.j("Left" + ray.bones[0])[0];
    rig.rays.push_back(ray);
  }
  if (w.walks) for (const auto& [side, g] : SIDES) s.legs.insert(s.legs.begin(), {.id = Str("F") + side[0], .side = g, .kind = "fore", .bones = {side + "WingArm", side + "WingFore"}, .toe = side + "WingHand", .blade = side + "WingRoot", .axis = {-1, 0, 0}});
  s.roles.wing = {ARM[0], ARM[1], ARM[2]};
  s.kept.set<WingRig>(std::move(rig));
  return s;
}

// ---- the pose of a wing ------------------------------------------------------------------------------------------------------------------------
APose& wings(APose& p, const Wings& o, char only) {
  const WingRig* rig = rigOf(p.skel);
  if (!rig) return p;
  const List<WingBone>& bones = rig->bones;
  const bool walks = rig->plan.walks;
  // (every bone's own share of being open; how far it is turned from where it lies, all together)
  const Doubles T = mapped(bones, [&](const WingBone& b, int i) { return (b.rest - b.open) * o.spread * (1 - o.fold * (i == 0 ? 0 : i == 1 ? 0.42 : i == 2 ? 0.6 : 0.5)); });
  // (a wing stood on is off the ground as soon as it opens)
  const double free = walks ? smoothstep(0.0, 0.16, max(o.spread, o.raise / 70)) : 0;
  if (walks && free <= 0) return p;
  const bool tips = std::any_of(bones.begin(), bones.end(), [](const WingBone& b) { return b.kind == 2 && b.name.size() > 4; });
  for (const Side& side : SIDES) {
    if (only && only != side.name[0]) continue;
    const auto t = [&](const Str& b, double x, double y = 0, double z = 0) { p.turn(side.name + b, x, y * side.g, z * side.g); };
    const Str root = walks ? Str("WingRoot") : ARM[0];
    t(root, 0, -o.sweep);
    t(root, 0, 0, o.raise);
    t(root, -o.pitch);
    if (walks) p.leg(Str("F") + side.name[0], {.free = free, .joints = {-T[0], -(T[1] - T[0]), -(T[2] - T[1])}});
    for (int i = walks ? 3 : 0; i < static_cast<int>(bones.size()); i++) {
      const WingBone& b = bones[i];
      const double up = b.up < 0 ? 0 : T[b.up], own = T[i] - up;
      // (a joint further out bends up about the line ahead of the whole wing, wherever its own bone points)
      const double bent = o.bend * (b.kind == 1 ? 0.32 : b.kind == 2 && b.up > 2 ? 0.42 : b.kind == 2 && b.up == 2 && tips ? 0.1 : 0) * (walks && b.up == 2 ? 3 : 1);
      if (bent) t(b.name, -up), t(b.name, 0, 0, bent), t(b.name, T[i]);
      else t(b.name, own);
    }
  }
  return p;
}
Wings beat(const WingBeat& b, double u, double much, double mid) {
  const double v = u - floor(u), d = 0.56;
  const bool down = v < d;
  const double f = down ? v / d : (v - d) / (1 - d), e = 0.5 - 0.5 * cos(PI * f), h = down ? 1 - e : e;
  return {
    .spread = 1, .raise = mid + much * lerp(-b.down, b.up, h), .sweep = much * (down ? lerp(-6, 13, e) : lerp(13, -6, e)), .pitch = (down ? 9 * sin(PI * f) : -13 * sin(PI * f)) * much,
    .fold = down ? 0 : b.fold * much * sin(PI * pow(f, 0.8)), .bend = much * (down ? 34 * sin(PI * f) : -46 * sin(PI * f)),
  };
}
Wings between(const Wings& a, const Wings& b, double k) {
  return {.spread = lerp(a.spread, b.spread, k), .raise = lerp(a.raise, b.raise, k), .sweep = lerp(a.sweep, b.sweep, k), .pitch = lerp(a.pitch, b.pitch, k), .fold = lerp(a.fold, b.fold, k), .bend = lerp(a.bend, b.bend, k)};
}

// ---- a neck and legs by where they point -------------------------------------------------------------------------------------------------------
APose& neckWay(APose& p, double k, double low, double high, const NeckWay& o) {
  struct Rest { List<double> up; };
  const List<Str>& neck = p.skel.roles.neck;
  const Str& head = p.skel.roles.head;
  const int n = static_cast<int>(neck.size());
  const List<double>& rest = p.skel.kept.get<Rest>([&] {
    return Rest{filled(n, [&](int i) {
      const Vec3 &a = p.skel.where(neck[i]), &b = p.skel.where(i + 1 < n ? neck[i + 1] : head);
      return atan2(b.y - a.y, b.z - a.z) / DEG;
    })};
  }).up;
  double was = 0;
  for (int i = 0; i < n; i++) {
    const double f = n > 1 ? double(i) / (n - 1) : 0.5, T = (lerp(low, high, f) + o.bow * sin(PI * f) - rest[i] - p.up) * k;
    p.turn(neck[i], was).turn(neck[i], 0, (o.left / n) * k).turn(neck[i], -T);
    was = T;
  }
  if (o.neck) return p;
  return p.turn(head, was + (p.up - o.look) * k, o.turn * k, -o.tilt * k);
}
void reach(APose& p, double k) {
  const Str& head = p.skel.roles.head;
  const List<Vec3> line = mapped(listOf<Str>(p.skel.roles.neck, head), [&](const Str& b) { return p.skel.where(b); });
  double long_ = 0;
  for (size_t i = 1; i < line.size(); i++) long_ += line[i].distanceTo(line[i - 1]);
  const double nose = 2.3 * (p.skel.where("LeftEye").z - p.skel.where(head).z), down = -asin(clamp((line[0].y - nose) / long_, 0.1, 0.9)) / DEG;
  neckWay(p, k, down * 0.7, down * 1.15, {.neck = true});
  if (p.muzzle) p.muzzle.y += 0.045;
}
APose& limbs(APose& p, std::string_view id, double k, const List<double>& to, double splay) {
  if (k > 0) for (const LegDef& l : p.skel.legs) {
    if (l.bones.size() < 3 || !(l.id == id || id == "*" || (id.size() == 1 && l.id[0] == id[0]))) continue;
    const List<Vec3> at = mapped(listOf<Str>(l.bones, l.toe), [&](const Str& b) { return p.skel.where(b); });
    const List<double> turn = mapped(to, [&](double v, int i) { return v - p.up - (i < 3 ? way(at[i], at[i + 1]) : 90); });
    p.leg(l.id, {.splay = splay * k, .free = k, .joints = mapped(turn, [&](double v, int i) { return v - (i ? turn[i - 1] : 0); })});
  }
  return p;
}
void aloft(APose& p, double k, const Aloft& o) {
  const double h = o.hang, w = o.swing, kf = o.fore.value_or(k);
  p.through = k > 0.02;
  p.y += o.high * k;
  p.up += o.up * k;
  p.roll -= o.bank * k;
  limbs(p, "FL", kf, mixed({-40, 74, -28, 0}, {12 + w, 30 + w, 2 + w, 34}, h), 4);
  limbs(p, "FR", kf, mixed({-34, 80, -18, 8}, {6 - w, 42 - w, 10 - w, 40}, h), 4);
  limbs(p, "HL", k, mixed({-46, -96, -80, -58}, {34 - w, -44 - w, 16 - w, 34}, h), 5);
  limbs(p, "HR", k, mixed({-52, -90, -84, -64}, {26 + w, -52 + w, 8 + w, 28}, h), 5);
}
void swims(APose& p, double at, double much, double side) {
  const Roles& r = p.skel.roles;
  const Str& root = p.skel.names[0];
  const List<Str> line = listOf<Str>(List<Str>(r.tail.rbegin(), r.tail.rend()), List<Str>(r.back.rbegin(), r.back.rend()), root, r.front, r.neck, r.head);
  const int n = static_cast<int>(line.size()), c = static_cast<int>(std::find(line.begin(), line.end(), root) - line.begin());
  const auto T = [&](int i) {
    const double f = double(i) / (n - 1), w = lerp(1.5, 0.35, smoothstep(0.3, 1, f));
    return V2{much * w * wave(at + f * 1.35), side * w * wave(at * 1 + f * 1.1 + 0.2)};
  };
  // (a bone turns what hangs on it: ahead of the root the front half, behind it the rest)
  const auto [cu, cl] = T(c);
  p.up += cu;
  p.left += cl;
  for (int i = 0; i < n; i++) {
    if (i == c) continue;
    const auto [u, l] = T(i);
    const auto [v, m] = T(i > c ? i - 1 : i + 1);
    p.turn(line[i], -(u - v), l - m);
  }
}

// ---- the clips in the air ----------------------------------------------------------------------------------------------------------------------
namespace {

Airs airs(const A& a) { return {.low = 24.0 + 18 * (neckOf(a) < 0.75 ? 1 : 0)}; }

void takeOff(APose& p, double t, const A& a) {
  carried(p, a);
  const Airs air = airs(a);
  const double crouch = hold(t, 0, 0.34, 0.42, 0.56), k = ramp(t, 0.54, 0.98), fore = ramp(t, 0.42, 0.66), climb = hold(t, 0.44, 0.75, 1.2, 1.9), v = t - 0.46, high = (HIGH * ramp(t, 0.38, 1.4)) / max(0.01, k);
  p.y += -0.24 * crouch;
  p.z += -0.08 * crouch;
  p.up += -6 * crouch;
  p.spine({.arch = 14 * crouch - 10 * hold(t, 0.44, 0.6, 0.7, 1.1)});
  p.tail({.up = 10 * crouch + (wingless(p) ? 4 : 26) * climb, .curl = (wingless(p) ? 6 : 34) * climb, .at = v / BEAT, .turns = 0.5, .dip = 5 * k});
  if (wingless(p)) {
    aloft(p, k, {.up = 22 * climb, .high = high, .fore = fore});
    swims(p, (t - 1.95) / 1.6, 13 * k * k, 5 * k * k);
  } else {
    // (the wings go up in the crouch and come down as the feet leave)
    aloft(p, k, {.up = 26 * climb, .hang = 0.35 * (1 - ramp(t, 0.8, 1.7)), .high = high, .fore = fore});
    const WingBeat& b = rigOf(p.skel)->beat;
    const double w = ramp(t, 0.06, 0.4);
    if (t < 0.46) {
      Wings up = between({}, {.spread = 1, .raise = 94 + b.up, .sweep = -6}, w);
      up.fold = 0.7 * (1 - w);
      wings(p, up);
    } else wings(p, beat(b, v / ((1.95 - 0.46) / 2), 1.12));
  }
  // (from the ground up the legs push till the air has it)
  if (k < 1) p.leg("H", {.tip = 16 * hold(t, 0.42, 0.52, 0.52, 0.62)});
  neckWay(p, ramp(t, 0.3, 0.9), air.low, air.high, {.look = air.look});
  p.head({.up = 6 * crouch});
  p.ears({.back = 20 * k});
}
void fly(APose& p, double u, const A& a) {
  carried(p, a);
  const Airs air = airs(a);
  if (wingless(p)) {
    aloft(p, 1, {.up = 1});
    swims(p, u, 15, 6);
    p.y += 0.1 * wave(u + 0.1);
    p.ears({.back = 20});
    return;
  }
  const double s = sin(TAU * (u - 0.3));
  aloft(p, 1, {.up = 3 * sin(TAU * (u - 0.12)), .swing = 4 * wave(u + 0.4)});
  p.y += 0.13 * s;
  p.spine({.arch = 6 * sin(TAU * (u - 0.05))});
  wings(p, beat(rigOf(p.skel)->beat, u));
  neckWay(p, 1, air.low - 5 * s, air.high + 5 * s, {.look = air.look + 2 * wave(u + 0.55)});
  p.tail({.up = -4, .at = u + 0.2, .turns = 0.6, .dip = 5.5});
  p.ears({.back = 20 + 6 * wave(u + 0.3)});
}
void hover(APose& p, double, double u, const A& a) {
  carried(p, a);
  if (wingless(p)) {
    aloft(p, 1, {.up = 26, .hang = 0.6, .swing = 6 * wave(u)});
    swims(p, u, 9, 9);
    neckWay(p, 0.8, 62, 20, {.left = 8 * wave(u), .look = -4});
    return;
  }
  const double s = sin(TAU * (u - 0.3));
  aloft(p, 1, {.up = 38 + 4 * sin(TAU * (u - 0.1)), .hang = 1, .swing = 5 * wave(u + 0.3), .high = HIGH + 0.45});
  p.y += 0.12 * s;
  p.spine({.arch = 8 + 5 * sin(TAU * (u - 0.05))});
  Wings w = beat(rigOf(p.skel)->beat, u, 0.95, 96);
  w.sweep = 18 * sin(TAU * (u - 0.3)) + 6;
  wings(p, w);
  neckWay(p, 1, 74 - 3 * s, 18 + 4 * s, {.look = -10 + 2 * wave(u + 0.5)});
  p.tail({.up = 12, .curl = 52, .at = u + 0.15, .turns = 0.55, .dip = 5});
  p.ears({.back = 8});
}
void glide(APose& p, double t, double u, const A& a) {
  carried(p, a);
  const double s = wave(u);
  const Airs air = airs(a);
  if (wingless(p)) {
    aloft(p, 1, {.up = -2, .bank = 7 * s});
    swims(p, u, 8, 9);
    return;
  }
  aloft(p, 1, {.up = -2 + 1.5 * wave(u * 2), .bank = 8 * s});
  p.y += 0.05 * wave(u * 2 + 0.1);
  wings(p, {.spread = OPEN.spread, .raise = 100 + 4 * s + 1.5 * wave(u * 3), .pitch = OPEN.pitch, .bend = 9 + 3 * wave(u * 3 + 0.1)}, 'L');
  wings(p, {.spread = OPEN.spread, .raise = 100 - 4 * s + 1.5 * wave(u * 3 + 0.2), .pitch = OPEN.pitch, .bend = 9 + 3 * wave(u * 3 + 0.3)}, 'R');
  const double look = keys(t, {{0, 0}, {1.1, 0}, {1.6, 20}, {2.5, 17}, {3.2, -18}, {4, -16}, {4.6, 0}, {5, 0}});
  neckWay(p, 1, air.low, air.high, {.left = look * 0.7, .look = air.look - 6 * hold(t, 1.1, 1.6, 4, 4.6), .turn = look * 0.5, .tilt = -5 * s});
  p.tail({.left = 5 * s, .wave = 4, .at = u * 2, .turns = 0.6});
  p.ears({.back = 16});
  p.blink(blinks(t, 1.35, 3, 4.5));
}
void dive(APose& p, double t, double u, const A& a) {
  carried(p, a);
  aloft(p, 1, {.up = wingless(p) ? -34.0 : -46, .high = HIGH + 0.5});
  p.roll += 3 * wave(u * 2);
  if (wingless(p)) return swims(p, u * 2, 9, 5);
  // the wings half shut, the ends trembling
  wings(p, {.spread = 0.66, .raise = 66 + 2 * wave(u * 4), .sweep = -34, .pitch = 6, .fold = 0.5, .bend = -10 + 3 * wave(t * 5.45)});
  neckWay(p, 1, -34, -46, {.look = -44 + 2 * wave(u * 2), .turn = 3 * wave(u)});
  p.tail({.up = 6, .wave = 4, .at = u * 3, .turns = 0.8});
  p.ears({.back = 34});
  p.blink(0.3);
}
/** It stands up in the air against its own wings, the hind feet ahead; they take it, then the forefeet, and the wings are put away. */
void land(APose& p, double t, double, const A& a) {
  carried(p, a);
  const double down = 1 - ramp(t, 0.1, 0.98), k = 1 - ramp(t, 0.5, 0.8), brake = hold(t, 0.05, 0.5, 0.74, 1.12), hit = hold(t, 0.96, 1.12, 1.16, 1.52), shut = 1 - ramp(t, 1.05, 1.62);
  const Airs air = airs(a);
  aloft(p, k, {.up = 4, .hang = ramp(t, 0.1, 0.5) * (wingless(p) ? 0.2 : 0.8), .high = 0, .fore = 1 - ramp(t, 0.86, 1.12)});
  p.y += HIGH * down * down * (3 - 2 * down) - 0.17 * hit + 0.4 * brake;
  p.up += 32 * brake - 5 * hit;
  p.spine({.arch = 12 * hit});
  if (wingless(p)) {
    p.up -= 14 * brake;
    p.y += 0.06 * brake;
    return swims(p, t / 1.6 + 0.1, 11 * k * k, 6 * k * k);
  }
  Wings f = beat(rigOf(p.skel)->beat, t / 0.5, lerp(1, 0.75, ramp(t, 0.7, 1.05)), 98);
  const double r = 0.04 * abs(ring(t - 1.6, 3, 0.4));
  f.sweep = f.sweep + 16 * brake;
  Wings w = between({}, f, shut);
  w.spread = shut + r;
  w.fold = lerp(0.6 * hold(shut, 0.05, 0.3, 0.7, 1), f.fold, shut);
  wings(p, w);
  neckWay(p, 1 - ramp(t, 0.7, 1.5), lerp(air.low, 58, brake), lerp(air.high, 10, brake), {.look = -14 * brake});
  p.tail({.up = 38 * brake + 10 * hit, .curl = 54 * brake, .at = t / BEAT, .turns = 0.5, .dip = 5 * k});
  p.ears({.back = 16 * k});
  p.blink(blinks(t, 1.05));
}

}  // namespace

const Clips& FLIGHT() {
  static const Clips all{
    {"TakeOff", clip("Take off", "air", 1.95, false, [](APose& p, double t, double, const A& a) { takeOff(p, t, a); }, {.into = "Fly", .marks = {{"leave", 0.5}}})},
    {"Fly", clip("Fly", "air", BEAT, true, [](APose& p, double, double u, const A& a) { fly(p, u, a); }, {.speed = 7})},
    {"Hover", clip("Hover", "air", BEAT, true, hover)},
    {"Glide", clip("Glide", "air", 5, true, glide, {.speed = 8})},
    {"Dive", clip("Dive", "air", 2.2, true, dive, {.speed = 12})},
    {"Land", clip("Land", "air", 2, false, land, {.into = "Idle", .marks = {{"touch", 0.8}}})},
  };
  return all;
}

// ---- the plan's clips with wings in them -------------------------------------------------------------------------------------------------------
AnimalClip upon(const AnimalClip& c, ClipFn fn, const ClipMore& more) {
  AnimalClip all = c.with(more);
  all.fn = [was = c.fn, fn = std::move(fn)](APose& p, double t, double u, const A& a) { was(p, t, u, a), fn(p, t, u, a); };
  return all;
}
void stood(APose& p, double k) {
  if (!walks(p) || k <= 0) return;
  p.up += 38 * k;
  p.y -= 0.05 * k;
  p.z -= 0.34 * k;
  p.tail({.up = -20 * k, .curl = 30 * k});
}
void folded(APose& p, double k) {
  if (k <= 0 || !p.legs.has("FL")) return;
  if (wingless(p) && p.skel.has("LeftForearm") && p.skel.where("LeftUpperArm").y < 0.38) {
    limbs(p, "F", k, {-66, 88, 92, 95}, 20);
    limbs(p, "H", k, {74, -72, 66, 93}, 26);
    p.spine({.arch = -24 * k});
  } else p.shift("F", {.out = 0.06 * k, .splay = 38 * k});
}
void fallen(APose& p, const A& a, double k, double late) {
  lie(p, smoothstep(0.2, 1, k));
  folded(p);
  p.sink -= 0.06 * k;
  p.roll += 13 * k;
  p.left += 5 * k;
  p.spine({.left = 9 * k});
  p.shift("HR", {.out = 0.12 * k, .ahead = -0.5 * k}).shift("FL", {.out = 0.2 * k, .ahead = 0.05 * k});
  neckWay(p, late, lerp(-6, -26, clamp((neckOf(a) - 0.6) / 0.4, 0, 1)), 1, {.left = 34, .look = -2, .turn = 20, .tilt = 24});
  p.tail({.up = -6 * k, .sweep = -40 * k});
  wings(p, {.spread = 0.82 * k, .raise = 74 * k, .sweep = -14 * k, .fold = 0.35 * k, .bend = -30 * k}, 'L');
  wings(p, {.spread = 0.34 * k, .raise = 40 * k, .sweep = -16 * k, .bend = -20 * k}, 'R');
  p.jaw(10 * k);
  p.ears({.back = 14 * k});
}
void curled(APose& p, const A& a, double k, double breath) {
  lie(p, k);
  folded(p);
  p.spine({.left = 26 * k});
  p.shift("F", {.ahead = -0.12 * k});
  const bool long_ = neckOf(a) > 0.75;
  neckWay(p, k, -24, long_ ? -14 : -30, {.left = long_ ? 158.0 : 96, .look = -6, .turn = long_ ? 18.0 : 24, .tilt = -10, .bow = 10});
  p.tail({.up = -4 * k, .sweep = 165 * k});
  wings(p, {.spread = 0.16 * k, .raise = (16 + 3 * breath) * k, .fold = 0.6 * k}, 'L');
  p.ears({.back = 12 * k});
}

const Clips& WINGED() {
  static const Clips all = [] {
    const Clips& Q = QUADRUPED();
    /** The muzzle to the ground with the whole neck. */
    const auto down = [](APose& p) { reach(p, p.muzzle ? p.muzzle.k : 0); };
    return Clips{
      {"Idle", upon(Q["Idle"], [](APose& p, double t, double u) {
        wings(p, {.spread = 0.05 * hold(t, 3.6, 3.85, 3.95, 4.5), .raise = 1.6 + 1.6 * wave(u * 2 - 0.1) + 7 * hold(t, 3.6, 3.85, 3.95, 4.3)});
        p.tail({.wave = 5, .at = u, .turns = 0.6});
      })},
      {"Alert", upon(Q["Alert"], [](APose& p, double, double u) { wings(p, {.spread = 0.08, .raise = 7 + 1.5 * wave(u * 4)}); })},
      {"Walk", upon(Q["Walk"], [](APose& p, double, double u) {
        wings(p, {.raise = 2 + 1.2 * wave(u * 2 + 0.1)});
        p.tail({.wave = 5, .at = u - 0.1, .turns = 0.7});
      })},
      {"Trot", upon(Q["Trot"], [](APose& p, double, double u) { wings(p, {.spread = 0.05, .raise = 5 + 3 * wave(u * 2 + 0.1)}); })},
      // (a long tail is not to be cracked like a whip by the back: what that gives it is taken off it again)
      {"Canter", upon(Q["Canter"], [](APose& p, double, double u) {
        wings(p, {.spread = 0.1 + 0.04 * wave(u + 0.1), .raise = 9 + 6 * wave(u + 0.15)});
        p.tail({.up = -9 - 13 * wave(u - 0.17), .wave = 4, .at = u});
        neckWay(p, 0.35, 46, 14);
      })},
      {"Run", upon(Q["Run"], [](APose& p, double, double u) {
        p.tail({.up = -14 - 21 * wave(u - 0.17), .wave = 5, .at = u});
        neckWay(p, 0.65, 36 + 4 * wave(u - 0.1), 6, {.look = -4});
        if (!walks(p)) wings(p, {.spread = 0.24 + 0.07 * wave(u + 0.1), .raise = 24 + 11 * wave(u + 0.12), .sweep = -8, .fold = 0.5});
      })},
      {"Jump", upon(Q["Jump"], [](APose& p, double t) {
        const double k = hold(t, 0.28, 0.44, 0.74, 1.05);
        if (!walks(p)) wings(p, {.spread = 0.9 * k, .raise = (100 + 34 * cos(TAU * (t - 0.42) / 0.62)) * k, .fold = 0.2 * k, .bend = 14 * k});
      })},
      {"Sit", upon(Q["Sit"], [](APose& p, double t, double u) {
        wings(p, {.raise = 2 + 1.5 * wave(u * 2) + 5 * hold(t, 2.9, 3.1, 3.2, 3.6)});
        p.tail({.sweep = 40, .wave = 4, .at = u});
      })},
      {"SitDown", upon(Q["SitDown"], [](APose& p, double t) {
        p.tail({.sweep = 40 * ramp(t, 0.2, 1.1)});
        wings(p, {.raise = 2 + 9 * hold(t, 0.3, 0.6, 0.7, 1.05)});
      })},
      {"StandUp", upon(Q["StandUp"], [](APose& p, double t) {
        p.tail({.sweep = 40 * (1 - ramp(t, 0, 0.8))});
        wings(p, {.raise = 2 + 12 * hold(t, 0, 0.25, 0.4, 0.8)});
      })},
      {"LieDown", upon(Q["LieDown"], [](APose& p) { folded(p); })},
      {"GetUp", upon(Q["GetUp"], [](APose& p) { folded(p); })},
      {"Lie", upon(Q["Lie"], [](APose& p, double, double u) {
        folded(p);
        wings(p, {.raise = 2 + 1.6 * wave(u * 2)});
      })},
      {"EatStart", upon(Q["EatStart"], down)},
      {"Eat", upon(Q["Eat"], down)},
      {"EatEnd", upon(Q["EatEnd"], down)},
      {"Drink", upon(Q["Drink"], down)},
      {"Sniff", upon(Q["Sniff"], down)},
      {"FallAsleep", clip("Fall asleep", "rest", 3.2, false, [](APose& p, double t, double, const A& a) {
        carried(p, a);
        lie(p, 1);
        p.tail({.sweep = 24 * (1 - ramp(t, 0.6, 2.6))});
        curled(p, a, keys(t, {{0, 0}, {0.9, 0.3}, {1.2, 0.24}, {2.9, 1}}));
        p.blink(keys(t, {{0, 0}, {0.7, 0.7}, {1.1, 0.3}, {2.2, 1}}));
      }, {.into = "Sleep"})},
      {"Sleep", clip("Sleep, rolled up", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
        carried(p, a);
        curled(p, a, 1, wave(u - 0.1));
        p.breathe(u, 2.2);
        p.blink(1);
        p.jaw(1.5 + 1.5 * wave(u));
        p.ears({.back = 10 * hold(t, 3.4, 3.45, 3.5, 3.7)}, 'L');
      })},
      {"Happy", upon(Q["Happy"], [](APose& p, double, double u) { if (!walks(p)) wings(p, {.spread = 0.3, .raise = 38 + 16 * wave(u * 2 + 0.1), .fold = 0.3, .bend = 8}); })},
      {"Scared", upon(Q["Scared"], [](APose& p, double t) { wings(p, {.spread = 0.1, .raise = 9 + 1.5 * wave(t * 12.5), .sweep = 12}); })},
      {"ShakeOff", upon(Q["ShakeOff"], [](APose& p, double t) {
        if (walks(p)) return;
        const double k = hold(t, 0.2, 0.4, 0.9, 1.3), f = wave(t * 6);
        wings(p, {.spread = 0.24 * k, .raise = (30 + 12 * f) * k}, 'L');
        wings(p, {.spread = 0.24 * k, .raise = (30 - 12 * f) * k}, 'R');
      })},
      {"Stretch", upon(Q["Stretch"], [](APose& p, double t) { if (!walks(p)) wings(p, between({}, {.spread = 0.95, .raise = 128, .sweep = -24, .pitch = -10, .bend = 12}, hold(t, 0.2, 1, 1.4, 2.3))); })},
      {"Threaten", upon(Q["Threaten"], [](APose& p, double t, double u) {
        stood(p, 1);
        neckWay(p, 1, 58 + 3 * wave(u * 2), -22 + 3 * wave(u * 2 + 0.2), {.left = 10 * wave(u), .look = -16 + 1.2 * wave(t * 10)});
        wings(p, {.spread = 0.86, .raise = 118 + 5 * wave(u * 2), .sweep = SHOWN.sweep, .pitch = SHOWN.pitch, .fold = 0.12, .bend = 6 + 4 * wave(u * 2 + 0.2)});
      })},
      {"Hurt", upon(Q["Hurt"], [](APose& p, double t) {
        if (walks(p)) return;
        const double k = keys(t, {{0, 0}, {0.1, 1}, {0.3, 0.7}, {0.75, 0}});
        wings(p, {.spread = 0.45 * k, .raise = 58 * k}, 'L');
        wings(p, {.spread = 0.3 * k, .raise = 34 * k}, 'R');
      })},
      {"Die", clip("Fall and lie dead", "fight", 2.4, false, [](APose& p, double t, double, const A& a) {
        carried(p, a);
        // the knees go, it props itself up once more on its wings, and comes down
        const double b = hold(t, 0.05, 0.5, 0.75, 1.1), k = keys(t, {{0.55, 0}, {1.35, 1.04}, {1.55, 0.99}, {1.75, 1}});
        p.y -= 0.24 * b;
        p.up -= 7 * b;
        p.head({.up = 16 * hold(t, 0.1, 0.4, 0.6, 1)});
        fallen(p, a, max(0, k), keys(t, {{0.7, 0}, {1.75, 1.02}, {2, 1}}));
        if (k <= 0 && !walks(p)) wings(p, {.spread = 0.3 * b, .raise = 44 * b});
        p.jaw(18 * hold(t, 0, 0.2, 0.5, 1));
        p.blink(ramp(t, 1.2, 1.9));
      }, {.into = "Dead", .marks = {{"fall", 1.3}}})},
      {"Dead", clip("Lie dead", "fight", 1, true, [](APose& p, double, double, const A& a) { carried(p, a), fallen(p, a, 1), p.blink(1); })},
    };
  }();
  return all;
}

double small(const A& a) { return smoothstep(0.75, 0.55, neckOf(a)); }

const Clips& SHOWS() {
  static const Clips all{
    // up in height, open to the last finger, two slow beats of show, and folded away one after the other
    {"SpreadWings", clip("Spread its wings", "tricks", 4.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.1, 0.95, 3.3, 4.2), f = hold(t, 1.2, 1.5, 2.8, 3.2) * wave((t - 1.2) / 0.85), kr = hold(t, 0.2, 1.05, 3.55, 4.45);
      if (wingless(p)) {
        p.spine({.arch = 16 * k});
        swims(p, t / 1.6, 5 * k, 7 * k);
        neckWay(p, k, 74, 42, {.look = -6});
        p.jaw(14 * k);
        return;
      }
      stood(p, k);
      p.up += 5 * k;
      p.y += 0.02 * k - 0.05 * hold(t, 0, 0.3, 0.4, 0.8);
      p.spine({.arch = -8 * k});
      neckWay(p, k, 74, 42, {.left = 8 * f, .look = -8 + 3 * f});
      for (const char side : {'L', 'R'}) {
        const double q = side == 'L' ? k : kr;
        wings(p, {.spread = q, .raise = (124 - 22 * f) * q, .sweep = 4 * f, .pitch = -12 * q, .fold = 0.4 * q * (1 - q), .bend = (12 + 14 * f) * q}, side);
      }
      p.tail({.up = 8 * k, .curl = 22 * k, .wave = 6, .at = t * 0.5});
      p.jaw(9 * hold(t, 1, 1.3, 2.9, 3.2));
      p.blink(blinks(t, 0.8, 3.4));
    })},
    {"Rear", clip("Rear up", "fight", 3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double c = hold(t, 0, 0.32, 0.4, 0.62), k = hold(t, 0.36, 0.92, 2.05, 2.62), h = hold(t, 2.35, 2.64, 2.68, 3), b = wave((t - 0.95) / 0.62) * k;
      p.y += -0.13 * c + 0.12 * k - 0.1 * h;
      p.z += -0.05 * c - 0.42 * k;
      p.up += -6 * c + 54 * k - 4 * h;
      p.spine({.arch = 8 * c - 6 * k + 6 * h});
      p.hips(-16 * k);
      p.leg("H", {.out = 0.05 * k, .ahead = 0.05 * k});
      limbs(p, "FL", smoothstep(0.02, 0.35, k), {34 + 12 * b, 74 + 24 * b, 10 + 26 * b, 40}, 6);
      limbs(p, "FR", smoothstep(0.02, 0.35, k), {34 - 12 * b, 74 - 24 * b, 10 - 26 * b, 40}, 6);
      neckWay(p, k, 82, 24, {.left = 6 * b, .look = -10 + 2 * b});
      wings(p, {.spread = k, .raise = (118 + 16 * b) * k, .pitch = -14 * k, .fold = 0.1 * k, .bend = 12 * k});
      p.tail({.up = -26 * k, .curl = 44 * k});
      p.jaw(34 * hold(t, 0.8, 1.05, 1.8, 2.15));
      p.ears({.back = 26 * k});
    })},
    // the forehand let down, the neck laid low and round to see who comes up, a wing held out for a step
    {"BowToRider", clip("Kneel for a rider", "tricks", 5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.1, 1.2, 3.5, 4.6), n = small(a);
      p.up -= 15 * k;
      p.y -= 0.27 * k;
      p.z -= 0.03 * k;
      p.roll -= 3 * k;
      p.leg("F", {.ahead = 0.24 * k, .lay = 0.5 * k});
      neckWay(p, k, lerp(12, 34, n), lerp(-14, 4, n), {.left = lerp(62, 34, n), .look = -6, .turn = 26, .tilt = 8 * hold(t, 1.4, 1.8, 2.6, 3)});
      if (!walks(p)) wings(p, {.spread = 0.5 * k, .raise = 46 * k, .sweep = -8 * k, .pitch = 8 * k, .fold = 0.35 * k, .bend = -14 * k}, 'L');
      p.tail({.sweep = 26 * k, .wave = 4, .at = t * 0.4});
      p.blink(blinks(t, 1.5, 2.9));
      p.ears({.back = -12 * k});
    })},
  };
  return all;
}

// ---- a wing of skin ----------------------------------------------------------------------------------------------------------------------------
void tagged(Kit& k, std::string_view kind, int from, const Fn<V3(int n)>& at) {
  Sink& s = k.sink("coat");
  for (int n = from; n < s.count(); n++) {
    const V3 q = at(n - from);
    k.tags.push_back({.sink = "coat", .from = n, .to = n + 1, .on = "~" + Str(kind) + "~" + fixed(q[0], 3) + "~" + fixed(q[1], 3) + "~" + fixed(q[2], 3)});
  }
  // (the hair of the coat's texture has no place on bare skin: all of it at one spot)
  for (int n = from; n < s.count(); n++) s.uv[n * 2] = 0.02, s.uv[n * 2 + 1] = 0.02;
}

namespace {

/** A line and the bones that move each place of it. */
struct Rib { Curve at; Fn<Skin(double v)> skin; };
/** One wing of skin while it is drawn. */
struct Web {
  struct Rent { double c, w, d; };
  Kit& k;
  const WebOptions& o;
  const WingRig& rig;
  int s;
  Str side;
  int nc, nr;
  Sink& sink = k.sink("coat");
  Vec3 X{double(s), 0, 0};
  /** From the body out to the leading edge, and the panels between them. */
  List<Rib> rays;
  int N = 0;
  List<List<Rent>> tears;
  Skin arm[2] = {k.on(side + "WingArm"), k.on(side + "WingFore")};

  Vec3 S(const Vec3& p) const { return {p.x * s, p.y, p.z}; }
  static double sum(const Doubles& len) { double all = 0; for (const double l : len) all += l; return all; }
  static Doubles steps(const List<Vec3>& line) { return filled(static_cast<int>(line.size()) - 1, [&](int i) { return line[i + 1].distanceTo(line[i]); }); }

  Rib flank() const {
    List<Vec3> body{v3(k.j("LeftWingArm"))};
    for (const V3& q : o.flank) body.push_back(k.flesh.onto(q, true).p);
    for (Vec3& q : body) q = S(q);
    const List<Skin> trunk = mapped(body, [&](const Vec3& q) { return k.trunkAt(q); });
    return {curve(body), [trunk](double v) {
      const int n = static_cast<int>(trunk.size());
      const double f = v * (n - 1);
      const int i = static_cast<int>(min(n - 2, floor(f)));
      return blended(trunk[i], trunk[i + 1], f - i);
    }};
  }
  Rib finger(const WingRig::Line& r) const {
    const Doubles len = steps(r.line);
    return {curve(mapped(r.line, [&](const Vec3& p) { return S(p); })), [this, &r, len, all = sum(len)](double v) {
      Named<double> w;
      double left = 1, at = 0;
      for (size_t i = 0; i < r.bones.size(); i++) {
        at += len[i] / all;
        const double t = i + 1 < r.bones.size() ? smoothstep(at - 0.09, at + 0.09, v) : 0;
        w[side + r.bones[i]] = left * (1 - t);
        left *= t;
      }
      return k.skel.skin(w);
    }};
  }
  List<Rent> rents(int i) const {
    return filled(static_cast<int>(fx::round(o.torn * (i ? 3.4 : 2))), [&](int j) {
      const auto h = [&](int n) { return hash(i * 17.3 + j * 5.1 + n + o.seed * 3.7 + (s > 0 ? 0 : 50)); };
      return Rent{fx::round(lerp(0.14, 0.86, h(1)) * nc) / nc, 1.2 / nc + 0.05 * h(2), (0.14 + 0.5 * h(3) * h(4)) * min(1, o.torn + 0.3)};
    });
  }
  /** How far the skin of a panel goes at `t` across it. */
  double end(int i, double t) const {
    double e = 1 - (i ? o.scallop : o.scallop * 1.3) * pow(4 * t * (1 - t), 0.8);
    for (const Rent& r : tears[i]) e -= r.d * max(0, 1 - abs(t - r.c) / r.w);
    return max(0.2, e);
  }
  Vec3 place(int i, double t, double v, double lift) const {
    const double m = 4 * t * (1 - t), deep = o.sag * m * smoothstep(0, 0.45, v);
    return rays[i].at(v).lerp(rays[i + 1].at(v), t).addScaledVector(X, lift - deep);
  }
  Skin skins(int i, double t, double v) const {
    const Skin a = rays[i].skin(v), b = rays[i + 1].skin(v);
    const double near = i < 2 ? (1 - smoothstep(0.02, 0.34, v)) * (v < 0.004 ? 1 : min(1, 7 * t * (1 - t))) : 0;
    // (along the arm it goes with the arm, however the two rays are turned)
    Skin w;
    for (size_t n = 0; n < w.size(); n++) {
      const double r = lerp(a[n], b[n], t);
      w[n] = static_cast<float>(near ? lerp(r, arm[i][n], near) : r);
    }
    return w;
  }
  /** (folded, the panels at the arm lie turned over against how they are opened, and would show the wrong side in one of the two: they are drawn for both) */
  template <class F> void both(int i, F draw) {
    draw();
    if (i > 1) return;
    const size_t at = sink.idx.size(), v = sink.nor.size();
    draw();
    for (size_t n = v; n < sink.nor.size(); n++) sink.nor[n] *= -1;
    for (size_t t = at; t < sink.idx.size(); t += 3) std::swap(sink.idx[t + 1], sink.idx[t + 2]);
  }
  void panel(int i, int g) {
    const int across = nc + 1;
    Floats P((nr + 1) * across * 3), H(P.size());
    List<Skin> w;
    const int from = sink.count();
    for (int r = 0; r <= nr; r++) for (int c = 0; c <= nc; c++) {
      const double t = double(c) / nc, v = end(i, t) * pow(double(r) / nr, 0.9);
      put(P, r * across + c, place(i, t, v, g * 0.0022));
      put(H, r * across + c, {double(s * g), 0, 0});
      w.push_back(skins(i, t, v));
    }
    // (moth holes, where it is torn: never at an edge)
    struct Hole { int a, b; };
    List<Hole> holes;
    if (o.torn > 0.45) holes = filled(static_cast<int>(fx::round(o.torn * 2)), [&](int j) {
      return Hole{static_cast<int>(3 + floor(hash(i * 7 + j + o.seed * 3 + (s > 0 ? 0 : 9)) * (nr - 6))), static_cast<int>(2 + floor(hash(i * 11 + j * 3 + o.seed * 5) * (nc - 4)))};
    });
    GridOpts how{.hint = &H};
    if (!holes.empty()) how.cut = [&](int r, int c) { return std::any_of(holes.begin(), holes.end(), [&](const Hole& h) { return (r == h.a && (c == h.b || c == h.b + 1)) || (r == h.a + 1 && c == h.b); }); };
    addGrid(sink, nr + 1, across, P, [&](int r, int c) -> const Skin& { return w[r * across + c]; }, how);
    tagged(k, g > 0 ? "web" : "webIn", from, [&](int n) {
      const int c = n % across, r = n / across;
      return V3{(i + 0.5) / N, end(i, double(c) / nc) * pow(double(r) / nr, 0.9), (double(c) / nc) * 2 - 1};
    });
  }
  /** Veins: ridges that leave a finger and run out to the edge, one of them forked. */
  void vein(int i, const List<V2>& pts, double wide) {
    const Curve c = curve(mapped(pts, [](const V2& p) { return Vec3(p[0], p[1], 0); }));
    constexpr int n = 9;
    for (const int g : {1, -1}) {
      Floats P((n + 1) * 9), H(P.size());
      List<Skin> w;
      for (int r = 0; r <= n; r++) {
        const double f = double(r) / n;
        const Vec3 q = c(f), a = c(max(0, f - 0.05)), b = c(min(1, f + 0.05));
        const double t = clamp(q.x, 0, 1), v = min(q.y, end(i, t) - 0.015), h = wide * (1 - 0.72 * f);
        const Vec3 o0 = place(i, q.x, v, g * 0.003), d = place(i, b.x, b.y, 0).sub(place(i, a.x, a.y, 0)).normalize(), x = Vec3().crossVectors(d, X).normalize();
        for (int j = 0; j < 3; j++) {
          const int e = j - 1;
          put(P, r * 3 + j, o0.clone().addScaledVector(x, e * h).addScaledVector(X, g * (e ? -0.0008 : h * 0.9)));
          put(H, r * 3 + j, {double(s * g), 0, 0});
          w.push_back(skins(i, t, v));
        }
      }
      both(i, [&] {
        const int from = sink.count();
        addGrid(sink, n + 1, 3, P, [&](int r, int j) -> const Skin& { return w[r * 3 + j]; }, {.hint = &H});
        tagged(k, "vein", from, [&](int) { return V3{(i + 0.5) / N, 0.5, double(g)}; });
      });
    }
  }
  void veined() {
    for (int i = 0; i < N; i++) {
      const auto h = [&](int n) { return hash(i * 13.7 + n * 3.1 + o.seed); };
      const double w = o.bone[0] * 0.3 * o.veins;
      vein(i, {{1, 0.16 + 0.05 * h(1)}, {0.72, 0.42}, {0.56 + 0.08 * h(2), 0.7}, {0.5 + 0.1 * h(3), 0.95}}, w);
      vein(i, {{0, 0.34 + 0.08 * h(4)}, {0.14, 0.55}, {0.22 + 0.06 * h(5), 0.96}}, w * 0.8);
      vein(i, {{1, 0.52}, {0.88, 0.7}, {0.8 - 0.05 * h(6), 0.97}}, w * 0.75);
      vein(i, {{0.66, 0.5}, {0.42, 0.68}, {0.36 + 0.05 * h(7), 0.93}}, w * 0.6);
    }
  }
  /** Thick at the root and the knuckle, out to a point that stands over the edge. */
  void bone(int j) {
    const WingRig::Line& r = rig.rays[j];
    const Rib& ry = rays[rays.size() - 1 - j];
    const Doubles len = steps(r.line);
    const double kn = len[0] / sum(len), many = static_cast<double>(rig.rays.size());
    const bool spur = r.bones.size() < 2;
    const int n = spur ? 6 : 12, from = sink.count();
    const List<Vec3> line = filled(n + 1, [&](int i) { return ry.at((double(i) / n) * 1.0).addScaledVector(X, 0.001); });
    const double big = (spur ? 0.7 : 1) * lerp(1, 0.86, j / many);
    const auto rad = [&](double f) { return big * lerp(o.bone[0], o.bone[1], pow(f, 0.8)) * (1 + (spur ? 0 : 0.45 * exp(-pow((f - kn) / 0.05, 2)) + 0.3 * exp(-pow((f - 0.0) / 0.05, 2)))); };
    sweep(sink, line, rad, [&](const Vec3&, double f) { return ry.skin(f); }, {.cols = k.n(7), .caps = true, .up = X});
    tagged(k, "finger", from, [&](int) { return V3{j / many, 0.5, 0}; });
    if (o.nails > 0 && !spur) {
      const Vec3 a = ry.at(1), d = a.clone().sub(ry.at(0.94)).normalize();
      const double l = 0.034 * o.nails;
      k.spike("claw", {a.clone().addScaledVector(d, -0.006), a.clone().addScaledVector(d, l * 0.5).add({0, 0, -l * 0.1}), a.clone().addScaledVector(d, l).add({0, -l * 0.18, 0})}, o.bone[1] * 1.25, ry.skin(1), {.cols = 6, .steps = 4});
    }
  }
  /** The claw at the bend of the wing, that it climbs with. */
  void thumb() {
    const bool walks = rig.plan.walks;
    const double l = 0.075 * o.thumb, r = o.bone[0] * 1.15;
    const Vec3 w = S(v3(k.j("LeftWingHand"))), up = walks ? Vec3(0.25 * s, 0.1, 1).normalize() : Vec3(0.25 * s, 0.75, 0.6).normalize(), dn = walks ? Vec3(0, -0.45, 0) : Vec3(0, -0.3, 0.7);
    k.spike("claw", {w.clone().addScaledVector(up, r * 0.4), w.clone().addScaledVector(up, l * 0.6), w.clone().addScaledVector(up, l).addScaledVector(dn, l * 0.4)}, r * 0.85, k.on(side + "WingHand"), {.cols = 8, .steps = 6});
  }
  void draw() {
    rays.push_back(flank());
    for (size_t j = rig.rays.size(); j-- > 0;) rays.push_back(finger(rig.rays[j]));
    N = static_cast<int>(rays.size()) - 1;
    tears = filled(N, [&](int i) { return rents(i); });
    for (int i = 0; i < N; i++) for (const int g : {1, -1}) both(i, [&] { panel(i, g); });
    if (o.veins > 0) veined();
    for (int j = 0; j < static_cast<int>(rig.rays.size()); j++) bone(j);
    if (o.thumb > 0) thumb();
  }
};

}  // namespace

void webbed(Kit& k, const WebOptions& o) {
  const WingRig* rig = rigOf(k.skel);
  if (!rig) return;
  const double fine = clamp(k.detail, 0.3, 1.2);
  const int nc = static_cast<int>(max(6, fx::round(14 * sqrt(fine)))), nr = static_cast<int>(max(7, fx::round(17 * sqrt(fine))));
  k.sides([&](int s, const Str& side) { Web{.k = k, .o = o, .rig = *rig, .s = s, .side = side, .nc = nc, .nr = nr}.draw(); });
}

// ---- plates, leaves, spades --------------------------------------------------------------------------------------------------------------------
void blade(Sink& sink, const Vec3& root, const Vec3& d, const Vec3& across, const BladeOptions& o) {
  const int n = o.n;
  const double L = d.length();
  const Vec3 x = across.clone().addScaledVector(d, -across.dot(d) / (L * L)).normalize(), z = Vec3().crossVectors(d, x).normalize();
  static constexpr V2 C[] = {{1, 0}, {0.5, 0.8}, {0, 1}, {-0.5, 0.8}, {-1, 0}, {-0.5, -0.8}, {0, -1}, {0.5, -0.8}};
  Floats P((n + 1) * 24), H(P.size());
  List<Skin> skins;
  for (int i = 0; i <= n; i++) {
    const double f = double(i) / n;
    const Two w = o.shape(f);
    Vec3 mid = root.clone().addScaledVector(d, f).addScaledVector(x, o.sway ? o.sway(f) : 0);
    if (o.bend) mid.addScaledVector(o.bend, f * f);
    const double t = o.thick * sqrt(max(0, 1 - pow(f, 3))) + 0.0002;
    skins.push_back(o.skin(mid));
    for (int j = 0; j < 8; j++) {
      const auto [u, v] = C[j];
      put(P, i * 8 + j, mid.clone().addScaledVector(x, u * o.wide * (u > 0 ? w.a : w.b)).addScaledVector(z, v * t));
      put(H, i * 8 + j, {z.x * v + x.x * u * 0.3, z.y * v + x.y * u * 0.3, z.z * v + x.z * u * 0.3});
    }
  }
  addGrid(sink, n + 1, 8, P, [&](int i, int) -> const Skin& { return skins[i]; }, {.closed = true, .hint = &H});
}

// ---- a wing of feathers ------------------------------------------------------------------------------------------------------------------------
namespace {

/** One wing of feathers while it is drawn; places along it go by the five rays, 0 the shoulder's to 4 at the end of the hand. */
struct Plumes {
  Kit& k;
  const PlumeOptions& o;
  int s;
  Str side;
  /** From the shoulder out: where each ray is rooted, where it lies, its bone. */
  List<Vec3> J;
  Doubles rest;
  List<Str> bones;
  double W;
  int np, ns, nt;
  double T = o.thick, e = T * 0.07;
  int all = np + ns + nt;
  /** The covers are measured on the shorter ones. */
  double mid = min(o.long_[2], o.long_[3]);

  static int step(double w) { return static_cast<int>(min(3, floor(w))); }
  template <class C> static double five(const C& a, double w) { const int i = step(w); return lerp(a[i], a[i + 1], w - i); }
  Vec3 at(double w) const { const int i = step(w); return J[i].clone().lerp(J[i + 1], w - i); }
  static Vec3 way(double a) { return {0, -cos(a), sin(a)}; }
  Skin skin(double w) const {
    const int i = step(w);
    const double t = w - i;
    Named<double> all{{bones[i], 1 - t}};
    if (t) all.push_back({bones[i + 1], t});
    return k.skel.skin(all);
  }
  /** One rooted at `w` along the wing, `layer` out from the bones and `lead` ahead of them. */
  void put(std::string_view kind, double w, double len, double layer, double lead, FeatherOptions f) const {
    const Vec3 d = way(five(rest, w) * DEG), r = at(w).add({layer * s, 0, 0}).addScaledVector(d, -lead);
    f.line = {r, r.clone().addScaledVector(d, len)};
    f.out = {double(s), 0, 0};
    f.cup = 0.12;
    f.skin = skin(w);
    feather(k, kind, f);
  }
  /** How far out the long ones lie there. */
  double top(double w) const { return (w < 2 ? (np + (2 - w) * ns) * e : ((4 - w) / 2) * np * e) - T * 0.6; }
  void quills() const {
    const double camber = o.camber;
    for (int i = 0; i < np; i++) {
      const double t = double(i) / (np - 1), w = 2.03 + 1.97 * t;
      put("primary", w, five(o.long_, w), (np - 1 - i) * e - T * 0.6, T * 0.3, {.wide = W * lerp(1, 0.78, t), .tip = o.tip * lerp(0.4, 1, t), .droop = camber, .notch = o.notch && t > 0.35 ? Opt<double>(lerp(*o.notch + 0.2, *o.notch, t)) : std::nullopt, .slim = 0.55, .i = w / 4});
    }
    for (int i = 0; i < ns; i++) {
      const double t = double(i) / (ns - 1), w = lerp(1.98, 1.04, t);
      put("secondary", w, five(o.long_, w), (np + i) * e - T * 0.6, T * 0.3, {.wide = W, .tip = 0.05, .droop = camber, .i = w / 4});
    }
    for (int i = 0; i < nt; i++) {
      const double w = 1 - 0.85 * ((i + 0.6) / nt);
      put("tertial", w, five(o.long_, w), (np + ns + i) * e - T * 0.6, T * 0.2, {.wide = W * 1.1, .tip = 0.1, .droop = camber, .i = w / 4});
    }
  }
  void coverts() const {
    for (int r = 0; r < 3; r++) {
      const double f = 0.54 * pow(0.68, r);
      const int n = static_cast<int>(fx::round(all * lerp(0.62, 0.8, double(r) / 2)));
      for (int i = 0; i < n; i++) {
        const double w = lerp(3.88, 0.1, (i + (r % 2) * 0.5) / n);
        put("covert", w, min(five(o.long_, w), mid) * f, top(w) + T * (0.45 + 0.32 * r), T * (0.5 + 0.75 * r), {.wide = W * (0.95 - 0.12 * r), .tip = 0.05, .droop = o.camber * 0.6, .fine = 0, .i = w / 4 + r});
      }
    }
    // the under side: a long row that covers the roots from below, and a short one up to the bone
    struct Row { double f, lay; int n; double lead; };
    for (const Row& r : {Row{0.72, -0.95, all, 0.3}, Row{0.4, -1.2, static_cast<int>(fx::round(all * 0.8)), 0.7}}) for (int i = 0; i < r.n; i++) {
      const double w = lerp(3.85, 0.15, double(i) / (r.n - 1));
      put("under", w, min(five(o.long_, w), mid * 1.05) * r.f, T * r.lay, T * r.lead, {.wide = W * 0.98, .tip = 0.05, .droop = -o.camber * 0.4, .fine = 0, .i = w / 4});
    }
  }
  /** The arm, a piece to a bone, round at its ends so that they turn on each other. */
  void limb(const Vec3& a, const Vec3& b, double r0, double r1, std::string_view bone) const {
    Sink& S = k.sink("coat");
    const int from = S.count();
    const Vec3 d = b.clone().sub(a);
    const double l = d.length();
    const List<Vec3> pts = filled(7, [&](int i) { return a.clone().addScaledVector(d, lerp(-r0 * 0.5, l + r1 * 0.5, double(i) / 6) / l).clone(); });
    sweep(S, pts, [&](double f) {
      const double r = lerp(r0, r1, f) * sqrt(max(0.05, 1 - pow(abs(2 * f - 1), 6)));
      return Girth(r * 0.62, r);
    }, k.on(side + Str(bone)), {.cols = k.n(9), .caps = true, .up = {double(s), 0, 0}});
    k.tags.push_back({.sink = "coat", .from = from, .to = S.count(), .on = "~arm~0~0.3~0.4"});
  }
  /** What lies between the arm (0) and the forearm (1). */
  Skin elbow(double f) const { return k.skel.skin({{side + "WingArm", 1 - f}, {side + "WingFore", f}}); }
  void arm() const {
    const Vec3 B[] = {at(0), at(1), at(2), at(4)};
    limb(B[0], B[1], T * 1.7, T * 1.25, "WingArm");
    limb(B[1], B[2], T * 1.25, T * 1.15, "WingFore");
    limb(B[2], B[3], T * 1.15, T * 0.7, "WingHand");
    // the skin before the elbow, from the shoulder to the wrist, tiled with small feathers: the leading edge of the stretched wing
    const auto web = [&](double f, double t) { return B[0].clone().lerp(B[1], f).lerp(B[2].clone().lerp(B[1], f), t).clone(); };
    constexpr int n = 6, m = 5;
    Sink& S = k.sink("coat");
    const int from = S.count();
    Floats P((n + 1) * (m + 1) * 3), H(P.size());
    for (int i = 0; i <= n; i++) for (int j = 0; j <= m; j++) {
      Vec3 p = web((double(i) / n) * 0.96, double(j) / m);
      p.x += s * T * 0.3;
      fabled::put(P, i * (m + 1) + j, p);
      fabled::put(H, i * (m + 1) + j, {double(s), 0, 0});
    }
    const List<Skin> skins = filled(m + 1, [&](int j) { return elbow(double(j) / m); });
    addGrid(S, n + 1, m + 1, P, [&](int, int j) -> const Skin& { return skins[j]; }, {.hint = &H});
    k.tags.push_back({.sink = "coat", .from = from, .to = S.count(), .on = "~arm~0~0.3~0.4"});
    const Vec3 d = way(lerp(rest[1], rest[0], 0.35) * DEG);
    const double small = mid * 0.3;
    for (const int g : {1, -1}) for (int i = 0; i < 6; i++) for (int j = 0; j < 7; j++) {
      if (g < 0 && i % 2) continue;
      const double t = (j + 0.5 * (i % 2)) / 6.6;
      Vec3 p = web(i / 6.2, min(0.98, t));
      p.x += s * (g > 0 ? T * 0.75 + top(1.5) * 0.7 + (6 - i) * e * 1.4 : -T * 0.75);
      const double b = t < 0.5 ? smoothstep(0, 0.5, t) * 0.5 : 0.5 + 0.5 * smoothstep(0.5, 1, t);
      feather(k, g > 0 ? "lesser" : "under", {.line = {p, p.clone().addScaledVector(d, small)}, .out = {double(s), 0, 0}, .wide = W * 0.82, .tip = 0.05, .cup = 0.2, .droop = o.camber * g, .fine = 0, .skin = elbow(b), .i = t * 0.5});
    }
  }
};

}  // namespace

void feathered(Kit& k, const PlumeOptions& o) {
  const WingRig* rig = rigOf(k.skel);
  if (!rig) return;
  const double far = 1 / sqrt(clamp(k.detail, 0.3, 1));
  const auto few = [&](int n) { return static_cast<int>(max(3, fx::round(n / far))); };
  k.sides([&](int s, const Str& side) {
    List<Vec3> roots;
    Doubles rest;
    List<Str> bones;
    for (size_t j = rig->rays.size(); j-- > 0;) {
      roots.push_back(rig->rays[j].line[0].clone().multiply({double(s), 1, 1}));
      rest.push_back(rig->plan.rays[j].rest[0]);
      bones.push_back(side + rig->rays[j].bones[0]);
    }
    const Plumes w{.k = k, .o = o, .s = s, .side = side, .J = roots, .rest = rest, .bones = bones, .W = o.wide * far, .np = few(o.primaries), .ns = few(o.secondaries), .nt = few(o.tertials)};
    w.quills();
    w.coverts();
    w.arm();
  });
}

// ---- what is worn ------------------------------------------------------------------------------------------------------------------------------
void hoop(Kit& k, std::string_view channel, const List<Vec3>& pts, const Girth& r, const SkinAlong& skin, int cols, const Vec3& up) { sweep(k.sink(channel), pts, r, skin, {.closed = true, .cols = cols, .up = up}); }
List<Vec3> round(const Mat4& m, double r, double tall, int n, double z) {
  return filled(n, [&](int i) { const double a = (double(i) / n) * TAU; return Vec3(cos(a) * r, sin(a) * r * tall, z).applyMatrix4(m).clone(); });
}
RingPoint ringAt(const List<RingPoint>& r, double f) {
  const int n = static_cast<int>(r.size());
  const double a = mod(mod(f, 1) + 1, 1) * n, t = a - floor(a);
  const int i = static_cast<int>(floor(a)) % n, j = (i + 1) % n;
  return {r[i].p.clone().lerp(r[j].p, t), r[i].n.clone().lerp(r[j].n, t).normalize()};
}
void gem(Kit& k, const RingPoint& at, double r, const Skin& skin, const GemOptions& o) {
  ball(k.sink(o.stone), fx::facing(at.p.clone().addScaledVector(at.n, r * 0.12), at.n, {r, r * o.tall, r * 0.62}), skin, {.rows = 6, .cols = k.n(9)});
  hoop(k, o.set, round(fx::facing(at.p, at.n), r * 1.06, o.tall), r * 0.26, skin);
}
void stud(Kit& k, std::string_view channel, const RingPoint& at, double r, const Skin& skin) { ball(k.sink(channel), fx::facing(at.p, at.n, {r, r, r * 0.6}), skin, {.rows = 4, .cols = 7}); }
TailPlace tailAt(Kit& k, double f, int n, double off) {
  const Curve c = curve(mapped(k.skel.roles.tail, [&](const Str& b) { return v3(k.j(b)); }));
  const Vec3 p = c(f), d = c(min(1, f + 0.03)).sub(c(max(0, f - 0.03))).normalize();
  const List<RingPoint> ringed = k.ring(p, d, n, 0, true);
  const Doubles far = mapped(ringed, [&](const RingPoint& e) { return e.p.distanceTo(p); });
  const double least = *std::min_element(far.begin(), far.end()), most = 1.3 * least;
  const Skin skin = k.skinAt(p);
  return {p, d, skin, mapped(ringed, [&](const RingPoint& e, int i) {
    const Vec3 q = e.p.clone().sub(p).normalize();
    return RingPoint{p.clone().addScaledVector(q, min(far[i], most) + off), q};
  }), least};
}
List<RingPoint> lame(Kit& k, std::string_view channel, const Pt& centre, const Pt& normal, const LameOptions& o) {
  // (its cross-section: down at both edges, and the outline of the body measured at each place of it once)
  static constexpr V2 rows[] = {{-1, 0}, {-1, 0.9}, {-0.6, 1.15}, {0.1, 1.25}, {0.75, 1.1}, {1, 0.9}, {1, 0}};
  constexpr int many = 7;
  const Vec3 c = centre, z = v3(normal).normalize();
  const int n = k.n(22);
  const Fn<Skin(const Vec3&)>& skin = o.skin ? o.skin : o.limbs ? k.skinAt : k.trunkAt;
  std::map<double, List<RingPoint>> rings;
  for (const double v : {-1.0, -0.6, 0.1, 0.75, 1.0}) rings[v] = k.ring(c.clone().addScaledVector(z, (v * o.wide) / 2), z, 36, 0, o.limbs);
  const auto at = [&](double v, double h, int i) {
    const double f = (double(i) / n) * 2 - 1;
    RingPoint q = ringAt(rings.at(v), (f * o.arc) / 360);
    q.p.addScaledVector(q.n, o.off + h * o.thick + o.lift * 0.5 * (1 - v) + o.peak * exp(-pow(f / 0.12, 2)));
    return q;
  };
  Floats P(many * (n + 1) * 3), H(P.size());
  List<Skin> skins;
  for (int r = 0; r < many; r++) for (int i = 0; i <= n; i++) {
    const RingPoint q = at(rows[r][0], rows[r][1], i);
    put(P, r * (n + 1) + i, q.p);
    put(H, r * (n + 1) + i, q.n);
    if (!r) skins.push_back(skin(q.p));
  }
  addGrid(k.sink(channel), many, n + 1, P, [&](int, int i) -> const Skin& { return skins[i]; }, {.hint = &H});
  const auto edge = [&](double v) { return filled(n + 1, [&](int i) { return at(v, 1.1, i); }); };
  if (!o.rim.empty()) for (const double v : {-1.0, 1.0}) sweep(k.sink(o.rim), mapped(edge(v), [](const RingPoint& q) { return q.p; }), o.thick * 0.8, [&](const Vec3& p) { return skin(p); }, {.cols = 6, .caps = true});
  return edge(0.1);
}

List<List<RingPoint>> laid(Kit& k, std::string_view channel, int na, int nb, const Fn<Sight(double a, double b)>& ray, const Fn<double(double a, double b)>& lift, double thick, const LaidOptions& o) {
  const int R = na + 3, C = nb + 3;
  const Fn<Skin(const Vec3&)>& skin = o.skin ? o.skin : k.skinAt;
  Floats P(R * C * 3), H(P.size());
  List<Skin> skins;
  List<List<RingPoint>> out;
  List<Vec3> under, nor;
  for (int i = 0; i < R; i++) {
    List<RingPoint> row;
    for (int j = 0; j < C; j++) {
      const double a = clamp(double(i - 1) / na, 0, 1), b = clamp(double(j - 1) / nb, 0, 1);
      const bool rim = i == 0 || j == 0 || i == R - 1 || j == C - 1;
      const Sight from = ray(a, b);
      const Vec3 d = from.dir.clone().normalize();
      const Vec3 q = k.flesh.hit(from.from, d, o.far, o.trunk).value_or(from.from.clone().addScaledVector(d, 0.03));
      const Vec3 e = k.flesh.normal(q.x, q.y, q.z).lerp(d, 0.45).normalize();
      const Vec3 p = q.clone().addScaledVector(e, !rim ? lift(a, b) : o.floor ? *o.floor : max(0.0005, lift(a, b) - thick));
      put(P, i * C + j, p);
      put(H, i * C + j, e);
      skins.push_back(skin(q));
      if (!rim) row.push_back({p, e}), under.push_back(q), nor.push_back(e);
    }
    if (!row.empty()) out.push_back(row);
  }
  addGrid(k.sink(channel), R, C, P, [&](int i, int j) -> const Skin& { return skins[i * C + j]; }, {.hint = &H});
  const double gap = max(out[0][0].p.distanceTo(out[0][1].p), out[0][0].p.distanceTo(out[1][0].p));
  k.press(under, max(0.018, gap * 0.8), {.nor = &nor});
  if (!o.hem.empty()) {
    // once round it: along its first row, down its far side, back along its last row and up
    List<RingPoint> e = out[0];
    for (int i = 1; i <= na; i++) e.push_back(out[i][nb]);
    for (int j = nb - 1; j >= 0; j--) e.push_back(out[na][j]);
    for (int i = na - 1; i > 0; i--) e.push_back(out[i][0]);
    hoop(k, o.hem, mapped(e, [&](const RingPoint& q) { return q.p.clone().addScaledVector(q.n, -thick * 0.35).clone(); }), o.hemWide.value_or(thick * 0.75), [&](const Vec3& p) { return skin(p); });
  }
  return out;
}
Seat seat(const Kit& k) {
  const Anchor& a = k.need("seat");
  return {.c = a.at.clone().addScaledVector(a.up, -a.r * 0.75), .ax = a.ahead, .up = a.up, .r = a.r, .top = a.at};
}
void slung(Kit& k, std::string_view strap, std::string_view metal, const Vec3& c, const std::array<RingPoint, 2>& top, const Fn<Skin(const Vec3& p)>& skin, double low) {
  const Vec3 c0 = v3(k.j("Chest")), n0 = v3(k.j("Neck1"));
  const auto dir = [](double az, double el) { return Vec3(sin(az * DEG) * cos(el * DEG), sin(el * DEG), cos(az * DEG) * cos(el * DEG)); };
  const List<RingPoint> g = k.strap(strap, k.need("girth").at, {0, 0, 1}, {.wide = 0.024, .thick = 0.0055, .off = 0.002});
  const auto round = [&](double f) -> const RingPoint& { return g[static_cast<size_t>(fx::round(g.size() * f))]; };
  buckle(k, metal, round(0.3), 0.022, {0, 1, 0}, k.trunkAt(round(0.3).p));
  for (const int s : {1, -1}) {
    const RingPoint& q = top[s > 0 ? 0 : 1];
    List<Vec3> way{q.p};
    for (const auto& [el, az] : {V2{18, 78}, V2{52, 84}, V2{88, 90}}) {
      const Vec3 w = dir(az * s, el);
      way.push_back(k.flesh.hit({0, n0.y, lerp(c0.z, n0.z, 0.7)}, w, 0.6, true).value().addScaledVector(w, 0.006));
    }
    const Curve line = curve(way);
    k.press(filled(12, [&](int i) { return line(double(i) / 11); }), 0.03, {.band = true});
    k.cord(strap, way, Girth(0.0032, 0.0105), skin, {.up = {double(s), 0.4, 0.4}});
    stud(k, metal, {q.p.clone().addScaledVector(q.n, 0.003), q.n}, 0.007, skin(q.p));
    const Vec3 from = k.flesh.hit(c, dir(38 * s, low), 0.6, true).value(), &to = round(s > 0 ? 0.42 : 0.58).p;
    const List<Vec3> back = mapped(Doubles{0, 0.33, 0.66, 1}, [&](double t) {
      const Onto e = k.flesh.onto(from.clone().lerp(to, t), true);
      return e.p.clone().addScaledVector(e.n, 0.006).clone();
    });
    k.press(back, 0.03, {.band = true});
    k.cord(strap, back, Girth(0.003, 0.009), k.trunkAt, {.up = {s * 0.4, -1, 0}});
  }
}

}  // namespace fx::animals::fabled
