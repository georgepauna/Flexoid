#include "skel.h"

namespace fx::animals {

Str otherSide(std::string_view n) { return startsWith(n, "Left") ? "Right" + Str(n.substr(4)) : startsWith(n, "Right") ? "Left" + Str(n.substr(5)) : Str(n); }

Skel& Skel::bone(const Str& name, const Str& parent, const V3& at) {
  if (has(name)) throw Refused("bone " + name + " is there twice");
  if (!parent.empty() && !has(parent)) throw Refused("bone " + name + ": no parent " + parent);
  if (static_cast<int>(names.size()) >= BONE_COUNT) throw Refused("more than " + std::to_string(BONE_COUNT) + " bones");
  index.put(name, static_cast<int>(names.size()));
  names.push_back(name);
  this->parent.push_back(parent.empty() ? -1 : index[parent]);
  this->at.push_back(Vec3(at));
  return *this;
}
Skel& Skel::pair(const Str& name, const Str& parent, const V3& at) {
  for (const int s : {1, -1}) {
    const Str side = s > 0 ? "Left" : "Right";
    bone(side + name, has(side + parent) ? side + parent : parent, {at[0] * s, at[1], at[2]});
  }
  return *this;
}
V3 Skel::j(std::string_view name) const {
  const int i = index[name];
  if (i < 0) throw Refused("no bone " + Str(name));
  return at[i].toArray();
}
const Vec3& Skel::where(std::string_view name) const {
  const int i = index[name];
  if (i < 0) throw Refused("no bone " + Str(name));
  return at[i];
}
Skin Skel::skin(const Named<double>& w) const {
  Skin s{};
  for (const auto& [k, v] : w) {
    const int i = index[k];
    if (i < 0) throw Refused("no bone " + k);
    s[i] = float(v);
  }
  return s;
}
bool Skel::isUnder(std::string_view name, std::string_view above) const {
  for (int i = index[name]; i >= 0; i = parent[i]) if (names[i] == above) return true;
  return false;
}

Skel quadruped(const QuadJoints& q) {
  Skel s;
  const auto mid = [](const YZ& p) -> V3 { return {0, p[0], p[1]}; };
  s.bone("Body", nullptr, mid(q.body)).bone("Loin", "Body", mid(q.loin)).bone("Hips", "Loin", mid(q.hips)).bone("Chest", "Body", mid(q.chest));
  List<Str> neck, ears, tail;
  for (size_t i = 0; i < q.neck.size(); i++) neck.push_back("Neck" + std::to_string(i + 1));
  for (size_t i = 0; i < neck.size(); i++) s.bone(neck[i], i ? neck[i - 1] : "Chest", mid(q.neck[i]));
  s.bone("Head", neck.empty() ? "Chest" : neck.back(), mid(q.head)).bone("Jaw", "Head", mid(q.jaw));
  if (q.eye) s.pair("Eye", "Head", q.eye.v()).pair("Lid", "Head", q.eye.v());
  for (size_t i = 0; i + 1 < q.ear.size(); i++) ears.push_back(i ? "Ear" + std::to_string(i + 1) : "Ear");
  for (size_t i = 0; i < ears.size(); i++) s.pair(ears[i], i ? ears[i - 1] : "Head", q.ear[i]);
  for (size_t i = 0; i + 1 < q.tail.size(); i++) tail.push_back("Tail" + std::to_string(i + 1));
  for (size_t i = 0; i < tail.size(); i++) s.bone(tail[i], i ? tail[i - 1] : "Hips", mid(q.tail[i]));
  const auto &f = q.fore;
  const auto &h = q.hind;
  const auto along = [](double a, const Opt<double>& b, double y, double top, double low) { return a + (orElse(b, a) - a) * min(1, max(0, (top - y) / (top - low))); };
  const auto fx = [&](const YZ& p) { return along(f.x, f.foot, p[0], f.shoulder[0], f.ball[0]); };
  const auto hx = [&](const YZ& p) { return along(h.x, h.foot, p[0], h.hip[0], h.ball[0]); };
  s.pair("Blade", "Chest", {f.x * 0.8, f.blade[0], f.blade[1]});
  struct Joint { const char *n, *up; YZ p; };
  for (const Joint& e : {Joint{"UpperArm", "Blade", f.shoulder}, {"Forearm", "UpperArm", f.elbow}, {"Hand", "Forearm", f.wrist}, {"Paw", "Hand", f.ball}}) s.pair(e.n, e.up, {fx(e.p), e.p[0], e.p[1]});
  for (const Joint& e : {Joint{"Thigh", "Hips", h.hip}, {"Shin", "Thigh", h.knee}, {"Foot", "Shin", h.hock}, {"Toe", "Foot", h.ball}}) s.pair(e.n, e.up, {hx(e.p), e.p[0], e.p[1]});
  for (const int sg : {1, -1}) {
    const Str side = sg > 0 ? "Left" : "Right", c = sg > 0 ? "L" : "R";
    s.legs.push_back({.id = "F" + c, .side = sg, .kind = "fore", .bones = {side + "UpperArm", side + "Forearm", side + "Hand"}, .toe = side + "Paw", .blade = side + "Blade", .fold = {1, 0.12}, .axis = {-1, 0, 0}});
    s.legs.push_back({.id = "H" + c, .side = sg, .kind = "hind", .bones = {side + "Thigh", side + "Shin", side + "Foot"}, .toe = side + "Toe", .fold = {1, 0.85}, .axis = {1, 0, 0}});
  }
  s.roles = {.front = {"Chest"}, .back = {"Loin", "Hips"}, .neck = neck, .head = "Head", .jaw = "Jaw", .tail = tail, .ears = ears, .eye = q.eye ? "Eye" : "", .lid = q.eye ? "Lid" : ""};
  return s;
}

QuadJoints shaped(const QuadJoints& q, const QuadShape& k) {
  const auto [legs, trunk, neck, tail, head, wide] = k;
  const double mz = q.body[1], hipY = q.hind.hip[0] - q.hind.ball[0], shY = q.fore.shoulder[0] - q.fore.ball[0];
  // what is under a joint shrinks towards the ground, and what is over it comes down with it: by the hind leg behind, by the foreleg ahead
  const auto drop = [&, legs = legs](double z) { const double t = min(1, max(0, (z - q.hind.hip[1]) / (q.fore.shoulder[1] - q.hind.hip[1]))); return (legs - 1) * (hipY + (shY - hipY) * t); };
  const auto long_ = [&, trunk = trunk](double z) { return mz + (z - mz) * trunk; };
  const auto T = [&](const YZ& p) -> YZ { return {p[0] + drop(p[1]), long_(p[1])}; };
  // a leg goes with the joint it hangs on, its own points along it only
  // (the foot keeps its height: a short leg has no flatter paw)
  const auto leg = [&, legs = legs](const YZ& from, double foot) {
    return [&, from, foot, legs](const YZ& p) -> YZ { const auto [y, z] = p; return y >= from[0] ? YZ{y + (legs - 1) * (from[0] - foot), z + long_(from[1]) - from[1]} : YZ{foot + (y - foot) * legs, z + long_(from[1]) - from[1]}; };
  };
  const YZ n0 = q.neck.empty() ? q.head : q.neck[0], n1 = T(n0);
  const auto N = [&, neck = neck](const YZ& p) -> YZ { return {n1[0] + (p[0] - n0[0]) * neck, n1[1] + (p[1] - n0[1]) * neck}; };
  const YZ h1 = N(q.head);
  const auto H = [&, head = head](const YZ& p) -> YZ { return {h1[0] + (p[0] - q.head[0]) * head, h1[1] + (p[1] - q.head[1]) * head}; };
  const auto H3 = [&, head = head](const V3& p) -> V3 { const YZ e = H({p[1], p[2]}); return {p[0] * head, e[0], e[1]}; };
  const YZ t0 = q.tail.empty() ? YZ{} : q.tail[0], t1 = T(t0);
  const auto foot = [&, wide = wide](const Opt<double>& f) -> Opt<double> { return f ? Opt<double>(*f * wide) : std::nullopt; };
  const auto F = leg(q.fore.shoulder, q.fore.ball[0]), B = leg(q.hind.hip, q.hind.ball[0]);
  return {
    .body = T(q.body), .loin = T(q.loin), .hips = T(q.hips), .chest = T(q.chest), .neck = mapped(q.neck, N), .head = h1, .jaw = H(q.jaw),
    .tail = mapped(q.tail, [&, tail = tail](const YZ& p) -> YZ { return {t1[0] + (p[0] - t0[0]) * tail, t1[1] + (p[1] - t0[1]) * tail}; }),
    .fore = {.x = q.fore.x * wide, .foot = foot(q.fore.foot), .blade = F(q.fore.blade), .shoulder = F(q.fore.shoulder), .elbow = F(q.fore.elbow), .wrist = F(q.fore.wrist), .ball = F(q.fore.ball)},
    .hind = {.x = q.hind.x * wide, .foot = foot(q.hind.foot), .hip = B(q.hind.hip), .knee = B(q.hind.knee), .hock = B(q.hind.hock), .ball = B(q.hind.ball)},
    .eye = q.eye ? Pt(H3(q.eye.v())) : Pt(), .ear = mapped(q.ear, H3),
  };
}

}  // namespace fx::animals
