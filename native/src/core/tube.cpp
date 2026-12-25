#include "tube.h"

#include "math.h"

namespace fx {

namespace {

constexpr int CH = 9;  // cx cy cz r0² r1² r2² r3² e eb

/** The point of a ring at an angle whose cosine, sine and their logarithms are the four numbers from `at`. */
Vec3 onRing(const Ring& ring, const Vec3& u, const Vec3& v, const double* at) {
  const double c = at[0], s = at[1], p = 2 / (s >= 0 ? ring.e : ring.eb);
  const V4& r = ring.r;
  const Vec3& m = ring.c;
  const double a = c >= 0 ? r[0] * (p == 1 ? c : exp(p * at[2])) : r[1] * (p == 1 ? c : -exp(p * at[2]));
  const double b = s >= 0 ? r[2] * (p == 1 ? s : exp(p * at[3])) : r[3] * (p == 1 ? s : -exp(p * at[3]));
  return Vec3(m.x + u.x * a + v.x * b, m.y + u.y * a + v.y * b, m.z + u.z * a + v.z * b);
}

}  // namespace

Angles angles(double theta) {
  Angles out;
  for (int k = 0; k < 3; k++) {
    const double a = theta + (k == 0 ? 0 : k == 1 ? 4e-3 : -4e-3), c = cos(a), s = sin(a);
    out[k * 4] = c;
    out[k * 4 + 1] = s;
    out[k * 4 + 2] = log(abs(c));
    out[k * 4 + 3] = log(abs(s));
  }
  return out;
}

Tube::Tube(Str name_, const Vec3& axis_, const Vec3& u_, const Vec3& v_, List<TubeKeyDef> keys_, const Named<double>& marksS, SkinFn skinAt_, bool smooth_)
    : name(std::move(name_)), axis(axis_), u(u_), v(v_), keys(std::move(keys_)), skinAt(std::move(skinAt_)), smooth(smooth_) {
  n = static_cast<int>(keys.size());
  st.resize(n);
  data.resize(n * CH);
  tang.resize(n * CH);
  for (int i = 0; i < n; i++) {
    const TubeKeyDef& k = keys[i];
    st[i] = k.s;
    double* o = &data[i * CH];
    for (int q = 0; q < 3; q++) o[q] = k.c[q];
    for (int q = 0; q < 4; q++) o[3 + q] = k.r[q] * k.r[q];
    o[7] = k.e.value_or(2);
    o[8] = k.eb ? *k.eb : k.e.value_or(2);
  }
  s0 = st[0];
  s1 = st[n - 1];
  length = s1 - s0;
  poleStart = data[3] == 0 && data[5] == 0;
  poleEnd = data[(n - 1) * CH + 3] == 0 && data[(n - 1) * CH + 5] == 0;
  // Monotone (PCHIP) tangents: smooth, and never overshoot a key.
  for (int ch = 0; ch < CH; ch++) {
    const auto v = [&](int j) { return data[j * CH + ch]; };
    for (int i = 0; i < n; i++) {
      double m;
      if (i == 0) m = (v(1) - v(0)) / (st[1] - st[0]);
      else if (i == n - 1) m = (v(n - 1) - v(n - 2)) / (st[n - 1] - st[n - 2]);
      else {
        const double h0 = st[i] - st[i - 1];
        const double h1 = st[i + 1] - st[i];
        const double d0 = (v(i) - v(i - 1)) / h0;
        const double d1 = (v(i + 1) - v(i)) / h1;
        if (d0 * d1 <= 0) m = 0;
        else {
          const double w1 = 2 * h1 + h0;
          const double w2 = h1 + 2 * h0;
          m = (w1 + w2) / (w1 / d0 + w2 / d1);
        }
      }
      tang[i * CH + ch] = m;
    }
  }
  // The same curve as a spline: its bend is continuous as well as its slope. Not at the ends, where a tube closes
  // over a pole and a spline would swing wide of the rings.
  if (smooth && n > 6) {
    const auto h = [&](int i) { return st[i + 1] - st[i]; };
    Doubles a(n), b(n), M(n);
    for (int ch = 0; ch < CH; ch++) {
      const auto v = [&](int j) { return data[j * CH + ch]; };
      // (second derivatives, none at either end: the usual three-term system, solved down and back up)
      for (int i = 1; i < n - 1; i++) {
        const double d = 2 * (h(i - 1) + h(i)) - h(i - 1) * (i > 1 ? a[i - 1] : 0);
        a[i] = h(i) / d;
        b[i] = (6 * ((v(i + 1) - v(i)) / h(i) - (v(i) - v(i - 1)) / h(i - 1)) - h(i - 1) * (i > 1 ? b[i - 1] : 0)) / d;
      }
      M[n - 1] = 0;
      for (int i = n - 2; i >= 1; i--) M[i] = b[i] - a[i] * M[i + 1];
      M[0] = 0;
      for (int i = 3; i < n - 3; i++) tang[i * CH + ch] = (v(i + 1) - v(i)) / h(i) - (h(i) * (2 * M[i] + M[i + 1])) / 6;
    }
  }
  for (const auto& [k, s] : marksS) marks[k] = tOf(s);
}

double Tube::m(std::string_view mark, double ds) const {
  const double* t = marks.find(mark);
  if (!t) throw Refused("Tube " + name + " has no mark \"" + Str(mark) + "\"");
  return clamp(*t + ds / length, 0, 1);
}

Ring Tube::ring(double t) const {
  const double s = s0 + clamp(t, 0, 1) * length;
  int i = 0;
  while (i < n - 2 && s > st[i + 1]) i++;
  const double h = st[i + 1] - st[i];
  const double x = (s - st[i]) / h;
  const double x2 = x * x;
  const double x3 = x2 * x;
  const double h00 = 2 * x3 - 3 * x2 + 1;
  const double h10 = (x3 - 2 * x2 + x) * h;
  const double h01 = -2 * x3 + 3 * x2;
  const double h11 = (x3 - x2) * h;
  const double *d0 = &data[i * CH], *d1 = d0 + CH, *m0 = &tang[i * CH], *m1 = m0 + CH;
  double f[CH];
  for (int ch = 0; ch < CH; ch++) f[ch] = h00 * d0[ch] + h10 * m0[ch] + h01 * d1[ch] + h11 * m1[ch];
  Ring out;
  out.c.set(f[0], f[1], f[2]);
  for (int q = 0; q < 4; q++) out.r[q] = sqrt(max(0.0, f[3 + q]));
  out.e = f[7];
  out.eb = f[8];
  out.s = s;
  return out;
}

Vec3 Tube::ringPoint(const Ring& ring, const Vec3& u, const Vec3& v, double theta) {
  const double c = cos(theta), s = sin(theta);
  const double at[4] = {c, s, log(abs(c)), log(abs(s))};
  return onRing(ring, u, v, at);
}

Vec3 Tube::point(const Ring& ring, double theta) const {
  Vec3 out = ringPoint(ring, u, v, theta);
  if (relief) relief(out);
  return out;
}

/** The same, by an angle worked out before (`angles`, four numbers of it). */
Vec3 Tube::pointAt(const Ring& ring, const double* at) const {
  Vec3 out = onRing(ring, u, v, at);
  if (relief) relief(out);
  return out;
}

Rings Tube::rings(double t) const {
  const double et = 2e-3;
  return {t, ring(t), ring(max(0.0, t - et)), ring(min(1.0, t + et))};
}

void Tube::surfOn(const Rings& r, const Angles& a, Vec3& outP, Vec3& outN) const {
  const Ring& ring = r.own;
  outP = pointAt(ring, &a[0]);
  Vec3 on = pointAt(ring, &a[4]), back = pointAt(ring, &a[8]), before = pointAt(r.before, &a[0]), after = pointAt(r.after, &a[0]);
  on.sub(back);       // d/dtheta
  after.sub(before);  // d/dt
  outN.crossVectors(on, after);
  const double len = outN.length();
  Vec3 radial = outP;
  radial.sub(ring.c);
  if (len < 1e-10 || radial.lengthSq() < 1e-10) {
    // At a pole: the normal is the axis, pointing away from the tube body.
    outN = axis;
    outN.multiplyScalar(r.t < 0.5 ? -1 : 1);
    return;
  }
  outN.multiplyScalar(1 / len);
  if (outN.dot(radial) < 0) outN.negate();
}

Doubles Tube::stations(double from, double to, const Of<double(double)>& density) const {
  Doubles out{from}, cuts{from};
  for (int i = 0; i < n; i++) {
    const double t = tOf(st[i]);
    if (t > from + 1e-4 && t < to - 1e-4) cuts.push_back(t);
  }
  cuts.push_back(to);
  for (size_t i = 0; i + 1 < cuts.size(); i++) {
    const double a = cuts[i];
    const double b = cuts[i + 1];
    const bool startPole = poleStart && a <= 1e-6;
    const bool endPole = poleEnd && b >= 1 - 1e-6;
    const double dens = density((a + b) / 2);
    double rows = max(1.0, round((b - a) * dens));
    if (startPole || endPole) rows = max(3.0, rows + 1);
    for (int j = 1; j <= rows; j++) {
      double k = j / rows;
      if (startPole) k = k * k;
      else if (endPole) k = 1 - (1 - k) * (1 - k);
      out.push_back(a + (b - a) * k);
    }
  }
  return out;
}

Tube Tube::mirror(Str name) const {
  const bool swapU = abs(u.x) > 0.5;
  const bool swapV = abs(v.x) > 0.5;
  List<TubeKeyDef> other = keys;
  for (TubeKeyDef& k : other) {
    if (swapU) std::swap(k.r[0], k.r[1]);
    if (swapV) std::swap(k.r[2], k.r[3]);
    k.c[0] = -k.c[0];
    const Opt<double> e = k.e, eb = k.eb;
    k.e = swapV ? (eb ? eb : e) : e;
    k.eb = swapV ? e : eb;
  }
  Vec3 way = axis;
  way.x = -way.x;
  Tube t(std::move(name), way, u, v, std::move(other), {}, [src = skinAt](double s, Skin& out) -> Skin& { return skinMirror(out, src(s, out)); }, smooth);
  t.marks = marks;
  if (relief)
    t.relief = [of = relief](Vec3& p) {
      p.x = -p.x;
      of(p);
      p.x = -p.x;
    };
  return t;
}

}  // namespace fx
