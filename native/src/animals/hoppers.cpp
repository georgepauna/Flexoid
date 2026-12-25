#include "hoppers.h"

namespace fx::animals::hoppers {

namespace {

const Vec3 X(1, 0, 0), Y(0, 1, 0), Z(0, 0, 1);
Quat about(const Vec3& axis, double degrees) { return Quat().setFromAxisAngle(axis, degrees * D); }
/** How a bone is turned in a pose; not at all where nothing was said. */
Quat turnOf(const APose& p, std::string_view name) { const Quat* q = p.turns.get(name); return q ? *q : Quat(); }
const LegDef& legBy(const Skel& s, std::string_view id) {
  for (const LegDef& l : s.legs) if (l.id == id) return l;
  throw Refused("no leg by the name " + Str(id));
}

}  // namespace

// ---- where things are in a pose -----------------------------------------------------------------------------------------------------------------
double legOf(const Skel& s) {
  struct Length { double l; };
  return s.kept.get<Length>([&] {
    double all = 0;
    for (const LegDef& g : s.legs) all = all + s.where(g.bones[0]).y - s.where(g.toe).y;
    return Length{all / double(s.legs.size())};
  }).l;
}
BoneAt bone(const APose& p, std::string_view name) {
  const Skel& s = p.skel;
  List<int> line;
  const double L = legOf(s);
  for (int i = s.index[name]; i >= 0; i = s.parent[i]) line.insert(line.begin(), i);
  Quat q = about(Y, p.left).multiply(about(X, -p.up)).multiply(about(Z, p.roll)).multiply(turnOf(p, s.names[line[0]]));
  Vec3 at = s.at[line[0]].clone().add(Vec3(p.x * L, p.y * L, p.z * L));
  for (size_t k = 1; k < line.size(); k++) {
    at.add(s.at[line[k]].clone().sub(s.at[line[k - 1]]).applyQuaternion(q));
    q.multiply(turnOf(p, s.names[line[k]]));
  }
  return {at, q};
}
Vec3 point(const APose& p, std::string_view name, const Pt& at) {
  const BoneAt b = bone(p, name);
  return Vec3(at).sub(p.skel.where(name)).applyQuaternion(b.q).add(b.p);
}
void aim(APose& p, std::string_view name, double k, double left, double up, double tilt) {
  if (!p.skel.has(name)) return;
  const int i = p.skel.parent[p.skel.index[name]];
  const Quat q = bone(p, p.skel.names[i]).q.invert().multiply(about(Y, left)).multiply(about(X, -up)).multiply(about(Z, tilt));
  p.turns.set(name, turnOf(p, name).slerp(q, k));
}
void tilt(APose& p, double deg, std::string_view about) {
  const Vec3 a = bone(p, about).p;
  const double L = legOf(p.skel);
  p.up += deg;
  const Vec3 b = bone(p, about).p;
  p.y += (a.y - b.y) / L;
  p.z += (a.z - b.z) / L;
}
void put(APose& p, std::string_view id, const Vec3& at, double k) {
  const LegDef& l = legBy(p.skel, id);
  const Vec3& r = p.skel.where(l.toe);
  const double L = legOf(p.skel);
  LegPose& g = p.legs[id];
  g.ahead = lerp(g.ahead, (at.z - r.z) / L, k);
  g.up = lerp(g.up, (at.y - r.y) / L, k);
  g.out = lerp(g.out, ((at.x - r.x) * l.side) / L, k);
}
void arm(APose& p, std::string_view id, const ArmWay& o, std::string_view on) {
  const LegDef& l = legBy(p.skel, id);
  const double L = legOf(p.skel);
  const Vec3 r = p.skel.where(l.toe).clone().add(Vec3(o.out * l.side * L, o.up * L, o.ahead * L));
  put(p, id, point(p, on, r));
  LegPose& g = p.legs[id];
  g.flat = 0, g.curl = o.curl, g.splay = o.splay, g.flex = o.flex;
}
void settle(APose& p, double k, const List<Low>& pts, double over) {
  double low = INF;
  for (const Low& q : pts) low = min(low, point(p, q.bone, q.at).y);
  p.y += ((over * legOf(p.skel) - low) / legOf(p.skel)) * k;
}

namespace {

/** How far a leg of a skeleton is from its hip to the ball of its foot when it is all but straight. */
double span(const Skel& s, std::string_view id) {
  struct Spans { Named<double> of; };
  return s.kept.get<Spans>([&] {
    Spans m;
    for (const LegDef& l : s.legs) {
      const List<Vec3> j = mapped(listOf<Str>(l.bones, l.toe), [&](const Str& b) { return s.where(b); });
      double all = 0;
      for (size_t i = 1; i < j.size(); i++) all = all + j[i].distanceTo(j[i - 1]);
      m.of[l.id] = 0.985 * all;
    }
    return m;
  }).of.at(id);
}
/** Where the first joint of a leg is: the shoulder blade goes a little with the foot, as the solver has it. */
Vec3 root(const APose& p, const LegDef& l) {
  if (l.blade.empty()) return bone(p, l.bones[0]).p;
  const Skel& s = p.skel;
  const BoneAt b = bone(p, l.blade);
  const LegPose& g = p.legs.at(l.id);
  return s.where(l.bones[0]).clone().sub(s.where(l.blade)).applyAxisAngle(X, -clamp(g.ahead * 26 * (1 - g.free), -18, 18) * D).applyQuaternion(b.q).add(b.p);
}
/** Where the pose has the ball of a foot. */
Vec3 footOf(const APose& p, const LegDef& l) {
  const Vec3& r = p.skel.where(l.toe);
  const LegPose& g = p.legs.at(l.id);
  const double L = legOf(p.skel);
  return Vec3(r.x + g.out * l.side * L, r.y + g.up * L, r.z + g.ahead * L);
}

}  // namespace

void lean(APose& p, double most) {
  const Skel& s = p.skel;
  const double L = legOf(s), up = p.up, y = p.y, z = p.z;
  const auto lack = [&](double deg) {
    p.up = up, p.y = y, p.z = z;
    if (deg) tilt(p, -deg);
    double much = -INF;
    for (const LegDef& l : s.legs) if (l.kind == "fore") {
      const LegPose& g = p.legs[l.id];
      const Vec3 a = root(p, l), at = footOf(p, l);
      much = max(much, hypot(at.x - a.x, at.y - a.y, at.z - a.z) - span(s, l.id) - 3 * L * smoothstep(0.04, 0.16, g.up));
    }
    return much;
  };
  if (lack(0) > 0) {
    double a = 0, b = most;
    for (int i = 0; i < 9; i++) { const double c = (a + b) / 2; if (lack(c) > 0) a = c; else b = c; }
    lack(b);
  }
  within(p, "F");
}
void within(APose& p, std::string_view which) {
  const Skel& s = p.skel;
  const double L = legOf(s);
  for (const LegDef& l : s.legs) {
    const LegPose& g = p.legs[l.id];
    const double k = smoothstep(0, 0.05, g.up);
    if (!k || !(which == l.id || which == (l.kind == "fore" ? "F" : "H"))) continue;
    const Vec3& r = s.where(l.toe);
    const Vec3 a = root(p, l);
    Vec3 at = footOf(p, l);
    const double d = at.distanceTo(a), far = 0.96 * span(s, l.id), near = l.kind == "hind" ? 0.38 * (1 - g.lay) * far : 0, to = clamp(d, near, far);
    if (to != d) at.lerp(a, 1 - to / d), at.y = max(at.y, r.y + min(g.up, 0.17) * L), put(p, l.id, at, k);
  }
}
void reach(APose& p, std::string_view id, double near) {
  const Skel& s = p.skel;
  const LegDef& l = legBy(s, id);
  const Vec3 a = root(p, l);
  Vec3 at = footOf(p, l);
  const double d = at.distanceTo(a), to = clamp(d, near * span(s, id), 0.97 * span(s, id));
  if (to != d) put(p, id, at.lerp(a, 1 - to / max(1e-6, d)));
}
void roomFor(APose& p, std::string_view id, double near) {
  const Skel& s = p.skel;
  const LegDef& l = legBy(s, id);
  const Vec3 a = root(p, l), at = footOf(p, l);
  const double dy = at.y - a.y, to = sqrt(max(0.0, pow(near * span(s, id), 2) - dy * dy)), d = hypot(at.x - a.x, at.z - a.z);
  if (d < to) put(p, id, d > 1e-4 ? Vec3(a.x + ((at.x - a.x) * to) / d, at.y, a.z + ((at.z - a.z) * to) / d) : Vec3(a.x, at.y, a.z + to));
}
void stoop(APose& p, double high, double k) {
  const double up = p.up, wasY = p.y, wasZ = p.z;
  const auto y = [&](double deg) { p.up = up, p.y = wasY, p.z = wasZ; if (deg) tilt(p, -deg); return bone(p, "LeftUpperArm").p.y; };
  double a = -30, b = 100;
  for (int i = 0; i < 12; i++) { const double c = (a + b) / 2; if (y(c) > high) a = c; else b = c; }
  y(((a + b) / 2) * k);
}
void tailTo(APose& p, double y, double z, int n, double k, double left) {
  const Skel& s = p.skel;
  const List<Str>& t = s.roles.tail;
  const auto j = mapped(t, [&](const Str& b) { return s.where(b); });
  const auto len = filled(n, [&](int i) { return j[i + 1].distanceTo(j[i]); });
  const auto was = filled(n, [&](int i) { return atan2(j[i].y - j[i + 1].y, j[i].z - j[i + 1].z); });
  const Vec3 o = bone(p, t[0]).p;
  const double dy = o.y - y, dz = o.z - z, far = hypot(dy, dz);
  const auto line = [&](double bend) {
    V2 at{0, 0};
    for (int i = 0; i < n; i++) { const double q = bend * (0.5 - double(i) / (n - 1)); at = {at[0] + len[i] * sin(q), at[1] + len[i] * cos(q)}; }
    return at;
  };
  double a = 0, b = 3.6;
  for (int i = 0; i < 16; i++) { const double c = (a + b) / 2; const V2 uv = line(c); if (hypot(uv[0], uv[1]) > far) a = c; else b = c; }
  double bend = (a + b) / 2;
  const V2 q = line(bend);
  double turn = atan2(dy, dz) - atan2(q[0], q[1]);
  if (turn < bend / 2) {
    a = 0, b = 2.4;
    for (int i = 0; i < 14; i++) {
      const double c = (a + b) / 2;
      double down = 0;
      for (int e = 0; e < n; e++) down = down + len[e] * sin(c * (1 - double(e) / (n - 1)));
      if (down < dy) a = c; else b = c;
    }
    turn = (bend = (a + b) / 2) / 2;
  }
  for (int i = 0; i < int(t.size()); i++) aim(p, t[i], k, left, i < n ? (turn + bend * (0.5 - double(i) / (n - 1)) - was[i]) / D : 0);
}
void overGround(APose& p, const Fn<double(int i)>& r) {
  const Skel& s = p.skel;
  const List<Str>& t = s.roles.tail;
  for (int i = 0; i + 1 < int(t.size()); i++) {
    const Vec3 a = bone(p, t[i]).p;
    Vec3 d = bone(p, t[i + 1]).p.sub(a);
    const double l = d.length(), want = clamp((r(i + 1) - a.y) / l, -1, 0.9);
    if (d.y / l >= want) continue;
    const Vec3 to = Vec3(d.x, 0, d.z).normalize().multiplyScalar(sqrt(1 - want * want)).setY(want);
    const Quat up = bone(p, s.names[s.parent[s.index[t[i]]]]).q;
    p.turns.set(t[i], up.clone().invert().multiply(Quat().setFromUnitVectors(d.multiplyScalar(1 / l), to)).multiply(up).multiply(turnOf(p, t[i])));
  }
}
double pulse(double u, double at, double wide) { const double d = abs(u - at - round(u - at)); return d < wide ? 0.5 + 0.5 * cos((PI * d) / wide) : 0; }

// ---- how a leap goes ----------------------------------------------------------------------------------------------------------------------------
namespace {

/** How many real seconds one second of a clip that goes by its animal's size takes (`Animal.info` does the same). */
double pace(const ClipContext& a) { return clamp(pow(a.leg / 0.5, 0.25), 0.55, 1.5) / orElse(a.manner.tempo, 1.0); }
/** Between two moments, with the speed it has at each: [seconds, height, height a second]. */
double bend(double t, const V3& a, const V3& b) {
  const double h = b[0] - a[0], u = clamp((t - a[0]) / h, 0, 1), u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * h * a[2] + (-2 * u3 + 3 * u2) * b[1] + (u3 - u2) * h * b[2];
}

}  // namespace

double rise(const ClipContext& a, double seconds) { return (9.81 * pow(seconds * pace(a), 2)) / (8 * a.leg); }
double airOf(const ClipContext& a, double want, double whole) { return min(want, 1.75 / (rise(a, 1) * whole)); }
double riseOf(double time, double air) { return (9.81 * pow(time * air, 2)) / 8; }
double path(double t, const List<V3>& k) {
  if (t <= k[0][0]) return k[0][1];
  for (size_t i = 1; i < k.size(); i++) if (t <= k[i][0]) return bend(t, k[i - 1], k[i]);
  return k.back()[1];
}
LeapAt leap(double t, const ClipContext& a, const Leap& o) {
  const double T = o.on - o.off, h = rise(a, T), y0 = o.tall, y1 = o.land, v0 = (4 * h + y1 - y0) / T, v1 = (-4 * h + y1 - y0) / T, air = clamp((t - o.off) / T, 0, 1);
  const double y = t < o.low ? -o.crouch * smoothstep(0, o.low, t)
    : t < o.off ? bend(t, {o.low, -o.crouch, 0}, {o.off, y0, v0})
    : t < o.on ? y0 + (y1 - y0) * air + 4 * h * air * (1 - air)
    : t < o.sunk ? bend(t, {o.on, y1, v1}, {o.sunk, -o.sink, 0})
    : -o.sink * (1 - smoothstep(o.sunk, o.rest, t));
  return {y, air, t > o.off && t < o.on ? 1.0 : 0.0};
}
double hopping(double u, double down, double time) {
  const double h = riseOf(time, 1 - down), s = u / down, v = (u - down) / (1 - down);
  return u < down ? (-4 * h * down * sin(PI * s)) / ((1 - down) * PI) : 4 * h * v * (1 - v);
}
Step step(double u, double beat, double down) {
  const double x = u - beat, at = x - floor(x);
  if (at < down) return {1 - (2 * at) / down, at / down, -1};
  const double v = (at - down) / (1 - down), v2 = v * v, v3 = v2 * v, m = -min(3.6, (2 / down) * (1 - down));
  return {-(2 * v3 - 3 * v2 + 1) + (v3 - 2 * v2 + v) * m + (-2 * v3 + 3 * v2) + (v3 - v2) * m, -1, v};
}
void sole(APose& p, std::string_view id, const Step& s, const SoleWay& o) {
  LegPose& g = p.legs[id];
  g.ahead += s.way * o.half + o.mid;
  g.out += o.out;
  if (s.on >= 0) {
    g.lay = 1 - smoothstep(o.roll, 0.96, s.on) * (1 - o.keep);
    g.flat = 1;
    g.tip = 34 * smoothstep(0.7, 1, s.on);
    g.up += o.toes * smoothstep(0.7, 1, s.on);
  } else {
    const double v = s.air;
    g.up += o.lift * pow(sin(PI * pow(v, 0.85)), 1.2) + o.over * smoothstep(0, 0.12, v) * (1 - smoothstep(0.88, 1, v)) + o.toes * (1 - smoothstep(0, 0.25, v));
    const double back = o.trail * smoothstep(0, 0.22, v) * (1 - smoothstep(0.22, 0.58, v));
    g.ahead -= back;
    g.up += 0.45 * back;
    g.lay = max(o.keep, smoothstep(0.62, 0.98, v));
    g.flat = 1 - smoothstep(0, 0.2, v) * (1 - smoothstep(0.7, 0.98, v));
    g.tip = 34 * (1 - smoothstep(0, 0.25, v));
    g.flex = o.tuck * smoothstep(0.3, 0.6, v) * (1 - smoothstep(0.75, 1, v));
    g.curl = o.curl * sin(PI * pow(v, 0.6));
  }
}
void veer(APose& p, double deg) {
  const Skel& s = p.skel;
  const double L = legOf(s), c = cos(deg * D), n = sin(deg * D);
  const Vec3& o = s.at[0];
  p.left += deg;
  for (const LegDef& l : s.legs) {
    const Vec3& r = s.where(l.toe);
    const double x = r.x - o.x, z = r.z - o.z;
    LegPose& g = p.legs[l.id];
    g.out += ((x * c + z * n - x) * l.side) / L;
    g.ahead += (z * c - x * n - z) / L;
    g.toe += deg * l.side;
  }
}
void ear(APose& p, char side, const EarWay& o) {
  const int g = side == 'L' ? 1 : -1;
  const Str name = side == 'L' ? "Left" : "Right";
  const List<Str>& e = p.skel.roles.ears;
  // (an ear that hangs swings the other way for the same thing, and less: laid back, it flies behind the cheek)
  const double s = p.skel.j(name + e.back())[1] < p.skel.j(name + e[0])[1] ? -0.42 : 1;
  p.ears({.back = o.back * s, .out = o.out * abs(s), .turn = o.turn * abs(s)}, side);
  for (size_t i = 1; i < e.size(); i++) p.turn(name + e[i], (-o.bend * s) / (double(e.size()) - 1), 0, (-o.droop * g) / (double(e.size()) - 1));
}

// ---- form and paint -----------------------------------------------------------------------------------------------------------------------------
void cutAs(Flesh& f, const Str& name) { f.cutAs(name, "mouth"); }
double jag(const Spot& p, double gap, double seed) {
  const double v = p.along / gap + 1.6 * noise(p.x, p.y, p.z, gap * 1.7, seed) + p.side * 0.37, i = floor(v), f = v - i, big = 0.45 + 0.75 * hash(i * 7.3 + p.side * 3.1 + seed);
  return (f < 0.74 ? f / 0.74 : (1 - f) / 0.26) * big - 0.4;
}

void eyes(Kit& k, const WetEyes& o) {
  const Str &bone = o.bone.empty() ? k.skel.roles.eye : o.bone, &lid = o.lidBone.empty() ? k.skel.roles.lid : o.lidBone;
  k.eye({.at = o.at, .r = o.r, .dir = o.dir, .iris = o.iris, .pupil = o.pupil, .shape = o.shape, .lid = o.lid, .slant = o.slant, .rim = o.rim, .glint = 0, .bone = o.bone, .lidBone = o.lidBone});
  const double r = o.r * (1 + 0.12 * k.traits.toon), open = 62 - o.lid, slant = o.slant * D;
  k.sides([&](int s, const Str& side) {
    const Vec3 c(o.at[0] * s, o.at[1], o.at[2]), z = Vec3(o.dir[0] * s, o.dir[1], o.dir[2]).normalize(), x = Vec3(0, 1, 0).cross(z).normalize(), y = Vec3().crossVectors(z, x);
    const Skin head = k.on(bone == k.skel.roles.eye ? k.skel.roles.head : k.skel.names[k.skel.parent[k.skel.index[side + bone]]]);
    const auto on = [&](double a, double e, double R) { return Vec3(c.clone().addScaledVector(x, sin(a) * R).addScaledVector(z, cos(a) * cos(e) * R).addScaledVector(y, cos(a) * sin(e) * R)); };
    // the lower lid, a shallow cup the ball lies in
    k.coat("lid", [&](Sink& sink) {
      sheet(sink, 5, k.n(14), [&](double u, double v, Vec3& out) { out = on((u * 2 - 1) * 86 * D, -(o.low + 8 * cos((u * 2 - 1) * 1.5) + v * 82) * D, r * (v ? 1.055 : 0.98)); }, [&] { return head; }, [&](const Vec3& p) { return Vec3(p.clone().sub(c)); });
    }, {c.x + z.x * r * 0.5, c.y - r * 1.4, c.z + z.z * r * 0.5});
    if (o.lash) sweep(k.sink("lash"), filled(13, [&](int i) { const double u = ((i / 12.0) * 2 - 1) * 82 * D; return on(u, open * D + -sin(u) * tan(slant) * s, r * 1.1); }), [&](double f) { return Girth(r * o.lash * (0.3 + 0.7 * sin(PI * f))); }, k.on(side + lid), {.cols = 6, .caps = true});
    // (a big light above and a small one below it: a wet eye)
    const Skin ball = k.on(side + bone);
    for (const auto& [a, q, w] : {V3{0.62, 118, o.glint}, V3{0.6, -60, o.glint * 0.42}}) {
      const Vec3 d = z.clone().multiplyScalar(cos(a)).addScaledVector(x, sin(a) * cos(q * D)).addScaledVector(y, sin(a) * sin(q * D)).normalize(), gx = Vec3(0, 1, 0).cross(d).normalize(), gy = Vec3().crossVectors(d, gx);
      const double wide = w;
      sheet(k.sink("glint"), 3, 12, [&](double u, double v, Vec3& out) { const double b = u * TAU, e = wide * v; out.copy(c).addScaledVector(d, cos(e) * r * 1.04).addScaledVector(gx, sin(e) * cos(b) * r * 1.04).addScaledVector(gy, sin(e) * sin(b) * r * 1.04); }, [&] { return ball; }, d, true);
    }
  });
}
void whiskers(Kit& k, const Fn<V3(double x, double y, double z)>& h, double hs, const V3& root, const List<V3>& hairs, double back, double thick) {
  const Skin skin = k.on(k.skel.has("Nose") ? "Nose" : "Head");
  k.sides([&](int s) {
    for (const V3& hair : hairs) {
      const double dy = hair[0], up = hair[1], len = hair[2];
      const V3 a = h(root[0] * s, root[1] + dy, root[2] - abs(dy) * 0.4);
      const auto at = [&](double f) { return Vec3(a[0] + s * len * hs * f, a[1] + len * hs * (up * f + 0.07 * sin(PI * f) - 0.1 * f * f), a[2] - len * hs * back * f * f); };
      sweep(k.sink("whisker"), {at(0), at(0.25), at(0.5), at(0.75), at(1)}, [&](double f) { return Girth((thick - thick * 0.55 * f) * hs); }, skin, {.cols = 4});
    }
  });
}

// ---- cloth and such -----------------------------------------------------------------------------------------------------------------------------
List<Edges> shell(Kit& k, std::string_view channel, const Of<double(const Vec3& p, const Vec3& n)>& off, const Where& where) {
  const FleshMesh& m = *k.skinMesh;
  const int nv = int(m.pos.size() / 3);
  Sink& s = k.sink(channel);
  const auto at = [](const Floats& a, int i) { return Vec3(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]); };
  Floats f(nv);
  for (int i = 0; i < nv; i++) f[i] = float(either(where(at(m.pos, i), k.flesh.forms[m.form[i]]->part), 1e-7));
  std::unordered_map<int64_t, int> made;
  // (what is made here, by its place after the vertices that were there before)
  const int first = s.count();
  Edges out;
  // the edges of the cloth from vertex to vertex, in the order they were cut
  std::unordered_map<int, int> next;
  List<int> order;
  const auto add = [&](int i, double w, Skin& to) { for (int e = 0; e < 4; e++) { float& x = to[m.si[i * 4 + e]]; x = float(x + w * m.sw[i * 4 + e]); } };
  const auto put = [&](int a, int b) {
    const int64_t key = int64_t(min(a, b)) * nv + max(a, b);
    if (const auto had = made.find(key); had != made.end()) return had->second;
    const double t = a == b ? 0 : double(f[a]) / (double(f[a]) - f[b]);
    Vec3 p = at(m.pos, a).lerp(at(m.pos, b), t);
    const Vec3 n = at(m.nor, a).lerp(at(m.nor, b), t).normalize();
    Skin skin{};
    add(a, 1 - t, skin), add(b, t, skin);
    p.addScaledVector(n, off(p, n));
    const int i = s.vertex(p, n, (abs(n.x) > 0.55 ? p.y : p.x) * 5, p.z * 5, skin);
    made[key] = i;
    out.push_back({p, n, skin});
    return i;
  };
  for (size_t t = 0; t < m.idx.size(); t += 3) {
    const int v[] = {int(m.idx[t]), int(m.idx[t + 1]), int(m.idx[t + 2])};
    List<int> poly;
    int cut[] = {-1, -1};
    for (int e = 0; e < 3; e++) {
      const int a = v[e], b = v[(e + 1) % 3];
      if (f[a] > 0) poly.push_back(put(a, a));
      if ((f[a] > 0) != (f[b] > 0)) { const int c = f[a] > 0 ? put(a, b) : put(b, a); poly.push_back(c); cut[f[a] > 0 ? 0 : 1] = c; }
    }
    for (size_t e = 1; e + 1 < poly.size(); e++) s.idx.push_back(poly[0]), s.idx.push_back(poly[e]), s.idx.push_back(poly[e + 1]);
    if (cut[0] >= 0 && cut[1] >= 0) { if (!next.contains(cut[0])) order.push_back(cut[0]); next[cut[0]] = cut[1]; }
  }
  List<Edges> lines;
  for (const int from : order) {
    if (!next.contains(from)) continue;
    Edges line;
    for (auto to = next.find(from); to != next.end();) { line.push_back(out[to->first - first]); const int n = to->second; next.erase(to); to = next.find(n); }
    if (line.size() > 8) lines.push_back(std::move(line));
  }
  tuck(k, where);
  return lines;
}
void tuck(Kit& k, const Where& where) {
  if (!k.fur) return;
  for (const Kit::Tag& t : k.tags) {
    Sink* s = t.on == "lock" && t.at ? Kit::drawnIn(*k.fur, t.sink) : nullptr;
    if (!s) continue;
    const Prim* form = k.flesh.weigh(t.at.x, t.at.y, t.at.z).form;
    if (where(t.at, form ? std::string_view(form->part) : std::string_view()) <= 0) continue;
    const Vec3 q = k.flesh.onto(t.at).p.lerp(Vec3(0, t.at.y, t.at.z), 0.12);
    for (int i = t.from; i < t.to; i++) s->pos[i * 3] = q.x, s->pos[i * 3 + 1] = q.y, s->pos[i * 3 + 2] = q.z;
  }
}
void hem(Kit& k, std::string_view channel, const Edges& line, const Two& r, double lift) {
  const int n = int(line.size()), w = int(max(2.0, round(n / 40.0))), step = int(max(1.0, floor(n / 56.0)));
  const auto mean = [&](int i, Vec3 Edge::* c) { Vec3 m; for (int d = -w; d <= w; d++) m.add(line[(i + d + n) % n].*c); return Vec3(m.multiplyScalar(1.0 / (2 * w + 1))); };
  Edges pick;
  for (int i = 0; i < n; i++) if (i % step == 0 && n - i >= step) {
    const Vec3 out = mean(i, &Edge::n).normalize();
    pick.push_back({mean(i, &Edge::p).addScaledVector(out, lift), out, line[i].skin});
  }
  tape(k, channel, pick, r[1], r[0], true);
}
void tape(Kit& k, std::string_view channel, const Edges& line, const Of<double(double f)>& wide, double thick, bool closed) {
  constexpr V2 prof[] = {{-1, -0.5}, {-1, 0.5}, {-0.75, 1}, {0, 1.1}, {0.75, 1}, {1, 0.5}, {1, -0.5}};
  const int n = int(line.size()), R = int(std::size(prof));
  // (rows run along it, so that it closes on itself without a seam)
  Floats P(n * R * 3), H(P.size());
  for (int i = 0; i < n; i++) {
    const Edge& e = line[i];
    const Vec3 t = line[closed ? (i + 1) % n : min(n - 1, i + 1)].p.clone().sub(line[closed ? (i + n - 1) % n : max(0, i - 1)].p).normalize(), x = Vec3().crossVectors(t, e.n).normalize();
    const double w = wide(double(i) / max(1, n - 1));
    for (int j = 0; j < R; j++) {
      const auto [a, h] = prof[j];
      const Vec3 q = e.p.clone().addScaledVector(x, a * w).addScaledVector(e.n, h * thick);
      const int m = (j * n + i) * 3;
      for (int c = 0; c < 3; c++) P[m + c] = float(q[c]), H[m + c] = float(x[c] * a + e.n[c] * (0.4 + h));
    }
  }
  addGrid(k.sink(channel), R, n, P, [&](int, int i) -> const Skin& { return line[i].skin; }, {.closed = closed, .hint = &H});
}
Edges along(Kit& k, const Pts& pts, double off, int n, bool trunk) {
  const Curve c = curve(pts);
  if (!n) n = int(pts.size()) * 5;
  return filled(n + 1, [&](int i) {
    const Onto q = k.flesh.onto(c(double(i) / n), trunk);
    const Vec3 p = q.p.clone().addScaledVector(q.n, off);
    return Edge{p, q.n, trunk ? k.trunkAt(p) : k.skinAt(p)};
  });
}
Patch::Patch(Kit& k, const Pt& middle, const PatchOptions& o) : k(&k), o(o) {
  const Onto c = k.flesh.onto(middle);
  at = c.p, out = c.n, y = o.up;
  const double off = -y.dot(out);
  y.addScaledVector(out, off).normalize();
  x.crossVectors(y, out);
}
Edge Patch::operator()(double u, double v, double lift) const {
  const Onto q = k->flesh.onto(at.clone().addScaledVector(x, u * o.r[0]).addScaledVector(y, v * o.r[1]));
  const Vec3 n = q.n.clone().lerp(out, 0.5).normalize(), p = q.p.clone().addScaledVector(n, o.off + o.thick + lift + o.bulge * max(0.0, 1 - u * u - v * v));
  return {p, n, o.skin ? *o.skin : k->skinAt(p)};
}
Patch patch(Kit& k, std::string_view channel, const Pt& at, const PatchOptions& o) {
  const Patch place(k, at, o);
  const int cols = k.n(24);
  const auto shape = [&](double a) { return o.shape ? o.shape(a) : 1; };
  sheet(k.sink(channel), 5, cols, [&](double u, double v, Vec3& out) { const double a = u * TAU, f = shape(a) * max(0.01, v); out = place(cos(a) * f, sin(a) * f).p; }, [&](const Vec3& p) { return o.skin ? *o.skin : k.skinAt(p); }, place.normal(), true);
  tape(k, o.hem.empty() ? channel : std::string_view(o.hem), filled(cols, [&](int i) { const double a = (double(i) / cols) * TAU; return place(cos(a) * shape(a), sin(a) * shape(a), -o.thick * 0.6); }), orElse(o.edge, o.thick), o.thick, true);
  return place;
}
void stitches(Kit& k, std::string_view channel, const Edges& line, double r, int every) {
  for (size_t i = 0; i + 1 < line.size(); i += every) { const Edge &a = line[i], &b = line[i + 1]; k.cord(channel, {a.p, a.p.clone().lerp(b.p, 0.4).addScaledVector(a.n, r * 0.5), a.p.clone().lerp(b.p, 0.8)}, r, a.skin, {.cols = 4}); }
}
void button(Kit& k, std::string_view channel, const Edge& e, double r, std::string_view dark) {
  const Vec3 x = Vec3(0, 1, 0).addScaledVector(e.n, -e.n.y).normalize(), y = Vec3().crossVectors(e.n, x);
  const auto at = [&](double a, double R, double l) { return Vec3(e.p.clone().addScaledVector(x, cos(a) * R).addScaledVector(y, sin(a) * R).addScaledVector(e.n, l)); };
  const auto skin = [&] { return e.skin; };
  sheet(k.sink(channel), 4, 14, [&](double u, double v, Vec3& out) {
    constexpr V2 rim[] = {{0.01, 0.2}, {0.68, 0.2}, {0.8, 0.42}, {1, 0.34}, {1, -0.2}};
    const V2& q = rim[int(round(v * 4))];
    out = at(u * TAU, q[0] * r, q[1] * r);
  }, skin, e.n, true);
  if (!dark.empty()) for (double a : {0.0, PI}) sheet(k.sink(dark), 1, 6, [&](double u, double v, Vec3& out) { out = at(a, r * 0.28, r * 0.24).addScaledVector(x, cos(u * TAU) * v * r * 0.13).addScaledVector(y, sin(u * TAU) * v * r * 0.13); }, skin, e.n, true);
}
void bow(Kit& k, std::string_view channel, const Vec3& at, const Vec3& n, double size, const Skin& skin, const BowOptions& o) {
  const Vec3 y = o.up.clone().addScaledVector(n, -o.up.dot(n)).normalize(), x = Vec3().crossVectors(y, n);
  const double ends = o.ends;
  const auto on = [&] { return skin; };
  for (int s : {1, -1}) {
    for (int face : {1, -1}) sheet(k.sink(channel), 9, 9, [&](double u, double v, Vec3& out) {
      const double a = u * 2 - 1, w = 0.17 + 0.42 * pow(v, 0.75) - 0.12 * pow(v, 6), deep = sin(PI * min(1.0, v * 0.95 + 0.05)) * 0.19 * (1 - 0.75 * a * a) + (v < 0.98 ? 0.03 : 0);
      out.copy(at).addScaledVector(x, s * size * (0.04 + v * (1 - 0.08 * a * a))).addScaledVector(y, size * (a * w + 0.1 * v)).addScaledVector(n, size * (0.1 + face * deep + 0.045 * cos(a * 7) * v * (1.4 - v)));
    }, on, n.clone().multiplyScalar(face));
    // (an end hangs, waves once and is cut to a notch)
    if (ends) for (int face : {1, -1}) sheet(k.sink(channel), 7, 4, [&](double u, double v, Vec3& out) {
      const double a = u * 2 - 1, l = v * ends - (v == 1 ? 0.16 * (1 - abs(a)) : 0);
      out.copy(at).addScaledVector(x, size * (s * (0.06 + 0.42 * l) + a * (0.09 + 0.09 * v))).addScaledVector(y, -size * l).addScaledVector(n, size * (0.07 + 0.06 * sin(l * 6) + face * 0.012));
    }, on, n.clone().multiplyScalar(face));
  }
  k.bead(channel, at.clone().addScaledVector(n, size * 0.13), {size * 0.19, size * 0.2, size * 0.17}, skin, {.rows = 7, .cols = 10});
}
void turned(Kit& k, std::string_view channel, List<V2> prof, const Mat4& m, const Skin& skin, int cols, const Fn<void(Vec3& p, double a, int i)>& warp) {
  // (its outside is where the line goes up: one drawn from the top down is turned round)
  double up = 0;
  for (size_t i = 1; i < prof.size(); i++) up = up + (prof[i][0] + prof[i - 1][0]) * (prof[i][1] - prof[i - 1][1]);
  if (up < -1e-5) std::reverse(prof.begin(), prof.end());
  lathe(k.sink(channel), prof, m, skin, {.cols = k.n(cols), .warp = warp});
}

}  // namespace fx::animals::hoppers
