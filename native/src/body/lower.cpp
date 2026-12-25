#include "lower.h"

#include <iterator>

#include "../core/math.h"
#include "../core/seat.h"
#include "../core/solid.h"
#include "../parts/types.h"

namespace fx::body {

namespace {

/** One row of the left side, front to back round the outside: n + 1 points, each with its weights. */
struct Row {
  Floats p;
  List<Skin> s;
  /** A point inside, for which way is out. */
  Vec3 c;
};
using Rows = List<Row>;

constexpr Vec3 Z(0, 0, 1), NZ(0, 0, -1);

/** `k` steps down a line whose size runs from `a` to `b`: how far along each one ends, of the whole (the last 1). */
Doubles steps(int k, double a, double b) {
  Doubles out;
  double at = 0;
  for (int i = 0; i < k; i++) out.push_back(at += lerp(a, b, (i + 0.5) / k));
  for (double& v : out) v /= at;
  return out;
}

void seamless(Sink& sink, int base, int R, int C, int n, int parted, const Floats& P);

}  // namespace

struct Lower::Work {
  const Dims& d;
  const double detail;
  const LowerOpts o;
  const int n;
  const Tube &torso, &legTube, &footTube;
  const HipsSolid H;
  const Solid F;
  const double yTop, yPole;
  /** The crotch: the lowest point of the body between the legs. */
  double yX, zX = 0;
  double yA, yLo;
  static constexpr int NP = 40;
  /** The middle of the body in front and behind, by height over the crotch. */
  Doubles mid;
  /** How far round each column is, of the whole way: on the trunk's last own ring, and on the thigh's first. */
  Doubles frT, frL;
  /** The row round the top of each thigh, column by column. */
  Doubles yJ;
  double yP, tAnkle, zP, tArch, cyF;

  Work(const Ctx& c, LowerOpts opts)
      : d(c.d), detail(c.detail), o(std::move(opts)), n(o.n), torso(c.t.torso), legTube(c.t.legL), footTube(c.t.footL), H(hipsSolid(torso, legTube, c.rig.cheeks)), F(footTube),
        yTop(d.hipY - legTube.s0), yPole(torso.sOf(0)) {
    findCrotch();
    findMiddle();
    findWays();
    findParting();
    findAnkle();
  }

  Row row(double x, double y, double z) const { return {Floats((n + 1) * 3), List<Skin>(n + 1), Vec3(x, y, z)}; }
  static void put(Row& r, int j, const Vec3& p, const Skin& s) {
    p.toArray(r.p, j * 3);
    r.s[j] = s;
  }
  // a ring round a leg ends where it began
  Row& close(Row& r) const {
    for (int e = 0; e < 3; e++) r.p[n * 3 + e] = r.p[e];
    r.s[n] = r.s[0];
    return r;
  }
  Skin legSkin(const Vec3& p) const {
    Skin sk;
    legTube.skin(legTube.tOf(d.hipY - p.y), sk);
    o.hip.leg(sk, p);
    return sk;
  }
  /** The angle of each column's own point on a tube, seen from the middle of its ring. */
  Doubles own(const Tube& tube, double tt, double start, double turn) const {
    Doubles out(n + 1);
    const Ring g = tube.ring(tt);
    const Vec3 &u = tube.u, &v = tube.v;
    for (int j = 0; j <= n; j++) {
      const Vec3 p = Tube::ringPoint(g, u, v, start + (turn * j) / n).sub(g.c);
      out[j] = atan2(p.dot(v), p.dot(u));
    }
    out[0] = start;
    out[n] = start + turn;
    return out;
  }

  // ---- the trunk, as its tube has it ----
  Row trunk(double tt) const {
    Row r = row(0, torso.sOf(tt), 0);
    for (int j = 0; j <= n; j++) {
      const double th = PI / 2 - (PI * j) / n;
      Vec3 p = torso.pos(tt, th);
      o.warp(p, th, tt);
      if (j == 0 || j == n) p.x = 0;
      Skin sk;
      torso.skin(tt, sk);
      o.skin(sk, p);
      o.hip.torso(sk, p);
      put(r, j, p, sk);
    }
    return r;
  }

  // ---- the hips: the trunk and the thighs run together ----
  double hips(const Vec3& q) const { return smin(H.T(q), H.L(q), H.wide(q)); }
  double leaveHips(const Vec3& from, const Vec3& way, double far) const {
    return leave([this](const Vec3& q) { return hips(q); }, from, way, far);
  }
  Vec3& ontoHips(Vec3& p, int goes = 2) const {
    return onto([this](const Vec3& q) { return hips(q); }, p, goes);
  }
  // the crotch: the lowest point of the body between the legs
  double under(double z) const {
    double lo = yPole - 0.06, hi = yPole + 0.02;
    if (hips(Vec3(0, hi, z)) >= 0) return hi;
    for (int i = 0; i < 18; i++) {
      const double m = (lo + hi) / 2;
      if (hips(Vec3(0, m, z)) < 0) hi = m;
      else lo = m;
    }
    return hi;
  }
  void findCrotch() {
    yX = yPole + 0.02;
    double from = -0.06, to = 0.08;
    for (double step = 0.004; step > 2e-4; step /= 4) {
      for (double z = from; z <= to + 1e-9; z += step) {
        const double y = under(z);
        if (y < yX) yX = y, zX = z;
      }
      from = zX - step * 0.75, to = zX + step * 0.75;
    }
    yA = yTop + 0.01, yLo = yX - HOLLOW.groin - 0.03;
  }
  // the middle of the body in front and behind, by height over the crotch (taken closer together near it, where both turn under)
  void findMiddle() {
    mid.assign((NP + 1) * 2, zX);
    for (int k = 1; k <= NP; k++) {
      const double y = yX + (yA - yX) * (double(k) / NP) * (double(k) / NP);
      mid[k * 2] = zX + leaveHips(Vec3(0, y, zX), Z, 0.3);
      mid[k * 2 + 1] = zX - leaveHips(Vec3(0, y, zX), NZ, 0.3);
    }
  }
  /** Where the middle of the body is at a height, in front (0) or behind (1); below the crotch, where the inside of a thigh turns to face the other one. */
  double middle(double y, int back) const {
    if (y <= yX) return zX * clamp((y - yLo) / (yX - yLo), 0, 1);
    const double u = sqrt(min(1.0, (y - yX) / (yA - yX))) * NP;
    const int k = min(NP - 1, int(floor(u)));
    return lerp(mid[k * 2 + back], mid[k * 2 + 2 + back], u - k);
  }
  // how far round each column is, of the whole way: on the trunk's last own ring, and on the thigh's first
  void findWays() {
    frT = own(torso, torso.tOf(yA), PI / 2, -PI);
    frL = own(legTube, legTube.tOf(d.hipY - yLo), PI, -2 * PI);
    for (double& a : frT) a = (a + PI / 2) / PI;
    for (double& a : frL) a = (a + PI) / (2 * PI);
  }
  /**
   * A point of the hips: where column `j`'s level ray at height `y` leaves the body. The ray starts on the trunk's
   * axis (`m` 0) or the thigh's (1) and goes the way the trunk's column does (`w` 0) or the thigh's (1), between the
   * middle of the front and the middle of the back, which it never crosses: the other side is this one's mirror image.
   * Round the thigh a column keeps the thigh's own way; only those that would point into the middle of the body,
   * above the crotch, give way, the nearest to it the most, and turn back as the legs part.
   */
  Vec3 cast(int j, double y, double m, double w) const {
    const Vec3 org(m * d.hipX, y, 0);
    double aF = atan2(middle(y, 0), -org.x), aB = atan2(middle(y, 1), -org.x);
    if (aF < 0) aF += 2 * PI;
    if (aB > 0) aB -= 2 * PI;
    double a = (2 * frL[j] - 1) * PI;
    const double gap = a >= 0 ? PI - aF : PI + aB;
    if (gap > 1e-6) {
      const double span = min(PI, max(0.7, 2.2 * gap)), u = (abs(a) - PI + span) / span;
      if (u > 0) a -= sign(a) * gap * u * u;
    }
    const double az = lerp(aB + (aF - aB) * frT[j], a, w);
    const Vec3 dir(cos(az), 0, sin(az));
    Vec3 out = org;
    return out.addScaledVector(dir, leaveHips(org, dir, dir.x < -1e-6 ? min(0.3, org.x / -dir.x) : 0.3));
  }
  // the row round the top of each thigh, where the trunk's form gives way to the thigh's: through the crotch and along
  // the fold under the seat, and round the front and the side, where there is no fold to follow, a little over the crotch
  void findParting() {
    yJ.assign(n + 1, yX);
    for (int j = 1; j < n; j++) {
      double lo = yX, hi = yX + JOIN.loop + 0.02;
      for (int i = 0; i < 14; i++) {
        const double m = (lo + hi) / 2;
        const Vec3 p = cast(j, m, 1, 1);
        if (H.T(p) < H.L(p)) hi = m;
        else lo = m;
      }
      yJ[j] = smin(hi, yX + lerp(JOIN.low, JOIN.loop, smoothstep(0.2, 0.5, double(j) / n)), 0.012);
    }
    double was = yX;
    for (int j = 1; j < n; j++) {
      const double v = yJ[j];
      yJ[j] = 0.25 * was + 0.5 * v + 0.25 * yJ[j + 1];
      was = v;
    }
  }
  /**
   * The rows of the hips, from under the trunk's last own row to over the thigh's first, `h0` apart at the top and
   * `h1` at the bottom. Each column is followed down the skin and its points are laid by distance along it: level
   * rows would step over whatever turns under, the seat and the crotch, where the skin lies flat. `parted` is the row
   * round the top of each thigh: from there down the two legs are apart.
   */
  struct Zone { Rows rows; int parted; };
  Zone zone(double h0, double h1) const {
    constexpr int MA = 40, MB = 12;
    const double hL = 0.8 * min(h0, h1);
    Doubles A((n + 1) * (MA + 1) * 3), B(n * (MB + 1) * 3);
    for (int j = 0; j <= n; j++) {
      const bool seam = j == 0 || j == n;
      for (int k = 0; k <= MA; k++) {
        // (closer together towards the thigh, where the skin turns under)
        const double tau = 1 - pow(1 - double(k) / MA, 1.5), y = lerp(yA, seam ? yX : yJ[j], tau);
        const Vec3 p = seam ? Vec3(0, y, middle(y, j ? 1 : 0)) : cast(j, y, smoothstep(0.1, 0.8, tau), smoothstep(0.15, 0.95, tau));
        p.toArray(A, (j * (MA + 1) + k) * 3);
      }
      if (j < n) for (int k = 0; k <= MB; k++) cast(j, lerp(yJ[j], yLo, double(k) / MB), 1, 1).toArray(B, (j * (MB + 1) + k) * 3);
    }
    std::array<double, (MA > MB ? MA : MB) + 1> cum{};
    const auto len = [&](const Doubles& src, int at, int m) {
      cum[0] = 0;
      for (int k = 1, a = at + 3; k <= m; k++, a += 3) cum[k] = cum[k - 1] + hyp(src[a] - src[a - 3], src[a + 1] - src[a - 2], src[a + 2] - src[a - 1]);
      return cum[m];
    };
    double lenA = 0, lenB = 0;
    for (int j = 0; j <= n; j++) lenA += len(A, j * (MA + 1) * 3, MA) / (n + 1);
    for (int j = 0; j < n; j++) lenB += len(B, j * (MB + 1) * 3, MB) / n;
    const Doubles frA = steps(int(max(4, round((2 * lenA) / (h0 + hL)))), h0, hL);
    Doubles frB = steps(int(max(2, round((2 * lenB) / (hL + h1)))), hL, h1);
    frB.pop_back();
    const int nA = int(frA.size());
    Rows rows;
    for (const double f : frA) rows.push_back(row(smoothstep(0.1, 0.8, f) * d.hipX, 0, 0));
    for (size_t i = 0; i < frB.size(); i++) rows.push_back(row(d.hipX, 0, 0));
    const auto lay = [&](const Doubles& src, int at, int m, const Doubles& fr, int to, int j) {
      len(src, at, m);
      int k = 1;
      for (size_t i = 0; i < fr.size(); i++) {
        const double s = fr[i] * cum[m];
        while (k < m && cum[k] < s) k++;
        const double u = cum[k] > cum[k - 1] ? clamp((s - cum[k - 1]) / (cum[k] - cum[k - 1]), 0, 1) : 1;
        const int a = at + k * 3;
        Floats& q = rows[to + i].p;
        for (int e = 0; e < 3; e++) q[j * 3 + e] = float(lerp(src[a - 3 + e], src[a + e], u));
      }
    };
    for (int j = 0; j <= n; j++) lay(A, j * (MA + 1) * 3, MA, frA, 0, j);
    for (int j = 0; j < n; j++) lay(B, j * (MB + 1) * 3, MB, frB, nA, j);
    // (down the middle the profile is read off a table and laid in straight steps: put on the skin itself, or the
    // shading shows the difference as a line)
    for (int i = 0; i < nA - 1; i++)
      for (const int j : {0, n}) {
        Vec3 p;
        ontoHips(p.fromArray(rows[i].p, j * 3)).x = 0;
        p.toArray(rows[i].p, j * 3);
      }
    // between the thighs the skin lies almost flat, and a level ray only grazes it: there the points are laid between
    // the sure ones round about, evened out and put on the skin (the row under the seat stays on its fold)
    const int P = nA - 1, up = max(0, P - int(max(3, round(0.3 * nA)))), dn = min(int(rows.size()) - 1, P + 3);
    const int jf = int(max(2, round(0.25 * n))), jb = n - int(max(2, round(0.16 * n)));
    const auto at = [&](int i, int j) { return &rows[i].p[(i > P && j == n ? 0 : j) * 3]; };
    const auto patch = [&](int i0, int i1, int j0, int j1) {
      if (i1 - i0 < 2) return;
      for (int i = i0 + 1; i < i1; i++)
        for (int j = j0 + 1; j < j1; j++) {
          const double u = double(j - j0) / (j1 - j0), v = double(i - i0) / (i1 - i0);
          float* q = at(i, j);
          for (int e = 0; e < 3; e++)
            q[e] = float((1 - u) * at(i, j0)[e] + u * at(i, j1)[e] + (1 - v) * at(i0, j)[e] + v * at(i1, j)[e]
              - ((1 - u) * (1 - v) * at(i0, j0)[e] + u * (1 - v) * at(i0, j1)[e] + (1 - u) * v * at(i1, j0)[e] + u * v * at(i1, j1)[e]));
        }
      for (int k = 0; k < 30; k++)
        for (int i = i0 + 1; i < i1; i++)
          for (int j = j0 + 1; j < j1; j++) {
            const float *a = at(i - 1, j), *b = at(i + 1, j), *l = at(i, j - 1), *r = at(i, j + 1);
            const auto mean = [&](int e) { return (double(a[e]) + b[e] + l[e] + r[e]) / 4; };
            // (one step towards the skin each time round is enough while the points still move; the last two put them on it)
            Vec3 p(mean(0), mean(1), mean(2));
            ontoHips(p, k < 28 ? 1 : 2);
            float* q = at(i, j);
            q[0] = float(max(p.x, 0)), q[1] = float(p.y), q[2] = float(p.z);
          }
    };
    patch(up, dn, 0, jf);
    patch(up, P, jb, n);
    patch(P, dn, jb, n);
    for (size_t i = 0; i < rows.size(); i++) {
      Row& r = rows[i];
      const bool whole = int(i) < nA;
      const int many = whole ? n + 1 : n;
      for (int j = 0; j < many; j++) {
        Vec3 p;
        p.fromArray(r.p, j * 3);
        r.c.y += p.y / many;
        o.soft(p);
        o.leg(p);
        // the middle of the body is on neither side
        if (whole && (j == 0 || j == n)) p.x = 0;
        put(r, j, p, legSkin(p));
      }
      if (!whole) close(r);
    }
    return {std::move(rows), nA - 1};
  }

  // ---- the leg, as its tube has it ----
  Row limb(double tt) const {
    Row r = row(d.hipX, d.hipY - legTube.sOf(tt), 0);
    const Ring g = legTube.ring(tt);
    for (int j = 0; j < n; j++) {
      // (its bare rings, as the hips and the heel have it: `leg` lays the whole of the muscle on them)
      Vec3 p = Tube::ringPoint(g, legTube.u, legTube.v, PI - (2 * PI * j) / n);
      o.leg(p);
      put(r, j, p, legSkin(p));
    }
    return close(r);
  }

  // ---- the ankle: the rows turn from level rings of the shin to upright rings of the foot, about a line in front of the instep ----
  void findAnkle() {
    yP = d.ankleY + 0.07;
    tAnkle = legTube.tOf(d.hipY - yP);
    zP = legTube.ring(tAnkle).r[2] + JOIN.ankle + 0.008;
    tArch = footTube.tOf(zP);
    cyF = footTube.ring(tArch).c.y;
  }
  Row fan(double u, const Doubles& azA, const Doubles& azF) const {
    const auto heel = [this](const Vec3& q) { return smin(H.L(q), F(q), JOIN.ankle); };
    const double al = (PI / 2) * u, sa = sin(al), ca = cos(al);
    const double rc = lerp(zP, yP - cyF, smoothstep(0, 1, u));
    Row r = row(d.hipX, yP - rc * sa, zP - rc * ca);
    const double wf = smoothstep(0.35, 0.8, u);
    for (int j = 0; j < n; j++) {
      const double az = lerp(azA[j], azF[j], u), sn = sin(az);
      const Vec3 dir(cos(az), sn * sa, sn * ca);
      Vec3 p = r.c;
      p.addScaledVector(dir, leave(heel, r.c, dir, 0.25));
      o.leg(p);
      o.foot(p);
      // the shin's weights at its height, and towards the foot all the foot's
      Skin sk;
      legTube.skin(legTube.tOf(d.hipY - p.y), sk);
      for (float& w : sk) w = float(w * (1 - wf));
      sk[LeftFoot] = float(sk[LeftFoot] + wf);
      put(r, j, p, sk);
    }
    return close(r);
  }
  Row sole(double tt) const {
    const Vec3 c = footTube.ring(tt).c;
    Row r = row(c.x, c.y, c.z);
    for (int j = 0; j < n; j++) {
      Vec3 p = footTube.pos(tt, PI - (2 * PI * j) / n);
      o.foot(p);
      Skin sk;
      put(r, j, p, footTube.skin(tt, sk));
    }
    return close(r);
  }
  /** The rows of a leg from `from` down: to `to`, or with a foot, round the heel and along the foot to its end. */
  Rows down(double from, double to, bool withFoot) const {
    Rows out;
    for (const double tt : legTube.stations(from, withFoot ? tAnkle : to, 105 * detail)) out.push_back(limb(tt));
    if (!withFoot) return out;
    const Doubles azA = own(legTube, tAnkle, PI, -2 * PI), azF = own(footTube, tArch, PI, -2 * PI);
    const int nf = int(max(6, round(18 * detail)));
    for (int i = 1; i < nf; i++) out.push_back(fan(double(i) / nf, azA, azF));
    for (const double tt : footTube.stations(tArch, o.toes.value_or(1), 30 * detail)) out.push_back(sole(tt));
    return out;
  }
  End end(int base, int C, int R, int first, int step) const {
    End e;
    for (int j = 0; j < n; j++) e.ring.push_back(base + (R - 1) * C + first + step * j);
    e.again = base + (R - 1) * C + first + step * n;
    return e;
  }
};

Lower::Lower(const Ctx& c, LowerOpts o) : n(o.n), w(std::make_shared<Work>(c, std::move(o))) { below = w->legTube.tOf(w->d.hipY - w->yLo); }

double Lower::trunk(Sink& sink, double top, const Shown& l, const Shown& r) {
  const Work& k = *w;
  const bool feet = l.foot && r.foot;
  Rows rows;
  Doubles tts = k.torso.stations(k.torso.tOf(k.yA), top, [&](double tt) { return k.o.rows(tt) * k.detail; });
  std::reverse(tts.begin(), tts.end());
  for (const double tt : tts) rows.push_back(k.trunk(tt));
  const double to = feet ? 1 : min(l.to, r.to);
  Rows legs = k.down(k.legTube.tOf(k.d.hipY - k.yLo), to, feet);
  Work::Zone z = k.zone(rows[rows.size() - 2].c.y - k.yA, legs.size() > 1 ? legs[0].c.y - legs[1].c.y : k.legTube.length / (84 * k.detail));
  const int parted = int(rows.size()) + z.parted;
  std::move(z.rows.begin(), z.rows.end(), std::back_inserter(rows));
  std::move(legs.begin(), legs.end(), std::back_inserter(rows));
  const int R = int(rows.size()), C = 2 * n + 2;
  Floats P(R * C * 3), H(R * C * 3);
  List<Skin> skins(R * C);
  for (int i = 0; i < R; i++) {
    const Row& row = rows[i];
    for (int j = 0; j <= n; j++) {
      const int a = (i * C + j) * 3, b = (i * C + C - 1 - j) * 3;
      const float* q = &row.p[j * 3];
      P[a] = q[0], P[a + 1] = q[1], P[a + 2] = q[2];
      P[b] = -q[0], P[b + 1] = q[1], P[b + 2] = q[2];
      H[a] = float(q[0] - row.c.x), H[a + 1] = float(q[1] - row.c.y), H[a + 2] = float(q[2] - row.c.z);
      H[b] = -H[a], H[b + 1] = H[a + 1], H[b + 2] = H[a + 2];
      skins[i * C + j] = row.s[j];
      skinMirror(skins[i * C + C - 1 - j], row.s[j]);
    }
  }
  const int base = sink.count();
  // below the crotch nothing joins the inside of one leg to the other's
  // (where the rows come up steeply out of the crotch a quad is a long slant: it is split the short way)
  const auto d2 = [&](int a, int b) { return pow(double(P[a]) - P[b], 2) + pow(double(P[a + 1]) - P[b + 1], 2) + pow(double(P[a + 2]) - P[b + 2], 2); };
  const auto turned = [&](int j, int i) {
    const int a = (i * C + j) * 3;
    return d2(a, a + C * 3 + 3) < 0.6 * d2(a + 3, a + C * 3);
  };
  const Fn<const Skin&(int, int)> skinAt = [&](int i, int j) -> const Skin& { return skins[i * C + j]; };
  addGrid(sink, R, C, P, skinAt, {.hint = &H, .cut = [&](int i, int j) { return j == n && i >= parted; }, .turned = turned});
  const int g = int(sink.grids.size()) / 3 - 1;
  sink.frame.insert(sink.frame.end(), {g, 1, n, g, 1, n + 1});
  seamless(sink, base, R, C, n, parted, P);
  if (feet && k.o.toes) ends.L = k.end(base, C, R, 0, 1), ends.R = k.end(base, C, R, C - 1, -1);
  return to;
}

void Lower::leg(Sink& sink, double sgn, double from, double to, bool withFoot) {
  const Work& k = *w;
  const Rows rows = k.down(withFoot ? min(from, k.tAnkle) : from, to, withFoot);
  const int R = int(rows.size());
  Floats P(R * n * 3), H(R * n * 3);
  List<Skin> skins(R * n);
  for (int i = 0; i < R; i++) {
    const Row& row = rows[i];
    for (int j = 0; j < n; j++) {
      const int a = (i * n + j) * 3;
      const float* q = &row.p[j * 3];
      P[a] = float(sgn * q[0]), P[a + 1] = q[1], P[a + 2] = q[2];
      H[a] = float(sgn * (q[0] - row.c.x)), H[a + 1] = float(q[1] - row.c.y), H[a + 2] = float(q[2] - row.c.z);
      if (sgn > 0) skins[i * n + j] = row.s[j];
      else skinMirror(skins[i * n + j], row.s[j]);
    }
  }
  const int base = sink.count();
  const Fn<const Skin&(int, int)> skinAt = [&](int i, int j) -> const Skin& { return skins[i * n + j]; };
  addGrid(sink, R, n, P, skinAt, {.closed = true, .hint = &H});
  if (withFoot && k.o.toes) (sgn > 0 ? ends.L : ends.R) = k.end(base, n + 1, R, 0, 1);
}

namespace {

/**
 * The normals of the one grid of trunk and legs (`lower`), which a grid by itself gets wrong wherever its columns do
 * not run on into each other: down the middle of the front and the back, where the first column lies on the last
 * and the two in the middle on each other, and down the inside of each leg, where a half closes on itself. Each
 * point looks to the neighbours it has on the surface, so the same place has the same normal whichever column it is.
 */
void seamless(Sink& sink, int base, int R, int C, int n, int parted, const Floats& P) {
  const auto at = [&](int i, int j) { return Vec3().fromArray(P, (i * C + j) * 3); };
  Floats N(R * C * 3);
  double vote = 0;
  for (int i = 0; i < R; i++)
    for (int j = 0; j < C; j++) {
      int jm = j - 1, jp = j + 1;
      if (i < parted) {
        // one ring round both halves: the first column is the last, and the two in the middle are one
        if (j == 0 || j == C - 1) jm = C - 2, jp = 1;
        else if (j == n || j == n + 1) jm = n - 1, jp = n + 2;
      } else if (j == 0 || j == n) jm = n - 1, jp = 1;
      else if (j == n + 1 || j == C - 1) jm = C - 2, jp = n + 2;
      const Vec3 du = at(i, jp).sub(at(i, jm));
      const Vec3 dv = at(min(i + 1, R - 1), j).sub(at(max(i - 1, 0), j));
      Vec3 nr = Vec3().crossVectors(du, dv);
      const int o = (i * C + j) * 3, s = (base + i * C + j) * 3;
      const double len = nr.length();
      if (len < 1e-12) continue;
      nr.multiplyScalar(1 / len).toArray(N, o);
      vote += nr.x * sink.nor[s] + nr.y * sink.nor[s + 1] + nr.z * sink.nor[s + 2];
    }
  const double sgn = vote < 0 ? -1 : 1;
  for (int k = 0; k < R * C; k++) {
    const int o = k * 3, s = (base + k) * 3;
    if (!N[o] && !N[o + 1] && !N[o + 2]) continue;
    for (int e = 0; e < 3; e++) sink.nor[s + e] = sgn * N[o + e];
  }
  // the crotch itself, where four columns meet, faces straight down
  for (const int j : {0, n, n + 1, C - 1}) Vec3(0, -1, 0).toArray(sink.nor, (base + parted * C + j) * 3);
}

}  // namespace

}  // namespace fx::body
