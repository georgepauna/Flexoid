#include "tentacled.h"

// (its flesh, its suckers and webs, and what is worn on arms are in `tentacled_build.cpp`)
namespace fx::animals::tentacled {

namespace {

const Vec3 X(1, 0, 0), Y(0, 1, 0), Z(0, 0, 1);
constexpr int FINE = 64;
Quat rx(double deg) { return Quat().setFromAxisAngle(X, deg * DEG); }
Quat ry(double deg) { return Quat().setFromAxisAngle(Y, deg * DEG); }
Quat rz(double deg) { return Quat().setFromAxisAngle(Z, deg * DEG); }
double frac(double v) { return v - floor(v); }
double squared(double v) { return pow(v, 2); }
Vec3 across(const Vec3& a, const Vec3& b) { Vec3 v; return v.crossVectors(a, b); }
/** The turn of a thing that lies along +Z with its back up to one that goes `d` with its back at `b`. */
Quat looking(const Vec3& d, const Vec3& b) {
  const Vec3 x = across(b, d).normalize();
  return Quat().setFromRotationMatrix(Mat4().makeBasis(x, across(d, x), d));
}
/** Which joint is nearest to the place `v`: of the first to the one numbered `last`. */
int nearest(const Doubles& f, double v, int last) {
  int m = 1;
  for (int q = 1; q <= last; q++) if (abs(f[q] - v) < abs(f[m] - v)) m = q;
  return m;
}
/** Which of the pieces a place is in that `fine` and `girth` are drawn in, and where in it. */
struct Piece { int i; double t; };
Piece pieceAt(double f) {
  const double v = clamp(f, 0, 1) * FINE;
  const int i = min(FINE - 1, static_cast<int>(floor(v)));
  return {i, v - i};
}

}  // namespace

// ---- the skeleton ------------------------------------------------------------------------------------------------------------------------------
Quat TentSkel::frame(double way) const { return rx(crown).multiply(ry(way)); }
Place TentSkel::place(const ArmInfo& a, double f) const {
  const auto [i, t] = pieceAt(f);
  const Place &p = a.fine[i], &q = a.fine[i + 1];
  const Vec3 d = p.d.clone().lerp(q.d, t).normalize();
  Vec3 x = p.x.clone().lerp(q.x, t);
  x.addScaledVector(d, -x.dot(d)).normalize();
  return {p.p.clone().lerp(q.p, t), d, across(d, x), x};
}
V3 TentSkel::wide(const ArmInfo& a, double f) const {
  const auto [i, t] = pieceAt(f);
  const V3 &p = a.girth[i], &q = a.girth[i + 1];
  return {lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)};
}
RingPoint TentSkel::on(const ArmInfo& a, double f, double round, double out) const {
  const Place c = place(a, f);
  const V3 w = wide(a, f);
  const double s = sin(round * DEG), o = cos(round * DEG), v = o >= 0 ? w[1] : w[2];
  const Vec3 n = (c.x * (s / w[0])).addScaledVector(c.u, o / v).normalize();
  return {c.p.clone().addScaledVector(c.x, s * w[0]).addScaledVector(c.u, o * v).addScaledVector(n, out), n};
}
void TentSkel::skinOf(const ArmInfo& a, double f, Skin& out, double k) const {
  const int n = static_cast<int>(a.bones.size());
  int q = 0;
  while (q < n - 1 && f > a.f[q + 1]) q++;
  // (half and half at a joint, over a third of the bones on both sides of it)
  const auto w = [&](int j) { return j <= 0 || j >= n ? 0.04 : 0.32 * min(a.f[j + 1] - a.f[j], a.f[j] - a.f[j - 1]); };
  const double lo = q ? 0.5 * (1 - smoothstep(0, w(q), f - a.f[q])) : 0, hi = q < n - 1 ? 0.5 * (1 - smoothstep(0, w(q + 1), a.f[q + 1] - f)) : 0;
  const auto add = [&](int bone, double much) { out[bone] = static_cast<float>(out[bone] + k * much); };
  if (lo) add(a.bone[q - 1], lo);
  if (hi) add(a.bone[q + 1], hi);
  add(a.bone[q], 1 - lo - hi);
}
TentSkel& skelOf(const Skel& s) {
  TentSkel* t = s.kept.find<TentSkel>();
  if (!t) throw Refused("not a skeleton that tentacled() made");
  return *t;
}

Skel tentacled(const TentBuild& o) {
  Skel s;
  s.bone("Body", nullptr, o.body);
  s.afloat = o.style.hold == "hang" && !o.style.over;
  s.bed = !s.afloat;
  s.roles = {.head = "Body"};
  s.kept.set(TentSkel{.crown = o.crown, .high = either(o.body[1], 1), .style = o.style, .body = Vec3(o.body)});
  return s;
}
ArmInfo& arm(Skel& s, const ArmBuild& b) {
  TentSkel& t = skelOf(s);
  const int i = static_cast<int>(t.arms.size()), n = b.n;
  ArmInfo& a = t.arms.emplace_back(ArmInfo{.i = i, .name = "Arm" + std::to_string(i + 1), .kind = b.kind, .way = b.way, .on = b.on});
  const Curve c = curve(b.line);
  // bones shorter towards the tip, where it bends most
  a.f = {0};
  for (int q = 0; q < n; q++) a.f.push_back(a.f[q] + lerp(1, b.taper, n > 1 ? static_cast<double>(q) / (n - 1) : 0));
  const double whole = either(a.f[n], 1);
  for (double& v : a.f) v /= whole;
  a.joint = mapped(a.f, [&](double v) { return c(v); });
  const Quat own = t.frame(b.way), back = Quat(own).invert();
  // (how far up and how far to its side a way goes, as the arm sees it, and that as a turn)
  const auto angles = [&](const Vec3& d) -> V2 {
    const Vec3 e = d.clone().applyQuaternion(back).normalize();
    return {atan2(e.y, e.z) / DEG, asin(clamp(e.x, -1, 1)) / DEG};
  };
  const auto turned = [&](const V2& w) { return Quat(own).multiply(rx(-w[0])).multiply(ry(w[1])); };
  for (int q = 0; q < n; q++) {
    const V2 w = angles(a.joint[q + 1] - a.joint[q]);
    a.bones.push_back(a.name + "_" + std::to_string(q + 1));
    a.seg.push_back(a.joint[q].distanceTo(a.joint[q + 1]));
    a.pitch.push_back(w[0]), a.side.push_back(w[1]), a.turned.push_back(turned(w).invert());
    a.long_ += a.seg[q];
  }
  for (int q = 0; q <= FINE; q++) {
    const double v = static_cast<double>(q) / FINE;
    const Vec3 d = (c(min(1, v + 0.01)) - c(max(0, v - 0.01))).normalize();
    const Quat r = turned(angles(d));
    a.fine.push_back({c(v), d, Y.clone().applyQuaternion(r), X.clone().applyQuaternion(r)});
    a.girth.push_back(b.girth(v).v());
  }
  a.rest = mapped(a.f, [&](double v) { const Radius w = b.girth(v); return min(w.z, w.x) * 0.96; });
  a.root = s.index[b.on];
  for (int q = 0; q < n; q++) s.bone(a.bones[q], q ? a.bones[q - 1] : b.on, a.joint[q].toArray()), a.bone.push_back(s.index[a.bones[q]]);
  a.h = frac(0.13 + i * 0.618034);
  a.foot = nearest(a.f, b.foot, n - 1);
  a.stand = a.joint[a.foot];
  return a;
}
void toss(Skel& s, const List<Str>& names) {
  const V3 c = s.j("Body");
  for (const Str& n : names) {
    s.bone("To" + n, "Body", c).bone(n, "To" + n, {c[0], c[1], c[2] + 0.1});
    skelOf(s).tossed.push_back(n);
  }
}
List<Vec3> spoke(double way, const List<V2>& pts, const SpokeOptions& o) {
  const Quat q = rx(o.crown).multiply(ry(way));
  const Vec3 at = o.at ? Vec3(o.at) : Vec3();
  return filled(static_cast<int>(pts.size()), [&](int i) { return Vec3(o.bow ? o.bow(i / (pts.size() - 1.0)) : 0, pts[i][1], pts[i][0]).applyQuaternion(q).add(at); });
}
List<double> ring(int n, double first) {
  return filled(n, [&](int i) { const double w = first + (360.0 * i) / n; return w > 180 ? w - 360 : w; });
}

// ---- an arm in a moment --------------------------------------------------------------------------------------------------------------------------
Arm::Arm(const TentSkel& skel, const ArmInfo& info) : skel(skel), info(info), way(info.way), pitch(info.pitch), side(info.side), roll(info.bones.size()), stand{0, info.stand.x, 0, info.stand.z, skel.style.arch, skel.style.land}, h(info.h) {}
double Arm::ahead() const { return cos(info.way * DEG); }
double Arm::left() const { return sin(info.way * DEG); }
Arm& Arm::flat(double pitch, double stiff) {
  this->stiff = stiff;
  return each([&](double, int i) { this->pitch[i] = pitch, side[i] = roll[i] = 0; });
}
Arm& Arm::droop(double deg, double from) {
  const double w = info.way * DEG;
  const auto g = [&](double f) { return f > from ? deg * ((f - from) / (1 - from)) : 0; };
  return lift([&](double f) { return -g(f) * cos(w); }).bend([&](double f) { return g(f) * sin(w); });
}
Arm& Arm::wave(const ArmWave& o) {
  return each([&](double f, int i) {
    const double g = f <= o.from ? 0 : 0.25 + 0.75 * ((f - o.from) / (1 - o.from)), w = TAU * (o.at - o.turns * f);
    pitch[i] += o.up * g * sin(w);
    side[i] += o.side * g * sin(w + 1.3);
  });
}
Arm& Arm::plant(double k, const Plant& o) {
  const Vec3& c = skel.body;
  stand = {k, c.x + (info.stand.x - c.x) * o.spread + o.x, o.y, c.z + (info.stand.z - c.z) * o.spread + o.z, orElse(o.arch, stand.arch), orElse(o.land, stand.land)};
  return *this;
}
Arm& Arm::grip(const Pt& at, const Grip& o) {
  const auto unit = [](const Pt& p) -> Opt<Vec3> { return p ? Opt<Vec3>(Vec3(p).normalize()) : std::nullopt; };
  hold = {.k = o.k, .at = at, .on = o.on, .joint = nearest(info.f, o.f, static_cast<int>(info.bones.size())), .leave = unit(o.leave), .come = unit(o.come), .wrap = o.wrap, .coil = o.coil};
  return *this;
}
Arm& Arm::to(double k, const Arm& b) {
  for (size_t i = 0; i < pitch.size(); i++) pitch[i] = lerp(pitch[i], b.pitch[i], k), side[i] = lerp(side[i], b.side[i], k), roll[i] = lerp(roll[i], b.roll[i], k);
  stiff = lerp(stiff, b.stiff, k);
  way = lerp(way, b.way, k);
  // (where only one of them stands it is there that it stands)
  const Stand &s = stand, &e = b.stand;
  const double w = s.k <= 0 ? 1 : e.k <= 0 ? 0 : k;
  stand = {lerp(s.k, e.k, k), lerp(s.x, e.x, w), lerp(s.y, e.y, w), lerp(s.z, e.z, w), lerp(s.arch, e.arch, w), lerp(s.land, e.land, w)};
  if (b.hold.k > 0 || hold.k > 0) {
    const double held = lerp(hold.k, b.hold.k, k);
    if (b.hold.k >= hold.k) hold = b.hold;
    hold.k = held;
  }
  return *this;
}

// ---- a moment of a clip ------------------------------------------------------------------------------------------------------------------------
Moment::Moment(const TentSkel& skel, APose& p) : skel(skel), p(p), style(skel.style) {
  for (const ArmInfo& a : skel.arms) arms.emplace_back(skel, a);
}
Arm& Moment::near(double way, int n, std::string_view kind) {
  const auto off = [&](const Arm* a) { return abs(mod(mod(a->info.way - way, 360) + 540, 360) - 180); };
  List<Arm*> of;
  for (Arm& a : arms) if (a.info.kind == kind) of.push_back(&a);
  std::ranges::stable_sort(of, {}, off);
  return n < static_cast<int>(of.size()) ? *of[n] : arms[0];
}
Moment& Moment::to(double k, const Fn<void(Moment& m)>& draw) {
  if (k <= 0) return *this;
  double* const of[]{&p.x, &p.y, &p.z, &p.up, &p.left, &p.roll};
  double was[6];
  for (int i = 0; i < 6; i++) was[i] = *of[i], *of[i] = 0;
  ByBone<Quat> turns;
  ByBone<V3> scales;
  std::swap(turns, p.turns), std::swap(scales, p.scales);
  Moment b(skel, p);
  b.t = t, b.u = u;
  draw(b);
  for (int i = 0; i < 6; i++) *of[i] = lerp(was[i], *of[i], k);
  // (what only one of the two has said something of is on its way from or to nothing)
  for (const auto& [n, q] : p.turns) if (!turns.has(n)) turns.set(n, Quat());
  for (auto& [n, q] : turns) { const Quat* o = p.turns.get(n); q.slerp(o ? *o : Quat(), k); }
  for (const auto& [n, s] : p.scales) if (!scales.has(n)) scales.set(n, {1, 1, 1});
  for (auto& [n, e] : scales) { const V3* o = p.scales.get(n), g = o ? *o : V3{1, 1, 1}; e = {lerp(e[0], g[0], k), lerp(e[1], g[1], k), lerp(e[2], g[2], k)}; }
  std::swap(turns, p.turns), std::swap(scales, p.scales);
  x = lerp(x, b.x, k), y = lerp(y, b.y, k), z = lerp(z, b.z, k);
  if (k > 0.5) float_ = b.float_;
  fins = {lerp(fins.at, b.fins.at, k), lerp(fins.much, b.fins.much, k), lerp(fins.back, b.fins.back, k)};
  for (size_t i = 0; i < arms.size(); i++) arms[i].to(k, b.arms[i]);
  things.take(b.things);
  return *this;
}
Moment& Moment::toss(std::string_view name, const Pt& at, double size, const Pt& turn, std::string_view on) {
  if (size > 0.001) things[name] = {at, size, turn ? Opt<Quat>(ry(turn.y).multiply(rx(turn.x)).multiply(rz(turn.z))) : std::nullopt};
  if (!on.empty()) carried[name] = on;
  return *this;
}

Moment::Frames::Frames(const Moment& m) : m(m), memo(m.p.skel.names.size()) {}
const Moment::Frames::At& Moment::Frames::operator()(std::string_view bone) const { return (*this)(m.p.skel.index[bone]); }
const Moment::Frames::At& Moment::Frames::operator()(int i) const {
  Opt<At>& o = memo[i];
  if (o) return *o;
  const APose& p = m.p;
  const Skel& s = p.skel;
  const double L = m.skel.high;
  const int up = s.parent[i];
  const Quat* own = p.turns.get(s.names[i]);
  if (up < 0) o = At{s.at[i] + Vec3(p.x * L + m.x, p.y * L + m.y, p.z * L + m.z), ry(p.left).multiply(rx(-p.up)).multiply(rz(p.roll))};
  else {
    const At& u = (*this)(up);
    Vec3 v = s.at[i] - s.at[up];
    if (const V3* k = p.scales.get(s.names[up])) v.multiply(Vec3(*k));
    o = At{v.applyQuaternion(u.q).add(u.p), u.q};
  }
  if (own) o->q.multiply(*own);
  return *o;
}
Vec3 Moment::spot(std::string_view bone, const Pt& at) const {
  const Frames all = frames();
  const auto& b = all(bone);
  return (Vec3(at) - p.skel.where(bone)).applyQuaternion(b.q).add(b.p);
}

void Moment::set() {
  const double L = skel.high;
  if (style.last) style.last(*this);
  if (!float_) {
    const Frames at = frames();
    double low = 0;
    for (const auto& l : style.lumps) { const auto& b = at(l.bone); low = min(low, (Vec3(l.at) - p.skel.where(l.bone)).applyQuaternion(b.q).y + b.p.y - l.r); }
    if (low < 0) y -= low;
  }
  const Frames at = frames();
  for (Arm& a : arms) bendArm(a, at);
  for (const Str& n : skel.tossed) {
    // (a bone has no way to move but to be swung about the middle by the one it hangs on, made longer: what that does to its size is taken off again)
    const Thing* g = things.find(n);
    if (!g) continue;
    const auto& b = at("Body");
    const Str* on = carried.find(n);
    const Frames::At* c = on ? &at(*on) : nullptr;
    const Vec3 w = c ? (g->at - p.skel.where(*on)).applyQuaternion(c->q).add(c->p) : g->at, d = (w - b.p).applyQuaternion(Quat(b.q).invert());
    const double l = max(1e-4, d.length()), k = l / 0.1, e = (g->size * PROP) / k;
    const Quat q = Quat().setFromUnitVectors(Z, d * (1 / l));
    p.turns.set("To" + n, q);
    p.scales.set("To" + n, {k, k, k});
    p.scales.set(n, {e, e, e});
    p.turns.set(n, (b.q * q).invert().multiply(c ? c->q : Quat()).multiply(orElse(g->turn, Quat())));
  }
  p.x += x / L;
  p.y += y / L;
  p.z += z / L;
  x = y = z = 0;
}

void Moment::bendArm(Arm& a, const Frames& at) {
  const ArmInfo& info = a.info;
  const Skel& s = p.skel;
  const int n = static_cast<int>(info.bones.size());
  const Quat up = at(info.root).q;
  Vec3 R = info.joint[0] - s.at[info.root];
  if (const V3* k = p.scales.get(info.on)) R.multiply(Vec3(*k));
  R.applyQuaternion(up).add(at(info.root).p);
  const Vec3 ahead(sin(a.way * DEG), 0, cos(a.way * DEG));
  // by its angles
  const Quat own = skel.frame(a.way), body = up * own, base = a.stiff >= 1 ? body : a.stiff <= 0 ? own : Quat(own).slerp(body, a.stiff);
  List<Quat> Q = filled(n, [&](int i) { return Quat(base).multiply(rx(-a.pitch[i])).multiply(ry(a.side[i])).multiply(rz(a.roll[i])); });
  if (a.stand.k > 0) {
    const Arm::Stand& g = a.stand;
    Vec3 G(g.x, g.y + info.rest[info.foot], g.z), out(G.x - R.x, 0, G.z - R.z);
    // (straight under its root it goes the arm's own way)
    const double far = out.length();
    out.lerp(ahead, 1 - smoothstep(0, 0.12, far) * 0.92).setY(0).normalize();
    // (its bow is no closer than it can be bent: a foot that would come in under its root stays out)
    double all = 0;
    for (int i = 0; i < info.foot; i++) all += info.seg[i];
    const double least = max(0.34 * all, sqrt(max(0, squared(0.62 * all) - squared(R.y - G.y)))), soft = 0.12 * all, near = least + soft - far;
    if (near > 0) G.addScaledVector(out, near < 2 * soft ? (near * near) / (4 * soft) : near - soft);
    const Vec3 leave = (out * cos(g.arch * DEG)).addScaledVector(Y, sin(g.arch * DEG)), come = (out * cos(g.land * DEG)).addScaledVector(Y, -sin(g.land * DEG));
    const List<Vec3> J = reach(R, leave, G, come, info.seg, info.foot);
    for (int i = 0; i < info.foot; i++) {
      const Vec3 d = (J[i + 1] - J[i]).normalize();
      Vec3 b = (Y * d.dot(out)).addScaledVector(out, -d.y);
      b.addScaledVector(d, -b.dot(d)).normalize();
      Q[i].slerp(looking(d, b), clamp(g.k, 0, 1));
    }
  }
  if (const Arm::Hold& h = a.hold; h.k > 0) {
    const Frames::At* b = h.on.empty() ? nullptr : &at(h.on);
    const auto turned = [&](Vec3 v) { return b ? v.applyQuaternion(b->q) : v; };
    const Vec3 G = b ? (h.at - s.where(h.on)).applyQuaternion(b->q).add(b->p) : h.at;
    const Vec3 leave = h.leave ? turned(*h.leave) : Z.clone().applyQuaternion(Q[0]), come = h.come ? turned(*h.come) : (G - R).normalize().lerp(leave, 0.2).normalize();
    const List<Vec3> J = reach(R, leave, G, come, info.seg, h.joint);
    // (its back carried on from the root with no twist)
    Vec3 back = Y.clone().applyQuaternion(Q[0]), last = Z.clone().applyQuaternion(Q[0]);
    Quat P;
    for (int i = 0; i < n; i++) {
      if (i < h.joint) {
        const Vec3 d = (J[i + 1] - J[i]).normalize();
        back.applyQuaternion(Quat().setFromUnitVectors(last, d));
        back.addScaledVector(d, -back.dot(d)).normalize();
        last = d;
        P = looking(d, back);
      } else P.multiply(rx(h.wrap / max(1, n - h.joint))).multiply(ry(h.coil));
      Q[i].slerp(P, clamp(h.k, 0, 1));
    }
  }
  // nothing of it goes into the ground
  if (!float_) for (int i = 0; i < n; i++) {
    // (how thick it is there towards the ground: a flat arm on its edge stands higher than on its belly; twice, for it turns as it is laid down)
    const V3 w = skel.wide(info, info.f[i + 1]);
    const double l = info.seg[i];
    Vec3 d = Z.clone().applyQuaternion(Q[i]);
    for (int e = 0; e < 2; e++) {
      const Quat& g = Q[i];
      const double gx = 2 * (g.x * g.y + g.w * g.z), gu = 1 - 2 * (g.x * g.x + g.z * g.z), want = clamp((0.96 * hypot(gx * w[0], gu * (gu > 0 ? w[2] : w[1])) - R.y) / l, -1, 0.97);
      if (d.y >= want) break;
      Vec3 to = hypot(d.x, d.z) > 0.02 ? Vec3(d.x, 0, d.z) : ahead;
      to.normalize().multiplyScalar(sqrt(1 - want * want)).setY(want);
      Q[i].premultiply(Quat().setFromUnitVectors(d, to));
      d = to;
    }
    R.addScaledVector(d, l);
  }
  for (int i = 0; i < n; i++) Q[i].multiply(info.turned[i]);
  for (int i = n - 1; i >= 0; i--) {
    Quat q = Quat(i ? Q[i - 1] : up).invert().multiply(Q[i]);
    if (const Quat* said = p.turns.get(info.bones[i])) q.multiply(*said);
    p.turns.set(info.bones[i], q);
  }
}

List<Vec3> reach(const Vec3& a, const Vec3& da, const Vec3& to, const Vec3& db, const Doubles& seg, int n) {
  double all = 0;
  for (int i = 0; i < n; i++) all += seg[i];
  const double far = a.distanceTo(to);
  Vec3 b = to;
  List<Vec3> out{a};
  // (the last of its length is given out little by little, or it would snap straight and buckle again)
  if (far > all * 0.88) b.sub(a).multiplyScalar(((0.88 + 0.1 * (1 - exp(-((far / all - 0.88) / 0.1)))) * all) / far).add(a);
  if (far >= all * 2) {
    const Vec3 d = (b - a).normalize();
    for (int i = 0; i < n; i++) out.push_back(out[i].clone().addScaledVector(d, seg[i]));
    return out;
  }
  constexpr int M = 24;
  std::array<Vec3, M + 1> P;
  std::array<double, M + 1> len{};
  // the bow drawn as wide as `h`, and how long that is
  const auto draw = [&](double h) {
    const Vec3 p1(a.x + da.x * h, a.y + da.y * h, a.z + da.z * h), p2(b.x - db.x * h, b.y - db.y * h, b.z - db.z * h);
    for (int i = 0; i <= M; i++) {
      const double t = static_cast<double>(i) / M, u = 1 - t, c0 = u * u * u, c1 = 3 * u * u * t, c2 = 3 * u * t * t, c3 = t * t * t;
      P[i].set(c0 * a.x + c1 * p1.x + c2 * p2.x + c3 * b.x, c0 * a.y + c1 * p1.y + c2 * p2.y + c3 * b.y, c0 * a.z + c1 * p1.z + c2 * p2.z + c3 * b.z);
      if (i) len[i] = len[i - 1] + hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y, P[i].z - P[i - 1].z);
    }
    return len[M];
  };
  double lo = 0, hi = all * 1.8;
  for (int i = 0; i < 18; i++) { const double h = (lo + hi) / 2; (draw(h) > all ? hi : lo) = h; }
  const double whole = draw((lo + hi) / 2);
  int q = 0;
  double s = 0;
  for (int i = 0; i < n; i++) {
    s += (seg[i] / all) * whole;
    while (q < M - 1 && len[q + 1] < s) q++;
    const double t = clamp((s - len[q]) / either(len[q + 1] - len[q], 1), 0, 1);
    out.push_back(P[q].clone().lerp(P[q + 1], t));
  }
  // (bones are straight and cut the corners of it: drawn out to their length again, from its one end and from the other)
  const auto pull = [&](int i, int from, double l) { const Vec3 d = (out[i] - out[from]).normalize(); out[i] = out[from]; out[i].addScaledVector(d, l); };
  for (int e = 0; e < 14; e++) {
    out[n] = b;
    for (int i = n - 1; i > 0; i--) pull(i, i + 1, seg[i]);
    for (int i = 1; i <= n; i++) pull(i, i - 1, seg[i - 1]);
  }
  return out;
}

}  // namespace fx::animals::tentacled
