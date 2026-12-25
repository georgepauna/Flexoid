#include "base.h"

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

void cut(Sink& sink, const Skin& sk, const Line& pts, double d, const CutOpts& o) {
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
