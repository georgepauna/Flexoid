#include "occlusion.h"

namespace fx {

namespace {

/** A box: its low corner and its high one. */
struct Bounds {
  V3 lo{INF, INF, INF}, hi{-INF, -INF, -INF};
};

/** How much surface there is about a place (0..1): the figure in a coarse grid of cells `V` across, softened. */
class Field {
 public:
  /** None where there is nothing, or something is far out of place. */
  static Opt<Field> of(const List<const Geometry*>& geometries, double V, const Bounds* within = nullptr) {
    const auto inside = [&](const Floats& p, size_t i) {
      return !within || (p[i] > within->lo[0] && p[i] < within->hi[0] && p[i + 1] > within->lo[1] && p[i + 1] < within->hi[1] && p[i + 2] > within->lo[2] && p[i + 2] < within->hi[2]);
    };
    V3 lo{INF, INF, INF}, hi{-INF, -INF, -INF};
    for (const Geometry* g : geometries) {
      const Floats& p = g->position;
      for (size_t i = 0; i < p.size(); i += 3) {
        if (!inside(p, i)) continue;
        for (int a = 0; a < 3; a++) {
          if (p[i + a] < lo[a]) lo[a] = p[i + a];
          if (p[i + a] > hi[a]) hi[a] = p[i + a];
        }
      }
    }
    if (!std::isfinite(lo[0])) return {};
    constexpr int PAD = 8;
    const double wide = ceil((hi[0] - lo[0]) / V) + 2 * PAD, high = ceil((hi[1] - lo[1]) / V) + 2 * PAD, deep = ceil((hi[2] - lo[2]) / V) + 2 * PAD;
    if (wide * high * deep > 12e6) return {};  // something is far out of place: skip rather than stall
    Field f;
    f.V = V;
    f.nx = int(wide), f.ny = int(high), f.nz = int(deep);
    f.ox = lo[0] - PAD * V, f.oy = lo[1] - PAD * V, f.oz = lo[2] - PAD * V;
    f.occ.assign(size_t(f.nx) * f.ny * f.nz, 0);
    f.fill(geometries, inside);
    return f;
  }

  double operator()(double x, double y, double z) const {
    const double fx = (x - ox) / V - 0.5, fy = (y - oy) / V - 0.5, fz = (z - oz) / V - 0.5;
    const double cx = floor(fx), cy = floor(fy), cz = floor(fz);
    if (!(cx >= 0 && cy >= 0 && cz >= 0 && cx < nx - 1 && cy < ny - 1 && cz < nz - 1)) return 0;
    const double tx = fx - cx, ty = fy - cy, tz = fz - cz;
    const int sy = nx, sz = nx * ny;
    const uint8_t* o = &occ[int(cx) + nx * (int(cy) + ny * int(cz))];
    const double a = o[0] + (o[1] - o[0]) * tx;
    const double b = o[sy] + (o[sy + 1] - o[sy]) * tx;
    const double c = o[sz] + (o[sz + 1] - o[sz]) * tx;
    const double d = o[sz + sy] + (o[sz + sy + 1] - o[sz + sy]) * tx;
    const double e = a + (b - a) * ty;
    const double f = c + (d - c) * ty;
    return (e + (f - e) * tz) / 255;
  }

 private:
  double V = 0, ox = 0, oy = 0, oz = 0;
  int nx = 0, ny = 0, nz = 0;
  std::vector<uint8_t> occ;

  template <class Inside> void fill(const List<const Geometry*>& geometries, Inside&& inside) {
    // a figure fills little of its box: each row of cells along x knows between which columns it holds anything
    const int rows = ny * nz;
    std::vector<int> first(rows, nx), last(rows, -1);
    const auto mark = [&](double x, double y, double z) {
      // (never under nought: cut off is rounded down)
      const int row = int((y - oy) / V) + ny * int((z - oz) / V), col = int((x - ox) / V);
      occ[col + nx * row] = 255;
      if (col < first[row]) first[row] = col;
      if (col > last[row]) last[row] = col;
    };
    for (const Geometry* g : geometries) {
      const Floats& p = g->position;
      const auto& ix = g->index;
      for (size_t t = 0; t < ix.size(); t += 3) {
        const size_t a = size_t(ix[t]) * 3, b = size_t(ix[t + 1]) * 3, c = size_t(ix[t + 2]) * 3;
        if (!inside(p, a) || !inside(p, b) || !inside(p, c)) continue;
        const double ax = p[a], ay = p[a + 1], az = p[a + 2];
        const double ux = p[b] - ax, uy = p[b + 1] - ay, uz = p[b + 2] - az;
        const double wx = p[c] - ax, wy = p[c + 1] - ay, wz = p[c + 2] - az;
        const double m = max(abs(ux), abs(uy), abs(uz), abs(wx), abs(wy), abs(wz));
        const int n = int(min(24.0, ceil(m / (V * 0.8))));
        if (n <= 1) {
          mark(ax, ay, az);
          continue;
        }
        for (int i = 0; i <= n; i++)
          for (int j = 0; j <= n - i; j++) {
            const double s = double(i) / n, r = double(j) / n;
            mark(ax + ux * s + wx * r, ay + uy * s + wy * r, az + uz * s + wz * r);
          }
      }
    }
    // soften: two box blurs along each axis, over the stretches that hold something; each spreads them by a cell
    std::vector<uint8_t> tmp(occ.size());
    const auto blur = [&](int step) {
      std::vector<int> a(rows, nx), b(rows, -1);
      const int by = step == 1 ? 0 : step == nx ? 1 : ny;
      for (int r = 0; r < rows; r++) {
        if (!by) {
          if (last[r] >= 0) a[r] = first[r] - 1, b[r] = last[r] + 1;
          continue;
        }
        for (int q = r - by; q <= r + by; q += by) {
          if (q < 0 || q >= rows || last[q] < 0) continue;
          if (first[q] < a[r]) a[r] = first[q];
          if (last[q] > b[r]) b[r] = last[q];
        }
      }
      for (int r = 0; r < rows; r++)
        for (int i = r * nx + a[r], e = r * nx + b[r]; i <= e; i++) tmp[i] = uint8_t((occ[i - step] + 2 * occ[i] + occ[i + step]) >> 2);
      first = std::move(a);
      last = std::move(b);
      std::swap(occ, tmp);
    };
    for (int pass = 0; pass < 2; pass++) {
      blur(1);
      blur(nx);
      blur(nx * ny);
    }
  }
};

/** For each vertex of a geometry, what its red, green and blue are to be multiplied by. */
class Occlusion {
 public:
  static Opt<Occlusion> of(const List<Geometry*>& geometries, double K, double amount, const Fn<double(const Geometry&)>& less = nullptr) {
    if (amount <= 0) return {};
    const double V = 0.011 * K;
    Opt<Field> all = Field::of({geometries.begin(), geometries.end()}, V);
    if (!all) return {};
    // (a mesh that paints its own takes the shadows of the others alone: a nose is not a hat over the lip under it)
    // (and only what is near it is put in a grid again)
    List<const Geometry*> rest;
    Bounds box;
    for (const Geometry* g : geometries) {
      if (!g->userData.ownShade) {
        rest.push_back(g);
        continue;
      }
      const Floats& p = g->position;
      for (size_t i = 0; i < p.size(); i += 3)
        for (int a = 0; a < 3; a++) {
          box.lo[a] = min(box.lo[a], p[i + a] - 9 * V);
          box.hi[a] = max(box.hi[a], p[i + a] + 9 * V);
        }
    }
    Occlusion o;
    o.V = V, o.amount = amount, o.less = less;
    o.all = std::move(all);
    if (rest.size() < geometries.size()) o.others = Field::of(rest, V, &box);
    return o;
  }

  template <class Each> void operator()(const Geometry& g, Each&& each) const {
    const Opt<Field>& at = g.userData.ownShade ? others : all;
    // (skin has its hollows painted deep already: with all of this over them, the crook under a jaw is a bruise)
    const double most = g.userData.bareSkin ? 0.42 : 0.62, part = less ? less(g) : 1;
    const Floats &p = g.position, &n = g.normal;
    for (size_t i = 0; i < p.size(); i += 3) {
      if (!at) {
        each(i, 1.0, 1.0, 1.0);
        continue;
      }
      const double x = p[i], y = p[i + 1], z = p[i + 2];
      const double a = n[i], b = n[i + 1], d = n[i + 2];
      // near, middle and far: something touching, something close by, something looming
      const double near = (*at)(x + a * 2.6 * V, y + b * 2.6 * V, z + d * 2.6 * V);
      const double mid = (*at)(x + a * 4.5 * V, y + b * 4.5 * V, z + d * 4.5 * V);
      const double far = (*at)(x + a * 7.5 * V, y + b * 7.5 * V, z + d * 7.5 * V);
      double o = (1.5 * near + 1.3 * mid + 1.0 * far - 0.06) * amount;
      o = (o < 0 ? 0 : o > most ? most : o) * part;
      each(i, 1 - o * 1.04, 1 - o * 1.08, 1 - o * 0.96);
    }
  }

 private:
  double V = 0, amount = 1;
  Fn<double(const Geometry&)> less;
  Opt<Field> all, others;
};

}  // namespace

void shadeOcclusion(const List<Geometry*>& geometries, double K, double amount) {
  const auto shade = Occlusion::of(geometries, K, amount);
  if (!shade) return;
  for (Geometry* g : geometries) {
    Floats& c = g->color;
    if (c.empty()) continue;
    (*shade)(*g, [&](size_t i, double r, double gr, double b) {
      c[i] = float(c[i] * r);
      c[i + 1] = float(c[i + 1] * gr);
      c[i + 2] = float(c[i + 2] * b);
    });
  }
}

List<Geometry*> shadeFrom(const List<Geometry*>& geometries, const Fn<const Floats*(const Geometry&)>& base, double K, double amount, const Fn<double(const Geometry&)>& less) {
  const auto shade = Occlusion::of(geometries, K, amount, less);
  List<Geometry*> changed;
  const auto byte = [](double v) { return uint8_t(max(0.0, min(255.0, round(fround(v) * 255)))); };
  for (Geometry* g : geometries) {
    const Floats* kept = base(*g);
    if (!kept || g->color8.empty()) continue;
    const Floats& from = *kept;
    auto& out = g->color8;
    bool differs = false;
    const auto put = [&](size_t i, uint8_t v) {
      if (out[i] != v) out[i] = v, differs = true;
    };
    if (shade)
      (*shade)(*g, [&](size_t i, double r, double gr, double b) {
        put(i, byte(from[i] * r));
        put(i + 1, byte(from[i + 1] * gr));
        put(i + 2, byte(from[i + 2] * b));
      });
    else for (size_t i = 0; i < from.size(); i++) put(i, byte(from[i]));
    if (differs) changed.push_back(g);
  }
  return changed;
}

}  // namespace fx
