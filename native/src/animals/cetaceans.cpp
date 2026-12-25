#include "cetaceans.h"

#include "../core/prims.h"

namespace fx::animals::cetaceans {

using namespace swimmers;
using namespace swimmer_clips;

const Named<FinLine>& FLIPPERS() {
  static const Named<FinLine> all{
    {"sickle", {{{0, 0, 0}, {0.07, -0.036, -0.02}, {0.14, -0.078, -0.068}, {0.19, -0.1, -0.13}}, {0.07, 0.075, 0.048, 0.01}}},
    {"paddle", {{{0, 0, 0}, {0.075, -0.05, -0.006}, {0.15, -0.1, -0.03}, {0.205, -0.13, -0.066}}, {0.07, 0.108, 0.108, 0.045}}},
    {"curl", {{{0, 0, 0}, {0.06, -0.04, -0.008}, {0.115, -0.06, -0.028}, {0.15, -0.046, -0.055}}, {0.055, 0.082, 0.074, 0.032}}},
    {"broad", {{{0, 0, 0}, {0.075, -0.045, -0.028}, {0.145, -0.08, -0.08}, {0.195, -0.095, -0.135}}, {0.085, 0.115, 0.085, 0.034}}},
    {"wing", {{{0, 0, 0}, {0.1, -0.05, 0.004}, {0.2, -0.105, -0.012}, {0.29, -0.15, -0.05}, {0.345, -0.172, -0.1}}, {0.066, 0.084, 0.074, 0.054, 0.016}}},
    {"blade", {{{0, 0, 0}, {0.06, -0.036, -0.02}, {0.12, -0.066, -0.062}, {0.16, -0.08, -0.106}}, {0.046, 0.054, 0.036, 0.01}}},
    {"fan", {{{0, 0, 0}, {0.07, -0.045, -0.012}, {0.135, -0.085, -0.04}, {0.175, -0.105, -0.08}}, {0.065, 0.112, 0.118, 0.05}}},
    {"stub", {{{0, 0, 0}, {0.05, -0.04, -0.016}, {0.095, -0.072, -0.045}}, {0.055, 0.082, 0.038}}},
  };
  return all;
}
const Named<DorsalLine>& DORSALS() {
  static const Named<DorsalLine> all{
    {"sickle", {{{0, -0.03}, {0.024, 0.045}, {0.062, 0.095}, {0.106, 0.13}}, {0.16, 0.112, 0.064, 0.014}, {0.02, 0.009}}},
    {"tall", {{{0, -0.03}, {0.016, 0.09}, {0.04, 0.19}, {0.082, 0.285}}, {0.16, 0.128, 0.086, 0.016}, {0.022, 0.009}}},
    {"triangle", {{{0, -0.03}, {0.014, 0.03}, {0.04, 0.075}}, {0.17, 0.115, 0.014}, {0.018, 0.009}}},
    {"hook", {{{0, -0.03}, {0.02, 0.024}, {0.046, 0.05}, {0.074, 0.066}}, {0.11, 0.074, 0.042, 0.013}, {0.016, 0.009}}},
    {"hump", {{{0, -0.03}, {0.025, 0.012}, {0.062, 0.034}}, {0.17, 0.1, 0.016}, {0.024, 0.011}}},
    {"ridge", {{{0, -0.03}, {0.012, 0.009}}, {0.3, 0.17}, {0.02, 0.012}}},
  };
  return all;
}
const Named<FinLine>& FLUKES() {
  static const Named<FinLine> all{
    {"sickle", {{{0.006, 0, -0.028}, {0.06, 0, 0.02}, {0.125, 0, 0.066}, {0.18, 0, 0.122}}, {0.05, 0.104, 0.07, 0.012}}},
    {"wide", {{{0.006, 0, -0.03}, {0.075, 0.002, 0.018}, {0.155, 0.006, 0.054}, {0.232, 0.01, 0.108}}, {0.056, 0.128, 0.094, 0.014}}},
    {"heart", {{{0.006, 0, -0.026}, {0.055, 0, 0.026}, {0.105, 0, 0.056}, {0.145, 0, 0.066}}, {0.05, 0.128, 0.13, 0.06}}},
    {"wedge", {{{0.006, 0, -0.03}, {0.08, 0, 0.032}, {0.165, 0, 0.07}, {0.235, 0, 0.104}}, {0.056, 0.145, 0.106, 0.028}}},
  };
  return all;
}

namespace {

/** What stands under a choice of the animal, or the usual one. */
template <class T> const T& chosen(const Named<T>& all, const Traits& t, std::string_view option, std::string_view usual) {
  const Str* name = t.options.find(option);
  const T* one = name ? all.find(*name) : nullptr;
  return one ? *one : all.at(usual);
}

}  // namespace

const CetShape& cetShape(const Traits& t, const Named<CetBuild>& builds, double open) {
  return t.kept.get<CetShape>([&] {
    CetShape s;
    const auto B = [&](std::string_view n) { const double* v = t.body.find(n); return v ? *v : 1; };
    s.b = chosen(builds, t, "build", builds.front().first);
    const CetBuild& b = s.b;
    s.long_ = B("long"), s.bulk = B("bulk"), s.beakLong = B("beak"), s.size = B("head") * (1 + 0.08 * t.toon);
    if (!b.beak.empty()) s.z0 = b.beak[0][0];
    const double size = s.size;
    s.h = Hull(mapped(b.st, [&](const Station& q) { const double g = s.bulk * s.big(q.z); return Station{s.Z(q.z), q.y * g, q.w * g, q.up * g, orElse(q.down, q.up) * g}; }));
    const Hull& h = s.h;
    s.er = b.eye.r * B("eyes") * (1 + 0.15 * t.toon) * sqrt(size);
    s.eye = h.on(s.Z(b.eye.z), b.eye.round, b.eye.out - s.er * 0.5);
    s.mouth = {.corner = s.P(b.mouth.corner[0], b.mouth.corner[1]), .tip = s.P(b.mouth.tip[0], b.mouth.tip[1]), .open = open, .gap = 0.0075, .sag = b.mouth.sag * size};
    const auto tube = [&](const List<V4>& q) { return mapped(q, [&](const V4& e) { return TubeKey{s.P(e[1], e[0]), {e[2] * s.bulk * size, e[3] * s.bulk * size}}; }); };
    s.beak = tube(b.beak), s.jaw = tube(b.jaw);
    s.blow = h.top(s.Z(b.blow));
    if (s.beak.empty()) s.tip = {0, h.at(h.nose()).y, h.snout()};
    else s.tip = {0, s.beak.back().p[1], s.beak.back().p[2] + s.beak.back().r.y};
    // its fins, each by the line of its middle
    const FinLine &arm = chosen(FLIPPERS(), t, "flippers", "sickle"), &fluke = chosen(FLUKES(), t, "flukes", "sickle");
    const double A = B("flippers"), K = B("flukes");
    const V3 root = h.on(s.Z(b.arm[0]), b.arm[1], -0.03);
    const Outline e = h.at(h.end());
    const Str* kind = t.options.find("flippers");
    s.fins.push_back(blade("Flipper", "Chest", "arm", mapped(arm.path, [&](const V3& p) { return V3{root[0] + p[0] * A, root[1] + p[1] * A, root[2] + p[2] * A}; }), mapped(arm.chord, [&](double c) { return c * lerp(1, A, 0.6); }), {.pair = true, .joints = kind && *kind == "wing" ? 4 : 3}));
    const Str* fin = t.options.find("fin");
    if (!fin || *fin != "none") {
      const DorsalLine& d = chosen(DORSALS(), t, "fin", "sickle");
      const double F = B("fin"), z = s.Z(b.fin);
      s.fins.push_back(blade("Dorsal", z < s.Z(b.back[0]) ? "Loin" : "Body", "back", mapped(d.path, [&](const YZ& p, int i) { return V3{0, h.top(z - (i ? p[0] * F : 0))[1] + (i ? p[1] * F : -0.03), z - p[0] * F}; }), mapped(d.chord, [&](double c) { return c * lerp(1, F, 0.5); }), {.joints = d.path.size() > 3 ? 2 : 1}));
    }
    s.fins.push_back(blade("Fluke", "Tail" + std::to_string(b.tail.size()), "tail", mapped(fluke.path, [&](const V3& p) { return V3{p[0] * K, e.y + p[1] * K, h.end() - p[2] * K}; }), mapped(fluke.chord, [&](double c, int i) { return c * (i ? K : 1); }), {.pair = true, .joints = 2}));
    const auto along = [&](const Doubles& z) { return mapped(z, [&](double v) { return s.Z(v); }); };
    s.joints = {.hull = h, .head = s.Z(b.head), .chest = along(b.chest), .back = along(b.back), .tail = along(b.tail), .jaw = YZ{s.mouth.corner[1] + 0.004, s.mouth.corner[2] - 0.006}, .eye = s.eye, .style = b.style};
    return s;
  });
}
Skel cetSkeleton(const CetShape& s) {
  Skel sk = swimmer(s.joints);
  const CetBuild& b = s.b;
  for (const Fin& f : s.fins) addFin(sk, f);
  if (b.melon) sk.bone("Melon", "Head", s.P(b.melon->y, b.melon->z - b.melon->rz * 0.8));
  sk.bone("Spout", "Head", {0, s.blow[1] - 0.022, s.blow[2]});
  if (b.pleats) sk.bone("Throat", "Head", {0, s.mouth.corner[1] * 0.4, lerp(s.mouth.corner[2], s.Z(b.pleats->to), 0.2)});
  return sk;
}

V3 lip(const CetShape& s, double z, double g, double inside) {
  const V3 &c = s.mouth.corner, &p = s.mouth.tip;
  const double l = hypot(p[1] - c[1], p[2] - c[2]) * 1.6, u = clamp((z - c[2]) / l, 0, 1), y = lerp(c[1], p[1], (z - c[2]) / (p[2] - c[2])) - s.mouth.sag * 4 * u * (1 - u) + g * (0.0035 + max(0, z - c[2]) * tan((s.mouth.open * PI) / 360));
  // (ahead of the hull the beak goes on)
  const Outline e = s.h.at(z);
  const double v = clamp((y - e.y) / (y > e.y ? e.up : e.down), -0.96, 0.96), hull = z < s.h.snout() && !s.b.box ? e.w * sqrt(1 - v * v) : 0;
  const List<TubeKey>& K = s.b.box ? s.jaw : s.beak;
  double w = 0;
  for (size_t i = 0; i + 1 < K.size(); i++) if (z >= K[i].p[2] && z <= K[i + 1].p[2]) w = lerp(K[i].r.x, K[i + 1].r.x, (z - K[i].p[2]) / (K[i + 1].p[2] - K[i].p[2]));
  return {max(hull, w) * (1 - inside), y, z};
}

void finFlesh(Kit& k, const Fin& fin, const FinFlesh& o) {
  const FinSurface at = finSurface(fin);
  const Curve a = at(0), b = at(1);
  const int n = o.n;
  const auto [t0, t1] = o.thick;
  const SwimSkel& sk = skelOf(k);
  struct Cut { Vec3 m, d; double v; };
  const auto pts = filled(n, [&](int i) { const double v = double(i) / (n - 1); const Vec3 p = a(v), q = b(v); return Cut{p.clone().lerp(q, 0.5), q.clone().sub(p), v}; });
  TubeForm form{.part = fin.name, .bones = {fin.on[0]}, .k = 0.01, .side = sk.frames.at(fin.name).normal, .e = 2.7, .cap = 0.7};
  const auto chains = sk.bones(fin);
  for (const Str& x : chains[0]) form.bones.push_back(fin.pair ? "Left" + x : x);
  for (int i = 0; i < n; i++) {
    const Vec3 &m = pts[i].m, &d = pts[i].d, way = pts[min(n - 1, i + 1)].m.clone().sub(pts[max(0, i - 1)].m).normalize();
    const double l = d.length(), wide = sqrt(max(0.05, 1 - pow(l > 1e-6 ? d.dot(way) / l : 0, 2))) * l * 0.5;
    form.keys.push_back({m.toArray(), {lerp(t0, t1, pow(pts[i].v, 0.8)), max(t1 * 1.1, wide)}});
  }
  const auto draw = [&] { k.flesh.limb(fin.name, o.k, [&] { k.flesh.tube(form); }); };
  if (fin.pair) k.flesh.both(draw);
  else draw();
}
void cetFlesh(Kit& k, const CetShape& s) {
  const Hull& h = s.h;
  const CetBuild& b = s.b;
  const Mouth& m = s.mouth;
  Flesh& f = k.flesh;
  const double g = s.size * k.b("bulk");
  f.cell = 0.0112;
  const List<Str> bones = along(k);
  if (!b.box) f.tube({.part = "trunk", .bones = bones, .keys = h.keys(15), .k = 0.03});
  else {
    // a head like a box, its front all but flat, on a round body
    const double z = s.Z(*b.box);
    f.tube({.part = "trunk", .bones = bones, .keys = h.keys(13, z + 0.09), .k = 0.05});
    f.tube({.part = "trunk", .bones = {"Head"}, .keys = h.keys(8, h.nose(), z - 0.02), .k = 0.05, .e = 3, .cap = 0.42});
  }
  if (b.melon) { const auto [y, z, rx, ry, rz] = *b.melon; f.ball({.part = "melon", .bone = "Melon", .at = s.P(y, z), .r = {rx * g * k.b("melon"), ry * g * k.b("melon"), rz * s.size * k.b("melon")}, .k = 0.028}); }
  if (!s.beak.empty()) f.tube({.part = "beak", .bones = {"Head"}, .keys = s.beak, .k = 0.014});
  if (!s.jaw.empty()) f.tube({.part = "jaw", .bones = {"Jaw"}, .keys = s.jaw, .k = 0.016});
  // (round lips: where the skin meets the mouth at a sharp angle the mesh makes teeth of its own)
  f.mouth({.corner = m.corner, .tip = m.tip, .open = m.open, .gap = m.gap, .sag = m.sag, .k = s.beak.empty() ? 0.011 : 0.0085});
  { const double middle = (m.corner[1] + m.tip[1]) / 2 - m.sag; f.finer('y', min(m.corner[1], m.tip[1], middle) - 0.02, max(m.corner[1], m.tip[1], middle) + 0.02, s.beak.empty() ? 1.6 : 1.4); }
  const auto [ex, ey, ez] = s.eye;
  const double r = s.er;
  f.both([&, ex = ex, ey = ey, ez = ez] {
    // the brow, the pouch under the eye, and the socket
    f.tube({.part = "trunk", .bones = {"Head"}, .keys = {{{ex * 0.97, ey + r * 0.5, ez + r * 1.9}, r * 0.26}, {{ex + r * 0.12, ey + r * 1.15, ez + r * 0.1}, r * 0.44}, {{ex * 0.99, ey + r * 0.5, ez - r * 2}, r * 0.26}}, .k = 0.016});
    f.crease({{ex + r * 0.1, ey - r * 0.7, ez + r * 1.5}, {ex + r * 0.4, ey - r * 1.5, ez}, {ex, ey - r * 0.8, ez - r * 1.7}}, r * 0.35, r * 0.16);
    f.dig({.cut = "socket", .at = {ex + r * 0.3, ey, ez}, .r = r, .k = 0.005});
  });
  // the blowhole: a bent slit on a low swelling
  const double by = s.blow[1], bz = s.blow[2], q = 0.02 * s.size;
  f.ball({.part = "trunk", .bone = "Head", .at = {0, by - q * 0.55, bz - q * 0.2}, .r = {q * 1.7, q * 0.85, q * 2}, .k = 0.02});
  f.dig({.cut = "blow", .k = 0.004, .keys = mapped(List<double>{-1, 0, 1}, [&](double x) { return TubeKey{{x * q * 0.75, by + q * 0.34 - abs(x) * q * 0.12, bz - q * 0.35 * abs(x)}, q * (x ? 0.18 : 0.34)}; })});
  const DorsalLine* fin = DORSALS().find(k.opt("fin"));
  const V2 D = fin ? fin->thick : V2{0.02, 0.009};
  for (const Fin& n : s.fins) finFlesh(k, n, {.thick = n.name == "Dorsal" ? D : n.name == "Fluke" ? V2{0.017, 0.0088} : V2{0.024, 0.0095}, .k = n.name == "Fluke" ? 0.03 : 0.036, .n = n.name == "Dorsal" ? 6 : 7});
  f.finer('z', m.corner[2] - 0.03, s.tip[2] + 0.01, 1.45);
  if (!s.beak.empty()) f.finer('z', s.beak[0].p[2] + 0.035, s.tip[2] + 0.01, 1.9);
  // (past the body there are only fins, thin ones: finer cells cost little there, and their edges come out clean)
  double wide = -INF, top = -INF, low = INF;
  for (const Outline& e : h.st) wide = max(wide, e.w), top = max(top, e.y + e.up), low = min(low, e.y - e.down);
  wide += 0.012, top += 0.012, low -= 0.012;
  f.finer('y', top, top + 0.6, 1.6);
  f.finer('y', low - 0.6, low, 1.4);
  f.finer('x', wide, wide + 0.6, 1.5);
  f.finer('x', -wide - 0.6, -wide, 1.5);
  f.finer('z', h.end() - 0.4, h.end() - 0.012, 1.5);
}

void pegs(Kit& k, const CetShape& s, int n, double long_, const PegOptions& o) {
  const V3 &c = s.mouth.corner, &p = s.mouth.tip;
  const double len = min(p[2], s.tip[2]) - c[2];
  for (int g : {1, -1}) {
    if (g > 0 && !o.upper) continue;
    k.sides([&](int sd) {
      for (int i = 0; i < n; i++) {
        const double f = lerp(o.from, o.to, (i + (g > 0 ? 0 : 0.5)) / n), l = long_ * (1 - 0.35 * abs(2 * f - 1.1));
        const V3 q = lip(s, c[2] + len * f, g, 0.42);
        const double y = q[1] + g * 0.004;
        k.spike("tooth", {{q[0] * sd, y, q[2]}, {q[0] * sd, y - g * l * 0.6, q[2] - l * 0.06}, {q[0] * 0.97 * sd, y - g * l, q[2] - l * o.lean}}, l * o.thick, k.on(g > 0 ? "Head" : "Jaw"), {.tip = 0.3, .cols = 6, .steps = 3});
      }
    });
  }
}

void cetParts(Kit& k, const CetShape& s, const CetParts& o) {
  const CetBuild& b = s.b;
  const Hull& h = s.h;
  const Mouth& m = s.mouth;
  const double L = k.b("long");
  k.eye({.at = s.eye, .r = s.er, .dir = {1, 0.06, 0.36}, .iris = o.iris, .pupil = o.pupil, .lid = b.eye.lid, .slant = b.eye.slant, .rim = 0.3});
  const double zc = m.corner[2], zt = min(m.tip[2], s.tip[2]);
  const auto at = [&](double f) { return lip(s, lerp(zc, zt, f), -1); };
  k.cord("tongue", mapped(List<double>{0.02, 0.3, 0.6}, [&](double f) { const V3 q = at(f); return V3{0, q[1] - 0.007, q[2]}; }), Girth(0.0055, max(0.006, at(0.55)[0] * 0.55)), k.on("Jaw"));
  // its breath, forty times smaller than it is blown
  const Vec3 c = v3(k.j("Spout"));
  const double q = o.plume / 40, lean = o.tilt * q;
  const Skin sk = k.on("Spout");
  static const List<V4> ONE{{0, 0, 1, 0.13}, {-0.22, -0.06, 0.82, 0.1}, {0.22, -0.06, 0.82, 0.1}, {0.04, 0.2, 0.7, 0.09}, {-0.05, -0.28, 0.72, 0.1}, {0.36, -0.16, 0.5, 0.07}, {-0.36, -0.16, 0.5, 0.07}};
  static const List<V4> TWIN{{-0.34, -0.1, 0.94, 0.12}, {0.34, -0.1, 0.94, 0.12}, {-0.16, 0.02, 1.02, 0.13}, {0.16, 0.02, 1.02, 0.13}, {-0.52, -0.2, 0.66, 0.09}, {0.52, -0.2, 0.66, 0.09}, {0, -0.24, 0.74, 0.11}};
  for (const V4& jet : o.twin ? TWIN : ONE) {
    const double dx = jet[0], dz = jet[1], up = jet[2], r = jet[3];
    // up out of the hole, over at the top, and its end falls in a drop
    const auto pts = filled(12, [&](int i) { const double f = i / 11.0, a = f * 1.14; return Vec3(c.clone().add(Vec3(dx * a * a * q * 0.8, (a * (2 - a) * up - 0.05) * q, dz * a * a * q * 0.8 + lean * a))); });
    sweep(k.sink("spray"), pts, [&](double f) { return r * q * (0.26 + 0.92 * smoothstep(0, 0.75, f) - 0.5 * smoothstep(0.86, 1, f)); }, sk, {.cols = 7, .caps = true});
    const Vec3& e = pts[11];
    for (int i = 0; i < 3; i++) {
      const double a = i * 2.3 + dx * 9, d = r * q * (0.34 - 0.07 * i);
      k.bead("spray", e.clone().add(Vec3((dx * 0.35 + 0.09 * cos(a)) * q, (0.12 - 0.13 * i) * q, (dz * 0.35 + 0.09 * sin(a)) * q)), {d * 0.8, d * 1.2, d * 0.8}, sk, {.rows = 5, .cols = 7});
    }
  }
  places(k, h, {.hat = s.Z(o.hat), .collar = s.Z(o.collar), .girth = o.girth * L, .saddle = o.saddle * L, .tail = lerp(h.end(), s.Z(b.tail[0]), 0.28)});
  Anchor& hat = k.anchors["hat"];
  hat.r = min(hat.r * 0.66, 0.085);
  k.anchor("nose", {.bone = "Head", .at = s.tip, .up = {0, 0.3, 1}, .ahead = {0, 0, 1}, .r = s.beak.empty() ? h.at(h.nose() - 0.02).w : s.beak.back().r.x});
}

// ---- paint ------------------------------------------------------------------------------------------------------------------------------------
CetSpot cetSpot(const Spot& p, const CetShape& s, const Traits& t) {
  const double* L = t.body.find("long");
  const Outline e = s.h.at(clamp(p.z, s.h.end(), s.h.nose()));
  CetSpot q;
  if (isCetFin(p.part)) q.fin = p.part;
  q.trunk = q.fin.empty();
  q.z = p.z / (L ? *L : 1);
  q.hi = clamp((p.y - e.y) / (p.y > e.y ? e.up : e.down), -1.3, 1.3);
  q.wild = (noise(p.x, p.y, p.z, 0.08, t.seed) - 0.5) * 0.3 + (noise(p.x, p.y, p.z, 0.028, t.seed + 3) - 0.5) * 0.12;
  return q;
}
double shoulder(const Spot& p, const CetShape& s, double wide) {
  return p.part == "Flipper" ? 1 : p.nx * p.x > 0 || p.x ? 1 - edge(p.from(s.fins[0].lines[0], true), wide + (noise(p.x, p.y, p.z, 0.02, 7) - 0.5) * 0.006, 0.004) : 0;
}
void wet(Spot& p, const CetSpot& q, const CetShape& s, const RGB& light, double much) {
  if (!q.trunk) return;
  if (s.b.melon) {
    const auto& [y, z, rx, ry, rz] = *s.b.melon;
    const double B = s.size, up = ry, far = rz;
    const V3 o = s.P(y, z, rx);
    const auto at = [&](double a, double b) { return V3{o[0] * cos(a) * cos(b), o[1] + up * B * sin(b), o[2] + far * B * sin(a) * cos(b)}; };
    const List<V3> l{at(0.35, 0.78), at(0.55, 0.78), at(0.78, 0.78)};
    p.mix(light, 1.3 * much * (1 - edge(p.from(l, false), 0.0105, 0.005))).mix(light, 1.3 * much * p.near(at(1.08, 0.76), 0.0095, 0.3));
  }
  if (q.z > s.b.head + 0.05) return;
  const double n = noise(p.x, p.y, p.z * 0.35, 0.05, 41), at = 0.62 + 0.1 * sin(q.z * 11 + 1);
  p.mix(light, much * (1 - edge(abs(q.hi - at), 0.05 * smoothstep(0.42, 0.7, n) + 0.002, 0.02)) * edge(n, 0.42, 0.06));
  p.mix(light, much * 0.7 * (1 - edge(abs(q.hi - at + 0.15), 0.022 * smoothstep(0.5, 0.75, n), 0.02)) * edge(n, 0.5, 0.06));
}
double lines(const Spot& p, const CetSpot& q, double much, double seed, double gap) {
  const double n = noise(p.x, p.y, p.z, 0.13, seed), v = q.hi / gap + n * 1.6, i = floor(v), u = q.z / 0.13 + hash(i * 3.7 + seed) * 9, j = floor(u), f = u - j;
  if (hash(i * 5.1 + j * 11.3 + seed) > much) return 0;
  const double w = 0.13 * pow(sin(PI * f), 0.7);
  return 1 - smoothstep(w * 0.6, w, abs(v - i - 0.5));
}
void cetFace(Spot& p, const CetShape& s, const Rec<RGB>& c, double lipline, double deep) {
  p.cut = {};
  const double q = 0.02 * s.size, slit = abs(p.z - s.blow[2] + 0.35 * abs(p.x)) / (q * 0.24) + smoothstep(q * 0.6, q * 0.95, abs(p.x));
  const RGB& dark = c["dark"];
  if (p.ny > 0 && p.y > s.blow[1] - q * 2) p.mix({dark[0] * 0.35, dark[1] * 0.35, dark[2] * 0.35}, 1 - edge(slit, 1, 0.3));
  const auto [ex, ey, ez] = s.eye;
  const double e = max(p.near({ex, ey, ez}, s.er * 1.2, 0.1), p.near({-ex, ey, ez}, s.er * 1.2, 0.1));
  p.tone(1 - lipline * inMouth(p, s.mouth, 0.0055));
  const double inner = inMouth(p, s.mouth, 0.0015);
  // (just behind the lips it is dark, so that a mouth that is shut is a line)
  if (inner > 0) p.mix(c["mouth"], inner).tone(1 - 0.8 * inner * (1 - edge(lip(s, p.z, 0)[0] - abs(p.x), deep, deep * 0.9)));
  p.tone(1 - 0.72 * e);
}

// ---- for what they wear ----------------------------------------------------------------------------------------------------------------------------
List<V2> times(double r, List<V2> profile) {
  for (V2& q : profile) q = {q[0] * r, q[1] * r};
  return profile;
}
Mat4 shift(const Mat4& m, double x, double y, double z, double rx, double ry, double rz) {
  Mat4 o = m.clone().multiply(Mat4().makeTranslation(x, y, z));
  if (ry) o.multiply(Mat4().makeRotationY(ry * DEG));
  if (rx) o.multiply(Mat4().makeRotationX(rx * DEG));
  if (rz) o.multiply(Mat4().makeRotationZ(rz * DEG));
  return o;
}
void strand(Kit& k, std::string_view ch, const Pts& pts, const Of<Girth(double f)>& r, const SkinAlong& skin, const StrandOptions& o) {
  const Curve c = curve(pts);
  const int n = max(6, int(pts.size()) * 4);
  sweep(k.sink(ch), filled(n + 1, [&](int i) { return c(double(i) / n); }), r, skin, {.closed = o.closed, .cols = o.cols, .caps = o.caps, .up = o.up, .flip = o.flip});
}
void rope(Kit& k, std::string_view ch, const List<RingPoint>& pts, double r, const SkinAlong& skin, bool closed) {
  List<RingPoint> c = pts;
  if (closed) c.push_back(pts[0]);
  const int N = int(c.size()) - 1;
  Doubles run{0};
  for (int i = 1; i <= N; i++) run.push_back(run[i - 1] + c[i].p.distanceTo(c[i - 1].p));
  const double L = run[N], turns = max(1, round(L / (r * 7.5)));
  const int n = int(min(260, max(8, round(turns * (k.detail > 0.55 ? 6 : 4)))));
  struct On { Vec3 p, n, b; };
  const auto at = [&](double f) {
    int i = 0;
    while (i < N - 1 && run[i + 1] < f * L) i++;
    const double u = clamp((f * L - run[i]) / either(run[i + 1] - run[i], 1), 0, 1);
    const RingPoint &a = c[i], &b = c[i + 1];
    const Vec3 t = b.p.clone().sub(a.p).normalize();
    Vec3 out = a.n.clone().lerp(b.n, u).addScaledVector(t, 0);
    out.addScaledVector(t, -out.dot(t)).normalize();
    return On{a.p.clone().lerp(b.p, u), out, Vec3().crossVectors(t, out)};
  };
  for (int s = 0; s < 3; s++) {
    const auto way = filled(closed ? n : n + 1, [&](int i) {
      const double f = double(i) / n, a = TAU * (s / 3.0 + turns * f);
      const On q = at(f);
      return Vec3(q.p.clone().addScaledVector(q.n, cos(a) * r * 0.5).addScaledVector(q.b, sin(a) * r * 0.5));
    });
    sweep(k.sink(ch), way, r * 0.6, skin, {.closed = closed, .cols = 5, .caps = !closed});
  }
}
void chain(Kit& k, std::string_view ch, const List<RingPoint>& pts, double r, const SkinAt& skin, bool closed) {
  List<RingPoint> c = pts;
  if (closed) c.push_back(pts[0]);
  Doubles run{0};
  for (size_t i = 1; i < c.size(); i++) run.push_back(run[i - 1] + c[i].p.distanceTo(c[i - 1].p));
  const double L = run.back();
  const int n = int(max(2, 2 * round(L / (r * 2.5) / 2))), last = int(c.size()) - 2;
  for (int j = 0; j < n; j++) {
    const double d = ((j + 0.5) / n) * L;
    int i = 0;
    while (i < last && run[i + 1] < d) i++;
    const double u = (d - run[i]) / either(run[i + 1] - run[i], 1);
    const Vec3 t = c[i + 1].p.clone().sub(c[i].p).normalize(), o = c[i].p.clone().lerp(c[i + 1].p, u);
    Vec3 out = c[i].n.clone().lerp(c[i + 1].n, u);
    out.addScaledVector(t, -out.dot(t)).normalize();
    const Vec3 w = j % 2 ? out : Vec3().crossVectors(t, out);
    const Skin sk = skin(o);
    k.cord(ch, filled(13, [&](int q) { const double a = (q / 12.0) * TAU; return Vec3(o.clone().addScaledVector(t, cos(a) * r * 1.75).addScaledVector(w, sin(a) * r)); }), r * 0.36, sk, {.cols = 5});
  }
}

// ---- movement ---------------------------------------------------------------------------------------------------------------------------------
void spout(APose& p, double t, double at, double last, double size) {
  if (!p.skel.has("Spout")) return;
  const double f = (t - at) / last, up = smoothstep(0, 0.22, f) * (1 - smoothstep(0.5, 1, f)), wide = (0.45 + 0.75 * smoothstep(0, 0.7, f)) * smoothstep(0, 0.06, f) * (1 - smoothstep(0.86, 1, f));
  if (f > 0 && f < 1) p.scales.set("Spout", {1 + 40 * size * wide, 1 + 40 * size * up, 1 + 40 * size * wide});
}
void melon(APose& p, double k) {
  if (k && p.skel.has("Melon")) p.scales.set("Melon", {1 + 0.1 * k, 1 + 0.14 * k, 1 + 0.1 * k});
}
void wink(APose& p, const Str& side, double k, double deg) {
  const auto [x, y, z] = p.skel.lidAxis;
  const int g = side == "Left" ? 1 : -1;
  about(p, side + "Lid", Vec3(x, y * g, z * g), k * deg);
}
void arc(APose& p, double deg) {
  p.spine({.arch = -deg * 0.42}).head({.up = deg * 0.16});
  p.tail({.curl = deg * 0.42});
}
OwnClips cetClips() {
  OwnClips all;
  for (const char* n : {"Idle", "LookAround", "Alert", "Swim", "SwimFast", "Glide", "SwimBack", "TurnLeft", "TurnRight", "Circle", "Dive", "Rise", "Dart"}) {
    const AnimalClip& c = SWIMMER()[n];
    all.emplace_back(n, c.with({.fn = [first = c.fn](APose& p, double t, double u, const ClipContext& a) { first(p, t, u, a); p.gape = styleOf(p).gape; }}));
  }
  return all;
}

}  // namespace fx::animals::cetaceans
