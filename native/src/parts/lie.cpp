#include "lie.h"

#include "../body/body.h"
#include "../core/bust.h"
#include "types.h"
#include "util.h"

namespace fx::parts {

namespace {
constexpr int NP = Trunk::NP, NY = Trunk::NY;
constexpr double DY = Trunk::DY;
/** How far below the shoulders' height the table starts (it ends on the neck). */
constexpr double LOW = 0.5;

/** Where a direction and a height are on the table: the two columns and the row either side of them, and how far between. */
struct Spot { int k, k1, j; double u, v; };
Spot spot(double x, double z, double y, double y0) {
  const double f = mod(mod((atan2(z, x) / TAU) * NP, NP) + NP, NP), g = clamp((y - y0) / DY, 0, NY - 1.001);
  const int k = toInt(floor(f)) % NP, j = toInt(floor(g));
  return {k, (k + 1) % NP, j, f - floor(f), g - j};
}
}  // namespace

Trunk& Trunk::lay(const Doubles& pos, const List<int>& idx) {
  const double y1 = y0 + (NY - 1) * DY;
  for (size_t i = 0; i < idx.size(); i += 3) {
    const int a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const double ya = pos[a + 1], yb = pos[b + 1], yc = pos[c + 1], lo = min(ya, yb, yc), hi = max(ya, yb, yc);
    if (hi < y0 || lo > y1) continue;
    if (abs(pos[a]) > wide || abs(pos[b]) > wide || abs(pos[c]) > wide) continue;
    const double pa = atan2(pos[a + 2] - z0, pos[a]);
    const auto near = [&](double p) { return p - TAU * round((p - pa) / TAU); };
    const double pb = near(atan2(pos[b + 2] - z0, pos[b])), pc = near(atan2(pos[c + 2] - z0, pos[c]));
    const double left = min(pa, pb, pc), right = max(pa, pb, pc);
    // (a triangle the axis goes through has no side to be seen from)
    if (right - left > 2) continue;
    const double ra = hyp(pos[a], pos[a + 2] - z0), rb = hyp(pos[b], pos[b + 2] - z0), rc = hyp(pos[c], pos[c + 2] - z0);
    const double det = (pb - pa) * (yc - ya) - (pc - pa) * (yb - ya);
    if (abs(det) < 1e-12) continue;
    const int j0 = toInt(max(0, ceil((lo - y0) / DY))), j1 = toInt(min(NY - 1, floor((hi - y0) / DY)));
    const int k0 = toInt(ceil((left / TAU) * NP)), k1 = toInt(floor((right / TAU) * NP));
    for (int j = j0; j <= j1; j++)
      for (int k = k0; k <= k1; k++) {
        const double dp = (double(k) / NP) * TAU - pa, dy = y0 + j * DY - ya;
        const double u = (dp * (yc - ya) - (pc - pa) * dy) / det, v = ((pb - pa) * dy - dp * (yb - ya)) / det;
        if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
        const int o = j * NP + (((k % NP) + NP) % NP);
        const double d = ra + u * (rb - ra) + v * (rc - ra);
        if (d > r[o]) r[o] = float(d);
      }
  }
  return *this;
}

Trunk Trunk::with(const Trunk* other) const {
  Trunk out(y0, z0, wide);
  for (int j = 0; j < NY; j++)
    for (int k = 0; k < NP; k++) {
      const int m = (NP / 2 - k + NP) % NP;
      out.r[j * NP + k] = float(max(double(r[j * NP + k]), double(r[j * NP + m]), other ? double(other->r[j * NP + k]) : 0.0, other ? double(other->r[j * NP + m]) : 0.0));
    }
  return out;
}

double Trunk::off(const Vec3& p, Vec3* n) const {
  const double x = p.x, z = p.z - z0, q = max(1e-6, hyp(x, z));
  const auto [k, k1, j, u, v] = spot(x, z, p.y, y0);
  const double a = r[j * NP + k], b = r[j * NP + k1], c = r[(j + 1) * NP + k], d = r[(j + 1) * NP + k1];
  const double R = lerp(lerp(a, b, u), lerp(c, d, u), v);
  const double ry = lerp(c - a, d - b, u) / DY, rp = (lerp(b - a, d - c, v) * NP) / TAU / q;
  const double l = hyp(1, ry, rp);
  if (n) n->set((x + rp * z) / q, -ry, (z - rp * x) / q).multiplyScalar(1 / l);
  return (q - R) / l;
}

void Trunk::put(Vec3& p, double r) const {
  Vec3 m;
  const double off = this->off(p, &m);
  if (off < r) p.addScaledVector(m, min(r - off, 0.03));
}

double Trunk::front(double x, double y) const {
  double z = 0.1;
  for (int i = 0; i < 5; i++) {
    const auto [k, k1, j, u, v] = spot(x, z, y, y0);
    const double R = lerp(lerp(r[j * NP + k], r[j * NP + k1], u), lerp(r[(j + 1) * NP + k], r[(j + 1) * NP + k1], u), v);
    z = sqrt(max(1e-6, R * R - x * x));
  }
  return z + z0;
}

namespace {
Trunk empty(const Ctx& c) {
  const Tube& t = c.t.torso;
  return Trunk(c.d.shoulderY - LOW, t.ring(t.m("neckBase")).c.z, c.d.shX - 0.012);
}
}  // namespace

Trunk clothOf(Ctx& c, const MeshBuilder& b) {
  Trunk out = empty(c);
  for (const auto& [name, s] : b.sinks) out.lay(s->pos, s->idx);
  return out;
}

const Trunk& dressed(Ctx& c) {
  return c.memo("dressed", [&] {
    const Tube& t = c.t.torso;
    const auto& bust = c.rig.bust;
    const double was = bust ? bust->span : 0;
    Trunk out = empty(c);
    if (bust) bust->span = 0;
    const auto form = body::skinForm(c, TubeName::torso);
    constexpr int cols = 48, rows = 34;
    const double t0 = t.tOf(out.y0 - 0.01), t1 = t.tOf(out.y0 + NY * DY);
    Doubles pos;
    List<int> idx;
    for (int i = 0; i <= rows; i++)
      for (int j = 0; j < cols; j++) {
        const double tt = min(1, lerp(t0, t1, double(i) / rows)), th = (double(j) / cols) * TAU;
        Vec3 p = t.pos(tt, th);
        form(p, th, tt);
        for (const double x : {p.x, p.y, p.z}) pos.push_back(x);
        if (i) for (const int v : {(i - 1) * cols + j, i * cols + j, i * cols + ((j + 1) % cols), (i - 1) * cols + j, i * cols + ((j + 1) % cols), (i - 1) * cols + ((j + 1) % cols)}) idx.push_back(v);
      }
    if (bust) bust->span = was;
    const auto cloth = c.cloth();
    return out.lay(pos, idx).with(cloth.get());
  });
}

Loop loop(Ctx& c, const LoopOpts& o) {
  if (o.right) {
    // (each end finds its own length)
    LoopOpts one = o;
    one.right = std::nullopt;
    Loop a = loop(c, one);
    one.low = *o.right;
    const Loop b = loop(c, one);
    const int N = a.low / 2;
    std::copy(b.pts.begin(), b.pts.begin() + N, a.pts.begin());
    std::copy(b.out.begin(), b.out.begin() + N, a.out.begin());
    return a;
  }
  const Trunk& body = dressed(c);
  const Tube& t = c.t.torso;
  const int N = o.n;
  const Dims& d = c.d;
  // half of it: the other is its mirror image
  List<Vec3> P, V;
  const double top = d.shoulderY + 0.084 + o.start;
  for (int i = 0; i <= N; i++) {
    const double f = double(i) / N, th = -PI / 2 + PI * f, y = lerp(top, o.low, pow(smoothstep(0.3, 1, f), 1.2));
    Vec3 p, nn;
    t.surf(t.tOf(y), th, p, nn);
    P.push_back(p.addScaledVector(nn, 0.03));
    V.push_back({});
  }
  // where it is fastened on the shoulder: the highest place there it lies on
  const int pin = o.pin != 0 ? toInt(round(0.42 * N)) : -1;
  // (behind, it lies in the bend of the nape, and is not drawn through it by what hangs in front)
  body.put(P[0].set(0, top, body.z0 - 0.1), o.r);
  if (o.pin != 0) {
    Vec3 p(o.pin, top + 0.02, body.z0 - 0.004);
    for (int i = 0; i < 40 && body.off(p) > o.r; i++) p.y -= 0.004;
    P[pin].copy(p);
  }
  const double end = o.open != 0 ? o.open / 2 : 0;
  double step = 0;
  for (int i = 1; i <= N; i++) step += P[i].distanceTo(P[i - 1]) / N;
  // (the pull is what tells a pendant from a link: told by their masses, a heavy end takes a light chain long to hold)
  List<int> w;
  Doubles pull;
  for (int i = 0; i <= N; i++) {
    w.push_back(i == pin || (i == 0 && o.pin == 0) ? 0 : 1);
    pull.push_back(0.0012 * (i == N ? 1 : 1 / (1 + o.heavy)));
  }
  constexpr int ROUNDS = 16;
  for (int round = 0; round < ROUNDS; round++) {
    for (int s = 0; s < (round ? 9 : 34); s++) {
      for (int i = 0; i <= N; i++) {
        if (!w[i]) continue;
        V[i].multiplyScalar(0.86);
        V[i].y -= pull[i];
        P[i].add(V[i]);
        V[i].addScaledVector(P[i], -1);
      }
      for (int k = 0; k < 6; k++) {
        for (int q = 1; q <= N; q++) {
          // (to and fro along it, so a pull at one end is felt at the other)
          const int i = k % 2 ? q : N + 1 - q;
          Vec3 &a = P[i - 1], &b = P[i];
          const double ww = w[i - 1] + w[i];
          const Vec3 to = b.clone().sub(a);
          const double l = either(to.length(), 1e-6), k2 = ww != 0 ? (l - step) / l / ww : 0;
          a.addScaledVector(to, k2 * w[i - 1]);
          b.addScaledVector(to, -k2 * w[i]);
        }
        P[0].x = 0, P[N].x = end;
        if (k % 2)
          for (int i = 0; i <= N; i++) {
            if (!w[i]) continue;
            body.put(P[i], o.r);
            // a loop laid over the shoulders stays on them: no further out than the slope that still carries it
            P[i].x = clamp(P[i].x, 0, 0.62 * d.shX);
          }
      }
      P[0].x = 0, P[N].x = end;
      for (int i = 0; i <= N; i++) if (w[i]) V[i].add(P[i]);
    }
    // longer or shorter, until it ends where it was asked to
    const double over = P[N].y - o.low;
    if (abs(over) < 0.002) break;
    if (round < ROUNDS - 1) step += (0.55 * over) / N;
  }
  Loop out;
  List<Vec3>& pts = out.pts;
  const bool open = out.open = o.open != 0;
  const auto put = [&](Vec3 q, bool right) {
    if (right) q.x = -q.x;
    pts.push_back(q);
  };
  if (open) {
    for (int i = N; i > 0; i--) put(P[i], true);
    for (int i = 0; i <= N; i++) put(P[i], false);
  } else for (int i = 0; i < 2 * N; i++) put(i <= N ? P[i] : P[2 * N - i], i > N);
  // (the table is a table: its steps are taken out of the line, and the line is put back on it)
  const int M = static_cast<int>(pts.size());
  for (int k = 0; k < 2; k++) {
    const List<Vec3> old = pts;
    for (int i = 0; i < M; i++) if (open ? i > 0 && i < M - 1 : i != N) pts[i].copy(old[i]).multiplyScalar(2).add(old[(i + M - 1) % M]).add(old[(i + 1) % M]).multiplyScalar(0.25);
    for (Vec3& q : pts) body.put(q, o.r);
  }
  for (const Vec3& q : pts) {
    Vec3 n;
    body.off(q, &n);
    out.out.push_back(n);
  }
  out.low = open ? M - 1 : N;
  return out;
}

Vec3 Fallen::n(double f) const {
  const int N = static_cast<int>(p.size()) - 1, i = toInt(clamp(floor(f * N), 0, N - 1));
  const Vec3 &a = p[max(0, i - 1)], &b = p[min(N, i + 2)];
  return Vec3(0, b.z - a.z, a.y - b.y).normalize();
}
Vec3 Fallen::at(double f, double lift) const {
  const int N = static_cast<int>(p.size()) - 1;
  const double g = clamp(f, 0, 1) * N;
  const int i = toInt(min(N - 1, floor(g)));
  Vec3 q = p[i].clone().lerp(p[i + 1], g - i);
  // (past its end it goes on as it was going)
  if (f > 1) q.addScaledVector(p[N].clone().sub(p[N - 1]), (f - 1) * N);
  return lift != 0 ? q.addScaledVector(n(clamp(f, 0, 1)), lift) : q;
}
Fallen fallen(Ctx& c, const Of<double(double f)>& x, double y0, double y1, double r) { return {fall(c, x, y0, y1, r, 20)}; }

List<Vec3> fall(Ctx& c, const Of<double(double f)>& x, double y0, double y1, double r, int n) {
  const Trunk& body = dressed(c);
  List<Vec3> at;
  Doubles z;
  for (int i = 0; i <= n; i++) at.push_back({x(double(i) / n), lerp(y0, y1, double(i) / n), 0});
  for (const Vec3& p : at) z.push_back(body.front(p.x, p.y) + r);
  // the upper hull of the outline, with its end free: past the furthest point nothing pulls it in
  int last = 0;
  for (int i = 1; i <= n; i++) if (z[i] > z[last]) last = i;
  List<int> hull{0};
  for (int i = 1; i <= last; i++) {
    while (hull.size() > 1) {
      const int a = hull[hull.size() - 2], b = hull.back();
      if ((z[b] - z[a]) * (i - a) <= (z[i] - z[a]) * (b - a)) hull.pop_back();
      else break;
    }
    hull.push_back(i);
  }
  for (size_t k = 1; k < hull.size(); k++) for (int i = hull[k - 1]; i <= hull[k]; i++) at[i].z = lerp(z[hull[k - 1]], z[hull[k]], double(i - hull[k - 1]) / (hull[k] - hull[k - 1]));
  for (int i = last; i <= n; i++) at[i].z = max(z[last], z[i]);
  return at;
}

Skin hangs(Ctx& c, const Vec3& p, bool isLong) {
  const Tube& t = c.t.torso;
  Skin s = skinAt(t, clamp(t.tOf(p.y), 0, 1));
  const Vec3 &a = c.rig.joints[Pendant], &b = c.rig.joints[PendantTip];
  const double w = smoothstep(a.z - 0.02, a.z + 0.045, p.z) * smoothstep(a.y + 0.025, a.y - 0.03, p.y);
  if (w <= 0) return s;
  for (float& x : s) x = float(x * (1 - w));
  const double tip = isLong ? smoothstep(b.y + 0.03, b.y - 0.03, p.y) : 0;
  s[Pendant] = float(s[Pendant] + w * (1 - tip));
  s[PendantTip] = float(s[PendantTip] + w * tip);
  return s;
}

Drop drop(Ctx& c, const Vec3& p, double len, double r) {
  const Trunk& body = dressed(c);
  double out = 0;
  for (const double f : {0.35, 0.7, 1.0}) out = max(out, (body.front(p.x, p.y - f * len) + r - p.z) / (f * len));
  const Vec3 down = Vec3(0, -1, min(out, 1.2)).normalize();
  return {down, Vec3(0, down.z, -down.y)};
}

void drawLoop(Ctx& c, const Str& channel, const Loop& l, double r, int cols) {
  sweep(c.m(channel), l.pts, r, [&](const Vec3& p) { return hangs(c, p); }, {.closed = !l.open, .cols = cols, .caps = l.open});
}

Fn<Skin(const Vec3& p)> belted(Ctx& c, Bone bone, double y, double soft) {
  return [torso = &c.t.torso, bone, y, soft](const Vec3& p) {
    Skin s = skinAt(*torso, torso->tOf(p.y));
    const double w = smoothstep(y + 0.004, y - soft, p.y);
    for (float& x : s) x = float(x * (1 - w));
    s[bone] = float(s[bone] + w);
    return s;
  };
}

}  // namespace fx::parts
