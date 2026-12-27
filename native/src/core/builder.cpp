#include "builder.h"

#include "math.h"

namespace fx {

namespace {

/** Keep the 4 strongest influences of `s`, as the `k`th of `out`. */
void strongest(const Skin& s, uint8_t* i, double* w) {
  int i0 = 0, i1 = 0, i2 = 0, i3 = 0;
  double w0 = 0, w1 = 0, w2 = 0, w3 = 0;
  for (int b = 0; b < BONE_COUNT; b++) {
    const double x = s[b];
    if (x <= w3) continue;
    if (x > w0) { i3 = i2; w3 = w2; i2 = i1; w2 = w1; i1 = i0; w1 = w0; i0 = b; w0 = x; }
    else if (x > w1) { i3 = i2; w3 = w2; i2 = i1; w2 = w1; i1 = b; w1 = x; }
    else if (x > w2) { i3 = i2; w3 = w2; i2 = b; w2 = x; }
    else { i3 = b; w3 = x; }
  }
  const double sum = either(w0 + w1 + w2 + w3, 1);
  i[0] = static_cast<uint8_t>(i0);
  i[1] = static_cast<uint8_t>(i1);
  i[2] = static_cast<uint8_t>(i2);
  i[3] = static_cast<uint8_t>(i3);
  w[0] = w0 / sum;
  w[1] = w1 / sum;
  w[2] = w2 / sum;
  w[3] = w3 / sum;
}

// rows that fall in a tear are gathered into this much of t at its edge, so the grid stays whole
constexpr double GATHER = 0.003;

/** The numbers of `own` with those of `more` between its ends: one of its own that all but falls on one of those gives way to it. */
Doubles merged(const Doubles& own, const Doubles& more, bool closed) {
  const int n = static_cast<int>(own.size());
  const double a = own[0], b = own[n - 1], step = (b - a) / max(1, n - 1), eps = step * 0.04;
  Doubles add;
  for (double x : more) if (x > a + eps && x < (closed ? b + step - eps : b - eps)) add.push_back(x);
  if (add.empty()) return own;
  Doubles out;
  for (int i = 0; i < n; i++) {
    const double x = own[i];
    if (i == 0 || (!closed && i == n - 1) || std::all_of(add.begin(), add.end(), [&](double y) { return abs(y - x) > step * 0.3; })) out.push_back(x);
  }
  out.insert(out.end(), add.begin(), add.end());
  std::stable_sort(out.begin(), out.end());
  return out;
}

/** The grid itself; `put` appends the vertex of row i, column j. */
template <class Put> void grid(Sink& sink, int rows, int cols, const Floats& P, const GridOpts& opts, Put put) {
  const bool closed = opts.closed;
  Floats N(rows * cols * 3);
  double vote = 0;
  List<int> degenerate;
  const Floats* hint = opts.hint;
  Vec3 n;
  for (int i = 0; i < rows; i++) {
    for (int j = 0; j < cols; j++) {
      const int jp = closed ? (j + 1) % cols : min(j + 1, cols - 1);
      const int jm = closed ? (j + cols - 1) % cols : max(j - 1, 0);
      const int ip = min(i + 1, rows - 1);
      const int im = max(i - 1, 0);
      const float *a = &P[(i * cols + jp) * 3], *b = &P[(i * cols + jm) * 3], *c = &P[(ip * cols + j) * 3], *d = &P[(im * cols + j) * 3];
      const double ux = double(a[0]) - b[0], uy = double(a[1]) - b[1], uz = double(a[2]) - b[2], vx = double(c[0]) - d[0], vy = double(c[1]) - d[1], vz = double(c[2]) - d[2];
      n.set(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
      const double len = n.length();
      const int o = (i * cols + j) * 3;
      if (len < 1e-12) {
        degenerate.push_back(i * cols + j);
        continue;
      }
      n.multiplyScalar(1 / len);
      N[o] = float(n.x); N[o + 1] = float(n.y); N[o + 2] = float(n.z);
      if (hint) vote += n.x * (*hint)[o] + n.y * (*hint)[o + 1] + n.z * (*hint)[o + 2];
    }
  }
  // Degenerate vertices borrow the average normal of their nearest valid row.
  for (const int vi : degenerate) {
    const int i = vi / cols;
    n.set(0, 0, 0);
    for (int d = 1; d < rows && n.lengthSq() < 1e-12; d++) {
      for (const int ii : {i - d, i + d}) {
        if (ii < 0 || ii >= rows) continue;
        for (int jj = 0; jj < cols; jj++) {
          const int o = (ii * cols + jj) * 3;
          n.x += N[o]; n.y += N[o + 1]; n.z += N[o + 2];
        }
      }
    }
    if (n.lengthSq() < 1e-12) n.set(0, 1, 0);
    n.normalize();
    const int o = vi * 3;
    N[o] = float(n.x); N[o + 1] = float(n.y); N[o + 2] = float(n.z);
  }
  bool flip = vote < 0;
  if (opts.flip) flip = !flip;
  const double sgn = flip ? -1 : 1;
  const int base = sink.count();
  const int vc = closed ? cols + 1 : cols;
  sink.grids.insert(sink.grids.end(), {base, rows, vc});
  const V2 scale = opts.uv.value_or(V2{1, 1});
  // Real-size UVs: u follows the mean arc length across the columns, v along
  // the rows, so detail textures keep their scale on every part. Closed loops
  // are rounded to whole half-units so that tiles meet at the seam.
  Floats U(vc), V(rows);
  if (!opts.uvs) {
    const auto dist = [&](int a, int b) { return hyp(double(P[a * 3]) - P[b * 3], double(P[a * 3 + 1]) - P[b * 3 + 1], double(P[a * 3 + 2]) - P[b * 3 + 2]); };
    for (int j = 1; j < vc; j++) {
      double sum = 0;
      int many = 0;
      for (int i = 0; i < rows; i++) {
        const double d = dist(i * cols + (j % cols), i * cols + j - 1);
        if (d > 1e-7) { sum += d; many++; }
      }
      U[j] = float(double(U[j - 1]) + (many ? sum / many : 0));
    }
    for (int i = 1; i < rows; i++) {
      double sum = 0;
      for (int j = 0; j < cols; j++) sum += dist(i * cols + j, (i - 1) * cols + j);
      V[i] = float(double(V[i - 1]) + sum / cols);
    }
    double ku = scale[0] / UV_UNIT;
    if (closed && U[vc - 1] > 0) {
      const double total = (double(U[vc - 1]) / UV_UNIT) * scale[0];
      ku *= max(0.5, round(total * 2) / 2) / total;
    }
    for (int j = 0; j < vc; j++) U[j] = float(double(U[j]) * ku);
    for (int i = 0; i < rows; i++) V[i] = float(double(V[i]) * (scale[1] / UV_UNIT));
  }
  for (int i = 0; i < rows; i++) {
    for (int j = 0; j < vc; j++) {
      const int jj = j % cols;
      const int o = (i * cols + jj) * 3;
      double u = U[j], v = V[i];
      if (opts.uvs) {
        // explicit layouts carry one extra column when closed, so the seam can wrap
        const int k = (i * vc + j) * 2;
        u = (*opts.uvs)[k];
        v = (*opts.uvs)[k + 1];
      }
      put(Vec3(P[o], P[o + 1], P[o + 2]), Vec3(N[o] * sgn, N[o + 1] * sgn, N[o + 2] * sgn), u, v, i, jj);
    }
  }
  const auto same = [&](int a, int b) {
    const double *p = &sink.pos[a * 3], *q = &sink.pos[b * 3];
    const double dx = p[0] - q[0], dy = p[1] - q[1], dz = p[2] - q[2];
    return dx * dx + dy * dy + dz * dz < 1e-14;
  };
  const auto tri = [&](int a, int b, int c) {
    if (same(a, b) || same(b, c) || same(a, c)) return;
    if (flip) sink.idx.insert(sink.idx.end(), {a, c, b});
    else sink.idx.insert(sink.idx.end(), {a, b, c});
  };
  for (int i = 0; i < rows - 1; i++) {
    for (int j = 0; j < vc - 1; j++) {
      if (opts.cut && opts.cut(i, j)) continue;
      const int a = base + i * vc + j;
      const int b = a + 1;
      const int c = a + vc;
      const int d = c + 1;
      if (opts.turned && opts.turned(j % cols, i)) {
        tri(a, b, d);
        tri(a, d, c);
      } else {
        tri(a, b, c);
        tri(b, d, c);
      }
    }
  }
}

/**
 * For a closed ring of a round section that no one "up" does for (a coil that stands: straight up at its side, level at
 * its top): a frame carried on from row to row, and what is left over when it comes round again taken out a little at a
 * row. Nothing where the frames of `up` do, or where the section is not round.
 */
Opt<List<Vec3>> spun(const List<Vec3>& pts, const Vec3& up, const Of<Girth(double)>& radius) {
  const int n = static_cast<int>(pts.size());
  const Vec3 side(1, 0, 0);
  List<Vec3> tans, own;
  for (int i = 0; i < n; i++) {
    const Girth r = radius(double(i) / n);
    if (!r.round && abs(r.along - r.across) > 1e-4) return {};
    tans.push_back(pts[(i + 1) % n].clone().sub(pts[(i + n - 1) % n]).normalize());
  }
  for (const Vec3& t : tans) {
    Vec3 b;
    b.crossVectors(t, up);
    if (b.lengthSq() < 1e-6) b.crossVectors(t, side);
    own.push_back(b.normalize());
  }
  bool bad = false;
  for (int i = 1, s = 1; i <= n && !bad; i++) {
    const double d = own[i % n].dot(own[i - 1]) * s;
    if (d < 0) s = -s;
    bad = abs(d) < 0.6;
  }
  if (!bad) return {};
  List<Vec3> out{own[0]};
  Vec3 b = own[0];
  for (int i = 1; i <= n; i++) {
    const Vec3& t = tans[i % n];
    b.addScaledVector(t, -b.dot(t));
    if (b.lengthSq() < 0.05) b.crossVectors(t, side);
    b.normalize();
    if (i < n) out.push_back(b);
  }
  Vec3 turned;
  turned.crossVectors(b, out[0]);
  const double over = atan2(turned.dot(tans[0]), b.dot(out[0]));
  for (int i = 0; i < n; i++) out[i].applyAxisAngle(tans[i], (over * i) / n);
  return out;
}

}  // namespace

int Sink::vertex(const Vec3& p, const Vec3& n, double u, double v, const Skin& s) {
  uint8_t i[4];
  double w[4];
  strongest(s, i, w);
  const int at = count();
  pos.insert(pos.end(), {p.x, p.y, p.z});
  nor.insert(nor.end(), {n.x, n.y, n.z});
  uv.insert(uv.end(), {u, v});
  si.insert(si.end(), i, i + 4);
  sw.insert(sw.end(), w, w + 4);
  return at;
}

int Sink::packed(const Vec3& p, const Vec3& n, double u, double v, const Skins& s, int k) {
  const int at = count(), o = k * 4;
  pos.insert(pos.end(), {p.x, p.y, p.z});
  nor.insert(nor.end(), {n.x, n.y, n.z});
  uv.insert(uv.end(), {u, v});
  si.insert(si.end(), s.i.begin() + o, s.i.begin() + o + 4);
  sw.insert(sw.end(), s.w.begin() + o, s.w.begin() + o + 4);
  return at;
}

void addGrid(Sink& sink, int rows, int cols, const Floats& P, const Fn<const Skin&(int, int)>& skinAt, const GridOpts& opts) {
  grid(sink, rows, cols, P, opts, [&](const Vec3& p, const Vec3& n, double u, double v, int i, int jj) { sink.vertex(p, n, u, v, skinAt(i, jj)); });
}
void addGrid(Sink& sink, int rows, int cols, const Floats& P, const Skins& skins, const GridOpts& opts) {
  grid(sink, rows, cols, P, opts, [&](const Vec3& p, const Vec3& n, double u, double v, int i, int jj) { sink.packed(p, n, u, v, skins, i * cols + jj); });
}

LoftGrid loft(Sink& sink, const Tube& tube, const LoftOpts& o) {
  int cols = o.cols.value_or(16);
  const bool closed = !o.theta;
  const double th0 = o.theta ? (*o.theta)[0] : 0;
  const double th1 = o.theta ? (*o.theta)[1] : TAU;
  Doubles own(closed ? cols : cols + 1);
  for (size_t j = 0; j < own.size(); j++) own[j] = th0 + ((th1 - th0) * j) / cols;
  const bool fromF = o.from.isFn(), toF = o.to.isFn();
  // (a plain band all round takes the columns of what it lies on for its own; one with teeth or a tear keeps its own as well)
  const bool plain = closed && !o.across.empty() && static_cast<int>(o.across.size()) >= cols && !fromF && !toF && !o.tearStart && !o.tearEnd && o.holes.empty();
  Doubles thetas = plain ? o.across : !o.across.empty() ? merged(own, o.across, closed) : own;
  const int nCols = static_cast<int>(thetas.size());
  cols = closed ? nCols : nCols - 1;
  const double from = fromF ? 0 : o.from.orElse(0);
  const double to = toF ? 1 : o.to.orElse(1);
  const bool offF = o.offset.isFn();
  const double off0 = offF ? 0 : o.offset.orElse(0);

  // Row parameters k (0..1 across the range) and per-row extra inset (lips).
  Doubles ks;
  if (o.ks) ks = *o.ks;
  else if (fromF || toF || either(o.steps.value_or(0), 0) != 0) {
    const double n = o.steps ? *o.steps : o.rows.orElse(12);
    const bool poleEnd = !toF && to >= 1 && tube.poleEnd;
    const bool poleStart = !fromF && from <= 0 && tube.poleStart;
    for (int i = 0; i <= n; i++) {
      double k = i / n;
      if (poleEnd && poleStart) k = k * k * (3 - 2 * k);
      else if (poleEnd) k = 1 - (1 - k) * (1 - k);
      else if (poleStart) k = k * k;
      ks.push_back(k);
    }
  } else {
    const double span = either(to - from, 1);
    ks = tube.stations(from, to, o.rows ? o.rows : Of<double(double)>(16.0));
    for (double& t : ks) t = (t - from) / span;
  }
  if (!o.through.empty()) {
    const double mid = (th0 + th1) / 2, a = fromF ? o.from(mid) : from, b = toF ? o.to(mid) : to;
    Doubles more;
    for (double t : o.through) more.push_back((t - a) / either(b - a, 1e-9));
    ks = merged(ks, more, false);
  }
  Doubles inset(ks.size(), 0.0);
  if (o.lipStart != 0) {
    ks.insert(ks.begin(), {0.02, 0});
    inset.insert(inset.begin(), {o.lipStart, o.lipStart});
  }
  if (o.lipEnd != 0) {
    ks.insert(ks.end(), {1, 0.98});
    inset.insert(inset.end(), {o.lipEnd, o.lipEnd});
  }
  const int rows = static_cast<int>(ks.size());
  Floats T(rows * nCols), P(rows * nCols * 3), H(rows * nCols * 3);
  Skins skins{std::vector<uint8_t>(rows * nCols * 4), Doubles(rows * nCols * 4)};
  Skin rowSkin{};
  const bool needNormal = offF || off0 != 0 || o.lipStart != 0 || o.lipEnd != 0;
  const List<LoftHole>& holes = o.holes;
  const int nh = static_cast<int>(holes.size());
  // per hole and column: the last row below the hole's middle (-1 where the hole does not reach)
  List<List<int>> split(nh, List<int>(nCols, -1));
  // where every column has its rows at the same places, what is asked of the tube there is asked once
  const bool even = !fromF && !toF && !o.tearStart && !o.tearEnd && !nh, plainSkin = !o.skin && !o.lay;
  List<Rings> across(even ? rows : 0);
  List<char> known(even ? rows : 0, 0);
  Doubles halves(nh);
  Vec3 p, hint;
  for (int j = 0; j < nCols; j++) {
    const double theta = thetas[j];
    const Angles trig = angles(theta);
    const double a = fromF ? o.from(theta) : from;
    const double b = toF ? o.to(theta) : to;
    const double span = either(b - a, 1e-9);
    double a2 = o.tearStart ? a + max(0.0, o.tearStart(theta)) : a;
    double b2 = o.tearEnd ? b - max(0.0, o.tearEnd(theta)) : b;
    // nothing left at this angle: the whole column closes to a point on the torn line, lips and all
    const bool dead = (o.tearStart || o.tearEnd) && b2 - a2 < 0.004;
    if (dead) a2 = b2 = min(b, max(a, o.tearEnd ? b2 : a2));
    for (int h = 0; h < nh; h++) halves[h] = holes[h].half(theta);
    for (int i = 0; i < rows; i++) {
      double k = ks[i];
      double t = a + (b - a) * k;
      if (dead) t = a2;
      else if (a2 > a && t < a2) t = a2 - (GATHER * (a2 - t)) / (a2 - a);
      else if (b2 < b && t > b2) t = b2 + (GATHER * (t - b2)) / (b - b2);
      else
        for (int h = 0; h < nh; h++) {
          const double half = halves[h];
          const double c = holes[h].t;
          if (half <= 0 || c <= a2 || c >= b2) continue;
          // inset rows are lips, not cloth: the hole is cut through the outer surface only
          if (inset[i] == 0 && t < c && (i + 1 >= rows || inset[i + 1] != 0 || a + (b - a) * ks[i + 1] >= c)) split[h][j] = i;
          const double dt = t - c;
          if (abs(dt) >= half) continue;
          t = dt < 0 ? c - half + GATHER * (1 + dt / half) : c + half - GATHER * (1 - dt / half);
        }
      if (t != a + (b - a) * k) k = (t - a) / span;
      const double d = (offF ? o.offset(k, theta, t) : off0) - (dead ? 0 : inset[i]);
      if (needNormal) {
        if (even) {
          if (!known[i]) across[i] = tube.rings(t), known[i] = 1;
          tube.surfOn(across[i], trig, p, hint);
        } else tube.surf(t, theta, p, hint);
        p.addScaledVector(hint, d);
      } else {
        const Ring ring = tube.ring(t);
        p = tube.point(ring, theta);
        hint = p;
        hint.sub(ring.c);
      }
      if (o.warp) {
        o.warp(p, k, theta, t);
        // (where a warp takes the angle for something else, a share of the way round, the way out is from where it put the point)
        if (o.theta) {
          hint = p;
          hint.sub(tube.ring(t).c);
        }
      }
      const int vi = i * nCols + j;
      T[vi] = float(t);
      if (even && plainSkin && j) {
        // (the row's first point has them)
        for (int q = 0, to = vi * 4, of = i * nCols * 4; q < 4; q++) skins.i[to + q] = skins.i[of + q], skins.w[to + q] = skins.w[of + q];
      } else {
        tube.skin(t, rowSkin);
        if (o.skin) o.skin(rowSkin, k, theta, t, p);
        if (o.lay) o.lay(p, theta, t, d + inset[i], rowSkin);
        strongest(rowSkin, &skins.i[vi * 4], &skins.w[vi * 4]);
      }
      P[vi * 3] = float(p.x); P[vi * 3 + 1] = float(p.y); P[vi * 3 + 2] = float(p.z);
      // lips face the other way, so they do not vote on the facing
      const bool lip = inset[i] != 0;
      H[vi * 3] = lip ? 0 : float(hint.x); H[vi * 3 + 1] = lip ? 0 : float(hint.y); H[vi * 3 + 2] = lip ? 0 : float(hint.z);
    }
  }
  Fn<bool(int, int)> cut;
  if (nh)
    cut = [&split, nCols](int i, int j) {
      const int j2 = (j + 1) % nCols;
      for (const List<int>& s : split) if (s[j] >= 0 && s[j2] >= 0 && (s[j] == i || s[j2] == i)) return true;
      return false;
    };
  const int base = sink.count(), vc = closed ? nCols + 1 : nCols, lead = o.lipStart != 0 ? 2 : 0, body = rows - lead - (o.lipEnd != 0 ? 2 : 0);
  addGrid(sink, rows, nCols, P, skins, {.closed = closed, .hint = &H, .flip = o.flip, .uv = o.uv, .cut = cut});
  return {base + lead * vc, body, vc, closed, std::move(thetas), Floats(T.begin() + lead * nCols, T.begin() + (lead + body) * nCols)};
}

void sweep(Sink& sink, const List<Vec3>& pts, const Of<Girth(double f)>& radius, const SkinAlong& skinAt, const SweepOpts& o) {
  const int cols = o.cols;
  const int n = static_cast<int>(pts.size());
  const bool closed = o.closed;
  const bool caps = o.caps && !closed;
  const int rowsN = n + (closed ? 1 : 0) + (caps ? 2 : 0);
  Floats P(rowsN * cols * 3), H(rowsN * cols * 3);
  List<Skin> skins(rowsN);
  Vec3 tan, nrm, bin, pb, pn;
  const Vec3 up = o.up;
  int row = 0;
  const auto emit = [&](const Vec3& c, double f, double scale) {
    const Girth r = radius(f);
    const double ru = r.along * scale;
    const double rv = r.across * scale;
    for (int j = 0; j < cols; j++) {
      const double a = (double(j) / cols) * TAU;
      const int o3 = (row * cols + j) * 3;
      Vec3 q = nrm;
      q.multiplyScalar(cos(a) * ru).addScaledVector(bin, sin(a) * rv);
      H[o3] = float(q.x); H[o3 + 1] = float(q.y); H[o3 + 2] = float(q.z);
      P[o3] = float(c.x + q.x); P[o3 + 1] = float(c.y + q.y); P[o3 + 2] = float(c.z + q.z);
    }
    skins[row] = skinAt(c, f);
    row++;
  };
  const int total = closed ? n : n - 1;
  const Opt<List<Vec3>> wrung = closed ? spun(pts, up, radius) : std::nullopt;
  for (int i = 0; i < (closed ? n + 1 : n); i++) {
    const int ii = i % n;
    const Vec3& prev = pts[closed ? (ii + n - 1) % n : max(ii - 1, 0)];
    const Vec3& next = pts[closed ? (ii + 1) % n : min(ii + 1, n - 1)];
    tan = next;
    tan.sub(prev).normalize();
    // frame: keep "up" as stable as possible along the path
    bin.crossVectors(tan, up);
    if (bin.lengthSq() < 1e-6) bin.crossVectors(tan, abs(tan.x) > 0.9 ? Vec3(0, 0, 1) : Vec3(1, 0, 0));
    bin.normalize();
    nrm.crossVectors(bin, tan).normalize();
    const double f = double(i) / total;
    // where the path goes past "up" (the top of a bail, a stick that leans one way and then the other) that frame turns
    // half round from one row to the next, and the surface between them would be wrung to a thread: the row is the same
    // ring either way about, so it keeps the side the last one had. A round one that would still be turned a quarter
    // (straight up, then leaning) goes on from the last row's frame
    if (wrung) {
      bin = (*wrung)[ii];
      if (i == n) bin = (*wrung)[0];
      nrm.crossVectors(bin, tan).normalize();
    } else if (i) {
      if (bin.dot(pb) + nrm.dot(pn) < 0) { bin.negate(); nrm.negate(); }
      if (!closed && bin.dot(pb) + nrm.dot(pn) < 1.2) {
        const Girth r = radius(f);
        if (r.round || abs(r.along - r.across) < 1e-4) {
          bin = pb;
          bin.addScaledVector(tan, -pb.dot(tan));
          if (bin.lengthSq() < 0.05) bin.crossVectors(tan, pn);
          bin.normalize();
          nrm.crossVectors(bin, tan).normalize();
        }
      }
    }
    pb = bin;
    pn = nrm;
    if (caps && i == 0) emit(pts[0], 0, 0);
    emit(pts[ii], f, 1);
    if (caps && i == n - 1) emit(pts[n - 1], 1, 0);
  }
  addGrid(sink, rowsN, cols, P, [&](int i) -> const Skin& { return skins[i]; }, {.closed = true, .hint = &H, .flip = o.flip});
}

void addGeometry(Sink& sink, Geometry g, const Mat4* matrix, const SkinAt& skinAt) {
  if (g.normal.empty()) g.computeVertexNormals();
  const int count = static_cast<int>(g.position.size() / 3), base = sink.count();
  bool flip = false;
  Mat3 nm;
  if (matrix) {
    nm.getNormalMatrix(*matrix);
    flip = matrix->determinant() < 0;
  }
  for (int i = 0; i < count; i++) {
    Vec3 p(g.position[i * 3], g.position[i * 3 + 1], g.position[i * 3 + 2]), n(g.normal[i * 3], g.normal[i * 3 + 1], g.normal[i * 3 + 2]);
    if (matrix) {
      p.applyMatrix4(*matrix);
      n.applyMatrix3(nm).normalize();
    }
    // box-projected, real-size UVs
    const double ax = abs(n.x), ay = abs(n.y), az = abs(n.z);
    const double pu = ax > ay && ax > az ? p.z : p.x;
    const double pv = ay > ax && ay > az ? p.z : p.y;
    sink.vertex(p, n, pu / UV_UNIT, pv / UV_UNIT, skinAt(p));
  }
  const auto push = [&](int a, int b, int c) {
    if (flip) std::swap(b, c);
    sink.idx.insert(sink.idx.end(), {base + a, base + b, base + c});
  };
  if (!g.index.empty()) for (size_t i = 0; i < g.index.size(); i += 3) push(g.index[i], g.index[i + 1], g.index[i + 2]);
  else for (int i = 0; i < count; i += 3) push(i, i + 1, i + 2);
}

const Skin& rigid(Bone bone) {
  static const std::vector<Skin> all = [] { std::vector<Skin> s(BONE_COUNT, NO_SKIN); for (int b = 0; b < BONE_COUNT; b++) s[b][b] = 1; return s; }();
  return all[bone];
}

Floats paintShading(const double* pos, const double* nor, const List<int>& idx, int nv, double amount, double relief, const List<std::pair<int, double>>& even) {
  Floats col(nv * 3, 1.0f);
  if (amount <= 0 || idx.empty()) return col;
  // weld vertices that share a place, so shading runs across UV seams and hard edges
  List<int> weld(nv);
  // (a table of places twice as long as it can fill, each point looked for from where its place falls)
  int bits = 0;
  while (bits < 31 && (nv >> bits)) bits++;
  const int size = 1 << (bits + 1);
  Doubles keys(size);
  List<int> held(size, -1);
  int nw = 0;
  for (int i = 0; i < nv; i++) {
    const double x = round(pos[i * 3] * 2500) + 8192, y = round(pos[i * 3 + 1] * 2500) + 8192, z = round(pos[i * 3 + 2] * 2500) + 8192;
    const double k = x + 16384 * (y + 16384 * z);
    int s = (imul(toInt(x), 73856093) ^ imul(toInt(y), 19349663) ^ imul(toInt(z), 83492791)) & (size - 1);
    while (held[s] >= 0 && keys[s] != k) s = (s + 1) & (size - 1);
    if (held[s] < 0) keys[s] = k, held[s] = nw++;
    weld[i] = held[s];
  }
  const int ni = static_cast<int>(idx.size());
  List<int> I(ni);
  for (int t = 0; t < ni; t++) I[t] = weld[idx[t]];
  Floats P(nw * 3), N(nw * 3);
  for (int i = 0; i < nv; i++) {
    const int w = weld[i] * 3;
    for (int q = 0; q < 3; q++) P[w + q] = float(pos[i * 3 + q]);
    for (int q = 0; q < 3; q++) N[w + q] = float(double(N[w + q]) + nor[i * 3 + q]);
  }
  for (int w = 0; w < nw; w++) {
    const double l = either(hyp(N[w * 3], N[w * 3 + 1], N[w * 3 + 2]), 1);
    for (int q = 0; q < 3; q++) N[w * 3 + q] = float(double(N[w * 3 + q]) / l);
  }
  // how the surface curves at each vertex, hollow (+) or raised (-): the mean of how it curves along each edge
  // (edge by edge, so a surface reads the same whether its rows are close together or far apart; an edge under a
  // millimetre counts as that long, or two points that all but share a place would shout)
  Floats sum(nw), cnt(nw);
  const auto edge = [&](int a, int b) {
    if (a == b) return;
    const double dx = double(P[b * 3]) - P[a * 3], dy = double(P[b * 3 + 1]) - P[a * 3 + 1], dz = double(P[b * 3 + 2]) - P[a * 3 + 2];
    sum[a] = float(double(sum[a]) + (2 * (dx * N[a * 3] + dy * N[a * 3 + 1] + dz * N[a * 3 + 2])) / max(dx * dx + dy * dy + dz * dz, 1e-6));
    cnt[a]++;
  };
  for (int t = 0; t < ni; t += 3) {
    const int a = I[t], b = I[t + 1], c = I[t + 2];
    edge(a, b); edge(b, a); edge(b, c); edge(c, b); edge(c, a); edge(a, c);
  }
  Floats cur(nw);
  for (int w = 0; w < nw; w++) {
    // curvature in 1/m, capped so slivers do not shout
    if (cnt[w]) cur[w] = float(max(-160.0, min(160.0, double(sum[w]) / cnt[w])));
  }
  for (const auto& [i, k] : even) cur[weld[i]] = float(cur[weld[i]] * (1 - k));
  const auto smooth = [&](Floats a, int times) {
    Floats acc(nw), b(nw);
    for (int k = 0; k < times; k++) {
      std::fill(acc.begin(), acc.end(), 0.0f);
      for (int t = 0; t < ni; t += 3) {
        const int x = I[t], y = I[t + 1], z = I[t + 2];
        acc[x] = float(double(acc[x]) + (double(a[y]) + a[z]));
        acc[y] = float(double(acc[y]) + (double(a[x]) + a[z]));
        acc[z] = float(double(acc[z]) + (double(a[x]) + a[y]));
      }
      for (int w = 0; w < nw; w++) b[w] = float(cnt[w] ? 0.5 * a[w] + (0.5 * acc[w]) / cnt[w] : double(a[w]));
      std::swap(a, b);
    }
    return a;
  };
  const Floats fine = smooth(cur, 1);
  const Floats broad = smooth(fine, 7);
  const auto sat = [](double x) { return x < 0 ? 0.0 : x > 1 ? 1.0 : x; };
  for (int i = 0; i < nv; i++) {
    const int w = weld[i];
    const double hollow = sat(double(broad[w]) / 14);  // a fold the width of a hand
    const double crease = sat(double(fine[w]) / 45);   // a seam, a knuckle, the corner of a pocket
    const double ridge = sat(-double(fine[w]) / 40);
    const double ny = N[w * 3 + 1];
    const double under = ny < 0 ? pow(-ny, 1.5) : 0;
    // (`relief`: how much the surface's own hollows and ridges are painted; a face has its own paint for them)
    // (skin, which is painted more strongly, is never black: the deepest hollow on it, behind a jaw, still takes light)
    const double dark = min(relief > 1 ? 0.36 : 1.0, sat(((0.34 * hollow + 0.26 * crease) * relief + 0.24 * under) * amount));
    const double lit = (0.16 * ridge * relief + 0.04 * max(0.0, ny)) * amount;
    const double v = sat(0.84 * (1 - dark) + lit + 0.16 * (1 - amount));
    // shadows lean cool, as painted ones do
    col[i * 3] = float(v * (1 - 0.1 * dark));
    col[i * 3 + 1] = float(v * (1 - 0.13 * dark));
    col[i * 3 + 2] = float(v * (1 - 0.02 * dark));
  }
  return col;
}

void Sink::hang(int first, int n, bool round, const Fn<V3(int v)>& at) {
  folds.insert(folds.end(), {first, count(), n, round ? 1 : 0}), among.resize(size_t(count()) * 3);
  for (int v = first; v < count(); v++) { const V3 w = at(v); std::copy(w.begin(), w.end(), among.begin() + size_t(v) * 3); }
}

Sink& MeshBuilder::sink(std::string_view material) {
  std::shared_ptr<Sink>& s = sinks[material];
  if (!s) s = std::make_shared<Sink>();
  return *s;
}

bool MeshBuilder::empty() const {
  for (const auto& [channel, s] : sinks) if (!s->idx.empty()) return false;
  return true;
}

void MeshBuilder::mirror(const Fn<int(int)>& bone) {
  for (auto& [channel, s] : sinks) {
    for (size_t i = 0; i < s->pos.size(); i += 3) {
      s->pos[i] = -s->pos[i];
      s->nor[i] = -s->nor[i];
    }
    for (int& b : s->si) b = bone(b);
    for (size_t i = 0; i < s->idx.size(); i += 3) std::swap(s->idx[i + 1], s->idx[i + 2]);
  }
}

List<Built> MeshBuilder::build(double scale, const Fn<double(const Str&)>& uvRepeat, const Fn<double(const Str&)>& paint) {
  List<Built> out;
  for (auto& [channel, sink] : sinks) {
    Sink& s = *sink;
    if (s.idx.empty()) continue;
    const int nv = s.count();
    Geometry g;
    g.position.resize(s.pos.size());
    for (size_t i = 0; i < s.pos.size(); i++) g.position[i] = float(s.pos[i] * scale);
    g.normal.assign(s.nor.begin(), s.nor.end());
    g.uv.assign(s.uv.begin(), s.uv.end());
    const double rep = s.uniqueUV || !uvRepeat ? 1 : uvRepeat(channel);
    // (from `HAIRS` on they are hairs of a sheet and no places on a tile)
    if (rep != 1) for (size_t i = 0; i < g.uv.size(); i += 2) if (g.uv[i] < HAIRS - 4) g.uv[i] = float(double(g.uv[i]) * rep), g.uv[i + 1] = float(double(g.uv[i + 1]) * rep);
    const double amount = paint ? paint(channel) : 0;
    if (amount > 0) {
      g.color = paintShading(s.pos.data(), s.nor.data(), s.idx, nv, amount, s.relief, s.even);
      // (only what is hair or whisker has a tone)
      for (size_t i = 0; i < s.tones.size(); i++) {
        const double v = s.tones[i];
        if (v == v) for (size_t k = i * 3; k < i * 3 + 3; k++) g.color[k] = float(min(1.0, double(g.color[k]) * v));
      }
    }
    g.skinIndex.assign(s.si.begin(), s.si.end());
    g.skinWeight.assign(s.sw.begin(), s.sw.end());
    g.index.assign(s.idx.begin(), s.idx.end());
    g.wide = nv > 65535;
    if (s.ownShade) g.userData.ownShade = true;
    if (s.relief > 1) g.userData.bareSkin = true;
    // generous static bounds: the mesh is animated by bones
    g.boundingSphere = Sphere{Vec3(0, 1 * scale, 0), 2.5 * scale};
    out.push_back({channel, std::move(g), &s});
  }
  return out;
}

}  // namespace fx
