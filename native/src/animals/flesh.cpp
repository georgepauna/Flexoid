#include "flesh.h"

namespace fx::animals {

/**
 * From how far off its axis a piece is surely no nearer than `best`, as `away` counts, flat as it may be: `[a, b, c, d]` for `clearOf`.
 * What `away` says at |q| from an axis whose half widths are between lo and hi (their ratio ρ) is k0²/k1 − k0/k1, and of these
 * k0/k1 is between lo and hi, k0 is |q|/hi at least, and k0²/k1 is |q|·4ρ²/(1+ρ²)² at least (Kantorovich); between two nodes that
 * are turned against each other the frame is a little short, by `s` at the most, and a squarer outline is out by a corner. An outline under an oval has none.
 */
using Clear = V4;
/**
 * The middle of a form, how far its axis goes from there, its widest radius, how much less than the true distance `away` can say, and
 * its `Clear`; by piece where it starts, its way, that squared, the last two again and its own `Clear`; and by run of pieces a sphere round
 * their axis and the furthest of their `Clear`s; `cut` is `corner`, squared.
 */
struct Bound { double x, y, z, R, r, ratio; Doubles seg, runs; Clear clear; double cut; };

namespace {

constexpr int SEG = 13, RUN = 4, SPAN = 8;
/** How much shorter than round a squarer outline measures at the most, which is across its corner. */
double corner(double e) { return e > 2 ? pow(2, 1 / e - 0.5) * (1 - 1e-9) : 1; }
Clear clearance(double lo, double hi, double s, double e) {
  if (e < 2) return {INF, INF, INF, INF};
  const double g = corner(e), ratio = lo / hi, bend = (2 * ratio) / (1 + ratio * ratio), k = 1 / (g * g * bend * bend * s);
  // (a hair more, for what rounding does)
  Clear c{k, hi * k, 1 / (g * g * ratio * s), hi / (g * s)};
  for (double& v : c) v = v * (1 + 1e-9) + 1e-12;
  return c;
}
inline double clearOf(double a, double b, double c, double d, double best) {
  if (best < 0) return d + best;
  const double u = b + a * best, v = d + c * best;
  return u < v ? u : v;
}
inline double smin(double a, double b, double k) {
  if (k <= 0) return a < b ? a : b;
  const double h = k - abs(a - b);
  return h > 0 ? (a < b ? a : b) - (h * h) / (4 * k) : a < b ? a : b;
}

const Bound& bound(const Prim& q) {
  // (`near` and what follows from the frames is worked out when it is first asked for)
  Doubles& d = const_cast<Doubles&>(q.d);
  const int N = max(1, q.n - 1);
  auto made = std::make_shared<Bound>();
  Doubles &seg = made->seg, &runs = made->runs;
  seg.assign(N * SEG, 0);
  runs.assign((N + RUN - 1) / RUN * SPAN, 0);
  V3 lo{INF, INF, INF}, hi{-INF, -INF, -INF};
  Clear clear{0, 0, 0, 0};
  double r = 0, ratio = 1;
  // (not before now: who draws a form may still turn its frames, as an arm's are)
  for (int o = 0; o < q.n * NODE; o += NODE) {
    const double sx = d[o + 3], sy = d[o + 4], sz = d[o + 5], ux = d[o + 6], uy = d[o + 7], uz = d[o + 8];
    d[o + 15] = sy * uz - sz * uy;
    d[o + 16] = sz * ux - sx * uz;
    d[o + 17] = sx * uy - sy * ux;
  }
  for (int i = 0; i < N; i++) {
    const int a = i * NODE, z = q.n > 1 ? a + NODE : a, g = i * SEG;
    double least = INF, most = 0;
    for (const int o : {a, z}) {
      for (const int k : {9, 10, 11, 14}) least = min(least, d[o + k]), most = max(most, d[o + k]);
      for (int k = 0; k < 3; k++) lo[k] = min(lo[k], d[o + k]), hi[k] = max(hi[k], d[o + k]);
    }
    // how short the frame can be between the two nodes: its sides by how far they turn, and what they are off a right angle
    const auto dot = [&](int o, int k, int e, int l) { return d[o + k] * d[e + l] + d[o + k + 1] * d[e + l + 1] + d[o + k + 2] * d[e + l + 2]; };
    const auto shortest = [&](int k) { const double m = min(dot(a, k, a, k), dot(z, k, z, k)); return min(m, (m + dot(a, k, z, k)) / 2); };
    const double S = shortest(3), U = shortest(6), skew = max(abs(dot(a, 3, a, 6)), abs(dot(z, 3, z, 6))) + abs(dot(a, 3, z, 6) + dot(a, 6, z, 3)) / 4;
    const Clear own = clearance(least, most, sqrt(max(0, min(S, U, S * U) - skew - skew * skew - 1e-9)), q.e);
    // (a squarer outline reaches past its half widths into the corners)
    if (q.e > 2) most *= 1.4142135623730951;
    const double dx = d[z] - d[a], dy = d[z + 1] - d[a + 1], dz = d[z + 2] - d[a + 2];
    const double all[SEG] = {d[a], d[a + 1], d[a + 2], dx, dy, dz, dx * dx + dy * dy + dz * dz, most, (least / most) * (q.e > 2 ? 0.7 : 1), own[0], own[1], own[2], own[3]};
    for (int k = 0; k < SEG; k++) seg[g + k] = all[k];
    const int s = i / RUN * SPAN + 4;
    for (int k = 0; k < 4; k++) runs[s + k] = max(runs[s + k], own[k]), clear[k] = max(clear[k], own[k]);
    r = max(r, most);
    ratio = min(ratio, seg[g + 8]);
  }
  for (int i = 0, s = 0; i < N; i += RUN, s += SPAN) {
    const int from = i, to = q.n > 1 ? min(N, i + RUN) : 0;
    V3 c;
    for (int k = 0; k < 3; k++) {
      double a = INF, b = -INF;
      for (int j = from; j <= to; j++) a = min(a, d[j * NODE + k]), b = max(b, d[j * NODE + k]);
      c[k] = (a + b) / 2;
      runs[s + k] = c[k];
    }
    for (int j = from; j <= to; j++) runs[s + 3] = max(runs[s + 3], hyp(d[j * NODE] - c[0], d[j * NODE + 1] - c[1], d[j * NODE + 2] - c[2]) + 1e-12);
  }
  made->x = (lo[0] + hi[0]) / 2;
  made->y = (lo[1] + hi[1]) / 2;
  made->z = (lo[2] + hi[2]) / 2;
  made->R = hyp(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2;
  made->r = r;
  made->ratio = ratio;
  made->clear = clear;
  made->cut = pow(corner(q.e), 2);
  q.near = made;
  return *made;
}
inline const Bound& boundOf(const Prim& q) { return q.near ? *q.near : bound(q); }
/** Whether all of a form is so far off that `away` would find nothing under `most`: cheap, to pass over what is not near. */
inline bool beyond(const Prim& q, double x, double y, double z, double most) {
  const Bound& b = boundOf(q);
  const double off = hyp(x - b.x, y - b.y, z - b.z) - b.R, v = off - b.r;
  const Clear& c = b.clear;
  // (inside, it says no more than the true depth)
  return (v < 0 ? v : v * b.ratio) > most || off > clearOf(c[0], c[1], c[2], c[3], most);
}

/** `Object.is` */
bool same(double a, double b) { return std::memcmp(&a, &b, sizeof a) == 0 || (a != a && b != b); }

}  // namespace

const List<Prim*>& Forms::grouped() const {
  if (known && many == size()) return order;
  order.clear();
  for (Prim* q : *this) if (q->group) order.push_back(q);
  std::stable_sort(order.begin(), order.end(), [](const Prim* a, const Prim* b) { return a->group < b->group; });
  known = true;
  many = size();
  return order;
}

/**
 * How far a point is from one form, about: right at its surface, which is where it counts. `hit` has where along it, and how far to
 * its side and up. Nothing over `most` is measured (it is Infinity then): who only wants to know whether it is near enough to matter says so.
 */
double Flesh::away(const Prim& q, double x, double y, double z, double most, Hit& hit) {
  const Bound& near = boundOf(q);
  const double *d = q.d.data(), *seg = near.seg.data(), *runs = near.runs.data(), cut = near.cut, e = q.e;
  const int N = q.n > 1 ? q.n - 1 : 1, first = q.last;
  double best = most;
  int found = -1;
  // (the piece that was nearest last time comes first, so that most of the others need no measuring; then all in their order. Where two are
  // as near, or all but, which of them is `last` shows in the skin: so what is passed over is only what could not have been found)
  for (int j = -1; j < N; j++) {
    const int i = j < 0 ? first : j;
    if (j >= 0) {
      if ((j & (RUN - 1)) == 0 && N > RUN) {
        const int s = j / RUN * SPAN;
        const double px = x - runs[s], py = y - runs[s + 1], pz = z - runs[s + 2], far = runs[s + 3] + clearOf(runs[s + 4], runs[s + 5], runs[s + 6], runs[s + 7], best);
        if (px * px + py * py + pz * pz > far * far) { j += RUN - 1; continue; }
      }
      if (j == first) continue;
    }
    const int g = i * SEG;
    const double dx = seg[g + 3], dy = seg[g + 4], dz = seg[g + 5], l2 = seg[g + 6];
    double qx = x - seg[g], qy = y - seg[g + 1], qz = z - seg[g + 2], t = 0;
    int o = i * NODE;
    bool between = false;
    const double on = qx * dx + qy * dy + qz * dz;
    if (on > 0) {
      if (on < l2) between = true, t = on / l2, qx -= dx * t, qy -= dy * t, qz -= dz * t;
      else t = 1, qx -= dx, qy -= dy, qz -= dz, o += NODE;
    }
    // (a piece that cannot be nearer than the best so far is not measured)
    const double q2 = qx * qx + qy * qy + qz * qz, far = clearOf(seg[g + 9], seg[g + 10], seg[g + 11], seg[g + 12], best);
    if (q2 > far * far) continue;
    const double v0 = sqrt(q2) - seg[g + 7];
    if ((v0 < 0 ? v0 : v0 * seg[g + 8]) >= best) continue;
    double a, b, c, rs, ru, rc;
    if (between) {
      const int m = o + NODE;
      const double f = 1 - t, sx = d[o + 3] * f + d[m + 3] * t, sy = d[o + 4] * f + d[m + 4] * t, sz = d[o + 5] * f + d[m + 5] * t, ux = d[o + 6] * f + d[m + 6] * t, uy = d[o + 7] * f + d[m + 7] * t, uz = d[o + 8] * f + d[m + 8] * t;
      a = qx * sx + qy * sy + qz * sz;
      b = qx * ux + qy * uy + qz * uz;
      c = qx * (sy * uz - sz * uy) + qy * (sz * ux - sx * uz) + qz * (sx * uy - sy * ux);
      const int w = b > 0 ? 10 : 11;
      rs = d[o + 9] * f + d[m + 9] * t;
      ru = d[o + w] * f + d[m + w] * t;
      rc = d[o + 14] * f + d[m + 14] * t;
    } else {
      // (past an end, which is where most points are to most pieces, it is the node there, as it stands)
      a = qx * d[o + 3] + qy * d[o + 4] + qz * d[o + 5];
      b = qx * d[o + 6] + qy * d[o + 7] + qz * d[o + 8];
      c = qx * d[o + 15] + qy * d[o + 16] + qz * d[o + 17];
      rs = d[o + 9];
      ru = b > 0 ? d[o + 10] : d[o + 11];
      rc = d[o + 14];
    }
    const double A = a / rs, B = b / ru, C = c / rc, A1 = A / rs, B1 = B / ru, C1 = C / rc, k1 = sqrt(A1 * A1 + B1 * B1 + C1 * C1);
    double k0 = sqrt(A * A + B * B + C * C);
    if (e != 2) {
      // (squared, it is nearer than the round one by a corner's worth at the most, and never under its longer side: the powers are dear, and mostly this rules it out)
      const double a2 = A * A, b2 = B * B, low = e > 2 ? sqrt(max(cut * (a2 + b2), a2, b2) * (1 - 1e-9) + C * C) : k0;
      if (low > 1 && low * (low - 1) >= best * k1) continue;
      k0 = sqrt(pow(pow(abs(A), e) + pow(abs(B), e), 2 / e) + C * C);
    }
    // (nowhere in a flat one is it deeper than half its thickness, though across its width this would say so)
    const double v = k1 > 1e-9 ? (k0 < 1 ? max((k0 * (k0 - 1)) / k1, -min(rs, ru, rc)) : (k0 * (k0 - 1)) / k1) : -min(rs, ru, rc);
    if (v < best) {
      best = v;
      found = i;
      const int p = i * NODE;
      hit = {d[p + 12] + d[p + 13] * t, a, b, c, (rs + ru) / 2};
    }
  }
  if (found < 0) return INF;
  q.last = found;
  return best;
}

void Flesh::mirror(bool on) {
  // (inside a limb the other side is a limb too)
  if (group && static_cast<int>(groups.size()) == group + 1) groups.push_back({groups[group].name + "'", groups[group].k});
  mirroring = on;
}
int Flesh::begin(std::string_view name, double k) {
  const int was = group;
  groups.push_back({Str(name), k});
  group = static_cast<int>(groups.size()) - 1;
  if (mirroring) groups.push_back({Str(name) + "'", k});
  return was;
}

void Flesh::add(Prim q) {
  const auto put = [&](Prim p) {
    // (who asked for the skin while it was still being drawn sees the rest of it later)
    forms.forget();
    forget();
    // (a sphere round it, to leave out what is far away)
    V3 lo{INF, INF, INF}, hi{-INF, -INF, -INF};
    double thin = INF;
    for (int i = 0; i < p.n; i++) {
      const int o = i * NODE;
      const double r = max(p.d[o + 9], p.d[o + 10], p.d[o + 11], p.d[o + 14]) * (p.e > 2 ? 1.2 : 1);
      thin = min(thin, p.d[o + 9], p.d[o + 10], p.d[o + 11]);
      for (int a = 0; a < 3; a++) lo[a] = min(lo[a], p.d[o + a] - r), hi[a] = max(hi[a], p.d[o + a] + r);
    }
    p.c = Vec3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
    p.R = hyp(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2;
    p.thin = thin;
    own.push_back(std::make_unique<Prim>(std::move(p)));
    (own.back()->cut.empty() ? static_cast<List<Prim*>&>(forms) : digs).push_back(own.back().get());
  };
  put(q);
  if (!mirroring) return;
  // (the other side: every X the other way, and "to the side" turned with it so that the frame stays a frame)
  for (int i = 0; i < q.n; i++) { const int o = i * NODE; for (const int k : {0, 4, 5, 6}) q.d[o + k] = -q.d[o + k]; }
  for (int& b : q.bones) b = skel.index[otherSide(skel.names[b])];
  if (q.group) q.group++;
  q.mirror = -1;
  put(std::move(q));
}

void Flesh::tube(const TubeForm& f, const Str& cut) {
  const int K = static_cast<int>(f.keys.size());
  if (!K) throw Refused("tube " + f.part + " has no keys");
  using Six = std::array<double, 6>;
  List<Six> ch;
  for (const TubeKey& e : f.keys) {
    if (!(e.r.x > 0) || !(e.r.y > 0) || !(e.r.z > 0)) throw Refused("tube " + f.part + ": a width that is not over 0");
    ch.push_back({e.p[0], e.p[1], e.p[2], e.r.x, e.r.y, e.r.z});
  }
  // a curve through the keys, by how far apart they are: no key is overshot by much, and nothing has a corner
  const bool plain = f.straight || K < 3;
  const int per = plain ? 3 : 5;
  const auto gap = [&](int i) { return max(1e-6, hyp(ch[i + 1][0] - ch[i][0], ch[i + 1][1] - ch[i][1], ch[i + 1][2] - ch[i][2])); };
  const auto slope = [&](int i, int c) -> double {
    if (plain) return 0;
    if (i == 0) return (ch[1][c] - ch[0][c]) / gap(0);
    if (i == K - 1) return (ch[K - 1][c] - ch[K - 2][c]) / gap(K - 2);
    const double h0 = gap(i - 1), h1 = gap(i), d0 = (ch[i][c] - ch[i - 1][c]) / h0, d1 = (ch[i + 1][c] - ch[i][c]) / h1;
    if (c >= 3) return d0 * d1 <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
    return (d0 * h1 + d1 * h0) / (h0 + h1);
  };
  const auto at = [&](int i, double u) {
    const double h = gap(i), u2 = u * u, u3 = u2 * u;
    Six out;
    for (int c = 0; c < 6; c++) {
      const double a = ch[i][c], b = ch[i + 1][c];
      out[c] = plain ? a + (b - a) * u : (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * h * slope(i, c) + (-2 * u3 + 3 * u2) * b + (u3 - u2) * h * slope(i + 1, c);
    }
    return out;
  };
  List<Six> pts{ch[0]};
  for (int i = 0; i + 1 < K; i++) {
    // as many pieces as the bend and the swelling between two keys need: under 3° from one to the next, or as many as there may be
    double most = 0;
    if (!plain) {
      const Six q[5] = {at(i, 0), at(i, 0.25), at(i, 0.5), at(i, 0.75), at(i, 1)};
      const double h = gap(i) / 4;
      Six w{};
      for (int j = 0; j < 3; j++) for (int c = 0; c < 6; c++) w[c] += abs(q[j + 2][c] - 2 * q[j + 1][c] + q[j][c]) / h;
      most = max(hyp(w[0], w[1], w[2]), w[3], w[4], w[5]);
    }
    const int n = static_cast<int>(clamp(ceil((most * 4) / 3 / 0.05), 1, per));
    for (int j = 1; j <= n; j++) pts.push_back(at(i, double(j) / n));
  }
  const int total = static_cast<int>(pts.size());
  Doubles d(total * NODE);
  const Vec3 side = (f.side ? Vec3(f.side) : Vec3(1, 0, 0)).normalize();
  double wayY = 0, wayZ = 0, len = 0;
  for (int i = 0; i < total; i++) {
    const Six &a = pts[max(0, i - 1)], &b = pts[min(total - 1, i + 1)], &p = pts[i];
    const int o = i * NODE;
    Vec3 t(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (t.lengthSq() < 1e-14) t.set(0, 0, 1);
    t.normalize();
    Vec3 s = side.clone().addScaledVector(t, -side.dot(t));
    if (s.lengthSq() < 1e-4) s.set(0, 1, 0).addScaledVector(t, -t.y);
    s.normalize();
    const Vec3 u = Vec3().crossVectors(t, s);
    wayY += u.y;
    wayZ += u.z;
    const double step = i < total - 1 ? hyp(pts[i + 1][0] - p[0], pts[i + 1][1] - p[1], pts[i + 1][2] - p[2]) : 0;
    const double node[15] = {p[0], p[1], p[2], s.x, s.y, s.z, u.x, u.y, u.z, p[3], p[4], p[5], len, step, max(1e-4, min(p[3], p[4], p[5]) * f.cap)};
    std::copy(node, node + 15, d.begin() + o);
    len += step;
  }
  // (up is up, whichever way along the tube goes; on one that stands upright, a leg, "up" is its front. One way for all of it, or it is wrung where it leans over)
  if (abs(wayY) > 0.7 * abs(wayZ) ? wayY < 0 : wayZ < 0) for (int i = 0; i < total; i++) for (int c = 6; c < 9; c++) d[i * NODE + c] *= -1;
  List<int> bones;
  for (const Str& b : f.bones) { const int i = skel.index[b]; if (i < 0) throw Refused("tube " + f.part + ": no bone " + b); bones.push_back(i); }
  // two bones that follow each other change over at the joint of the one that hangs on the other, and never before the last two did (the end of a hooked tail is near its root)
  Doubles cuts;
  double last = 0;
  for (size_t i = 0; i + 1 < bones.size(); i++) {
    const int a = bones[i], b = bones[i + 1];
    const Vec3& j = skel.at[skel.isUnder(skel.names[a], skel.names[b]) ? a : b];
    double best = INF, where = 0, wide = 0.02;
    for (int n = 0; n < total - 1; n++) {
      const int o = n * NODE, m = o + NODE;
      const double dx = d[m] - d[o], dy = d[m + 1] - d[o + 1], dz = d[m + 2] - d[o + 2], l2 = either(dx * dx + dy * dy + dz * dz, 1);
      const double v = clamp(((j.x - d[o]) * dx + (j.y - d[o + 1]) * dy + (j.z - d[o + 2]) * dz) / l2, 0, 1);
      const double e = hyp(j.x - d[o] - dx * v, j.y - d[o + 1] - dy * v, j.z - d[o + 2] - dz * v);
      if (e < best && d[o + 12] + d[o + 13] * v >= last - 1e-9) best = e, where = d[o + 12] + d[o + 13] * v, wide = (d[o + 9] + d[o + 10] + d[o + 11]) / 3;
    }
    last = max(last, where);
    cuts.push_back(last);
    cuts.push_back(wide);
  }
  add({.part = f.part, .group = group, .k = f.k, .e = f.e, .n = total, .d = std::move(d), .bones = std::move(bones), .cuts = std::move(cuts), .length = len, .cut = cut});
}

void Flesh::ball(const BallForm& f, const Str& cut) {
  const double a = (f.turn ? f.turn.x : 0) * PI / 180, b = (f.turn ? f.turn.y : 0) * PI / 180, c = (f.turn ? f.turn.z : 0) * PI / 180;
  Vec3 x(1, 0, 0), y(0, 1, 0);
  for (Vec3* v : {&x, &y}) v->applyAxisAngle({1, 0, 0}, a).applyAxisAngle({0, 1, 0}, b).applyAxisAngle({0, 0, 1}, c);
  Doubles d{f.at[0], f.at[1], f.at[2], x.x, x.y, x.z, y.x, y.y, y.z, f.r.x, f.r.y, f.r.y, 0, 0, f.r.z};
  d.resize(NODE);
  List<int> bones;
  if (!f.bone.empty()) {
    bones.push_back(skel.index[f.bone]);
    if (bones[0] < 0) throw Refused("ball " + f.part + ": no bone " + f.bone);
  }
  add({.part = f.part, .group = group, .k = f.k, .n = 1, .d = std::move(d), .bones = std::move(bones), .cut = cut});
}
void Flesh::dig(const DigForm& f) {
  if (!f.keys.empty()) tube({.part = f.cut, .keys = f.keys, .k = f.k, .side = f.side, .e = f.e, .cap = f.cap, .straight = f.straight}, f.cut);
  else ball({.part = f.cut, .at = f.at, .r = f.r, .k = f.k, .turn = f.turn}, f.cut);
}

void Flesh::mouth(const MouthForm& o) {
  forget();
  const double dy = o.tip[1] - o.corner[1], dz = o.tip[2] - o.corner[2], l = hyp(dy, dz);
  wedges.push_back({.cut = "mouth", .corner = o.corner, .dy = dy / l, .dz = dz / l, .tan = tan((o.open * PI) / 360), .gap = orElse(o.gap, cell * 1.4) / 2, .long_ = l * 1.6, .sag = o.sag, .k = o.k});
}
void Flesh::crease(const Pts& line, double width, double depth, std::string_view part) {
  forget();
  const auto put = [&](double s) {
    Crease c{.pts = {}, .n = static_cast<int>(line.size()), .width = width, .depth = depth, .lo = {INF, INF, INF}, .hi = {-INF, -INF, -INF}, .part = Str(part)};
    for (const Vec3& p : line) {
      const V3 e{p.x * s, p.y, p.z};
      for (int i = 0; i < 3; i++) c.pts.push_back(e[i]), c.lo[i] = min(c.lo[i], e[i] - 2.4 * width), c.hi[i] = max(c.hi[i], e[i] + 2.4 * width);
    }
    creases.push_back(std::move(c));
  };
  put(1);
  if (mirroring) put(-1);
}
void Flesh::relief(Fn<double(double x, double y, double z)> fn, double most) {
  forget();
  reliefs.push_back({std::move(fn), most});
}
void Flesh::finer(char axis, double from, double to, double by) { fines.push_back({axis == 'x' ? 0 : axis == 'y' ? 1 : 2, from, to, by}); }

double Flesh::wedge(const Wedge& w, double x, double y, double z) const {
  const double qy = y - w.corner[1], qz = z - w.corner[2], f = qy * w.dy + qz * w.dz, n = -qy * w.dz + qz * w.dy;
  // along the way, and off it; round at the corner; bowed by `sag`, most of it halfway
  const double u = clamp(f / w.long_, 0, 1), off = abs(n - w.sag * 4 * u * (1 - u));
  if (f < 0) return hyp(f, n) - w.gap;
  return max((off - w.gap - f * w.tan) / sqrt(1 + w.tan * w.tan), f - w.long_);
}

double Flesh::far(double x, double y, double z, const Forms& list, bool trunkOnly) const {
  double trunk = INF;
  // (forms come in the order they were drawn, a limb's together)
  for (const Prim* q : list) if (!q->group && !(trunk < INF && beyond(*q, x, y, z, trunk + q->k))) trunk = smin(trunk, away(*q, x, y, z, trunk + q->k, hits), q->k);
  double d = trunk;
  if (!trunkOnly) {
    double rest = trunk, limb = INF, one = INF, two = INF;
    int g = 0, whose = -1;
    const List<Prim*>& of = list.grouped();
    for (size_t i = 0; i <= of.size(); i++) {
      const Prim* q = i < of.size() ? of[i] : nullptr;
      if (!q || q->group != g) {
        if (g) {
          const double own = smin(trunk, limb, groups[g].k);
          const int l = legs.empty() ? -1 : legs[g];
          d = smin(d, own, 0.004);
          if (l < 0) rest = min(rest, own);
          else if (l == whose) one = min(one, limb);
          else if (limb < one) two = one, one = limb, whose = l;
          else two = min(two, limb);
        }
        if (!q) break;
        g = q->group;
        limb = INF;
      }
      if (!(limb < INF && beyond(*q, x, y, z, limb + q->k))) limb = smin(limb, away(*q, x, y, z, limb + q->k, hits), q->k);
    }
    // (two legs that touch: where one ends and the other begins there is a slit, or the mesh, which sees no gap under a cell,
    // makes them one and a web is drawn out between them at every stride. In the trunk there is none, nor in a tail or a head)
    if (two - one < slit) d = max(d, min(slit - two + one, rest - 0.004));
  }
  for (const Crease& c : creases) {
    if (x < c.lo[0] || y < c.lo[1] || z < c.lo[2] || x > c.hi[0] || y > c.hi[1] || z > c.hi[2]) continue;
    double m = INF, run = 0, where = 0;
    const double* p = c.pts.data();
    for (int i = 0; i + 1 < c.n; i++) {
      const int o = i * 3;
      const double dx = p[o + 3] - p[o], dy = p[o + 4] - p[o + 1], dz = p[o + 5] - p[o + 2], l2 = either(dx * dx + dy * dy + dz * dz, 1e-12);
      const double t = clamp(((x - p[o]) * dx + (y - p[o + 1]) * dy + (z - p[o + 2]) * dz) / l2, 0, 1), e = hyp(x - p[o] - dx * t, y - p[o + 1] - dy * t, z - p[o + 2] - dz * t), l = sqrt(l2);
      if (e < m) m = e, where = run + t * l;
      run += l;
    }
    // (it runs out at both ends as a pen line does)
    const double whole = either(run, 1), u = where / whole, taper = pow(max(0, 4 * u * (1 - u)), 0.4), v = m / c.width;
    if (v < 2.4) d += c.depth * taper * exp(-v * v);
  }
  for (const Relief& r : reliefs) if (abs(d) < r.most * 3 + 0.03) d -= r.fn(x, y, z);
  for (const Prim* q : digs) {
    if (hyp(x - q->c.x, y - q->c.y, z - q->c.z) > q->R + 0.05) continue;
    d = -smin(-d, away(*q, x, y, z, q->k - d, hits), q->k);
  }
  for (const Wedge& w : wedges) d = -smin(-d, wedge(w, x, y, z), w.k);
  return d;
}

Vec3& Flesh::normal(double x, double y, double z, Vec3& out, Among list, bool trunkOnly, double e) const {
  const double a = at(x + e, y - e, z - e, list, trunkOnly);
  const double b = at(x - e, y - e, z + e, list, trunkOnly);
  const double c = at(x - e, y + e, z - e, list, trunkOnly);
  const double d = at(x + e, y + e, z + e, list, trunkOnly);
  out.set(a - b - c + d, -a - b + c + d, -a + b - c + d);
  return out.lengthSq() > 1e-20 ? out.normalize() : out.set(0, 1, 0);
}

/** The place in `list` of the form a point belongs to, or -1. (All of them are measured, near or not: each keeps its nearest piece, `away`.) */
int Flesh::nearest(double x, double y, double z, const Forms& list, bool trunkOnly) const {
  const int n = static_cast<int>(list.size());
  if (static_cast<int>(to.d.size()) < n) for (Doubles* k : {&to.d, &to.s, &to.a, &to.b, &to.c, &to.r}) k->assign(n, 0);
  // (the trunk, and of the limbs the nearest: a thigh does not take the other thigh along)
  int near = 0, at = -1;
  double best = INF, least = INF;
  for (int i = 0; i < n; i++) {
    const Prim& q = *list[i];
    const double v = to.d[i] = away(q, x, y, z, INF, hits);
    to.s[i] = hits.s, to.a[i] = hits.a, to.b[i] = hits.b, to.c[i] = hits.c, to.r[i] = hits.r;
    if (!trunkOnly && q.group && !q.bones.empty() && v < best) best = v, near = q.group;
  }
  for (int i = 0; i < n; i++) { const Prim& q = *list[i]; if (!q.bones.empty() && (!q.group || (q.group == near && !trunkOnly)) && to.d[i] < least) least = to.d[i], at = i; }
  to.near = near;
  return at;
}

Weighed Flesh::weigh(double x, double y, double z, Among list, bool trunkOnly) const {
  return weighBy ? weighBy(x, y, z, list.of ? *list.of : forms, trunkOnly) : ownWeigh(x, y, z, list, trunkOnly);
}
Weighed Flesh::ownWeigh(double x, double y, double z, Among list, bool trunkOnly) const {
  Weighed out;
  return weigh(x, y, z, out, list.of ? *list.of : forms, trunkOnly);
}
Weighed& Flesh::weigh(double x, double y, double z, Weighed& w, const Forms& list, bool trunkOnly) const {
  Skin& out = w.skin;
  out.fill(0);
  const int own = nearest(x, y, z, list, trunkOnly);
  if (own < 0) { w.form = nullptr, w.s = w.a = w.b = 0; return w; }
  const Prim& form = *list[own];
  const double least = to.d[own];
  w.form = &form, w.s = to.s[own], w.a = to.a[own], w.b = to.b[own];
  for (size_t i = 0; i < list.size(); i++) {
    const Prim& q = *list[i];
    if (q.bones.empty() || (q.group && (q.group != to.near || trunkOnly))) continue;
    const double wide = 0.7 * max(q.k, form.k, q.group != form.group ? groups[max(q.group, form.group)].k : 0) + 0.004, h = 1 - (to.d[i] - least) / wide;
    if (h <= 0) continue;
    double left = h * h;
    for (size_t n = 0; n + 1 < q.bones.size(); n++) {
      const double c = q.cuts[n * 2], r = min(q.cuts[n * 2 + 1], q.length * 0.4), v = smoothstep(c - r, c + r, to.s[i]), take = left * (1 - v);
      out[q.bones[n]] = float(out[q.bones[n]] + take);
      left -= take;
    }
    out[q.bones.back()] = float(out[q.bones.back()] + left);
  }
  // over a mouth is head, under it is jaw
  if (!skel.roles.jaw.empty()) {
    const int J = skel.index[skel.roles.jaw], H = skel.index[skel.roles.head];
    for (const Wedge& m : wedges) {
      const double qy = y - m.corner[1], qz = z - m.corner[2], f = qy * m.dy + qz * m.dz, n = qy * m.dz - qz * m.dy, u = clamp(f / m.long_, 0, 1);
      const double both = double(out[J]) + double(out[H]), v = smoothstep(-2.4 * m.gap - 0.02, m.gap + 0.01, f);
      const double low = n + m.sag * 4 * u * (1 - u) < 0 ? 1 : 0;
      out[J] = float(double(out[J]) * (1 - v) + both * low * v);
      out[H] = float(both - double(out[J]));
    }
  }
  double sum = 0;
  for (const float v : out) sum += v;
  for (float& v : out) v = float(v / either(sum, 1));
  return w;
}

std::string_view Flesh::dug(double x, double y, double z) const {
  const double tol = cell * 0.35;
  for (const Wedge& w : wedges) if (abs(wedge(w, x, y, z)) < tol) return w.cut;
  for (const Prim* q : digs) if (hyp(x - q->c.x, y - q->c.y, z - q->c.z) < q->R + tol && abs(away(*q, x, y, z, INF, hits)) < tol) return q->cut;
  return {};
}
std::string_view Flesh::cutAt(double x, double y, double z) const {
  const double tol = cell * 0.22;
  for (const Wedge& w : wedges) if (wedge(w, x, y, z) < tol) return w.cut;
  for (const Prim* q : digs) if (hyp(x - q->c.x, y - q->c.y, z - q->c.z) < q->R + tol && away(*q, x, y, z, INF, hits) < tol) return q->cut;
  return {};
}

void Flesh::forget() const {
  asked.clear();
  measured.reset();
}
/**
 * What was found before for the same question. Plates share their corners, and a strap puts each of them back on the skin; the line of
 * the back is asked for by whatever lies on it. How a search goes on after its first step hangs on what is asked (`ask`, with
 * what that step measured) and on every form's `last`: where all of that is as it was, so is the rest, and each `last` goes where it went.
 */
template <class F> Flesh::Found Flesh::again(const Doubles& ask, bool trunkOnly, F go) const {
  if (!measured) {
    measured.emplace();
    for (const Prim* q : forms) { (*measured)[0].push_back(q); if (!q->group) (*measured)[1].push_back(q); }
    for (auto& e : *measured) for (const Prim* q : digs) e.push_back(q);
  }
  const List<const Prim*>& of = (*measured)[trunkOnly ? 1 : 0];
  const size_t n = of.size();
  double key = 0;
  for (const double a : ask) key = key * 31.7 + a;
  uint64_t bits;
  key += 0.0;
  std::memcpy(&bits, &key, sizeof bits);
  if (const auto it = asked.find(bits); it != asked.end())
    for (const Asked& w : it->second) {
      bool alike = w.ask.size() == ask.size();
      for (size_t i = 0; alike && i < ask.size(); i++) alike = same(w.ask[i], ask[i]);
      for (size_t i = 0; alike && i < n; i++) alike = w.from[i] == of[i]->last;
      if (!alike) continue;
      for (size_t i = 0; i < n; i++) of[i]->last = w.to[i];
      return w.found;
    }
  const auto lasts = [&] { std::vector<uint16_t> a(n); for (size_t i = 0; i < n; i++) a[i] = static_cast<uint16_t>(of[i]->last); return a; };
  std::vector<uint16_t> from = lasts();
  Found found = go();
  List<Asked>& all = asked[bits];
  if (all.size() < 8) all.push_back({ask, std::move(from), lasts(), found});
  return found;
}

Opt<Vec3> Flesh::hit(const Pt& from, const Pt& dir, double far, bool trunkOnly) const {
  const Vec3 o = from, v = Vec3(dir).normalize();
  Vec3 p;
  const auto f = [&](double t) { p.copy(o).addScaledVector(v, t); return at(p.x, p.y, p.z, {}, trunkOnly); };
  double t = 0, was = 0, d = f(0);
  const bool inside = d < 0;
  return again({o.x, o.y, o.z, d, v.x, v.y, v.z, far, trunkOnly ? 1.0 : 0.0}, trunkOnly, [&]() -> Found {
    for (int i = 0; i < 400 && t < far; i++) {
      was = t;
      t += max(0.002, min(0.02, abs(d) * 0.7));
      if (((d = f(t)) < 0) != inside) {
        for (int k = 0; k < 18; k++) { const double m = (was + t) / 2; if ((f(m) < 0) == inside) was = m; else t = m; }
        f(t);
        return {p, {}};
      }
    }
    return {};
  }).p;
}
Onto Flesh::ownOnto(const Pt& q, bool trunkOnly) const {
  Vec3 p = q, n;
  double d = at(p.x, p.y, p.z, {}, trunkOnly);
  const Found found = again({p.x, p.y, p.z, d, trunkOnly ? 1.0 : 0.0}, trunkOnly, [&]() -> Found {
    for (int i = 0; i < 24; i++) {
      if (i) d = at(p.x, p.y, p.z, {}, trunkOnly);
      normal(p.x, p.y, p.z, n, {}, trunkOnly);
      p.addScaledVector(n, -clamp(d, -0.05, 0.05) * 0.9);
      if (abs(d) < 1e-5) break;
    }
    normal(p.x, p.y, p.z, n, {}, trunkOnly);
    return {p, n};
  });
  return {*found.p, *found.n};
}

std::shared_ptr<const FleshMesh> Flesh::mesh(double detail, std::shared_ptr<const FleshMesh> made) {
  if (forms.empty()) throw Refused("an animal with no flesh");
  List<int> of;
  for (size_t b = 0; b < skel.names.size(); b++) {
    int leg = -1;
    for (int i = static_cast<int>(b); i >= 0 && leg < 0; i = skel.parent[i])
      for (size_t l = 0; l < skel.legs.size() && leg < 0; l++) if (skel.legs[l].toe == skel.names[i] || includes(skel.legs[l].bones, skel.names[i])) leg = static_cast<int>(l);
    of.push_back(leg);
  }
  legs.assign(groups.size(), -1);
  for (const Prim* q : forms) if (q->group) for (const int b : q->bones) legs[q->group] = max(legs[q->group], of[b]);
  const double cell = this->cell / max(0.15, detail);
  V3 lo{INF, INF, INF}, hi{-INF, -INF, -INF};
  double out_ = 0, up = 0;
  for (const Relief& r : reliefs) out_ += r.most;
  for (const Crease& c : creases) up = max(up, -c.depth);
  const double more = out_ + up;
  // (as wide as the full mesh needs it: a coarse one would lose a thin leg to it)
  slit = 1.5 * min(cell, this->cell);
  forget();
  List<Prim*> all = forms;
  all.insert(all.end(), digs.begin(), digs.end());
  if (made) {
    for (size_t i = 0; i < all.size(); i++) all[i]->last = made->last[i];
    return made;
  }
  for (const Prim* q : forms)
    for (int i = 0; i < q->n; i++) {
      const double *d = q->d.data() + i * NODE, r = max(d[9], d[10], d[11], d[14]) * (q->e > 2 ? 1.15 : 1);
      for (int a = 0; a < 3; a++) lo[a] = min(lo[a], d[a] - r), hi[a] = max(hi[a], d[a] + r);
    }
  const double pad = 2.5 * cell + more + 0.02;
  // the lines of the grid along each axis, closer together where it is to be finer
  const auto lines = [&](int a, double from, double to) {
    const auto size = [&](double v) { double s = cell; for (const Finer& f : fines) if (f.axis == a && v >= f.from - cell && v <= f.to) s = min(s, cell / f.by); return s; };
    Doubles out{from};
    while (out.back() < to) {
      const double v = out.back(), last = out.size() > 1 ? v - out[out.size() - 2] : size(v);
      // (from one size to the other in steps, or cells on the way are slivers)
      out.push_back(v + clamp(size(v), last / 1.35, last * 1.35));
    }
    return out;
  };
  // the two halves of the body get the same mesh: x runs out from the middle both ways
  const Doubles half = lines(0, 0, max(abs(lo[0]), abs(hi[0])) + pad), Y = lines(1, lo[1] - pad, hi[1] + pad), Z = lines(2, lo[2] - pad, hi[2] + pad);
  Doubles X;
  for (size_t i = half.size() - 1; i > 0; i--) X.push_back(-half[i]);
  X.insert(X.end(), half.begin(), half.end());
  const int nx = static_cast<int>(X.size()), ny = static_cast<int>(Y.size()), nz = static_cast<int>(Z.size());
  if (double(nx) * ny * nz > 40e6) throw Refused("a grid of " + std::to_string(nx) + " × " + std::to_string(ny) + " × " + std::to_string(nz) + ": the cells (" + text(cell) + ") are too small for the animal, which should be about 1 long");
  Floats V(size_t(nx) * ny * nz, 1.0f);
  const auto at = [&](int i, int j, int k) { return i + nx * (j + ny * k); };
  constexpr int B = 4;
  const int bx = (nx - 1 + B - 1) / B, by = (ny - 1 + B - 1) / B, bz = (nz - 1 + B - 1) / B;
  List<std::unique_ptr<Forms>> lists(size_t(bx) * by * bz);
  std::vector<uint8_t> done(V.size());
  // block by block: what is far from the skin is not looked at, and near it only the forms that reach there
  for (int c = 0; c < bz; c++)
    for (int b = 0; b < by; b++)
      for (int a = 0; a < bx; a++) {
        const int i0 = a * B, j0 = b * B, k0 = c * B, i1 = min(nx - 1, i0 + B), j1 = min(ny - 1, j0 + B), k1 = min(nz - 1, k0 + B);
        const double x = (X[i0] + X[i1]) / 2, y = (Y[j0] + Y[j1]) / 2, z = (Z[k0] + Z[k1]) / 2, R = hyp(X[i1] - X[i0], Y[j1] - Y[j0], Z[k1] - Z[k0]) / 2;
        const auto inside = [&] { for (int k = k0; k <= k1; k++) for (int j = j0; j <= j1; j++) for (int i = i0; i <= i1; i++) if (!done[at(i, j, k)]) V[at(i, j, k)] = -1; };
        Forms list;
        double deep = INF;
        for (Prim* q : forms) {
          const double reach = max(q->k, groups[q->group].k) + more + 0.01;
          if (hyp(x - q->c.x, y - q->c.y, z - q->c.z) > q->R + R + reach) continue;
          const double d = away(*q, x, y, z, INF, hits);
          if (d < R * 1.6 + reach) list.push_back(q);
          deep = min(deep, d);
        }
        if (list.empty()) continue;
        const auto digsHere = [&] {
          for (const Prim* q : digs) if (hyp(x - q->c.x, y - q->c.y, z - q->c.z) < q->R + R + 0.02) return true;
          for (const Wedge& w : wedges) if (wedge(w, x, y, z) < R * 1.5) return true;
          return false;
        };
        if (deep < -(R * 2.2 + more + 0.03) && !digsHere()) { inside(); continue; }
        // (near a form is not always near the skin: where forms run together, and along the way to a neighbour)
        const double mid = far(x, y, z, list, false);
        if (abs(mid) > R * 1.7 + more + 0.012) {
          if (mid < 0) inside();
          continue;
        }
        Forms& own = *(lists[a + size_t(bx) * (b + by * c)] = std::make_unique<Forms>(std::move(list)));
        for (int k = k0; k <= k1; k++)
          for (int j = j0; j <= j1; j++)
            for (int i = i0; i <= i1; i++) {
              const int n = at(i, j, k);
              if (done[n]) continue;
              done[n] = 1;
              double v = far(X[i], Y[j], Z[k], own, false);
              if (abs(v) < 1e-9) v = 1e-9;
              V[n] = float(v);
            }
      }
  // one vertex in every cell the skin goes through
  List<int> cellOf(V.size(), -1), from;
  Doubles pos;
  for (int k = 0; k < nz - 1; k++)
    for (int j = 0; j < ny - 1; j++)
      for (int i = 0; i < nx - 1; i++) {
        const int block = i / B + bx * (j / B + by * (k / B));
        if (!lists[block]) continue;
        double sx = 0, sy = 0, sz = 0;
        int n = 0;
        const auto edge = [&](int i0, int j0, int k0, int i1, int j1, int k1) {
          const double a = V[at(i0, j0, k0)], b = V[at(i1, j1, k1)];
          if ((a < 0) == (b < 0)) return;
          const double t = a / (a - b);
          sx += X[i0] + (X[i1] - X[i0]) * t;
          sy += Y[j0] + (Y[j1] - Y[j0]) * t;
          sz += Z[k0] + (Z[k1] - Z[k0]) * t;
          n++;
        };
        for (int q = 0; q < 4; q++) {
          const int u = q & 1, v = q >> 1;
          edge(i, j + u, k + v, i + 1, j + u, k + v);
          edge(i + u, j, k + v, i + u, j + 1, k + v);
          edge(i + u, j + v, k, i + u, j + v, k + 1);
        }
        if (!n) continue;
        cellOf[at(i, j, k)] = static_cast<int>(pos.size() / 3);
        pos.insert(pos.end(), {sx / n, sy / n, sz / n});
        from.push_back(block);
      }
  // and four of them round every edge of the grid it crosses
  List<int> quads;
  const auto quad = [&](int a, int b, int c, int d, bool flip) {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) quads.insert(quads.end(), {a, d, c, b}); else quads.insert(quads.end(), {a, b, c, d});
  };
  for (int k = 1; k < nz - 1; k++)
    for (int j = 1; j < ny - 1; j++)
      for (int i = 1; i < nx - 1; i++) {
        const bool v = V[at(i, j, k)] < 0;
        if (v != (V[at(i + 1, j, k)] < 0)) quad(cellOf[at(i, j - 1, k - 1)], cellOf[at(i, j, k - 1)], cellOf[at(i, j, k)], cellOf[at(i, j - 1, k)], !v);
        if (v != (V[at(i, j + 1, k)] < 0)) quad(cellOf[at(i - 1, j, k - 1)], cellOf[at(i - 1, j, k)], cellOf[at(i, j, k)], cellOf[at(i, j, k - 1)], !v);
        if (v != (V[at(i, j, k + 1)] < 0)) quad(cellOf[at(i - 1, j - 1, k)], cellOf[at(i, j - 1, k)], cellOf[at(i, j, k)], cellOf[at(i - 1, j, k)], !v);
      }
  const int nv = static_cast<int>(pos.size() / 3);
  const auto settle = [&](int times) {
    Vec3 n;
    for (int v = 0; v < nv; v++) {
      const int o = v * 3;
      const Forms& list = *lists[from[v]];
      for (int t = 0; t < times; t++) {
        const double d = far(pos[o], pos[o + 1], pos[o + 2], list, false);
        if (abs(d) < cell * 0.002) break;
        normal(pos[o], pos[o + 1], pos[o + 2], n, list);
        const double m = clamp(d, -cell * 0.5, cell * 0.5);
        pos[o] -= n.x * m; pos[o + 1] -= n.y * m; pos[o + 2] -= n.z * m;
      }
    }
  };
  settle(2);
  // the vertices even out along the skin, and are put back on it
  Doubles sum(pos.size());
  std::vector<uint8_t> cnt(nv);
  for (int pass = 0; pass < 2; pass++) {
    std::fill(sum.begin(), sum.end(), 0.0);
    std::fill(cnt.begin(), cnt.end(), uint8_t(0));
    for (size_t q = 0; q < quads.size(); q += 4)
      for (int e = 0; e < 4; e++) {
        const int a = quads[q + e], b = quads[q + ((e + 1) & 3)];
        for (int c = 0; c < 3; c++) sum[a * 3 + c] += pos[b * 3 + c], sum[b * 3 + c] += pos[a * 3 + c];
        cnt[a]++;
        cnt[b]++;
      }
    for (int v = 0; v < nv; v++) if (cnt[v]) for (int c = 0; c < 3; c++) pos[v * 3 + c] += 0.5 * (sum[v * 3 + c] / cnt[v] - pos[v * 3 + c]);
    settle(pass ? 2 : 1);
  }
  // (what is loose inside, a bubble between two forms, is left out: only the piece that the most vertices are of)
  List<int> root(nv), size(nv), keep(nv, -1);
  std::iota(root.begin(), root.end(), 0);
  const auto find = [&](int a) { while (root[a] != a) a = root[a] = root[root[a]]; return a; };
  for (size_t q = 0; q < quads.size(); q += 4) for (int e = 1; e < 4; e++) { const int a = find(quads[q + e]); root[a] = find(quads[q]); }
  int most = 0, kept = 0;
  for (int v = 0; v < nv; v++) most = max(most, ++size[find(v)]);
  for (int v = 0; v < nv; v++) if (size[find(v)] > most * 0.02) keep[v] = kept++;
  const auto made2 = std::make_shared<FleshMesh>();
  FleshMesh& out = *made2;
  const auto pick = [&](int a, int b) { const double x = pos[a * 3] - pos[b * 3], y = pos[a * 3 + 1] - pos[b * 3 + 1], z = pos[a * 3 + 2] - pos[b * 3 + 2]; return x * x + y * y + z * z; };
  for (size_t q = 0; q < quads.size(); q += 4) {
    const int a = quads[q], b = quads[q + 1], c = quads[q + 2], d = quads[q + 3];
    if (keep[a] < 0) continue;
    const uint32_t A = keep[a], C = keep[c], D = keep[d], E = keep[b];
    if (pick(a, c) <= pick(b, d)) out.idx.insert(out.idx.end(), {A, E, C, A, C, D});
    else out.idx.insert(out.idx.end(), {A, E, D, E, C, D});
  }
  out.pos.resize(kept * 3);
  out.nor.resize(kept * 3);
  out.si.resize(kept * 4);
  out.sw.resize(kept * 4);
  out.form.resize(kept);
  out.dug.resize(kept);
  for (const Wedge& w : wedges) if (!includes(out.cuts, w.cut)) out.cuts.push_back(w.cut);
  for (const Prim* q : digs) if (!includes(out.cuts, q->cut)) out.cuts.push_back(q->cut);
  std::unordered_map<const Prim*, int> ix;
  for (size_t i = 0; i < forms.size(); i++) ix[forms[i]] = static_cast<int>(i);
  Weighed weighed;
  Vec3 n;
  for (int v = 0; v < nv; v++) {
    const int w = keep[v];
    if (w < 0) continue;
    const double x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    const Forms& list = *lists[from[v]];
    Vec3(x, y, z).toArray(out.pos, w * 3);
    normal(x, y, z, n, list).toArray(out.nor, w * 3);
    if (weighBy) weighed = weighBy(x, y, z, list, false);
    else weigh(x, y, z, weighed, list, false);
    out.form[w] = static_cast<uint16_t>(weighed.form ? ix[weighed.form] : 0);
    strongest(weighed.skin, &out.si[w * 4], &out.sw[w * 4]);
    const std::string_view cut = dug(x, y, z);
    out.dug[w] = static_cast<uint8_t>(cut.empty() ? 0 : 1 + (std::find(out.cuts.begin(), out.cuts.end(), cut) - out.cuts.begin()));
  }
  for (const Prim* q : all) out.last.push_back(static_cast<uint16_t>(q->last));
  return made2;
}

void Flesh::place(int form, double x, double y, double z, Place& out) const {
  const Prim& q = *forms[form];
  away(q, x, y, z, INF, hits);
  told(q, x, out);
}
void Flesh::placed(double x, double y, double z, Place& out) const {
  const int i = nearest(x, y, z, forms, false);
  if (i < 0) return;
  hits = {to.s[i], to.a[i], to.b[i], to.c[i], to.r[i]};
  told(*forms[i], x, out);
}
void Flesh::told(const Prim& q, double x, Place& out) const {
  out.part = q.part;
  out.s = q.length != 0 ? hits.s / q.length : 0;
  out.along = hits.s;
  out.round = (atan2(hits.b, abs(hits.a)) * 180) / PI;
  out.wide = hyp(hits.a, hits.b);
  out.past = hits.c;
  out.girth = hits.r;
  out.side = q.group ? q.mirror : x < 0 ? -1 : 1;
}

void strongest(const Skin& s, uint16_t* si, float* sw) {
  double sum = 0;
  int used[4] = {-1, -1, -1, -1};
  for (int k = 0; k < 4; k++) {
    int b = 0;
    double w = 0;
    for (int i = 0; i < BONE_COUNT; i++) if (s[i] > w && i != used[0] && i != used[1] && i != used[2]) w = s[i], b = i;
    used[k] = b;
    si[k] = static_cast<uint16_t>(w > 0.004 ? b : 0);
    sw[k] = float(w > 0.004 ? w : 0);
    sum += sw[k];
  }
  for (int k = 0; k < 4; k++) sw[k] = float(sw[k] / either(sum, 1));
}

}  // namespace fx::animals
