#include "swimmers.h"

// The hull, the lines of the fins, the skeleton, and the movements all of them share. What is drawn, painted and worn is in `swimmers_build.cpp`.
namespace fx::animals::swimmers {

// ---- the outline -------------------------------------------------------------------------------------------------------------------------------
namespace {

/** Between the middle two of four stations, `u` of the way, never past either of them (the outer two may be the same as those: an end). */
double between(double z0, double v0, double z1, double v1, double z2, double v2, double z3, double v3, double u) {
  const double d = (v2 - v1) / (z1 - z2), a = z0 == z1 ? d : (v1 - v0) / (z0 - z1), b = z2 == z3 ? d : (v3 - v2) / (z2 - z3), h = z1 - z2;
  const double m1 = a * d <= 0 ? 0 : (2 * a * d) / (a + d), m2 = b * d <= 0 ? 0 : (2 * b * d) / (b + d), u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * v1 + (u3 - 2 * u2 + u) * h * m1 + (-2 * u3 + 3 * u2) * v2 + (u3 - u2) * h * m2;
}

}  // namespace

Hull::Hull(const List<Station>& of) : st(mapped(of, [](const Station& s) { return Outline{s.z, s.y, s.w, s.up, orElse(s.down, s.up)}; })) {
  std::stable_sort(st.begin(), st.end(), [](const Outline& a, const Outline& b) { return a.z > b.z; });
}
Outline Hull::at(double z) const {
  const int n = static_cast<int>(st.size());
  const auto end = [&](Outline s) { s.z = z; return s; };
  if (z >= st[0].z) return end(st[0]);
  if (z <= st[n - 1].z) return end(st[n - 1]);
  int i = 0;
  while (z < st[i + 1].z) i++;
  const Outline &a = st[max(0, i - 1)], &b = st[i], &c = st[i + 1], &d = st[min(n - 1, i + 2)];
  const double u = (b.z - z) / (b.z - c.z);
  const auto of = [&](double Outline::*v) { return between(a.z, a.*v, b.z, b.*v, c.z, c.*v, d.z, d.*v, u); };
  return {z, of(&Outline::y), of(&Outline::w), of(&Outline::up), of(&Outline::down)};
}
V3 Hull::on(double z, double round, double out) const {
  const Outline s = at(z);
  const double a = (round * PI) / 180, v = sin(a) >= 0 ? s.up : s.down, c = cos(a), d = sin(a), nx = c / s.w, ny = d / v, l = either(hypot(nx, ny), 1);
  return {s.w * c + (nx / l) * out, s.y + v * d + (ny / l) * out, z};
}
List<TubeKey> Hull::keys(int n, double from, double to) const {
  // (closer together at the ends, where it bends most)
  return filled(n, [&](int i) {
    const double f = static_cast<double>(i) / (n - 1);
    const Outline s = at(lerp(from, to, lerp(f, 0.5 - 0.5 * cos(PI * f), 0.6)));
    return TubeKey{.p = {0, s.y, s.z}, .r = {max(0.004, s.w), max(0.004, s.up), max(0.004, s.down)}};
  });
}

// ---- fins --------------------------------------------------------------------------------------------------------------------------------------
Str finBone(const Fin& f, int chain, int joint) { return f.name + (f.chains > 1 ? Str(1, "ABCDEFGH"[chain]) : "") + (joint ? std::to_string(joint + 1) : ""); }
FinSurface::FinSurface(const Fin& fin) : L(mapped(fin.lines, [](const List<V3>& l) { return Curve(mapped(l, [](const V3& p) { return Vec3(p); })); })) {}
Curve FinSurface::operator()(double f) const { return Curve(mapped(L, [&](const Curve& l) { return l(f); })); }

KeelOptions KeelOptions::with(const KeelOptions& o) const {
  KeelOptions k = *this;
  if (!o.role.empty()) k.role = o.role;
  if (!o.mid.empty()) k.mid = o.mid;
  const auto over = [](auto& mine, const auto& other) { if (other) mine = other; };
  over(k.pair, o.pair), over(k.rays, o.rays), over(k.chains, o.chains), over(k.joints, o.joints), over(k.thick, o.thick), over(k.scallop, o.scallop), over(k.spines, o.spines);
  over(k.torn, o.torn), over(k.ruffle, o.ruffle), over(k.folds, o.folds), over(k.low, o.low), over(k.sink, o.sink);
  return k;
}
namespace {
/** What is said of a fin over what it is anyway. */
template <class O> Fin with(Fin f, const O& o) {
  const auto over = [](auto& mine, const auto& other) { if (other) mine = *other; };
  over(f.pair, o.pair), over(f.rays, o.rays), over(f.chains, o.chains), over(f.joints, o.joints), over(f.thick, o.thick), over(f.scallop, o.scallop), over(f.spines, o.spines);
  over(f.torn, o.torn), over(f.ruffle, o.ruffle), over(f.folds, o.folds);
  if constexpr (requires { o.role; }) if (!o.role.empty()) f.role = o.role;
  return f;
}
}  // namespace

Fin keel(const Hull& h, const Str& name, const Bones& on, double z0, double z1, const List<YZ>& edge, const KeelOptions& o) {
  const bool low = orElse(o.low, false);
  const double sink = orElse(o.sink, 0.014), g = low ? -1 : 1;
  const auto base = [&](double z, double out) { return low ? h.low(z, out) : h.top(z, out); };
  const double a = base(z0, 0)[1], b = base(z1, 0)[1];
  const auto at = [&](const YZ& p) { return V3{0, lerp(a, b, clamp(p[0] / (z0 - z1), 0, 1)) + g * p[1], z0 - p[0]}; };
  Fin f{.name = name, .role = low ? "belly" : "back", .on = on};
  f.lines.push_back(mapped(List<double>{0, 0.33, 0.67, 1}, [&](double u) { return base(lerp(z0, z1, u), -sink); }));
  if (!o.mid.empty()) f.lines.push_back(mapped(o.mid, at));
  f.lines.push_back(mapped(edge, at));
  return with(std::move(f), o);
}
Fin tailFin(const Hull& h, const TailFinOptions& o) {
  const auto& edge = o.edge;
  const Outline e = h.at(h.end());
  const double z = h.end() + 0.03, x = o.double_ ? 0.004 : 0;
  const auto at = [&](const YZ& p) {
    const auto [back, up] = p;
    // (each half hangs outward from the upper edge, where they meet)
    const double s = o.double_ ? sin((o.double_ * PI) / 180) * clamp(0.35 + (edge[0][1] - up) / max(0.05, edge[0][1] - edge.back()[1]), 0, 1.35) : 0;
    return V3{back * s, e.y + up, h.end() - back * sqrt(1 - min(0.8, s * s))};
  };
  Fin f{.name = "TailFin", .role = "tail", .on = o.on, .pair = o.double_ != 0, .rays = 15, .chains = 2, .joints = 3};
  f.lines.push_back({{x, e.y + e.up * o.root, z}, {x, e.y - e.down * o.root, z}});
  if (!o.mid.empty()) f.lines.push_back(mapped(o.mid, at));
  f.lines.push_back(mapped(edge, at));
  return with(std::move(f), o);
}
Fin arm(const Hull& h, const Str& name, const Str& on, const ArmRoot& root, const List<V3>& edge, const ArmOptions& o) {
  const V3 a = h.on(root.z0, root.r0, -root.sink), b = h.on(root.z1, root.r1, -root.sink), m{(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2};
  const auto at = [&](const V3& p) { return V3{m[0] + p[0], m[1] + p[1], m[2] + p[2]}; };
  Fin f{.name = name, .role = "arm", .on = on, .pair = true, .rays = 9};
  f.lines.push_back({a, b});
  if (!o.mid.empty()) f.lines.push_back(mapped(o.mid, at));
  f.lines.push_back(mapped(edge, at));
  return with(std::move(f), o);
}
Fin blade(const Str& name, const Str& on, const FinRole& role, const List<V3>& path, const Doubles& chord, const BladeOptions& o) {
  Vec3 d(o.ahead);
  d.normalize();
  const auto put = [&](const V3& p, double w) { return V3{p[0] + d.x * w, p[1] + d.y * w, p[2] + d.z * w}; };
  Fin f{.name = name, .role = role, .on = on};
  for (size_t i = 0; i < path.size(); i++) f.lines.push_back({put(path[i], chord[i] / 2), put(path[i], -chord[i] / 2)});
  return with(std::move(f), o);
}

// ---- the skeleton ------------------------------------------------------------------------------------------------------------------------------
List<List<Str>> SwimSkel::bones(const Fin& f) const {
  return filled(f.chains, [&](int c) { return filled(f.joints, [&](int j) { return finBone(f, c, j); }); });
}
SwimSkel& skelOf(const Skel& s) { return s.kept.get<SwimSkel>([] { return SwimSkel(); }); }

Skel swimmer(const SwimJoints& q) {
  static const List<Str> CHEST{"Chest", "Chest2", "Chest3", "Chest4"}, BACK{"Loin", "Hips", "Hips2", "Hips3", "Hips4"};
  Skel s;
  const Hull& h = q.hull;
  const auto mid = [&](double z) { const Outline e = h.at(z); return V3{0, e.y + (e.up - e.down) * 0.4, z}; };
  const auto first = [](const List<Str>& l, const Doubles& z) { return List<Str>(l.begin(), l.begin() + min(static_cast<int>(l.size()), static_cast<int>(z.size()))); };
  s.afloat = true;
  s.bone("Body", nullptr, {0, 0, 0});
  const auto chain = [&](const List<Str>& names, const Doubles& z, Str up) {
    for (size_t i = 0; i < z.size(); i++) s.bone(names[i], up, mid(z[i])), up = names[i];
    return up;
  };
  const List<Str> tail = filled(static_cast<int>(q.tail.size()), [](int i) { return "Tail" + std::to_string(i + 1); });
  s.bone("Head", chain(CHEST, q.chest, "Body"), mid(q.head));
  if (q.jaw) s.bone("Jaw", "Head", {0, (*q.jaw)[0], (*q.jaw)[1]});
  if (q.eye) s.pair("Eye", "Head", *q.eye).pair("Lid", "Head", *q.eye);
  chain(tail, q.tail, chain(BACK, q.back, "Body"));
  s.roles = {.front = first(CHEST, q.chest), .back = first(BACK, q.back), .head = "Head", .jaw = q.jaw ? "Jaw" : "", .tail = tail, .eye = q.eye ? "Eye" : "", .lid = q.eye ? "Lid" : ""};
  s.kept.set(SwimSkel{.style = q.style, .nose = {0, h.st[0].y, h.nose()}, .end = {0, h.at(h.end()).y, h.end()}});
  for (const Fin& f : q.fins) addFin(s, f);
  return s;
}
void addFin(Skel& s, const Fin& fin) {
  const FinSurface at(fin);
  const int C = fin.chains, J = fin.joints;
  for (int c = 0; c < C; c++) {
    const Curve ray = at((c + 0.5) / C);
    for (int j = 0; j < J; j++) {
      const Vec3 v = ray(j ? (static_cast<double>(j) / J) * 0.95 : 0.02);
      const V3 p{v.x, v.y, v.z};
      const Str up = j ? finBone(fin, c, j - 1) : fin.on[min(c, static_cast<int>(fin.on.size()) - 1)];
      if (fin.pair) s.pair(finBone(fin, c, j), up, p);
      else s.bone(finBone(fin, c, j), up, p);
    }
  }
  const Curve lead = at(0), last = at(1), middle = at(0.5);
  Vec3 hinge = last(0) - lead(0), out = middle(1) - middle(0), normal, ahead = lead(0.5) - last(0.5);
  hinge.normalize(), out.normalize(), ahead.normalize();
  normal.crossVectors(hinge, out);
  if (normal.lengthSq() < 1e-6) normal.set(1, 0, 0);
  normal.normalize();
  // (over 0 a fin goes out from the body or up; one on the middle line goes to the left)
  if (normal.dot(Vec3(1, fin.pair ? 0.35 : 0, 0)) < 0) normal.negate(), hinge.negate();
  SwimSkel& w = skelOf(s);
  w.fins.push_back(fin);
  w.frames[fin.name] = {.hinge = hinge, .out = out, .normal = normal, .lead = ahead};
}
List<Str> along(const Kit& k) {
  const Roles& r = k.skel.roles;
  List<Str> all{r.head};
  all.insert(all.end(), r.front.rbegin(), r.front.rend());
  all.push_back(k.skel.names[0]);
  all.insert(all.end(), r.back.begin(), r.back.end());
  all.insert(all.end(), r.tail.begin(), r.tail.end());
  return all;
}

// ---- movement ---------------------------------------------------------------------------------------------------------------------------------
void about(APose& p, std::string_view bone, const Vec3& axis, double deg) {
  if (!deg || !p.skel.has(bone)) return;
  Quat* q = p.turns.get(bone);
  if (!q) p.turns.set(bone, Quat()), q = p.turns.get(bone);
  q->multiply(Quat().setFromAxisAngle(axis, (deg * PI) / 180));
}
void undulate(APose& p, double at, const Stroke& o) {
  const Skel& s = p.skel;
  const SwimSkel& own = skelOf(s);
  const SwimStyle& w = own.style;
  const Roles& r = s.roles;
  List<Str> ahead{s.names[0]}, behind{s.names[0]};
  const auto add = [](List<Str>& to, const List<Str>& l) { to.insert(to.end(), l.begin(), l.end()); };
  add(ahead, r.front), add(ahead, r.neck), ahead.push_back(r.head);
  add(behind, r.back), add(behind, r.tail);
  // how far along the body every joint is, from the nose
  const auto run = [&](const List<Str>& names, const Vec3& end) {
    Doubles out{0};
    for (size_t i = 1; i <= names.size(); i++) out.push_back(out[i - 1] + s.where(names[i - 1]).distanceTo(i < names.size() ? s.where(names[i]) : end));
    return out;
  };
  const Doubles A = run(ahead, own.nose), B = run(behind, own.end);
  const double F = A.back(), len = F + B.back(), waves = (len * w.slip) / o.stride, much = w.much * o.much * len, from = orElse(o.from, w.from), head = orElse(o.head, w.head);
  const auto swing = [&](double d) {
    const double x = d / len, wide = x < from ? head * (1 + 0.6 * ((from - x) / max(0.05, from))) : head + (1 - head) * pow(min(1.15, (x - from) / (1 - from)), 1.5);
    return much * wide * sin(TAU * (at - x * waves));
  };
  const auto angle = [&](double a, double b) { return (atan2(swing(a) - swing(b), b - a) * 180) / PI; };
  const bool side = w.axis == "side";
  const auto put = [&](std::string_view bone, double deg) { about(p, bone, side ? Vec3(0, 1, 0) : Vec3(1, 0, 0), side ? deg : -deg); };
  const double at0 = angle(F - 0.05 * len, F + 0.05 * len);
  if (side) p.x += swing(F), p.left += at0;
  else p.y += swing(F), p.up += at0;
  double was = at0;
  for (size_t i = 1; i < ahead.size(); i++) {
    const double a = angle(F - A[i + 1], F - A[i]);
    put(ahead[i], a - was);
    was = a;
  }
  was = at0;
  for (size_t i = 1; i < behind.size(); i++) {
    const double a = angle(F + B[i], F + B[i + 1]);
    put(behind[i], a - was);
    was = a;
  }
  // the fin at its end is not stiff: it goes on as the wave does, and hangs back
  for (const Fin& f : own.fins) if (f.role == "tail") {
    const int J = f.joints;
    const double long_ = 0.24 * len;
    for (const List<Str>& chain : own.bones(f)) {
      double q = was;
      for (int j = 0; j < J; j++) {
        const double a = angle(len + (static_cast<double>(j) / J) * long_, len + (static_cast<double>(j + 1) / J) * long_) * (j ? 1 : 0.8 + 0.2 * w.soft), deg = (a - q) * min(1.1, 0.5 + 0.5 * w.soft);
        if (f.pair) put("Left" + chain[j], deg), put("Right" + chain[j], deg);
        else put(chain[j], deg);
        q = a;
      }
    }
  }
}
void moveFin(APose& p, std::string_view name, const FinMove& o, char side) {
  const SwimSkel& s = skelOf(p.skel);
  const Fin* f = s.fin(name);
  if (!f) return;
  const SwimSkel::Frame& fr = s.frames.at(name);
  const List<List<Str>> chains = s.bones(*f);
  const int J = f->joints, C = static_cast<int>(chains.size());
  Vec3 across;
  const int back = across.crossVectors(fr.normal, fr.out).z > 0.02 ? -1 : 1, nose = across.crossVectors(fr.out, fr.lead).dot(fr.normal) < 0 ? -1 : 1;
  const auto one = [&](const Str& n, int g) {
    // (the other side is the mirror image: an axis with its x kept and the rest turned round)
    const auto ax = [&](const Vec3& v) { return g > 0 ? v : Vec3(v.x, -v.y, -v.z); };
    const Vec3 hinge = ax(fr.hinge), normal = ax(fr.normal), out = ax(fr.out);
    for (int c = 0; c < C; c++) for (int j = 0; j < J; j++) {
      const Str b = n + chains[c][j];
      const double w = o.wave * sin(TAU * (o.at - (o.turns * c) / C - (0.22 * j * 2) / J)) * (j ? 1 : 0.6), bend = (j ? o.curl / max(1, J - 1) : o.flap) + w;
      if (!j) about(p, b, normal, o.sweep * back), about(p, b, out, o.twist * nose);
      about(p, b, hinge, bend);
    }
  };
  if (!f->pair) return one("", 1);
  if (side != 'R') one("Left", 1);
  if (side != 'L') one("Right", -1);
}
void moveFins(APose& p, std::string_view role, const FinMove& o, char side) {
  for (const Fin& f : skelOf(p.skel).fins) if (f.role == role) moveFin(p, f.name, o, side);
}
void ripple(APose& p, const List<Str>& bones, const Vec3& axis, const Ripple& o) {
  const int n = static_cast<int>(bones.size());
  for (int i = 0; i < n; i++) about(p, bones[i], axis, o.bend / n + o.much * lerp(1, o.grow, static_cast<double>(i) / max(1, n - 1)) * sin(TAU * (o.at - (o.turns * i) / n)));
}

}  // namespace fx::animals::swimmers
