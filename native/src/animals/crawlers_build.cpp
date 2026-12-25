#include <map>

#include "crawlers.h"

// (the building half: the skeleton, the gaits and the words for a pose are in crawlers.cpp)
namespace fx::animals::crawlers {

namespace {

Vec3 mirrored(const V3& p, int s) { return Vec3(p[0] * s, p[1], p[2]); }
V3 numbers(const Vec3& v) { return {v.x, v.y, v.z}; }

/** The points of a grid and which way is out of it, as `addGrid` takes them. */
struct Cloud {
  int rows, cols;
  Floats P, H;
  Cloud(int rows, int cols) : rows(rows), cols(cols), P(rows * cols * 3), H(rows * cols * 3) {}
  void set(int i, int j, const Vec3& p, const Vec3& out) { const int n = (i * cols + j) * 3; p.toArray(P, n), out.toArray(H, n); }
};

/** The coat's own mesh, which the bristles are in (once things are being worn, `k.sink` gives their own meshes). */
struct Hair { Sink* coat; };

}  // namespace

// ---- the flesh ---------------------------------------------------------------------------------------------------------------------------------
const LegLooks& LEGS() {
  static const LegLooks all{
    .spider = {.femur = {{-0.1, 0.62}, {0.12, 0.82}, {0.4, 1}, {0.8, 0.92}, {1.02, 0.7}}, .tibia = {{0, 0.74}, {0.14, 0.86}, {0.26, 0.74}, {0.6, 0.82}, {1.02, 0.56}}, .foot = {{0, 0.56}, {0.12, 0.6}, {0.6, 0.5}, {1, 0.44}}, .bow = 0.03, .coxa = 1.05},
    .insect = {.femur = {{-0.1, 0.5}, {0.2, 0.8}, {0.55, 1}, {0.86, 0.82}, {1.02, 0.55}}, .tibia = {{0, 0.52}, {0.1, 0.55}, {0.6, 0.62}, {0.92, 0.84}, {1.03, 0.5}}, .foot = {{0, 0.4}, {0.5, 0.4}, {1, 0.36}}, .bow = 0.02, .coxa = 1},
    .crab = {.femur = {{-0.1, 0.55}, {0.15, 0.78}, {0.6, 1}, {0.9, 0.86}, {1.02, 0.6}}, .tibia = {{0, 0.62}, {0.2, 0.86}, {0.7, 0.84}, {1.02, 0.56}}, .foot = {{0, 0.56}, {0.16, 0.6}, {0.6, 0.42}, {1.0, 0.22}}, .flat = 0.62, .bow = -0.03, .coxa = 0.95},
  };
  return all;
}

void legs(Kit& k, const Fn<LegLook(int i)>& look) {
  Flesh& f = k.flesh;
  const List<CrawlLeg>& all = crawlerOf(k.skel).joints.legs;
  for (int i = 0; i < int(all.size()); i++) {
    const CrawlLeg& l = all[i];
    const LegLook o = look(i);
    const Str n = std::to_string(i + 1);
    const std::array<V3, 4> js = legJoints(l);
    const double w = l.way * DEG;
    const V3 side{-sin(w), 0, cos(w)}, up = k.j(l.on);
    struct Piece { Str part, bone; const Keys* keys; };
    const Piece pieces[] = {{"femur", "Femur", &o.femur}, {"tibia", "Tibia", &o.tibia}, {"foot", "Foot", &o.foot}};
    f.both([&] {
      const double c = o.coxa * o.r;
      if (c > 0) f.tube({.part = "coxa" + n, .bones = {l.on}, .keys = {
        {.p = {lerp(up[0], l.hip[0], 0.55), l.hip[1] - 0.004, lerp(up[2], l.hip[2], 0.75)}, .r = thick(k, c * 0.95)},
        {.p = l.hip, .r = thick(k, c * 0.8)},
      }, .k = 0.02, .side = side});
      f.limb("leg" + n, 0.008, [&] {
        for (int j = 0; j < 3; j++) {
          const Piece& piece = pieces[j];
          const V3 &a = js[j], &b = js[j + 1];
          const double long_ = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), bow = j == 1 ? o.bow * long_ : 0;
          // (out of the line between its joints: up and out over the shin)
          const Vec3 nx = Vec3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(Vec3(side)).normalize();
          const int g = nx.y < 0 ? -1 : 1;
          f.tube({.part = piece.part + n, .bones = j == 2 ? List<Str>{"Left" + piece.bone + n, "LeftTip" + n} : List<Str>{"Left" + piece.bone + n}, .keys = mapped(*piece.keys, [&](const V2& key) {
            const double v = key[0], h = thick(k, o.r * key[1]), m = bow * sin(PI * clamp(v, 0, 1)) * g;
            return TubeKey{{lerp(a[0], b[0], v) + nx.x * m, max(lerp(a[1], b[1], v) + nx.y * m, h * (j == 2 ? 0.9 : 1.0)), lerp(a[2], b[2], v) + nx.z * m}, {thick(k, h * o.flat), h}};
          }), .k = 0.006, .side = side});
        }
      });
    });
  }
}

void pincers(Kit& k, const Fn<PincerLook(std::string_view side)>& look) {
  Flesh& f = k.flesh;
  CrawlerInfo& info = crawlerOf(k.skel);
  const CrawlerWays& ways = info.ways;
  if (!info.joints.arms) return;
  const CrawlerJoints::Arms& arms = *info.joints.arms;
  k.sides([&](int s, const Str& side) {
    const PincerLook o = look(side);
    const double z = arms.size[s > 0 ? 0 : 1];
    const Vec3 a = mirrored(arms.at[0], s), b = mirrored(arms.at[1], s), c = mirrored(arms.at[2], s), h = k.skel.where(side + "Finger"), t = c.clone().lerp(mirrored(arms.at[4], s), z);
    Vec3 over = mirrored(ways.clawOver, s).normalize();
    const Vec3 way = t.clone().sub(c).normalize(), across = Vec3().crossVectors(way, over).normalize();
    over.crossVectors(across, way).normalize();
    info.claws[s > 0 ? 0 : 1] = CrawlerInfo::Claw{t.clone().sub(c), o.palm[abs(ways.clawOver[0]) > 0.7 ? 0 : 1] * z};
    const double w = o.palm[0] * z, hi = o.palm[1] * z, fr = o.finger * hi, bow = o.bow * t.distanceTo(h);
    const auto between = [](const Vec3& p, const Vec3& q, double v) { return numbers(p.clone().lerp(q, v)); };
    f.limb("arm" + side, 0.012, [&] {
      f.tube({.part = "arm", .bones = {side + "Arm"}, .keys = mapped(Keys{{-0.12, 0.7}, {0.3, 0.85}, {0.8, 1.05}, {1.02, 0.8}}, [&](const V2& e) { return TubeKey{between(a, b, e[0]), thick(k, o.arm * e[1])}; }), .k = 0.01});
      f.tube({.part = "forearm", .bones = {side + "Forearm"}, .keys = mapped(Keys{{0, 0.75}, {0.4, 1.12}, {0.75, 1.05}, {1.02, 0.66}}, [&](const V2& e) { return TubeKey{between(b, c, e[0]), thick(k, o.fore * e[1])}; }), .k = 0.01});
      const double palmEnd = h.clone().sub(c).dot(way);
      const auto at = [&](double v, double u) { return numbers(c.clone().addScaledVector(way, palmEnd * v).addScaledVector(over, u * hi)); };
      f.tube({.part = "palm", .bones = {side + "Claw"}, .keys = {
        {.p = at(-0.02, 0), .r = {w * 0.5, hi * 0.42}},
        {.p = at(0.26, 0), .r = {w * 0.92, hi * 0.86}},
        {.p = at(0.66, 0), .r = {w, hi}},
        {.p = at(1.0, -0.08), .r = {w * 0.84, hi * 0.84}},
        {.p = at(1.2, -0.2), .r = {w * 0.5, hi * 0.56}},
      }, .k = 0.012, .side = across});
      // the finger that is one with the palm: out of its lower half, bowed away from the other
      const Vec3 r0 = c.clone().addScaledVector(way, palmEnd * 0.98).addScaledVector(over, -hi * 0.36), m = r0.clone().lerp(t, 0.5).addScaledVector(over, -bow);
      f.tube({.part = "palm", .bones = {side + "Claw"}, .keys = {
        {.p = numbers(r0), .r = {w * 0.66, fr}},
        {.p = between(r0, m, 0.6), .r = {w * 0.52, fr * 0.8}},
        {.p = between(m, t, 0.35), .r = {w * 0.34, fr * 0.55}},
        {.p = numbers(t.clone().addScaledVector(over, hi * 0.06)), .r = thick(k, fr * 0.2)},
      }, .k = 0.014, .side = across});
    });
    f.limb("finger" + side, 0.006, [&] {
      const Quat turn = Quat().setFromAxisAngle(across, ways.clawOpen * DEG);
      const Vec3 end = t.clone().addScaledVector(over, hi * 0.16).sub(h).applyQuaternion(turn).add(h), mid = h.clone().lerp(end, 0.45).addScaledVector(over, bow * 1.1);
      f.tube({.part = "finger", .bones = {side + "Finger"}, .keys = {
        {.p = numbers(h.clone().addScaledVector(way, -hi * 0.12)), .r = {w * 0.5, fr * 0.8}},
        {.p = numbers(h.clone().lerp(mid, 0.5).addScaledVector(over, bow * 0.3)), .r = {w * 0.5, fr * 0.84}},
        {.p = between(mid, end, 0.4), .r = {w * 0.33, fr * 0.56}},
        {.p = numbers(end), .r = thick(k, fr * 0.2)},
      }, .k = 0.01, .side = across});
    });
  });
}

LegWide legWide(const Kit& k, int i, int piece, double v) {
  const CrawlLeg& l = crawlerOf(k.skel).joints.legs[i];
  const std::array<V3, 4> js = legJoints(l);
  const Vec3 a(js[piece]), b(js[piece + 1]), at = a.clone().lerp(b, v), way = b.clone().sub(a).normalize(), side(-sin(l.way * DEG), 0, cos(l.way * DEG));
  const Opt<Vec3> p = k.flesh.hit(at, side, 0.2);
  return {at, p ? p->distanceTo(at) : 0.02, way};
}

void sleeve(Kit& k, std::string_view channel, const SleeveOptions& o) {
  const int piece = o.piece, many = int(crawlerOf(k.skel).joints.legs.size());
  const bool striped = !o.other.empty();
  for (int i = 0; i < many; i++) {
    if (o.legs && !includes(*o.legs, i)) continue;
    const int n = striped ? o.n : 1;
    const double end = o.toe ? 1.06 : 1;
    const Str name = (piece == 0 ? "Femur" : piece == 1 ? "Tibia" : "Foot") + std::to_string(i + 1);
    const LegWide a = legWide(k, i, piece, o.from);
    const LegWide b = legWide(k, i, piece, o.to);
    Vec3 way = b.at.clone().sub(a.at);
    const double long_ = way.length();
    way.normalize();
    shave(k, [&](const Vec3& r) {
      Vec3 d = Vec3(abs(r.x), r.y, r.z).sub(a.at);
      const double v = d.dot(way);
      return v > 0 && v < long_ + 0.05 && d.addScaledVector(way, -v).length() < max(a.r, b.r) + 0.02;
    });
    k.sides([&](int s, const Str& side) {
      const auto skin = [&](double v) { return piece == 2 && v > 0.94 ? k.on(side + "Tip" + std::to_string(i + 1)) : k.on(side + name); };
      const auto p = [&](double v) { const Vec3 q = a.at.clone().lerp(b.at, (v - o.from) / (o.to - o.from)); return Vec3(q.x * s, q.y, q.z); };
      for (int j = 0; j < n; j++) {
        const double v0 = lerp(o.from, o.to, double(j) / n), v1 = lerp(o.from, o.to, double(j + 1) / n);
        const bool last = j == n - 1;
        List<Vec3> pts;
        for (const double v : last && o.toe ? Doubles{v0, lerp(v0, v1, 0.5), v1, end} : Doubles{v0, lerp(v0, v1, 0.5), v1}) { Vec3 q = p(v); q.y = max(q.y, 0.01); pts.push_back(q); }
        sweep(k.sink(j % 2 && striped ? std::string_view(o.other) : channel), pts, [&](double f) { const double v = lerp(v0, last && o.toe ? end : v1, f); return (lerp(a.r, b.r, clamp((v - o.from) / (o.to - o.from), 0, 1)) + o.off) * (v > 1.02 ? 0.55 : 1); }, [&](const Vec3&, double f) { return skin(lerp(v0, v1, f)); }, {.cols = k.n(9), .caps = last});
      }
      const Vec3 top = p(o.from), d = p(o.from + 0.02).sub(top).normalize();
      k.cord(o.rim.empty() ? channel : std::string_view(o.rim), filled(10, [&](int j) {
        const Vec3 x = Vec3(0, 1, 0).cross(d).normalize(), y = Vec3().crossVectors(d, x);
        const double q = (j / 10.0) * TAU;
        return top.clone().addScaledVector(x, cos(q) * (a.r + o.off)).addScaledVector(y, sin(q) * (a.r + o.off));
      }), o.off * 0.9, skin(o.from), {.closed = true, .cols = 6, .caps = false});
    });
  }
}

Vec3 clawEdge(const Kit& k, std::string_view side, double v) {
  const CrawlerInfo& info = crawlerOf(k.skel);
  const CrawlerJoints::Arms& arms = *info.joints.arms;
  const int s = side == "Left" ? 1 : -1;
  const double z = arms.size[s > 0 ? 0 : 1];
  const Vec3 h = k.skel.where(Str(side) + "Finger"), t = mirrored(arms.at[2], s).lerp(mirrored(arms.at[4], s), z);
  return k.flesh.onto(h.clone().addScaledVector(mirrored(info.ways.clawOver, s).normalize(), -0.026 * z).lerp(t, v)).p;
}

// ---- parts -------------------------------------------------------------------------------------------------------------------------------------
void orb(Kit& k, const V3& from, double r, const V3& dir, std::string_view bone, std::string_view channel) {
  k.sides([&](int s) {
    const Vec3 d = mirrored(dir, s).normalize(), o = mirrored(from, s), c = k.flesh.hit(o, d).value_or(o).addScaledVector(d, -r * 0.42);
    const Skin skin = k.on(bone);
    k.bead(channel, c, r, skin, {.rows = 6, .cols = 10});
    k.bead("glint", c.clone().addScaledVector(Vec3(d.x - 0.35, d.y + 0.45, d.z + 0.35).normalize(), r * 0.92), r * 0.24, skin, {.rows = 4, .cols = 6});
  });
}

void bristles(Kit& k, const Fn<double(const ShagAt& p)>& where, const BristleOptions& o) {
  const FleshMesh& m = *k.skinMesh;
  const int nv = static_cast<int>(m.pos.size() / 3);
  const double gap = o.gap / sqrt(clamp(k.detail, 0.3, 1.5)), step = 7919;
  std::map<std::array<int64_t, 3>, List<Vec3>> near;
  const auto key = [&](double v) { return static_cast<int64_t>(floor(v / gap)); };
  for (int q = 0; q < nv; q++) {
    // (all of them once, in no order)
    const int i = static_cast<int>(mod(q * step + o.seed * 101, nv));
    if (m.dug[i]) continue;
    const Vec3 p = Vec3().fromArray(m.pos, i * 3), n = Vec3().fromArray(m.nor, i * 3);
    const Place at = k.flesh.place(m.form[i], p.x, p.y, p.z);
    const double w = where({p.x, p.y, p.z, at.part, at.s, at.round, n});
    if (w <= 0 || hash(i * 3.7 + o.seed) > w) continue;
    const std::array<int64_t, 3> cell{key(p.x), key(p.y), key(p.z)};
    bool free = true;
    for (int a = -1; a <= 1 && free; a++) for (int b = -1; b <= 1 && free; b++) for (int c = -1; c <= 1 && free; c++) {
      const auto there = near.find({cell[0] + a, cell[1] + b, cell[2] + c});
      if (there != near.end()) for (const Vec3& r : there->second) if (r.distanceTo(p) < gap) { free = false; break; }
    }
    if (!free) continue;
    near[cell].push_back(p);
    Vec3 d = o.way ? Vec3(o.way(p, n)) : k.flow(m.form[i], p, n);
    const double v = 1 + (hash(i * 1.3 + o.seed) - 0.5) * o.vary, len = o.len * v, off = -d.dot(n);
    d.addScaledVector(n, off).normalize().multiplyScalar(1 - o.rise).addScaledVector(n, o.rise).normalize();
    const List<Vec3> pts = mapped(List<double>{0, 0.5, 1}, [&](double t) { return p.clone().addScaledVector(n, -o.wide * 0.4).addScaledVector(d, len * t).add(Vec3(0, -o.droop * len * t * t, 0)); });
    const Skin skin = k.skinAt(p);
    const auto draw = [&](Sink& sink) { sweep(sink, pts, [&](double t) { return o.wide * v * (t > 0.9 ? 0.06 : 1 - t * 0.62); }, skin, {.cols = 3}); };
    if (!o.sink.empty()) draw(k.sink(o.sink));
    else k.kept.set<Hair>({&k.sink("coat")}), k.coat(o.on, draw, p, o.tip);
  }
}

void shave(Kit& k, const Fn<bool(const Vec3& root)>& where) {
  const Hair* hair = k.kept.find<Hair>();
  if (!hair) return;
  Doubles& pos = hair->coat->pos;
  for (const Kit::Tag& t : k.tags) if (t.at && t.sink == "coat" && t.on != "lid" && where(t.at)) for (int i = t.from; i < t.to; i++) pos[i * 3] = t.at.x * 0.96, pos[i * 3 + 1] = t.at.y * 0.96, pos[i * 3 + 2] = t.at.z;
}

void spines(Kit& k, std::string_view channel, const List<Spine>& row, const SpineOptions& o) {
  for (const int s : o.mirrored ? List<int>{1, -1} : List<int>{1}) for (const Spine& q : row) {
    const Vec3 d = mirrored(q.way, s).normalize();
    const Opt<Vec3> p = k.flesh.hit(mirrored(q.from, s), d);
    if (!p) continue;
    const Vec3 a = p->clone().addScaledVector(d, -q.len * o.sink);
    Vec3 b = Vec3(q.bend).multiplyScalar(q.len);
    b.x *= s;
    k.spike(channel, {a, a.clone().addScaledVector(d, q.len * 0.6).addScaledVector(b, 0.3), a.clone().addScaledVector(d, q.len * 1.2).add(b)}, orElse(q.r, q.len * 0.3), o.bone.empty() ? k.skinAt(*p) : k.on(o.bone), {.cols = o.cols, .steps = 3});
  }
}

void feelers(Kit& k, std::string_view channel, const V2& r, const FeelerOptions& o) {
  const List<V3>& pts = crawlerOf(k.skel).joints.feelers;
  if (pts.empty()) return;
  const int n = o.pieces;
  k.sides([&](int s, const Str& side) {
    const Curve c = curve(mapped(pts, [&](const V3& p) { return mirrored(p, s); }));
    const auto skin = k.chain(filled(int(pts.size()) - 1, [&](int i) { return side + "Feeler" + std::to_string(i + 1); }));
    for (int i = 0; i < n; i++) {
      const double a = double(i) / n, b = double(i + 1) / n, w = lerp(r[0], r[1], a), e = lerp(r[0], r[1], b);
      Sink& sink = k.sink(!o.other.empty() && i % 2 ? std::string_view(o.other) : channel);
      sweep(sink, mapped(List<double>{0, 0.12, 0.5, 0.88, 1}, [&](double v) { return c(lerp(a, b, v)); }), [&](double v) { return v < 0.05 ? w * 0.7 : v > 0.95 ? e * 0.8 : lerp(w, e, v) * (1 + o.knob * smoothstep(0.5, 0.88, v)); }, [&](const Vec3& p) { return skin(p); }, {.cols = k.n(7), .caps = true});
    }
    if (o.club) k.bead(channel, c(1), *o.club, skin(c(1)), {.rows = 6, .cols = 10});
  });
}

WingSpot wingAt(const WingShape& w, double x, double y, double z) {
  const Vec3 a = Vec3(w.along).normalize(), d(abs(x) - w.root[0], y - w.root[1], z - w.root[2]);
  Vec3 b(w.ahead);
  b.addScaledVector(a, -b.dot(a)).normalize();
  const double v = clamp(d.dot(a) / w.long_, 0, 1), c = d.dot(b);
  return {.u = clamp(c > 0 ? c / max(1e-4, w.front(v)) : c / max(1e-4, w.back(v)), -1, 1), .v = v};
}

void wing(Kit& k, const WingShape& w, const WingOptions& o) {
  const bool plain = !o.channel.empty();
  const int rows = o.rows ? o.rows : plain ? 14 : 40, cols = o.cols ? o.cols : plain ? 10 : 30;
  const Vec3 a = Vec3(w.along).normalize();
  Vec3 b(w.ahead);
  b.addScaledVector(a, -b.dot(a)).normalize();
  Vec3 n = Vec3().crossVectors(b, a).normalize();
  if (n.y < 0) n.negate();
  k.sides([&](int s, const Str& side) {
    const auto at = [&](double u, double v, double lift = 0) {
      const Vec3 p = Vec3(w.root).addScaledVector(a, w.long_ * v).addScaledVector(b, u > 0 ? u * w.front(v) : u * w.back(v)).addScaledVector(n, w.camber * (1 - u * u) * sin(PI * v) + lift);
      return Vec3(p.x * s, p.y, p.z);
    };
    const auto skin = [&](double v) {
      const double t = o.tip.empty() ? 0 : smoothstep(o.fold - 0.08, o.fold + 0.08, v);
      return k.skel.skin(t > 0 ? Named<double>{{side + o.bone, 1 - t}, {side + o.tip, t}} : Named<double>{{side + o.bone, 1.0}});
    };
    const List<Skin> skins = filled(rows + 1, [&](int i) { return skin(double(i) / rows); });
    const Vec3 out(n.x * s, n.y, n.z);
    const auto face = [&](Sink& sink, double lift, int way) {
      Cloud g(rows + 1, cols + 1);
      for (int i = 0; i <= rows; i++) for (int j = 0; j <= cols; j++) g.set(i, j, at((double(j) / cols) * 2 - 1, double(i) / rows, lift), Vec3(out.x * way, out.y * way, out.z * way));
      addGrid(sink, g.rows, g.cols, g.P, [&](int i, int) -> const Skin& { return skins[i]; }, {.hint = &g.H});
    };
    if (plain) face(k.sink(o.channel), 0, 1);
    else for (const int g : {1, -1}) k.coat(o.on, [&](Sink& sink) { face(sink, 0.002 * g, g); });
    const double r = o.r;
    if (!o.vein.empty()) {
      // its rim, thicker in front, and the lines through it
      const auto on = [&](const Vec3& p) { return skin(wingAt(w, p).v); };
      for (const int g : {1, -1}) k.cord(o.vein, filled(13, [&](int i) { return at(g, i / 12.0); }), r * (g > 0 ? 1.5 : 0.9), SkinAt(on), {.cols = 5});
      for (const V3& vein : o.veins) k.cord(o.vein, filled(6, [&](int i) { const double f = i / 5.0; return at(lerp(vein[0], vein[2], f), lerp(0.02, vein[1], f)); }), r, SkinAt(on), {.cols = 4});
    }
  });
}

void wingCases(Kit& k, const CaseLook& o) {
  const List<V3>& K = o.keys;
  const int many = int(K.size());
  const double z0 = K[0][0], z1 = K[many - 1][0], thick = o.thick, gap = o.slit / 2, lip = o.edge;
  // the dome from the front backward: half its width (1) or its height (2)
  const auto prof = [&](double z, int c) {
    int i = 0;
    while (i < many - 2 && z < K[i + 1][0]) i++;
    const double h = K[i + 1][0] - K[i][0], u = clamp((z - K[i][0]) / h, 0, 1), u2 = u * u, u3 = u2 * u;
    const auto m = [&](int j) {
      const V3 &a = K[max(0, j - 1)], &b = K[min(many - 1, j + 1)];
      const double up = (K[j][c] - a[c]) * (b[c] - K[j][c]);
      return up <= 0 && j > 0 && j < many - 1 ? 0 : (b[c] - a[c]) / (b[0] - a[0]);
    };
    return (2 * u3 - 3 * u2 + 1) * K[i][c] + (u3 - 2 * u2 + u) * h * m(i) + (3 * u2 - 2 * u3) * K[i + 1][c] + (u3 - u2) * h * m(i + 1);
  };
  const auto at = [&](double v, double a, int deep) {
    const double z = lerp(z0, z1, v), q = (a * PI) / 2, out = deep ? -thick * deep : (o.relief ? o.relief(v, a) : 0) + lip * exp(-pow(a / 0.045, 2)) - 0.005 * smoothstep(0.95, 1, a);
    const double w = max(0.004, prof(z, 1) - gap + out), h = max(0.003, prof(z, 2) + out);
    return Vec3(gap + w * cos(q), lerp(o.rim[0], o.rim[1], v) + h * sin(q), z + (deep ? thick * 0.6 * deep * (1 - 2 * v) * -1 : 0));
  };
  CrawlerInfo& info = crawlerOf(k.skel);
  k.sides([&](int s, const Str& side) {
    const Skin skin = k.on(side + "Case");
    const auto add = [&](Sink& sink, const Cloud& g, bool closed = false) { addGrid(sink, g.rows, g.cols, g.P, [&](int, int) -> const Skin& { return skin; }, {.closed = closed, .hint = &g.H}); };
    const auto face = [&](Sink& sink, int R, int C, int deep) {
      const int g = deep ? -1 : 1;
      Cloud all(R + 1, C + 1);
      for (int i = 0; i <= R; i++) for (int j = 0; j <= C; j++) {
        const Vec3 q = at(double(i) / R, double(j) / C, deep);
        const double round = (double(j) / C) * 1.57;
        all.set(i, j, Vec3(q.x * s, q.y, q.z), Vec3(cos(round) * g * s, sin(round) * g, 0));
      }
      add(sink, all);
    };
    // (one place of the coat's texture for all of it: that has the strokes of hair)
    const auto bare = [&](std::string_view on, const Fn<void(Sink& sink)>& draw) {
      k.coat(on, [&](Sink& sink) { const size_t from = sink.uv.size(); draw(sink); for (size_t i = from; i < sink.uv.size(); i++) sink.uv[i] = 0.03; });
    };
    bare("case", [&](Sink& sink) {
      face(sink, k.n(110), k.n(56), 0);
      // its edge, all the way round: along the rim, up behind, along the seam, down in front
      const int R = k.n(48), C = k.n(18);
      struct Place { double v, a; V3 way; };
      List<Place> loop;
      for (int i = 0; i < R; i++) loop.push_back({double(i) / R, 0, {0, -1, 0}});
      for (int i = 0; i < C; i++) loop.push_back({1, double(i) / C, {0, 0, -1}});
      for (int i = 0; i < R; i++) loop.push_back({1 - double(i) / R, 1, {-1, 0, 0}});
      for (int i = 0; i < C; i++) loop.push_back({0, 1 - double(i) / C, {0, 0, 1}});
      Cloud rim(2, int(loop.size()));
      for (int i = 0; i < 2; i++) for (int j = 0; j < rim.cols; j++) { const Vec3 q = at(loop[j].v, loop[j].a, i); rim.set(i, j, Vec3(q.x * s, q.y, q.z), mirrored(loop[j].way, s)); }
      add(sink, rim, true);
    });
    bare("caseIn", [&](Sink& sink) { face(sink, k.n(22), k.n(12), 1); });
    // (it lies on them when it is on its back)
    for (const double v : {0.05, 0.25, 0.45, 0.65, 0.85}) for (const double a : {0.0, 0.35, 0.7, 1.0}) { const Vec3 q = at(v, a, 0); info.probes.push_back({Vec3(q.x * s, q.y, q.z), k.skel.index[side + "Case"]}); }
  });
}

CaseSpot caseSpot(const Spot& p, const CaseLook& o) {
  const List<V3>& K = o.keys;
  const int many = int(K.size());
  const double v = clamp((p.z - K[0][0]) / (K[many - 1][0] - K[0][0]), 0, 1);
  int i = 0;
  while (i < many - 2 && p.z < K[i + 1][0]) i++;
  const double u = clamp((p.z - K[i][0]) / (K[i + 1][0] - K[i][0]), 0, 1);
  return {v, atan2(max(0.0, p.y - lerp(o.rim[0], o.rim[1], v)) / lerp(K[i][2], K[i + 1][2], u), abs(p.x) / lerp(K[i][1], K[i + 1][1], u)) / (PI / 2)};
}

void tips(Kit& k, double len, double r, std::string_view channel) {
  const List<CrawlLeg>& all = crawlerOf(k.skel).joints.legs;
  for (int i = 0; i < int(all.size()); i++) {
    const CrawlLeg& l = all[i];
    const double w = (l.way + l.toe) * DEG;
    const V3 j = legJoints(l)[3];
    for (const int g : {-1, 1}) k.claws("Tip" + std::to_string(i + 1), {{j[0], j[1] + r * 0.6, j[2]}}, len, r, {.drop = 0.5, .channel = Str(channel), .ahead = {cos(w + g * 0.4), 0, sin(w + g * 0.4)}});
  }
}

void places(Kit& k, const PlacesOptions& o) {
  CrawlerInfo& info = crawlerOf(k.skel);
  const CrawlerJoints& q = info.joints;
  Flesh& f = k.flesh;
  const FleshMesh& m = *k.skinMesh;
  const auto has = [&](std::string_view n) { return k.anchors.has(n); };
  // points of the trunk with the bone that has most of them
  std::unordered_set<int> off;
  for (const LegDef& l : k.skel.legs) { for (const Str& b : l.bones) off.insert(k.skel.index[b]); off.insert(k.skel.index[l.toe]); }
  List<int> own;
  for (int v = 0; v < int(m.form.size()); v++) if (!f.forms[m.form[v]]->group && !off.count(m.si[v * 4])) own.push_back(v);
  const size_t step = max(1, int(own.size() / 260));
  for (size_t i = 0; i < own.size(); i += step) info.probes.push_back({Vec3().fromArray(m.pos, own[i] * 3), m.si[own[i] * 4]});
  const V3 head{0, q.stalk.empty() ? lerp(q.head[0], q.eye[1], 0.4) : q.head[0], lerp(q.head[1], q.stalk.empty() ? q.eye[2] : q.stalk[0][2], 0.5)};
  if (!has("hat")) {
    const Opt<Vec3> p = f.hit(head, {0, 1, 0});
    const Opt<Vec3> w = f.hit(head, {1, 0, 0}, 2, true);
    if (p) k.anchor("hat", {.bone = "Head", .at = *p, .r = min(0.2, w ? w->x : 0.1)});
  }
  if (!has("nose")) { const Opt<Vec3> p = f.hit(head, {0, -0.15, 1}); if (p) k.anchor("nose", {.bone = "Head", .at = *p, .up = {0, 0.3, 1}}); }
  if (!has("mouth")) k.anchor("mouth", {.bone = "Head", .at = info.mouth});
  if (!has("neck") && !o.noNeck) {
    const PlacesOptions::Neck n = orElse(o.neck, PlacesOptions::Neck{q.head, {0, 1}});
    const Vec3 at(0, n.at[0], n.at[1]), d = Vec3(0, n.way[0], n.way[1]).normalize();
    const List<RingPoint> ring = k.ring(at, d, 12);
    Vec3 c;
    for (const RingPoint& r : ring) c.add(r.p);
    c.multiplyScalar(1 / 12.0);
    double r = 0;
    for (const RingPoint& e : ring) r += e.p.distanceTo(c);
    k.anchor("neck", {.bone = "Head", .at = c, .up = {0, d.z, -d.y}, .ahead = d, .r = r / 12});
  }
  if (!has("girth")) {
    const YZ g = orElse(o.girth, q.body);
    const V3 at{0, g[0], g[1]};
    const Opt<Vec3> w = f.hit(at, {1, 0, 0}, 2, true);
    k.anchor("girth", {.bone = "Body", .at = at, .r = w ? w->x : 0.15});
  }
  if (!has("saddle")) {
    const YZ g = orElse(o.saddle, q.body);
    const V3 at{0, g[0], g[1]};
    const Opt<Vec3> p = f.hit(at, {0, 1, 0});
    const Opt<Vec3> w = f.hit(at, {1, 0, 0}, 2, true);
    if (p) { const Vec3 n = f.normal(p->x, p->y, p->z); k.anchor("saddle", {.bone = "Body", .at = *p, .up = {0, n.y, n.z}, .r = w ? w->x : 0.15}); }
  }
  if (!has("rear") && !q.abdomen.empty()) {
    const YZ e = q.abdomen.back();
    const V3 at{0, e[0], e[1]};
    const Opt<Vec3> p = f.hit(at, {0, 0, -1});
    k.anchor("rear", {.bone = k.skel.roles.back.back(), .at = p ? Pt(*p) : Pt(at), .ahead = {0, 0, -1}});
  }
}

// ---- the paint ---------------------------------------------------------------------------------------------------------------------------------
const LegPart* legOf(const Spot& p) {
  // (asked for every place of the coat, and there are few parts)
  static thread_local PerThread<std::map<Str, Opt<LegPart>, std::less<>>> mine;
  auto& known = mine();
  auto l = known.find(p.part);
  if (l == known.end()) {
    Opt<LegPart> made;
    for (const std::string_view piece : {"coxa", "femur", "tibia", "foot"}) if (startsWith(p.part, piece)) {
      const Str n(p.part.substr(piece.size()));
      if (!n.empty() && n.find_first_not_of("0123456789") == Str::npos) made = LegPart{std::stoi(n), Str(piece)};
    }
    l = known.emplace(Str(p.part), made).first;
  }
  return l->second ? &*l->second : nullptr;
}

double gloss(const Spot& p, double wide, const V3& from, double rough) {
  const double l = hypot(from[0], from[1], from[2]), d = (p.nx * from[0] + p.ny * from[1] + p.nz * from[2]) / l, a = acos(clamp(d, -1, 1)) / DEG + (noise(p.x, p.y, p.z, 0.07, 5) - 0.5) * wide * rough;
  return 1 - edge(a, wide, 2.5) + (edge(a, wide * 1.18, 2) - edge(a, wide * 1.4, 2)) * edge(noise(p.x, p.y, p.z, 0.05, 9), 0.5, 0.1);
}

}  // namespace fx::animals::crawlers
