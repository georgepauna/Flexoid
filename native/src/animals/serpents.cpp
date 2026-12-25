#include "serpents.h"

// (the flesh along the line, the scales on it, and what is worn round it are in `serpents_build.cpp`)
namespace fx::animals::serpents {

namespace {

const Vec3 UP(0, 1, 0);
Vec3 heading(double yaw, double pitch) { return Vec3(sin(yaw * DEG) * cos(pitch * DEG), sin(pitch * DEG), cos(yaw * DEG) * cos(pitch * DEG)); }
Vec3 across(const Vec3& a, const Vec3& b) { Vec3 v; return v.crossVectors(a, b); }
/** The angle from `a` to `b` round `axis`, all of them at right angles to it. */
double about(const Vec3& axis, const Vec3& a, const Vec3& b) { return atan2(across(a, b).dot(axis), a.dot(b)); }
double squared(double v) { return pow(v, 2); }

/** How near a body modelled so comes to itself where it should not (units; under 0 it grows together there). */
double clearance(const Course& rest, double long_, const Fn<double(double f)>& girth) {
  constexpr int n = 120;
  struct Bit { double x, y, z, r; };
  const double ds = long_ / n;
  List<Bit> p;
  double x = 0, z = 0, y = 0;
  for (int i = 0; i <= n; i++) {
    p.push_back({x, y, z, girth(static_cast<double>(i) / n)});
    const auto [yaw, pitch] = rest((i + 0.5) * ds);
    const double c = cos(pitch * DEG) * ds;
    x -= sin(yaw * DEG) * c, z -= cos(yaw * DEG) * c, y -= sin(pitch * DEG) * ds;
  }
  double m = 9;
  for (int i = 0; i <= n; i++) for (int j = i + 1; j <= n; j++) {
    const Bit &a = p[i], &b = p[j];
    const double r = a.r + b.r;
    if ((j - i) * ds > 2.8 * r + 0.08) m = min(m, hypot(a.x - b.x, a.y - b.y, a.z - b.z) - r);
  }
  return m;
}

/** The back of a line carried on from one bone to the next with no twist, and turned upright where it lies level. */
List<Vec3> backs(const List<Vec3>& d, int from, double most = 16) {
  const int n = static_cast<int>(d.size());
  List<Vec3> out(n);
  const auto level = [&](const Vec3& dir, Vec3 u, double w) {
    Vec3 t = UP;
    t.addScaledVector(dir, -dir.y);
    const double flat = t.length();
    if (flat < 0.05) return u;
    const double a = about(dir, u, t.normalize()), k = flat * flat;
    return u.applyAxisAngle(dir, clamp(a * k * w, -most * DEG, most * DEG));
  };
  Vec3 start = UP;
  start.addScaledVector(d[from], -d[from].y);
  if (start.lengthSq() < 1e-4) start.set(0, 0, -1), start.addScaledVector(d[from], d[from].z);
  out[from] = start.normalize();
  // (what is added is nought: it decides the signs of noughts, as in `serpents.ts`)
  for (int way : {1, -1}) for (int i = from + way; i >= 0 && i < n; i += way) out[i] = level(d[i], out[i - way].clone().applyQuaternion(Quat().setFromUnitVectors(d[i - way], d[i])).addScaledVector(d[i], 0).normalize(), 0.8);
  return out;
}
/** The turn of a thing that lies unturned along +Z with its back up, to one that goes `d` with its back at `u`. */
Quat frame(const Vec3& d, const Vec3& u) {
  const Vec3 x = across(u, d).normalize();
  return Quat().setFromRotationMatrix(Mat4().makeBasis(x, across(d, x), d));
}
/** Which of the pieces of `fine` a place is in, and where in it. */
struct Piece { int i; double t; };
Piece pieceAt(double s, double long_) {
  const double f = clamp(s / long_, 0, 1) * FINE;
  const int i = min(FINE - 1, static_cast<int>(floor(f)));
  return {i, f - i};
}

}  // namespace

Course statue(const Statue& o) {
  constexpr double soft = 0.24;
  const double g = o.gap / TAU;
  return [=](double s) -> V2 {
    const double q = 1 - s / o.rise;
    if (q >= 0) return {0, 90 * smoothstep(0, 0.42, q) * (1 - smoothstep(0.7, 1, q))};
    const double c = s - o.rise, l = c < soft ? (c * c) / (2 * soft) : c - soft / 2;
    return {-(sqrt(o.wide * o.wide + 2 * g * l) - o.wide) / g / DEG, 0};
  };
}
Course ringed(double long_, double rise, const Fn<double(double f)>& girth) {
  const double T = max(girth(0.2), girth(0.35), girth(0.5));
  for (int i = 0;; i++) {
    Course c = statue({.rise = rise, .wide = 2 * T + 0.07 + 0.012 * i, .gap = 2.5 * T + 0.03 + 0.03 * i});
    if (i > 14 || clearance(c, long_, girth) > 0.03) return c;
  }
}

// ---- the skeleton ------------------------------------------------------------------------------------------------------------------------------
Place SerpentSkel::place(double s) const {
  const auto [i, t] = pieceAt(s, long_);
  const Place &a = fine[i], &b = fine[i + 1];
  const Vec3 d = a.d.clone().lerp(b.d, t).normalize(), u = a.u.clone().lerp(b.u, t).addScaledVector(d, 0), x = across(u, d).normalize();
  return {a.p.clone().lerp(b.p, t), d, across(d, x), x};
}
V3 SerpentSkel::wide(double s) const {
  const auto [i, t] = pieceAt(s, long_);
  const V3 &a = girth[i], &b = girth[i + 1];
  return {lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)};
}
RingPoint SerpentSkel::on(double s, double round, double out) const {
  const Place c = place(s);
  const V3 w = wide(s);
  const double a = round * DEG, si = sin(a), co = cos(a), v = co >= 0 ? w[1] : w[2];
  const Vec3 n = (c.x * (si / w[0])).addScaledVector(c.u, co / v).normalize();
  return {c.p.clone().addScaledVector(c.x, si * w[0]).addScaledVector(c.u, co * v).addScaledVector(n, out), n};
}
int SerpentSkel::boneAt(double s) const {
  for (int i = static_cast<int>(seg.size()) - 1; i > 0; i--) if (s <= joint[i]) return i;
  return 0;
}
SerpentSkel& skelOf(const Skel& s) {
  const SerpentRef* r = s.kept.find<SerpentRef>();
  if (!r) throw Refused("not a skeleton that serpent() made");
  return *r->of;
}

Skel serpent(const SerpentBuild& b) {
  const int n = b.joints;
  const double long_ = b.long_, ds = long_ / FINE;
  const Course rest = b.rest ? b.rest : ringed(long_, 0.9, [&](double f) { const Radius g = b.girth(f); return max(g.x, g.y); });
  SerpentSkel k;
  k.long_ = long_, k.chin = b.chin, k.style = b.style;
  for (int i = 0; i <= FINE; i++) k.girth.push_back(b.girth(static_cast<double>(i) / FINE).v());
  // from the tail forward how high it is, then from the head back where it is
  Doubles high(FINE + 1);
  for (int i = FINE - 1; i >= 0; i--) high[i] = high[i + 1] + sin(rest((i + 0.5) * ds)[1] * DEG) * ds;
  List<Vec3> at;
  Vec3 p;
  for (int i = 0; i <= FINE; i++) {
    at.push_back({p.x, k.girth[i][2] + high[i], p.z});
    if (i == FINE) break;
    const auto [yaw, pitch] = rest((i + 0.5) * ds);
    p.addScaledVector(heading(yaw, 0), -cos(pitch * DEG) * ds);
  }
  double mass = 0, z = 0;
  for (int i = 0; i <= FINE; i++) { const double m = k.girth[i][0] * k.girth[i][1]; mass += m, z += m * at[i].z; }
  for (Vec3& q : at) q.z -= z / mass;
  // (its back carried on from the tail: that is what lies on the ground)
  List<Vec3> way;
  for (int i = FINE; i >= 0; i--) way.push_back((at[max(0, i - 1)] - at[min(FINE, i + 1)]).normalize());
  List<Vec3> up = backs(way, 0, 9);
  std::ranges::reverse(way), std::ranges::reverse(up);
  for (int i = 0; i <= FINE; i++) {
    const Place& q = k.fine.emplace_back(Place{at[i], way[i], up[i], across(up[i], way[i]).normalize()});
    for (const Vec3* v : {&q.p, &q.d, &q.u, &q.x}) k.flat.insert(k.flat.end(), {v->x, v->y, v->z});
  }
  // the joints: as far apart as each other, from the end of the tail to the head
  List<Vec3> J;
  for (int i = 0; i <= n; i++) k.joint.push_back(long_ * (1 - static_cast<double>(i) / n)), J.push_back(k.place(k.joint[i]).p);
  for (int i = 0; i < n; i++) k.seg.push_back(J[i].distanceTo(J[i + 1]));
  // the middle of its weight
  int w = 0;
  if (b.root) w = static_cast<int>(floor((1 - *b.root) * n));
  else {
    const Doubles own = mapped(k.joint, [&](double v) { return squared(k.thick(v)); });
    double all = 0, so = own[0];
    for (double v : own) all += v;
    while (w < n - 2 && so < all / 2) so += own[++w];
  }
  const int m = k.mid = std::clamp(w, 2, n - 3), neck = min(b.neck, n - m - 2), tail = min(b.tail, m);
  k.spine = filled(n, [&](int i) -> Str {
    if (i == m) return "Body";
    if (i > m) return i >= n - neck ? "Neck" + std::to_string(i - (n - neck) + 1) : "Fore" + std::to_string(i - m);
    return i < tail ? "Tail" + std::to_string(tail - i) : "Aft" + std::to_string(m - i);
  });
  Skel s;
  const Vec3 root = J[m].clone().lerp(J[m + 1], 0.5);
  s.bone("Body", nullptr, {root.x, 0, root.z});
  for (int i = m + 1; i < n; i++) s.bone(k.spine[i], k.spine[i - 1], J[i].toArray());
  s.bone("Head", k.spine[n - 1], J[n].toArray());
  for (int i = m - 1; i >= 0; i--) s.bone(k.spine[i], k.spine[i + 1], J[i + 1].toArray());
  k.ribs.resize(n);
  if (b.ribs) for (int i = n - 1, r = 1; i >= 0; i--) {
    const double f = (k.joint[i] + k.joint[i + 1]) / 2 / long_;
    if (f >= (*b.ribs)[0] && f <= (*b.ribs)[1]) s.bone(k.ribs[i] = "Rib" + std::to_string(r++), k.spine[i], J[i].clone().lerp(J[i + 1], 0.5).toArray());
  }
  const Vec3& h = J[n];
  const auto on = [&](const V3& q) { return V3{q[0], h.y + q[1], h.z + q[2]}; };
  if (b.jaw) s.bone("Jaw", "Head", on(*b.jaw));
  if (b.eye) s.pair("Eye", "Head", on(*b.eye)).pair("Lid", "Head", on(*b.eye));
  for (int i = 0; i < n; i++) {
    const Vec3 q = (J[i + 1] - J[i]).normalize();
    Vec3 u = k.place((k.joint[i] + k.joint[i + 1]) / 2).u;
    k.turned.push_back(frame(q, u.addScaledVector(q, -u.dot(q)).normalize()).invert());
  }
  const auto spine = [&](int from, int to) { return List<Str>(k.spine.begin() + from, k.spine.begin() + to); };
  s.roles = {.front = spine(m + 1, n - neck), .back = spine(tail, m), .neck = spine(n - neck, n), .head = "Head", .jaw = b.jaw ? "Jaw" : "", .tail = spine(0, tail), .eye = b.eye ? "Eye" : "", .lid = b.eye ? "Lid" : ""};
  std::ranges::reverse(s.roles.back), std::ranges::reverse(s.roles.tail);
  keep(s, std::move(k));
  return s;
}

// ---- how it lies -------------------------------------------------------------------------------------------------------------------------------
Track::Track(const Fn<double(double q)>& way, double round) : x(FINE + 1), z(FINE + 1), round(round) {
  for (int i = 0; i < FINE; i++) {
    const double a = way((i + 0.5) / FINE) * DEG;
    x[i + 1] = x[i] + sin(a) / FINE;
    z[i + 1] = z[i] + cos(a) / FINE;
  }
  ahead = z[FINE];
}
V2 Track::at(double s) const {
  const double q = s / round, r = floor(q), f = (q - r) * FINE;
  const int i = min(FINE - 1, static_cast<int>(floor(f)));
  const double t = f - i;
  return {(x[i] + (x[i + 1] - x[i]) * t + r * x[FINE]) * round, (z[i] + (z[i + 1] - z[i]) * t + r * z[FINE]) * round};
}

Line::Line(const SerpentSkel& skel) : skel(skel), style(skel.style), long_(skel.long_), n(static_cast<int>(skel.spine.size())), yaw(n), pitch(n), roll(n), fat(n), pin{skel.mid, 0, 0} {}
Line& Line::wave(const LineWave& o) {
  return bend([&](double s) { return o.swing * (o.much ? o.much(s) : 1) * sin(TAU * (s / o.long_ - o.at)); });
}
Line& Line::swell(double s0, double much, double wide) {
  return each([&](double s, int i) { fat[i] += much * exp(-squared((s - s0) / wide)); });
}
Line& Line::steady(double long_, double k, double to) {
  return each([&](double s, int i) { yaw[i] = lerp(yaw[i], to, k * (1 - smoothstep(0, long_, s))); });
}
Line& Line::rear(double k, const Rear& o) {
  const double L = orElse(o.long_, style.rear), lean = orElse(o.lean, style.lean);
  return each([&](double s, int i) {
    const double q = 1 - s / L;
    if (q <= 0) return;
    const double on = smoothstep(0, 0.46, q), over = smoothstep(o.top, 1.02, q);
    pitch[i] += k * (o.high * on + lean * smoothstep(0.3, 0.6, q)) * (1 - over);
    yaw[i] = lerp(yaw[i], o.way + o.bow * sin(TAU * o.bows * q) * on * (1 - over * 0.8), k * smoothstep(0, 0.35, q));
  });
}
Line& Line::coil(const Coil& o) {
  const double least = skel.thick(long_ * 0.45) * 0.85, in = orElse(o.in, style.coil[0]), out = orElse(o.out, style.coil[1]);
  const auto r = [&](double s) { return max(least, skel.thick(s)) * (o.r ? o.r(s / long_) : lerp(in, out, smoothstep(o.neck, long_ * 0.9, s))); };
  double turn = 0;
  for (int i = n - 1; i >= 0; i--) {
    const double s = (skel.joint[i] + skel.joint[i + 1]) / 2, k = skel.seg[i] / r(s) / DEG;
    yaw[i] = o.ahead - o.way * (turn + (s > o.neck ? k / 2 : 0));
    if (s > o.neck) turn += k * smoothstep(o.neck, o.neck + 0.15, s);
  }
  return *this;
}
Line& Line::to(const Of<double(double s)>& k, const Fn<void(Line& l)>& draw) {
  if (k.isValue() && k.value() == 0) return *this;
  Line b(skel);
  draw(b);
  over = b.over;
  return each([&](double s, int i) {
    const double v = k(s);
    yaw[i] = lerp(yaw[i], b.yaw[i], v), pitch[i] = lerp(pitch[i], b.pitch[i], v), roll[i] = lerp(roll[i], b.roll[i], v), fat[i] = lerp(fat[i], b.fat[i], v);
  });
}
Line::Plan Line::plan(const Doubles* flat) const {
  Plan p{Doubles(n + 1), Doubles(n + 1)};
  auto& [x, z] = p;
  const int j = pin.j;
  x[j] = pin.x, z[j] = pin.z;
  const auto step = [&](int i) { return skel.seg[i] * (flat ? (*flat)[i] : cos(pitch[i] * DEG)); };
  for (int i = j; i < n; i++) { const double a = yaw[i] * DEG, l = step(i); x[i + 1] = x[i] + sin(a) * l, z[i + 1] = z[i] + cos(a) * l; }
  for (int i = j - 1; i >= 0; i--) { const double a = yaw[i] * DEG, l = step(i); x[i] = x[i + 1] - sin(a) * l, z[i] = z[i + 1] - cos(a) * l; }
  return p;
}
Line& Line::centre(double x, double z, double k) {
  const Plan p = plan();
  double m = 0, cx = 0, cz = 0;
  for (int j = 0; j <= n; j++) { const double w = squared(skel.thick(skel.joint[j])); m += w, cx += w * p.x[j], cz += w * p.z[j]; }
  return move((x - cx / m) * k, (z - cz / m) * k);
}
Line& Line::hold(double s) {
  const V2 at = spot(s);
  pin = {jointAt(s), at[0], at[1]};
  return *this;
}
Line& Line::turn(double deg) {
  const double c = cos(deg * DEG), s = sin(deg * DEG), x = pin.x, z = pin.z;
  pin.x = x * c + z * s;
  pin.z = z * c - x * s;
  return bend([&](double) { return deg; });
}
Line& Line::move(double x, double z) {
  pin.x += x, pin.z += z;
  return *this;
}
Line& Line::mirror() {
  pin.x = -pin.x;
  for (double& v : yaw) v *= -1;
  for (double& v : roll) v *= -1;
  return *this;
}
int Line::jointAt(double s) const { return static_cast<int>(clamp(round((1 - s / long_) * n), 0, n)); }
V2 Line::spot(double s) const {
  const Plan p = plan();
  const int j = jointAt(s);
  return {p.x[j], p.z[j]};
}
Line& Line::follow(const Fn<V2(double s)>& at, double s) {
  const V2 middle = at(s);
  const auto walk = [&](int from, int way) {
    double q = s;
    V2 p = middle;
    for (int i = from; i >= 0 && i < n; i += way) {
      double e = q + way * skel.seg[i];
      for (int k = 0; k < 6; k++) { const V2 P = at(e); e += way * (skel.seg[i] - hypot(P[0] - p[0], P[1] - p[1])); }
      const V2 P = at(e);
      yaw[i] = atan2(way * (P[0] - p[0]), way * (P[1] - p[1])) / DEG;
      q = e, p = P;
    }
  };
  walk(skel.mid, 1);
  walk(skel.mid - 1, -1);
  pin = {skel.mid, middle[0], middle[1]};
  return *this;
}
Line& Line::along(Fn<V3(double s)> at, Fn<V3(double s)> up, Opt<double> from) {
  course = {std::move(at), std::move(up), orElse(from, long_ * 0.5)};
  return *this;
}

/** How high each joint is: on the ground, over what it crosses, and up from there where it rises. */
Doubles Line::heights(const Doubles& x, const Doubles& z) const {
  Doubles Y(n + 1);
  const auto risen = [&] { for (double& v : Y) v += y; return Y; };
  if (float_) {
    for (int j = pin.j; j < n; j++) Y[j + 1] = Y[j] + skel.seg[j] * sin(pitch[j] * DEG);
    for (int j = pin.j; j > 0; j--) Y[j - 1] = Y[j] - skel.seg[j - 1] * sin(pitch[j - 1] * DEG);
    return risen();
  }
  // (twice as many places as joints, or a body goes through another between two of them)
  const int N = 2 * n + 1;
  Doubles px(N), pz(N), r(N), a(N), H(N), floor(N);
  for (int q = 0; q < N; q++) {
    const int i = q >> 1;
    const bool h = q & 1;
    px[q] = h ? (x[i] + x[i + 1]) / 2 : x[i];
    pz[q] = h ? (z[i] + z[i + 1]) / 2 : z[i];
    a[q] = h ? (skel.joint[i] + skel.joint[i + 1]) / 2 : skel.joint[i];
    r[q] = skel.thick(a[q]);
    H[q] = floor[q] = lerp(skel.chin, skel.wide(a[q])[2], smoothstep(0, 0.12, a[q]));
  }
  const double slope = 0.62, one = long_ / n / 2;
  const auto o = [&](int k) { return over > 0 ? k : N - 1 - k; };
  bool crossed = false;
  for (int k = 0; k < N; k++) {
    const int q = o(k);
    double h = H[q];
    for (int e = 0; e < k; e++) {
      const int w = o(e);
      const double R = (r[q] + r[w]) * 0.95, dx = px[q] - px[w], dz = pz[q] - pz[w];
      if (dx > R || dx < -R || dz > R || dz < -R || abs(a[q] - a[w]) < 2.4 * (r[q] + r[w])) continue;
      const double d2 = dx * dx + dz * dz;
      if (d2 < R * R) h = max(h, H[w] + sqrt(R * R - d2)), crossed = true;
    }
    if (k) h = max(h, H[o(k - 1)] - slope * one);
    H[q] = h;
    for (int e = k - 1; e >= 0; e--) {
      const double need = H[o(e + 1)] - slope * one;
      if (H[o(e)] >= need) break;
      H[o(e)] = need;
    }
  }
  if (crossed) for (int pass = 0; pass < 3; pass++) {
    double was = H[0];
    for (int q = 1; q < N - 1; q++) { const double v = H[q]; H[q] = max(floor[q], (was + 2 * v + H[q + 1]) / 4), was = v; }
  }
  for (int j = 0; j <= n; j++) Y[j] = H[2 * j];
  bool up = false;
  for (int j = 0; j < n; j++) {
    if (!(pitch[j] > 0.01) && !up) continue;
    const double y = Y[j] + skel.seg[j] * sin(pitch[j] * DEG);
    up = y > H[2 * j + 2] + 1e-5;
    if (up) Y[j + 1] = y;
  }
  up = false;
  for (int j = max(pin.j, static_cast<int>(round(n * 0.6))); j > 0; j--) {
    if (!(pitch[j - 1] < -0.01) && !up) continue;
    const double y = Y[j] - skel.seg[j - 1] * sin(pitch[j - 1] * DEG);
    up = y > H[2 * j - 2] + 1e-5;
    if (up) Y[j - 1] = max(Y[j - 1], y);
  }
  return risen();
}
List<Vec3> Line::joints() const {
  List<Vec3> out(n + 1);
  if (course.at) {
    const int j0 = jointAt(course.from);
    out[j0] = Vec3(course.at(skel.joint[j0]));
    for (int way : {1, -1}) {
      double s = skel.joint[j0];
      for (int j = j0; way > 0 ? j < n : j > 0; j += way) {
        const double l = skel.seg[way > 0 ? j : j - 1];
        double e = s - way * l;
        for (int k = 0; k < 7; k++) e -= way * (l - Vec3(course.at(e)).distanceTo(out[j]));
        out[j + way] = Vec3(course.at(e)).sub(out[j]).setLength(l).add(out[j]);
        s = e;
      }
    }
    for (Vec3& q : out) q.x += pin.x, q.y += y, q.z += pin.z;
    return out;
  }
  Doubles flat = mapped(pitch, [](double v) { return cos(v * DEG); });
  Plan P = plan(&flat);
  Doubles Y = heights(P.x, P.z);
  for (int pass = 0; pass < 2; pass++) {
    for (int i = 0; i < n; i++) { const double e = clamp((Y[i + 1] - Y[i]) / skel.seg[i], -0.995, 0.995); flat[i] = sqrt(1 - e * e); }
    P = plan(&flat);
    if (!pass) Y = heights(P.x, P.z);
  }
  for (int j = 0; j <= n; j++) out[j].set(P.x[j], Y[j], P.z[j]);
  return out;
}

void Line::set(APose& p) {
  const int m = skel.mid;
  const List<Vec3> J = joints(), d = filled(n, [&](int i) { return (J[i + 1] - J[i]).normalize(); });
  List<Vec3> u = course.up ? filled(n, [&](int i) {
    Vec3 v(course.up((skel.joint[i] + skel.joint[i + 1]) / 2));
    return v.addScaledVector(d[i], -v.dot(d[i])).normalize();
  }) : backs(d, m);
  // the head, and the neck turned after it so far as it is turned about itself
  const Vec3& last = d[n - 1];
  const double left = (face.left ? *face.left : atan2(last.x, last.z) / DEG) + nod.left, up = (face.up ? *face.up : clamp(asin(last.y) / DEG, -70, 70) * 0.35) + nod.up, tilt = orElse(face.tilt, 0.0) + nod.tilt;
  const Quat head = Quat().setFromAxisAngle(UP, left * DEG).multiply(Quat().setFromAxisAngle({1, 0, 0}, -up * DEG)).multiply(Quat().setFromAxisAngle({0, 0, 1}, -tilt * DEG));
  Vec3 crown = UP;
  crown.applyQuaternion(head);
  crown.addScaledVector(last, -crown.dot(last));
  if (crown.lengthSq() > 0.12) {
    const double a = about(last, u[n - 1], crown.normalize());
    const int k = min(9, n - m - 1);
    for (int i = 0; i < k; i++) u[n - 1 - i].applyAxisAngle(d[n - 1 - i], a * smoothstep(0, 1, 1 - (i + 0.5) / k));
  }
  List<Quat> Q = filled(n, [&](int i) {
    if (roll[i]) u[i].applyAxisAngle(d[i], roll[i] * DEG);
    return frame(d[i], u[i]).multiply(skel.turned[i]);
  });
  const auto put = [&](const Str& bone, const Quat& q) { const Quat* own = p.turns.get(bone); p.turns.set(bone, own ? q * *own : q); };
  const auto from = [&](const Quat& a, const Quat& b) { return Quat(a).invert().multiply(b); };
  const Vec3 &root = p.skel.at[0], at = (p.skel.where(skel.spine[m + 1]) - root).applyQuaternion(Q[m]).negate().add(J[m + 1]);
  p.x += at.x - root.x;
  p.y += at.y - root.y;
  p.z += at.z - root.z;
  // (what the pose has turned the body by is the body's alone: the rest of the line stays where it lies)
  if (const Quat* own = p.turns.get("Body")) Q[m].multiply(*own);
  p.turns.set("Body", Q[m]);
  for (int i = m + 1; i < n; i++) put(skel.spine[i], from(Q[i - 1], Q[i]));
  for (int i = m - 1; i >= 0; i--) put(skel.spine[i], from(Q[i + 1], Q[i]));
  put("Head", from(Q[n - 1], head));
  for (int i = 0; i < n; i++) if (const double v = 1 + fat[i]; !skel.ribs[i].empty() && abs(v - 1) > 1e-4) grow(p, skel.ribs[i], {v, v, v});
  if (p.skel.has("Tongue")) {
    const double o = clamp(tongue, 0, 1.2);
    grow(p, "Tongue", {lerp(0.7, 1, o), 1, max(0.04, o)});
    p.turn("Tongue", -lick * 0.35).turn("Tongue2", -lick * 0.65).both("Fork", -lick * 0.3, 6 * o);
  }
  if (style.show) style.show(p, *this);
}

void grow(APose& p, std::string_view bone, const V3& by) {
  if (!p.skel.has(bone)) return;
  const V3* w = p.scales.get(bone);
  p.scales.set(bone, w ? V3{(*w)[0] * by[0], (*w)[1] * by[1], (*w)[2] * by[2]} : by);
}
Fn<V3(double s)> drawn(double long_, double s0, const V3& p0, const Fn<V3(double s)>& way) {
  constexpr int n = 160;
  const double ds = long_ / n;
  const int i0 = static_cast<int>(round(s0 / ds));
  const auto made = std::make_shared<List<V3>>(n + 1);
  List<V3>& P = *made;
  P[i0] = p0;
  for (int w : {1, -1}) for (int i = i0; w > 0 ? i < n : i > 0; i += w) {
    const V3 d = way((i + w / 2.0) * ds), &q = P[i];
    const double l = (ds * w) / either(hypot(d[0], d[1], d[2]), 1);
    P[i + w] = {q[0] - d[0] * l, q[1] - d[1] * l, q[2] - d[2] * l};
  }
  return [ds, line = std::shared_ptr<const List<V3>>(made)](double s) -> V3 {
    const double f = s / ds;
    const int i = static_cast<int>(clamp(floor(f), 0, n - 1));
    const double t = f - i;
    const V3 &a = (*line)[i], &b = (*line)[i + 1];
    return {a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t};
  };
}
Line lying(APose& p, double t, double u) {
  p.through = true;
  p.jaw(0);
  Line l(skelOf(p.skel));
  l.t = t, l.u = u;
  return l;
}
Line& ease(Line& l, double at, double much, double head) {
  const auto& e = l.style.ease;
  l.wave({.swing = e.swing * much, .long_ = e.wave, .at = at - e.at, .much = [&](double s) { return smoothstep(-0.05, 0.42, s) * (1 - 0.25 * smoothstep(l.long_ * 0.75, l.long_, s)); }});
  return carry(l.centre(), l.style.carry * head);
}
Line& carry(Line& l, double high, double long_) {
  const double a = clamp((high / long_) * 2.6, 0, 1.1) / DEG;
  return l.lift([&](double s) { return a * smoothstep(long_, long_ * 0.7, s) * (1 - smoothstep(long_ * 0.55, 0, s) * 1.25); });
}
Line& glide(Line& l, double swing, double stride, double u, double steady) {
  Track t([&](double q) { return swing * sin(TAU * q); }, 1);
  t.round = stride / t.ahead;
  return l.follow(t, u * t.round).move(0, -u * stride).steady(steady, 0.75);
}
Line& coiled(Line& l, double k, const Coil& o, double late) {
  const auto draw = [&](Line& b) { b.coil(o); };
  if (late) l.to([&](double s) { return smoothstep(0, 1, clamp(k * (1 + abs(late)) - abs(late) * (late > 0 ? 1 - s / l.long_ : s / l.long_), 0, 1)); }, draw);
  else l.to(k, draw);
  return l.centre();
}
Line& flick(Line& l, double t, const List<double>& at) {
  for (double a : at) if (const double k = hold(t, a, a + 0.1, a + 0.42, a + 0.55); k > 0) l.tongue = max(l.tongue, k), l.lick += 30 * k * wave((t - a) / 0.22);
  return l;
}
Line& gulp(Line& l, double k, double much, double to) {
  return k <= 0 || k >= 1 ? l : l.swell(lerp(0.02, to, k), much * smoothstep(0, 0.12, k) * (1 - smoothstep(0.7, 1, k)), 0.13);
}

}  // namespace fx::animals::serpents
