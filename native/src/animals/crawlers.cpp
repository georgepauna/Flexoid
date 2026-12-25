#include "crawlers.h"

// The skeleton of what goes on six, eight or ten legs, its gaits, and the words for a pose that `APose` cannot know. What is
// drawn, painted and worn is in `crawlers_build.cpp`.
namespace fx::animals::crawlers {

namespace {

const Vec3 X(1, 0, 0), Y(0, 1, 0), Z(0, 0, 1);
/** How high over the ground the point is that a leg stands on. */
constexpr double FOOT = 0.012;
struct Side { Str name; int s; };
const std::array<Side, 2>& SIDES() { static const std::array<Side, 2> both{Side{"Left", 1}, Side{"Right", -1}}; return both; }
V3 mid(const YZ& p) { return {0, p[0], p[1]}; }
/** `first`, then the name with 2, 3 … after it. */
List<Str> named(const Str& name, int n, const Str& first) { return filled(n, [&](int i) { return i ? name + std::to_string(i + 1) : first; }); }
List<Str> first(const List<Str>& l, size_t n) { return List<Str>(l.begin(), l.begin() + min(static_cast<int>(l.size()), static_cast<int>(n))); }

}  // namespace

// ---- the skeleton ------------------------------------------------------------------------------------------------------------------------------
CrawlerInfo& crawlerOf(const Skel& s) {
  CrawlerInfo* i = s.kept.find<CrawlerInfo>();
  if (!i) throw Refused("not a skeleton that crawler() made");
  return *i;
}
std::array<V3, 4> legJoints(const CrawlLeg& l) {
  const auto at = [&](double out, double y, double turn = 0) { return V3{l.hip[0] + cos((l.way + turn) * DEG) * out, y, l.hip[2] + sin((l.way + turn) * DEG) * out}; };
  return {l.hip, at(l.knee[0], l.knee[1]), at(l.ankle[0], l.ankle[1], l.toe * 0.6), at(l.foot, FOOT, l.toe)};
}
Skel crawler(const CrawlerJoints& q, const CrawlerWays& ways) {
  Skel s;
  const Str fore = q.chest ? "Chest" : "Body";
  const auto line = [&](const List<Str>& names, const List<YZ>& pts, const Str& on) { for (size_t i = 0; i < names.size(); i++) s.bone(names[i], i ? names[i - 1] : on, mid(pts[i])); };
  const auto pairs = [&](const List<Str>& names, const List<V3>& pts, const Str& on) { for (size_t i = 0; i < names.size(); i++) s.pair(names[i], i ? names[i - 1] : on, pts[i]); };
  // (one bone less than points)
  const auto bones = [](const auto& pts) { return pts.empty() ? 0 : static_cast<int>(pts.size()) - 1; };
  s.bone("Body", nullptr, mid(q.body)).bone("Tow", "Body", mid(q.body));
  if (q.chest) s.bone("Chest", "Body", mid(*q.chest));
  s.bone("Head", fore, mid(q.head));
  const List<Str> abdomen = named("Abdomen", bones(q.abdomen), "Abdomen"), tail = named("Tail", bones(q.tail), "Tail1");
  line(abdomen, q.abdomen, "Body");
  line(tail, q.tail, abdomen.empty() ? "Body" : abdomen.back());
  const List<Str> stalks = named("Stalk", static_cast<int>(q.stalk.size()), "Stalk"), jaws = first({"Jaw", "Fang"}, bones(q.jaws)), palps = named("Palp", bones(q.palps), "Palp1"), feelers = named("Feeler", bones(q.feelers), "Feeler1");
  pairs(stalks, q.stalk, "Head");
  const Str eye = stalks.empty() ? "Head" : stalks.back();
  s.pair("Eye", eye, q.eye).pair("Lid", eye, q.eye);
  pairs(jaws, q.jaws, "Head"), pairs(palps, q.palps, "Head"), pairs(feelers, q.feelers, "Head");
  if (q.cases) s.pair("Case", "Body", *q.cases);
  for (size_t i = 0; i < q.wings.size(); i++) {
    const auto& w = q.wings[i];
    const Str n = i ? "Hind" : "Wing";
    s.pair(n, "Body", w[0]);
    if (w.size() > 2) s.pair(n + "Tip", n, w[1]);
  }
  List<Str> walk, arms;
  if (q.arms) {
    const auto& [a, b, c, h, end] = q.arms->at;
    s.pair("Arm", q.arms->on.empty() ? fore : q.arms->on, a).pair("Forearm", "Arm", b).pair("Wrist", "Forearm", c).pair("Claw", "Wrist", c);
    for (const auto& [side, sg] : SIDES()) {
      const double z = q.arms->size[sg > 0 ? 0 : 1];
      s.bone(side + "Finger", side + "Claw", {(c[0] + (h[0] - c[0]) * z) * sg, c[1] + (h[1] - c[1]) * z, c[2] + (h[2] - c[2]) * z});
      const Str id = side.substr(0, 1) + "A";
      s.legs.push_back({.id = id, .side = sg, .kind = "fore", .bones = {side + "Arm", side + "Forearm"}, .toe = side + "Wrist"});
      arms.push_back(id);
    }
  }
  for (size_t i = 0; i < q.legs.size(); i++) {
    const CrawlLeg& l = q.legs[i];
    const Str n = std::to_string(i + 1), names[]{"Femur" + n, "Tibia" + n, "Foot" + n, "Tip" + n};
    const auto js = legJoints(l);
    for (int j = 0; j < 4; j++) s.pair(names[j], j ? names[j - 1] : l.on, js[j]);
    for (const auto& [side, sg] : SIDES()) {
      const Str id = side.substr(0, 1) + n;
      s.legs.push_back({.id = id, .side = sg, .kind = i == 0 && !q.arms ? "fore" : i == q.legs.size() - 1 ? "hind" : "mid", .bones = {side + names[0], side + names[1], side + names[2]}, .toe = side + names[3], .fold = {1, 0.45}});
      walk.push_back(id);
    }
  }
  s.roles = {.back = abdomen, .head = "Head", .tail = tail, .eye = "Eye", .lid = "Lid"};
  if (q.chest) s.roles.front = {"Chest"};
  if (!q.wings.empty()) s.roles.wing = {"Wing"};
  List<CrawlerInfo::Thin> thin;
  const auto hangs = [&](const List<Str>& bones, const List<V3>& pts, double r) {
    if (pts.empty()) return;
    const V3& end = pts.back();
    for (const auto& [side, sg] : SIDES()) thin.push_back({mapped(first(bones, pts.size() - 1), [&, &side = side](const Str& b) { return side + b; }), Vec3(end[0] * sg, end[1], end[2]), r});
  };
  List<V3> stalk = q.stalk;
  if (!stalk.empty()) stalk.push_back(q.eye);
  hangs(palps, q.palps, 0.022), hangs(feelers, q.feelers, 0.012), hangs(jaws, q.jaws, 0.042), hangs(stalks, stalk, 0.055);
  const auto& j = q.jaws;
  const V3 mouth = q.mouth ? mid(*q.mouth) : !j.empty() ? V3{0, j[0][1] * 0.35 + j.back()[1] * 0.65, j[0][2] * 0.5 + j.back()[2] * 0.5} : V3{0, q.head[0] - 0.05, q.eye[2]};
  s.kept.set(CrawlerInfo{.joints = q, .ways = ways, .walk = walk, .arms = arms, .mouth = mouth, .thin = thin});
  return s;
}
CrawlerJoints onLegs(const CrawlerJoints& q, double legs, double wide) {
  double hip = 0;
  for (const CrawlLeg& l : q.legs) hip += l.hip[1];
  hip /= q.legs.size();
  const double up = (legs - 1) * hip * 0.8;
  const auto yz = [&](YZ& p) { p[0] += up; };
  const auto p = [&](V3& v) { v[1] += up; };
  CrawlerJoints o = q;
  yz(o.body), yz(o.head), p(o.eye);
  if (o.chest) yz(*o.chest);
  if (o.mouth) yz(*o.mouth);
  if (o.cases) p(*o.cases);
  if (o.arms) for (V3& v : o.arms->at) p(v);
  for (auto* l : {&o.abdomen, &o.tail}) for (YZ& v : *l) yz(v);
  for (auto* l : {&o.stalk, &o.jaws, &o.palps, &o.feelers}) for (V3& v : *l) p(v);
  for (auto& w : o.wings) for (V3& v : w) p(v);
  for (CrawlLeg& l : o.legs) {
    l.knee = {l.knee[0] * legs * wide, l.hip[1] + up + (l.knee[1] - l.hip[1]) * legs};
    l.ankle = {l.ankle[0] * legs * wide, l.ankle[1] * legs};
    l.foot = l.foot * legs * wide;
    p(l.hip);
  }
  return o;
}

// ---- ways of going -----------------------------------------------------------------------------------------------------------------------------
Named<Gait> crawl(int legs, const CrawlTune& tune) {
  static const Named<double> SIX{{"L1", 0}, {"R2", 0.03}, {"L3", 0.05}, {"R1", 0.5}, {"L2", 0.53}, {"R3", 0.55}}, EIGHT{{"L1", 0}, {"R2", 0.05}, {"L3", 0.11}, {"R4", 0.17}, {"R1", 0.5}, {"L2", 0.55}, {"R3", 0.61}, {"L4", 0.67}};
  const Gait none{.beats = legs == 6 ? SIX : EIGHT, .flex = {0, 0}, .tip = 0, .sway = 0, .nod = {.much = 0, .times = 1, .at = 0}};
  return {
    {"walk", none.with({.time = 2.9, .stride = 1.7, .down = 0.58, .lift = 0.5, .curl = 14, .bob = {.much = 0.05, .times = 2, .at = 0.25}, .roll = 1.6, .bend = 3}).with(tune.walk)},
    {"run", none.with({.time = 1.75, .stride = 2.7, .down = 0.46, .lift = 0.62, .curl = 20, .carry = -0.06, .bob = {.much = 0.08, .times = 2, .at = 0.3}, .roll = 2.2, .bend = 4}).with(tune.run)},
    {"stalk", none.with({.time = 6.5, .stride = 1.2, .down = 0.76, .lift = 0.6, .curl = 10, .carry = -0.35, .bob = {.much = 0.02, .times = 2, .at = 0.25}, .roll = 1, .bend = 2}).with(tune.stalk)},
  };
}

// ---- words for a pose that `APose` cannot know -----------------------------------------------------------------------------------------------------------
Frames::Frames(const APose& p, double L) : pose(p), L(L), memo(p.skel.names.size()) {}
const Frames::At& Frames::operator()(int i) const {
  Opt<At>& m = memo[i];
  if (m) return *m;
  const Skel& s = pose.skel;
  const Quat* own = pose.turns.get(s.names[i]);
  const int up = s.parent[i];
  if (up < 0) m = At{s.at[i] + Vec3(pose.x, pose.y, pose.z) * L, Quat().setFromAxisAngle(Y, pose.left * DEG).multiply(Quat().setFromAxisAngle(X, -pose.up * DEG)).multiply(Quat().setFromAxisAngle(Z, pose.roll * DEG))};
  else {
    const At& u = (*this)(up);
    m = At{(s.at[i] - s.at[up]).applyQuaternion(u.q).add(u.p), u.q};
  }
  if (own) m->q.multiply(*own);
  return *m;
}

namespace {

/** (`WeakMap<APose, …>`: `settle` takes a pose out again) */
std::unordered_map<const APose*, Named<List<Held>>>& allHeld() { static thread_local PerThread<std::unordered_map<const APose*, Named<List<Held>>>> all; return all(); }
void hold(const APose& p, const Str& id, double k, const Opt<Vec3>& at) { if (k > 0) heldOf(p)[id].push_back({min(1.0, k), at}); }
/** What a bone has been turned by. */
Quat turned(const APose& p, std::string_view bone) { const Quat* q = p.turns.get(bone); return q ? *q : Quat(); }
/** A bone turned by `turn` in the animal's space, on top of what it does; `u` is how the one it hangs on is turned. */
void turnIn(APose& p, const Str& bone, const Quat& u, const Quat& turn) { p.turns.set(bone, Quat(u).invert().multiply(turn).multiply(u).multiply(turned(p, bone))); }

}  // namespace

Named<List<Held>>& heldOf(const APose& p) { return allHeld()[&p]; }
List<Str> legIds(const APose& p, std::string_view id) {
  List<Str> out;
  for (const LegDef& l : p.skel.legs) {
    const bool arm = l.id.ends_with('A');
    if (id == "*" || l.id == id || (id == "W" ? !arm : id == "A" ? arm : id.size() == 1 && l.kind == (id == "F" ? "fore" : id == "H" ? "hind" : "mid"))) out.push_back(l.id);
  }
  return out;
}
const LegDef& legDef(const Skel& s, std::string_view id) {
  for (const LegDef& l : s.legs) if (l.id == id) return l;
  throw Refused("no leg " + Str(id));
}
APose& lift(APose& p, double L, std::string_view id, double k, const LegGo& o) {
  for (const Str& i : legIds(p, id)) {
    const LegDef& l = legDef(p.skel, i);
    hold(p, i, k, p.skel.where(l.toe) + Vec3(o.out * l.side, o.up, o.ahead) * L);
  }
  return p;
}
APose& aboard(APose& p, std::string_view id, double k) {
  for (const Str& i : legIds(p, id)) hold(p, i, k, {});
  return p;
}
double longOf(const Skel& s, std::string_view id) {
  const LegDef& l = legDef(s, id);
  double long_ = 0;
  for (size_t i = 0; i < l.bones.size(); i++) long_ += s.where(i + 1 < l.bones.size() ? l.bones[i + 1] : l.toe).distanceTo(s.where(l.bones[i]));
  return long_;
}
APose& point(APose& p, std::string_view id, double k, const Pointing& o) {
  for (const Str& i : legIds(p, id)) {
    const LegDef& l = legDef(p.skel, i);
    const double r = longOf(p.skel, i) * o.far, c = cos(o.up * DEG);
    hold(p, i, k, p.skel.where(l.bones[0]) + Vec3(cos(o.way * DEG) * c * l.side, sin(o.up * DEG), sin(o.way * DEG) * c) * r);
  }
  return p;
}
APose& bring(APose& p, std::string_view id, double k, const V3& at) {
  for (const Str& i : legIds(p, id)) hold(p, i, k, Vec3(at[0] * legDef(p.skel, i).side, at[1], at[2]));
  return p;
}
double lowest(const APose& p, double L) {
  const Frames at(p, L);
  double low = INF;
  for (const auto& q : crawlerOf(p.skel).probes) {
    const auto& b = at(q.bone);
    low = min(low, (q.at - p.skel.at[q.bone]).applyQuaternion(b.q).y + b.p.y);
  }
  return std::isfinite(low) ? low : 0;
}

namespace {

/** A hind body that would go into the ground is turned up where it hangs, before all of it has to rise. */
void raiseHind(APose& p, double L) {
  const Skel& s = p.skel;
  const List<int> hind = mapped(s.roles.back, [&](const Str& b) { return s.index[b]; });
  if (hind.empty()) return;
  for (int n = 0; n < 3; n++) {
    const Frames go(p, L);
    Vec3 t;
    for (const auto& q : crawlerOf(s).probes) if (includes(hind, q.bone)) {
      const auto& b = go(q.bone);
      const Vec3 v = (q.at - s.at[q.bone]).applyQuaternion(b.q).add(b.p);
      if (v.y < t.y) t = v;
    }
    if (t.y > -1e-4) break;
    const Vec3 &root = go(hind[0]).p, d = t - root;
    const double l = either(d.length(), 1);
    Vec3 ax = d;
    ax.cross(Y);
    if (ax.lengthSq() < 1e-10) break;
    turnIn(p, s.names[hind[0]], go(s.parent[hind[0]]).q, Quat().setFromAxisAngle(ax.normalize(), min(0.5, asin(clamp(-root.y / l, -1, 0.95)) - asin(clamp(d.y / l, -1, 1)))));
  }
}
/** Jaws, palps and feelers that would go into the ground are turned up at their root. */
void raiseThin(APose& p, double L, const CrawlerInfo::Thin& c) {
  const Skel& s = p.skel;
  const List<int> is = mapped(c.bones, [&](const Str& b) { return s.index[b]; });
  for (int n = 0; n < 3; n++) {
    const Frames go(p, L);
    const auto& last = go(is.back());
    const Vec3 tip = (c.tip - s.at[is.back()]).applyQuaternion(last.q).add(last.p);
    const Vec3* t = nullptr;
    for (size_t i = 1; i < is.size(); i++) if (const Vec3& at = go(is[i]).p; !t || at.y < t->y) t = &at;
    if (!t || tip.y < t->y) t = &tip;
    if (t->y > c.r - 1e-4) break;
    const Vec3 &root = go(is[0]).p, d = *t - root;
    const double l = either(d.length(), 1);
    Vec3 ax = d;
    ax.cross(Y);
    if (ax.lengthSq() < 1e-10) ax.set(-1, 0, 0);
    turnIn(p, c.bones[0], go(s.parent[is[0]]).q, Quat().setFromAxisAngle(ax.normalize(), asin(clamp((c.r - root.y) / l, -1, 0.95)) - asin(clamp(d.y / l, -1, 1))));
  }
}

}  // namespace

void settle(APose& p, double L) {
  const Skel& s = p.skel;
  const CrawlerInfo& info = crawlerOf(s);
  auto& held = heldOf(p);
  raiseHind(p, L);
  const double low = lowest(p, L) + p.sink * L;
  if (low < 0) p.y -= low / L;
  const Frames at(p, L);
  const Quat yaw = Quat().setFromAxisAngle(Y, p.left * DEG);
  const auto upright = [&](const Str& b) { if (s.has(b)) p.turns.set(b, Quat(at(s.parent[s.index[b]]).q).invert().multiply(yaw).multiply(turned(p, b))); };
  upright("Tow");
  for (const Str& b : info.ways.plumb) upright(b);
  for (const auto& c : info.thin) raiseThin(p, L, c);
  for (const LegDef& l : s.legs) {
    List<Held> list;
    if (const auto* h = held.find(l.id)) list = *h;
    const bool arm = includes(info.arms, l.id);
    const Vec3& ball = s.where(l.toe);
    LegPose& g = p.legs[l.id];
    const Vec3 own = ball + Vec3(g.out * l.side, g.up, g.ahead) * L;
    if (arm) list.insert(list.begin(), {1, own});
    if (list.empty()) continue;
    const int hi = s.index[l.bones[0]];
    const auto& on = at(s.parent[hi]);
    const Vec3 &rest = s.at[s.parent[hi]], hip = (s.at[hi] - rest).applyQuaternion(on.q).add(on.p);
    const double long_ = longOf(s, l.id);
    Vec3 w = own;
    double ground = 1;
    for (const Held& h : list) {
      Vec3 d = ((h.at ? *h.at : own) - rest).applyQuaternion(on.q).add(on.p).sub(hip);
      const double r = either(d.length(), 1);
      w.lerp(d.multiplyScalar(clamp(r, 0.3 * long_, 0.965 * long_) / r).add(hip), h.k);
      ground *= 1 - h.k;
    }
    // (a foot that goes with the body does not go into the ground either, and is not asked further than it reaches)
    if (!arm) w.y = max(w.y, ball.y);
    else {
      // a claw goes some of the way its arm does, and over the ground
      const Str name = (l.side > 0 ? "Left" : "Right") + Str("Claw");
      Vec3 a = ball - s.at[hi], b = w - hip;
      a.normalize(), b.normalize().applyQuaternion(Quat(on.q).invert());
      Quat q = on.q;
      q.multiply(Quat().slerp(Quat().setFromUnitVectors(a, b), 0.62)).multiply(turned(p, name));
      if (const auto& claw = info.claws[l.side > 0 ? 0 : 1]) {
        w.y = max(w.y, claw->r * 1.05);
        Vec3 t = claw->tip;
        t.applyQuaternion(q);
        const double l2 = t.length(), want = (claw->r * 0.45 - w.y) / l2;
        if (t.y / l2 < want) {
          Vec3 ax = t;
          ax.cross(Y).normalize();
          q.premultiply(Quat().setFromAxisAngle(ax, asin(clamp(want, -1, 1)) - asin(clamp(t.y / l2, -1, 1))));
          t = claw->tip;
          t.applyQuaternion(q);
        }
        w.y = max(w.y, claw->r * 1.05 - 0.45 * t.y);
      }
      p.turns.set(name, q);
    }
    const Vec3 d = w - hip;
    const double r = d.length();
    if (r > 0.98 * long_ && ground < 0.98) w = hip, w.addScaledVector(d, (0.98 * long_) / r);
    g.out = ((w.x - ball.x) * l.side) / L;
    g.up = (w.y - ball.y) / L;
    g.ahead = (w.z - ball.z) / L;
    if (arm) g.flat = 1, g.toe = 0, g.tip = 0;
    else g.flat *= ground;
  }
  allHeld().erase(&p);
}
APose& show(APose& p, std::string_view bone, double big) {
  if (p.skel.has(bone)) p.scales.set(bone, {big, big, big}), p.turn(bone, 0.3);
  return p;
}
APose& spin(APose& p, std::string_view bone, const V3& axis, double deg) {
  if (!p.skel.has(bone) || !deg) return p;
  Quat* q = p.turns.get(bone);
  if (!q) p.turns.set(bone, Quat()), q = p.turns.get(bone);
  Vec3 a(axis);
  q->multiply(Quat().setFromAxisAngle(a.normalize(), deg * DEG));
  return p;
}

}  // namespace fx::animals::crawlers
