#include "drape.h"

#include "../body/shoulder.h"
#include "../core/prims.h"
#include "util.h"

namespace fx::parts {

namespace {
constexpr int NA = 144, NE = 88, NS = 100;
constexpr double DS = 0.004;
}  // namespace

Drape::Drape(Ctx& ctx, double gap, double arm, double from) : c(&ctx), line(NA * NS * 3) {
  const Dims& d = c->d;
  const Tube &torso = c->t.torso, &tube = c->t.armL;
  const double Y0 = d.shoulderY - 0.05, E0 = -62 * DEG, E1 = 86 * DEG;
  Doubles map(NA * NE);
  // how far out the cloth is, by direction and elevation from a point between the shoulders
  const auto to = [&](const Vec3& p) -> V3 {
    const double y = p.y - Y0, h = hyp(p.x, p.z);
    return {(atan2(p.z, p.x) / TAU) * NA, ((atan2(y, h) - E0) / (E1 - E0)) * (NE - 1), hyp(h, y)};
  };
  const auto tri = [&](const V3& a, const V3& b, const V3& e) {
    const auto wrap = [&](double x) { return x - NA * round((x - a[0]) / NA); };
    const double ba = wrap(b[0]), ea = wrap(e[0]);
    const double det = (ba - a[0]) * (e[1] - a[1]) - (ea - a[0]) * (b[1] - a[1]), lo = min(a[0], ba, ea), hi = max(a[0], ba, ea);
    if (abs(det) < 1e-9 || hi - lo > NA / 4) return;
    for (int j = toInt(max(0, ceil(min(a[1], b[1], e[1])))); j <= min(NE - 1, max(a[1], b[1], e[1])); j++)
      for (int i = toInt(ceil(lo)); i <= hi; i++) {
        const double u = ((i - a[0]) * (e[1] - a[1]) - (ea - a[0]) * (j - a[1])) / det, v = ((ba - a[0]) * (j - a[1]) - (i - a[0]) * (b[1] - a[1])) / det;
        if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
        const int o = j * NA + (((i % NA) + NA) % NA);
        const double q = a[2] + u * (b[2] - a[2]) + v * (e[2] - a[2]);
        if (q > map[o]) map[o] = q;
      }
  };
  const auto grid = [&](int H, int W, const auto& at) {
    List<Opt<V3>> P;
    for (int i = 0; i <= H; i++) for (int j = 0; j <= W; j++) {
      const Opt<Vec3> p = at(i, j);
      P.push_back(p ? Opt<V3>(to(*p)) : std::nullopt);
    }
    for (int i = 0; i < H; i++) for (int j = 0; j < W; j++) {
      const auto &a = P[i * (W + 1) + j], &b = P[i * (W + 1) + j + 1], &e = P[(i + 1) * (W + 1) + j], &f = P[(i + 1) * (W + 1) + j + 1];
      if (!a || !b || !e || !f) continue;
      tri(*a, *b, *e);
      tri(*b, *f, *e);
    }
  };
  const double ta = torso.tOf(d.shoulderY - 0.3), tb = torso.tOf(d.shoulderY + from + 0.03);
  grid(44, 72, [&](int i, int j) -> Opt<Vec3> {
    Vec3 p, n;
    torso.surf(lerp(ta, tb, i / 44.0), (j / 72.0) * TAU, p, n);
    return p.addScaledVector(n, gap);
  });
  const ShoulderGrid& g = shoulderGrid(*c);
  const double a1 = tube.m("elbow");
  for (const double s : {1.0, -1.0}) {
    grid(g.H, g.W, [&](int i, int j) -> Opt<Vec3> {
      const int v = i * (g.W + 1) + j;
      if (g.past[v] > 0.002) return std::nullopt;
      Vec3 p = g.pos[v].clone().addScaledVector(g.nor[v], lerp(gap, arm, smoothstep(d.shX - 0.04, d.shX + 0.03, g.pos[v].x)));
      p.x *= s;
      return p;
    });
    grid(26, 28, [&](int i, int j) -> Opt<Vec3> {
      const double t = lerp(tube.tOf(d.shX), a1, i / 26.0);
      Vec3 p, n;
      tube.surf(t, (j / 28.0) * TAU, p, n);
      p.addScaledVector(n, arm);
      p.x *= s;
      return p;
    });
  }
  // it spans what is hollow, and does not follow every muscle
  for (int k = 0; k < 10; k++) {
    const Doubles was = map;
    for (int j = 1; j < NE - 1; j++) for (int i = 0; i < NA; i++) {
      const double l = was[j * NA + ((i + NA - 1) % NA)], r = was[j * NA + ((i + 1) % NA)], u = was[(j + 1) * NA + i], w = was[(j - 1) * NA + i];
      const int o = j * NA + i;
      if (l != 0 && r != 0 && u != 0 && w != 0) map[o] = max(map[o], (l + r + u + w) / 4);
    }
  }
  // each direction as a line down the cloth, by its length
  for (int i = 0; i < NA; i++) {
    const double a = (double(i) / NA) * TAU;
    bool on = false;
    int k = 0;
    double run = 0;
    Vec3 last;
    for (int j = NE - 1; j >= 0 && k < NS; j--) {
      const double r = map[j * NA + i], e = lerp(E0, E1, double(j) / (NE - 1));
      if (r == 0) continue;
      Vec3 q(r * cos(e) * cos(a), Y0 + r * sin(e), r * cos(e) * sin(a));
      const double top = d.shoulderY + from;
      if (!on) {
        if (q.y <= top) {
          if (last.y > top) q.lerpVectors(last, Vec3(q), (last.y - top) / (last.y - q.y));
          on = true;
          q.toArray(line, (i * NS + k++) * 3);
        }
        last.copy(q);
        continue;
      }
      const double len = q.distanceTo(last);
      while (k < NS && run + len >= k * DS) {
        const double f = len > 1e-9 ? (k * DS - run) / len : 0;
        for (int x = 0; x < 3; x++) line[(i * NS + k) * 3 + x] = float(lerp(last.getComponent(x), q.getComponent(x), f));
        k++;
      }
      run += len;
      last.copy(q);
    }
    for (; k < NS; k++) last.toArray(line, (i * NS + k) * 3);
  }
}

Vec3 Drape::raw(double phi, double s) const {
  const double u = mod(mod((phi / TAU) * NA, NA) + NA, NA), v = clamp(s / DS, 0, NS - 1.001);
  const int i = toInt(floor(u)), k = toInt(floor(v));
  const double fu = u - i, fv = v - k;
  Vec3 out;
  const auto take = [&](int a, int b, double w) {
    const int o = ((a % NA) * NS + b) * 3;
    out.x += w * line[o], out.y += w * line[o + 1], out.z += w * line[o + 2];
  };
  take(i, k, (1 - fu) * (1 - fv));
  take(i + 1, k, fu * (1 - fv));
  take(i, k + 1, (1 - fu) * fv);
  take(i + 1, k + 1, fu * fv);
  return out;
}
Vec3 Drape::normal(double phi, double s) const {
  const Vec3 A = raw(phi + 0.05, s).sub(raw(phi - 0.05, s));
  const Vec3 C = raw(phi, s + 0.006).sub(raw(phi, max(0, s - 0.006)));
  return Vec3().crossVectors(A, C).normalize();
}
Vec3 Drape::at(double phi, double s, double extra) const {
  Vec3 out = raw(phi, s);
  return extra != 0 ? out.addScaledVector(normal(phi, s), extra) : out;
}
Skin Drape::skin(const Vec3& v) const {
  const Dims& d = c->d;
  const Tube &torso = c->t.torso, &tube = c->t.armL;
  const body::ShoulderSkin& ss = c->shoulders();
  const double x = abs(v.x);
  Skin sk{};
  torso.skin(torso.tOf(v.y), sk);
  ss.torso(sk, v);
  const double k = smoothstep(0, 0.045, x - seamAt(d, atan2(v.y - d.shoulderY, v.z)));
  if (k > 0) {
    Skin w{};
    c->tube("arm", v.x < 0 ? Side::R : Side::L).skin(tube.tOf(x), w);
    ss.arm(w, v);
    for (int i = 0; i < BONE_COUNT; i++) sk[i] = float(sk[i] * (1 - k) + w[i] * k);
  }
  return sk;
}

Drape drape(Ctx& c, double gap, double arm, double from) { return Drape(c, gap, arm, from); }

void drapeSheet(Ctx& c, const Str& channel, const Drape& dr, const Fn<double(double phi)>& s0, const Fn<double(double phi)>& s1, const Fn<double(double phi, double v)>& extra, const DrapeOpts& o) {
  const int rows = c.n(o.rows), cols = c.n(o.cols);
  const double lip = o.lip;
  const int all = rows + (lip != 0 ? 1 : 0);
  sheet(c.m(channel), all, cols, [&](double u, double v, Vec3& out) {
    const double phi = drapePhi(u), i = round(v * all), k = min(1, i / rows);
    out = dr.at(phi, lerp(s0(phi), s1(phi), k), extra(phi, k) - (i > rows ? lip : 0));
  }, [&](const Vec3& p) { return dr.skin(p); }, [&](const Vec3& p) { return Vec3(p.x, (p.y - c.d.shoulderY) + 0.12, p.z); }, true);
}

}  // namespace fx::parts
