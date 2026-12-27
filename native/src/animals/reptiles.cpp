#include "reptiles.h"

#include "keep.h"

namespace fx::animals::reptiles {

using serpents::FINE;

namespace {

const Vec3 X(1, 0, 0), Y(0, 1, 0), Z(0, 0, 1);
/** A point put into a list of three numbers each. */
void put(Floats& all, int i, const Vec3& p) { all[i * 3] = float(p.x), all[i * 3 + 1] = float(p.y), all[i * 3 + 2] = float(p.z); }
void put(Floats& all, int i, double x, double y, double z) { all[i * 3] = float(x), all[i * 3 + 1] = float(y), all[i * 3 + 2] = float(z); }
V3 mix(const V3& p, const V3& q, double v) { return {lerp(p[0], q[0], v), lerp(p[1], q[1], v), lerp(p[2], q[2], v)}; }
const LegDef& legBy(const Skel& s, std::string_view id) {
  for (const LegDef& l : s.legs) if (l.id == id) return l;
  throw Refused("no leg by the name " + Str(id));
}
template <class T> List<T> reversed(List<T> l) { std::reverse(l.begin(), l.end()); return l; }

}  // namespace

ReptileSkel& rep(const Skel& s) { if (ReptileSkel* r = s.kept.find<ReptileSkel>()) return *r; throw Refused("this skeleton keeps no reptile's line (it was copied, or another made it)"); }

Skel sprawler(const ReptileBuild& b) {
  Skel s;
  ReptileSkel r;
  const List<Station>& L = b.line;
  const int many = int(L.size());
  const auto pts = mapped(L, [](const Station& q) { return Vec3(0, q.y, q.z); });
  const Curve c = curve(pts);
  Doubles len{0};
  for (int i = 1; i < many; i++) len.push_back(len[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const double long_ = r.long_ = len.back();
  const Curve width = curve(mapped(L, [&](const Station& q, int i) { return Vec3(len[i], q.w, 0); })), high = curve(mapped(L, [&](const Station& q, int i) { return Vec3(len[i], q.up, q.dn); }));
  // (`curve` goes by its own length: the widths are read at the place that is `s` along)
  const auto read = [](const Curve& f, double at) {
    double lo = 0, hi = 1;
    for (int i = 0; i < 22; i++) { const double m = (lo + hi) / 2; if (f(m).x < at) lo = m; else hi = m; }
    return f((lo + hi) / 2);
  };
  for (int i = 0; i <= FINE; i++) {
    const double at = double(i) / FINE, v = at * long_;
    const Vec3 w = read(width, v), h = read(high, v);
    r.girth.push_back({max(0.002, w.y), max(0.002, h.y), max(0.002, h.z)});
    const Vec3 p = c(at), d = c(max(0.0, at - 0.004)).sub(c(min(1.0, at + 0.004))).normalize(), x(1, 0, 0);
    r.fine.push_back({.p = p, .d = d, .u = Vec3().crossVectors(d, x).normalize(), .x = x});
  }
  for (const serpents::Place& q : r.fine) for (const Vec3& v : {q.p, q.d, q.u, q.x}) r.flat.push_back(v.x), r.flat.push_back(v.y), r.flat.push_back(v.z);
  for (int i = 0; i < many; i++) if (!L[i].bone.empty()) r.sOf[L[i].bone] = len[i];
  const auto need = [&](std::string_view n) -> V3 { for (const Station& q : L) if (q.bone == n) return {0, q.y, q.z}; throw Refused("no station for " + Str(n)); };
  List<Str> necks;
  for (const Station& q : L) if (startsWith(q.bone, "Neck")) necks.insert(necks.begin(), q.bone);
  const int nt = b.tail;
  const double t0 = r.sOf.at("Tail1");
  s.bone("Body", nullptr, need("Body")).bone("Loin", "Body", need("Loin")).bone("Hips", "Loin", need("Hips")).bone("Fore", "Body", need("Fore")).bone("Chest", "Fore", need("Chest"));
  for (size_t i = 0; i < necks.size(); i++) s.bone(necks[i], i ? necks[i - 1] : Str("Chest"), need(necks[i]));
  s.bone("Head", necks.back(), need("Head")).bone("Jaw", "Head", b.jaw).pair("Eye", "Head", b.eye).pair("Lid", "Head", b.eye);
  const auto tail = filled(nt, [](int i) { return "Tail" + std::to_string(i + 1); });
  for (int i = 0; i < nt; i++) { const double v = lerp(t0, long_, double(i) / nt); r.sOf[tail[i]] = v; s.bone(tail[i], i ? tail[i - 1] : Str("Hips"), r.place(v).p.toArray()); }
  // (a girdle of its own over each leg, which turns with it as a shoulder blade does)
  s.pair("Blade", "Chest", {b.arm.root[0] * 0.5, b.arm.root[1], b.arm.root[2]}).pair("Haunch", "Hips", {b.leg.root[0] * 0.5, b.leg.root[1], b.leg.root[2]});
  struct Joint { const char *name, *up; const V3& at; };
  for (const Joint& q : {Joint{"UpperArm", "Blade", b.arm.root}, Joint{"Forearm", "UpperArm", b.arm.mid}, Joint{"Hand", "Forearm", b.arm.end}, Joint{"Paw", "Hand", b.arm.ball}, Joint{"Thigh", "Haunch", b.leg.root}, Joint{"Shin", "Thigh", b.leg.mid}, Joint{"Foot", "Shin", b.leg.end}, Joint{"Toe", "Foot", b.leg.ball}}) s.pair(q.name, q.up, q.at);
  for (const int sg : {1, -1}) {
    const Str side = sg > 0 ? "Left" : "Right", q = sg > 0 ? "L" : "R";
    s.legs.push_back({.id = "F" + q, .side = sg, .kind = "fore", .bones = {side + "UpperArm", side + "Forearm", side + "Hand"}, .toe = side + "Paw", .fold = {1, 0.3}});
    s.legs.push_back({.id = "H" + q, .side = sg, .kind = "hind", .bones = {side + "Thigh", side + "Shin", side + "Foot"}, .toe = side + "Toe", .fold = {1, 0.7}});
  }
  s.roles = {.front = {"Fore", "Chest"}, .back = {"Loin", "Hips"}, .neck = necks, .head = "Head", .jaw = "Jaw", .tail = tail, .ears = {}, .eye = "Eye", .lid = "Lid", .wing = {}};
  r.spine = listOf<Str>(reversed(tail), "Hips", "Loin", "Body", "Fore", "Chest", necks);
  r.neckEnd = r.at("Chest");
  r.hip = r.at("Hips");
  r.tailAt = t0;
  serpents::keep(s, std::move(r));
  return s;
}

void along(Kit& k, const Str& part, double a, double b, const List<Str>& bones, int n, const AlongOptions& o) {
  const ReptileSkel& s = rep(k);
  const auto keys = filled(n, [&](int i) { const double v = lerp(a, b, double(i) / (n - 1)); const Vec3 q = s.place(v).p; const V3 r = s.wide(v); return TubeKey{{q.x, q.y, q.z}, o.wide ? o.wide(v, r) : r}; });
  k.flesh.tube({.part = part, .bones = bones, .keys = keys, .k = o.k, .e = o.e});
}
void trunk(Kit& k, const TrunkOptions& o) {
  const ReptileSkel& s = rep(k);
  const List<Str>&nk = k.skel.roles.neck, &t = k.skel.roles.tail;
  const int half = int(ceil(double(t.size()) * 0.45));
  const double lap = 0.035;
  along(k, "trunk", s.at("Chest") - lap, s.tailAt + lap, {nk[0], "Chest", "Fore", "Body", "Loin", "Hips", t[0]}, o.body, {.e = o.e});
  along(k, "neck", 0, s.at("Chest") + lap, listOf<Str>("Head", reversed(nk), "Chest", "Fore"), o.neck);
  along(k, "tail", s.tailAt - lap, s.at(t[half]) + lap, listOf<Str>("Loin", "Hips", List<Str>(t.begin(), t.begin() + half + 1)), o.tail);
  along(k, "tail", s.at(t[half]) - lap * 0.6, s.long_, List<Str>(t.begin() + half - 1, t.end()), o.tail);
}
std::array<V3, 2> toeLine(const V3& ball, const Toe& t, double back) {
  const double a = t.way * DEG, dx = sin(a), dz = cos(a);
  return {V3{ball[0] - dx * t.long_ * back, ball[1], ball[2] - dz * t.long_ * back}, V3{ball[0] + dx * t.long_, t.r * 0.95, ball[2] + dz * t.long_}};
}
void limb(Kit& k, const Str& kind, const LimbLook& o, double join) {
  Flesh& f = k.flesh;
  const bool arm = kind == "arm";
  const List<Str> names = arm ? List<Str>{"LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw"} : List<Str>{"LeftThigh", "LeftShin", "LeftFoot", "LeftToe"};
  const Str girdle = arm ? "LeftBlade" : "LeftHaunch";
  const V3 a = k.j(names[0]), b = k.j(names[1]), c = k.j(names[2]), d = k.j(names[3]);
  const V2 r0 = o.r[0], r1 = o.r[1], r2 = o.r[2], r3 = o.r[3];
  f.both([&] {
    f.limb(kind, join, [&] {
      const V3 inn = mix(k.j(girdle), a, 0.35);
      f.tube({.part = kind, .bones = {girdle, names[0], names[1], names[2]}, .keys = {{inn, r0}, {a, r0}, {mix(a, b, 0.5), {(r0[0] + r1[0]) * 0.52, (r0[1] + r1[1]) * 0.52}}, {b, r1}, {mix(b, c, 0.32), r2}, {mix(b, c, 0.72), {lerp(r2[0], r3[0], 0.8), lerp(r2[1], r3[1], 0.8)}}, {c, r3}}, .k = 0.012, .side = {0, 0, 1}});
      const double pw = o.palm[0], ph = o.palm[1];
      f.tube({.part = kind + "Foot", .bones = {names[2], names[3]}, .keys = {{c, {r3[0] * 0.95, r3[1] * 0.9}}, {mix(c, d, 0.6), {pw * 0.8, ph * 1.15}}, {d, {pw, ph}}}, .k = 0.012});
      for (const Toe& t : o.toes) {
        const auto way = toeLine(d, t);
        const V3 &p = way[0], &q = way[1], m = mix(p, q, 0.62);
        f.tube({.part = "toe", .bones = {names[3]}, .keys = {{p, t.r}, {{m[0], max(m[1], t.r * 1.02), m[2]}, t.r * 0.92}, {q, o.pad ? t.r * 0.8 : t.r * 0.72}}, .k = 0.005});
        if (o.pad) f.ball({.part = "pad", .bone = names[3], .at = {q[0], t.r * 0.62, q[2]}, .r = {t.r * o.pad, t.r * 0.62, t.r * o.pad}, .k = 0.004});
      }
      // the web between them
      if (o.web) for (size_t i = 0; i + 1 < o.toes.size(); i++) {
        const auto way = toeLine(d, o.toes[i]);
        const V3 &p = way[0], &q = way[1], q2 = toeLine(d, o.toes[i + 1])[1], e = mix(q, q2, 0.5);
        f.tube({.part = "web", .bones = {names[3]}, .keys = {{p, {pw * 0.4, ph * 0.5}}, {mix(p, e, o.web), {q[0] == q2[0] ? 0.01 : hypot(q[0] - q2[0], q[2] - q2[2]) * 0.34, 0.0055}}}, .k = 0.004});
      }
    });
  });
}
void clawed(Kit& k, std::string_view kind, const List<Toe>& toes, double len, double r, int skip) {
  const Str bone = kind == "arm" ? "Paw" : "Toe";
  const V3 d = k.j("Left" + bone);
  for (int i = 0; i < int(toes.size()) - skip; i++) {
    const Toe& t = toes[i];
    const auto way = toeLine(d, t);
    const Vec3 a = v3(way[0]), b = v3(way[1]), w = b.clone().sub(a).setY(0).normalize(), at = b.clone().addScaledVector(w, t.r * 0.35);
    k.claws(bone, {{at.x, t.r * 1.05, at.z}}, len, r, {.drop = 0.55, .ahead = {w.x, 0.1, w.z}});
  }
}

Upon skinAt(Kit& k, double s, double round, bool trunkOnly) {
  const serpents::Place q = rep(k).place(s);
  const V3 w = rep(k).wide(s);
  const double a = round * DEG;
  const Vec3 dir = q.x.clone().multiplyScalar(sin(a) * w[0]).addScaledVector(q.u, cos(a) * (cos(a) > 0 ? w[1] : w[2]));
  const double far = dir.length() * 1.6 + 0.05;
  const Opt<Vec3> hit = k.flesh.hit(q.p, dir, far, trunkOnly);
  const Vec3 p = hit ? *hit : q.p.clone().add(dir);
  return {p, k.flesh.normal(p, {}, trunkOnly), q.d};
}
void face(Sink& s, const Vec3& a, const Vec3& b, const Vec3& c, const Skin& skin, const Vec3& out) {
  const Vec3 way = Vec3().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
  if (!(way.lengthSq() > 0.5)) return;
  const bool f = way.dot(out) < 0;
  const Vec3 n = way.clone().multiplyScalar(f ? -1 : 1);
  const int i = s.count();
  for (const Vec3* p : {&a, f ? &c : &b, f ? &b : &c}) s.vertex(*p, n, p->x * 4 + p->y * 2, p->z * 4, skin);
  s.idx.push_back(i), s.idx.push_back(i + 1), s.idx.push_back(i + 2);
}
void plate(Kit& k, Sink& sink, const Upon& at, double long_, double wide, double high, const PlateOptions& o) {
  const Vec3 n = at.n, d = at.d.clone().addScaledVector(n, -at.d.dot(n)).normalize(), x = Vec3().crossVectors(n, d).normalize();
  const Skin sk = o.skin ? *o.skin : k.skinAt(at.p);
  const double sunk = o.sunk;
  const auto q = [&](double a, double b, double h) -> Vec3 { return at.p.clone().addScaledVector(x, a * wide * 0.5).addScaledVector(d, b * long_ * 0.5).addScaledVector(n, h - sunk); };
  // (a border that lies a little higher than the skin, then up to the keel)
  const Vec3 rim[8] = {q(-0.78, 1, 0), q(0.78, 1, 0), q(1, 0.55, 0), q(1, -0.7, 0), q(0.7, -1, 0), q(-0.7, -1, 0), q(-1, -0.7, 0), q(-1, 0.55, 0)};
  const double e = sunk + min(high * 0.35, 0.006);
  const Vec3 up[8] = {q(-0.66, 0.84, e), q(0.66, 0.84, e), q(0.84, 0.46, e), q(0.84, -0.6, e), q(0.56, -0.86, e), q(-0.56, -0.86, e), q(-0.84, -0.6, e), q(-0.84, 0.46, e)};
  const Vec3 k0 = q(0, 0.7, e + high * 0.25), k1 = q(o.lean, o.peak, sunk + high), k2 = q(o.lean * 0.5, -0.86, e + high * 0.3);
  for (int i = 0; i < 8; i++) { const int j = (i + 1) % 8; const Vec3 out = up[i].clone().sub(at.p); face(sink, rim[i], rim[j], up[j], sk, out); face(sink, rim[i], up[j], up[i], sk, out); }
  const Vec3* ring[8] = {&k0, &k0, &k1, &k1, &k2, &k1, &k1, &k0};
  for (int i = 0; i < 8; i++) face(sink, up[i], up[(i + 1) % 8], *ring[i], sk, n);
  face(sink, up[2], k0, k1, sk, n);
  face(sink, up[7], k0, k1, sk, n);
  face(sink, up[4], k1, k2, sk, n);
  face(sink, up[5], k1, k2, sk, n);
}
void blade(Kit& k, Sink& sink, const Upon& at, double long_, double thick, double high, const BladeOptions& o) {
  const Vec3 n = at.n, d = at.d, x = Vec3().crossVectors(n, d).normalize();
  const Skin sk = o.skin ? *o.skin : k.skinAt(at.p);
  const double lean = o.lean;
  const auto q = [&](double a, double b, double h) -> Vec3 { return at.p.clone().addScaledVector(x, a).addScaledVector(d, b).addScaledVector(n, h - o.sunk); };
  const Vec3 f = q(0, long_ * 0.55, 0), b = q(0, -long_ * 0.55, 0), l = q(thick, -long_ * 0.05, 0), r = q(-thick, -long_ * 0.05, 0), tip = q(0, -long_ * lean, high), ml = q(thick * 0.55, -long_ * 0.18, high * 0.5), mr = q(-thick * 0.55, -long_ * 0.18, high * 0.5), mf = q(0, long_ * 0.2, high * 0.55), mb = q(0, -long_ * 0.52, high * 0.5);
  const auto side = [&](const Vec3& m, const Vec3& base, const Vec3& out) { face(sink, f, base, m, sk, out); face(sink, f, m, mf, sk, out); face(sink, mf, m, tip, sk, out); face(sink, base, b, m, sk, out); face(sink, b, mb, m, sk, out); face(sink, mb, tip, m, sk, out); };
  side(ml, l, x);
  side(mr, r, x.clone().negate());
}

// ---- what they wear ------------------------------------------------------------------------------------------------------------------------------
void yields(Kit& k, const List<Str>& kinds) {
  const auto was = k.pressBy;
  k.pressBy = [&k, was, kinds](const List<Vec3>& pts, double near, const PressOptions& o) {
    if (was) was(pts, near, o); else k.ownPress(pts, near, o);
    if (!k.fur || pts.empty()) return;
    const double r = near + 0.014, tall = 0.13;
    Vec3 low(INF, INF, INF), high = low.clone().negate(), p;
    for (const Vec3& q : pts) low.min(q), high.max(q);
    low.addScalar(-tall);
    high.addScalar(tall);
    const auto within = [&](const Vec3& of, double far) { for (const Vec3& e : pts) if (e.distanceToSquared(of) < far) return true; return false; };
    for (const Kit::Tag& t : k.tags) {
      Sink* s = includes(kinds, t.on) ? Kit::drawnIn(*k.fur, t.sink) : nullptr;
      if (s) for (int i = t.from; i < t.to; i++) {
        p.fromArray(s->pos, i * 3);
        if (p.x < low.x || p.y < low.y || p.z < low.z || p.x > high.x || p.y > high.y || p.z > high.z) continue;
        // (near the cloth itself, or so high over it that only its foot is under it)
        const bool by = within(p, r * r);
        if (!by && !within(p, tall * tall)) continue;
        Onto q = k.flesh.onto(p);
        if (!by && !within(q.p, pow(0.036, 2))) continue;
        q.p.addScaledVector(q.n, -0.005).toArray(s->pos, i * 3);
      }
    }
  };
}
Edge onSkin(Kit& k, double s, double round, double off) {
  Upon q = skinAt(k, s, round);
  const Skin skin = k.trunkAt(q.p);
  q.p.addScaledVector(q.n, off);
  return {q, skin};
}
List<List<Edge>> rug(Kit& k, std::string_view channel, double a, double b, const Of<double(double f, int side)>& to, const RugOptions& o) {
  const double off = o.off, thick = o.thick;
  const int R = o.rows ? o.rows : max(4, k.n(round((b - a) / 0.026))), C = k.n(o.cols);
  const bool whole = to.isValue() && to.value() == 180;
  const auto grid = filled(R + 1, [&](int i) {
    return filled(C + 1, [&](int j) { const double f = double(i) / R, e = (double(j) / C) * 2 - 1; return onSkin(k, lerp(a, b, f), e * to(f, e >= 0 ? 1 : -1), off + (o.fold ? o.fold(f, e) : 0)); });
  });
  List<Vec3> all;
  for (const auto& row : grid) for (const Edge& q : row) all.push_back(q.p);
  k.press(all, o.press);
  for (const int side : {1, -1}) {
    Floats P((R + 1) * (C + 1) * 3), H(P.size());
    for (int i = 0; i <= R; i++) for (int j = 0; j <= C; j++) {
      const Edge& q = grid[i][j];
      const int n = i * (C + 1) + j;
      const double l = side > 0 ? thick : 0;
      put(P, n, q.p.x + q.n.x * l, q.p.y + q.n.y * l, q.p.z + q.n.z * l);
      put(H, n, q.n.x * side, q.n.y * side, q.n.z * side);
    }
    addGrid(k.sink(channel), R + 1, C + 1, P, [&](int i, int j) -> const Skin& { return grid[i][j].skin; }, {.hint = &H});
  }
  const double r = o.hemR ? *o.hemR : thick * (!o.hem.empty() ? 1.05 : 0.6);
  const auto edging = [&](const List<const Edge*>& e) {
    const int n = int(e.size());
    sweep(k.sink(!o.hem.empty() ? std::string_view(o.hem) : channel), mapped(e, [&](const Edge* q) { return q->out(thick * 0.5); }), r, [&](const Vec3&, double f) { return e[int(round(f * n)) % n]->skin; }, {.closed = true, .cols = 6});
  };
  if (whole) for (const int i : {0, R}) edging(filled(C, [&](int j) { return &grid[i][j]; }));
  else {
    List<const Edge*> rim;
    for (int i = 0; i <= R; i++) rim.push_back(&grid[i][0]);
    for (int j = 1; j <= C; j++) rim.push_back(&grid[R][j]);
    for (int i = R - 1; i >= 0; i--) rim.push_back(&grid[i][C]);
    for (int j = C - 1; j >= 1; j--) rim.push_back(&grid[0][j]);
    edging(rim);
  }
  return mapped(grid, [&](const List<Edge>& row) { return mapped(row, [&](const Edge& q) { return q.to(q.out(thick)); }); });
}
List<Edge> line(Kit& k, const List<V2>& at, double off, int n) {
  const Curve c = curve(mapped(at, [](const V2& q) { return Vec3(q[0], q[1] / 200, 0); }));
  const int many = n ? n : int(at.size()) * 4;
  return filled(many + 1, [&](int i) { const Vec3 q = c(double(i) / many); return onSkin(k, q.x, q.y * 200, off); });
}
void belt(Kit& k, std::string_view channel, const List<Edge>& e, double wide, double thick, bool closed) {
  constexpr V2 prof[] = {{-1, 0}, {-1, 0.75}, {-0.84, 1}, {0.84, 1}, {1, 0.75}, {1, 0}};
  const int N = int(e.size()), m = int(std::size(prof));
  // (rows and columns turned, so that it may be closed along its length)
  Floats T(N * m * 3), G(T.size());
  for (int i = 0; i < N; i++) {
    const Edge& c = e[i];
    const Vec3 d = e[closed ? (i + 1) % N : min(N - 1, i + 1)].p.clone().sub(e[closed ? (i + N - 1) % N : max(0, i - 1)].p), x = Vec3().crossVectors(c.n, d).normalize();
    for (int j = 0; j < m; j++) {
      const double a = prof[j][0], h = prof[j][1];
      put(T, j * N + i, c.p.clone().addScaledVector(x, a * wide * 0.5).addScaledVector(c.n, h * thick));
      put(G, j * N + i, c.n.clone().addScaledVector(x, a * (abs(a) > 0.9 ? 1.5 : 0.2)));
    }
  }
  addGrid(k.sink(channel), m, N, T, [&](int, int i) -> const Skin& { return e[i].skin; }, {.closed = closed, .hint = &G});
}
Mat4 frame(const Pt& p, const Pt& y, const Pt& z, double scale) {
  const Vec3 up = v3(y).normalize(), ahead = v3(z), x = Vec3().crossVectors(up, ahead).normalize();
  return Mat4().makeBasis(x, up, Vec3().crossVectors(x, up)).scale(Vec3(scale, scale, scale)).setPosition(v3(p));
}
void lathed(Kit& k, std::string_view channel, const List<V2>& prof, const Mat4& m, const SkinAt& skin, double cols, Fn<void(Vec3& p, double a, int i)> warp) {
  lathe(k.sink(channel), prof, m, skin, {.cols = k.n(cols), .warp = std::move(warp)});
}
void loop(Kit& k, std::string_view channel, const Mat4& m, double R, const Girth& r, const SkinAlong& skin, int n, double tall) {
  sweep(k.sink(channel), filled(n, [&](int i) { const double a = (double(i) / n) * TAU; return Vec3(Vec3(cos(a) * R, 0, sin(a) * R * tall).applyMatrix4(m)); }), r, skin, {.closed = true, .cols = 7});
}
void stitch(Kit& k, std::string_view channel, const List<Edge>& e, double r, int every) {
  for (int i = 0; i + 1 < int(e.size()); i += every) k.cord(channel, {e[i].p, e[i].p.clone().lerp(e[i + 1].p, 0.4).addScaledVector(e[i].n, r * 0.5), e[i].p.clone().lerp(e[i + 1].p, 0.8)}, r, e[i].skin, {.cols = 4});
}
void fringe(Kit& k, const Str& channel, const List<Edge>& e, const Fn<Vec3(const Edge& q, int i)>& way, double len, double r) {
  for (int i = 0; i < int(e.size()); i++) {
    const Edge& q = e[i];
    const Vec3 to = way(q, i);
    k.lock(q.p, to, {.len = len * (0.9 + 0.2 * ((i * 7) % 5) / 5), .wide = r, .thick = 0.8, .droop = 0.15, .flat = Vec3().crossVectors(q.n, to), .skin = q.skin, .sink = channel, .belly = 0.7});
  }
}
void cuffs(Kit& k, std::string_view channel, const List<Str>& which, int bone, double f, const CuffOptions& o) {
  for (const Str& w : which) k.sides([&](int, const Str& side) {
    const Str names[3] = {side + (w == "arm" ? "UpperArm" : "Thigh"), side + (w == "arm" ? "Forearm" : "Shin"), side + (w == "arm" ? "Hand" : "Foot")};
    const Vec3 a = v3(k.j(names[bone])), b = v3(k.j(names[bone + 1]));
    const Skin sk = k.on(names[bone]);
    StrapOptions s{.wide = o.wide, .thick = o.thick, .cols = 16, .limbs = true, .round = o.round, .skin = [sk](const Vec3&) { return sk; }};
    if (o.off) s.off = *o.off;
    k.strap(channel, a.clone().lerp(b, f), b.clone().sub(a), s);
  });
}

// ---- its skin, drawn -----------------------------------------------------------------------------------------------------------------------------
Skel remember(const Traits& t, Skel s) {
  ReptileSkel r = rep(s);
  r.bones = s;
  keep(t, std::move(r));
  return s;
}
const ReptileSkel& painted(const Traits& t, Skel (*make)(const Traits& t)) {
  if (const ReptileSkel* s = recall<ReptileSkel>(t)) return *s;
  make(t);
  return *recall<ReptileSkel>(t);
}

// ---- how it moves --------------------------------------------------------------------------------------------------------------------------------
void ease(APose& p, const ClipContext& a, double run) {
  const Manner& m = a.manner;
  p.neck({.up = orElse(m.neck, 0)}).head({.up = orElse(m.head, 0)}).tail({.up = lerp(orElse(m.tail, 0), orElse(m.tailRun, 0), run), .curl = orElse(m.curl, 0) * (1 - 0.4 * run)});
}
APose& wind(APose& p, double u, const Winding& w) {
  const List<Str>&neck = p.skel.roles.neck, &tail = p.skel.roles.tail;
  const auto c = [&](double at) { return cos(TAU * (u - at)); };
  const double front = w.girdle * c(0), hips = w.girdle * c(0.5), mid = orElse(w.mid, w.girdle * 0.4) * c(0.25), T = orElse(w.tail, w.girdle * 1.6);
  p.left += mid;
  p.turn("Fore", 0, (front - mid) * 0.5).turn("Chest", 0, (front - mid) * 0.5).turn("Loin", 0, (hips - mid) * 0.5).turn("Hips", 0, (hips - mid) * 0.5);
  double was = front;
  const double head = w.head * w.girdle * c(-0.08);
  const int all = int(neck.size()) + 1;
  for (int i = 0; i < all; i++) { const double h = lerp(front, head, double(i + 1) / all); p.turn(i + 1 < all ? neck[i] : p.skel.roles.head, 0, h - was); was = h; }
  was = hips;
  for (size_t i = 0; i < tail.size(); i++) { const double f = double(i + 1) / double(tail.size()), h = lerp(w.girdle, T, pow(f, 0.8)) * c(0.5 + w.turns * f); p.turn(tail[i], 0, h - was); was = h; }
  return p;
}
APose& bow(APose& p, double left, double tail) {
  p.turn("Fore", 0, left * 0.25).turn("Chest", 0, left * 0.25).turn("Loin", 0, -left * 0.25).turn("Hips", 0, -left * 0.25);
  return p.tail({.sweep = tail});
}
void place(APose& p, const ClipContext& a, std::string_view id, const V3& at, double k, const LegSet& more) {
  const LegDef& l = legBy(p.skel, id);
  const Vec3 r = p.skel.at[0], ball = p.skel.where(l.toe);
  Vec3 v(at[0] * l.side - r.x, at[1] - r.y, at[2] - r.z);
  v.applyAxisAngle(Z, p.roll * DEG).applyAxisAngle(X, -p.up * DEG).applyAxisAngle(Y, p.left * DEG).add(r);
  p.shift(id, {.out = k * (((v.x + p.x * a.L - ball.x) * l.side) / a.L), .up = k * ((v.y - ball.y) / a.L + p.y), .ahead = k * ((v.z - ball.z) / a.L + p.z)});
  p.leg(id, more);
}
void trail(APose& p, const ClipContext& a, double k, const TrailWay& o) {
  for (const Str& id : o.ids) {
    const LegDef& l = legBy(p.skel, id);
    const Vec3 h = p.skel.where(l.bones[0]), m = p.skel.where(l.bones[1]), e = p.skel.where(l.bones[2]), b = p.skel.where(l.toe);
    const double long_ = (h.distanceTo(m) + m.distanceTo(e) + e.distanceTo(b)) * o.back;
    place(p, a, id, {abs(h.x) + long_ * o.out, h.y - long_ * o.down, h.z - long_ * 0.92}, k, {.flat = k, .toe = 150 * k});
  }
}
void flop(APose& p, const ClipContext& a, double k, double chin) {
  p.lie = max(p.lie, smoothstep(0, 1, k));
  p.sink = 0.03 * k;
  p.shift("F", {.out = 0.12 * k, .ahead = -0.1 * k}).shift("H", {.out = 0.16 * k, .ahead = 0.05 * k});
  if (chin != 0) rest(p, a, k * chin);
}
void rest(APose& p, const ClipContext& a, double k) {
  const Skel& of = p.skel;
  const ReptileSkel& s = rep(of);
  const V3 h = of.j("Head"), n = of.j(of.roles.neck[0]);
  const double b = s.place(s.at("Body")).p.y - s.wide(s.at("Body"))[2], over = h[1] - s.note("chin", 0.08) - b, deg = asin(clamp(over / hypot(h[1] - n[1], h[2] - n[2]), -0.9, 0.9)) / DEG;
  p.neck({.up = -(deg + orElse(a.manner.neck, 0)) * k}).head({.up = (deg + s.note("chinUp") - orElse(a.manner.head, 0)) * k});
}
void prop(APose& p, double k, double up) {
  p.up += up * k;
  p.lie = max(p.lie, smoothstep(0, 1, k));
  p.sink = 0.03 * k;
  p.shift("F", {.out = -0.25 * k, .ahead = 0.1 * k}).shift("H", {.out = 0.1 * k, .ahead = 0.3 * k});
  p.neck({.up = -up * 0.3 * k}).head({.up = -up * 0.4 * k});
}
void rear(APose& p, const ClipContext& a, double deg) {
  const Vec3 h = p.skel.where("Hips").clone().sub(p.skel.at[0]), v = h.clone().applyAxisAngle(X, -deg * DEG);
  p.up += deg;
  p.y += (h.y - v.y) / a.L;
  p.z += (h.z - v.z) / a.L;
}
void over(APose& p, double k) {
  p.roll += 176 * k;
  p.lie = max(p.lie, smoothstep(0, 0.3, k));
  // (over the leg that is under it on the way)
  const double m = pow(max(0.0, sin(PI * pow(clamp(k, 0, 1), 0.7))), 0.7);
  p.sink = 0.02 - 0.7 * m;
  p.turn("RightHaunch", 0, -46 * m, -34 * m).turn("RightBlade", 0, -40 * m, -34 * m);
  // (the ones it rolls over are drawn up under it first)
  const double f = smoothstep(0, 0.36, k), r = smoothstep(0, 0.14, k);
  p.leg("FL", {.splay = 0, .free = f, .joints = {6, 18, -8, -26}});
  p.leg("FR", {.splay = 0, .free = r, .joints = {-4 - 74 * m, -14, 10, -34}});
  p.leg("HL", {.splay = 0, .free = f, .joints = {-8, 10, 6, -20}});
  p.leg("HR", {.splay = 0, .free = r, .joints = {10 - 78 * m, -20, -6, -30}});
  // (its tail, which goes down as it stands, would now go up)
  p.tail({.curl = 30 * smoothstep(0.5, 1, k)});
}

namespace {

/** How this one winds as it walks and as it runs. */
const ReptileSkel::Winds& windOf(const APose& p) { return rep(p.skel).winds; }
void asleep(APose& p, double k) {
  p.shift("HL", {.out = 0.1 * k, .ahead = -0.35 * k}).shift("FR", {.out = 0.1 * k, .ahead = -0.5 * k});
  p.head({.tilt = 4 * k});
}
void turning(APose& p, double u, const ClipContext& a, int way) {
  ease(p, a);
  stride(p, a.gaits["walk"], u, {.much = 0.5, .turn = double(way)});
  bow(p, 24 * way, 30 * way);
  p.neck({.left = 10.0 * way}).head({.left = 10.0 * way});
  p.tail({.wave = 5, .at = u, .turns = 0.6});
}

}  // namespace

const Clips& SPRAWL() {
  using A = ClipContext;
  static const Clips all = {
    {"Idle", clip("Stand", "stand", 7, true, [](APose& p, double t, double u, const A& a) {
      ease(p, a);
      const double s = wave(u);
      p.x += 0.05 * s;
      p.roll -= 1.2 * s;
      p.breathe(u * 3, 1.1);
      bow(p, 5 * wave(u + 0.1), 16 * wave(u - 0.12));
      p.tail({.wave = 3.5, .at = u * 2, .turns = 0.7});
      p.neck({.up = 3 * hold(t, 2.4, 3, 4.4, 5.2), .left = 7 * wave(u + 0.18)}).head({.left = 5 * wave(u + 0.14), .tilt = 3 * wave(u + 0.4)});
      p.jaw(3 * hold(t, 4.6, 4.9, 5.2, 5.8));
      p.blink(blinks(t, 1.4, 4.1, 4.4));
    })},
    {"LookAround", clip("Look about", "stand", 7, true, [](APose& p, double t, double u, const A& a) {
      ease(p, a);
      const double l = keys(t, {{0, 0}, {0.8, 0}, {1.6, 40}, {2.9, 36}, {3.9, -32}, {5.2, -42}, {6.2, 0}, {7, 0}}), up = keys(t, {{0, 0}, {1.6, 8}, {3.3, 1}, {5, 9}, {7, 0}});
      p.y += 0.06 * hold(t, 0.4, 1.4, 5.6, 6.8);
      bow(p, l * 0.35, -l * 0.4);
      p.neck({.up = up * 0.7, .left = l * 0.42}).head({.up = up * 0.4, .left = l * 0.4, .tilt = l * 0.12});
      p.breathe(u * 3, 0.9);
      p.look(l * 0.3 * hold(t, 0.8, 1.1, 1.5, 2.1));
      p.tail({.wave = 3, .at = u * 2, .turns = 0.6});
      p.blink(blinks(t, 1.0, 3.4, 5.6));
    })},
    {"Alert", clip("Raise itself", "stand", 4, true, [](APose& p, double t, double u, const A& a) {
      ease(p, a);
      p.y += 0.22;
      p.up += 4;
      p.neck({.up = 12, .left = 5 * wave(u)}).head({.up = -10, .left = 5 * wave(u + 0.05), .tilt = 5 * hold(t, 1.5, 1.7, 2.6, 2.9)});
      p.shift("*", {.out = -0.12});
      p.breathe(u * 3, 0.8);
      p.tail({.up = 3, .wave = 3, .at = u, .turns = 0.6});
      p.look(12 * hold(t, 1.4, 1.5, 2.4, 2.5));
      p.blink(blinks(t, 3.1));
    })},
    {"Walk", clip("Walk", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      ease(p, a, 0.4);
      stride(p, a.gaits["walk"], u);
      wind(p, u, windOf(p).walk);
      p.level(0.6);
    })},
    {"Trot", clip("Hurry", "move", "trot", true, [](APose& p, double, double u, const A& a) {
      ease(p, a, 0.7);
      stride(p, a.gaits["trot"], u);
      Winding w = windOf(p).walk;
      w.girdle = w.girdle * 1.1;
      wind(p, u, w);
      p.neck({.up = 4});
      p.level(0.6);
    })},
    {"Canter", clip("Gallop", "move", "canter", true, [](APose& p, double, double u, const A& a) {
      ease(p, a, 1);
      stride(p, a.gaits["canter"], u);
      p.neck({.up = 4});
      p.level(0.75);
      p.jaw(10 + 3 * wave(u));
      p.tail({.up = 2 + 5 * wave(u + 0.2), .at = u, .turns = 0.4, .dip = 1.6});
    })},
    {"Run", clip("Run", "move", "gallop", true, [](APose& p, double, double u, const A& a) {
      ease(p, a, 1);
      stride(p, a.gaits["gallop"], u);
      wind(p, u, windOf(p).run);
      p.neck({.up = 6});
      p.level(0.7);
      p.jaw(8);
    })},
    {"WalkBack", clip("Walk backward", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      ease(p, a);
      stride(p, a.gaits["walk"], 1 - u, {.much = 0.5});
      Winding w = windOf(p).walk;
      w.girdle = w.girdle * 0.6, w.tail = orElse(w.tail, 20) * 0.6;
      wind(p, 1 - u, w);
      p.neck({.up = 4});
      p.level(0.6);
    }, {.speed = -0.5})},
    {"TurnLeft", clip("Turn on the spot, left", "move", "walk", true, [](APose& p, double, double u, const A& a) { turning(p, u, a, 1); })},
    {"TurnRight", clip("Turn on the spot, right", "move", "walk", true, [](APose& p, double, double u, const A& a) { turning(p, u, a, -1); })},
    {"Sneak", clip("Creep", "move", "stalk", true, [](APose& p, double, double u, const A& a) {
      ease(p, a, 0.3);
      stride(p, a.gaits["stalk"], u);
      rest(p, a, 0.55);
      Winding w = windOf(p).walk;
      w.girdle = w.girdle * 0.75, w.tail = orElse(w.tail, 20) * 0.7;
      wind(p, u, w);
      p.blink(0.2);
    })},
    // (as `HUNTING` has it for those that stand over their feet)
    {"SneakFast", clip("Creep up fast", "move", "slink", true, [](APose& p, double, double u, const A& a) {
      ease(p, a, 0.6);
      stride(p, a.gaits["slink"], u);
      rest(p, a, 0.55);
      Winding w = windOf(p).walk;
      w.tail = orElse(w.tail, 20) * 0.8;
      wind(p, u, w);
    })},
    {"Jump", clip("Leap", "move", 1.2, false, [](APose& p, double t, double, const A& a) {
      ease(p, a, 1);
      const double c = hold(t, 0, 0.28, 0.32, 0.46), v = clamp((t - 0.42) / 0.36, 0, 1), rise = 4 * v * (1 - v), air = hold(t, 0.4, 0.48, 0.72, 0.8), land = hold(t, 0.74, 0.86, 0.92, 1.2);
      p.y += -0.22 * c + 0.8 * rise - 0.18 * land;
      p.z += -0.25 * c;
      p.up += -3 * c + keys(t, {{0.3, 0}, {0.46, 15}, {0.62, 3}, {0.78, -8}, {0.95, -1}, {1.2, 0}});
      p.spine({.arch = 8 * c - 10 * hold(t, 0.4, 0.5, 0.56, 0.72) + 8 * land});
      p.neck({.up = 8 * air}).level(0.4);
      p.jaw(16 * air);
      for (const LegDef& l : p.skel.legs) {
        const Vec3 b = p.skel.where(l.toe);
        const bool fore = l.kind == "fore";
        const double reachOut = fore ? 0.05 * a.L : -0.6 * a.L * hold(t, 0.4, 0.5, 0.58, 0.76);
        if (air > 0) place(p, a, l.id, {abs(b.x) * 0.92, b.y - 0.1 * a.L, b.z + reachOut + (fore ? 0.35 * a.L * v : 0)}, air, {.flat = 1 - 0.5 * air, .curl = 20 * air});
      }
      p.tail({.wave = 8 * air, .at = t * 1.5, .turns = 0.6});
    }, {.marks = {{"leap", 0.42}, {"land", 0.78}}})},
    {"Swim", clip("Swim", "water", 1.5, true, [](APose& p, double, double u, const A& a) {
      p.through = true;
      afloat(p, a, 5);
      wind(p, u, {.girdle = 9, .mid = 5, .tail = 46, .turns = 0.95, .head = 0.15});
      p.roll += 3 * wave(u + 0.1);
      trail(p, a);
    }, {.speed = 2.6})},

    {"SitDown", clip("Prop itself up", "rest", 1.4, false, [](APose& p, double t, double, const A& a) { ease(p, a), prop(p, keys(t, {{0, 0}, {1, 1.05}, {1.4, 1}})); }, {.into = "Sit"})},
    {"Sit", clip("Propped up", "rest", 5, true, [](APose& p, double t, double u, const A& a) {
      ease(p, a);
      prop(p, 1);
      p.breathe(u * 3);
      bow(p, 5 * wave(u + 0.1), 18 + 10 * wave(u - 0.1));
      p.neck({.up = 4 * hold(t, 1.5, 2, 3.4, 4), .left = 10 * wave(u)}).head({.left = 8 * wave(u - 0.04), .tilt = 5 * wave(u + 0.3)});
      p.blink(blinks(t, 0.9, 2.9, 4.2));
    })},
    {"StandUp", clip("Stand up again", "rest", 1.1, false, [](APose& p, double t, double, const A& a) { ease(p, a), prop(p, keys(t, {{0, 1}, {0.8, -0.04}, {1.1, 0}})); }, {.into = "Idle"})},
    {"LieDown", clip("Lie down", "rest", 1.7, false, [](APose& p, double t, double, const A& a) {
      ease(p, a);
      const double k = keys(t, {{0.1, 0}, {1.1, 0.96}, {1.7, 1}});
      flop(p, a, k, ramp(t, 0.6, 1.6));
      p.up += 4 * hold(t, 0.1, 0.5, 0.7, 1.2);
      bow(p, 6 * ramp(t, 0.4, 1.5), 22 * ramp(t, 0.3, 1.7));
    }, {.into = "Lie"})},
    {"Lie", clip("Lie", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      ease(p, a);
      flop(p, a, 1, 1 - 0.5 * hold(t, 2.6, 3.2, 4.4, 5.2));
      p.breathe(u * 2, 1.2);
      bow(p, 6, 22 + 7 * wave(u));
      p.neck({.left = 9 * hold(t, 2.8, 3.4, 4.2, 5)});
      p.blink(blinks(t, 0.9, 2.5, 5.2));
    })},
    {"FallAsleep", clip("Fall asleep", "rest", 2.6, false, [](APose& p, double t, double, const A& a) {
      ease(p, a);
      flop(p, a, 1, 1 - 0.3 * hold(t, 0.5, 0.9, 1.1, 1.8));
      bow(p, 6 + 6 * ramp(t, 0.4, 2.4), 22 + 24 * ramp(t, 0.3, 2.6));
      p.blink(keys(t, {{0, 0}, {0.6, 0.7}, {1, 0.3}, {1.8, 1}}));
      asleep(p, ramp(t, 1, 2.6));
    }, {.into = "Sleep"})},
    {"Sleep", clip("Sleep", "rest", 5, true, [](APose& p, double, double u, const A& a) {
      ease(p, a);
      flop(p, a, 1);
      p.breathe(u, 1.8);
      bow(p, 12, 46 + 2 * wave(u));
      p.blink(1);
      asleep(p, 1);
    })},
    {"GetUp", clip("Get up", "rest", 1.5, false, [](APose& p, double t, double, const A& a) {
      ease(p, a);
      const double k = 1 - ramp(t, 0.15, 1.2);
      flop(p, a, k);
      p.up += 6 * hold(t, 0.1, 0.5, 0.7, 1.3);
      bow(p, 6 * k, 22 * k);
    }, {.into = "Idle"})},

    {"Yawn", clip("Yawn", "voice", 2.8, false, [](APose& p, double t, double, const A& a) {
      ease(p, a);
      const double k = hold(t, 0.3, 1.2, 1.8, 2.5);
      p.neck({.up = 10 * k}).head({.up = 16 * k, .tilt = 5 * k});
      p.y += 0.05 * k;
      p.jaw(46 * hold(t, 0.4, 1.2, 1.8, 2.25) + 1.5 * k * wave(t * 6));
      p.blink(hold(t, 0.6, 1, 1.9, 2.4));
      p.tail({.wave = 4 * k, .at = t * 0.6});
    })},
    {"Happy", clip("Happy", "feel", 1.4, true, [](APose& p, double, double u, const A& a) {
      ease(p, a);
      wind(p, u, {.girdle = 9, .mid = 9, .tail = 34, .turns = 0.6, .head = 0.5});
      p.y += 0.12 + 0.07 * abs(wave(u));
      p.up += 5 + 3 * wave(u * 2 + 0.1);
      for (const int s : {1, -1}) p.leg(s > 0 ? "FL" : "FR", {.up = 0.34 * max(0.0, s * wave(u)), .curl = 30 * max(0.0, s * wave(u))});
      p.neck({.up = 9}).head({.up = -4, .tilt = 9 * wave(u + 0.1)});
      p.jaw(13 + 3 * wave(u * 2));
      p.blink(0.3);
    })},
    {"Scared", clip("Press itself flat", "feel", 2.4, true, [](APose& p, double t, double u, const A& a) {
      ease(p, a);
      flop(p, a, 1);
      p.z -= 0.3;
      bow(p, 14, 52);
      p.shift("F", {.out = -0.2, .ahead = -0.1}).shift("H", {.out = -0.15, .ahead = 0.25});
      p.x += 0.006 * wave(t * 12.5);
      p.head({.up = 1 * wave(t * 12.5), .left = 5 * wave(u)});
      p.blink(0.35 + 0.5 * hold(t, 1.2, 1.3, 1.5, 1.7));
      p.breathe(u * 5, 1.2);
    })},
    {"ShakeOff", clip("Shake itself", "feel", 1.6, false, [](APose& p, double t, double, const A& a) {
      ease(p, a);
      const auto f = [&](double d) { return hold(t, 0.12 + d, 0.3 + d, 0.8 + d, 1.05 + d) * wave(t * 5 - d * 2.2); };
      p.y += 0.12 * hold(t, 0, 0.2, 1.1, 1.5);
      p.head({.left = 10 * f(0.04), .tilt = 24 * f(0)}).neck({.left = 12 * f(0.08), .tilt = 14 * f(0.05)});
      p.turn("Chest", 0, 8 * f(0.12), 8 * f(0.13)).turn("Loin", 0, -7 * f(0.2), 7 * f(0.22)).turn("Hips", 0, -9 * f(0.26), 6 * f(0.28));
      p.tail({.left = 20 * f(0.34), .wave = 16 * hold(t, 0.4, 0.6, 1.1, 1.5), .at = t * 4});
      p.blink(hold(t, 0.1, 0.2, 0.9, 1.05));
    })},
    {"Stretch", clip("Stretch", "feel", 3, false, [](APose& p, double t, double, const A& a) {
      ease(p, a);
      // long in the back, one hind leg drawn out behind it and then the other forefoot ahead
      const double f = hold(t, 0.1, 0.9, 1.9, 2.8), h = hold(t, 0.4, 1, 1.7, 2.3), g = hold(t, 0.9, 1.4, 1.9, 2.6);
      p.up += 5 * f;
      p.spine({.arch = -14 * f});
      bow(p, 10 * h - 6 * g, 24 * h);
      p.shift("HL", {.out = 0.25 * h, .up = 0.12 * hold(t, 0.4, 0.6, 0.8, 1) + 0.1 * hold(t, 1.6, 1.8, 2, 2.3), .ahead = -0.75 * h});
      p.shift("FR", {.up = 0.1 * hold(t, 0.9, 1.1, 1.2, 1.4) + 0.1 * hold(t, 1.9, 2.1, 2.3, 2.6), .ahead = 0.5 * g});
      p.neck({.up = 12 * f}).head({.up = -6 * f});
      p.jaw(12 * hold(t, 1, 1.3, 1.6, 2));
      p.blink(hold(t, 0.6, 1, 1.7, 2.2));
    })},
    {"Threaten", clip("Threaten", "fight", 2.8, true, [](APose& p, double t, double u, const A& a) {
      ease(p, a);
      p.y += 0.2;
      p.up += 3;
      p.spine({.arch = 5});
      p.shift("F", {.out = 0.08});
      bow(p, 14 + 3 * wave(u), 58 + 8 * wave(u));
      p.neck({.up = 10, .left = -4 + 4 * wave(u)}).head({.up = 12, .left = -4, .tilt = 4 * wave(u + 0.2)});
      p.jaw(38 + 2 * wave(t * 5));
      p.breathe(u * 3, 1.8);
      p.blink(0.15);
    })},
    {"Attack", clip("Lunge and bite", "fight", 1, false, [](APose& p, double t, double, const A& a) {
      ease(p, a);
      const double w = hold(t, 0, 0.22, 0.24, 0.46), s = hold(t, 0.25, 0.47, 0.58, 0.98);
      p.z += -0.3 * w + 0.75 * s;
      p.y += -0.1 * w + 0.14 * s;
      p.up += -2 * w + 7 * s;
      bow(p, 16 * w - 10 * s, 34 * w - 30 * s);
      p.neck({.up = 3 * w + 3 * s, .left = -12 * w + 8 * s}).head({.up = 9 * w - 4 * s, .tilt = 14 * s});
      p.jaw(56 * hold(t, 0.1, 0.34, 0.41, 0.47) + 7 * hold(t, 0.46, 0.5, 0.7, 0.95));
      p.shift("FL", {.up = 0.3 * hold(t, 0.27, 0.36, 0.38, 0.47), .ahead = 0.9 * s}).shift("FR", {.up = 0.25 * hold(t, 0.29, 0.38, 0.4, 0.5), .ahead = 0.65 * s});
      p.leg("H", {.tip = 9 * s});
      p.blink(0.6 * hold(t, 0.4, 0.44, 0.52, 0.7));
    }, {.marks = {{"bite", 0.45}}})},
    {"Die", clip("Roll over and lie dead", "fight", 2, false, [](APose& p, double t, double, const A& a) {
      ease(p, a);
      const double b = hold(t, 0, 0.3, 0.45, 0.9), k = keys(t, {{0.3, 0}, {1.05, 1.02}, {1.25, 0.985}, {1.45, 1}});
      p.y += 0.12 * hold(t, 0, 0.15, 0.25, 0.5);
      bow(p, 22 * b + 8 * ramp(t, 0.6, 1.4), 40 * b - 16 * ramp(t, 0.6, 1.5));
      over(p, max(0.0, k));
      p.neck({.up = 12 * hold(t, 0, 0.2, 0.3, 0.7) - 8 * ramp(t, 0.8, 1.5)}).head({.up = -10 * ramp(t, 0.8, 1.4), .left = 12 * ramp(t, 0.7, 1.4)});
      p.jaw(24 * ramp(t, 0.1, 0.4) - 4 * ramp(t, 0.9, 1.5));
      p.blink(ramp(t, 1.1, 1.5));
    }, {.into = "Dead", .marks = {{"fall", 1}}})},
    {"Dead", clip("Lie dead", "fight", 1, true, [](APose& p, double, double, const A& a) {
      ease(p, a);
      bow(p, 8, -16);
      over(p, 1);
      p.neck({.up = -8}).head({.up = -10, .left = 12});
      p.jaw(20);
      p.blink(1);
    })},
  };
  return all;
}
void afloat(APose& p, const ClipContext& a, double up, double high, double k) {
  const ReptileSkel& s = rep(p.skel);
  const Vec3 r = p.skel.at[0];
  const V3 e = p.skel.j("LeftEye");
  const double q = up * DEG, y = r.y + (e[1] - r.y) * cos(q) + (e[2] - r.z) * sin(q);
  p.through = true;
  p.up += up * k;
  p.y -= ((y - s.note("eye", 0.02) * 0.4 - high) / a.L) * k;
  p.neck({.up = -up * 0.4 * k}).head({.up = (-up * 0.6 + s.note("afloat")) * k});
}
Named<Reached> reach(const APose& p, double L, const List<Str>& bones) {
  const Skel& s = p.skel;
  Named<Reached> out;
  Quat q0 = Quat().setFromAxisAngle(Y, p.left * DEG).multiply(Quat().setFromAxisAngle(X, -p.up * DEG)).multiply(Quat().setFromAxisAngle(Z, p.roll * DEG));
  if (const Quat* t = p.turns.get(s.names[0])) q0.multiply(*t);
  out.push_back({s.names[0], {s.at[0].clone().add(Vec3(p.x, p.y, p.z).multiplyScalar(L)), q0}});
  for (const Str& b : bones) {
    const int i = s.index[b], j = s.parent[i];
    const Reached up = out.at(s.names[j]);
    Quat q = up.q;
    if (const Quat* t = p.turns.get(b)) q.multiply(*t);
    out[b] = {s.at[i].clone().sub(s.at[j]).applyQuaternion(up.q).add(up.p), q};
  }
  return out;
}
void ground(APose& p, const ClipContext& a) {
  if (p.through) return;
  const Skel& of = p.skel;
  const ReptileSkel& s = rep(of);
  const double L = a.L, long_ = s.note("jaw"), chin = s.note("chin", 0.05), g = max(0.0, p.gape) * DEG;
  const List<Str>&neck = of.roles.neck, &tail = of.roles.tail;
  static const List<Str> BELLY{"Loin", "Hips", "Fore", "Chest"};
  const auto chain = listOf<Str>(BELLY, neck, "Head");
  /** How steeply a bone points up, degrees. */
  const auto pitch = [&](const Quat& q) { return asin(clamp(Vec3(0, 0, 1).applyQuaternion(q).y, -1, 1)) / DEG; };
  p.tail({.up = pitch(reach(p, L, {"Loin", "Hips"}).at("Hips").q) * s.note("heavy", 0.75)});
  const auto floorOf = [&](const Named<Reached>& at) -> double {
    if (!(p.lie > 0)) return 0;
    double low = INF;
    for (const Str& b : listOf<Str>("Body", BELLY)) {
      const Reached& w = at.at(b);
      const V3 r = s.wide(s.at(b));
      for (const Vec3& e : {Vec3(0, r[1], 0), Vec3(r[0], 0, 0), Vec3(0, -r[2], 0), Vec3(-r[0], 0, 0)}) low = min(low, e.clone().applyQuaternion(w.q).add(w.p).y);
    }
    return low * p.lie + p.sink * L;
  };
  const auto lowest = [&](const Named<Reached>& at) {
    const double z = long_;
    const Reached& h = at.at("Head");
    const auto tip = [&](double deg, double z, double y) { const double c = cos(deg), n = sin(deg); return Vec3(0, y * c - z * n, z * c + y * n).applyQuaternion(h.q).add(h.p).y; };
    return min(tip(g, z, -chin * 0.72), tip(g, z * 0.4, -chin), tip(0, z, -chin * 0.5));
  };
  if (p.muzzle && p.muzzle.k > 0) {
    // the mouth brought to the ground: the neck bends as far as that takes, up as well as down, for a long head points down by itself
    const APose::Muzzle m = p.muzzle;
    List<std::pair<Str, Opt<Quat>>> was;
    for (const Str& b : listOf<Str>(neck, "Head")) { const Quat* q = p.turns.get(b); was.push_back({b, q ? Opt<Quat>(*q) : std::nullopt}); }
    const auto pitchOf = [&](const Named<Reached>& at) { return pitch(at.at("Head").q); };
    const auto back = [&] { for (const auto& w : was) { if (w.second) p.turns.set(w.first, *w.second); else p.turns.remove(w.first); } };
    const double pitch0 = pitchOf(reach(p, L, chain));
    const auto yaw = [&](double b, double k) { p.neck({.up = -b * k}); const double now = pitchOf(reach(p, L, chain)); p.head({.up = lerp(pitch0, m.pitch, k) - now}); };
    double lo = -50, hi = orElse(m.bend, 75), y0 = 0, bowed = 0;
    for (;;) {
      back();
      yaw(hi, 1);
      if (lowest(reach(p, L, chain)) <= m.y * L || bowed > 0.9) break;
      // (a neck too short for legs so long: the forehand comes down)
      bowed += 0.1;
      p.up -= 1.8 * m.k;
      p.y -= 0.03 * m.k;
    }
    for (int i = 0; i < 12; i++) { const double b = (lo + hi) / 2; back(); yaw(b, 1); y0 = lowest(reach(p, L, chain)); if (y0 > m.y * L) lo = b; else hi = b; }
    back();
    yaw(lo, m.k);
    p.shift("F", {.out = 0.25 * bowed * m.k});
    p.muzzle = {};
  }
  if (long_ != 0) for (int pass = 0; pass < 4; pass++) {
    const auto at = reach(p, L, chain);
    const double low = lowest(at) - floorOf(at);
    if (low > 0.004) break;
    const double up = asin(clamp((0.008 - low) / long_, 0, 0.9)) / DEG;
    p.head({.up = up * 0.75});
    p.neck({.up = up * 0.45});
  }
  const auto at = reach(p, L, listOf<Str>(BELLY, tail));
  const double floor = floorOf(at);
  Quat q = at.at("Hips").q;
  Vec3 pos = at.at(tail[0]).p;
  bool moved = false;
  for (size_t i = 0; i < tail.size(); i++) {
    const bool last = i + 1 == tail.size();
    const Quat free = at.at(tail[i]).q;
    const Vec3 j = of.where(tail[i]), next = last ? s.place(s.long_).p : of.where(tail[i + 1]);
    Vec3 d = next.clone().sub(j);
    const double l = d.length();
    const V3 r = s.wide(last ? s.long_ : s.at(tail[i + 1]));
    d.applyQuaternion(free);
    // (how far it goes down from its middle, whichever way it is turned)
    const double x = Vec3(1, 0, 0).applyQuaternion(free).y, y = Vec3(0, 1, 0).applyQuaternion(free).y, need = hypot(x * r[0], y * (y > 0 ? r[2] : r[1])) + floor + 0.002, want = clamp((need - pos.y) / l, -0.96, 0.96);
    Quat own = free;
    if (d.y / l < want) {
      Vec3 to(d.x, 0, d.z);
      if (to.lengthSq() < 1e-8) to.set(0, 0, -1);
      to.normalize().multiplyScalar(sqrt(1 - want * want)).setY(want);
      own.premultiply(Quat().setFromUnitVectors(d.clone().divideScalar(l), to));
      moved = true;
    }
    if (moved) p.turns.set(tail[i], q.clone().invert().multiply(own));
    pos.add(next.clone().sub(j).applyQuaternion(own));
    q = own;
  }
  bool any = false;
  for (const auto& e : p.legs) any = any || e.second.free > 0;
  if (!any) p.through = true;
}
OwnClips dressed(const OwnClips& all, const ClipFn& after, const ClipFn& before) {
  OwnClips out;
  for (const auto& [name, c] : all) {
    Opt<AnimalClip> done = c;
    if (done && !done->raw) done->raw = done->fn;
    if (done) done->fn = [fn = done->fn, before, after, stands = done->kind != "water" && name != "Stand"](APose& p, double t, double u, const ClipContext& a) {
      fn(p, t, u, a);
      if (before) before(p, t, u, a);
      if (stands) ground(p, a);
      if (after) after(p, t, u, a);
    };
    out.push_back({name, std::move(done)});
  }
  return out;
}
OwnClips clipsOf(const OwnClips& own, const ClipFn& after, const ClipFn& before) {
  OwnClips all;
  for (const auto& [name, c] : quadruped_clips::QUADRUPED()) all[name] = c;
  for (const auto& [name, c] : SPRAWL()) all[name] = c;
  // (its chest is on the ground already: dead out of a run it is `Die`)
  all["DieRunning"] = std::nullopt;
  return dressed(all.take(own), after, before);
}

}  // namespace fx::animals::reptiles
