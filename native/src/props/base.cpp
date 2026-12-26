#include "base.h"

#include "../facet/cut.h"
#include "../three/shapes.h"

namespace fx::props {

Named<Str> cordParts(const PropDef* def) {
  Named<Str> out;
  if (!def) return out;
  for (const auto& [name, c] : def->cords) {
    out[name] = name;
    if (c.opens && !c.opens->part.empty()) out[c.opens->part] = name;
  }
  return out;
}

PropDefs& DEFS() {
  static PropDefs defs;
  return defs;
}

void reg(PropDef def) {
  if (!def.filed.eras && def.filed.also.empty()) def.filed.eras = parts::erasOf(def.ages);
  def.ages = parts::themesOf(parts::erasIn(def.filed));
  PropDefs& defs = DEFS();
  if (PropDef* had = defs.get(def.id)) { *had = std::move(def); return; }
  defs.all.push_back(std::move(def));
  defs.byId[defs.all.back().id] = &defs.all.back();
}

const PropDef* getProp(const Str& id) { return DEFS().get(id); }

List<const PropDef*> listProps(const PropsAsked& o) {
  List<const PropDef*> out;
  for (const PropDef& p : DEFS().all)
    if ((o.kind.empty() || p.kind == o.kind) && (o.age ? parts::belongs(p.filed, *o.age) : parts::belongs(p.filed, o.among))) out.push_back(&p);
  return out;
}

void rod(Sink& sink, const Skin& sk, double r, double y0, double y1, const RodOpts& o) {
  cyl(sink, xf({o.x, (y0 + y1) / 2, o.z}, {0, 0, 0}, {1, 1, o.flat}), orElse(o.r1, r), r, y1 - y0, sk, o.segs);
}

Line joined(std::initializer_list<Line> of) {
  Line out;
  for (const Line& a : of) out.insert(out.end(), a.begin(), a.end());
  return out;
}

/**
 * A blade in the faceted look: what is cut from sheet and more than six times as long as broad is ground to an edge there, in a few long
 * flat sides along it, one bright, one grey and one dark, between two thin light ones. False where a thing is none, and nothing drawn.
 */
static bool ground(Sink& sink, const Skin& sk, const Line& pts, double d, const Mat4& m) {
  double lo[2] = {INFINITY, INFINITY}, hi[2] = {-INFINITY, -INFINITY};
  for (const V2& p : pts) for (int q = 0; q < 2; q++) lo[q] = min(lo[q], p[q]), hi[q] = max(hi[q], p[q]);
  const bool up = hi[1] - lo[1] >= hi[0] - lo[0];
  const int n = int(pts.size());
  Line P;
  for (const auto& [x, y] : pts) P.push_back(up ? V2{x, y} : V2{y, x});
  const double low = lo[up], high = hi[up], length = high - low;
  double sum = 0;
  for (int i = 0; i < n; i++) sum = sum + P[i][0] * P[(i + 1) % n][1] - P[(i + 1) % n][0] * P[i][1];
  const double broad = abs(sum) / 2 / length;
  if (length < 0.14 || length < 6 * broad || d > 0.013 || n > 24) return false;
  // from where to where it goes across, at a height
  const auto across = [&](double y) {
    V2 to{INFINITY, -INFINITY};
    const auto take = [&](double x) { to[0] = min(to[0], x), to[1] = max(to[1], x); };
    for (int i = 0; i < n; i++) {
      const V2 &p = P[i], &q = P[(i + 1) % n];
      const double h = q[1] - p[1];
      if (min(p[1], q[1]) > y + 1e-9 || max(p[1], q[1]) < y - 1e-9) continue;
      if (abs(h) < 1e-9) take(p[0]), take(q[0]);
      else take(p[0] + (q[0] - p[0]) * clamp((y - p[1]) / h, 0, 1));
    }
    return to;
  };
  // parted where the outline turns, and where a side would be longer than six times its breadth
  Doubles at{low, high};
  for (;;) {
    double most = 0.1 * broad, best = 0;
    int where = 0;
    for (const V2& p : P) {
      const double y = p[1];
      const int k = int(std::find_if(at.begin(), at.end(), [&](double v) { return v >= y; }) - at.begin());
      if (k < 1 || k == int(at.size()) || at[k] - y < 1e-6) continue;
      const double a = at[k - 1], b = at[k], u = (y - a) / (b - a);
      const V2 A = across(a), B = across(b), C = across(y);
      const double off = max(abs(C[0] - lerp(A[0], B[0], u)), abs(C[1] - lerp(A[1], B[1], u)));
      if (off > most) most = off, where = k, best = y;
    }
    if (!where || at.size() >= 8) break;
    at.insert(at.begin() + where, best);
  }
  for (int k = int(at.size()) - 1; k > 0; k--) {
    const double a = at[k - 1], b = at[k];
    const int many = toInt(ceil((b - a) / (6 * broad)));
    Doubles more;
    for (int i = 0; i < many - 1; i++) more.push_back(a + ((b - a) * (i + 1 + 0.3 * (facet::chance(a, b, i, 1) - 0.5))) / many);
    at.insert(at.begin() + k, more.begin(), more.end());
  }
  // (what is narrow has fewer sides, and what is as narrow as a groove no edge: it lies on a blade, and would sink in where it is thinner)
  const double e = clamp(0.0042 / broad, 0.07, 0.16);
  const int kind = broad < 0.017 ? 0 : broad < 0.024 ? 1 : 2;
  const Doubles cross = std::array{Doubles{0, 0.5, 1}, Doubles{0, e, 0.52, 1 - e, 1}, Doubles{0, e, 0.4, 0.63, 1 - e, 1}}[kind];
  const Doubles thick = std::array{Doubles{1, 1, 1}, Doubles{0.1, 0.6, 1, 0.6, 0.1}, Doubles{0.1, 0.6, 1, 0.92, 0.6, 0.1}}[kind];
  const Doubles light = std::array{Doubles{0.55, 0.3}, Doubles{1.3, 0.74, 0.34, 1.15}, Doubles{1.3, 0.78, 0.5, 0.31, 1.15}}[kind];
  const int last = int(cross.size()) - 1, ends = int(at.size()) - 1;
  const auto place = [&](int k, int j, int side) {
    const auto [a, b] = across(at[k]);
    const double w = b - a, x = a + w * (cross[j] + (j > 0 && j < last && last > 2 ? 0.05 * (facet::chance(k, j, n, 2) - 0.5) : 0)), z = (side * thick[j] * d * min(1, (2 * w) / broad)) / 2;
    return (up ? Vec3(x, at[k], z) : Vec3(at[k], x, z)).applyMatrix4(m);
  };
  const auto add = [&](const Vec3& p, const Vec3& q, const Vec3& r, const Vec3& out, double tone) {
    Vec3 s = Vec3().subVectors(q, p).cross(Vec3().subVectors(r, p));
    const double l = s.length();
    if (l < 1e-9) return;
    const bool turned = s.dot(out) < 0;
    s.multiplyScalar((turned ? -1 : 1) / l), sink.planes.push_back(sink.count()), sink.planes.push_back(tone);
    for (const Vec3* c : {&p, turned ? &r : &q, turned ? &q : &r}) sink.idx.push_back(sink.vertex(*c, s, 0, 0, sk));
  };
  const Vec3 face = Vec3(0, 0, 1).transformDirection(m), along = (up ? Vec3(0, 1, 0) : Vec3(1, 0, 0)).transformDirection(m);
  for (const int side : {1, -1}) {
    const Vec3 out = Vec3(face).multiplyScalar(side);
    for (int k = 0; k < ends; k++)
      for (int j = 0; j < last; j++) {
        const Vec3 a = place(k, j, side), b = place(k, j + 1, side), c = place(k + 1, j + 1, side), f = place(k + 1, j, side);
        const double tone = light[side > 0 ? j : last - 1 - j];
        const auto near = [&](int i) { return tone * (0.88 + 0.24 * facet::chance(k, j, i, 3)); };
        if ((k + j) & 1) add(a, b, c, out, near(0)), add(a, c, f, out, near(1));
        else add(a, b, f, out, near(0)), add(b, c, f, out, near(1));
      }
  }
  for (const int k : {0, ends}) for (int j = 0; j < last; j++) {
    const Vec3 a = place(k, j, 1), b = place(k, j + 1, 1), c = place(k, j + 1, -1), f = place(k, j, -1), out = Vec3(along).multiplyScalar(k ? 1 : -1);
    add(a, b, c, out, 0.8), add(a, c, f, out, 0.8);
  }
  return true;
}
void cut(Sink& sink, const Skin& sk, const Line& pts, double d, const CutOpts& o) {
  if (sink.flat && o.holes.empty() && ground(sink, sk, pts, d, Mat4(o.m).multiply(Mat4().makeTranslation(0, 0, o.z)))) return;
  const auto points = [](const Line& line) {
    List<Vec2> out;
    for (const auto& [x, y] : line) out.emplace_back(x, y);
    return out;
  };
  Shape shape(points(pts));
  for (const Line& h : o.holes) shape.holes.emplace_back(points(h));
  Mat4 m = o.m;
  m.multiply(Mat4().makeTranslation(0, 0, o.z - d / 2));
  addGeometry(sink, extrudeGeometry(shape, {.depth = d, .bevelEnabled = false, .curveSegments = 1}), &m, sk);
}

Line arc(double cx, double cy, double r, double a0, double a1, int n) {
  Line out;
  for (int i = 0; i <= n; i++) {
    const double a = (a0 + ((a1 - a0) * i) / n) * DEG;
    out.push_back({cx + r * cos(a), cy + r * sin(a)});
  }
  return out;
}
Line circle(double cx, double cy, double r, int n) { return arc(cx, cy, r, 0, 360 - 360.0 / n, n - 1); }
List<Vec3> ring(double y, double r, int n) {
  List<Vec3> out;
  for (int i = 0; i < n; i++) out.emplace_back(r * cos((double(i) / n) * TAU), y, r * sin((double(i) / n) * TAU));
  return out;
}

}  // namespace fx::props
