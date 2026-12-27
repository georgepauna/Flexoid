#include "kit.h"

namespace fx::animals {

List<V2> turned(List<V2> p) { std::reverse(p.begin(), p.end()); return p; }

const Rec<ChannelLook>& CHANNELS() {
  static const Rec<ChannelLook> all{
    {"eyeWhite", {.kind = "eye", .color = "#f6f1e4"}},
    {"iris", {.kind = "eye", .color = "eyes"}},
    {"pupil", {.kind = "eye", .color = "#17120f"}},
    {"glint", {.kind = "glow", .color = "#ffffff"}},
    {"claw", {.kind = "leather", .color = "#4a4038"}},
    {"hoof", {.kind = "leather", .color = "#3d342d"}},
    {"horn", {.kind = "leather", .color = "#b9a684"}},
    {"tooth", {.kind = "plastic", .color = "#f3ead2"}},
    {"tongue", {.kind = "skin", .color = "#d9737a"}},
    {"nose", {.kind = "rubber", .color = "#2c2422"}},
  };
  return all;
}

namespace {

using Names = std::unordered_set<std::string_view>;
/** What gives way under cloth, by what it is tagged (`Spot.on`): hair of every kind, spines, and of the feathers those that lie on the body. */
const Names& HAIR() {
  static const Names all{"lock", "fur", "fluff", "tuft", "mane", "mane1", "mane2", "mane3", "brush", "ruff", "beard", "breech", "bristle", "earFur", "earHair", "crest", "flag", "hairLock", "tassel", "fan", "spine", "tip", "fringe", "hackle"};
  return all;
}
}  // namespace
bool isHair(std::string_view on) { return HAIR().contains(on); }
namespace {
const Names& PLUMES() {
  static const Names all{"body", "hackle", "fluff", "saddle", "collar", "head", "crest", "beard", "ruff", "ruffle", "bustle", "aigrette"};
  return all;
}
/** Channels of a head that a hat does not mind (`Kit.crown`). */
const Names& SOFT() {
  static const Names all{"eyeWhite", "iris", "pupil", "glint", "lash", "whisker", "hair", "tooth", "tongue", "nose", "nostril", "mouth"};
  return all;
}

/** The points of a grid and which way is out of it, as `addGrid` takes them. */
struct Cloud {
  int cols;
  Floats P, H;
  Cloud(int rows, int cols) : cols(cols), P(rows * cols * 3), H(rows * cols * 3) {}
  void set(int i, int k, const Vec3& p, const Vec3& out) { const int n = (i * cols + k) * 3; p.toArray(P, n), out.toArray(H, n); }
};
void add(Sink& to, int rows, const Cloud& c, const Skin& skin, bool closed = false) {
  addGrid(to, rows, c.cols, c.P, [&](int, int) -> const Skin& { return skin; }, {.closed = closed, .hint = &c.H});
}
/** `|| 1e-7`: a place right on an edge is on one side of it. */
double sure(double v) { return either(v, 1e-7); }
/** The way from an axis through `c` to a point, square to it. */
Vec3 across(const Vec3& p, const Vec3& c, const Vec3& z) { Vec3 d = p - c; const double l = d.dot(z); return d.addScaledVector(z, -l); }
/** The middle of a ring of twelve, and how far out it is. */
Vec3 middle(const List<RingPoint>& ring) { Vec3 m; for (const RingPoint& q : ring) m.add(q.p); return m.multiplyScalar(1.0 / 12); }
double halfWidth(const List<RingPoint>& ring, const Vec3& m) { double r = 0; for (const RingPoint& q : ring) r += q.p.distanceTo(m); return r / 12; }

}  // namespace

// ---- a smooth way through points ---------------------------------------------------------------------------------------------------------------
Curve::Curve(List<Vec3> points) : p(std::move(points)), len{0} {
  const int n = static_cast<int>(p.size());
  for (int i = 1; i < n; i++) len.push_back(len[i - 1] + p[i].distanceTo(p[i - 1]));
  all = either(len.back(), 1);
  if (n < 2) { T.resize(n); return; }
  for (int i = 0; i < n; i++) {
    if (i == 0) T.push_back((p[1] - p[0]).multiplyScalar(1 / either(len[1], 1)));
    else if (i == n - 1) T.push_back((p[n - 1] - p[n - 2]).multiplyScalar(1 / either(len[n - 1] - len[n - 2], 1)));
    else {
      const double h0 = either(len[i] - len[i - 1], 1e-6), h1 = either(len[i + 1] - len[i], 1e-6);
      T.push_back((p[i] - p[i - 1]).multiplyScalar(h1 / h0).add((p[i + 1] - p[i]).multiplyScalar(h0 / h1)).multiplyScalar(1 / (h0 + h1)));
    }
  }
}
Vec3 Curve::operator()(double f) const {
  const int n = static_cast<int>(p.size());
  if (n == 1) return p[0];
  const double s = clamp(f, 0, 1) * all;
  int i = 0;
  while (i < n - 2 && s > len[i + 1]) i++;
  const double h = either(len[i + 1] - len[i], 1e-6), u = (s - len[i]) / h, u2 = u * u, u3 = u2 * u;
  return p[i].clone().multiplyScalar(2 * u3 - 3 * u2 + 1).addScaledVector(T[i], (u3 - 2 * u2 + u) * h).addScaledVector(p[i + 1], -2 * u3 + 3 * u2).addScaledVector(T[i + 1], (u3 - u2) * h);
}

Kit::Kit(Skel& skel, Flesh& flesh, const Traits& traits, double detail) : skel(skel), flesh(flesh), traits(traits), detail(detail) {
  skinAt = [this](const Vec3& p) { return this->flesh.weigh(p.x, p.y, p.z).skin; };
  trunkAt = [this](const Vec3& p) { return this->flesh.weigh(p.x, p.y, p.z, {}, true).skin; };
  neckAt = [this](const Vec3& p) {
    const Skel& sk = this->skel;
    const Opt<Forms> own = throat().of;
    Skin s = own ? this->flesh.weigh(p.x, p.y, p.z, own).skin : trunkAt(p);
    if (!sk.roles.neck.empty()) {
      const int i = sk.index[sk.roles.neck.back()];
      for (int b = 0; b < static_cast<int>(sk.names.size()); b++) if (b != i && s[b] != 0 && sk.isUnder(sk.names[b], sk.roles.head)) s[i] = float(double(s[i]) + s[b]), s[b] = 0;
    }
    return s;
  };
}

RingOptions Kit::throat() {
  if (gullet) return *gullet;
  RingOptions o;
  const auto ofNeck = [&](const Prim* q) { return q->group && std::any_of(q->bones.begin(), q->bones.end(), [&](int b) { return includes(skel.roles.neck, skel.names[b]); }); };
  if (std::any_of(flesh.forms.begin(), flesh.forms.end(), ofNeck)) o.of = only(skel.roles.neck);
  if (skinMesh) gullet = o;
  return o;
}

Fn<Skin(const Vec3& p)> Kit::chain(const List<Str>& bones) const {
  List<Vec3> at = mapped(bones, [&](const Str& b) { return skel.where(b); });
  return [this, bones, at = std::move(at)](const Vec3& p) {
    Named<double> w;
    double left = 1;
    for (size_t i = 0; i + 1 < bones.size(); i++) {
      const Vec3 d = at[i + 1] - at[i];
      const double l = either(d.length(), 1), t = (p - at[i + 1]).dot(d) / l, v = smoothstep(-0.3 * l, 0.3 * l, t);
      double& own = w[bones[i]];
      own = own + left * (1 - v);
      left *= v;
    }
    w[bones.back()] = left;
    return skel.skin(w);
  };
}

void Kit::coat(std::string_view on, const Fn<void(Sink& sink)>& draw, const Pt& at, double tip, std::string_view sinkName) {
  Sink& s = sink(sinkName);
  const int from = s.count();
  draw(s);
  // (a lock takes the light as the skin under it does, or the pen finds an edge on every one of a thousand)
  if (at && on != "lid") {
    const Vec3 n = flesh.normal(at);
    for (int i = from; i < s.count(); i++) Vec3().fromArray(s.nor, i * 3).multiplyScalar(0.34).addScaledVector(n, 0.66).normalize().toArray(s.nor, i * 3);
  }
  tags.push_back({Str(sinkName), from, s.count(), Str(on), at, tip});
}

void Kit::eye(const EyeOptions& o) {
  const Roles& roles = skel.roles;
  const double iris = o.iris, pupil = o.pupil, grow = 1 + 0.12 * traits.toon, r = o.r * grow, lid = o.lid;
  const Str bone = !o.bone.empty() ? o.bone : !roles.eye.empty() ? roles.eye : "Eye", lidB = !o.lidBone.empty() ? o.lidBone : !roles.lid.empty() ? roles.lid : "Lid";
  const int cols = n(20);
  const Vec3 dir = Vec3(o.dir).normalize(), ax = Vec3(0, 1, 0).cross(dir).normalize();
  if (lidB == roles.lid) skel.lidAxis = ax.toArray();
  sides([&](int s, const Str& side) {
    const Vec3 c(o.at[0] * s, o.at[1], o.at[2]), z(dir.x * s, dir.y, dir.z), x = Vec3(0, 1, 0).cross(z).normalize(), y = Vec3().crossVectors(z, x);
    const Skin skin = on(side + bone);
    const auto at = [&](double a, double q, double R) { return c.clone().addScaledVector(z, cos(a) * R).addScaledVector(x, sin(a) * cos(q) * R).addScaledVector(y, sin(a) * sin(q) * R); };
    const auto cap = [&](std::string_view channel, double R, const auto& from, const auto& to, int rows) {
      Cloud g(rows + 1, cols);
      for (int i = 0; i <= rows; i++) for (int k = 0; k < cols; k++) { const double q = (double(k) / cols) * TAU, a = lerp(from(q), to(q), double(i) / rows); const Vec3 p = at(a, q, R); g.set(i, k, p, p - c); }
      add(sink(channel), rows + 1, g, skin, true);
    };
    const double big = iris * 1.25;
    const auto small = [&](double q) {
      const double w = big * pupil, cq = abs(cos(q)), sq = abs(sin(q));
      // (a slit is as high as the iris and a quarter as wide)
      if (o.shape == "round") return w;
      const V2 e = o.shape == "slit" ? V2{w * 0.42, big * 0.86} : V2{big * 0.8, w * 0.55};
      return 1 / sqrt(pow(cq / e[0], 2) + pow(sq / e[1], 2));
    };
    cap("eyeWhite", r, [&](double) { return big * 0.9; }, [](double) { return 2.5; }, 7);
    cap("iris", r * 1.012, [&](double q) { return small(q) * 0.85; }, [&](double) { return big; }, 4);
    cap("pupil", r * 1.024, [](double) { return 0.0; }, small, 4);
    if (o.glint > 0) {
      const Vec3 gp = at(big * 0.62, 118 * DEG, r);
      // (flat on the eye: a ball of light would shine through a lid that is shut)
      const Vec3 out = (gp - c).normalize(), gx = Vec3(0, 1, 0).cross(out).normalize(), gy = Vec3().crossVectors(out, gx);
      const double w0 = min(0.6, o.glint);
      constexpr int pts = 10;
      Cloud g(4, pts);
      for (int i = 0; i < 4; i++) for (int j = 0; j < pts; j++) {
        const double a = (w0 * i) / 3, q = (double(j) / pts) * TAU;
        g.set(i, j, c.clone().addScaledVector(out, cos(a) * r * 1.036).addScaledVector(gx, sin(a) * cos(q) * r * 1.036).addScaledVector(gy, sin(a) * sin(q) * r * 1.036), out);
      }
      add(sink("glint"), 4, g, skin, true);
    }
    // the lid: a shell over the top of the ball, its front edge `lid` degrees down from wide open
    const Skin ls = on(side + lidB);
    const double R = r * 1.09, open = 62 - lid, slant = o.slant * DEG;
    const int rows = n(12), lc = n(16);
    coat("lid", [&](Sink& to) {
      Cloud g(rows + 1, lc + 1);
      for (int i = 0; i <= rows; i++)
        for (int k = 0; k <= lc; k++) {
          // from one corner of the eye over its front to the other, and from the edge back over the top
          const double v = double(i) / rows, w = ((double(k) / lc) * 2 - 1) * 86 * DEG, e = lerp(open, 178, pow(v, 0.8)) * DEG, u = sin(w), f = cos(w), thick = i == 0 ? 0.985 : 1, tilt = -u * tan(slant) * s * (1 - v);
          const Vec3 p = c.clone().addScaledVector(x, u * R * thick).addScaledVector(z, f * cos(e + tilt) * R * thick).addScaledVector(y, f * sin(e + tilt) * R * thick);
          g.set(i, k, p, p - c);
        }
      add(to, rows + 1, g, ls);
    }, {o.at[0] * s + dir.x * s * r * 0.5, o.at[1] + r * 1.4, o.at[2] + dir.z * r * 0.5});
    // (an eye without a rim is one too, for whoever looks for eyes: the paint makes nothing of so little)
    rims.push_back({c.toArray(), r, max(o.rim, 0.002) * r});
  });
}

void Kit::ear(const EarOptions& o, std::string_view only) {
  const int rows = o.rows, cols = n(10);
  const double cup = o.cup, thick = o.thick;
  const auto w = [&](double v) { return o.wide.isFn() ? o.wide(v) : o.wide.value() * pow(sin(PI * pow(clamp(0.16 + 0.84 * v, 0, 1), 0.8)), 0.75); };
  const List<Str> names = orElse(o.bones, skel.roles.ears);
  sides([&](int s, const Str& side) {
    if (!only.empty() && only != side) return;
    const Vec3 face = Vec3(o.face[0] * s, o.face[1], o.face[2]).normalize();
    const auto skin = names.empty() ? Fn<Skin(const Vec3&)>([own = on(skel.roles.head)](const Vec3&) { return own; }) : chain(mapped(names, [&](const Str& e) { return side + e; }));
    const Curve along = curve(mapped(o.line, [&](const V3& p) { return Vec3(p[0] * s, p[1], p[2]); }));
    // (each row of it goes with the place on its line)
    const List<Skin> skins = filled(rows + 1, [&](int i) { return skin(along(double(i) / rows)); });
    for (const bool inner : {false, true})
      coat(inner ? "earIn" : "ear", [&](Sink& to) {
        Cloud g(rows + 1, cols + 1);
        for (int i = 0; i <= rows; i++) {
          const double v = double(i) / rows, W = w(v), deep = W * cup * (1 - 0.35 * v);
          const Vec3 c = along(v), t = (along(min(1, v + 0.03)) - along(max(0, v - 0.03))).normalize(), x = Vec3().crossVectors(t, face).normalize(), f = Vec3().crossVectors(x, t).normalize();
          for (int k = 0; k <= cols; k++) {
            const double u = (double(k) / cols) * 2 - 1;
            // the edges come forward, the middle lies back
            const Vec3 p = c.clone().addScaledVector(x, W * sin(u * 1.35) / sin(1.35)).addScaledVector(f, deep * (1 - cos(u * 1.35)) * 1.2 + (inner ? thick * (1 - u * u) * (1 - v * 0.6) : -thick * (1 - u * u) * (1 - v * 0.6)));
            g.set(i, k, p, f * (inner ? 1 : -1));
          }
        }
        addGrid(to, rows + 1, cols + 1, g.P, [&](int i, int) -> const Skin& { return skins[i]; }, {.hint = &g.H});
      });
  });
}

void Kit::lock(const Pt& root, const Pt& dir, const LockOptions& o) {
  const Vec3 a = root, d = v3(dir).normalize();
  const int count = o.points;
  Vec3 side = o.flat ? v3(o.flat).normalize() : Vec3(0, 1, 0).cross(d);
  if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
  side.normalize();
  const List<Vec3> pts = filled(count + 1, [&](int i) { const double v = double(i) / count; return a.clone().addScaledVector(d, o.len * v).addScaledVector({0, -1, 0}, o.droop * o.len * v * v).addScaledVector(side, o.curl * o.len * v * v); });
  const SkinAlong skin = o.skin ? SkinAlong([own = *o.skin](const Vec3& p) { return own(p); }) : SkinAlong(skinAt(a));
  const Vec3 up = Vec3().crossVectors(side, d).normalize();
  const double b = o.belly, th = o.thick;
  const auto r = [&](double f) { const double w = o.wide * max(0.03, f < b ? lerp(0.62, 1, sin((f / b) * PI * 0.5)) : pow(1 - (f - b) / (1 - b), 0.8)); return Girth(w * th, w); };
  const auto draw = [&](Sink& to) { sweep(to, pts, r, skin, {.cols = n(6), .caps = true, .up = up}); };
  if (!o.sink.empty()) draw(sink(o.sink));
  else coat(o.on.empty() ? "lock" : o.on, draw, a.clone().addScaledVector(up, 0.002));
}

void Kit::shag(const Fn<double(const ShagAt& p)>& where, const ShagOptions& o) {
  const FleshMesh& m = *skinMesh;
  const int nv = static_cast<int>(m.pos.size() / 3);
  const Doubles chance = filled(nv, [&](int i) { return hash(i + 13 * o.seed); });
  List<int> order(nv);
  std::iota(order.begin(), order.end(), 0);
  std::stable_sort(order.begin(), order.end(), [&](int a, int b) { return chance[a] < chance[b]; });
  const double gap = o.gap / sqrt(clamp(detail, 0.3, 1.5));
  std::map<std::array<int64_t, 3>, List<Vec3>> near;
  const auto key = [&](double v) { return static_cast<int64_t>(floor(v / o.gap)); };
  LockOptions l = o.lock();
  for (const int i : order) {
    if (m.dug[i]) continue;
    const Vec3 p = Vec3().fromArray(m.pos, i * 3), nn = Vec3().fromArray(m.nor, i * 3);
    const Place at = flesh.place(m.form[i], p.x, p.y, p.z);
    const double w = where({p.x, p.y, p.z, at.part, at.s, at.round, nn});
    if (w <= 0 || hash(i * 3.7 + 1) > w) continue;
    const std::array<int64_t, 3> k{key(p.x), key(p.y), key(p.z)};
    bool free = true;
    for (int a = -1; a <= 1 && free; a++) for (int b = -1; b <= 1 && free; b++) for (int c = -1; c <= 1 && free; c++) {
      const auto there = near.find({k[0] + a, k[1] + b, k[2] + c});
      if (there != near.end()) for (const Vec3& q : there->second) if (q.distanceTo(p) < gap) { free = false; break; }
    }
    if (!free) continue;
    near[k].push_back(p);
    Vec3 d = o.way ? o.way(p, nn) : flow(m.form[i], p, nn);
    const double off = -d.dot(nn);
    d.addScaledVector(nn, off).normalize().multiplyScalar(1 - o.rise).addScaledVector(nn, o.rise).normalize();
    const double v = 1 + (hash(i * 1.3) - 0.5) * o.vary;
    l.len = o.len * v, l.wide = o.wide * v, l.flat = o.flat ? o.flat : Pt(Vec3().crossVectors(nn, d));
    lock(p.clone().addScaledVector(nn, -o.wide * 0.25), d, l);
  }
}
Vec3 Kit::flow(int form, const Vec3& p, const Vec3& nn) const {
  const auto at = [&](double x, double y, double z) { return flesh.place(form, p.x + x, p.y + y, p.z + z).along; };
  constexpr double e = 0.004;
  const double a = at(0, 0, 0), x = at(e, 0, 0) - a, y = at(0, e, 0) - a, z = at(0, 0, e) - a;
  Vec3 d(x, y, z);
  const double off = -d.dot(nn);
  d.addScaledVector(nn, off);
  return d.lengthSq() > 1e-10 ? d.normalize() : Vec3(0, -1, 0).addScaledVector(nn, nn.y).normalize();
}

void Kit::spike(std::string_view channel, const Pts& pts, double r, const SkinAlong& skin, const SpikeOptions& o) {
  const Curve c = curve(pts);
  const int count = o.steps ? o.steps : o.rings ? o.rings * 4 : 7;
  sweep(sink(channel), filled(count + 1, [&](int i) { return c(double(i) / count); }), [&](double f) {
    const double w = r * lerp(1, o.tip, pow(f, 1.25)) * (o.rings ? 1 - o.deep * (0.5 + 0.5 * cos(f * o.rings * TAU)) * (1 - f * 0.7) : 1);
    return Girth(w * o.flat, w);
  }, skin, {.cols = o.cols ? o.cols : n(8), .caps = true, .up = o.up});
}
void Kit::bead(std::string_view channel, const Pt& at, const Radius& r, const SkinAt& skin, const BeadOptions& o) {
  Mat4 m;
  if (o.turn) m.makeRotationZ(o.turn.z * DEG).multiply(Mat4().makeRotationY(o.turn.y * DEG)).multiply(Mat4().makeRotationX(o.turn.x * DEG));
  m.scale({r.x, r.y, r.z}).setPosition(at);
  ball(sink(channel), m, skin, {.rows = o.rows, .cols = n(o.cols), .warp = o.warp});
}
void Kit::claws(std::string_view bone, const List<V3>& at, double len, double r, const ClawsOptions& o) {
  sides([&](int s, const Str& side) {
    for (const V3& p : at) {
      const Vec3 a(p[0] * s, p[1], p[2]);
      Vec3 d = o.ahead ? v3(o.ahead) : Vec3(0, 0, 1);
      d.x *= s;
      d.normalize();
      spike(o.channel, {a, a.clone().addScaledVector(d, len * 0.6).add({0, len * 0.12, 0}), a.clone().addScaledVector(d, len).add({0, -len * o.drop, 0})}, r, on(side + Str(bone)), {.cols = 6, .steps = 4});
    }
  });
}
void Kit::hoof(std::string_view bone, const V3& at, const V2& r, double h, bool cloven, std::string_view channel) {
  sides([&](int s, const Str& side) {
    const Skin skin = on(side + Str(bone));
    const int cols = n(14);
    for (const int c : cloven ? List<int>{-1, 1} : List<int>{0}) {
      const double w = cloven ? r[0] * 0.5 : r[0], ox = at[0] * s + c * w * 1.06;
      constexpr double rows[7][3] = {{0.001, 0, 0}, {0.9, 0, 0}, {1, 0.02, 0}, {1.02, 0.16, 0.0}, {0.86, 0.72, -0.14}, {0.78, 1, -0.2}, {0.5, 1.06, -0.2}};
      Cloud g(7, cols);
      for (int i = 0; i < 7; i++)
        for (int k = 0; k < cols; k++) {
          const auto& [f, y, back] = rows[i];
          const double q = (double(k) / cols) * TAU, x = cos(q) * w * f * (cloven && cos(q) * c < 0 ? 0.86 : 1), z = (sin(q) > 0 ? 1.1 : 0.85) * sin(q) * r[1] * f;
          g.set(i, k, {ox + x, at[1] + y * h, at[2] + z + back * r[1]}, {x, i ? 0.0001 : -1, z});
        }
      add(sink(channel), 7, g, skin, true);
    }
  });
}
void Kit::teeth(const Pts& line, int count, const Of<double(double f)>& size, const Pt& dir, std::string_view bone, bool mirrored) {
  const Curve c = curve(line);
  const Vec3 d = v3(dir).normalize();
  for (int s = 1; s >= (mirrored ? -1 : 1); s -= 2)
    for (int i = 0; i < count; i++) {
      const double f = count > 1 ? double(i) / (count - 1) : 0.5, z = size(f);
      if (z <= 0) continue;
      Vec3 p = c(f);
      p.x *= s;
      const Vec3 e(d.x * s, d.y, d.z);
      spike("tooth", {p.clone().addScaledVector(e, -z * 0.4), p.clone().addScaledVector(e, z * 0.3), p.clone().addScaledVector(e, z)}, z * 0.36, on(bone), {.cols = 6, .steps = 3});
    }
}

// ---- measures of the body, for what is worn ------------------------------------------------------------------------------------------------
List<RingPoint> Kit::ownRing(const Pt& centre, const Pt& normal, int count, double off, bool limbs, const RingOptions& o) {
  const Vec3 c = centre, z = v3(normal).normalize();
  Vec3 up = Vec3(0, 1, 0).addScaledVector(z, -z.y);
  if (up.lengthSq() < 1e-3) up.set(0, 0, 1).addScaledVector(z, -z.z);
  up.normalize();
  // (the animal's left; where the plane is square to that, the way across what is left)
  Vec3 x = Vec3(1, 0, 0).addScaledVector(z, -z.x).addScaledVector(up, -up.x);
  if (x.lengthSq() < 1e-3) x.crossVectors(up, z);
  x.normalize();
  List<RingPoint> out;
  const bool own = o.of || o.shut != 0, trunk = !limbs && !own;
  for (int i = 0; i < count; i++) {
    const double a = (double(i) / count) * TAU;
    const Vec3 d = up.clone().multiplyScalar(cos(a)).addScaledVector(x, sin(a));
    if (o.tube) { out.push_back({c.clone().addScaledVector(d, o.tube + off), d}); continue; }
    const Opt<Vec3> there = own ? edge(c, d, o) : flesh.hit(c, d, 1.5, trunk);
    Vec3 p = there ? *there : c.clone().addScaledVector(d, own ? 0.01 : 0.05);
    const Vec3 m = flesh.normal(p, o.of, trunk);
    // (out from the skin in the ring's own plane)
    Vec3 f = m.clone().addScaledVector(z, -m.dot(z));
    if (f.lengthSq() < 0.05 || f.dot(d) < 0.2) f.copy(d);
    f.normalize();
    out.push_back({p.addScaledVector(f, off), f});
  }
  return out;
}
/** Where a way out of a point leaves the body (`Flesh.hit`), by `RingOptions`. */
Opt<Vec3> Kit::edge(const Vec3& c, const Vec3& d, const RingOptions& o, double far) const {
  const auto f = [&](double t) { return flesh.at(c.x + d.x * t, c.y + d.y * t, c.z + d.z * t, o.of); };
  const int way = o.shut ? -1 : 1;
  double t = o.shut, v = f(t);
  const bool inside = v < 0;
  if (o.shut && inside) return edge(c, d, {.of = o.of}, far);
  for (int i = 0; i < 300; i++) {
    double was = t;
    t += way * clamp(abs(v) * 0.75, 0.0015, 0.03);
    if (t < 0 || t > far) return {};
    if (((v = f(t)) < 0) == inside) continue;
    for (int k = 0; k < 12; k++) { const double m = (was + t) / 2; if ((f(m) < 0) == inside) was = m; else t = m; }
    return c.clone().addScaledVector(d, t);
  }
  return {};
}
Forms Kit::only(const List<Str>& bones) {
  const Str key = join(bones);
  if (const auto was = some.find(key); was != some.end()) return was->second;
  const List<int> ix = mapped(bones, [&](const Str& b) { return skel.index[b]; });
  std::unordered_set<const Prim*> own;
  std::unordered_set<int> groups;
  for (const Prim* q : flesh.forms) if (std::any_of(q->bones.begin(), q->bones.end(), [&](int b) { return includes(ix, b); })) { own.insert(q); if (q->group) groups.insert(q->group); }
  Forms out;
  for (Prim* q : flesh.forms) if (own.contains(q) || groups.contains(q->group)) out.push_back(q);
  // (while the body is still being drawn there is more to come)
  if (skinMesh) some[key] = out;
  return out;
}
/** Where a thing without a place of its own is fast: its point deepest in the skin. */
Vec3 Kit::foot(const Sink& s, int from, int to) const {
  Vec3 p, out;
  double least = INF;
  for (int i = from; i < to; i++) { p.fromArray(s.pos, i * 3); const double d = flesh.at(p); if (d < least) least = d, out = p; }
  return out;
}
List<Kit::Strand>& Kit::hair() {
  if (strandsOf == fur) return strands;
  strands.clear();
  const auto put = [&](Sink* s, int from, int to, const Vec3& at) {
    double len = 0;
    int tip = from;
    for (int i = from; i < to; i++) { const double d = Vec3().fromArray(s->pos, i * 3).distanceToSquared(at); if (d > len) len = d, tip = i; }
    strands.push_back({s, from, to, at, sqrt(len), tip, false});
  };
  // (a feather's vertices have a tag each, "~kind~row~along~across": they are one from where `along` is 0 to where it is 0 again)
  struct Feather { Sink* s; int from, to; std::string_view kind; Vec3 root; int n = 0; bool past = false; };
  Opt<Feather> feather;
  const auto done = [&] { if (feather) put(feather->s, feather->from, feather->to, feather->root.multiplyScalar(1 / either(feather->n, 1))); feather.reset(); };
  for (const Tag& t : tags) {
    Sink* s = drawnIn(*fur, t.sink);
    const std::string_view on = t.on;
    if (!s) continue;
    if (!startsWith(on, "~")) {
      if (yields.contains(t.on)) put(s, t.from, t.to, t.at ? Vec3(t.at) : foot(*s, t.from, t.to)); else if (t.at && HAIR().contains(on)) put(s, t.from, t.to, t.at);
      continue;
    }
    const size_t a = on.find('~', 1), b = on.find('~', a + 1), c = on.find('~', b + 1);
    const std::string_view kind = on.substr(1, a - 1);
    const bool first = c == b + 2 && on[b + 1] == '0';
    if (!feather || feather->kind != kind || feather->to != t.from || feather->s != s || (first && feather->past)) {
      done();
      if (!PLUMES().contains(kind) && !yields.contains(Str(kind))) continue;
      feather = Feather{s, t.from, t.to, kind, {}};
    }
    feather->to = t.to;
    if (first) for (int i = t.from; i < t.to; i++) feather->root.add(Vec3().fromArray(s->pos, i * 3)), feather->n++;
    else feather->past = true;
  }
  done();
  strandsOf = fur;
  return strands;
}
void Kit::ownPress(const List<Vec3>& pts, double near, const PressOptions& o) {
  if (!fur || pts.empty()) return;
  Vec3 low(INF, INF, INF), high(-INF, -INF, -INF);
  const Flesh& f = flesh;
  for (const Vec3& q : pts) low.min(q), high.max(q);
  low.addScalar(-near);
  high.addScalar(near);
  List<Strand*> some;
  double longest = 0;
  for (Strand& h : hair()) if (!h.gone && h.at.x + h.len > low.x && h.at.x - h.len < high.x && h.at.y + h.len > low.y && h.at.y - h.len < high.y && h.at.z + h.len > low.z && h.at.z - h.len < high.z) some.push_back(&h), longest = max(longest, h.len);
  if (some.empty()) return;
  // the cloth by its places, no thicker than it has to be to be found
  const double far = max(near, longest) + near, fine = near * 0.5;
  const auto c = [&](double v) { return static_cast<int64_t>(floor(v / far)) + 512; };
  const auto key = [](int64_t x, int64_t y, int64_t z) { return (x * 1024 + y) * 1024 + z; };
  const auto g = [&](double v) { return static_cast<int64_t>(floor(v / fine)) + 4096; };
  std::unordered_map<int64_t, List<int>> cells;
  std::unordered_set<int64_t> kept;
  Doubles Q;
  Vec3 p, n;
  for (size_t i = 0; i < pts.size(); i++) {
    const Vec3& q = pts[i];
    if (!kept.insert((g(q.x) * 8192 + g(q.y)) * 8192 + g(q.z)).second) continue;
    if (o.nor) n = (*o.nor)[i]; else f.normal(q.x, q.y, q.z, n);
    cells[key(c(q.x), c(q.y), c(q.z))].push_back(static_cast<int>(Q.size()));
    Q.insert(Q.end(), {q.x, q.y, q.z, n.x, n.y, n.z});
  }
  // which place of the cloth a point is over (or under), no higher than `tall`
  const auto over = [&](double tall, double wide) {
    if (p.x < low.x - tall || p.y < low.y - tall || p.z < low.z - tall || p.x > high.x + tall || p.y > high.y + tall || p.z > high.z + tall) return -1;
    const int64_t a = c(p.x), b = c(p.y), d = c(p.z);
    double least = wide * wide;
    int best = -1;
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
      const auto at = cells.find(key(a + x, b + y, d + z));
      if (at != cells.end()) for (const int i : at->second) {
        const double X = p.x - Q[i], Y = p.y - Q[i + 1], Z = p.z - Q[i + 2], h = X * Q[i + 3] + Y * Q[i + 4] + Z * Q[i + 5];
        if (h > tall || h < -near) continue;
        const double l = X * X + Y * Y + Z * Z - 0.9 * h * h;
        if (l < least) least = l, best = i;
      }
    }
    return best;
  };
  for (Strand* strand : some) {
    Strand& h = *strand;
    Doubles& pos = h.s->pos;
    p = h.at;
    const int rooted = over(near, near);
    if (rooted >= 0 && !o.band) {
      p.fromArray(pos, h.tip * 3);
      if (over(h.len, near) >= 0) {
        // (as deep as there is flesh)
        n.set(Q[rooted + 3], Q[rooted + 4], Q[rooted + 5]);
        double deep = 0.003;
        for (const double v : {0.035, 0.015, 0.006}) if (f.at(h.at.x - n.x * v, h.at.y - n.y * v, h.at.z - n.z * v) < -0.003) { deep = v; break; }
        p.copy(h.at).addScaledVector(n, -deep);
        for (int i = h.from; i < h.to; i++) p.toArray(pos, i * 3);
        h.gone = true;
        continue;
      }
    }
    // (a long lock has few points along it: what is next to the cloth goes under it too, or it would cross it from one to the other)
    const double wide = near + h.len * 0.09;
    for (int i = h.from; i < h.to; i++) {
      p.fromArray(pos, i * 3);
      const int q = over(h.len, wide);
      if (q < 0) continue;
      n.set(Q[q + 3], Q[q + 4], Q[q + 5]);
      if (rooted < 0) {
        // (it grows beside the cloth, not high above it: the fur of a tail that is curled over the back stays as it is)
        const double X = h.at.x - Q[q], Y = h.at.y - Q[q + 1], Z = h.at.z - Q[q + 2], up = X * n.x + Y * n.y + Z * n.z;
        if (up > 0.02 + 0.9 * sqrt(max(0, X * X + Y * Y + Z * Z - up * up))) continue;
      }
      // (cloth on something that is no flesh, a tail drawn as a mesh: just under the cloth)
      const double top = (p.x - Q[q]) * n.x + (p.y - Q[q + 1]) * n.y + (p.z - Q[q + 2]) * n.z;
      if (o.free || f.at(p.x, p.y, p.z) > top + 0.06) p.addScaledVector(n, -max(0, top + 0.006));
      else for (int e = 0; e < 3; e++) { const double d = f.at(p.x, p.y, p.z); if (d < -0.0035) break; p.addScaledVector(n, -d - 0.0045); if (d < 0.02) break; }
      p.toArray(pos, i * 3);
    }
  }
}
List<RingPoint> Kit::ownStrap(std::string_view channel, const Pt& centre, const Pt& normal, const StrapOptions& o) {
  const int n = this->n(o.cols);
  const Vec3 z = v3(normal).normalize(), c = centre;
  const auto lift = [&](const Vec3& p) { return o.off ? o.off(p) : 0.002; };
  const List<List<RingPoint>> rings = mapped(List<int>{-1, 0, 1}, [&](int k) { return ring(c.clone().addScaledVector(z, (k * o.wide) / 2), z, n, 0, o.limbs, o.ring()); });
  // the band lies on the highest of what is under it: it is stiffer than fur
  Doubles lean;
  List<RingPoint> base;
  for (int i = 0; i < n; i++) {
    V3 d;
    for (int e = 0; e < 3; e++) d[e] = across(rings[e][i].p, c, z).length();
    const double most = max(d[0], d[1], d[2]);
    const int m = d[0] == most ? 0 : d[1] == most ? 1 : 2;
    const Vec3 way = across(rings[m][i].p, c, z).normalize();
    if (!o.lie) { lean.push_back(0), base.push_back({c.clone().addScaledVector(way, lerp(d[1], d[m], 0.6)), rings[1][i].n}); continue; }
    // (no steeper than leather bends)
    const double up = max(0, d[1] - (d[0] + d[2]) / 2), steep = o.wide * 0.9, l = clamp(d[2] - d[0], -steep, steep);
    lean.push_back(l);
    base.push_back({c.clone().addScaledVector(way, max(d[0] + l / 2, d[2] - l / 2) + up), rings[1][i].n});
  }
  if (o.lie) {
    // (from side to side it is drawn tight over what is hollow)
    Doubles far = mapped(base, [&](const RingPoint& q) { return q.p.distanceTo(c); });
    const Doubles was = lean;
    for (int t = 0; t < 2; t++) for (int i = 0; i < n; i++) { const double m = (far[(i + 1) % n] + far[(i + n - 1) % n]) / 2; if (m > far[i]) base[i].p.sub(c).multiplyScalar(m / far[i]).add(c), far[i] = m; }
    for (int i = 0; i < n; i++) lean[i] = (was[i] * 2 + was[(i + 1) % n] + was[(i + n - 1) % n]) / 4;
  }
  const List<V2> prof = o.round ? List<V2>{{-1, 0}, {-1, 0.5}, {-0.6, 0.9}, {0, 1.05}, {0.6, 0.9}, {1, 0.5}, {1, 0}} : List<V2>{{-1, 0}, {-1, 0.8}, {-0.86, 1}, {0, 1}, {0.86, 1}, {1, 0.8}, {1, 0}};
  const int cols = o.arc ? n + 1 : n, R = static_cast<int>(prof.size());
  struct At { Vec3 p, n; double l; };
  const auto at = [&](int i) -> At {
    if (!o.arc) return {base[i].p, base[i].n, lean[i]};
    const double pick = lerp((*o.arc)[0], (*o.arc)[1], double(i) / n), f = mod(mod(pick, 360) + 360, 360) / 360 * n, t = f - floor(f);
    const int a = static_cast<int>(floor(f)) % n, b = (a + 1) % n;
    return {base[a].p.clone().lerp(base[b].p, t), base[a].n.clone().lerp(base[b].n, t).normalize(), lerp(lean[a], lean[b], t)};
  };
  Cloud g(R, cols);
  List<Skin> skins;
  List<Vec3> under, nor;
  const Fn<Skin(const Vec3&)>& w = o.skin ? o.skin : o.limbs || o.of ? skinAt : trunkAt;
  for (int k = 0; k < cols; k++) {
    const At q = at(k);
    skins.push_back(w(q.p));
    const double off = lift(q.p);
    const Vec3 out = q.n.clone().addScaledVector(z, -q.l / o.wide).normalize();
    for (int i = 0; i < R; i++) {
      const auto& [a, h] = prof[i];
      g.set(i, k, q.p.clone().addScaledVector(z, (a * o.wide) / 2).addScaledVector(q.n, (a * q.l) / 2).addScaledVector(out, off + h * o.thick), out);
    }
    if (fur) {
      // (as close to each other as `press` asks for, round a big belly too)
      const At e = o.arc ? at(min(cols - 1, k + 1)) : at((k + 1) % cols);
      const double more = max(1, ceil(e.p.distanceTo(q.p) / max(o.wide * 0.6, 0.02)));
      for (int t = 0; t < more; t++) for (const double f : {-0.5, 0.0, 0.5}) under.push_back(q.p.clone().lerp(e.p, t / more).addScaledVector(z, f * o.wide).addScaledVector(q.n, f * q.l)), nor.push_back(out);
    }
  }
  addGrid(sink(channel), R, cols, g.P, [&](int, int k) -> const Skin& { return skins[k]; }, {.closed = !o.arc, .hint = &g.H});
  if (fur) press(under, max(o.wide * 0.6, 0.02), {.nor = &nor, .band = true, .free = o.tube != 0});
  return filled(cols, [&](int i) { const At q = at(i); return RingPoint{q.p.clone().addScaledVector(q.n, lift(q.p) + o.thick), q.n}; });
}
Sheet Kit::ownCover(std::string_view channel, const Pts& line, const CoverOptions& o) {
  const int rows = o.rows ? o.rows : o.over ? 22 : 16, half = static_cast<int>(round((o.cols ? o.cols : o.over ? 30 : 24) / 2.0));
  const Curve c = curve(line);
  Sheet grid, nor;
  List<List<Skin>> skins;
  if (o.over) laid(c, rows, half, o.off, o, grid, nor, skins);
  else for (int i = 0; i <= rows; i++) {
    const double f = double(i) / rows;
    const Vec3 p = c(f), z = (c(min(1, f + 0.02)) - c(max(0, f - 0.02))).normalize();
    const List<RingPoint> outline = ring(p, z, 64, o.off);
    List<Vec3> row(half * 2 + 1), nr(half * 2 + 1);
    for (const int s : {1, -1}) {
      const double reach = o.reach(f, s), step = reach / half;
      List<RingPoint> path;
      // round the outline from the top; from its widest place straight down
      int widest = 0;
      for (int k = 0; k <= 32; k++) { path.push_back(outline[(64 + s * k) % 64]); if (path[k].p.x * s > path[widest].p.x * s + 1e-5) widest = k; }
      List<RingPoint> way = path;
      if (o.hang) {
        way.resize(widest + 1);
        const RingPoint& e = path[widest];
        for (int k = 1; k <= 20; k++) way.push_back({e.p + Vec3(o.flare * 0.05 * k * s, -0.05 * k, 0), Vec3(s, 0, 0).lerp(path[min(32, widest + k)].n, 0.1).normalize()});
      }
      double at = 0;
      int k = 0;
      for (int m = 0; m <= half; m++) {
        const double want = m * step;
        while (k < static_cast<int>(way.size()) - 2 && at + way[k + 1].p.distanceTo(way[k].p) < want) at += way[k + 1].p.distanceTo(way[k].p), k++;
        const double l = either(way[k + 1].p.distanceTo(way[k].p), 1), t = clamp((want - at) / l, 0, 1);
        const int col = half - s * m;
        row[col] = way[k].p.clone().lerp(way[k + 1].p, t);
        nr[col] = way[k].n.clone().lerp(way[k + 1].n, t).normalize();
      }
    }
    const Fn<Skin(const Vec3&)>& w = o.skin ? o.skin : trunkAt;
    skins.push_back(mapped(row, [&](const Vec3& q, int m) { return w(q.clone().addScaledVector(nr[m], -o.off)); }));
    grid.push_back(std::move(row));
    nor.push_back(std::move(nr));
  }
  return sewn(channel, grid, nor, skins, o.thick, o.hem);
}
Sheet Kit::cloth(std::string_view channel, const Sheet& points, const ClothOptions& o) {
  const int R = static_cast<int>(points.size()), C = static_cast<int>(points[0].size());
  Vec3 m, n;
  const Flesh& f = flesh;
  Sheet g = points;
  const auto clear = [&] {
    for (int i = o.keep; i < R; i++) for (Vec3& p : g[i]) for (int e = 0; e < 3; e++) { const double d = f.at(p, o.of); if (d >= o.off - 1e-4) break; p.addScaledVector(f.normal(p.x, p.y, p.z, n, o.of), min(0.05, o.off - d)); }
  };
  clear();
  for (int t = 0; t < o.even; t++) {
    const Sheet was = g;
    for (int i = o.keep; i < R; i++) for (int j = 0; j < C; j++) {
      // (its edges only along themselves, or it would shrink)
      const bool inI = i > 0 && i < R - 1, inJ = j > 0 && j < C - 1;
      m.set(0, 0, 0);
      double w = 0;
      if (inI) m.add(was[i - 1][j]).add(was[i + 1][j]), w += 2;
      if (inJ) m.add(was[i][j - 1]).add(was[i][j + 1]), w += 2;
      if (w) g[i][j].lerp(m.multiplyScalar(1 / w), 0.5);
    }
    clear();
  }
  Sheet nor = mapped(g, [&](const List<Vec3>& r, int i) { return mapped(r, [&](const Vec3&, int j) { return Vec3().crossVectors(g[min(R - 1, i + 1)][j] - g[max(0, i - 1)][j], r[min(C - 1, j + 1)] - r[max(0, j - 1)]); }); });
  // (its outside is where the body is not; a corner that has shrunk to a point takes the way of the row before)
  double vote = 0;
  for (int i = 0; i < R; i++) for (int j = 0; j < C; j++) {
    Vec3& q = nor[i][j];
    if (q.lengthSq() > 1e-16) q.normalize(); else if (i) q = nor[i - 1][j];
    vote += q.dot(f.normal(g[i][j].x, g[i][j].y, g[i][j].z, n));
  }
  if (vote < 0) for (List<Vec3>& r : nor) for (Vec3& q : r) q.negate();
  const Fn<Skin(const Vec3&)>& w = o.skin ? o.skin : skinAt;
  const List<List<Skin>> skins = mapped(g, [&](const List<Vec3>& r) { return mapped(r, [&](const Vec3& p) { return w(p); }); });
  return sewn(channel, g, nor, skins, o.thick, o.hem, o.press);
}
/** Cloth with both its sides and an edge, `thick` out from its points along `nor`; fur gives way under it. */
Sheet Kit::sewn(std::string_view channel, const Sheet& grid, const Sheet& nor, const List<List<Skin>>& skins, double thick, std::string_view hem, bool pressed) {
  const int R = static_cast<int>(grid.size()), nc = static_cast<int>(grid[0].size()), mid = nc >> 1;
  if (fur && pressed) {
    const Vec3 &m = grid[0][mid], &beside = grid[0][mid + 1 < nc ? mid + 1 : mid - 1];
    List<Vec3> pts, ways;
    for (int i = 0; i < R; i++) pts.insert(pts.end(), grid[i].begin(), grid[i].end()), ways.insert(ways.end(), nor[i].begin(), nor[i].end());
    press(pts, min(0.06, max(0.02, m.distanceTo(beside), m.distanceTo(grid[1][mid]))), {.nor = &ways});
  }
  const auto put = [&](double lift, double sign) {
    Cloud g(R, nc);
    for (int i = 0; i < R; i++) for (int k = 0; k < nc; k++) g.set(i, k, grid[i][k].clone().addScaledVector(nor[i][k], lift), nor[i][k] * sign);
    addGrid(sink(channel), R, nc, g.P, [&](int i, int k) -> const Skin& { return skins[i][k]; }, {.hint = &g.H});
  };
  put(thick, 1);
  put(0, -1);
  // its edge, all the way round
  List<std::array<int, 2>> edge, own;
  for (int i = 0; i < R; i++) edge.push_back({i, 0});
  for (int k = 1; k < nc; k++) edge.push_back({R - 1, k});
  for (int i = R - 2; i >= 0; i--) edge.push_back({i, nc - 1});
  for (int k = nc - 2; k > 0; k--) edge.push_back({0, k});
  // (once where some of them lie in one place: a corner)
  for (size_t e = 0; e < edge.size(); e++) { const auto [i, k] = edge[e]; const auto [a, b] = edge[(e + edge.size() - 1) % edge.size()]; if (grid[i][k].distanceToSquared(grid[a][b]) > 1e-9) own.push_back(edge[e]); }
  const int count = static_cast<int>(own.size());
  sweep(sink(hem.empty() ? channel : hem), mapped(own, [&](const auto& e) { return grid[e[0]][e[1]].clone().addScaledVector(nor[e[0]][e[1]], thick * 0.5); }), Girth(thick * (hem.empty() ? 0.62 : 1.1)),
    [&](const Vec3&, double f) { const auto [i, k] = own[static_cast<int>(round(f * count)) % count]; return skins[i][k]; }, {.closed = true, .cols = 6});
  return mapped(grid, [&](const List<Vec3>& r, int i) { return mapped(r, [&](const Vec3& p, int k) { return p.clone().addScaledVector(nor[i][k], thick); }); });
}
/** The places of a cloth for `cover` with `over`. */
void Kit::laid(const Curve& c, int rows, int half, double off, const CoverOptions& o, Sheet& grid, Sheet& nor, List<List<Skin>>& skins) {
  Vec3 z = (c(1) - c(0)).normalize();
  // (all its cuts go the same way, or they fan out over a hump; on a back that is nearly level, nearly upright)
  if (abs(z.y) < 0.7) z.set(0, z.y * 0.5, z.z).normalize();
  const Vec3 up = Vec3(0, 1, 0).addScaledVector(z, -z.y).normalize(), x = Vec3().crossVectors(up, z).normalize();
  List<Str> names;
  for (const LegDef& l : skel.legs) names.insert(names.end(), l.bones.begin(), l.bones.end()), names.push_back(l.toe);
  for (const Str& w : skel.roles.wing) names.push_back("Left" + w), names.push_back("Right" + w);
  const List<int> limb = mapped(names, [&](const Str& b) { return skel.index[b]; });
  const Forms all = names.empty() ? Forms() : only(names);
  Forms own;
  for (Prim* q : flesh.forms) if (!q->group || all.includes(*q)) own.push_back(q);
  const int nc = half * 2 + 1;
  List<Doubles> share;
  for (int i = 0; i <= rows; i++) {
    const double f = double(i) / rows;
    const Vec3 p = c(f);
    const Opt<Vec3> over = flesh.hit(p, up, 1.5, true);
    const double top = over ? (*over - p).dot(up) : 0.05, most = max(o.reach(f, 1), o.reach(f, -1)) * 1.15;
    // the outline from outside in, from the top down both sides, as far as the cloth can come
    std::array<List<V2>, 2> out;
    for (const int s : {1, -1}) {
      double was = top;
      for (int j = 1; j <= 36; j++) {
        const double a = (j * 4.25 * PI) / 180, sa = sin(a), ca = cos(a);
        const auto at = [&](double t) { return flesh.at(p.x + (x.x * sa * s + up.x * ca) * t, p.y + (x.y * sa * s + up.y * ca) * t, p.z + (x.z * sa * s + up.z * ca) * t, own); };
        double t = was + 0.05, v = at(t);
        for (int k = 0; v < 0 && k < 4; k++) v = at(t += 0.05);
        for (int k = 0; k < 24 && v > 0.0008 && t > 0.01; k++) v = at(t -= max(0.001, v * 0.9));
        out[s > 0 ? 0 : 1].push_back({max(0, sa * t), ca * t});
        was = t;
        if (top - ca * t > most) break;
      }
    }
    // drawn tight over them: across the spine, and down to the widest place of each side
    const auto cut = [](List<V2> a) { size_t w = 0; for (size_t k = 0; k < a.size(); k++) if (a[k][0] > a[w][0]) w = k; a.resize(std::min(a.size(), w + 1)); return a; };
    List<V2> L = cut(out[0]), chain;
    for (V2& e : L) e[0] = -e[0];
    std::reverse(L.begin(), L.end());
    for (const V2& e : listOf<V2>(L, V2{0, top}, cut(out[1]))) {
      while (chain.size() > 1) { const V2 &a = chain[chain.size() - 2], &b = chain.back(); if ((b[0] - a[0]) * (e[1] - b[1]) - (b[1] - a[1]) * (e[0] - b[0]) >= 0) chain.pop_back(); else break; }
      chain.push_back(e);
    }
    size_t mid = 0;
    while (mid + 2 < chain.size() && chain[mid + 1][0] < 0) mid++;
    const V2 m0 = chain[mid], m1 = mid + 1 < chain.size() ? chain[mid + 1] : m0, start{0, m1[0] > m0[0] ? lerp(m0[1], m1[1], clamp(-m0[0] / (m1[0] - m0[0]), 0, 1)) : m0[1]};
    List<Vec3> row(nc);
    for (const int s : {1, -1}) {
      List<V2> path{start};
      if (s > 0) for (size_t k = mid + 1; k-- > 0;) path.push_back(chain[k]);
      else for (size_t k = mid + 1; k < chain.size(); k++) path.push_back(chain[k]);
      for (V2& e : path) e[0] = abs(e[0]);
      const V2 e = path.back();
      for (int k = 1; k <= 30; k++) path.push_back({e[0] + o.flare * 0.05 * k, e[1] - 0.05 * k});
      const int last = static_cast<int>(path.size()) - 1;
      Doubles len{0};
      for (int k = 1; k <= last; k++) len.push_back(len[k - 1] + hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]));
      double reach = o.reach(f, s);
      if (o.to) {
        const double goal = o.to(f, s);
        const auto y = [&](int k) { return p.y + up.y * path[k][1]; };
        int k = 1;
        while (k < last && y(k) > goal) k++;
        reach = max(0.03, lerp(len[k - 1], len[k], clamp((y(k - 1) - goal) / either(y(k - 1) - y(k), 1), 0, 1)));
      }
      for (int m = 0, k = 1; m <= half; m++) {
        const double want = (double(m) / half) * reach;
        while (k < last && len[k] < want) k++;
        const double t = clamp((want - len[k - 1]) / either(len[k] - len[k - 1], 1), 0, 1);
        row[half - s * m] = p.clone().addScaledVector(x, s * lerp(path[k - 1][0], path[k][0], t)).addScaledVector(up, lerp(path[k - 1][1], path[k][1], t));
      }
    }
    grid.push_back(std::move(row));
  }
  const auto slope = [&] {
    nor = mapped(grid, [&](const List<Vec3>& r, int i) { return mapped(r, [&](const Vec3&, int k) {
      Vec3 n = Vec3().crossVectors(grid[min(rows, i + 1)][k] - grid[max(0, i - 1)][k], r[max(0, k - 1)] - r[min(nc - 1, k + 1)]);
      return n.lengthSq() > 1e-14 ? n.normalize() : up;
    }); });
  };
  // and along the body the same way: it evens out, but never into what is under it
  for (int t = 0; t < 4; t++) {
    slope();
    const Sheet was = grid;
    for (int i = 1; i < rows; i++) for (int k = 0; k < nc; k++) { const Vec3 q = (was[i - 1][k] + was[i + 1][k]).multiplyScalar(0.5).sub(was[i][k]); const double h = q.dot(nor[i][k]); grid[i][k].addScaledVector(q, 0.6).addScaledVector(nor[i][k], max(0, -h * 0.6)); }
  }
  slope();
  // what moves it: the trunk, and where it lies on a leg some of that, gone over softly
  for (const List<Vec3>& r : grid) {
    Doubles w;
    skins.push_back(mapped(r, [&](const Vec3& e) {
      if (o.skin) { w.push_back(0); return o.skin(e); }
      Skin a = trunkAt(e);
      const Skin b = skinAt(e);
      double h = 0;
      for (const int m : limb) h += b[m];
      w.push_back(h);
      if (h > 0.01) for (int m = 0; m < BONE_COUNT; m++) a[m] = float(lerp(a[m], b[m], min(0.8, h)));
      return a;
    }));
    share.push_back(std::move(w));
  }
  if (!o.skin) for (int t = 0; t < 2; t++) {
    const List<List<Skin>> was = skins;
    for (int i = 0; i <= rows; i++) for (int k = 0; k < nc; k++) {
      const Skin* near[] = {&was[i][k], &was[i][k], &was[max(0, i - 1)][k], &was[min(rows, i + 1)][k], &was[max(0, i - 2)][k], &was[min(rows, i + 2)][k], &was[i][max(0, k - 1)], &was[i][min(nc - 1, k + 1)]};
      for (int m = 0; m < BONE_COUNT; m++) { double sum = 0; for (const Skin* e : near) sum += (*e)[m]; skins[i][k][m] = float(sum / 8); }
    }
  }
  for (int i = 0; i <= rows; i++) for (int k = 0; k < nc; k++) {
    const double h = max(share[i][k], 0.7 * share[max(0, i - 1)][k], 0.7 * share[min(rows, i + 1)][k]);
    grid[i][k].addScaledVector(nor[i][k], off + o.loose * min(1, 5 * h * (1.1 - h)) + (o.wave ? o.wave(double(i) / rows, double(abs(k - half)) / half, k < half ? 1 : -1) : 0));
  }
  if (o.wave) slope();
}

List<List<Seam>> Kit::shell(std::string_view channel, const Of<double(const Vec3& p, const Vec3& n)>& off, const Fn<double(const Vec3& p, std::string_view part, const Prim& form)>& where, const ShellOptions& o) {
  const FleshMesh& m = *skinMesh;
  const uint64_t nv = m.pos.size() / 3;
  Sink& s = sink(channel);
  const int first = s.count();
  const auto P = [&](int i) { return Vec3().fromArray(m.pos, i * 3); };
  const auto N = [&](int i) { return Vec3().fromArray(m.nor, i * 3); };
  Floats f;
  for (size_t i = 0; i < nv; i++) { const Prim& q = *flesh.forms[m.form[i]]; f.push_back(float(sure(where(P(i), q.part, q)))); }
  std::unordered_map<uint64_t, int> made;
  List<Vec3> at, nor;
  List<Skin> skins;
  Doubles other;
  const bool also = static_cast<bool>(o.also.where);
  const auto put = [&](int a, int b) {
    const uint64_t key = uint64_t(min(a, b)) * nv + max(a, b);
    if (const auto was = made.find(key); was != made.end()) return was->second;
    const double t = a == b ? 0 : double(f[a]) / (double(f[a]) - f[b]);
    Vec3 p = P(a).lerp(P(b), t);
    const Vec3 n = N(a).lerp(N(b), t).normalize();
    Skin skin{};
    const auto give = [&](int bone, double w) { skin[bone] = float(skin[bone] + w); };
    for (int e = 0; e < 4; e++) give(m.si[a * 4 + e], (1 - t) * m.sw[a * 4 + e]), give(m.si[b * 4 + e], t * m.sw[b * 4 + e]);
    if (also) { const Prim& q = *flesh.forms[m.form[a]]; other.push_back(sure(o.also.where(p, q.part, q))); }
    // (over feathers, which the skin has been told of since it was meshed)
    const double out = off(p, n), deep = flesh.at(p);
    p.addScaledVector(n, out + max(0, -deep));
    const int i = static_cast<int>(at.size());
    made.emplace(key, i);
    at.push_back(p);
    nor.push_back(n);
    skins.push_back(skin);
    return i;
  };
  List<int> idx;
  // (where the edge goes on from a point of it, and those points in the order they were found)
  std::unordered_map<int, int> next;
  List<int> starts;
  for (size_t t = 0; t < m.idx.size(); t += 3) {
    const int v[3] = {static_cast<int>(m.idx[t]), static_cast<int>(m.idx[t + 1]), static_cast<int>(m.idx[t + 2])};
    if (!(f[v[0]] > 0) && !(f[v[1]] > 0) && !(f[v[2]] > 0)) continue;
    int poly[6], count = 0, cuts = 0, leaves = 0, back = 0;
    for (int e = 0; e < 3; e++) {
      const int a = v[e], b = v[(e + 1) % 3];
      const bool in = f[a] > 0;
      if (in) poly[count++] = put(a, a);
      if (in != (f[b] > 0)) { const int c = in ? put(a, b) : put(b, a); poly[count++] = c; cuts++; (in ? leaves : back) = c; }
    }
    for (int e = 1; e + 1 < count; e++) idx.insert(idx.end(), {poly[0], poly[e], poly[e + 1]});
    // (the edge runs from where the outline leaves the cloth to where it comes back)
    if (cuts == 2 && next.insert_or_assign(leaves, back).second) starts.push_back(leaves);
  }
  const int n0 = static_cast<int>(at.size());
  if (o.even && n0) {
    const List<Vec3> own = at;
    List<Vec3> sum(n0);
    List<int> num(n0);
    for (int t = 0; t < o.even; t++) {
      std::fill(sum.begin(), sum.end(), Vec3());
      std::fill(num.begin(), num.end(), 0);
      for (size_t k = 0; k < idx.size(); k += 3) for (int e = 0; e < 3; e++) { const int i = idx[k + e], j = idx[k + (e + 1) % 3]; sum[i].add(at[j]); sum[j].add(at[i]); num[i]++; num[j]++; }
      for (int i = 0; i < n0; i++) if (num[i]) { at[i].lerp(sum[i].clone().multiplyScalar(1.0 / num[i]), 0.6); const double h = (at[i] - own[i]).dot(nor[i]); if (h < 0) at[i].addScaledVector(nor[i], -h); }
    }
    for (Vec3& n : nor) n.multiplyScalar(1e-9);
    for (size_t k = 0; k < idx.size(); k += 3) { const Vec3 a = (at[idx[k + 1]] - at[idx[k]]).cross(at[idx[k + 2]] - at[idx[k]]); for (int e = 0; e < 3; e++) nor[idx[k + e]].add(a); }
    for (Vec3& n : nor) n.normalize();
  }
  const auto lay = [&](Sink& to, int i) { to.vertex(at[i], nor[i], (abs(nor[i].x) > 0.55 ? at[i].y : at[i].x) * 5, at[i].z * 5, skins[i]); return to.count() - 1; };
  if (!also) {
    for (int i = 0; i < n0; i++) lay(s, i);
    for (const int i : idx) s.idx.push_back(first + i);
  } else {
    // (the same points, cut once more along the edge of the pattern)
    std::unordered_map<uint64_t, int> cuts;
    struct Half { Sink& to; std::unordered_map<int, int> was; } two[2] = {{s, {}}, {sink(o.also.channel), {}}};
    const auto get = [&](int n, int i) { Half& w = two[n]; if (const auto v = w.was.find(i); v != w.was.end()) return v->second; return w.was[i] = lay(w.to, i); };
    const auto between = [&](int i, int j) {
      const uint64_t key = uint64_t(min(i, j)) * n0 + max(i, j);
      if (const auto c = cuts.find(key); c != cuts.end()) return c->second;
      const double t = other[i] / (other[i] - other[j]);
      const int c = cuts[key] = static_cast<int>(at.size());
      const Vec3 p = at[i].clone().lerp(at[j], t), n = nor[i].clone().lerp(nor[j], t).normalize();
      Skin skin;
      for (int e = 0; e < BONE_COUNT; e++) skin[e] = float(lerp(skins[i][e], skins[j][e], t));
      at.push_back(p), nor.push_back(n), skins.push_back(skin);
      return c;
    };
    for (size_t k = 0; k < idx.size(); k += 3) for (const int n : {0, 1}) {
      int poly[6], count = 0;
      for (int e = 0; e < 3; e++) { const int i = idx[k + e], j = idx[k + (e + 1) % 3]; if ((other[i] > 0) == (n == 1)) poly[count++] = i; if ((other[i] > 0) != (other[j] > 0)) poly[count++] = between(i, j); }
      for (int e = 1; e + 1 < count; e++) for (const int i : {poly[0], poly[e], poly[e + 1]}) { const int v = get(n, i); two[n].to.idx.push_back(v); }
    }
  }
  if (fur && o.press && n0) press(at, 0.024, {.nor = &nor});
  List<List<Seam>> lines;
  for (const int from : starts) {
    List<int> one;
    int i = from;
    for (auto to = next.find(i); to != next.end(); to = next.find(i)) { one.push_back(i); i = to->second; next.erase(to); }
    if (one.size() > 8) lines.push_back(mapped(one, [&](int l) { return Seam{at[l], skins[l]}; }));
  }
  if (!o.hem.empty()) for (const List<Seam>& l : lines) hem(o.hem, l, o.edge);
  return lines;
}
void Kit::hem(std::string_view channel, const List<Seam>& line, const Girth& r) {
  const int n = static_cast<int>(line.size()), w = static_cast<int>(max(2, round(n / 40.0))), step = max(1, n / 48);
  List<Vec3> pts;
  List<int> pick;
  for (int i = 0; i < n; i++) if (i % step == 0 && n - i >= step) {
    Vec3 m;
    for (int d = -w; d <= w; d++) m.add(line[(i + d + n) % n].p);
    pts.push_back(m.multiplyScalar(1.0 / (2 * w + 1)));
    pick.push_back(i);
  }
  const int count = static_cast<int>(pick.size());
  sweep(sink(channel), pts, r, [&](const Vec3&, double f) { return line[pick[static_cast<int>(round(f * count)) % count]].skin; }, {.closed = true, .cols = 8});
}
void Kit::cord(std::string_view channel, const Pts& pts, const Of<Girth(double f)>& r, const SkinOpt& skin, const CordOptions& o) {
  const Curve c = curve(pts);
  const int count = static_cast<int>(max(6, round(pts.size() * o.per)));
  const SkinAt own = skin ? *skin : SkinAt(skinAt);
  sweep(sink(channel), filled(count + 1, [&](int i) { return c(double(i) / count); }), r, [&](const Vec3& p) { return own(p); }, {.closed = o.closed, .cols = o.cols, .caps = o.caps, .up = o.up, .flip = o.flip});
}

Anchor& Kit::anchor(std::string_view name, const AnchorOptions& a) {
  const Vec3 up = (a.up ? v3(a.up) : Vec3(0, 1, 0)).normalize();
  Vec3 ahead = a.ahead ? v3(a.ahead) : Vec3(0, 0, 1);
  const double off = -ahead.dot(up);
  ahead.addScaledVector(up, off).normalize();
  return anchors[name] = Anchor{a.bone, a.at, up, ahead, a.r};
}
void Kit::usual() {
  placed.clear();
  for (const auto& [name, a] : anchors) placed.insert(name);
  const Roles& roles = skel.roles;
  const auto at = [&](const Str& n) { return skel.where(n); };
  const auto put = [&](std::string_view n, const auto& f) { if (!anchors.has(n)) try { f(); } catch (const std::exception&) { /* an animal without one */ } };
  Opt<Vec3> eye;
  if (!roles.eye.empty() && skel.has("Left" + roles.eye)) eye = at("Left" + roles.eye);
  const Vec3 head = at(roles.head), mid = eye ? head.clone().lerp({0, eye->y, eye->z}, 0.55) : head;
  put("hat", [&] { const Opt<Vec3> p = flesh.hit(mid, {0, 1, 0}), w = flesh.hit(mid, {1, 0, 0}); if (p) anchor("hat", {.bone = roles.head, .at = *p, .r = w ? w->x : 0.08}); });
  put("nose", [&] { const Opt<Vec3> p = flesh.hit({0, eye ? eye->y - 0.02 : head.y, eye ? eye->z : head.z}, {0, -0.25, 1}); if (p) anchor("nose", {.bone = roles.head, .at = snout(*p), .up = {0, 0.3, 1}, .ahead = {0, 0, 1}}); });
  put("mouth", [&] { if (const Anchor* n = anchors.find("nose")) { const Vec3 p = n->at + Vec3(0, -0.06, -0.05); anchor("mouth", {.bone = roles.jaw.empty() ? roles.head : roles.jaw, .at = p}); } });
  if (!roles.neck.empty()) put("neck", [&] {
    const Curve c = curve(mapped(listOf<Str>(roles.neck, roles.head), at));
    const Vec3 p = c(0.5), d = (c(0.62) - c(0.38)).normalize();
    const List<RingPoint> outline = ring(p, d, 12, 0, false, throat());
    const Vec3 m = middle(outline);
    anchor("neck", {.bone = roles.neck[roles.neck.size() / 2], .at = m, .up = {0, d.z, -d.y}, .ahead = d, .r = halfWidth(outline, m)});
  });
  const Str& root = skel.names[0];
  put("saddle", [&] { const Vec3 c = within(at(root)); const Opt<Vec3> p = flesh.hit(c, {0, 1, 0}, 2, true), w = flesh.hit(c, {1, 0, 0}, 2, true); if (p) anchor("saddle", {.bone = root, .at = *p, .r = w ? w->x - c.x : 0.15}); });
  const auto fore = std::find_if(skel.legs.begin(), skel.legs.end(), [](const LegDef& l) { return l.kind == "fore"; });
  if (fore != skel.legs.end()) put("girth", [&] {
    const Vec3 e = at(fore->bones.size() > 1 ? fore->bones[1] : fore->bones[0]), c = at(root), ch = at(roles.front.empty() ? root : roles.front.back());
    const double z = e.z - 0.07, t = clamp((z - c.z) / either(ch.z - c.z, 1), 0, 1);
    const Vec3 p(0, lerp(c.y, ch.y, t) - 0.03, z);
    const Opt<Vec3> w = flesh.hit(p, {1, 0, 0}, 2, true);
    anchor("girth", {.bone = root, .at = p, .r = w ? w->x : p.x});
  });
  if (!roles.tail.empty()) put("tail", [&] { const TailAt t = tail(); anchor("tail", {.bone = t.bone, .at = t.p, .up = {0, 1, 0.01}, .ahead = t.d, .r = t.r}); });
}
/** The end of a long snout, where a way out of the eyes comes out half way along it; as it is where it is as good as there. */
Vec3 Kit::snout(const Vec3& p) {
  const Forms head = only({skel.roles.head});
  Vec3 out = p;
  for (int i = -6; i <= 4; i++) {
    const double y = p.y + i * 0.02;
    const Opt<Vec3> q = flesh.hit({0, y, p.z + 0.7}, {0, 0, -1}, 0.72);
    if (q && q->z > out.z && flesh.at(*q, head) < 0.01) out = *q;
  }
  return out.z - p.z > 0.1 ? out : p;
}
/** A joint that lies outside the body (a coiled serpent's root is on the ground between its coils), brought into the flesh over it. */
Vec3 Kit::within(const Vec3& p) const {
  if (flesh.at(p) < 0) return p;
  Onto q = flesh.onto(p);
  return q.p.addScaledVector(q.n, -0.02);
}
const Anchor& Kit::collar() {
  if (worn) return *worn;
  const Anchor& a = need("neck");
  const List<Str>& neck = skel.roles.neck;
  if (placed.contains("neck") || neck.empty()) return *(worn = a);
  const Curve c = curve(mapped(listOf<Str>(neck, skel.roles.head), [&](const Str& b) { return skel.where(b); }));
  List<int> over;
  for (size_t i = 0; i < skel.names.size(); i++) if (skel.isUnder(skel.names[i], skel.roles.head)) over.push_back(static_cast<int>(i));
  const RingOptions own = throat();
  for (double f = 0.5; f > 0.14; f -= 0.06) {
    const Vec3 p = c(f), d = (c(f + 0.12) - c(max(0, f - 0.12))).normalize();
    const List<RingPoint> outline = ring(p, d, 12, 0, false, own);
    const auto chin = [&](int i) {
      const Vec3& q = outline[i].p;
      const Skin s = own.of ? flesh.weigh(q.x, q.y, q.z, own.of).skin : trunkAt(q);
      double sum = 0;
      for (const int b : over) sum += s[b];
      return sum > 0.3;
    };
    if (chin(4) || chin(5) || chin(6)) continue;
    if (f == 0.5) break;
    const Vec3 m = middle(outline);
    return *(worn = Anchor{neck[min(static_cast<int>(neck.size()) - 1, static_cast<int>(floor(f * neck.size())))], m, {0, d.z, -d.y}, d, halfWidth(outline, m)});
  }
  return *(worn = a);
}
const Kit::Crown& Kit::crown() {
  if (skull) return *skull;
  const Anchor a = need("hat");
  const double want = a.r * 0.92, low = a.at.y - want * 0.45, high = a.at.y + want * 1.2;
  List<V2> stand;
  const auto see = [&](const Sink& s, int from, int to) {
    Vec3 q;
    for (int i = from; i < to; i++) {
      q.fromArray(s.pos, i * 3);
      if (q.y < low || q.y > high || abs(q.z - a.at.z) > want * 3 || abs(q.x - a.at.x) > want * 1.1 || (flesh.at(q) < 0.004 + want * 0.04 && q.y < a.at.y + want * 0.1)) continue;
      stand.push_back({q.x - a.at.x, q.z});
    }
  };
  for (const Tag& t : tags) { const Sink* s = drawn(t.sink); if (s && !startsWith(t.on, "~") && t.on != "lid" && !HAIR().contains(t.on) && !yields.contains(t.on)) see(*s, t.from, t.to); }
  for (const auto& e : own().sinks) if (e.first != "coat" && !SOFT().contains(e.first) && std::none_of(tags.begin(), tags.end(), [&](const Tag& t) { return t.sink == e.first; })) see(*e.second, 0, e.second->count());
  const auto room = [&](double z) { double m = INF; for (const V2& e : stand) m = min(m, hypot(e[0], e[1] - z)); return m - want * 0.08; };
  const auto down = [&](double x, double z) -> Opt<double> {
    double y = a.at.y + want * 0.9;
    for (int k = 0; k < 60 && y > a.at.y - want * 1.6; k++) { const double d = flesh.at(x, y, z); if (d < 0.0012) return y; y -= max(0.0015, d * 0.9); }
    return {};
  };
  // (and no further ahead than over the brows)
  const Str eye = skel.roles.eye.empty() ? "" : "Left" + skel.roles.eye;
  const Vec3* e = !eye.empty() && skel.has(eye) ? &skel.where(eye) : nullptr;
  const double least = want * 0.66;
  const auto brow = [&](double z, double top) { return e && abs(e->x - a.at.x) < want * 1.5 && e->y < a.at.y + want * 0.3 && e->y > top - want * 1.1 ? max(0, z + least * 0.9 - (e->z + (abs(e->x - a.at.x) > want * 0.75 ? want * 0.3 : 0))) : 0; };
  double best = a.at.z, value = -INF;
  for (int i = -8; i <= 14; i++) {
    const double z = a.at.z + i * want * 0.1;
    const Opt<double> top = down(a.at.x, z);
    if (!top || *top < a.at.y - want * 0.75) continue;
    const double v = min(want, room(z)) - abs(z - a.at.z) * (z < a.at.z ? 0.5 : 0.2) - (a.at.y - *top) * 0.3 - brow(z, *top) * 3;
    if (v > value + 1e-6) value = v, best = z;
  }
  const double r = clamp(room(best), least, want), mid = orElse(down(a.at.x, best), a.at.y);
  List<V2> rim, on;
  for (int i = 0; i < 16; i++) { const double t = (i / 16.0) * TAU, z = r * cos(t); if (const Opt<double> y = down(a.at.x + r * sin(t), best + z)) rim.push_back({z, *y}); }
  // (what stands up out of the skull, or falls away from it, does not tip the hat)
  Doubles ys = mapped(rim, [](const V2& p) { return p[1]; });
  std::stable_sort(ys.begin(), ys.end());
  const double some = ys.empty() ? mid : ys[ys.size() >> 1];
  for (const V2& p : rim) if (abs(p[1] - some) < r * 0.8) on.push_back(p);
  double mz = 0, my = 0, var2 = 0, both = 0;
  const double many = on.empty() ? 1 : static_cast<double>(on.size());
  for (const V2& p : on) mz += p[0], my += p[1];
  mz /= many, my /= many;
  for (const V2& p : on) var2 += pow(p[0] - mz, 2), both += (p[0] - mz) * (p[1] - my);
  const double slope = clamp(both / either(var2, 1), -0.35, 0.18);
  Doubles fall = mapped(on, [&](const V2& p) { return p[1] - p[0] * slope; });
  std::stable_sort(fall.begin(), fall.end());
  const double base = min(mid - r * 0.06, max(mid - r * 0.8, fall.empty() ? mid : fall[static_cast<size_t>(floor(fall.size() * 0.2))]));
  const Vec3 up = Vec3(0, 1, -slope).normalize(), at(a.at.x, base, best), ahead = Vec3(0, slope, 1).normalize();
  Crown crown;
  static_cast<Anchor&>(crown) = Anchor{a.bone, at, up, ahead, r};
  crown.dome = max(0, mid - base) * up.y;
  crown.m.makeBasis(Vec3().crossVectors(up, ahead), up, ahead).setPosition(at);
  return *(skull = crown);
}
void Kit::cap(const Pt& where, double wide, const Pt& way) {
  const Vec3 at = where ? Vec3(where) : crown().at;
  const double r = wide == wide ? wide : crown().r;
  const Vec3 up = way ? Vec3(way) : crown().up;
  if (!fur) return;
  const Vec3 x = Vec3(0, 0, 1).addScaledVector(up, -up.z).normalize(), z = Vec3().crossVectors(x, up);
  const double step = max(0.012, r * 0.22);
  List<Vec3> pts;
  for (double u = -r; u <= r; u += step) for (double v = -r; v <= r; v += step) if (u * u + v * v <= r * r * 1.02) pts.push_back(flesh.onto(at.clone().addScaledVector(x, u).addScaledVector(z, v).addScaledVector(up, r * 0.5), true).p);
  press(pts, step * 1.3);
}
Kit::TailAt Kit::tail(double f) {
  const List<Str>& tail = skel.roles.tail;
  const auto wide = [&](const Vec3& p, const Vec3& d, const Forms& of) { Doubles q = mapped(ring(p, d, 8, 0, true, {.of = of}), [&](const RingPoint& e) { return e.p.distanceTo(p); }); std::stable_sort(q.begin(), q.end()); return (q[3] + q[4]) / 2; };
  const auto way = [](const Curve& c, double v) { return (c(min(1, v + 0.04)) - c(max(0, v - 0.04))).normalize(); };
  if (tail.empty()) throw Refused("this animal has no tail");
  const auto isTail = [](const Tag& t) { return t.on == "tail"; };
  if (!ends) {
    List<Vec3> js = mapped(tail, [&](const Str& b) { return skel.where(b); });
    const size_t n = js.size();
    const Forms own = only(tail);
    const bool apart = !own.empty() || std::any_of(tags.begin(), tags.end(), isTail);
    const Forms of = apart ? own : flesh.forms;
    Forms rest;
    if (apart) for (Prim* q : flesh.forms) if (!own.includes(*q)) rest.push_back(q);
    const Vec3 last = js[n - 1], on1 = last - (n > 1 ? js[n - 2] : skel.at[max(0, skel.parent[skel.index[tail[0]]])]);
    Vec3 on = last + on1;
    // (its last bone goes on to where the flesh ends; a tail without flesh of its own is where the body tapers off)
    for (double t = 1; t > 0.1 && flesh.at(on, of) > 0; t -= 0.15) on = last.clone().addScaledVector(on1, t);
    js.push_back(on);
    const Curve c = curve(js);
    double clear = 0;
    if (!rest.empty()) for (; clear < 0.6; clear += 0.03) { const Vec3 p = c(clear); const double d = flesh.at(p, rest); if (d > 0.9 * wide(p, way(c, clear), of) + 0.004) break; }
    ends = Ends{c, of, clear};
  }
  const Curve& c = ends->c;
  const Forms& of = ends->of;
  const double v = lerp(ends->clear, 1, f);
  const Vec3 p = c(v), d = way(c, v);
  const Skin skin = flesh.weigh(p.x, p.y, p.z, of).skin;
  Str bone = tail[0];
  for (const Str& b : tail) if (skin[skel.index[b]] > skin[skel.index[bone]]) bone = b;
  // (a tail that is a mesh is measured on that)
  List<Vec3> near;
  for (const Tag& t : tags) if (isTail(t)) if (const Sink* s = drawn(t.sink)) for (int i = t.from; i < t.to; i++) { const Vec3 q = Vec3().fromArray(s->pos, i * 3).sub(p); if (abs(q.dot(d)) < 0.012 && q.length() < 0.12) near.push_back(q + p); }
  if (near.size() > 5) {
    Vec3 m;
    for (const Vec3& e : near) m.addScaledVector(e, 1.0 / near.size());
    Doubles far = mapped(near, [&](const Vec3& e) { return e.distanceTo(m); });
    std::stable_sort(far.begin(), far.end());
    const double r = far[static_cast<size_t>(floor(far.size() * 0.6))];
    return {.p = m, .d = d, .r = r, .of = of, .tube = r, .bone = bone, .skin = on(bone)};
  }
  return {.p = p, .d = d, .r = wide(p, d, of), .of = of, .bone = bone, .skin = skin};
}
Mat4 Kit::stand(std::string_view name, const StandOptions& o) const {
  const Anchor& a = need(name);
  const Vec3 &y = a.up, &z = a.ahead, x = Vec3().crossVectors(y, z);
  Mat4 m;
  m.makeBasis(x, y, z).setPosition(a.at.clone().addScaledVector(y, o.up).addScaledVector(z, o.ahead).addScaledVector(x, o.left));
  if (o.tilt) m.multiply(Mat4().makeRotationX(o.tilt * DEG));
  if (o.scale) m.scale({o.scale, o.scale, o.scale});
  return m;
}
const Anchor& Kit::need(std::string_view name) const {
  if (const Anchor* a = anchors.find(name)) return *a;
  throw Refused("this animal has no place called " + Str(name));
}

}  // namespace fx::animals
