#include "swimmers.h"

#include <cstdio>
#include <iterator>

#include "../core/prims.h"
#include "wear.h"

// (the drawn half of `swimmers.ts`: fins, paint, places, and what they wear; the hull, the skeleton and the movements are in `swimmers.cpp`)
namespace fx::animals::swimmers {

// ---- fins as they are drawn -------------------------------------------------------------------------------------------------------------------
namespace {

const Fin& finNamed(const Kit& k, std::string_view name) {
  if (const Fin* f = skelOf(k).fin(name)) return *f;
  throw Refused("no fin " + Str(name));
}
/** The bones that move a place of a fin: at its root those of the body under it (`body`). */
Skin finSkin(const Kit& k, const Fin& fin, int side, const Skin& body, double f, double v) {
  const int C = fin.chains, J = fin.joints;
  Skin s = body;
  const auto name = [&](int c, int j) { return k.skel.index[(fin.pair ? (side > 0 ? "Left" : "Right") : "") + finBone(fin, c, j)]; };
  const double x = clamp(f * C - 0.5, 0, C - 1);
  const int c0 = min(C - 1, int(floor(x)));
  const double t = smoothstep(0.1, 0.9, x - c0), out = smoothstep(0, 0.3 / J, v);
  for (float& e : s) e = float(double(e) * (1 - out));
  for (const auto& [c, w] : {std::pair(c0, 1 - t), std::pair(min(C - 1, c0 + 1), t)}) {
    double left = w * out;
    for (int j = 0; j < J; j++) {
      const double at = double(j + 1) / J, go = j < J - 1 ? smoothstep(at - 0.45 / J, at + 0.45 / J, v) : 0;
      float& e = s[name(c, j)];
      e = float(double(e) + left * (1 - go));
      left *= go;
    }
  }
  return s;
}
/** `toFixed`: what is just half way goes up (`printf` takes the even one). */
Str fixed(double x, int places) {
  if (mod(std::ldexp(x, places + 1), 2) == 1) x = std::nextafter(x, INF);
  char out[32];
  return {out, size_t(std::snprintf(out, sizeof out, "%.*f", places, x))};
}
/** A number `fixed` has written. */
double number(std::string_view s) {
  double n = 0, by = 1;
  bool past = false;
  for (char c : s) {
    if (c == '.') { past = true; continue; }
    n = n * 10 + (c - '0');
    if (past) by *= 10;
  }
  return n / by;
}

}  // namespace

void drawFin(Kit& k, std::string_view name, const DrawFinOptions& o) {
  const Fin& fin = finNamed(k, name);
  const int R = fin.rays, per = k.detail > 0.55 ? 4 : 2, cols = (R - 1) * per + 1, rows = k.n(o.rows), spines = fin.spines, long_ = int(fin.name.size());
  const FinSurface at = finSurface(fin);
  const double thick = fin.thick, cut = fin.scallop, torn = fin.torn;
  struct On { double f = 0, v = 0, m = 0; };
  Sheet P(rows + 1);
  List<On> spot((rows + 1) * cols);
  List<Vec3> roots;
  for (int c = 0; c < cols; c++) {
    const int i = c / per, n = i + 17 * long_;
    const double g = double(c) / per - i, m = 1 - abs(2 * g - 1), f = double(c) / (cols - 1);
    const Curve ray = at(f);
    const double back = m * (i < spines ? 0.3 : cut + torn * 0.35 * pow(hash(n * 1.7), 2.5)) + torn * 0.1 * hash(round(double(c) / per) * 3.1 + long_);
    roots.push_back(ray(0));
    for (int r = 0; r <= rows; r++) {
      const double v = pow(double(r) / rows, 0.9) * (1 - back);
      P[r].push_back(ray(v));
      spot[r * cols + c] = {f, v, m};
    }
  }
  // the way it faces at every point, and the folds of a veil along it
  Sheet N(rows + 1);
  for (int r = 0; r <= rows; r++) for (int c = 0; c < cols; c++) {
    const Vec3 &a = P[r][max(0, c - 1)], &b = P[r][min(cols - 1, c + 1)], &d = P[max(0, r - 1)][c], &e = P[min(rows, r + 1)][c];
    N[r].push_back(b.clone().sub(a).cross(e.clone().sub(d)));
  }
  Vec3 face;
  for (const auto& row : N) for (const Vec3& n : row) face.add(n);
  face.normalize();
  for (auto& row : N) for (Vec3& n : row) {
    if (n.lengthSq() < 1e-16) n.copy(face);
    n.normalize();
    if (n.dot(face) < 0) n.negate();
  }
  if (fin.ruffle) for (int r = 0; r <= rows; r++) for (int c = 0; c < cols; c++) { const On& q = spot[r * cols + c]; P[r][c].addScaledVector(N[r][c], fin.ruffle * q.v * q.v * sin(TAU * (fin.folds * q.f + 0.3 * q.v))); }
  const auto half = [&](int r, int c) {
    if (r == rows || c == 0 || c == cols - 1) return 0.0004;
    const On& q = spot[r * cols + c];
    const double hard = q.f * (R - 1) < spines ? 1.35 : 1;
    return thick * hard * (1 - 0.78 * q.v) * (0.3 + 0.7 * pow(1 - q.m, 1.5)) + 0.0005;
  };
  const Str drawn(name);
  for (int s : {1, -1}) {
    if (s < 0 && !fin.pair) continue;
    List<Skin> skins;
    const auto body = mapped(roots, [&](const Vec3& p) { return k.trunkAt(p.clone().multiply(Vec3(s, 1, 1))); });
    const int web = o.web.channel.empty() ? rows + 1 : int(round(o.web.from * rows));
    for (int r = 0; r <= rows; r++) for (int c = 0; c < cols; c++) { const On& q = spot[r * cols + c]; skins.push_back(finSkin(k, fin, s, body[c], q.f, q.v)); }
    const auto layer = [&](Sink& sink, int sg, int r0, int r1, double thin = 1, const Fn<bool(int i, int j)>& cut = {}) {
      const int nr = r1 - r0 + 1;
      Floats A(nr * cols * 3), H(A.size());
      for (int r = r0; r <= r1; r++) for (int c = 0; c < cols; c++) {
        const Vec3 &p = P[r][c], &n = N[r][c];
        const double h = half(r, c) * sg * thin;
        const int i = ((r - r0) * cols + c) * 3;
        A[i] = float((p.x + n.x * h) * s), A[i + 1] = float(p.y + n.y * h), A[i + 2] = float(p.z + n.z * h);
        H[i] = float(n.x * sg * s), H[i + 1] = float(n.y * sg), H[i + 2] = float(n.z * sg);
      }
      addGrid(sink, nr, cols, A, [&](int i, int c) -> const Skin& { return skins[(i + r0) * cols + c]; }, {.hint = &H, .cut = cut});
    };
    if (!o.channel.empty()) {
      layer(k.sink(o.channel), 1, 0, rows);
      layer(k.sink(o.channel), -1, 0, rows);
      continue;
    }
    Sink& sink = k.sink("coat");
    const auto coat = [&](int sg, int r0, int r1, const Fn<bool(int i, int j)>& cut = {}) {
      const int from = sink.count();
      layer(sink, sg, r0, r1, 1, cut);
      for (int i = from; i < sink.count(); i++) {
        const On& q = spot[i - from + r0 * cols];
        k.tags.push_back({.sink = "coat", .from = i, .to = i + 1, .on = "fin|" + drawn + "|" + fixed(q.f, 3) + "|" + fixed(q.v, 3) + "|" + fixed(q.m, 2)});
      }
    };
    const int end = min(rows, web);
    for (int sg : {1, -1}) coat(sg, 0, end);
    if (web < rows) {
      // (over the clear part only the rays are drawn, as thin strips)
      for (int sg : {1, -1}) coat(sg, web, rows, [=](int, int j) { return !(j % per == 0 || j % per == per - 1); });
      layer(k.sink(o.web.channel), 1, web, rows, 0.2);
    }
  }
}
void drawFins(Kit& k) { drawFins(k, mapped(skelOf(k).fins, [](const Fin& f) { return f.name; })); }
void drawFins(Kit& k, const List<Str>& names, const DrawFinOptions& o) { for (const Str& n : names) drawFin(k, n, o); }

void fleshFin(Kit& k, std::string_view name, const FleshFinOptions& o) {
  const Fin& fin = finNamed(k, name);
  const FinSurface at = finSurface(fin);
  const Curve a = at(0), b = at(1);
  const int n = o.n;
  const auto [t0, t1] = o.thick;
  const SwimSkel& sk = skelOf(k);
  const SwimSkel::Frame& fr = sk.frames.at(name);
  if (fin.chains > 1) throw Refused(Str(name) + ": a fin of flesh has one chain of bones (draw a tail in two fins)");
  struct Cut { Vec3 m, d; double v; };
  const auto pts = filled(n, [&](int i) { const double v = double(i) / (n - 1); const Vec3 p = a(v), q = b(v); return Cut{p.clone().lerp(q, 0.5), q.clone().sub(p), v}; });
  TubeForm form{.part = Str(name), .bones = {fin.on[0]}, .k = 0.01, .side = fr.normal, .e = 2, .cap = 0.7};
  const auto chains = sk.bones(fin);
  for (const Str& x : chains[0]) form.bones.push_back(fin.pair ? "Left" + x : x);
  for (int i = 0; i < n; i++) {
    // (a tube is cut square to the way it goes, and a fin along the body: what leans back is so much narrower)
    const Vec3 &m = pts[i].m, &d = pts[i].d, way = pts[min(n - 1, i + 1)].m.clone().sub(pts[max(0, i - 1)].m).normalize();
    const double l = d.length(), wide = sqrt(max(0.05, 1 - pow(l > 1e-6 ? d.dot(way) / l : 0, 2))) * l * 0.5;
    form.keys.push_back({m.toArray(), {lerp(t0, t1, pow(pts[i].v, 0.8)), max(t1 * 1.1, wide)}});
  }
  const auto draw = [&] { k.flesh.limb(name, o.k, [&] { k.flesh.tube(form); }); };
  if (fin.pair) k.flesh.both(draw);
  else draw();
}

// ---- the paint ---------------------------------------------------------------------------------------------------------------------------------
Opt<FinSpot> finOf(const Spot& p) {
  if (!startsWith(p.on, "fin|")) return {};
  std::string_view rest = p.on.substr(4);
  const auto next = [&] { const size_t to = rest.find('|'); const std::string_view one = rest.substr(0, to); rest = to == rest.npos ? std::string_view() : rest.substr(to + 1); return one; };
  FinSpot q{.name = next()};
  q.f = number(next());
  q.v = number(next());
  q.between = number(next());
  return q;
}
Spot& rayed(Spot& p, const FinSpot& q, const RGB& ray, double much) {
  return p.mix(ray, much * (1 - smoothstep(0.1, 0.75, q.between)) * (0.45 + 0.55 * q.v));
}
ScaleSpot scales(const Spot& p, double size, double thick) {
  // (across the body the way is measured up its side and in over its back, so that rows stay as wide there; they meet along the side)
  const double w = -p.z / size, ax = abs(p.x), v = (p.y + (p.ny >= 0 ? -ax : ax) * 0.75) / (size * 0.92);
  int i = int(floor(w)) - 1;
  for (int n = 0; n < 4; n++, i++) {
    const double q = v + (i & 1 ? 0.5 : 0), j = floor(q), c = q - j - 0.5, edge = i + 0.95 * sqrt(max(0, 1 - 3.4 * c * c));
    if (edge < w) continue;
    const double before = i - 1 + 0.95 * sqrt(max(0, 1 - 3.4 * pow(0.5 - abs(c), 2))), d = edge - w;
    return {.line = 1 - smoothstep(thick * 0.6, thick * 1.3, d), .shade = 1 - smoothstep(0, 0.5, w - before), .lit = smoothstep(0.55, 0.15, hypot(c * 1.5, d - 0.45)), .id = hash(i * 7.3 + j * 13.1)};
  }
  return {};
}
double lateral(const Spot& p, const Fn<double(double z)>& at, double wide, double dots) {
  const double d = abs(p.y - at(p.z)), f = abs(mod(mod(p.z / dots, 1) + 1, 1) - 0.5) * 2;
  return (1 - smoothstep(wide * 0.6, wide * 1.2, d)) * smoothstep(0.1, 0.35, f);
}
double inMouth(const Spot& p, const Mouth& m, double wide) {
  const double dy = m.tip[1] - m.corner[1], dz = m.tip[2] - m.corner[2], l = hypot(dy, dz), qy = p.y - m.corner[1], qz = p.z - m.corner[2], f = (qy * dy + qz * dz) / l, n = (-qy * dz + qz * dy) / l, gap = orElse(m.gap, 0.006) / 2, t = tan((m.open * PI) / 360), u = clamp(f / (l * 1.6), 0, 1);
  const double d = f < 0 ? hypot(f, n) - gap : (abs(n - m.sag * 4 * u * (1 - u)) - gap - f * t) / sqrt(1 + t * t);
  return 1 - smoothstep(wide * 0.6, wide * 1.4, d);
}
double caustic(const Spot& p, double size, double seed) {
  const double a = abs(noise(p.x, p.y * 0.5, p.z, size, seed) - 0.5), b = abs(noise(p.x, p.y * 0.5, p.z, size * 0.7, seed + 9) - 0.5);
  return (1 - smoothstep(0.02, 0.07, min(a, b))) * smoothstep(0.3, 0.8, p.ny);
}

// ---- where things are worn --------------------------------------------------------------------------------------------------------------------
void places(Kit& k, const Hull& h, const PlacesAt& o) {
  const auto ring = [&](std::string_view name, const Str& bone, double z) {
    const Outline s = h.at(z), a = h.at(z + 0.02), b = h.at(z - 0.02);
    const auto mid = [](const Outline& e) { return e.y + (e.up - e.down) / 2; };
    const Vec3 d = Vec3(0, mid(a) - mid(b), 0.04).normalize();
    k.anchor(name, {.bone = bone, .at = {0, mid(s), z}, .up = {0, d.z, -d.y}, .ahead = d, .r = (s.w + (s.up + s.down) / 2) / 2});
  };
  const auto seat = [&](std::string_view name, const Str& bone, double z, double lean, double r) {
    const V3 p = h.top(z);
    const auto out = k.flesh.hit({0, h.at(z).y, z}, {0, 1, 0}, 2, true);
    const Vec3 hit = out ? *out : v3(p);
    const Vec3 n = k.flesh.normal(hit, {}, true).setX(0).lerp(Vec3(0, 1, 0), lean).normalize();
    k.anchor(name, {.bone = bone, .at = hit, .up = n, .ahead = {0, 0, 1}, .r = r});
  };
  const auto near = [&](double z) {
    Str best = "Body";
    double d = INF;
    for (const Str& b : along(k)) { const double e = abs(k.j(b)[2] - z); if (e < d) d = e, best = b; }
    return best;
  };
  const Str& head = k.skel.roles.head;
  seat("hat", head, o.hat, 0.45, h.at(o.hat).w);
  ring("neck", head, o.collar);
  ring("girth", near(o.girth), o.girth);
  seat("saddle", near(o.saddle), o.saddle, 0.3, h.at(o.saddle).w);
  ring("tail", near(o.tail), o.tail);
  const auto n = k.flesh.hit({0, h.at(h.nose() - 0.05).y, h.nose() - 0.05}, {0, 0, 1});
  if (n) k.anchor("nose", {.bone = head, .at = *n, .up = {0, 0.3, 1}, .ahead = {0, 0, 1}, .r = h.at(h.nose() - 0.03).w});
}

// ---- what they wear ----------------------------------------------------------------------------------------------------------------------------
Place flank(Kit& k, double z, double round, double out) {
  const auto J = mapped(along(k), [&](const Str& b) { return k.j(b); });
  const int last = int(J.size()) - 1, found = int(std::find_if(J.begin(), J.end(), [&](const V3& j) { return j[2] < z; }) - J.begin()), i = found > last ? 1 : max(1, found);
  const V3 &a = J[i - 1], &b = J[i];
  const double y = lerp(a[1], b[1], clamp((a[2] - z) / either(a[2] - b[2], 1), 0, 1)), q = (round * PI) / 180;
  const auto hit = k.flesh.hit({0, y, z}, {cos(q), sin(q), 0}, 2, true);
  return lay(k, hit ? *hit : Vec3(0, y, z), out);
}
Place lay(Kit& k, const Vec3& q, double out) {
  const Onto on = k.flesh.onto(q, true);
  const Skin skin = k.trunkAt(on.p);
  return {on.p.clone().addScaledVector(on.n, out), on.n, skin};
}
Mat4 stud(const Vec3& p, const Vec3& n, const Pt& ahead, const StudOptions& o) {
  const Vec3 y = n.clone().normalize(), a = ahead, z = a.clone().addScaledVector(y, -a.dot(y)).normalize(), x = Vec3().crossVectors(y, z);
  return Mat4().makeBasis(x, y, z).setPosition(p.clone().addScaledVector(y, o.up).addScaledVector(z, o.ahead).addScaledVector(x, o.left));
}
PatchAt patch(Kit& k, std::string_view channel, const Place& at, const V2& r, const PatchOptions& o) {
  const Mat4 m = stud(at);
  const int rows = 6, cols = k.n(32), n = o.square ? 5 : 2;
  const double off = o.off, thick = o.thick;
  const PatchAt put{[&k, m, r, off, thick](double x, double z, double up) { return lay(k, Vec3(x * r[0], 0, z * r[1]).applyMatrix4(m), off + thick + up); }};
  Floats P((rows + 2) * cols * 3), H(P.size());
  List<Skin> skins, es;
  List<Vec3> edge;
  for (int i = 0; i <= rows + 1; i++) for (int c = 0; c < cols; c++) {
    const double a = (double(c) / cols) * TAU, ca = cos(a), sa = sin(a), g = 1 / pow(pow(abs(ca), n) + pow(abs(sa), n), 1.0 / n), f = max(0.001, min(1, double(i) / rows)) * g;
    const Place q = put(ca * f, sa * f, i > rows ? -thick - off * 0.5 : 0);
    const int j = (i * cols + c) * 3;
    for (int e = 0; e < 3; e++) P[j + e] = float(q.p[e]), H[j + e] = float(q.n[e]);
    skins.push_back(q.skin);
    if (i == rows) edge.push_back(q.p.clone().addScaledVector(q.n, -thick * 0.4)), es.push_back(q.skin);
  }
  addGrid(k.sink(channel), rows + 2, cols, P, [&](int i, int c) -> const Skin& { return skins[i * cols + c]; }, {.closed = true, .hint = &H});
  if (!o.hem.empty()) sweep(k.sink(o.hem), edge, thick * 1.15, [&](const Vec3&, double f) { return es[int(round(f * cols)) % cols]; }, {.closed = true, .cols = 6});
  return put;
}
Rig rig(Kit& k, std::string_view strap, std::string_view metal, const RigOptions& o) {
  const Anchor a = k.need("neck"), g = k.need("girth");
  const double w = a.r * o.wide, t = a.r * 0.055, z1 = orElse(o.back, g.at.z);
  const Vec3 above = flank(k, z1, 90).p, below = flank(k, z1, -90).p, c1 = above.clone().add(below).multiplyScalar(0.5);
  const auto A = k.strap(strap, a.at, a.ahead, {.wide = w, .thick = t, .skin = k.trunkAt});
  const auto B = k.strap(strap, c1, {0, 0, 1}, {.wide = w, .thick = t, .skin = k.trunkAt});
  for (int side : {1, -1}) {
    const double at = side > 0 ? o.round : 180 - o.round;
    const int n = 9;
    const auto pts = filled(n, [&](int i) { return flank(k, lerp(a.at.z, z1, double(i) / (n - 1)), at, t * 0.75); });
    sweep(k.sink(strap), mapped(pts, [](const Place& q) { return q.p; }), [&](double) { return Girth(t * 0.7, w * 0.42); }, [&](const Vec3&, double f) { return pts[int(round(f * (n - 1)))].skin; }, {.cols = 8, .caps = true, .up = pts[4].n});
    // where the straps meet: a ring on a pad
    for (const Place* e : {&pts[0], &pts[n - 1]}) {
      const Mat4 m = stud(*e, {0, 0, 1}, {.up = t * 0.5});
      const double R = w * 0.62;
      const auto ring = filled(16, [&](int i) { return Vec3(Vec3(cos((i / 16.0) * TAU) * R, 0, sin((i / 16.0) * TAU) * R).applyMatrix4(m)); });
      sweep(k.sink(metal), ring, t * 0.62, e->skin, {.closed = true, .cols = 6, .up = e->n});
    }
    // a buckle in the middle
    const Place& b = pts[4];
    const Vec3 x = pts[5].p.clone().sub(pts[3].p).normalize(), y = Vec3().crossVectors(b.n, x);
    const auto q = mapped(List<V2>{{-1, -1}, {1, -1}, {1, 1}, {-1, 1}}, [&](const V2& e) { return Vec3(b.p.clone().addScaledVector(b.n, t).addScaledVector(x, e[0] * w * 0.42).addScaledVector(y, e[1] * w * 0.62)); });
    for (int i = 0; i < 4; i++) sweep(k.sink(metal), {q[i], q[i].clone().lerp(q[(i + 1) % 4], 0.5), q[(i + 1) % 4]}, t * 0.42, b.skin, {.cols = 6, .caps = true});
    sweep(k.sink(metal), {q[0].clone().lerp(q[3], 0.5), q[1].clone().lerp(q[2], 0.5)}, t * 0.34, b.skin, {.cols = 6, .caps = true});
  }
  return {w, t, A[0].p, B[0].p};
}
void ribbon(Kit& k, std::string_view channel, const Place& at, const Vec3& across, double r, const Vec3& hang) {
  Sink& s = k.sink(channel);
  const Vec3 c = at.p.clone().addScaledVector(at.n, r * 0.1), x = across.clone().addScaledVector(at.n, -across.dot(at.n)).normalize(), y = Vec3().crossVectors(at.n, x);
  for (int g : {1, -1}) {
    // a loop: out over the top, round, and back under
    const auto loop = filled(13, [&](int i) {
      const double a = (i / 12.0) * PI * 2, f = pow(sin(a / 2), 0.8);
      return Vec3(c.clone().addScaledVector(x, g * r * f).addScaledVector(at.n, r * 0.24 * sin(a) * (0.5 + 0.5 * f) + r * (0.05 + 0.3 * f * f)).addScaledVector(y, r * 0.1 * f));
    });
    sweep(s, loop, [&](double f) { return Girth(r * 0.028, r * (0.1 + 0.27 * pow(sin(PI * f), 1.4))); }, at.skin, {.cols = 8, .caps = true, .up = at.n});
    // an end, cut slanting
    const Vec3 d = hang.clone().addScaledVector(x, g * 0.75).normalize();
    const auto tail = mapped(List<double>{0, 0.35, 0.7, 1}, [&](double v) { return Vec3(c.clone().addScaledVector(d, r * 1.05 * v).addScaledVector(at.n, r * (0.16 * sin(v * 4) - 0.02 + 0.05 * v))); });
    sweep(s, tail, [&](double f) { return Girth(r * 0.025, r * (0.1 + 0.09 * f)); }, at.skin, {.cols = 6, .caps = true, .up = at.n});
  }
  const auto knot = mapped(List<double>{-1, -0.5, 0, 0.5, 1}, [&](double v) { return Vec3(c.clone().addScaledVector(y, v * r * 0.15).addScaledVector(at.n, r * 0.13 * (1 - 0.55 * v * v))); });
  sweep(s, knot, [&](double f) { return Girth(r * 0.07, r * (0.13 + 0.03 * cos(f * TAU))); }, at.skin, {.cols = 8, .caps = true, .up = at.n});
}
void hoop(Kit& k, std::string_view ch, const Mat4& m, double r, double y, double thick, const Skin& skin, double squash) {
  k.cord(ch, filled(17, [&](int i) { return at3(m, cos((i / 16.0) * TAU) * r * squash, y, sin((i / 16.0) * TAU) * r); }), thick, skin, {.cols = 6});
}

namespace {

void lamp(Kit& k) {
  const Anchor& a = k.need("hat");
  const double r = a.r;
  const Skin s = k.on(a.bone);
  const Mat4 m = k.stand("hat", {.up = -r * 0.52, .ahead = -r * 0.05});
  const auto y = [&](double f) { return r * 1.16 * sqrt(1 - f * f); };
  const LatheOpts oval{.cols = k.n(26), .warp = [](Vec3& p) { p.z *= 1.18; }};
  lathe(k.sink("shell"), mapped(List<double>{1, 0.97, 0.88, 0.72, 0.5, 0.26, 0}, [&](double f) { return V2{f * r * 1.14, y(f)}; }), m, s, oval);
  lathe(k.sink("strap"), {{r * 1.05, r * 0.16}, {r * 1.16, r * 0.0}, {r * 1.24, r * -0.03}, {r * 1.25, r * 0.06}, {r * 1.13, r * 0.2}}, m, s, oval);
  for (double x : {-0.42, 0.0, 0.42}) k.cord("shell", mapped(List<double>{-0.92, -0.5, 0, 0.5, 0.9}, [&](double z) { return at3(m, x * r * (1 - 0.35 * z * z), y(min(0.96, hypot(x * (1 - 0.35 * z * z), z) / 1.14)) + r * 0.03, z * r * 1.3); }), r * 0.075, s, {.cols = 6});
  // the lamp: a can on a bracket, its glass ahead
  const Mat4 l = m.clone().multiply(Mat4().makeTranslation(0, r * 0.95, r * 1.12)).multiply(Mat4().makeRotationX(PI / 2 - 0.12));
  cyl(k.sink("metal"), l, r * 0.36, r * 0.3, r * 0.5, s, 18);
  hoop(k, "strap", l, r * 0.36, r * 0.24, r * 0.06, s);
  hoop(k, "metal", l, r * 0.33, -r * 0.08, r * 0.035, s);
  lathe(k.sink("glow"), {{r * 0.32, r * 0.25}, {r * 0.26, r * 0.33}, {r * 0.12, r * 0.37}, {0, r * 0.38}}, l, s, {.cols = 16});
  box(k.sink("strap"), m.clone().multiply(Mat4().makeTranslation(0, r * 0.82, r * 0.9)), {r * 0.26, r * 0.34, r * 0.3}, s);
  // under the chin, or as far down as it goes: a band on the head, with its buckle at the left
  const double z = a.at.z - r * 0.05;
  const Vec3 w = flank(k, z, 0).p;
  const double from = (asin(min(0.97, (1.1 * r) / w.x)) * 180) / PI - 14;
  const auto out = k.strap("strap", {0, w.y, z}, {0, 0.12, 1}, {.wide = r * 0.2, .thick = r * 0.05, .arc = V2{from, 360 - from}, .skin = k.trunkAt});
  const size_t i = size_t(round(double(out.size()) * 0.2));
  // (where the mouth stands open there is no band all round, and no buckle on it)
  if (i < out.size()) { const RingPoint& b = out[i]; buckle(k, "metal", b, r * 0.24, Vec3(0, 1, 0).addScaledVector(b.n, -b.n.y), k.trunkAt(b.p)); }
}

void eyePatch(Kit& k) {
  const Kit::Rim e = k.rims[0];
  const Vec3 c = v3(e.at);
  const double r = max(e.r * 1.2, 0.03);
  const Skin s = k.on("Head");
  const bool stalk = c.x > 0.15;
  const Vec3 n = stalk ? Vec3(1, 0.1, 0.2).normalize() : Vec3(1, 0.12, 0.3).normalize();
  const Mat4 m = stud(c, n, {0, 1, 0.1});
  // a dome over the eye, its rim on the skin
  lathe(k.sink("leather"), turned(mapped(List<V2>{{0, 1.12}, {0.42, 1.08}, {0.8, 0.86}, {1.06, 0.5}, {1.18, 0.14}, {1.12, 0.02}}, [&](const V2& p) { return V2{p[0] * r, p[1] * r}; })), m, s, {.cols = k.n(24), .warp = [](Vec3& p) { p.z *= p.z < 0 ? 1.16 : 0.98; }});
  hoop(k, "leather", m, r * 1.14, r * 0.12, r * 0.1, s);
  for (int i = 0; i < 12; i++) {
    const double q = (i / 12.0) * TAU;
    const auto w = [&](double f, double y) { return at3(m, cos(q) * r * f, r * y, sin(q) * r * f * (sin(q) < 0 ? 1.16 : 0.98)); };
    k.cord("thread", {w(1.02, 0.6), w(0.93, 0.76), w(0.83, 0.88)}, r * 0.035, s, {.cols = 5});
  }
  const auto still = [s] { return s; };
  if (stalk) {
    // (an eye at the end of a hammer: the band goes round the hammer behind it)
    const auto o = k.strap("strap", {c.x - r * 1.5, c.y - 0.002, c.z - r * 0.4}, {1, 0, 0}, {.wide = r * 0.5, .thick = r * 0.13, .limbs = true, .skin = still});
    for (double f : {0.1, 0.4}) {
      const Vec3 p = o[size_t(round(double(o.size()) * f))].p;
      const double up = p.y > c.y ? 1 : -1;
      k.cord("strap", {p, p.clone().lerp(at3(m, 0, r * 0.4, 0), 0.5).add(Vec3(0, up * r * 0.3, 0)), at3(m, 0, r * 0.3, up * r * 1.05)}, Girth(r * 0.09, r * 0.2), s, {.up = {0, 1, 0}});
    }
  } else k.strap("strap", {0, c.y - 0.01, c.z - 1.3 * e.r}, {(-1.3 * e.r) / max(0.02, c.x), 0, 1}, {.wide = r * 0.42, .thick = r * 0.11, .skin = still});
}

/** The number itself, in strokes on a plate. */
void digit(Kit& k, const Place& at, const PatchAt& on, int s, double R, double t) {
  // (the plate's own x runs down the flank on the left side, and up it on the right one)
  const auto pt = [&](double u, double v) { return on(-v * s, -u * s, t * 0.3); };
  const auto stroke = [&](const List<V2>& pts) {
    List<Place> q;
    for (size_t i = 0; i + 1 < pts.size(); i++) for (int j = 0; j < 4; j++) q.push_back(pt(lerp(pts[i][0], pts[i + 1][0], j / 4.0), lerp(pts[i][1], pts[i + 1][1], j / 4.0)));
    q.push_back(pt(pts.back()[0], pts.back()[1]));
    k.cord("ink", mapped(q, [](const Place& e) { return e.p; }), Girth(t * 0.4, R * 0.095), q[2].skin, {.cols = 6, .up = at.n});
  };
  stroke({{-0.34, 0.46}, {0.36, 0.46}});
  stroke({{0.34, 0.44}, {0.08, -0.02}, {-0.06, -0.52}});
  stroke({{-0.14, 0.0}, {0.28, 0.0}});
}
void racing(Kit& k) {
  const Anchor& g = k.need("girth");
  const bool shark = skelOf(k).fin("TailUp");
  const double z = shark ? g.at.z - g.r * 0.1 : g.at.z, round = shark ? 22 : 12;
  const Place side = flank(k, z, round);
  const double t = g.r * 0.05, R = min(g.r * 0.62, k.flesh.hit({0, side.p.y, z}, {0, 1, 0}, 2, true)->y - side.p.y + g.r * 0.1);
  const Vec3 above = flank(k, z, 90).p, below = flank(k, z, -90).p, c = above.clone().add(below).multiplyScalar(0.5);
  const auto out = k.strap("band", c, {0, 0, 1}, {.wide = R * 0.62, .thick = t * 0.8, .skin = k.trunkAt});
  const RingPoint& b = out[size_t(fx::round(double(out.size()) * 0.42))];
  buckle(k, "metal", b, R * 0.5, Vec3(0, 1, 0).addScaledVector(b.n, -b.n.y), k.trunkAt(b.p));
  for (int s : {1, -1}) {
    const Place at = flank(k, z, s > 0 ? round : 180 - round);
    const PatchAt on = patch(k, "plate", at, {R, R * 0.92}, {.off = t * 1.7, .thick = t * 0.7, .hem = "hem"});
    digit(k, at, on, s, R, t);
    for (const auto& [u, v] : {V2{0.78, 0}, V2{-0.78, 0}, V2{0, 0.8}, V2{0, -0.8}}) { const Place q = on(u, v, t * 0.2); k.bead("metal", q.p, R * 0.055, q.skin, {.rows = 5, .cols = 8}); }
  }
}

void tailRibbon(Kit& k) {
  const Anchor& a = k.need("tail");
  const double w = a.r * 0.62;
  const auto out = k.strap("silk", a.at, a.ahead, {.wide = w, .thick = a.r * 0.12, .round = true, .skin = k.trunkAt});
  const RingPoint& top = out[0];
  const Skin skin = k.trunkAt(top.p);
  const double r = max(a.r * 2.4, 0.09);
  ribbon(k, "silk", {top.p, top.n, skin}, {1, 0, 0}, r, {0, -0.2, -1});
  const RingPoint& low = out[size_t(round(double(out.size()) / 2))];
  k.bead("bell", low.p.clone().addScaledVector(low.n, r * 0.1), r * 0.14, skin);
  k.bead("bell", low.p.clone().addScaledVector(low.n, r * 0.2), {r * 0.16, r * 0.03, r * 0.16}, skin, {.rows = 5});
}

/** What is made for all of them; `for_` grows as one species after the other asks for it. */
List<WearDef>& SHARED() {
  static List<WearDef> all{
    {.id = "fish-lamp", .label = "Lamp helmet", .about = "A diver's helmet with a rib over the top, a strap under the chin and a lamp that can be seen a long way down.", .slot = "head",
     .channels = {{"shell", {"plastic", "#e0a02c"}}, {"strap", {"rubber", "#2e3034"}}, {"metal", {"metal", "#aab2b5"}}, {"glow", {"glow", "#fff2b0"}}}, .build = lamp},
    {.id = "fish-patch", .label = "Eye patch", .about = "Leather over the left eye. Nobody has ever asked twice.", .slot = "face",
     .channels = {{"leather", {"leather", "#2d2726"}}, {"strap", {"leather", "#5a3a2a"}}, {"thread", {"cloth", "#d8c49a"}}}, .build = eyePatch},
    {.id = "fish-number", .label = "Racing number", .about = "A number on each side, laced to a band. It has not lost yet.", .slot = "body",
     .channels = {{"band", {"stripe", "#c23a2e"}}, {"plate", {"cloth", "#f5f1e4"}}, {"hem", {"cloth", "#1f2a44"}}, {"ink", {"cloth", "#1f2a44"}}, {"metal", {"metal", "#b9bcc0"}}}, .build = racing},
    {.id = "fish-bow", .label = "Ribbon", .about = "A big silk bow at the root of the tail.", .slot = "tail",
     .channels = {{"silk", {"cloth", "#d6486b"}}, {"bell", {"metal", "#dcb64e"}}}, .build = tailRibbon},
  };
  return all;
}

}  // namespace

List<WearDef> swimwear(const Str& id, const List<Str>& names) {
  List<WearDef> out;
  for (WearDef& d : SHARED()) {
    if (!names.empty() && !includes(names, d.id)) continue;
    if (!includes(d.for_, id)) d.for_.push_back(id);
    out.push_back(d);
  }
  return out;
}

}  // namespace fx::animals::swimmers
