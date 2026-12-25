#include "dinosaurs.h"

#include "../core/math.h"

namespace fx::animals::dinosaurs {

namespace {

Quat about(const Vec3& axis, double degrees) { return Quat().setFromAxisAngle(axis, degrees * D); }

/** What stands on the body and does not bend as a lock of hair does: horns, plates, bosses, as the animal itself was drawn. */
struct Hard { Str sink; int from = 0, to = 0; Vec3 p; bool tall = false; };
struct Hards { List<Hard> all; };
struct Horns { List<HornLine> all; };
template <class F> void hard(Kit& k, std::string_view sink, const Vec3& p, F draw, bool tall = false) {
  const int from = k.sink(sink).count();
  draw();
  // (what is worn has its own meshes, and nothing of it gives way)
  if (!k.fur) k.kept.get<Hards>([] { return Hards(); }).all.push_back({Str(sink), from, k.sink(sink).count(), p, tall});
}
Skin toSkin(const SkinAt& s, const Vec3& p) { return s(p); }

}  // namespace

// ---- where things are in a pose -----------------------------------------------------------------------------------------------------------------
double legOf(const Skel& s) {
  struct Length { double l; };
  return s.kept.get<Length>([&] {
    double all = 0;
    for (const LegDef& g : s.legs) all = all + s.where(g.bones[0]).y - s.where(g.toe).y;
    return Length{all / double(s.legs.size())};
  }).l;
}
BoneAt bone(const APose& p, std::string_view name) {
  const Skel& s = p.skel;
  const double L = legOf(s);
  List<int> line;
  for (int i = s.index[name]; i >= 0; i = s.parent[i]) line.insert(line.begin(), i);
  Quat q = about(Y, p.left).multiply(about(X, -p.up)).multiply(about(Z, p.roll));
  Vec3 at = s.at[line[0]].clone().add(Vec3(p.x * L, p.y * L, p.z * L));
  if (const Quat* t = p.turns.get(s.names[line[0]])) q.multiply(*t);
  for (size_t k = 1; k < line.size(); k++) {
    at.add(s.at[line[k]].clone().sub(s.at[line[k - 1]]).applyQuaternion(q));
    if (const Quat* t = p.turns.get(s.names[line[k]])) q.multiply(*t);
  }
  return {at, q};
}
Vec3 point(const APose& p, std::string_view name, const Pt& at) {
  const BoneAt b = bone(p, name);
  return v3(at).sub(p.skel.where(name)).applyQuaternion(b.q).add(b.p);
}
void tilt(APose& p, double deg, std::string_view about) {
  if (!deg) return;
  const Vec3 a = bone(p, about).p;
  const double L = legOf(p.skel);
  p.up += deg;
  const Vec3 b = bone(p, about).p;
  p.y += (a.y - b.y) / L;
  p.z += (a.z - b.z) / L;
}
void drape(APose& p, double k, double under, const Fn<double(double f)>& r) {
  if (k <= 0) return;
  const List<Str>& n = p.skel.roles.tail;
  for (size_t i = 0; i + 1 < n.size(); i++) {
    const Vec3 a = bone(p, n[i]).p, e = bone(p, n[i + 1]).p;
    const double len = a.distanceTo(e), to = asin(clamp((r(double(i + 1) / double(n.size())) + under - a.y) / len, -0.7, 0.7)), is = asin(clamp((e.y - a.y) / len, -1, 1));
    p.turn(n[i], clamp((to - is) / D, -17, 12) * k);
  }
}
void swivel(APose& p, double deg, std::string_view about) {
  if (!deg) return;
  const Vec3 a = bone(p, about).p;
  const double L = legOf(p.skel);
  p.left += deg;
  const Vec3 b = bone(p, about).p;
  p.x += (a.x - b.x) / L;
  p.z += (a.z - b.z) / L;
}
void put(APose& p, std::string_view id, const Vec3& at, double k) {
  for (const LegDef& l : p.skel.legs) {
    if (l.id != id) continue;
    const Vec3& r = p.skel.where(l.toe);
    const double L = legOf(p.skel);
    LegPose& g = p.legs[id];
    g.ahead = lerp(g.ahead, (at.z - r.z) / L, k);
    g.up = lerp(g.up, (at.y - r.y) / L, k);
    g.out = lerp(g.out, ((at.x - r.x) * l.side) / L, k);
    return;
  }
}
void settle(APose& p, double k, const Named<V3>& pts, double over) {
  double low = INF;
  for (const auto& [b, at] : pts) low = min(low, point(p, b, at).y);
  const double L = legOf(p.skel);
  p.y += ((over * L - low) / L) * k;
}
const Neck& neckOf(const Skel& s) {
  return s.kept.get<Neck>([&] {
    Neck r;
    const List<Str> names = listOf<Str>(s.roles.neck, "Head");
    for (size_t i = 1; i < names.size(); i++) {
      const Vec3 v = s.where(names[i]).clone().sub(s.where(names[i - 1]));
      r.up.push_back(atan2(v.y, v.z) / D);
      r.long_.push_back(v.length());
    }
    return r;
  });
}
void lay(APose& p, double k, const Fn<V2(double f, int i)>& to, const Turn& head, bool own) {
  if (k <= 0) return;
  const List<Str>& neck = p.skel.roles.neck;
  const Doubles& rest = neckOf(p.skel).up;
  const int n = int(neck.size());
  Quat was = own ? Quat() : bone(p, p.skel.roles.front.back()).q;
  const auto facing = [](double up, double left, double tilted) { return Quat(about(Y, left).multiply(about(X, -up)).multiply(about(Z, -tilted))); };
  const auto turn = [&](const Str& b, const Quat& want) {
    const Quat* had = p.turns.get(b);
    Quat q = had ? *had : Quat();
    p.turns.set(b, q.slerp(was.clone().invert().multiply(want), clamp(k, 0, 1)));
    was = want;
  };
  for (int i = 0; i < n; i++) {
    const V2 way = to(n > 1 ? double(i) / (n - 1) : 0, i);
    turn(neck[i], facing(way[0] - rest[i], way[1], 0));
  }
  turn(p.skel.roles.head, facing(head.up, head.left, head.tilt));
}
double seek(APose& p, double k, double y, const Fn<void(double v)>& way) {
  if (k <= 0) return 0;
  const Skel& s = p.skel;
  const double L = legOf(s);
  const Mouth* mouth = s.kept.find<Mouth>();
  const Vec3 m = mouth ? mouth->at : s.where("Head");
  const ByBone<Quat> turns = p.turns;
  const double x0 = p.x, y0 = p.y, z0 = p.z, up = p.up, left = p.left, roll = p.roll;
  const auto pose = [&](double v) {
    p.turns = turns;
    p.x = x0, p.y = y0, p.z = z0, p.up = up, p.left = left, p.roll = roll;
    way(v);
    return point(p, "Head", m).y / L;
  };
  double hit = 1, last = 0;
  for (int i = 1; i <= 10; i++) {
    const double v = i / 10.0;
    if (pose(v) <= y) {
      double a = last, b = v;
      for (int n = 0; n < 7; n++) { const double c = (a + b) / 2; if (pose(c) > y) a = c; else b = c; }
      hit = (a + b) / 2;
      break;
    }
    last = v;
  }
  pose(hit * clamp(k, 0, 1));
  return hit;
}
void sway(APose& p, double up, double left, double at, double turns) {
  const List<Str>& n = p.skel.roles.neck;
  const double m = double(n.size());
  for (size_t i = 0; i < n.size(); i++) { const double w = wave(at - (turns * i) / m); p.turn(n[i], (-up * w) / m * 1.4, (left * w) / m * 1.4); }
}
void lash(APose& p, const Fn<double(double f)>& turn, const Fn<double(double f)>& up) {
  const List<Str>& n = p.skel.roles.tail;
  const double m = double(n.size());
  for (size_t i = 0; i < n.size(); i++) p.turn(n[i], up ? up(i / (m - 1)) : 0, -turn(i / (m - 1)));
}
void roll(APose& p, double toe, std::string_view which) {
  const double L = legOf(p.skel);
  for (const LegDef& l : p.skel.legs) {
    LegPose& g = p.legs[l.id];
    if ((which == "hind" && l.kind != "hind") || g.free >= 1 || g.lay > 0.5) continue;
    const double a = g.tip * D;
    g.up += (sin(abs(a)) * toe * g.flat) / L;
    g.ahead += ((1 - cos(a)) * toe * g.flat) / L;
  }
}
double rise(const ClipContext& a, double seconds) {
  const double t = seconds * clamp(pow(a.leg / 0.5, 0.25), 0.55, 1.5), tempo = orElse(a.manner.tempo, 1.0);
  return (9.81 * t / tempo * t / tempo) / (8 * a.leg);
}

// ---- the middle line, for paint and for what lies along it ---------------------------------------------------------------------------------------
namespace {
/** From the end of the tail to the head, joint by joint. */
List<Str> joints(const Skel& s) {
  const Roles& r = s.roles;
  return listOf<Str>(List<Str>(r.tail.rbegin(), r.tail.rend()), List<Str>(r.back.rbegin(), r.back.rend()), s.names[0], r.front, r.neck, r.head);
}
}  // namespace

Line::Line(const Skel& s, const Fn<double(const Str& name)>& down) {
  List<Str> names = joints(s);
  List<V2> pts = mapped(names, [&](const Str& n) { const V3 j = s.j(n); return V2{j[1] - (down ? down(n) : 0), j[2]}; });
  const V2 first = pts[0], next = pts[1];
  pts.insert(pts.begin(), V2{2 * first[0] - next[0], 2 * first[1] - next[1]});
  names.insert(names.begin(), "end");
  Doubles len{0};
  for (size_t i = 1; i < pts.size(); i++) len.push_back(len[i - 1] + hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const double root = len[std::find(names.begin(), names.end(), s.names[0]) - names.begin()];
  n = int(pts.size()) - 1;
  for (int i = 0; i < n; i++) {
    const double l = either(len[i + 1] - len[i], 1e-6);
    for (double v : {pts[i][0], pts[i][1], (pts[i + 1][0] - pts[i][0]) / l, (pts[i + 1][1] - pts[i][1]) / l, l, len[i] - root}) d.push_back(v);
  }
  for (size_t i = 0; i < names.size(); i++) at[names[i]] = len[i] - root;
  from = -root;
  to = len.back() - root;
}
double Line::behind(double z) const {
  int i = 0;
  while (i < n - 1 && z > d[(i + 1) * 6 + 1]) i++;
  return d[i * 6 + 5] + (z - d[i * 6 + 1]) / max(0.2, d[i * 6 + 3]);
}
Along Line::on(double x, double y, double z) const {
  Along out;
  double best = INF;
  for (int i = 0; i < n; i++) {
    const double *o = &d[i * 6], qy = y - o[0], qz = z - o[1], l = o[4];
    double t = qy * o[2] + qz * o[3];
    t = t < 0 ? (i ? 0 : t) : t > l ? (i == n - 1 ? t : l) : t;
    const double ey = qy - o[2] * t, ez = qz - o[3] * t, e = ey * ey + ez * ez;
    if (e < best) best = e, out.s = o[5] + t, out.over = ey * o[3] - ez * o[2];
  }
  out.round = atan2(out.over, abs(x)) / D;
  out.far = sqrt(x * x + out.over * out.over);
  return out;
}

// ---- the hide ------------------------------------------------------------------------------------------------------------------------------------
namespace {
double wob(double s, double r, double side, double size, double seed) { return noise(s, r * 0.0022, side * 3, size, seed) - 0.5; }
}  // namespace

const Rec<Field>& FIELDS() {
  static const Rec<Field> all{
      {"plain", [] { return -1.0; }},
      // broad bars that come down from the back and run to a point
      {"banded", [](double s, double r, double side, double seed) {
         const double gap = s < -0.2 ? 0.125 : 0.15, u = s / gap + 0.9 * wob(s, r, side, 0.16, seed) + 0.0012 * (90 - r);
         return lerp(0.06, 0.62, smoothstep(-32, 74, r)) - 1 + tri(u) - (r < -34 ? 0.4 : 0);
       }},
      // pairs of narrow ones
      {"barred", [](double s, double r, double side, double seed) {
         const double u = s / 0.17 + 0.5 * wob(s, r, side, 0.16, seed) - 0.0016 * (90 - r), f = fr(u), k = smoothstep(-40, 60, r);
         return max(0.17 * k - abs(f - 0.36), 0.09 * k - abs(f - 0.68)) * 3 - (r < -30 ? 0.4 : 0);
       }},
      // a row of dark saddles over the back, and a spot under every gap
      {"saddled", [](double s, double r, double side, double seed) {
         const double gap = 0.19, u = s / gap, i = floor(u), f = u - i - 0.5, deep = 58 + 26 * hash(i * 1.7 + seed), w = 0.8 * wob(s, r, side, 0.08, seed), v = floor(u + 0.5), g = u + 0.5 - v - 0.5;
         return max(1 - hypot(f / 0.4, (90 - r) / deep) + w * 0.5, 0.5 - 0.5 * hypot(g / 0.2, (r - (4 + 14 * hash(v + seed + side))) / 15) + w * 0.3);
       }},
      // one colour above and one below, the border in long teeth
      {"toothed", [](double s, double r, double side, double seed) {
         const double u = s / 0.115 + 0.4 * wob(s, r, side, 0.2, seed), i = floor(u);
         return (r - (46 - (34 + 26 * hash(i * 2.3 + seed + side)) * pow(tri(u), 1.1))) / 40;
       }},
      // round spots in rows
      {"spotted", [](double s, double r, double side, double seed) {
         constexpr double rows[] = {74, 40, 10, -16}, sizes[] = {0.36, 0.34, 0.27, 0.19};
         double m = -1;
         for (int k = 0; k < 4; k++) {
           const double gap = 0.105, u = s / gap + 0.5 * (k % 2) + 0.18 * hash(k + seed), i = floor(u), f = u - i - 0.5, at = rows[k] + 9 * (hash(i * 3.1 + k + side * 7 + seed) - 0.5), big = sizes[k] * (0.75 + 0.5 * hash(i * 1.3 + k * 5 + side));
           m = max(m, 1 - hypot(f / big, (r - at) / (big * 52)));
         }
         return m;
       }},
  };
  return all;
}
const Field& fieldOf(std::string_view pattern) {
  const Field* f = FIELDS().find(pattern);
  return f ? *f : FIELDS()["plain"];
}
Scale hide(Spot& p, const Rec<RGB>& c, const Line& L, const Traits& t, const HideLook& o, const Field& field, bool legs) {
  const Cell q = cells(p.x, p.y, p.z, o.size, 3, 0.72);
  const double id = q.id, gap = q.d2 - q.d, x = p.x + q.x * o.size, y = p.y + q.y * o.size, z = p.z + q.z * o.size;
  const Along a = L.on(x, y, z);
  const double r = a.round + 7 * (id - 0.5), side = p.x < 0 ? -1 : 1, s = a.s;
  const Scale scale{id, gap, s, a.round, x, y, z};
  const double lo = legs ? -edge(-p.side * p.nx, 0.35, 0.2) : 0;
  p.set(c["coat"]);
  if (legs) p.mix(c["light"], -0.8 * lo);
  else p.mix(c["back"], edge(r, o.back, 3)).mix(c["light"], edge(-r, -o.light, 3)).mix(c["belly"], edge(-r, -o.belly, 3));
  const double f = legs ? -1 : (field ? field : fieldOf(t.pattern))(s, r, side, t.seed);
  if (f > -0.16 && (legs || r > o.belly - 6)) p.mix(f > 0 ? c["mark"] : c["rim"]);
  if (!legs && a.round < o.belly - 8) {
    // tiles under the belly, right across it
    const double v = a.s, g = o.tile, l = 1 - edge(min(fr(v / g), 1 - fr(v / g)) * 2, 0.16, 0.12);
    p.set(c["belly"]).tone(0.95 + 0.08 * hash(floor(v / g))).mix(c["ink"], 0.5 * l * o.ink);
    return scale;
  }
  const double much = o.ink * lerp(0.16, 0.62, edge(noise(p.x + 3, p.y, p.z, 0.11, 21), 0.47, 0.16));
  p.tone(0.93 + 0.13 * id).mix(c["ink"], much * (1 - edge(gap, 0.1, 0.09))).mix({1, 0.98, 0.9}, 0.14 * edge(gap, 0.42, 0.1) * edge(id, 0.55, 0.1));
  return scale;
}
void legBars(Spot& p, const Scale& scale, const Rec<RGB>& c, const Traits& t, double gap, double from, double to) {
  if (t.pattern == "plain" || t.pattern == "toothed") return;
  const double v = scale.y / gap + 0.5 * noise(scale.x, scale.y, scale.z, 0.09, t.seed), out = edge(p.side * p.nx, -0.1, 0.2), f = (t.pattern == "spotted" ? 0.5 - 0.6 * hash(floor(v * 2) + floor(scale.z / 0.05)) : 0.42) - 1 + tri(v);
  if (scale.y > from && scale.y < to && f > -0.12) p.mix(f > 0 ? c["mark"] : c["rim"], out * (f > 0 ? 0.95 : 0.9));
}
void shingles(Spot& p, const Rec<RGB>& c, double v, double gap, double much) {
  const double f = fr(v / gap);
  p.mix(c["light"], 0.35 * much * edge(f, 0.3, 0.2) * (1 - edge(f, 0.8, 0.1))).mix(c["ink"], 0.62 * much * (1 - edge(min(f, 1 - f) * 2, 0.2, 0.14)));
}

// ---- skulls ----------------------------------------------------------------------------------------------------------------------------------------
Prof wide(const List<Prof>& q, double z) {
  size_t i = 0;
  while (i + 2 < q.size() && z > q[i + 1].z) i++;
  const Prof &a = q[i], &b = q[i + 1];
  const double u = clamp((z - a.z) / (b.z - a.z), 0, 1);
  return {z, lerp(a.y, b.y, u), lerp(a.w, b.w, u), lerp(a.up, b.up, u), lerp(a.dn, b.dn, u)};
}
Place headFrame(const V3& at, double size, double nod) {
  const double s = sin(nod * D), c = cos(nod * D);
  return [=](double x, double y, double z) { return V3{at[0] + x * size, at[1] + (y * c - z * s) * size, at[2] + (y * s + z * c) * size}; };
}
Place jawFrame(const Place& h, const V2& hinge, double open) {
  const double c = cos(open * D), s = sin(open * D);
  return [=](double x, double y, double z) { const double dy = y - hinge[0], dz = z - hinge[1]; return h(x, hinge[0] + dy * c - dz * s, hinge[1] + dz * c + dy * s); };
}
void teeth(Kit& k, const Place& h, const List<Prof>& q, std::string_view bone, double a, double b, int n, const Fn<double(double f)>& size, const TeethOptions& o) {
  const double down = bone == "Head" ? -1 : 1;
  const Skin skin = k.on(bone);
  for (int i = 0; i < n; i++) {
    const double f = n > 1 ? double(i) / (n - 1) : 0.5, z = lerp(a, b, f);
    const Prof w = wide(q, z);
    const double l = size(f), y = down < 0 ? w.y - w.dn * 0.78 : w.y + w.up * 0.72, x = w.w * o.inn;
    if (l <= 0) continue;
    k.sides([&](int s) { k.spike("tooth", {h(x * s, y, z), h((x + 0.1 * l) * s, y + down * l * 0.55, z + 0.02 * l), h(x * s, y + down * l, z + o.lean * l)}, l * o.thick * hsOf(h), skin, {.cols = 6, .flat = 0.7, .steps = 4}); });
  }
}
double hsOf(const Place& h) { return h(1, 0, 0)[0] - h(0, 0, 0)[0]; }

// ---- the head, by its outline -------------------------------------------------------------------------------------------------------------------------
void skullFlesh(Kit& k, const Head& b, double sag) {
  Flesh& f = k.flesh;
  const Place &H = b.H, &J = b.J;
  const double hs = b.hs;
  const Skull& q = b.skull;
  const auto keysOf = [&](const Place& at, const List<Prof>& line) { return mapped(line, [&](const Prof& o) { return TubeKey{at(0, o.y, o.z), {o.w * hs, o.up * hs, o.dn * hs}}; }); };
  f.tube({.part = "head", .bones = {"Head"}, .keys = keysOf(H, q.top), .k = 0.014 * hs, .e = 2.35});
  f.tube({.part = "jaw", .bones = {"Jaw"}, .keys = keysOf(J, q.low), .k = 0.012 * hs, .e = 2.3});
  const double ex = q.eye[0], ey = q.eye[1], ez = q.eye[2], zt = q.top.back().z;
  const auto at = [&](double z) { return wide(q.top, z); };
  f.both([&] {
    // the brow over the eye, the bone under it, the muscle that shuts the jaw, the ridge along the snout
    if (q.brow > 0.3) f.tube({.part = "brow", .bones = {"Head"}, .keys = {{H(ex * 0.98, ey + 0.021, ez - 0.036), {0.012 * hs * q.brow, 0.011 * hs * q.brow}}, {H(ex * 1.05, ey + 0.0245, ez + 0.0), {0.0155 * hs * q.brow, 0.0125 * hs * q.brow}}, {H(ex * 0.88, ey + 0.017, ez + 0.036), {0.011 * hs * q.brow, 0.0095 * hs * q.brow}}}, .k = 0.011 * hs});
    f.ball({.part = "cheek", .bone = "Head", .at = H(ex * 0.95, ey - 0.042 * q.top[1].dn / 0.05, ez - 0.012), .r = {0.017 * hs * q.cheek, 0.013 * hs, 0.04 * hs}, .k = 0.014 * hs});
    f.ball({.part = "cheek", .bone = "Head", .at = H(at(0.02).w * 0.78, -0.018, 0.012), .r = {0.024 * hs * q.cheek, 0.042 * hs * q.top[1].dn / 0.05, 0.036 * hs}, .k = 0.02 * hs});
    f.ball({.part = "cheek", .bone = "Jaw", .at = J(q.low[0].w * 0.82, q.low[0].y + 0.004, 0.035), .r = {0.017 * hs * q.cheek, 0.024 * hs, 0.036 * hs}, .k = 0.016 * hs});
    f.dig({.cut = "socket", .at = H(ex + 0.004, ey, ez + 0.001), .r = q.eyeR * 1.02 * hs, .k = 0.007 * hs});
    const V3& n = q.nostril;
    const Prof m = at(n[2]);
    f.ball({.part = "head", .bone = "Head", .at = H(n[0] * 0.82, n[1] - 0.002, n[2] - 0.006), .r = {q.nr * 1.6 * hs, q.nr * 1.7 * hs, q.nr * 2.2 * hs}, .k = 0.009 * hs});
    f.dig({.cut = "nostril", .at = H(n[0] + 0.012 * (m.w / 0.036), n[1] + 0.003, n[2] + 0.003), .r = {q.nr * 0.95 * hs, q.nr * 0.8 * hs, q.nr * 1.35 * hs}, .k = 0.004 * hs, .turn = {-24, 24, 0}});
    // the hollow in the cheek before the eye, and the fold behind the mouth
    f.crease({H(at(ez + 0.045).w * 1.0, ey - 0.004, ez + 0.036), H(at(ez + 0.06).w * 1.02, ey - 0.018, ez + 0.058), H(at(ez + 0.085).w * 1.02, ey - 0.014, ez + 0.085)}, 0.0105 * hs, 0.0062 * hs * (q.brow > 0.4 ? 1 : 0.4));
    f.crease({H(at(0.0).w * 1.05, 0.03, -0.02), H(at(0.0).w * 1.1, -0.02, -0.022), H(at(0.0).w * 0.95, -0.07, -0.005)}, 0.011 * hs, 0.0042 * hs);
  });
  const auto between = [](const Prof& a, const Prof& l) { return (a.y - a.dn + l.y + l.up) / 2; };
  const double cy0 = between(wide(q.top, q.corner), wide(q.low, q.corner)), ty = between(at(zt), q.low.back());
  const V3 co = H(0, cy0, q.corner), tp = H(0, ty, zt + 0.035);
  const double half = tan((OPEN / 2) * D) * hypot(tp[1] - co[1], tp[2] - co[2]);
  f.mouth({.corner = co, .tip = {0, tp[1] - half, tp[2]}, .open = OPEN, .gap = 0.0082 * hs, .sag = sag * hs, .k = 0.003 * hs});
}
void chin(APose& p, const Head& b, Opt<double> over_) {
  if (p.through) return;
  const double over = over_ ? *over_ : p.lie > 0.5 ? 0.1 : 0.012;
  const Skel& s = p.skel;
  const Skull& q = b.skull;
  const Vec3& hd = s.where(s.roles.head);
  const V3 h = b.H(0, q.hinge[0], q.hinge[1]);
  const double L = legOf(s), a = (p.gape - OPEN) * D, c = cos(a), n = sin(a);
  const Prof& end = q.top.back();
  List<V2> pts;
  for (size_t i = 1; i < q.low.size(); i++) {
    const Prof& o = q.low[i];
    const V3 j = b.J(0, o.y - o.dn, o.z);
    const double y = j[1] - h[1], z = j[2] - h[2];
    pts.push_back({h[1] + y * c - z * n - hd.y, h[2] + z * c + y * n - hd.z});
  }
  const V3 tip = b.H(0, end.y - end.dn, end.z);
  pts.push_back({tip[1] - hd.y, tip[2] - hd.z});
  if (p.muzzle) {
    const double t = p.muzzle.pitch * D;
    const auto f = [&](double y, double z) { return y * cos(t) + z * sin(t); };
    const V3 m = b.H(0, end.y, end.z + 0.6 * end.w);
    double low = INF;
    for (const V2& e : pts) low = min(low, f(e[0], e[1]));
    p.muzzle.y = max(p.muzzle.y, (f(m[1] - hd.y, m[2] - hd.z) - low + over) / L);
    return;
  }
  if (p.lie > 0.5 || abs(p.roll) > 40 || abs(p.up) > 60) return;
  for (int i = 0; i < 6; i++) {
    const BoneAt w = bone(p, s.roles.head);
    double low = INF, far = 0.1;
    for (const V2& e : pts) {
      const Vec3 v = Vec3(0, e[0], e[1]).applyQuaternion(w.q);
      if (w.p.y + v.y < low) low = w.p.y + v.y, far = hypot(v.x, v.z);
    }
    if (low >= over - 0.001) return;
    const double up = min(14, ((over - low) / max(far, 0.08) / D) * 0.8);
    p.head({.up = up}).neck({.up = up * 0.25});
  }
}
OwnClips after(const Named<AnimalClip>& set, const Fn<void(APose& p)>& then) {
  OwnClips out;
  for (const auto& [n, c] : set) out[n] = c.with({.fn = [fn = c.fn, then](APose& p, double t, double u, const ClipContext& a) { fn(p, t, u, a); then(p); }});
  return out;
}
void skullParts(Kit& k, const Head& b, const SkullLook& o) {
  const Place &H = b.H, &J = b.J;
  const double hs = b.hs;
  const Skull& q = b.skull;
  k.eye({.at = H(q.eye), .r = q.eyeR * hs, .dir = q.look, .iris = 0.84, .pupil = o.round ? 0.56 : 0.6, .shape = o.bar ? "bar" : o.round ? "round" : "slit", .lid = o.lid + 12 * q.brow, .slant = 16 * q.brow - 4, .rim = 0.2});
  if (q.teeth.n) {
    const double a0 = q.teeth.from, a1 = q.teeth.to, l = q.teeth.len, T = o.teeth;
    const int n = q.teeth.n;
    teeth(k, H, q.top, "Head", a0, a1, n, [&](double f) { return l * T * (0.62 + 0.5 * sin(PI * pow(f, 0.8)) - 0.12 * f) * (0.86 + 0.28 * hash(fx::round(f * 40))); });
    if (o.low) teeth(k, J, q.low, "Jaw", a0 + 0.012, a1 - 0.014, n - 1, [&](double f) { return 0.74 * l * T * (0.7 + 0.4 * f) * (0.86 + 0.28 * hash(fx::round(f * 40) + 9)); }, {.lean = -0.15});
    for (bool top : {true, false}) {
      // and four across the front
      const Prof& e = (top ? q.top : q.low).back();
      const Place& h = top ? H : J;
      const double y = top ? -1 : 1, len = q.teeth.len * o.teeth * 0.5, y0 = top ? e.y - e.dn * 0.7 : e.y + e.up * 0.7;
      if (len > 0) for (double x : {-0.6, -0.2, 0.2, 0.6}) {
        // (as far ahead as there is lip to stand in)
        double z = e.z + e.w * 0.5 * (1 - 0.5 * x * x);
        while (z > e.z - 0.02 && k.flesh.at(v3(h(x * e.w, y0, z))) > -0.0012 * hs) z -= 0.001;
        k.spike("tooth", {h(x * e.w, y0, z), h(x * e.w * 1.04, y0 + y * len, z + e.w * 0.02)}, len * 0.3 * hs, k.on(top ? "Head" : "Jaw"), {.cols = 6, .steps = 3});
      }
    }
  }
  const double m = q.low.back().z, tw = wide(q.low, m * 0.7).w * 0.62 * hs;
  const auto lies = [&](double z, double up) { const Prof w = wide(q.low, z); return w.y + up * w.up; };
  k.cord("tongue", {J(0, lies(0.05, 0.4), 0.045), J(0, lies(m * 0.5, 0.62), m * 0.5), J(0, lies(m * 0.85, 0.72), m * 0.86)}, Girth(0.0055 * hs, tw), SkinAt(k.chain({"Tongue", "Tongue2"})), {.cols = 8});
}
void face(Spot& p, const Rec<RGB>& c, const Head& b, const FaceLook& look) {
  const V3 h = b.H(0, 0, 0);
  const Skull& q = b.skull;
  const double s = sin(NOD * D), k = cos(NOD * D), dy = (p.y - h[1]) / b.hs, dz = (p.z - h[2]) / b.hs, y = dy * k + dz * s, z = dz * k - dy * s, x = abs(p.x) / b.hs;
  const double ex = q.eye[0], ey = q.eye[1], ez = q.eye[2], zt = q.top.back().z;
  const bool jaw = p.part == "jaw" || (p.part == "cheek" && y < q.hinge[0] - 0.012);
  if (p.cut == "mouth") {
    const Prof o = wide(q.top, clamp(z, 0, zt));
    const double deep = min(o.w - x, zt - z);
    p.set(c["mouth"]).mix(c["throat"], smoothstep(q.corner + 0.07, q.corner + 0.01, z)).mix(c["light"], 0.35 * (1 - edge(deep, 0.009, 0.004)));
    return;
  }
  const Cell o = cells(p.x, p.y, p.z, look.size ? *look.size : 0.0175 * lerp(1, b.hs, 0.7), 8, 0.7);
  const double gap = o.d2 - o.d, id = o.id, up = smoothstep(0.15, 0.6, p.ny);
  p.set(c["coat"]).mix(c["back"], up * edge(y + 0.02 * (id - 0.5), ey * 0.6, 0.01));
  if (jaw) p.set(c["light"]).mix(c["belly"], edge(-p.ny, 0.3 + 0.3 * (id - 0.5), 0.1));
  else p.mix(c["light"], edge(-(y - q.top[1].y), 0.018 + 0.012 * (id - 0.5), 0.006) * (p.ny < 0.5 ? 1 : 0));
  // a band from the nostril through the eye to the neck
  if (look.band && !jaw) {
    const double l = z > ez ? lerp(ey, q.nostril[1], (z - ez) / (q.nostril[2] - ez)) : ey + (ez - z) * 0.16, wd = (z > ez ? lerp(0.021, 0.006, (z - ez) / (q.nostril[2] - ez)) : 0.021 + (ez - z) * 0.1) + 0.006 * (id - 0.5), f = wd - abs(y - l);
    if (x > ex * 0.45 && f > -0.0045) p.mix(f > 0 ? c["mark"] : c["rim"]);
  }
  if (p.part == "dome") p.set(c["dome"]).tone(0.92 + 0.12 * id);
  if (p.part == "crest") {
    p.set(c["crest"]).tone(0.92 + 0.12 * id);
    const double v = tri(p.along / (0.085 * b.hs) + 0.1 * noise(p.x, p.y, p.z, 0.03, 2));
    if (v > 0.55) p.mix(c["mark"], 0.95);
    else if (v > 0.47) p.mix(c["rim"], 0.8);
  }
  if (p.part == "shelf") p.set(c["dome"]).mix(c["ink"], 0.12);
  if (look.beak) {
    const double e = z - look.beak - 0.012 * sin(y * 90) - (jaw ? 0.012 : 0);
    if (e > 0) {
      p.set(c["beak"]).mix(c["ink"], 0.35 * edge(noise(p.x * 3, p.y * 3, p.z, 0.02, 5), 0.6, 0.1));
      if (e < 0.0045) p.mix(c["ink"], 0.6);
      return;
    }
  }
  if (p.on == "lid") return void(p.set(c["coat"]).mix(c["back"], 0.5).tone(1 - 0.2 * edge(tri(p.y / (0.009 * b.hs)), 0.6, 0.3)));
  const double m = edge(noise(p.x, p.y, p.z, 0.06, 17), 0.42, 0.16);
  p.tone(0.94 + 0.11 * id).mix(c["ink"], lerp(0.16, 0.5, m) * (1 - edge(gap, 0.1, 0.09)));
  // the lips drawn, wrinkles that run down from them, the ear's hole behind the jaw
  if (!look.beak && !jaw && z > q.corner) { const Prof w = wide(q.top, clamp(z, 0, zt)); p.mix(c["ink"], 0.5 * (1 - edge(abs(y - (w.y - w.dn * 0.8)), 0.0018, 0.002))); }
  const double ear = hypot((y - ey + 0.004) * 0.8, z - (ez - look.ear));
  if (!jaw && x > ex * 0.5) p.mix(c["ink"], 0.8 * (1 - edge(ear, 0.0055, 0.002)));
  const double d = hypot(y - ey, z - ez) / q.eyeR;
  if (d < 2.1 && x > ex * 0.5) p.mix(c["ink"], 0.45 * (1 - edge(abs(tri(d / 0.62) - 0.5) * 2, 0.32, 0.25)) * (y < ey ? 1 : 0.4));
}

// ---- feet ------------------------------------------------------------------------------------------------------------------------------------------
ToeLine toeLine(const V3& ball, const Toe& t) {
  const double w = t.way * D, x = sin(w), z = cos(w);
  return {{ball[0] + x * 0.012, ball[1] * 0.9, ball[2] + z * 0.012}, {ball[0] + x * t.long_ * 0.5, max(t.r * 1.15, ball[1] * 0.75), ball[2] + z * t.long_ * 0.5}, {ball[0] + x * t.long_, t.r * 0.86, ball[2] + z * t.long_}};
}
void toes(Kit& k, Flesh& f, const V3& ball, const Str& bone, const List<Toe>& list) {
  for (const Toe& t : list) {
    const ToeLine l = toeLine(ball, t);
    const Str own = "Left" + t.name;
    f.tube({.part = "toe", .bones = k.skel.has(own) ? List<Str>{bone, own} : List<Str>{bone}, .keys = {{l.a, t.r * 1.05}, {mix3(l.a, l.m, 0.55), t.r * 0.94}, {l.m, t.r * 1.08}, {mix3(l.m, l.b, 0.55), t.r * 0.86}, {l.b, {t.r * 0.86, t.r * 0.84}}}, .k = 0.008});
  }
}
void claws(Kit& k, std::string_view foot, const V3& ball, const List<Toe>& list, double len, std::string_view channel, double drop) {
  k.sides([&](int s, const Str& side) {
    for (const Toe& t : list) {
      const V3 b = toeLine(ball, t).b;
      const double w = t.way * D, l = len * (t.r / list[0].r);
      const Vec3 d(sin(w) * s, 0, cos(w)), at = Vec3(b[0] * s, b[1] + t.r * 0.25, b[2]).addScaledVector(d, t.r * 0.25);
      const Str own = side + t.name;
      k.spike(channel, {at, at.clone().addScaledVector(d, l * 0.55).add(Vec3(0, l * 0.1, 0)), at.clone().addScaledVector(d, l).add(Vec3(0, -min(l * drop, at.y - 0.001), 0))}, t.r * 0.72, k.on(k.skel.has(own) ? own : side + Str(foot)), {.tip = 0.1, .cols = 7, .steps = 5});
    }
  });
}

// ---- along the back ---------------------------------------------------------------------------------------------------------------------------------
Opt<Rooted> onHide(Kit& k, const Vec3& z, const Vec3& along, double round, double side, bool trunk) {
  const Vec3 dir = Vec3().crossVectors(along, X).normalize().multiplyScalar(sin(round * D)).addScaledVector(X, cos(round * D) * side);
  const Opt<Vec3> p = k.flesh.hit(z, dir, 0.6, trunk);
  if (!p) return {};
  return Rooted{{*p, k.flesh.normal(*p, {}, trunk)}, along};
}
Backbone backbone(Kit& k, const List<Str>& names) {
  const Skel& s = k.skel;
  const List<Str> all = names.empty() ? joints(s) : names;
  const List<Vec3> pts = mapped(all, [&](const Str& n) { const V3 j = s.j(n); return Vec3(0, j[1], j[2]); });
  Doubles len{0};
  for (size_t i = 1; i < pts.size(); i++) len.push_back(len[i - 1] + pts[i].distanceTo(pts[i - 1]));
  Backbone b{curve(pts), {}, len.back()};
  for (size_t i = 0; i < all.size(); i++) b.f[all[i]] = len[i] / b.long_;
  return b;
}
void thorn(Kit& k, std::string_view channel, const Rooted& q, double len, double r, double lean, const ThornOptions& o) {
  const Vec3 a = q.p.clone().addScaledVector(q.n, -r * 0.4), e = q.p.clone().addScaledVector(q.n, len).addScaledVector(q.d, -len * lean), m = q.p.clone().addScaledVector(q.n, len * 0.55).addScaledVector(q.d, -len * lean * 0.22);
  const SpikeOptions as{.tip = o.tip, .cols = o.cols, .flat = o.flat, .up = q.d.clone().negate(), .steps = 5};
  const Skin skin = o.skin ? *o.skin : k.skinAt(q.p);
  hard(k, channel, q.p, [&] { if (channel == "horn") horn(k, {a, m, e}, r, skin, as); else k.spike(channel, {a, m, e}, r, skin, as); });
}
void boss(Kit& k, std::string_view on, const Rooted& q, double r, double long_, double high, double keel) {
  const Vec3 z = q.d.clone().addScaledVector(q.n, -q.d.dot(q.n)).normalize(), x = Vec3().crossVectors(q.n, z).normalize();
  const Mat4 m = Mat4().makeBasis(x, q.n, z).scale(Vec3(r, high, r * long_)).setPosition(q.p.clone().addScaledVector(q.n, -high * 0.25));
  const Skin skin = k.skinAt(q.p);
  BallOpts o{.rows = 5, .cols = 9};
  if (keel) o.warp = [=](Vec3& p) { const double e = 1 - min(1, abs(p.x) * 1.4); p.y *= 1 + keel * e * (0.55 - p.z * 0.45); };
  hard(k, "coat", q.p, [&] { k.coat(on, [&](Sink& sink) { ball(sink, m, skin, o); }); });
}
void plate(Kit& k, const Str& on, const Vec3& at, const Vec3& up, const Vec3& ahead, const List<V2>& line, double thick, const Skin& skin, std::string_view sink) {
  const Vec3 x = Vec3().crossVectors(up, ahead).normalize(), foot((line[0][0] + line.back()[0]) / 2, 0, 0);
  const Curve c = curve(mapped(line, [](const V2& e) { return Vec3(e[0], e[1], 0); }));
  const int n = k.n(26);
  double top = 0.001;
  for (const V2& e : line) top = max(top, e[1]);
  // from its middle line out to the edge, thinner as it goes; the outermost of it is told apart (`<on>Rim`)
  const auto draw = [&](const Str& tag, const Doubles& fs) {
    const int rows = int(fs.size());
    hard(k, sink, at, [&] { k.coat(tag, [&](Sink& s) {
      for (int g : {1, -1}) {
        Floats P(rows * (n + 1) * 3), H(P.size());
        for (int i = 0; i < rows; i++) for (int j = 0; j <= n; j++) {
          const Vec3 e = c(double(j) / n), q = Vec3(foot.x + (e.x - foot.x) * 0.12, e.y * 0.4, 0).lerp(e, fs[i]);
          const double t = thick * pow(max(0, 1 - fs[i] * fs[i]), 0.5) * (1 - 0.5 * clamp(q.y / top, 0, 1));
          const int o = (i * (n + 1) + j) * 3;
          at.clone().addScaledVector(ahead, q.x).addScaledVector(up, q.y).addScaledVector(x, g * t).toArray(P, o);
          Vec3(x.x * g, x.y * g, x.z * g).toArray(H, o);
        }
        addGrid(s, rows, n + 1, P, [&](int, int) -> const Skin& { return skin; }, {.hint = &H});
      }
    }, {}, 1, sink); }, true);
  };
  draw(on, {0, 0.3, 0.55, 0.72, 0.82});
  draw(on + "Rim", {0.82, 0.92, 1});
}
void fin(Kit& k, std::string_view on, const List<Str>& names, const Fn<double(const Vec3& p)>& high, const FinOptions& o) {
  const Backbone line = backbone(k, names);
  const int nc = k.n(64), nr = k.n(9);
  struct Col { Vec3 at, up; double h; Skin skin; double rib; };
  const List<Col> cols = filled(nc + 1, [&](int j) {
    const double f = double(j) / nc;
    const Vec3 z = line.c(f), d = line.way(f), p = onHide(k, z, d, 90)->p, up = Vec3().crossVectors(d, X).normalize();
    return Col{p.clone().addScaledVector(up, -0.02), up.clone().addScaledVector(d, -o.lean), high(z) + 0.02, k.trunkAt(p), tri((o.on(z) - o.from) / o.gap + 0.5)};
  });
  k.coat(on, [&](Sink& s) {
    for (int g : {1, -1}) {
      Floats P((nr + 1) * (nc + 1) * 3), H(P.size());
      for (int i = 0; i <= nr; i++) for (int j = 0; j <= nc; j++) {
        const Col& q = cols[j];
        const double v = double(i) / nr, t = o.thick * (0.45 + 0.75 * pow(q.rib, 3)) * (1 - 0.72 * v) * (i == nr ? 0 : 1);
        const Vec3 p = q.at.clone().addScaledVector(q.up, q.h * v * (1 - 0.05 * (1 - q.rib) * v));
        const int n = (i * (nc + 1) + j) * 3;
        Vec3(g * t, p.y, p.z).toArray(P, n);
        Vec3(g, 0, 0).toArray(H, n);
      }
      addGrid(s, nr + 1, nc + 1, P, [&](int, int j) -> const Skin& { return cols[j].skin; }, {.hint = &H});
    }
  });
}
void row(Kit& k, std::string_view on, const Fn<Vec3(double f)>& line, int n, const RowOptions& o) {
  constexpr int N = 6;
  for (int i = 0; i < n; i++) {
    const double f = n > 1 ? double(i) / (n - 1) : 0.5, l = o.len(f), w = o.wide(f);
    const Vec3 a = line(f), d = o.way(f).normalize(), side = o.flat(f).normalize(), up = Vec3().crossVectors(side, d).normalize();
    const Skin skin = o.skin(a, f);
    const List<Vec3> pts = filled(N + 1, [&](int j) { return Vec3(a.clone().addScaledVector(d, (l * j) / N).add(Vec3(0, -o.droop * l * pow(double(j) / N, 2), 0))); });
    k.coat(on, [&](Sink& s) {
      sweep(s, pts, [&](double v) { const double g = max(0.06, v < 0.62 ? lerp(0.42, 1, sin((v / 0.62) * PI * 0.5)) : pow(max(0, 1 - pow((v - 0.62) / 0.4, 2)), 0.55)); return Girth(w * g * o.thick, w * g); }, skin, {.cols = k.n(6), .caps = true, .up = up});
    }, a, o.tip);
  }
}

// ---- the egg ------------------------------------------------------------------------------------------------------------------------------------------
namespace {
/** How far the egg's two arms reach, and by how much its shell is made smaller than it is shown. */
constexpr double ARM = 0.5, TINY = 0.01;
Egg eggOf(const APose& p) { const Egg* e = p.skel.kept.find<Egg>(); return e ? *e : Egg(); }
/** Head and neck as small as the shell has room for, where nobody sees it. */
void snug(APose& p, double k) { const double s = lerp(1, 0.58, smoothstep(0.25, 1, k)); if (s < 0.999) p.scales.set(p.skel.roles.neck[0], {s, s, s}); }
/** Where the middle of an egg is that stands at `z` and rocks on its end, and how it is turned. */
BoneAt rocked(const Egg& e, double z, double x, double r) {
  const Quat q = about(Z, r).multiply(about(X, x));
  return {Vec3(0, e.h * 0.995, 0).add(Vec3((-r * D * e.r) * 1.0, 0, z + x * D * e.r)), q};
}
}  // namespace

const Rec<ChannelLook>& EGG_LOOKS() {
  static const Rec<ChannelLook> all{{"shell", {.kind = "plastic", .color = "egg"}}, {"shellIn", {.kind = "plastic", .color = "#f7efdc"}}, {"speck", {.kind = "plastic", .color = "speck"}}};
  return all;
}
void eggBones(Skel& s, const Egg& e) {
  const Str root = s.names[0];
  const V3 j = s.j(root);
  const double x = j[0], y = j[1], z = j[2];
  s.bone("Egg1", root, {x, y, z}).bone("Egg2", "Egg1", {x - ARM, y, z}).bone("Egg3", "Egg2", {x, y, z}).bone("EggCap", "Egg3", {x, y + e.h * sin(e.rim * D) * TINY, z - e.r * cos(e.rim * D) * TINY});
  s.kept.set(e);
}
void eggShell(Kit& k) {
  const Egg* egg = k.skel.kept.find<Egg>();
  if (!egg) return;
  const Egg& e = *egg;
  const Vec3 c = v3(k.j("Egg3"));
  constexpr int cols = 40;
  const auto jag = [&](double q) { return e.rim + 9 * (tri(q * 5 + 0.2) - 0.5) + 6 * (tri(q * 8) - 0.5); };
  const auto at = [&](double deg, double q, double k2) {
    const double a = deg * D, w = cos(a) * (1 - 0.1 * sin(a));
    return Vec3(Vec3(sin(q * TAU) * w * e.r * k2, sin(a) * e.h * k2, cos(q * TAU) * w * e.r * k2).multiplyScalar(TINY).add(c));
  };
  const auto half = [&](std::string_view bone, const Fn<double(double q)>& from, const Fn<double(double q)>& to, int rows) {
    const Skin skin = k.on(bone);
    for (bool out : {true, false}) {
      const double size = out ? 1 : 0.955, g = out ? 1 : -1;
      Floats P((rows + 1) * cols * 3), H(P.size());
      for (int i = 0; i <= rows; i++) for (int j = 0; j < cols; j++) {
        const double q = double(j) / cols;
        const Vec3 p = at(lerp(from(q), to(q), double(i) / rows), q, size);
        const int n = (i * cols + j) * 3;
        p.toArray(P, n);
        Vec3((p.x - c.x) * g, (p.y - c.y) * g, (p.z - c.z) * g).toArray(H, n);
      }
      addGrid(k.sink(out ? "shell" : "shellIn"), rows + 1, cols, P, [&](int, int) -> const Skin& { return skin; }, {.closed = true, .hint = &H});
    }
  };
  half("Egg3", [] { return -89.5; }, jag, 12);
  half("EggCap", jag, [] { return 89.5; }, 8);
  // speckles, flat on it
  for (int i = 0; i < 46; i++) {
    const double deg = lerp(-55, 78, hash(i * 1.7 + 2)), q = hash(i * 3.1 + 5), cut = jag(q), r = 0.022 + 0.035 * pow(hash(i * 5.3), 2);
    if (abs(deg - cut) < 7) continue;
    const Vec3 p = at(deg, q, 1.0), n = p.clone().sub(c).normalize();
    ball(k.sink("speck"), facingTo(p, n, {r * TINY, r * TINY * (0.7 + 0.5 * hash(i)), r * TINY * 0.12}), k.on(deg > cut ? "EggCap" : "Egg3"), {.rows = 4, .cols = 8});
  }
}
Mat4 facingTo(const Vec3& p, const Vec3& z, const V3& s) {
  const Vec3 x = Vec3(0, 1, 0).cross(z).normalize(), y = Vec3().crossVectors(z, x);
  return Mat4().makeBasis(x, y, z).scale(Vec3(s)).setPosition(p);
}
void eggAt(APose& p, const Vec3& at, const Quat& turn, double cap, double big) {
  if (!p.skel.has("Egg1")) return;
  const BoneAt root = bone(p, p.skel.names[0]);
  Vec3 u = at.clone().sub(root.p).applyQuaternion(root.q.clone().invert()).multiplyScalar(1 / (2 * ARM));
  if (u.length() > 0.98) u.setLength(0.98);
  Vec3 n = Vec3(-1, 0, 0).addScaledVector(u, u.x / max(1e-6, u.lengthSq()));
  const Vec3 side = n.lengthSq() > 1e-6 ? n.normalize() : Z;
  const double h = sqrt(max(0, 1 - u.lengthSq()));
  const Quat q1 = Quat().setFromUnitVectors(X.clone().negate(), u.clone().addScaledVector(side, h).normalize()), q2 = Quat().setFromUnitVectors(X, u.clone().addScaledVector(side, -h).normalize());
  p.turns.set("Egg1", q1).set("Egg2", q1.clone().invert().multiply(q2)).set("Egg3", root.q.clone().multiply(q2).invert().multiply(turn)).set("EggCap", Quat().setFromAxisAngle(X, -cap * D));
  const double g = max(1, big / TINY);
  p.scales.set("Egg3", {g, g, g});
}
OwnClips hatching(const Hatchling& y) {
  const auto hatch = [y](APose& p, double t) {
    const Egg e = eggOf(p);
    const double L = legOf(p.skel), z0 = -(e.r + 0.5), v = clamp((t - 4.72) / 0.6, 0, 1), over = 4 * v * (1 - v), crouch = hold(t, 4.4, 4.64, 4.68, 4.78), land = hold(t, 5.3, 5.52, 5.54, 5.95), inside = 1 - ramp(t, 3.0, 3.45), air = hold(t, 4.68, 4.8, 5.2, 5.33), look = keys(t, {{3.4, 0}, {3.75, 34}, {4.0, 30}, {4.25, -26}, {4.45, 0}});
    const double dz = (z0 / L) * (1 - smoothstep(0, 1, v) * 0.35 - v * 0.65), dy = (e.h * 0.82 * over + 0.05 * (1 - v)) / L;
    p.z += dz;
    p.y += dy - 0.2 * crouch - 0.17 * land;
    y.curl(p, inside);
    if (y.stand) y.stand(p, hold(t, 3.02, 3.5, 4.5, 4.8));
    y.leap(p, air, max(crouch, land));
    p.shift("*", {.up = dy, .ahead = dz});
    p.neck({.up = 6 * hold(t, 3.3, 3.6, 4.3, 4.5), .left = look * 0.6}).head({.left = look * 0.5, .tilt = look * 0.3});
    y.jaw(p, max(20 * hold(t, 3.5, 3.6, 3.7, 3.8), 24 * hold(t, 4.05, 4.15, 4.25, 4.35), 22 * hold(t, 5.6, 5.7, 5.8, 5.95)));
    p.blink(max(inside, 0.8 * hold(t, 3.4, 3.45, 3.5, 3.6)));
    const double sh = hold(t, 5.6, 5.75, 6.1, 6.4) * wave(t * 6);
    p.neck({.tilt = 14 * sh}).tail({.wave = 10 * hold(t, 5.6, 5.8, 6.2, 6.5), .at = t * 5});
    // the tail is wound up as long as there is no room for it
    const double s = lerp(0.36, 1, ramp(t, 4.7, 5.05));
    if (s < 0.999) p.scales.set(p.skel.roles.tail[0], {s, s, s});
    snug(p, inside);
    y.after(p);
    const double rock = 9 * hold(t, 0.4, 0.6, 0.9, 1.3) * wave((t - 0.4) * 2.2) + 13 * hold(t, 1.5, 1.7, 2.1, 2.5) * wave((t - 1.5) * 2.4) + 3 * hold(t, 2.8, 2.95, 3, 3.3) * wave((t - 2.8) * 3), tip = -16 * hold(t, 4.75, 5, 5.1, 6) * cos((t - 4.75) * 7) * (1 - ramp(t, 4.9, 6.1) * 0.8);
    const double cap = keys(t, {{1.9, 0}, {2, 9}, {2.15, 2}, {2.5, 2}, {2.62, 15}, {2.8, 7}, {3.02, 9}, {3.3, 112}, {3.45, 126}, {3.6, 119}, {3.75, 122}});
    BoneAt g = rocked(e, z0, tip, rock);
    // (and at last it shrinks away where it stands, and what is left slips to where it is kept)
    eggAt(p, g.p.lerp(bone(p, p.skel.names[0]).p, ramp(t, 6.34, 6.52)), g.q, cap, 1 - ramp(t, 5.9, 6.4));
  };
  const auto inEgg = [y](APose& p, double t, double u) {
    const double L = legOf(p.skel), l = keys(t, {{0, 0}, {0.8, 0}, {1.2, 40}, {2.4, 34}, {2.9, -36}, {4.2, -40}, {4.7, 0}, {6, 0}}), duck = hold(t, 4.8, 5.05, 5.35, 5.7), r = 3 * wave(u * 2);
    p.y += 0.05 / L;
    y.curl(p, 0.1 + 0.8 * duck);
    if (y.stand) y.stand(p, 1 - duck);
    p.shift("*", {.up = 0.05 / L});
    p.neck({.left = l * 0.6}).head({.left = l * 0.5, .tilt = l * 0.25});
    y.jaw(p, max(18 * hold(t, 1.5, 1.6, 1.75, 1.9), 22 * hold(t, 3.3, 3.4, 3.6, 3.75)));
    p.breathe(u * 3, 0.7);
    p.blink(max(blinks(t, 0.6, 2.6, 4.5), 0.9 * duck));
    constexpr double s = 0.36;
    p.scales.set(p.skel.roles.tail[0], {s, s, s});
    snug(p, duck);
    y.after(p);
    const BoneAt g = rocked(eggOf(p), 0, 0, r);
    eggAt(p, g.p, g.q, 122 + 2 * wave(u * 2));
  };
  return {
      {"Hatch", clip("Hatch out of an egg", "tricks", 7, false, hatch, {.into = "Idle", .marks = {{"crack", 2}, {"open", 3.1}, {"leap", 4.72}, {"land", 5.32}}})},
      {"InEgg", clip("Sit in the egg", "tricks", 6, true, inEgg)},
  };
}

// ---- what they all can wear --------------------------------------------------------------------------------------------------------------------------
void clearAway(Kit& k, const Fn<bool(const Vec3& p)>& under, bool tall) {
  const Hards* own = k.fur ? k.kept.find<Hards>() : nullptr;
  if (!own) return;
  for (const Hard& h : own->all) {
    Sink* s = Kit::drawnIn(*k.fur, h.sink);
    if (!s || (h.tall && !tall) || !under(h.p)) continue;
    const Vec3 q = h.p.clone().addScaledVector(k.flesh.normal(h.p), -0.03);
    for (int i = h.from; i < h.to; i++) q.toArray(s->pos, i * 3);
  }
}
Vec3 clearOf(Kit& k, const Vec3& p, double off, bool trunk) {
  if (k.flesh.at(p) >= off) return p;
  const Onto q = k.flesh.onto(p, trunk);
  return q.p.clone().addScaledVector(q.n, off);
}
void hoop(Kit& k, std::string_view channel, const Vec3& c, const Vec3& axis, double R, const Girth& r, const Skin& skin, int n) {
  const Vec3 z = axis.clone().normalize();
  Vec3 x = abs(z.y) > 0.9 ? X : Vec3(Vec3().crossVectors(Y, z).normalize());
  const Vec3 y = Vec3().crossVectors(z, x).normalize();
  x.crossVectors(y, z);
  sweep(k.sink(channel), filled(n, [&](int i) { const double a = (double(i) / n) * TAU; return Vec3(c.clone().addScaledVector(x, cos(a) * R).addScaledVector(y, sin(a) * R)); }), r, skin, {.closed = true, .cols = 6, .up = z});
}
void stud(Kit& k, std::string_view channel, const RingPoint& q, double r, double h, const Skin& skin, int rows) { ball(k.sink(channel), facingTo(q.p, q.n, {r, r, h}), skin, {.rows = rows, .cols = 10}); }
void knuckle(Kit& k, std::string_view channel, const Vec3& a, const Vec3& b, double r, const Skin& skin) {
  const Vec3 d = b.clone().sub(a).normalize(), x = abs(d.x) > 0.8 ? Z : Vec3(Vec3().crossVectors(d, Z).normalize());
  k.cord(channel, {a, a.clone().lerp(b, 0.5), b}, [&](double f) { return Girth(r * (0.62 + 0.4 * pow(abs(f * 2 - 1), 2))); }, SkinAt(skin), {.cols = 7});
  for (int s : {-1, 1}) for (double q : {-0.62, 0.62}) k.bead(channel, (s < 0 ? a : b).clone().addScaledVector(x, q * r).addScaledVector(d, s * r * 0.4), r * 0.92, skin, {.rows = 5, .cols = 8});
}
void plume(Kit& k, const Str& channel, const Str& tip, const Vec3& a, const Vec3& d, const Vec3& side, double len, double wide, const Skin& skin) {
  k.lock(a, d, {.len = len, .wide = wide, .thick = 0.16, .droop = 0.06, .flat = side, .skin = SkinAt(skin), .points = 6, .sink = channel, .belly = 0.55});
  k.lock(a.clone().addScaledVector(d, len * 0.62), d, {.len = len * 0.44, .wide = wide * 0.86, .thick = 0.24, .droop = 0.06, .flat = side, .skin = SkinAt(skin), .points = 5, .sink = tip, .belly = 0.3});
}
Vec3 ChartOf::at(double u, double v) const {
  const int R = int(grid.size()) - 1, C = int(grid[0].size()) - 1;
  const double a = clamp(u, 0, 1) * R, b = clamp((v + 1) / 2, 0, 1) * C;
  const int i = min(R - 1, int(floor(a))), j = min(C - 1, int(floor(b)));
  const double s = a - i, t = b - j;
  return grid[i][j].clone().lerp(grid[i + 1][j], s).lerp(grid[i][j + 1].clone().lerp(grid[i + 1][j + 1], s), t);
}
RingPoint ChartOf::operator()(double u, double v, double off) const {
  Vec3 p = at(u, v);
  const Vec3 a = at(u + 0.03, v).sub(at(u - 0.03, v)), b = at(u, v + 0.03).sub(at(u, v - 0.03));
  Vec3 n = Vec3().crossVectors(b, a).normalize();
  if (n.dot(Vec3(-v * sign(at(0.5, -1).x - at(0.5, 1).x), 1 - abs(v) * 0.7, 0)) < 0) n.negate();
  return {p.addScaledVector(n, off), n};
}
void lantern(Kit& k, const Vec3& c, double S, const Skin& skin, const LanternLook& o) {
  const auto at = [&](double x, double y, double z) { return Vec3(c.clone().add(Vec3(x * S, y * S, z * S))); };
  hoop(k, o.iron, at(0, -0.09, 0), Z, S * 0.075, S * 0.018, skin, 12);
  k.spike(o.iron, {at(0, -0.36, 0), at(0, -0.25, 0), at(0, -0.15, 0)}, S * 0.3, skin, {.tip = 0.12, .cols = 14, .steps = 6});
  for (const V3& e : {V3{-0.38, 0.31, 0.035}, V3{-0.93, 0.29, 0.05}, V3{-0.99, 0.22, 0.04}}) k.bead(o.iron, at(0, e[0], 0), {e[1] * S, e[2] * S, e[1] * S}, skin, {.rows = 6, .cols = 14});
  for (int i = 0; i < 4; i++) { const double a = (double(i) / 4 + 0.125) * TAU, x = cos(a) * 0.25, z = sin(a) * 0.25; k.cord(o.iron, {at(x, -0.38, z), at(x * 1.06, -0.65, z * 1.06), at(x, -0.93, z)}, S * 0.022, SkinAt(skin), {.cols = 5}); }
  k.bead(o.flame, at(0, -0.7, 0), {S * 0.085, S * 0.17, S * 0.085}, skin, {.rows = 8, .cols = 10, .warp = [](Vec3& p) { if (p.y > 0) p.x *= 1 - 0.75 * p.y, p.z *= 1 - 0.75 * p.y; }});
  k.bead(o.glass, at(0, -0.65, 0), {S * 0.215, S * 0.275, S * 0.215}, skin, {.rows = 8, .cols = 14});
}
void horn(Kit& k, const Pts& pts, double r, const Skin& skin, const SpikeOptions& o) {
  k.spike("horn", pts, r, skin, o);
  if (k.fur) return;
  double len = 0;
  for (size_t i = 1; i < pts.size(); i++) len = len + pts[i].distanceTo(pts[i - 1]);
  k.kept.get<Horns>([] { return Horns(); }).all.push_back({curve(pts), r, o.tip, len, skin});
}
const List<HornLine>& hornsOf(const Kit& k) {
  static const List<HornLine> none;
  const Horns* own = k.fur ? k.kept.find<Horns>() : nullptr;
  return own ? own->all : none;
}
void bloom(Kit& k, const Vec3& p, const Vec3& n, double r, std::string_view petal, std::string_view heart, const Skin& skin, int petals) {
  const Vec3 x = Vec3().crossVectors(abs(n.y) > 0.9 ? X : Y, n).normalize(), y = Vec3().crossVectors(n, x);
  for (int i = 0; i < petals; i++) {
    const double a = (double(i) / petals) * TAU;
    const Vec3 d = x.clone().multiplyScalar(cos(a)).addScaledVector(y, sin(a)), z = n.clone().addScaledVector(d, -0.55).normalize();
    const Mat4 m = Mat4().makeBasis(Vec3().crossVectors(z, d).normalize(), d.clone().addScaledVector(z, -d.dot(z)).normalize(), z).scale(Vec3(r * 0.36, r * 0.52, r * 0.1)).setPosition(p.clone().addScaledVector(d, r * 0.52).addScaledVector(n, r * 0.2));
    ball(k.sink(petal), m, skin, {.rows = 4, .cols = 7});
  }
  ball(k.sink(heart), facingTo(p.clone().addScaledVector(n, r * 0.2), n, {r * 0.27, r * 0.27, r * 0.2}), skin, {.rows = 4, .cols = 8});
}
void jingle(Kit& k, const Vec3& c, double r, const Skin& skin, std::string_view metal, std::string_view dark) {
  hoop(k, metal, c.clone().add(Vec3(0, -r * 0.12, 0)), X, r * 0.3, r * 0.1, skin, 8);
  const Vec3 m = c.clone().add(Vec3(0, -r * 1.3, 0));
  k.bead(metal, m, r, skin, {.rows = 7, .cols = 12});
  hoop(k, metal, m, Y, r * 1.0, r * 0.11, skin, 14);
  k.bead(dark, m.clone().add(Vec3(0, -r * 0.62, 0)), {r * 0.72, r * 0.42, r * 0.17}, skin, {.rows = 5, .cols = 8});
}
void tassel(Kit& k, const Vec3& c, double len, const Skin& skin, std::string_view knot, std::string_view thread) {
  k.bead(knot, c.clone().add(Vec3(0, -len * 0.12, 0)), len * 0.13, skin, {.rows = 5, .cols = 8});
  k.bead(thread, c.clone().add(Vec3(0, -len * 0.6, 0)), {len * 0.2, len * 0.42, len * 0.2}, skin, {.rows = 7, .cols = 10, .warp = [](Vec3& p) {
    const double f = (1 - p.y) / 2, a = atan2(p.z, p.x), w = lerp(0.55, 1.15, f) * (1 + 0.14 * cos(a * 5));
    p.x *= w;
    p.z *= w;
    if (p.y < 0) p.y = max(p.y * 1.4, -1);
  }});
}
Seat seat(Kit& k, double z, double r, const Tack& m, const SeatOptions& o) {
  const double long_ = o.long_, t = r * 0.055, z0 = z - r * 1.05 * long_, z1 = z + r * 0.9 * long_, reach = r * o.reach;
  const auto top0 = [&](double v) { return mapped(backBetween(k, v, v + 0.001, 2), [&](const V3& p) { const Opt<Vec3> h = k.flesh.hit(p, Y, 2, true); return h ? *h : v3(p); })[0]; };
  const Vec3 a = top0(z - r * 0.45), b = top0(z + r * 0.4), ahead = b.clone().sub(a).setX(0).normalize(), up(0, ahead.z, -ahead.y);
  const double hem = top0(z).y - reach * 0.9;
  clearAway(k, [&](const Vec3& p) { return p.z > z0 - t && p.z < z1 + t && p.y > hem; }, true);
  const Sheet pad = k.cover(m.pad, backBetween(k, z0, z1), {.reach = reach, .off = t * 0.6, .thick = t, .rows = 16, .cols = 28, .hem = m.trim, .over = true});
  const int C = int(pad[0].size()) - 1;
  k.cover(m.leather, backBetween(k, z - r * 0.62 * long_, z + r * 0.6 * long_), {.reach = [&](double f) { return reach * (0.72 + 0.12 * sin(PI * f)); }, .off = t * 1.9, .thick = t * 0.7, .rows = 10, .cols = 24, .hem = m.dark, .over = true});
  const List<Vec3>& across = pad[int(fx::round((double(pad.size()) - 1) * clamp((z - z0) / (z1 - z0), 0, 1)))];
  const Vec3 top = across[C / 2].clone().addScaledVector(up, t * 1.4);
  const Skin skin = k.trunkAt(across[C / 2]);
  const double L = r * 0.64, H = o.high;
  const auto S = [=](double x, double y, double q) { return Vec3(top.clone().addScaledVector(X, x * r).addScaledVector(up, y * r).addScaledVector(ahead, q * L)); };
  // the seat: hollow in the middle, a high cantle behind, a grip before
  k.bead(m.leather, S(0, 0.09, 0), {r * 0.42, r * 0.14, L}, skin, {.rows = 12, .cols = 22, .warp = [=](Vec3& p) {
    const double h = p.z < 0 ? 2.7 * H * pow(-p.z, 3) : 1.6 * pow(p.z, 4);
    p.x *= 1 - 0.24 * max(0, p.z);
    p.y = p.y * (p.y > 0 ? 1 : 0.6) + (p.y > -0.2 ? h : h * 0.4) - 0.95 * p.x * p.x * (p.y > 0 ? 1 : 1.5);
  }, .turn = {atan2(-ahead.y, ahead.z) / D, 0, 0}});
  k.cord(m.dark, {S(-0.36, 0.2, -0.82), S(-0.22, 0.1 + 0.32 * H, -0.95), S(0, 0.12 + 0.37 * H, -0.99), S(0.22, 0.1 + 0.32 * H, -0.95), S(0.36, 0.2, -0.82)}, r * 0.052, SkinAt(skin));
  for (double x : {-0.24, 0.0, 0.24}) k.bead(m.brass, S(x, 0.03 + 0.27 * H * (1 - 0.6 * x * x * 6), -0.86 - 0.05), r * 0.028, skin, {.rows = 5, .cols = 8});
  if (o.grip) {
    k.cord(m.dark, {S(-0.17, 0.16, 0.86), S(-0.15, 0.4, 0.98), S(0, 0.5, 1.03), S(0.15, 0.4, 0.98), S(0.17, 0.16, 0.86)}, r * 0.042, SkinAt(skin));
    k.cord(m.trim, {S(-0.09, 0.47, 1.01), S(0, 0.5, 1.03), S(0.09, 0.47, 1.01)}, r * 0.056, SkinAt(skin));
  }
  k.anchor("rider", {.bone = k.skel.names[0], .at = S(0, 0.24, -0.05), .up = up, .ahead = ahead, .r = r * 0.42});
  // the girth over the flaps
  double low = INF;
  for (const List<Vec3>& q : pad) low = min(low, min(q[0].y, q[C].y));
  const Vec3 g = o.girth ? v3(o.girth) : k.need("girth").at, gz = o.girth ? ahead : Z;
  const List<RingPoint> s = k.strap(m.dark, g, gz, {.wide = r * 0.19, .thick = t * 0.9, .off = [&](const Vec3& p) { return t * (p.y > low + r * 0.05 ? 3 : 0.5); }, .lie = true});
  const double n = double(s.size());
  k.sides([&](int q) {
    const RingPoint& e = s[int(fx::round(n * (q > 0 ? 0.3 : 0.7)))];
    buckle(k, m.brass, {e.p.clone().addScaledVector(e.n, t * 0.4), e.n}, r * 0.24, Vec3().crossVectors(gz, e.n), SkinAt(k.trunkAt(e.p)));
    // a stirrup: a leather that comes out from under the seat, and an iron at its end
    const auto at = [&](double y, double off) {
      const Vec3 c = top.clone().addScaledVector(up, y * r).addScaledVector(ahead, -0.05 * r);
      const Opt<Vec3> p = k.flesh.hit({0, c.y, c.z}, {double(q), 0, 0}, 2, true);
      return Vec3(q * ((p ? abs(p->x) : r) + off), c.y, c.z);
    };
    const Vec3 p0 = S(0.3 * q, 0.06, -0.05), p1 = at(-0.5, t * 4), p2 = at(-0.95, t * 3.6);
    const double wideAt = max(abs(p2.x), abs(p1.x)), I = r * 0.17;
    const Vec3 p3(q * wideAt, top.y - r * 1.5, p2.z), c = p3.clone().add(Vec3(q * 0.002, -I, 0));
    k.cord(m.dark, {p0, p1, Vec3(q * wideAt, p2.y, p2.z), p3}, Girth(t * 0.45, r * 0.065), SkinAt(skin), {.cols = 6, .up = Vec3(q, 0.3, 0)});
    k.bead(m.brass, p1.clone().lerp(p2, 0.45).setX(q * (wideAt + t * 0.5)), {t * 0.6, r * 0.075, r * 0.085}, skin, {.rows = 5, .cols = 8});
    const List<V2> iron{{0, 1}, {0.6, 0.75}, {0.92, 0.1}, {0.95, -0.72}, {0, -0.82}, {-0.95, -0.72}, {-0.92, 0.1}, {-0.6, 0.75}};
    sweep(k.sink(m.iron), mapped(iron, [&](const V2& e) { return Vec3(c.x, c.y + e[1] * I, c.z + e[0] * I); }), r * 0.024, skin, {.closed = true, .cols = 6});
    box(k.sink(m.iron), Mat4().makeTranslation(c.x, c.y - 0.8 * I, c.z), {r * 0.13, r * 0.035, I * 1.75}, skin);
  });
  return {S, skin, r, t, top, up, ahead, z0, z1, low, pad};
}
List<MuzzlePoint> muzzleRing(const Head& b, double z, double off, int n, double tiltBy) {
  const auto turn = [&](int i) { return (double(i) / n) * TAU; };
  const List<Vec3> P = filled(n, [&](int i) {
    const double a = turn(i), c = cos(a), s = sin(a), e = 2 / 2.35, zz = z + tiltBy * c;
    const Prof u = wide(b.skull.top, zz), l = wide(b.skull.low, zz);
    const double w = lerp(l.w, u.w, smoothstep(-0.5, 0.3, c)), x = sign(s) * w * pow(abs(s), e);
    return v3(c >= 0 ? b.H(x, u.y + u.up * pow(c, e), zz) : b.J(x, l.y - l.dn * pow(-c, e), zz));
  });
  Vec3 m;
  for (const Vec3& p : P) m.add(p);
  m.multiplyScalar(1.0 / n);
  return mapped(P, [&](const Vec3& p, int i) {
    const Vec3 d = P[(i + 1) % n].clone().sub(P[(i + n - 1) % n]);
    Vec3 o = Vec3().crossVectors(d, Z);
    if (o.dot(p.clone().sub(m)) < 0) o.negate();
    o.normalize();
    return MuzzlePoint{{p.clone().addScaledVector(o, off), o}, smoothstep(0.12, -0.25, cos(turn(i)))};
  });
}

namespace {

/** Each leg above its foot, `f` of the way up to the next joint: its middle, the way it goes, half its width, its bone, its forms. */
struct LegPlace { Vec3 p, d; double r; Str bone; Forms of; int side; };
List<LegPlace> ofLegs(Kit& k, double f) {
  return mapped(k.skel.legs, [&](const LegDef& l) {
    const Str& b = l.bones.back();
    const Vec3 a = v3(k.j(b)), e = v3(k.j(l.toe)), p = e.clone().lerp(a, f), d = a.clone().sub(e).normalize();
    const Forms of = k.only(listOf<Str>(l.bones, l.toe));
    Doubles q = mapped(k.ring(p, d, 10, 0, true, {.of = of}), [&](const RingPoint& g) { return g.p.distanceTo(p); });
    std::stable_sort(q.begin(), q.end());
    return LegPlace{p, d, (q[4] + q[5]) / 2, b, of, l.side};
  });
}

using Drawing = List<List<V2>>;

void boneCollar(Kit& k) {
  const Anchor& a = k.collar();
  const double r = a.r, t = r * 0.075;
  const List<RingPoint> s = k.strap("cord", a.at, a.ahead, {.wide = r * 0.15, .thick = t, .round = true, .skin = k.neckAt, .lie = true});
  const int n = int(s.size());
  for (int i = -5; i <= 5; i++) {
    const RingPoint& q = s[(int(fx::round((0.5 + i * 0.058) * n)) + n) % n];
    const Skin skin = k.neckAt(q.p);
    const Vec3 root = q.p.clone().addScaledVector(q.n, -t * 0.2), way = Vec3(0, -1, 0).addScaledVector(q.n, 0.18).addScaledVector(a.ahead, -0.12 * sign(a.ahead.y + 0.2)).normalize(), side = Vec3().crossVectors(way, q.n).normalize();
    const double len = r * (0.78 - 0.055 * abs(i));
    const Vec3 end = clearOf(k, root.clone().addScaledVector(way, len), r * 0.09), d = end.clone().sub(root).normalize();
    k.bead("knot", q.p, r * 0.07, skin, {.rows = 6, .cols = 8});
    if (i % 2 == 0) knuckle(k, "bone", root.clone().addScaledVector(d, len * 0.16), end, r * 0.062, skin);
    else if (abs(i) == 3) k.spike("bone", {root, root.clone().addScaledVector(d, len * 0.4).addScaledVector(q.n, r * 0.05), root.clone().addScaledVector(d, len * 0.75).addScaledVector(q.n, -r * 0.02)}, r * 0.09, skin, {.cols = 8, .steps = 5});
    else plume(k, "feather", "tip", root.clone().addScaledVector(q.n, r * 0.04), d, side, len * 1.05, r * 0.1, skin);
  }
}
void tailRings(Kit& k) {
  for (const V2& ring : {V2{0.14, 1}, V2{0.27, 0.94}, V2{0.39, 0.86}}) {
    const Kit::TailAt t = k.tail(ring[0]);
    const double W = t.r * 0.62 * ring[1], h = t.r * 0.1;
    clearAway(k, [&](const Vec3& p) { return abs(p.clone().sub(t.p).dot(t.d)) < W * 0.62 && p.distanceTo(t.p) < t.r * 2.5; });
    const List<RingPoint> s = k.strap("brass", t.p, t.d, {.wide = W, .thick = h, .limbs = true, .skin = [&] { return t.skin; }, .lie = true, .of = t.of});
    const int n = int(s.size());
    for (int e : {-1, 1}) sweep(k.sink("dark"), mapped(s, [&](const RingPoint& q) { return Vec3(q.p.clone().addScaledVector(t.d, e * W * 0.47)); }), h * 0.62, t.skin, {.closed = true, .cols = 6});
    for (int i = 0; i < 10; i++) { const RingPoint& q = s[int(fx::round((i / 10.0) * n)) % n]; if (i != 5) stud(k, i % 2 ? "dark" : "stone", q, t.r * (i % 2 ? 0.06 : 0.1), h * 0.9, t.skin); }
    const Vec3 c = s[n >> 1].p.clone().add(Vec3(0, -t.r * 0.16, 0));
    hoop(k, "dark", c, t.d, t.r * 0.11, t.r * 0.028, t.skin, 12);
    k.bead("stone", c.clone().add(Vec3(0, -t.r * 0.32, 0)), {t.r * 0.11, t.r * 0.21, t.r * 0.11}, t.skin, {.rows = 8, .cols = 10, .warp = [](Vec3& p) { if (p.y > 0) p.x *= 1 - 0.65 * p.y, p.z *= 1 - 0.65 * p.y; }});
  }
}
void tailLantern(Kit& k) {
  const Kit::TailAt t = k.tail(0.42);
  const double big = k.tail(0.1).r, W = big * 0.42;
  List<Vec3> tops;
  for (int e : {-1, 1}) {
    const Vec3 p = t.p.clone().addScaledVector(t.d, e * big * 0.5);
    const List<RingPoint> s = k.strap("strap", p, t.d, {.wide = W * 0.7, .thick = big * 0.075, .limbs = true, .skin = [&] { return t.skin; }, .lie = true, .of = t.of});
    const RingPoint& q = s[int(fx::round(double(s.size()) * 0.27))];
    buckle(k, "brass", {q.p.clone().addScaledVector(q.n, big * 0.02), q.n}, W * 0.62, Vec3().crossVectors(t.d, q.n), SkinAt(t.skin));
    tops.push_back(s[0].p);
  }
  // a foot of iron over both straps, the crook that grows from it, and the lantern under its curl
  const Vec3 up(0, 1, 0), m = tops[0].clone().lerp(tops[1], 0.5);
  const double S = big * 1.75;
  const SkinAt skin = t.skin;
  const auto C = [&](double y, double z) { return Vec3(m.clone().addScaledVector(up, y * S).addScaledVector(Z, z * S)); };
  k.cord("iron", {tops[1].clone().addScaledVector(Z, W * 0.3), m.clone().addScaledVector(up, big * 0.05), tops[0].clone().addScaledVector(Z, -W * 0.3)}, Girth(big * 0.05, big * 0.2), skin, {.cols = 8, .up = up});
  k.cord("iron", {C(0, 0.12), C(0.62, 0.2), C(1.2, 0.17), C(1.46, -0.08), C(1.4, -0.36), C(1.27, -0.4)}, [&](double f) { return Girth(S * (0.05 - 0.02 * f)); }, skin, {.cols = 8});
  k.cord("iron", {C(0.55, 0.19), C(0.86, -0.02), C(1.38, -0.16)}, S * 0.024, skin, {.cols = 6});
  lantern(k, C(1.33, -0.38), S * 1.02, t.skin, {.iron = "iron", .glass = "glass", .flame = "flame"});
}
void paintedHide(Kit& k) {
  const Anchor g = k.need("girth");
  const double hips = k.j(k.skel.roles.back.back())[2];
  const bool two = k.skel.legs.size() < 4;
  const double z1 = g.at.z + g.r * (two ? 0.7 : 0.45), z0 = lerp(hips, g.at.z, 0.12), t = g.r * 0.05, wide_ = g.r * (two ? 1.28 : 1.75);
  const Sheet grid = k.cover("hide", backBetween(k, z0, z1), {.reach = [&](double f) { return wide_ * (two ? lerp(0.82, 1, smoothstep(0, 0.6, f)) : 1); }, .off = t * 0.6, .thick = t, .rows = 22, .cols = 34, .hem = "hem", .over = true});
  const ChartOf at = chartOf(grid);
  const double L = z1 - z0, w = g.r * 0.034, ln = 1 / L, ac = 1 / wide_, us = (g.at.z - z0) / L, back = us - (g.r * 0.12) / L;
  double low = INF;
  for (const List<Vec3>& r : grid) low = min(low, min(r[0].y, r.back().y));
  clearAway(k, [&](const Vec3& p) { return p.z > z0 - t && p.z < z1 + t && p.y > low; });
  // a drawing of so many lines, put at a place of the hide, so big: x ahead, y up the flank
  const auto draw = [&](std::string_view ch, double u, double v, double big, const Drawing& lines, double fat = 1) {
    const double s = either(sign(v), 1);
    for (const List<V2>& l : lines) k.cord(ch, mapped(l, [&](const V2& e) { return at(u + e[0] * big * ln, v - s * e[1] * big * ac, t * 0.12).p; }), Girth(t * 0.22, w * fat * min(1, 0.25 + (big / g.r) * 1.5)), {}, {.cols = 5, .up = at(u, v).n});
  };
  static const Drawing beast{{{-0.5, 0.1}, {-0.2, 0.2}, {0.2, 0.16}, {0.42, 0.3}, {0.62, 0.22}}, {{-0.36, 0.14}, {-0.4, -0.3}}, {{-0.24, 0.16}, {-0.18, -0.3}}, {{0.16, 0.14}, {0.1, -0.3}}, {{0.28, 0.18}, {0.38, -0.28}}, {{0.46, 0.32}, {0.4, 0.62}, {0.56, 0.74}}, {{-0.5, 0.1}, {-0.66, -0.08}}};
  static const Drawing man{{{0, 0.5}, {0, 0.05}}, {{0, 0.05}, {-0.2, -0.32}}, {{0, 0.05}, {0.24, -0.26}}, {{-0.24, 0.2}, {0, 0.4}, {0.3, 0.5}}, {{0.32, 0.12}, {0.3, 0.5}, {0.3, 0.86}}};
  const Drawing spiral{filled(14, [](int i) { return V2{cos(i * 0.9) * (0.08 + i * 0.034), sin(i * 0.9) * (0.08 + i * 0.034)}; })};
  const double q = wide_ / 1.75;
  k.sides([&](int s) {
    draw("soot", back * 0.72, 0.6 * s, min(q * 0.62, L * back * 0.34), beast, 1.5);
    draw("ochre", back * 0.24, 0.68 * s, min(q * 0.46, L * back * 0.27), beast, 1.4);
    const double front = (1 + us) / 2 + 0.035, mb = min(q * 0.42, L * (1 - us) * 0.8);
    draw("soot", front, 0.6 * s, mb, man, 1.2);
    k.bead("soot", at(front, (0.6 - 0.62 * mb * ac) * s, t * 0.15).p, {w * 1.5, w * 1.5, w * 1.5}, k.skinAt(at(front, 0.5 * s).p), {.rows = 5, .cols = 8});
    draw("ochre", front, 0.24 * s, mb * 0.5, spiral, 1.2);
    // the sun, and a hand: a palm and five fingers
    const double sun = back * 0.3, palm = back * 0.8;
    const RingPoint c = at(sun, 0.26 * s, t * 0.05);
    stud(k, "ochre", c, q * 0.085, t * 0.5, k.skinAt(c.p));
    for (int i = 0; i < 9; i++) { const double a = (double(i) / 9) * TAU; draw("ochre", sun, 0.26 * s, q, {{{cos(a) * 0.12, sin(a) * 0.12}, {cos(a) * 0.2, sin(a) * 0.2}}}); }
    const RingPoint h = at(palm, 0.22 * s, t * 0.05);
    stud(k, "ochre", h, q * 0.075, t * 0.5, k.skinAt(h.p));
    for (int a : {-62, -24, 0, 24, 48}) { const double l = a == -62 ? 0.14 : 0.18; draw("ochre", palm, 0.22 * s, q, {{{sin(a * D) * 0.06, cos(a * D) * 0.06}, {sin(a * D) * l, cos(a * D) * l}}}, 1.5); }
    for (int i = 0; i < 16; i++) { const RingPoint d = at((i + 0.5) / 16, 0.905 * s, t * 0.05); stud(k, i % 2 ? "soot" : "ochre", d, w * 1.1, t * 0.4, k.skinAt(d.p)); }
  });
  // a girth, held by two toggles of bone
  const List<RingPoint> st = k.strap("strap", g.at, g.ahead, {.wide = g.r * 0.17, .thick = t, .off = [&](const Vec3& p) { return t * (p.y > g.at.y - g.r * 0.5 ? 2.2 : 0.6); }, .lie = true});
  for (double e : {0.34, 0.66}) {
    const RingPoint& p = st[int(fx::round(double(st.size()) * e))];
    knuckle(k, "bone", p.p.clone().addScaledVector(g.ahead, -g.r * 0.14).addScaledVector(p.n, t * 0.7), p.p.clone().addScaledVector(g.ahead, g.r * 0.14).addScaledVector(p.n, t * 0.7), g.r * 0.05, k.trunkAt(p.p));
  }
}
void warPaint(Kit& k) {
  const auto has = [](const Str& n, const char* what) { return n.find(what) != Str::npos; };
  const Line L(k.skel, [&](const Str& n) { return has(n, "Neck") || has(n, "Head") || has(n, "Tail") ? 0 : 0.04; });
  const auto joint = [&](std::string_view n, double other) { const double* v = L.at.find(n); return v ? *v : other; };
  const double chest = joint("Chest", 0.1), hips = joint("Hips", -0.15), long_ = chest - hips, n1 = joint("Neck1", NaN), tail = joint("Tail2", hips - 0.15), W = max(long_ * 0.055, k.need("girth").r * 0.1);
  const auto rough = [&](const Vec3& p) { return 0.35 * W * (noise(p.x * 1.4, p.y * 1.4, p.z, 0.03, 4) - 0.5); };
  // (as deep inside a bar as a place is: the bars lean back as they go down, and run out in points)
  const auto bar = [&](const Vec3& p, double f, double to, double w) {
    const Along a = L.on(p.x, p.y, p.z);
    const double low = clamp((a.round - to) / 46, -1, 1);
    return min(w * min(1, 0.25 + low * 1.4) - abs(a.s - (hips + f * long_) + 0.12 * long_ * (62 - a.round) / 90) + rough(p), (74 - a.round) * 0.0012);
  };
  const auto body = [](std::string_view part) { return part == "trunk" || part == "neck" || part == "tail"; };
  const auto ring = [&](const Vec3& p, double s0, double w) { return w - abs(L.on(p.x, p.y, p.z).s - s0) + rough(p); };
  k.shell("white", 0.0016, [&](const Vec3& p, std::string_view part) { return body(part) ? max(bar(p, 0.86, -22, W), bar(p, 0.6, -22, W), bar(p, 0.34, -22, W), ring(p, lerp(tail, L.from, 0.18), W * 0.7)) : -1.0; }, {.press = false});
  k.shell("red", 0.0016, [&](const Vec3& p, std::string_view part) { return body(part) ? max(bar(p, 0.73, -8, W * 0.72), bar(p, 0.47, -8, W * 0.72), ring(p, tail, W * 0.8), ring(p, lerp(n1, L.at["Head"], 0.42), W * 0.75)) : -1.0; }, {.press = false});
}
void anklets(Kit& k) {
  for (const LegPlace& l : ofLegs(k, 0.56)) {
    const double R = l.r;
    const Skin skin = k.on(l.bone);
    List<RingPoint> s;
    for (const V2& e : {V2{-0.24, 1}, V2{0.0, 1.08}, V2{0.24, 1}}) {
      List<RingPoint> q = k.strap("cord", l.p.clone().addScaledVector(l.d, e[0] * R), l.d, {.wide = R * 0.26, .thick = R * 0.14 * e[1], .cols = 20, .limbs = true, .round = true, .skin = [&] { return skin; }, .of = l.of});
      if (e[0] == 0) s = std::move(q);
    }
    const int n = int(s.size());
    int out = 0;
    for (int i = 0; i < n; i++) if (s[i].p.x * l.side > s[out].p.x * l.side) out = i;
    for (int i = -4; i <= 4; i++) {
      const RingPoint& q = s[(out + int(fx::round(i * n * 0.075)) + n * 4) % n];
      if (i % 2) {
        const Vec3 a = q.p.clone().addScaledVector(l.d, -R * 0.1), e = a.clone().addScaledVector(l.d, -R * 0.72).addScaledVector(q.n, R * 0.16);
        k.spike("tooth", {a, a.clone().lerp(e, 0.5).addScaledVector(q.n, R * 0.1), e}, R * 0.15, skin, {.cols = 7, .steps = 4});
      } else stud(k, i % 4 ? "blue" : "bead", q, R * 0.19, R * 0.16, skin, 6);
    }
  }
}
void eggshellHat(Kit& k) {
  const Kit::Crown& a = k.crown();
  const double R = a.r * 1.12, H = R * 1.24 + a.dome * 0.5;
  const Skin skin = k.on(a.bone);
  constexpr int cols = 44, rows = 10;
  const Mat4 m = a.m.clone().multiply(Mat4().makeRotationZ(-0.1)).multiply(Mat4().makeRotationX(-0.08));
  const auto jag = [](double q) { return -0.1 + 0.2 * tri(q * 6 + 0.15) + 0.13 * tri(q * 11 + 0.4); };
  const auto at = [&](double v, double q, double z) {
    const double y0 = jag(q), y = lerp(y0, 1, v), w = sqrt(max(0, 1 - (y < 0 ? 0.2 * y * y : y * y * 0.985))) * (1 - 0.08 * max(0, y));
    return Vec3(Vec3(sin(q * TAU) * w * R * z, y * H * (z > 0.99 ? 1 : 0.965), cos(q * TAU) * w * R * z).applyMatrix4(m));
  };
  const Vec3 c = Vec3(0, H * 0.3, 0).applyMatrix4(m);
  for (bool outside : {true, false}) {
    const double z = outside ? 1 : 0.945, g = outside ? 1 : -1;
    Floats P((rows + 1) * cols * 3), N(P.size());
    for (int i = 0; i <= rows; i++) for (int j = 0; j < cols; j++) {
      const Vec3 p = at(sin((double(i) / rows) * PI * 0.5), double(j) / cols, z);
      const int o = (i * cols + j) * 3;
      p.toArray(P, o);
      Vec3((p.x - c.x) * g, (p.y - c.y) * g, (p.z - c.z) * g).toArray(N, o);
    }
    addGrid(k.sink(outside ? "shell" : "inside"), rows + 1, cols, P, [&](int, int) -> const Skin& { return skin; }, {.closed = true, .hint = &N});
  }
  sweep(k.sink("inside"), filled(cols, [&](int j) { return at(0, double(j) / cols, 0.975); }), R * 0.03, skin, {.closed = true, .cols = 5});
  for (int i = 0; i < 15; i++) {
    const double v = 0.22 + 0.62 * hash(i * 2.7), q = hash(i * 4.9), r = R * (0.05 + 0.09 * pow(hash(i * 7.1), 2));
    const Vec3 p = at(v, q, 1.004), n = p.clone().sub(c).normalize();
    ball(k.sink("spot"), facingTo(p, n, {r, r * (0.7 + 0.5 * hash(i)), r * 0.12}), skin, {.rows = 4, .cols = 8});
  }
  k.lock(at(0.97, 0.1, 1), {0.5, 0.7, 0.3}, {.len = R * 0.62, .wide = R * 0.17, .thick = 0.2, .droop = 0.35, .flat = X, .skin = SkinAt(skin), .points = 6, .sink = "leaf", .belly = 0.5});
  k.cap();
}

List<WearDef> wardrobe() {
  const List<Str> KIN{"tyrant", "longneck", "hornface"};
  return {
      {.id = "tyrant-bones", .label = "Bone collar", .about = "Knuckle bones, teeth and feathers knotted on a red cord. Every one of them has a story, and it tells them all at once.", .slot = "neck",
       .channels = {{"cord", {.kind = "braid", .color = "#8c2f2a"}}, {"bone", {.kind = "plastic", .color = "#efe4c8"}}, {"feather", {.kind = "cloth", .color = "#2f7f86"}}, {"tip", {.kind = "cloth", .color = "#f0b04a"}}, {"knot", {.kind = "leather", .color = "#5c3524"}}},
       .for_ = KIN, .build = boneCollar},
      {.id = "tyrant-tailrings", .label = "Tail rings", .about = "Three broad rings of beaten brass, riveted, and a drop of turquoise from each. It hears itself coming.", .slot = "tail",
       .channels = {{"brass", {.kind = "metal", .color = "#c9973f"}}, {"dark", {.kind = "metal", .color = "#6b4a26"}}, {"stone", {.kind = "plastic", .color = "#3fa6a0"}}},
       .for_ = KIN, .build = tailRings},
      {.id = "tyrant-lantern", .label = "Tail lantern", .about = "A lantern on an iron crook, strapped where the tail is steadiest: for whoever walks behind.", .slot = "tail",
       .channels = {{"strap", {.kind = "leather", .color = "#6b3d26"}}, {"iron", {.kind = "metal", .color = "#4c4f55"}}, {"brass", {.kind = "metal", .color = "#c9973f"}}, {"glass", {.kind = "glass", .color = "#ffd98a", .opacity = 0.32}}, {"flame", {.kind = "glow", .color = "#ffb340"}}},
       .for_ = KIN, .build = tailLantern},
      {.id = "tyrant-cloth", .label = "Painted hide", .about = "A hide over the back with the whole hunt on it in ochre and soot: hands, herds, the sun, and somebody running.", .slot = "body",
       .channels = {{"hide", {.kind = "leather", .color = "#e0c696"}}, {"hem", {.kind = "braid", .color = "#7a4a2c"}}, {"ochre", {.kind = "cloth", .color = "#b04a26"}}, {"soot", {.kind = "cloth", .color = "#3a2a26"}}, {"strap", {.kind = "leather", .color = "#5c3524"}}, {"bone", {.kind = "plastic", .color = "#efe4c8"}}},
       .for_ = KIN, .build = paintedHide},
      {.id = "tyrant-warpaint", .label = "War paint", .about = "Bars of white and ochre over the ribs, rings round the tail and the neck, laid on with four fingers.", .slot = "body",
       .channels = {{"white", {.kind = "cloth", .color = "#f3ead2"}}, {"red", {.kind = "cloth", .color = "#b5382c"}}},
       .for_ = KIN, .build = warPaint},
      {.id = "tyrant-anklets", .label = "Anklets", .about = "Twisted bark cord round every ankle, with teeth and painted beads. They were loose teeth.", .slot = "feet",
       .channels = {{"cord", {.kind = "braid", .color = "#8a6238"}}, {"bead", {.kind = "plastic", .color = "#c8452e"}}, {"blue", {.kind = "plastic", .color = "#2f8f94"}}, {"tooth", {.kind = "plastic", .color = "#efe4c8"}}},
       .for_ = KIN, .build = anklets},
      {.id = "tyrant-eggshell", .label = "Eggshell hat", .about = "The half of the egg that was on top. Nobody has had the heart to say anything.", .slot = "head",
       .channels = {{"shell", {.kind = "plastic", .color = "#f1e6cc"}}, {"inside", {.kind = "plastic", .color = "#fbf5e4"}}, {"spot", {.kind = "plastic", .color = "#8fa89a"}}, {"leaf", {.kind = "cloth", .color = "#5f9a44"}}},
       .for_ = KIN, .build = eggshellHat},
  };
}

}  // namespace

}  // namespace fx::animals::dinosaurs

namespace fx {
void bring_animals_dinosaurs() {
  static const bool brought = (animals::registerWear(animals::dinosaurs::wardrobe()), true);
  (void)brought;
}
}  // namespace fx
