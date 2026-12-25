#include "flippers.h"

#include "../core/builder.h"
#include "../core/math.h"

namespace fx::animals::flippers {

namespace {
constexpr Vec3 X{1, 0, 0}, Y{0, 1, 0}, Z{0, 0, 1};
}  // namespace

OwnClips none(const List<Str>& names) {
  OwnClips all;
  for (const Str& n : names) all[n] = std::nullopt;
  return all;
}

// ---- limbs ---------------------------------------------------------------------------------------------------------------------------------------
const List<Str>& FORE() { static const List<Str> n{"Fin", "UpperArm", "Forearm", "Hand", "Palm", "Tips"}; return n; }
const List<Str>& HIND() { static const List<Str> n{"Stern", "Thigh", "Shin", "Foot", "Sole", "Toes"}; return n; }
const Str& CROOK(std::string_view which) { static const Str F = "Elbow", H = "Knee"; return which == "F" ? F : H; }

namespace {
/** What the clips have to know of a pair of limbs: the way its arm, its blade and the upper side of that go at rest, and the last piece of the blade. */
struct Way { Vec3 arm, blade, top, end; };
struct Ways {
  Opt<Way> F, H;
  const Way* of(std::string_view which) const { const auto& w = which == "F" ? F : H; return w ? &*w : nullptr; }
};
struct Hulls { List<Ring> rings; };
const Way* wayOf(const Skel& s, std::string_view which) { const Ways* w = s.kept.find<Ways>(); return w ? w->of(which) : nullptr; }

/** The turn that brings +Z to `z` and +Y to `y`. */
Quat basis(const Vec3& z, const Vec3& y) {
  const Vec3 x = Vec3().crossVectors(y, z);
  Quat q;
  const double w = 1 + x.x + y.y + z.z;
  if (w > 1e-4) return q.set(y.z - z.y, z.x - x.z, x.y - y.x, w).normalize();
  if (x.x > y.y && x.x > z.z) return q.set(1 + x.x - y.y - z.z, x.y + y.x, z.x + x.z, y.z - z.y).normalize();
  if (y.y > z.z) return q.set(x.y + y.x, 1 + y.y - x.x - z.z, y.z + z.y, z.x - x.z).normalize();
  return q.set(z.x + x.z, y.z + z.y, 1 + z.z - x.x - y.y, x.y - y.x).normalize();
}
void lay(APose& p, const Str& bone, const Quat& q, double k) {
  if (!p.skel.has(bone)) return;
  const Quat e = Quat().slerp(q, k);
  if (Quat* at = p.turns.get(bone)) at->multiply(e);
  else p.turns.set(bone, e);
}
/** `t` made square to `b`, and as long as 1; straight ahead where it lay along it. */
void squared(Vec3& t, const Vec3& b) {
  const double along = -t.dot(b);
  t.addScaledVector(b, along);
  if (t.lengthSq() < 1e-4) t.set(0, 0, 1).addScaledVector(b, -b.z);
  t.normalize();
}
Str named(std::string_view a, std::string_view b) { Str s(a); s += b; return s; }
}  // namespace

void limb(Skel& s, std::string_view which, const Str& parent, const LimbJoints& j, bool stands) {
  const List<Str>& n = which == "F" ? FORE() : HIND();
  s.pair(n[0], parent, j.root).pair(n[1], n[0], j.root);
  if (j.crook) s.pair(CROOK(which), n[1], j.elbow);
  s.pair(n[2], j.crook ? CROOK(which) : n[1], j.elbow).pair(n[3], n[2], j.wrist).pair(n[4], n[3], j.palm).pair(n[5], n[4], j.tips);
  if (stands) for (int sg : {1, -1}) {
    const Str side = sg > 0 ? "Left" : "Right";
    s.legs.push_back({.id = named(which, sg > 0 ? "L" : "R"), .side = sg, .kind = which == "F" ? "fore" : "hind", .bones = {side + n[1], side + n[2]}, .toe = side + n[3]});
  }
  const Vec3 blade = v3(j.end).sub(v3(j.palm)).normalize();
  Vec3 top = j.top ? v3(j.top) : Vec3(0, 1, 0);
  const double along = -top.dot(blade);
  top.addScaledVector(blade, along).normalize();
  Ways& w = s.kept.get<Ways>([] { return Ways(); });
  (which == "F" ? w.F : w.H) = Way{v3(j.wrist).sub(v3(j.root)).normalize(), blade, top, v3(j.end).sub(v3(j.tips))};
}

void aim(APose& p, std::string_view which, std::string_view side, const Aim& o, double k) {
  if (side.empty()) return aim(p, which, "L", o, k), aim(p, which, "R", o, k);
  const Way* r = wayOf(p.skel, which);
  if (!r || k <= 0) return;
  const int g = side == "L" ? 1 : -1;
  const List<Str>& n = which == "F" ? FORE() : HIND();
  const Str S = g > 0 ? "Left" : "Right";
  const auto m = [&](const Vec3& v) { return Vec3(v.x * g, v.y, v.z); };
  double tilt = 0;
  if (o.flat) {
    const Rest& rest = restLine(p.skel);
    tilt = (which == "F" ? -(rest.front.empty() ? 0 : rest.front[0]) : rest.back.empty() ? 0 : rest.back.back()) * DEG;
  }
  const auto to = [&](const Pt& v) { return Vec3(Vec3(v[0] * g, v[1], v[2]).normalize().applyAxisAngle(X, tilt)); };
  const Vec3 a0 = m(r->arm), a1 = o.arm ? to(o.arm) : a0, b0 = m(r->blade), t0 = m(r->top), b1 = o.blade ? to(o.blade) : a1;
  Vec3 t1 = o.face ? to(o.face) : t0;
  squared(t1, b1);
  const Quat fin = Quat().setFromUnitVectors(a0, a1);
  Quat bent = fin.clone().multiply(Quat().setFromAxisAngle(X, -o.elbow * DEG));
  lay(p, S + n[0], fin, k);
  if (LegPose* l = p.legs.find(named(which, side))) l->free = max(l->free, k), l->joints = {0, o.elbow, 0};
  else if (o.elbow) p.turn(S + n[2], -o.elbow * k);
  lay(p, S + n[4], bent.invert().multiply(basis(b1, t1)).multiply(basis(b0, t0).invert()), k);
  if (o.curl) curl(p, which, side, o.curl * k);
}

void fold(APose& p, std::string_view which, std::string_view side, const Fold& o, double k) {
  if (side.empty()) return fold(p, which, "L", o, k), fold(p, which, "R", o, k);
  const Skel& s = p.skel;
  const Way* r = wayOf(s, which);
  const int g = side == "L" ? 1 : -1;
  const List<Str>& n = which == "F" ? FORE() : HIND();
  const Str S = g > 0 ? "Left" : "Right";
  if (!r || k <= 0 || !s.has(S + CROOK(which))) return;
  const auto at = [&](const Str& b) -> const Vec3& { return s.where(S + b); };
  const auto m = [&](const Vec3& v) { return Vec3(Vec3(v.x * g, v.y, v.z).normalize()); };
  const auto to = [&](const Pt& v) { return m(v3(v)); };
  const Quat fin = Quat().setFromUnitVectors(at(n[2]).clone().sub(at(n[1])).normalize(), to(o.upper));
  const Quat crook = Quat().setFromUnitVectors(at(n[3]).clone().sub(at(n[2])).normalize(), to(o.lower).applyQuaternion(fin.clone().invert()));
  lay(p, S + n[0], fin, k);
  lay(p, S + CROOK(which), crook, k);
  if (LegPose* l = p.legs.find(named(which, side))) l->free = max(l->free, k), l->joints = {0, 0, 0};
  const Vec3 b1 = to(o.blade ? o.blade : Pt(o.lower));
  Vec3 t1 = to(o.face ? o.face : Pt(0, 1, 0));
  squared(t1, b1);
  lay(p, S + n[4], fin.clone().multiply(crook).invert().multiply(basis(b1, t1)).multiply(basis(m(r->blade), m(r->top)).invert()), k);
}

void curl(APose& p, std::string_view which, std::string_view side, double deg) {
  if (side.empty()) return curl(p, which, "L", deg), curl(p, which, "R", deg);
  const Way* r = wayOf(p.skel, which);
  const int g = side == "L" ? 1 : -1;
  if (!r || !deg) return;
  const Vec3 across = Vec3().crossVectors(r->blade, r->top);
  // (a turn is the other way round in the mirror)
  lay(p, named(g > 0 ? "Left" : "Right", which == "F" ? "Tips" : "Toes"), Quat().setFromAxisAngle(Vec3(across.x, across.y * g, across.z * g).normalize(), deg * DEG), 1);
}

// ---- the line of the body --------------------------------------------------------------------------------------------------------------------------
const Rest& restLine(const Skel& s) {
  return s.kept.get<Rest>([&] {
    const auto rise = [&](const Str& a, const Str& b, int ahead) { const Vec3 &p = s.where(a), &q = s.where(b); return atan2(q.y - p.y, (q.z - p.z) * ahead) / DEG; };
    const auto F = listOf<Str>(s.roles.front, s.roles.neck, s.roles.head);
    List<Str> B = s.roles.back;
    if (!s.roles.tail.empty()) B.push_back(s.roles.tail[0]);
    Rest r{.body = rise(s.names[0], F[0], 1)};
    for (size_t i = 0; i + 1 < F.size(); i++) r.front.push_back(rise(F[i], F[i + 1], 1));
    for (size_t i = 0; i + 1 < B.size(); i++) r.back.push_back(rise(B[i], B[i + 1], -1));
    return r;
  });
}

void line(APose& p, const Line& o, double k) {
  const Skel& s = p.skel;
  const Rest& r = restLine(s);
  const List<Str> &front = s.roles.front, &neck = s.roles.neck, &back = s.roles.back;
  const double c0 = o.body ? -(*o.body - r.body) * k : 0;
  p.up -= c0;
  double c = c0;
  const List<double>& nk = o.neck.at;
  const auto neckAt = [&](int i) -> Opt<double> {
    if (nk.empty()) return std::nullopt;
    if (nk.size() == 1) return nk[0];
    const double at = (double(i) / max(1, int(neck.size()) - 1)) * (nk.size() - 1.0);
    const int a = int(floor(at));
    return lerp(nk[a], nk[min(int(nk.size()) - 1, a + 1)], mod(at, 1));
  };
  const int F = int(front.size());
  for (int i = 0; i < F + int(neck.size()); i++) {
    const Opt<double> to = i < F ? o.chest : neckAt(i - F);
    if (!to) continue;
    const double d = -(*to - r.front[i]) * k;
    p.turn(i < F ? front[i] : neck[i - F], d - c);
    c = d;
  }
  if (o.head) p.turn(s.roles.head, -*o.head * k - c);
  c = c0;
  const Opt<double> behind[] = {o.loin, o.rump, o.hips};
  for (int i = 0; i < int(back.size()); i++) {
    const Opt<double>& to = behind[min(2, i)];
    if (!to) continue;
    const double d = (*to - r.back[i]) * k;
    p.turn(back[i], d - c);
    c = d;
  }
}

void over(APose& p, double deg) {
  p.turn(p.skel.names[0], -p.up);
  p.up = 0;
  p.roll += deg;
}

void ripple(APose& p, const Fn<double(double at)>& fn) {
  const List<Str> &front = p.skel.roles.front, &back = p.skel.roles.back;
  const int B = int(back.size());
  const double n = either(B + double(front.size()) - 1, 1), root = fn((B - 0.5) / n);
  const auto v = [&](int j) { return fn(j / n) - root; };
  p.up += root;
  // (what turns a piece turns all that hangs on it, so each takes only what it is more than the last)
  for (int i = 0; i < B; i++) p.turn(back[i], -(v(B - 1 - i) - (i ? v(B - i) : 0)));
  for (int i = 0; i < int(front.size()); i++) p.turn(front[i], -(v(B + i) - (i ? v(B + i - 1) : 0)));
}

Quat turned(const APose& p, std::string_view bone) {
  const Skel& s = p.skel;
  List<int> chain;
  for (int i = s.index[bone]; i > 0; i = s.parent[i]) chain.push_back(i);
  Quat q = Quat().setFromAxisAngle(Y, p.left * DEG).multiply(Quat().setFromAxisAngle(X, -p.up * DEG)).multiply(Quat().setFromAxisAngle(Z, p.roll * DEG));
  if (const Quat* own = p.turns.get(s.names[0])) q.multiply(*own);
  for (int i = int(chain.size()) - 1; i >= 0; i--) if (const Quat* t = p.turns.get(s.names[chain[i]])) q.multiply(*t);
  return q;
}

Vec3 placed(const APose& p, std::string_view bone) {
  const Skel& s = p.skel;
  const int i = s.index[bone], up = s.parent[i];
  if (up < 0) return Vec3();
  return s.at[i].clone().sub(s.at[up]).applyQuaternion(turned(p, s.names[up])).add(placed(p, s.names[up]));
}

void gaze(APose& p, const Turn& o, double k) {
  const Skel& s = p.skel;
  const Str& head = s.roles.head;
  const Quat want = turned(p, s.names[s.parent[s.index[head]]]).invert().multiply(Quat().setFromAxisAngle(Y, o.left * DEG)).multiply(Quat().setFromAxisAngle(X, -o.up * DEG)).multiply(Quat().setFromAxisAngle(Z, -o.tilt * DEG));
  const Quat* was = p.turns.get(head);
  const Quat now = was ? *was : Quat();
  p.turns.set(head, now.clone().slerp(want, k));
}

void put(APose& p, const ClipContext& a, std::string_view id, const Put& o, double k) {
  const double u = k / a.L;
  p.shift(id, {.out = o.out * u, .up = o.up * u, .ahead = o.ahead * u, .tip = o.tip * k, .toe = o.toe * k});
}

void breath(APose& p, double at, double much) {
  const Roles& r = p.skel.roles;
  const double s = wave(at) * much;
  if (!r.front.empty()) p.turn(r.front[0], -1.6 * s);
  if (!r.back.empty()) p.turn(r.back[0], 1.2 * s);
  if (!r.neck.empty()) p.turn(r.neck[0], 1.2 * s);
}

// ---- the ground -------------------------------------------------------------------------------------------------------------------------------------
void hull(Skel& s, List<Ring> rings) { s.kept.set<Hulls>({std::move(rings)}); }

namespace {
/** How far under its middle a ring goes, turned so. */
double under(const V3& r, const Quat& q) {
  const Vec3 d = Vec3(0, -1, 0).applyQuaternion(q.clone().invert());
  return hypot(r[0] * d.x, (d.y < 0 ? r[2] : r[1]) * d.y);
}
}  // namespace

double rootOver(const APose& p, const ClipContext& a) {
  const Skel& s = p.skel;
  const double y = s.at[0].y + p.y * a.L;
  const Hulls* h = s.kept.find<Hulls>();
  if (!h || p.lie <= 0) return y;
  double low = INF;
  for (const Ring& g : h->rings) {
    const Quat q = turned(p, g.bone);
    const Vec3 c = v3(g.at).sub(s.where(g.bone)).applyQuaternion(q).add(placed(p, g.bone));
    const double d = !g.and_.empty() ? (under(g.r, q) + under(g.r, turned(p, g.and_))) / 2 : under(g.r, q);
    low = min(low, c.y - d);
  }
  return lerp(y, -low - p.sink * a.L, min(1.0, p.lie));
}

void settle(APose& p, const ClipContext& a, double thick, double wide) {
  const bool wet = p.through;
  const Skel& s = p.skel;
  const Vec3 root(s.at[0].x + p.x * a.L, rootOver(p, a), s.at[0].z + p.z * a.L);
  const auto at = [&](const Str& b) -> const Vec3& { return s.where(b); };
  for (const Str w : {"F", "H"}) for (int g : {1, -1}) {
    const List<Str>& n = w == "F" ? FORE() : HIND();
    const Str side = g > 0 ? "Left" : "Right";
    if (!s.has(side + n[0])) continue;
    const auto leg = std::find_if(s.legs.begin(), s.legs.end(), [&](const LegDef& x) { return x.id == w + side[0]; });
    LegPose* l = leg == s.legs.end() ? nullptr : p.legs.find(leg->id);
    if (wet && (!l || l->free >= 1)) continue;
    const double free = l ? min(1.0, l->free) : 1;
    const auto b = mapped(n, [&](const Str& x) { return side + x; });
    const Vec3 hip = placed(p, b[1]).add(root);
    Vec3 wrist;
    Quat hand;
    if (l && free > 0) {
      Vec3 e = at(b[2]).clone().sub(at(b[1]));
      const Quat q = turned(p, b[0]);
      const double low = at(b[3]).y * 0.8;
      hand.copy(q);
      if (const Quat* crook = p.turns.get(side + CROOK(w))) hand.multiply(*crook);
      hand.multiply(Quat().setFromAxisAngle(X, -(l->joints.size() > 1 ? l->joints[1] : 0) * DEG));
      e.applyQuaternion(q).add(at(b[3]).clone().sub(at(b[2])).applyQuaternion(hand));
      wrist.copy(e).add(hip);
      // (as the solver does it: all of it turned up at the shoulder)
      if (wrist.y < low && !wet) {
        const double far = e.length(), up = min(0.9, (low - hip.y) / far);
        const Vec3 to = Vec3(e.x, 0, e.z).normalize().multiplyScalar(sqrt(1 - up * up)).setY(up);
        hand.premultiply(Quat().setFromUnitVectors(e.multiplyScalar(1 / far), to));
        wrist.copy(to).multiplyScalar(far).add(hip);
      }
    } else if (!l) wrist.copy(placed(p, b[3])).add(root), hand.copy(turned(p, b[3]));
    if (l && free < 1) {
      LegPose& f = *l;
      f.flat = 1;
      const double up = at(b[2]).distanceTo(at(b[1])), low = at(b[3]).distanceTo(at(b[2]));
      const Vec3& ball = at(b[3]);
      Vec3 to(ball.x + f.out * g * a.L, ball.y + f.up * a.L, ball.z + f.ahead * a.L), d = to.clone().sub(hip);
      const double far = 0.985 * (up + low), near = abs(up - low) + 0.22 * min(up, low);
      if (d.length() > far || d.length() < near) {
        const double r = d.length() > far ? far : near, y = max(-r * 0.995, min(r * 0.995, d.y)), flat = either(hypot(d.x, d.z), 1e-6), k = sqrt(r * r - y * y) / flat;
        if (flat < 1e-5) d.x = g * 1e-5;
        d.set(d.x * k, y, d.z * k);
        to.copy(hip).add(d);
        f.out = ((to.x - ball.x) * g) / a.L;
        f.up = (to.y - ball.y) / a.L;
        f.ahead = (to.z - ball.z) / a.L;
      }
      const Quat stand = Quat().setFromAxisAngle(Y, f.toe * g * DEG).multiply(Quat().setFromAxisAngle(X, f.tip * DEG));
      if (free > 0) {
        const Vec3 loose = wrist;
        const Quat held = hand;
        wrist.lerpVectors(to, loose, free), hand.slerpQuaternions(stand, held, free);
      } else wrist.copy(to), hand.copy(stand);
    }
    if (!wet) {
      const auto own = [&](const Str& bone) { const Quat* t = p.turns.get(bone); return t ? *t : Quat(); };
      const Quat palm = own(b[4]), tips = own(b[5]);
      const Vec3 from = at(b[4]).clone().sub(at(b[3])).applyQuaternion(hand).add(wrist);
      const Quat q = hand.clone().multiply(palm);
      const Vec3 mid = at(b[5]).clone().sub(at(b[4])).applyQuaternion(q);
      const Way& T = *wayOf(s, w);
      Vec3 blade = T.end;
      blade.x *= g;
      blade.applyQuaternion(q.clone().multiply(tips)).add(mid);
      // (the lower of its end and its middle counts, by how steeply each goes down)
      // (a hand on its way off the ground is lifted; how the solver gets it there is only guessed)
      Vec3 edge = Vec3().crossVectors(T.blade, T.top);
      edge.set(edge.x, edge.y * g, edge.z * g).applyQuaternion(q);
      const double deep = thick + wide * abs(edge.y) + 0.2 * free * (1 - free);
      const auto need = [&](const Vec3& v) { return asin(max(-1.0, min(0.95, (deep - from.y) / v.length()))) - asin(max(-1.0, min(1.0, v.y / v.length()))); };
      const double more = max(need(blade), need(mid));
      if (more > 0) {
        Vec3 axis(-blade.z, 0, blade.x);
        if (axis.lengthSq() < 1e-8) axis.set(1, 0, 0);
        p.turns.set(b[4], hand.clone().invert().multiply(Quat().setFromAxisAngle(axis.normalize(), more)).multiply(q));
      }
    }
  }
}

// ---- blades of flesh --------------------------------------------------------------------------------------------------------------------------------
void web(Flesh& f, const Web& o) {
  const auto at = [&](const V3& e, double v) { return V3{lerp(o.root[0], e[0], v), lerp(o.root[1], e[1], v), lerp(o.root[2], e[2], v)}; };
  const int n = int(o.ends.size());
  const double k = o.k, v0 = o.from;
  for (int i = 0; i < n; i++) {
    const V3& e = o.ends[i];
    f.tube({.part = o.part, .bones = o.bones, .keys = {{at(e, v0), o.r(i) * 1.15}, {at(e, 0.6), o.r(i)}, {e, o.r(i) * 0.72}}, .k = k});
  }
  for (int i = 0; i + 1 < n; i++) {
    const V3 &a = o.ends[i], &b = o.ends[i + 1], mid{(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2}, side{b[0] - a[0], b[1] - a[1], b[2] - a[2]};
    const double w = hypot(side[0], side[1], side[2]) / 2, end = 1 - o.notch;
    f.tube({.part = o.part, .bones = o.bones, .keys = {{at(mid, v0), {max(o.thick, w * v0 * 1.4), o.thick}}, {at(mid, end), {max(o.thick, w * end), o.thick}}}, .k = k * 0.6, .side = side, .cap = 0.6});
  }
}

void oar(Flesh& f, const Oar& o) {
  const double last = double(o.at.size()) - 1;
  const Vec3 l = v3(o.lead).normalize();
  f.tube({.part = o.part, .bones = o.bones, .keys = mapped(o.at, [&](const OarAt& e, int i) { return TubeKey{e.p, {e.w, o.thick * (1 - 0.35 * (i / last))}}; }), .k = o.k, .side = o.lead, .cap = 0.8});
  f.tube({.part = o.part, .bones = o.bones, .keys = mapped(o.at, [&](const OarAt& e, int i) {
    const double r = o.edge * (1 - 0.45 * (i / last)), d = max(0.0, e.w - r * 0.9);
    return TubeKey{{e.p[0] + l.x * d, e.p[1] + l.y * d, e.p[2] + l.z * d}, r};
  }), .k = 0.012});
}

// ---- things of rubber -------------------------------------------------------------------------------------------------------------------------------
namespace {
/** The points and the ways out of them of a grid that is filled point by point. */
struct Points {
  Floats P, H;
  explicit Points(int n) : P(n * 3), H(n * 3) {}
  void put(int i, const Vec3& p, const Vec3& out) { p.toArray(P, i * 3), out.toArray(H, i * 3); }
};
}  // namespace

void gores(Kit& k, const List<Str>& channels, const Vec3& c, double r, const Vec3& y, const Skin& skin) {
  const int n = int(channels.size()), rows = 12, cols = int(max(3.0, round(double(k.n(24)) / n)));
  const Vec3 x = Vec3().crossVectors(y, abs(y.z) < 0.9 ? Z : X).normalize(), z = Vec3().crossVectors(x, y);
  for (int g = 0; g < n; g++) {
    Points at((rows + 1) * (cols + 1));
    for (int i = 0; i <= rows; i++) for (int j = 0; j <= cols; j++) {
      // (each a little fuller than the ball: the seams lie in a groove)
      const double a = lerp(0.04, 0.96, double(i) / rows) * PI, f = double(j) / cols, b = ((g + f) / n) * TAU;
      const Vec3 d = y.clone().multiplyScalar(cos(a)).addScaledVector(x, sin(a) * cos(b)).addScaledVector(z, sin(a) * sin(b));
      at.put(i * (cols + 1) + j, d.clone().multiplyScalar(r * (0.985 + 0.03 * pow(sin(PI * f), 0.6) * sin(a))).add(c), d);
    }
    addGrid(k.sink(channels[g]), rows + 1, cols + 1, at.P, [&](int, int) -> const Skin& { return skin; }, {.hint = &at.H});
  }
}

void tyre(Kit& k, const List<Str>& channels, int parts, const List<Vec3>& mid, const Vec3& z, double r, const Skin& skin) {
  const int n = int(mid.size()), cols = k.n(14);
  Vec3 c;
  for (const Vec3& p : mid) c.add(p);
  c.multiplyScalar(1.0 / n);
  const double each = double(n) / parts;
  const auto at = [&](double f) { const int i = int(floor(f)); const double t = f - i; return Vec3(mid[((i % n) + n) % n].clone().lerp(mid[(((i + 1) % n) + n) % n], t)); };
  for (int g = 0; g < parts; g++) {
    constexpr int rows = 7;
    Points to((rows + 1) * cols);
    for (int i = 0; i <= rows; i++) for (int j = 0; j < cols; j++) {
      Vec3 p = at(g * each + (double(i) / rows) * each), o = p.clone().sub(c);
      const double a = (double(j) / cols) * TAU, off = -o.dot(z);
      o.addScaledVector(z, off).normalize().multiplyScalar(cos(a)).addScaledVector(z, sin(a));
      p.addScaledVector(o, r * (0.985 + 0.03 * sin(PI * (double(i) / rows))));
      to.put(i * cols + j, p, o);
    }
    addGrid(k.sink(channels[g % channels.size()]), rows + 1, cols, to.P, [&](int, int) -> const Skin& { return skin; }, {.closed = true, .hint = &to.H});
  }
}

}  // namespace fx::animals::flippers
