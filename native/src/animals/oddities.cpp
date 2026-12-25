#include "oddities.h"

#include "../core/builder.h"
#include "../core/prims.h"
#include "flesh.h"

namespace fx::animals::oddities {

using quadruped_clips::QUADRUPED;

namespace {
const Vec3 X(1, 0, 0);
const LegDef& legBy(const Skel& s, std::string_view id) {
  for (const LegDef& l : s.legs) if (l.id == id) return l;
  throw Refused("no leg by the name " + Str(id));
}
/** How a bone is turned in a pose; not at all where nothing was said. */
Quat turnOf(const APose& p, std::string_view name) { const Quat* q = p.turns.get(name); return q ? *q : Quat(); }
}  // namespace

QuadJoints limbs(const QuadJoints& q, double fore, double hind) {
  QuadJoints j = q;
  auto& F = j.fore;
  auto& H = j.hind;
  const double fy = q.fore.ball[0], hy = q.hind.ball[0], up = (F.shoulder[0] - fy) * (fore - 1), dn = (H.hip[0] - hy) * (hind - 1);
  for (YZ* n : {&F.shoulder, &F.elbow, &F.wrist}) (*n)[0] = fy + ((*n)[0] - fy) * fore;
  for (YZ* n : {&H.hip, &H.knee, &H.hock}) (*n)[0] = hy + ((*n)[0] - hy) * hind;
  F.blade[0] = F.blade[0] + up;
  const auto at = [&](double z) { return lerp(dn, up, clamp((z - q.hind.hip[1]) / (q.fore.shoulder[1] - q.hind.hip[1]), 0, 1)); };
  const auto T = [&](const YZ& p) { return YZ{p[0] + at(p[1]), p[1]}; };
  j.body = T(q.body), j.loin = T(q.loin), j.hips = T(q.hips), j.chest = T(q.chest);
  for (YZ& p : j.tail) p[0] += dn;
  for (YZ& p : j.neck) p[0] += up;
  j.head[0] += up, j.jaw[0] += up;
  if (j.eye) j.eye.y += up;
  for (V3& p : j.ear) p[1] += up;
  return j;
}

// ---- the body --------------------------------------------------------------------------------------------------------------------------------------
void trunk(Kit& k, const List<Band>& bands, const TrunkOptions& o) {
  const double fat = o.fat;
  k.flesh.tube({.part = o.part, .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = mapped(bands, [&](const Band& e) {
    const V3 j = k.j(e.joint);
    const double a = j[1] + e.over + fat, b = max(o.low, j[1] - e.under - fat);
    return TubeKey{{0, (a + b) / 2, j[2] + e.ahead}, {e.wide + fat, (a - b) / 2}};
  }), .k = o.join, .e = o.e});
}
void leg(Kit& k, std::string_view name, const Str& part, const List<Str>& bones, const List<Ring>& rings, const LegOptions& o) {
  k.flesh.limb(name, o.join, [&] {
    k.flesh.tube({.part = part, .bones = mapped(bones, [](const Str& b) { return "Left" + b; }), .keys = mapped(rings, [&](const Ring& e) {
      const V3 p = k.j("Left" + e.a), q = k.j("Left" + e.b);
      return TubeKey{{lerp(p[0], q[0], e.v) + e.dx, lerp(p[1], q[1], e.v) + e.dy, lerp(p[2], q[2], e.v) + e.dz}, e.r};
    }), .k = o.k, .side = {1, 0, 0}, .cap = o.cap});
    if (o.more) o.more();
  });
}
const List<Str>& FORE() { static const List<Str> all{"Blade", "UpperArm", "Forearm", "Hand", "Paw"}; return all; }
const List<Str>& HIND() { static const List<Str> all{"Thigh", "Shin", "Foot"}; return all; }
void wraps(Kit& k, double x, double y, double z, double r, int n, double gap, double deep, const WrapOptions& o) {
  for (int i = 0; i < n; i++) k.flesh.crease(filled(6, [&](int j) { const double a = lerp(o.from, o.to, j / 5.0) * DEG; return V3{x + sin(a) * r, y - i * gap - o.dip * cos(a), z + cos(a) * r}; }), o.wide, deep, o.part);
}

// ---- the coat --------------------------------------------------------------------------------------------------------------------------------------
double jag(const Spot& p, double gap, double seed) {
  const double v = p.along / gap + 1.6 * noise(p.x, p.y, p.z, gap * 1.7, seed) + p.side * 0.37, i = floor(v), f = v - i;
  return (f < 0.74 ? f / 0.74 : (1 - f) / 0.26) * (0.45 + 0.75 * hash(i * 7.3 + p.side * 3.1 + seed)) - 0.4;
}
double fringe(const Spot& p, double n, double seed) {
  const double v = ((p.round * p.side + 180) / 360) * n + 0.8 * noise(p.x, p.y, p.z, 0.05, seed), i = floor(v), f = v - i;
  return (1 - abs(f * 2 - 1)) * (0.45 + 0.75 * hash(i * 5.7 + p.side + seed)) - 0.4;
}

// ---- how they move ----------------------------------------------------------------------------------------------------------------------------------
AnimalClip also(std::string_view name, ClipFn more, const ClipMore& o) {
  const AnimalClip& plan = QUADRUPED()[name];
  AnimalClip c = plan.with(o);
  c.fn = [first = plan.fn, more = std::move(more)](APose& p, double t, double u, const ClipContext& a) { first(p, t, u, a), more(p, t, u, a); };
  return c;
}
/** A point of the skin with the bones that move it. `trunk`: those the solver lays on the ground; `head`: those of the head and the jaw. */
struct Hide { Vec3 at; List<std::pair<int, double>> bones; bool trunk = false, head = false; };
namespace {
/** Points of the skin, kept by the skeleton: how low a body lies in a pose. */
struct Hides { List<Hide> all; V3 nose{}; };
}  // namespace
void remember(Kit& k, const V3& nose) {
  const FleshMesh& m = *k.skinMesh;
  const Skel& s = k.skel;
  const int n = static_cast<int>(m.pos.size() / 3), step = static_cast<int>(max(1.0, fx::round(n / 1500.0)));
  std::unordered_set<int> limb, face;
  for (const Str& b : s.roles.tail) limb.insert(s.index[b]);
  for (const LegDef& l : s.legs) { for (const Str& b : l.bones) limb.insert(s.index[b]); limb.insert(s.index[l.toe]); }
  for (const Str& b : {s.roles.head, s.roles.jaw.empty() ? s.roles.head : s.roles.jaw, Str("Snout1"), Str("Snout2"), Str("Snout3")}) face.insert(s.index[b]);
  Hides h{.nose = nose};
  for (int v = 0; v < n; v += step) {
    const int first = m.si[v * 4];
    if (limb.count(first)) continue;
    Hide q{.at = Vec3(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]), .trunk = !k.flesh.forms[m.form[v]]->group, .head = face.count(first) > 0};
    for (int j = 0; j < 4; j++) if (m.sw[v * 4 + j] > 0) q.bones.push_back({m.si[v * 4 + j], double(m.sw[v * 4 + j])});
    h.all.push_back(std::move(q));
  }
  s.kept.set<Hides>(std::move(h));
  k.anchor("nose", {.bone = s.roles.head, .at = nose, .up = {0, 0.3, 1}});
}
Now::Now(const APose& p, const ClipContext& a) : p(p) {
  const Skel& s = p.skel;
  const int n = static_cast<int>(s.names.size());
  q.resize(n), o.resize(n);
  Quat t;
  for (int i = 0; i < n; i++) {
    Quat own = turnOf(p, s.names[i]);
    const int up = s.parent[i];
    if (up < 0) own.premultiply(t.setFromAxisAngle(AHEAD, p.roll * DEG)).premultiply(t.setFromAxisAngle(X, -p.up * DEG)).premultiply(t.setFromAxisAngle(UP, p.left * DEG));
    if (s.names[i] == s.roles.jaw && p.gape) own.multiply(t.setFromAxisAngle(X, (p.gape - AJAR) * DEG));
    q[i] = up < 0 ? own : q[up].clone().multiply(own);
    o[i] = up < 0 ? s.at[i].clone().add(Vec3(p.x, p.y, p.z).multiplyScalar(a.L)) : s.at[i].clone().sub(s.at[up]).applyQuaternion(q[up]).add(o[up]);
  }
}
Vec3 Now::at(std::string_view bone, const Pt& place) const {
  const int i = p.skel.index[bone];
  return place ? Vec3(place).sub(p.skel.at[i]).applyQuaternion(q[i]).add(o[i]) : o[i];
}
double Now::y(const Hide& h) const {
  double y = 0;
  for (const auto& [i, w] : h.bones) y = y + w * h.at.clone().sub(p.skel.at[i]).applyQuaternion(q[i]).add(o[i]).y;
  return y;
}
double Now::lowest(bool trunk) const {
  double low = INF;
  if (const Hides* hide = p.skel.kept.find<Hides>()) for (const Hide& h : hide->all) if (!trunk || h.trunk) low = min(low, y(h));
  return std::isfinite(low) ? low : 0;
}
Now::Chin Now::chin() const {
  const Vec3 root = at(p.skel.roles.neck[0]);
  Chin c{.y = INF, .ahead = 0.1};
  if (const Hides* hide = p.skel.kept.find<Hides>()) for (const Hide& h : hide->all) if (h.head) {
    const double g = y(h);
    if (g < c.y) c.y = g, c.ahead = at(p.skel.names[h.bones[0].first], h.at).sub(root).setY(0).length();
  }
  return c;
}
void chin(APose& p, const ClipContext& a, double clear) {
  const Skel& s = p.skel;
  const Hides* hide = s.kept.find<Hides>();
  if (!hide || abs(p.roll) > 50) return;
  if (p.muzzle) {
    const int J = s.index[s.roles.jaw];
    const Vec3 &jaw = s.at[J], n(hide->nose), &head = s.where(s.roles.head);
    const Quat own = turnOf(p, s.roles.head), g = Quat().setFromAxisAngle(X, (p.gape - AJAR) * DEG);
    const APose::Muzzle was = p.muzzle;
    List<Vec3> face;
    for (const Hide& h : hide->all) if (h.head) {
      Vec3 v = h.at;
      if (h.bones[0].first == J) v.sub(jaw).applyQuaternion(g).add(jaw);
      face.push_back(v.sub(n).applyQuaternion(own));
    }
    // (steeply if it can; a head too big for its neck is laid down flatter)
    for (double f = 1; f >= 0; f -= 0.2) {
      const Quat q = Quat().setFromAxisAngle(X, -was.pitch * f * DEG);
      double low = 0;
      for (const Vec3& v : face) low = min(low, v.clone().applyQuaternion(q).y);
      const double goal = max(was.y * a.L, clear - low);
      const Now now(p, a);
      const Vec3 at = now.at(s.roles.head);
      const double long_ = at.distanceTo(now.at(s.roles.neck[0])), up = goal - at.y - n.clone().sub(head).applyQuaternion(own).applyQuaternion(q).y;
      if (up > 0.55 * long_ && f > 0.1) continue;
      p.muzzle.y = goal / a.L, p.muzzle.pitch = was.pitch * f;
      if (up > 0) p.neck({.up = (min(1.0, up / long_) / DEG) * 1.2 * was.k});
      return;
    }
    return;
  }
  for (int i = 0; i < 5; i++) {
    const Now now(p, a);
    const Now::Chin c = now.chin();
    const double y = c.y - (p.lie > 0 ? p.lie * (now.lowest(true) + p.sink * a.L) : 0) - clear;
    if (y >= 0) return;
    p.neck({.up = min(30.0, (1.1 * atan2(-y, max(0.06, c.ahead))) / DEG)});
  }
}
void settle(APose& p, const ClipContext& a, double k, double sink) { p.y += k * (-Now(p, a).lowest() / a.L - sink); }
void reach(APose& p, const ClipContext& a, std::string_view id, const Vec3& to, double k, const LegSet& o) {
  const LegDef& l = legBy(p.skel, id);
  const Vec3& r = p.skel.where(l.toe);
  const LegPose& g = p.legs[id];
  p.leg(id, {.out = lerp(g.out, ((to.x - r.x) * l.side) / a.L, k), .up = lerp(g.up, (to.y - r.y) / a.L, k), .ahead = lerp(g.ahead, (to.z - r.z) / a.L, k), .flat = lerp(g.flat, 0, k), .free = 0});
  p.leg(id, o);
}
void tidy(APose& p, const ClipContext& a, bool floor) {
  if (p.lie > 0 || p.muzzle) return;
  if (floor) { const double low = Now(p, a).lowest() - 0.004; if (low < 0) p.y -= low / a.L; }
  const Now now(p, a);
  const Skel& s = p.skel;
  for (const LegDef& l : s.legs) {
    LegPose& g = p.legs[l.id];
    if (g.free >= 1) continue;
    const List<Vec3> js = mapped(listOf<Str>(l.bones, l.toe), [&](const Str& b) { return s.where(b); });
    double way = 0;
    for (size_t i = 1; i < js.size(); i++) way = way + js[i].distanceTo(js[i - 1]);
    const double long_ = 0.95 * way;
    const Vec3 foot = js.back(), hip = now.at(l.bones[0]);
    Vec3 to(foot.x + g.out * l.side * a.L, foot.y + g.up * a.L, foot.z + g.ahead * a.L);
    const Vec3 d = to.clone().sub(hip);
    const double far = d.length();
    if (far > long_) to.copy(hip).addScaledVector(d, long_ / far), g.out = ((to.x - foot.x) * l.side) / a.L, g.up = (to.y - foot.y) / a.L, g.ahead = (to.z - foot.z) / a.L;
  }
}
void upright(APose& p, const ClipContext& a, double k, const Upright& o) {
  const Skel& s = p.skel;
  const V3 hip = s.j("LeftThigh"), kn = s.j("LeftShin"), ho = s.j("LeftFoot"), bt = s.j("LeftToe");
  const double long_ = hypot(hip[1] - kn[1], hip[2] - kn[2]) + hypot(kn[1] - ho[1], kn[2] - ho[2]), up = o.up, tip = o.tip * DEG, sole = hypot(ho[1] - bt[1], ho[2] - bt[2]);
  p.up += up * k;
  p.spine({.arch = o.arch * k});
  p.hips(10 * k);
  p.tail({.up = o.tail * up * k});
  p.neck({.up = -0.5 * up * k}).head({.up = -0.42 * up * k});
  const Vec3 now = Now(p, a).at("LeftThigh");
  const double y = lerp(hip[1], ho[1] * 0.6 + sole * sin(tip) + (0.96 - 0.34 * o.crouch) * long_, k), z = lerp(hip[2], lerp(ho[2], bt[2], 0.45 + 0.4 * sin(tip)) + o.ahead * a.L, k);
  p.y += (y - now.y) / a.L;
  p.z += (z - now.z) / a.L;
  p.shift("H", {.out = o.wide * k, .tip = o.tip * k, .splay = 10 * k, .toe = 10 * k});
  p.leg("H", {.lay = k * (1 - min(1.0, o.tip / 30))});
}
void squat(APose& p, const ClipContext& a, double k, const Squat& o) {
  const double up = o.up;
  p.up += up * k;
  p.spine({.arch = o.arch * k});
  p.hips(26 * k);
  p.tail({.up = (0.66 * up + 38) * k, .curl = -56 * k});
  p.neck({.up = -0.4 * up * k}).head({.up = -0.38 * up * k});
  settle(p, a, k);
  const Vec3 hip = Now(p, a).at("LeftThigh");
  const V3 bt = p.skel.j("LeftToe");
  // (the feet stay where they stood, and the rump comes to them)
  p.z += k * ((bt[2] - hip.z) / a.L - o.feet);
  p.shift("H", {.out = o.out * k, .splay = o.splay * k, .toe = 16 * k});
  p.leg("H", {.lay = k});
}
void hands(APose& p, const ClipContext& a, double k, const HandsAt& at, const Fn<V3(int side)>& own) {
  const Now now(p, a);
  const Vec3 mid = now.at("LeftUpperArm").lerp(now.at("RightUpperArm"), 0.5);
  const Quat turn = Quat().setFromAxisAngle(UP, p.left * DEG);
  for (const int g : {1, -1}) {
    const V3 e = own ? own(g) : V3{0, 0, 0};
    reach(p, a, g > 0 ? "FL" : "FR", Vec3((at.apart + e[0]) * g, at.up + e[1], at.ahead + e[2]).multiplyScalar(a.L).applyQuaternion(turn).add(mid), k, {.curl = at.curl * k, .splay = at.splay * k});
  }
}

// ---- what they wear --------------------------------------------------------------------------------------------------------------------------------
Mat4 frameAt(const Pt& p, const Pt& n, const Pt& ahead) {
  Vec3 y = v3(n).normalize(), z = v3(ahead);
  z.addScaledVector(y, -z.dot(y));
  if (z.lengthSq() < 1e-6) z.set(1, 0, 0).addScaledVector(y, -y.x);
  z.normalize();
  return Mat4().makeBasis(Vec3().crossVectors(y, z), y, z).setPosition(v3(p));
}
void pad(Kit& k, std::string_view channel, const Mat4& m, const V3& r, const SkinAt& skin, double square, const Fn<void(Vec3& p)>& warp) {
  const double e = 1 - square;
  ball(k.sink(channel), m.clone().scale(Vec3(r)), skin, {.rows = 10, .cols = k.n(16), .warp = [&](Vec3& p) {
    for (double* c : {&p.x, &p.y, &p.z}) *c = sign(*c) * pow(abs(*c), e);
    p.divideScalar(max(1.0, p.length() / 1.35));
    if (warp) warp(p);
  }});
}
void turned(Kit& k, std::string_view channel, const Mat4& m, const List<V2>& prof, const SkinAt& skin, double cols, const Fn<void(Vec3& p, double a, int i)>& warp) {
  lathe(k.sink(channel), prof, m, skin, {.cols = k.n(cols), .warp = warp});
}
void plate(Kit& k, std::string_view channel, const Mat4& m, const Fn<double(double a)>& outline, double thick, const Skin& skin, const PlateOptions& o) {
  lathe(k.sink(channel), {{0.001, -thick}, {0.55, -thick}, {1, -thick * 0.4}, {1, thick * 0.4}, {0.55, thick}, {0.001, thick}}, m, skin, {.cols = o.cols, .warp = [&](Vec3& p, double a) {
    const double r = outline(a), f = hypot(p.x, p.z);
    p.x *= r;
    p.z *= r;
    const double y = p.y;
    p.y = y + (o.dome * (1 - f * f) + (o.wave ? o.wave(p, a) : 0));
  }});
}
void hoop(Kit& k, std::string_view channel, const Mat4& m, double r, double w, const SkinAt& skin, double squash, int n) {
  sweep(k.sink(channel), filled(n, [&](int i) { return Vec3(cos((double(i) / n) * TAU) * r, 0, sin((double(i) / n) * TAU) * r * squash).applyMatrix4(m); }), w, skin, {.closed = true, .cols = 6});
}
void stud(Kit& k, std::string_view channel, const RingPoint& q, double r, const Opt<Skin>& skin) {
  k.bead(channel, q.p, {r, r, r * 0.55}, skin ? *skin : k.skinAt(q.p), {.rows = 5, .cols = 9, .turn = {-asin(clamp(q.n.y, -1, 1)) / DEG, atan2(q.n.x, q.n.z) / DEG, 0}});
}
void ribbon(Kit& k, std::string_view channel, const Pts& pts, const Of<double(double f)>& wide, double thick, const Vec3& n, const SkinOpt& skin) {
  const Curve c = curve(pts);
  const int m = max(5, static_cast<int>(pts.size()) * 3);
  const List<Vec3> line = filled(m + 1, [&](int i) { return c(double(i) / m); });
  sweep(k.sink(channel), line, [&](double f) { return Girth(thick, wide(f)); }, skin ? *skin : SkinAt(k.skinAt), {.cols = 8, .caps = true, .up = n});
}
List<Vec3> hang(Kit& k, const Vec3& from, const Vec3& dir, double len, double off, int n) {
  List<Vec3> out{from};
  const Vec3 d = dir.clone().normalize();
  for (int i = 1; i <= n; i++) {
    Vec3 p = out[i - 1].clone().addScaledVector(d, len / n);
    const Onto q = k.flesh.onto(p);
    if (p.clone().sub(q.p).dot(q.n) < off) p.copy(q.p).addScaledVector(q.n, off);
    out.push_back(p);
  }
  return out;
}
List<RingPoint> lash(Kit& k, std::string_view channel, const Pts& way, const LashOptions& o) {
  const Curve c = curve(way);
  const int n = o.n;
  const List<Onto> got = filled(n + 1, [&](int i) { return k.flesh.onto(c(double(i) / n), o.trunk); });
  constexpr V2 prof[] = {{-1, -0.4}, {-1, 0.75}, {-0.8, 1}, {0.8, 1}, {1, 0.75}, {1, -0.4}};
  constexpr int rows = 6;
  Floats P(rows * (n + 1) * 3), H(P.size());
  const List<Skin> skins = mapped(got, [&](const Onto& q) { return o.skin ? *o.skin : o.trunk ? k.trunkAt(q.p) : k.skinAt(q.p); });
  for (int j = 0; j <= n; j++) {
    const Onto& q = got[j];
    const Vec3 side = got[min(n, j + 1)].p.clone().sub(got[max(0, j - 1)].p).cross(q.n).normalize();
    for (int i = 0; i < rows; i++) {
      const auto [a, b] = prof[i];
      const int m = (i * (n + 1) + j) * 3;
      q.p.clone().addScaledVector(side, (a * o.wide) / 2).addScaledVector(q.n, o.off + b * o.thick).toArray(P, m);
      q.n.toArray(H, m);
    }
  }
  addGrid(k.sink(channel), rows, n + 1, P, [&](int, int j) -> const Skin& { return skins[j]; }, {.hint = &H});
  k.press(mapped(got, [](const Onto& q) { return q.p; }), max(0.02, o.wide * 0.7));
  return mapped(got, [&](const Onto& q) { return RingPoint{q.p.clone().addScaledVector(q.n, o.off + o.thick), q.n}; });
}
Patch::Patch(Kit& k, const Pt& at, const PatchOptions& o) : k(&k), c(k.flesh.onto(at, o.trunk)), y(o.up), r(o.r), off(o.off + o.thick), bulge(o.bulge), trunk(o.trunk) {
  const double away = -y.dot(c.n);
  y.addScaledVector(c.n, away).normalize();
  x = Vec3().crossVectors(y, c.n);
}
RingPoint Patch::operator()(double u, double v, double lift) const {
  Onto q = k->flesh.onto(c.p.clone().addScaledVector(x, u * r[0]).addScaledVector(y, v * r[1]), trunk);
  const Vec3 n = q.n.lerp(c.n, 0.4).normalize();
  return {q.p.addScaledVector(n, off + lift + bulge * max(0.0, 1 - (u * u + v * v) * 0.9)), n};
}
Patch patch(Kit& k, std::string_view channel, const Pt& at, const PatchOptions& o) {
  const Patch place(k, at, o);
  const double e = 2 + 8 * o.square;
  const int cols = k.n(o.cols);
  const SkinAt skin = o.skin ? *o.skin : SkinAt(k.skinAt);
  const auto round = [&](double a) { const double p = cos(a), q = sin(a), l = pow(pow(abs(p), e) + pow(abs(q), e), -1 / e); return V2{p * l, q * l}; };
  sheet(k.sink(channel), 5, cols, [&](double u, double v, Vec3& out) { const auto [p, q] = round(u * TAU); out = place(p * max(0.01, v), q * max(0.01, v)).p; }, [&](const Vec3& p) { return skin(p); }, place.normal(), true);
  const double w = orElse(o.edge, o.thick * 0.8);
  const List<Vec3> rim = filled(cols, [&](int i) { const auto [p, q] = round((double(i) / cols) * TAU); RingPoint m = place(p, q); return Vec3(m.p.addScaledVector(m.n, -w * 0.45)); });
  sweep(k.sink(o.hem.empty() ? channel : std::string_view(o.hem)), rim, w, skin, {.closed = true, .cols = 6});
  List<Vec3> under;
  for (const double u : {-0.7, 0.0, 0.7}) for (const double v : {-0.7, 0.0, 0.7}) under.push_back(place(u, v).p);
  k.press(under, max(0.02, min(o.r[0], o.r[1]) * 0.8));
  return place;
}
Crown crown(Kit& k, double tilt) {
  const Anchor& a = k.need("hat");
  const Mat4 m = frameAt(a.at, a.up, a.ahead).multiply(Mat4().makeRotationX(tilt * DEG));
  return {.at = inside(m, a.r), .m = m.clone().scale(Vec3(a.r, a.r, a.r)), .r = a.r, .skin = k.on(a.bone)};
}
List<V3> over(Kit& k, double from, double to, int n) {
  const double z0 = k.j("LeftThigh")[2] - 0.06, z1 = k.j("LeftUpperArm")[2] + 0.02, ya = k.j("Hips")[1], yb = k.j("Chest")[1];
  return filled(n, [&](int i) {
    const double f = lerp(from, to, double(i) / (n - 1)), z = lerp(z0, z1, f), y = lerp(ya, yb, f) - 0.03;
    const auto top = k.flesh.hit({0, y, z}, {0, 1, 0}, 2, true);
    const auto low = k.flesh.hit({0, y, z}, {0, -1, 0}, 2, true);
    return V3{0, top && low ? top->y * 0.55 + low->y * 0.45 : y, z};
  });
}
void bow(Kit& k, std::string_view channel, const Mat4& m, double r, const SkinAt& skin, std::string_view knot) {
  const Inside P = inside(m, r);
  const Vec3 up = UP.clone().transformDirection(m);
  for (const int s : {1, -1}) {
    sweep(k.sink(channel), {P(0, 0.1, 0), P(s * 0.35, 0.42, 0.02), P(s * 0.85, 0.52, 0), P(s * 1.12, 0.22, 0), P(s * 0.86, -0.02, 0), P(s * 0.38, 0.02, 0), P(0, 0.08, 0)}, [&](double f) { return Girth(r * 0.05, r * (0.16 + 0.3 * sin(PI * f))); }, skin, {.cols = 8, .caps = true, .up = up});
    ribbon(k, channel, {P(s * 0.05, 0.06, 0.1), P(s * 0.3, 0.12, 0.5), P(s * 0.52, 0.02, 1.0), P(s * 0.6, 0.06, 1.35)}, [&](double f) { return r * (0.12 + 0.15 * f); }, r * 0.045, up, skin);
  }
  pad(k, knot.empty() ? channel : knot, m.clone().multiply(Mat4().makeTranslation(0, r * 0.14, 0)), {r * 0.2, r * 0.2, r * 0.24}, skin, 0.3);
}
Mat4 rot(double x, double y, double z) { return Mat4().makeRotationZ(z * DEG).multiply(Mat4().makeRotationY(y * DEG)).multiply(Mat4().makeRotationX(x * DEG)); }
OwnClips tidied(const OwnClips& own) {
  OwnClips all;
  for (const auto& [n, c] : QUADRUPED()) all.emplace_back(n, c);
  all.take(own);
  for (auto& [n, c] : all) c = neat(n, c);
  return all;
}
Opt<AnimalClip> neat(std::string_view name, const Opt<AnimalClip>& c) {
  if (!c || name == "Stand" || c->kind == "water") return c;
  AnimalClip d = *c;
  d.fn = [first = c->fn](APose& p, double t, double u, const ClipContext& a) { first(p, t, u, a); if (!p.through) chin(p, a), tidy(p, a); };
  return d;
}
void frill(Kit& k, std::string_view channel, const List<RingPoint>& ring, const Fn<Vec3(const RingPoint& q, int i)>& out, const Vec3& along, int folds, double deep, double thick, const Fn<Skin(const Vec3& p)>& skin) {
  const int n = static_cast<int>(ring.size());
  const List<Skin> skins = mapped(ring, [&](const RingPoint& q) { return skin ? skin(q.p) : k.skinAt(q.p); });
  const auto at = [&](double u, double v, double lift, Vec3& o) {
    const double f = mod(mod(u, 1) + 1, 1) * n, t = f - floor(f);
    const int i = static_cast<int>(floor(f)) % n, j = (i + 1) % n;
    Vec3 d = out(ring[i], i);
    d.lerp(out(ring[j], j), t);
    o.copy(ring[i].p).lerp(ring[j].p, t).addScaledVector(d, v).addScaledVector(along, deep * sin(u * TAU * folds) * pow(v, 0.7) + lift);
  };
  for (const int s : {1, -1}) sheet(k.sink(channel), 4, folds * 6, [&](double u, double v, Vec3& o) { at(u, v, (s * thick) / 2, o); }, [&](const Vec3&, double u) { return skins[static_cast<int>(fx::round(u * n)) % n]; }, along.clone().multiplyScalar(s), true);
}
void scoop(APose& p, std::string_view id, double s, double k) {
  const double v = s - floor(s);
  const bool back = v < 0.55;
  const double e = back ? smoothstep(0, 0.55, v) : 1 - smoothstep(0.55, 1, v), w = smoothstep(0, 0.12, v) * (1 - smoothstep(0.43, 0.55, v)), up = back ? 0 : sin((PI * (v - 0.55)) / 0.45);
  p.leg(id, {.out = 0.04 * k, .up = (0.03 * w + 0.3 * up) * k, .ahead = lerp(0.42, -0.22, e) * k, .flat = 1 - 0.8 * k, .curl = (20 + 14 * w - 14 * up) * k, .flex = 46 * up * k});
}

void lips(Spot& p, const Mouth& m, double from) {
  if (!p.on.empty() || p.cut != "mouth") return;
  const double dy = m.tip[1] - m.corner[1], dz = m.tip[2] - m.corner[2], l = hypot(dy, dz), cy = dy / l, cz = dz / l, qy = p.y - m.corner[1], qz = p.z - m.corner[2], f = qy * cy + qz * cz, u = clamp(f / (l * 1.6), 0, 1), off = qy * cz - qz * cy + m.sag * 4 * u * (1 - u);
  const double into = -sign(off) * (p.ny * cz - p.nz * cy), ahead = p.ny * cy + p.nz * cz;
  if (into < from && !(f < *m.gap * 1.5 && ahead > from)) p.cut = {};
}

}  // namespace fx::animals::oddities
