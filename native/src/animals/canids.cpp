#include "canids.h"

#include "../core/prims.h"
#include "wear.h"

namespace fx::animals::canids {

using namespace quadruped_clips;

void legs(Kit& k, const LegLook& o) {
  Flesh& f = k.flesh;
  const double u = o.u, w = o.bulk, fat = o.fat, thin = 0.7 + 0.3 * w;
  f.both([&] {
    const V3 bl = k.j("LeftBlade"), sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), wr = k.j("LeftHand"), ba = k.j("LeftPaw"), hp = k.j("LeftThigh"), kn = k.j("LeftShin"), ho = k.j("LeftFoot"), bt = k.j("LeftToe");
    f.limb("fore", 0.04, [&] {
      f.tube({.part = "foreleg", .bones = {"LeftBlade", "LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw"}, .keys = {
        {.p = {bl[0] * 0.9, lerp(sh[1], bl[1], 0.75), lerp(sh[2], bl[2], 0.75)}, .r = {0.034 * w * u + fat, 0.075 * u}},
        {.p = {sh[0] * 0.98, sh[1] + 0.02 * u, sh[2] - 0.035 * u}, .r = {0.046 * w * u + fat, 0.068 * u, 0.074 * u}},
        {.p = {el[0], el[1] + 0.02 * u, el[2] + 0.012 * u}, .r = {0.038 * thin * u + fat * 0.8, 0.044 * u, 0.05 * u + fat}},
        {.p = {el[0], lerp(el[1], wr[1], 0.36), lerp(el[2], wr[2], 0.36) + 0.006 * u}, .r = {0.0285 * thin * u + fat * 0.4, 0.031 * u}},
        {.p = {wr[0], wr[1] + 0.045 * u, wr[2] + 0.003 * u}, .r = {0.0215 * thin * u, 0.0225 * u}},
        {.p = {wr[0], wr[1], wr[2] + 0.003 * u}, .r = {0.0265 * thin * u, 0.027 * u}},
        {.p = {lerp(wr[0], ba[0], 0.6), lerp(wr[1], ba[1] + 0.03 * u, 0.6), lerp(wr[2], ba[2] - 0.012 * u, 0.6)}, .r = {0.0235 * thin * u, 0.022 * u}},
        {.p = {ba[0], ba[1] + 0.022 * u, ba[2] - 0.006 * u}, .r = {0.027 * thin * u * o.paw, 0.022 * u}},
      }, .k = 0.018, .side = {1, 0, 0}});
      // the point of the elbow, and the pad behind the wrist
      f.ball({.part = "foreleg", .bone = "LeftForearm", .at = {el[0] + 0.004 * u, el[1] + 0.022 * u, el[2] - 0.034 * u}, .r = {0.019 * u, 0.026 * u, 0.02 * u}, .k = 0.018 * u});
      f.ball({.part = "foreleg", .bone = "LeftHand", .at = {wr[0], wr[1] - 0.012 * u, wr[2] - 0.024 * u}, .r = {0.01 * u, 0.014 * u, 0.01 * u}, .k = 0.01 * u});
      paw(f, ba, "LeftPaw", u * o.paw);
    });
    const double mx = kn[0] + 0.004 * u, my = lerp(hp[1], kn[1], 0.5), mz = lerp(hp[2], kn[2], 0.5);
    f.limb("hind", 0.045, [&] {
      f.tube({.part = "hindleg", .bones = {"LeftThigh", "LeftShin", "LeftFoot", "LeftToe"}, .keys = {
        {.p = {hp[0] * 0.82, hp[1] + 0.015 * u, hp[2] + 0.005 * u}, .r = {0.052 * w * u + fat, 0.085 * u, 0.09 * u}},
        {.p = {mx, my, mz - 0.012 * u}, .r = {0.053 * w * u + fat, 0.07 * u, 0.082 * u + fat}},
        {.p = {kn[0] + 0.004 * u, kn[1] + 0.005 * u, kn[2] - 0.02 * u}, .r = {0.04 * thin * u + fat * 0.5, 0.042 * u, 0.052 * u + fat}},
        {.p = {lerp(kn[0], ho[0], 0.45), lerp(kn[1], ho[1], 0.45), lerp(kn[2], ho[2], 0.45) + 0.004 * u}, .r = {0.0265 * thin * u, 0.03 * u, 0.034 * u}},
        {.p = {lerp(kn[0], ho[0], 0.82), lerp(kn[1], ho[1], 0.82), lerp(kn[2], ho[2], 0.82) + 0.008 * u}, .r = {0.0185 * thin * u, 0.02 * u, 0.026 * u}},
        {.p = {ho[0], ho[1] - 0.004 * u, ho[2] + 0.008 * u}, .r = {0.0215 * thin * u, 0.021 * u, 0.028 * u}},
        {.p = {lerp(ho[0], bt[0], 0.5), lerp(ho[1], bt[1], 0.5), lerp(ho[2], bt[2], 0.5)}, .r = {0.0195 * thin * u, 0.0205 * u}},
        {.p = {bt[0], bt[1] + 0.02 * u, bt[2] - 0.004 * u}, .r = {0.0255 * thin * u * o.paw, 0.022 * u}},
      }, .k = 0.018, .side = {1, 0, 0}});
      // the heel stands out behind, with the hollow before its tendon
      f.ball({.part = "hindleg", .bone = "LeftFoot", .at = {ho[0], ho[1] + 0.012 * u, ho[2] - 0.016 * u}, .r = {0.0145 * u, 0.02 * u, 0.016 * u}, .k = 0.014 * u});
      paw(f, bt, "LeftToe", u * o.paw * 0.94);
    });
    // the muscles are drawn in: the blade's edge, the arm, the haunch before the flank, the thigh's two heads
    f.crease({{bl[0] + 0.02, bl[1] - 0.01, bl[2] - 0.055 * u}, {sh[0] + 0.03, lerp(bl[1], sh[1], 0.55), sh[2] - 0.11 * u}, {el[0] + 0.03, el[1] + 0.05 * u, el[2] - 0.045 * u}}, 0.014 * u, 0.008 * u);
    f.crease({{sh[0] + 0.03, sh[1] + 0.1 * u, sh[2] + 0.01 * u}, {sh[0] + 0.045, sh[1] + 0.01 * u, sh[2] - 0.01 * u}, {el[0] + 0.03, el[1] + 0.045 * u, el[2] + 0.02 * u}}, 0.011 * u, 0.0045 * u);
    f.crease({{hp[0] + 0.01, hp[1] + 0.08 * u, hp[2] + 0.075 * u}, {hp[0] + 0.03, hp[1] - 0.05 * u, hp[2] + 0.105 * u}, {kn[0] + 0.03, kn[1] + 0.05 * u, kn[2] + 0.035 * u}}, 0.015 * u, 0.009 * u);
    f.crease({{hp[0] + 0.03, hp[1] - 0.01 * u, hp[2] - 0.03 * u}, {mx + 0.04, my - 0.02 * u, mz - 0.045 * u}, {kn[0] + 0.02, lerp(kn[1], ho[1], 0.3), lerp(kn[2], ho[2], 0.3)}}, 0.011 * u, 0.005 * u);
  });
}

void paw(Flesh& f, const V3& at, const Str& bone, double u) {
  const auto [x, y, z] = at;
  const double low = y;  // (what is under the joint is the pad: it stays on the ground however big the paw is)
  f.ball({.part = "paw", .bone = bone, .at = {x, low * 0.92, z}, .r = {0.033 * u, low * 0.9, 0.034 * u}, .k = 0.014 * u});
  for (const auto& [dx, dz, s] : {V3{-0.027, 0.016, 0.9}, V3{-0.0095, 0.031, 1}, V3{0.0095, 0.031, 1}, V3{0.027, 0.016, 0.9}}) {
    f.ball({.part = "paw", .bone = bone, .at = {x + dx * u, low * 0.62, z + dz * u}, .r = {0.0112 * u * s, min(low * 0.62, 0.02 * u), 0.021 * u * s}, .k = 0.0035 * u});
    f.ball({.part = "paw", .bone = bone, .at = {x + dx * u, low * 1.02, z + (dz - 0.009) * u}, .r = {0.0096 * u * s, 0.0105 * u, 0.0125 * u}, .k = 0.006 * u});
  }
}
void pawClaws(Kit& k, double u, double len) {
  for (const Str bone : {"Paw", "Toe"}) {
    const auto [x, y, z] = k.j("Left" + bone);
    const double s = bone == "Toe" ? 0.94 * u : u;
    List<V3> at;
    for (const auto& [dx, dz] : {V2{-0.027, 0.034}, V2{-0.0095, 0.05}, V2{0.0095, 0.05}, V2{0.027, 0.034}}) at.push_back({x + dx * s, y * 0.55, z + dz * s});
    k.claws(bone, at, len * s, 0.0052 * s, {.drop = 0.6});
  }
}

void mouth(Kit& k, const MouthLook& o) {
  const auto h = k.local("Head", o.hs);
  const double m = lerp(o.corner, o.tip, 0.5);
  const auto at = [&](double z) { return o.y - o.drop * clamp((z - o.corner) / (o.tip - o.corner), 0, 1); };
  const List<V3> up{h(o.end, at(o.tip) + 0.004, o.tip - 0.016), h(o.wide, at(m) + 0.004, m), h(o.wide * 1.1, at(o.corner) + 0.003, o.corner + 0.022)};
  const auto low = mapped(up, [&](const V3& p, int i) { return V3{p[0] * 0.88, p[1] - (0.012 - 0.003 * i) * o.hs, p[2] - 0.006 * o.hs}; });
  k.teeth(up, 7, [&](double f) { return o.hs * (f < 0.1 ? 0.0095 * o.fang : f < 0.3 ? 0.0035 : 0.005); }, {0, -1, 0}, "Head");
  k.teeth(low, 6, [&](double f) { return o.hs * (f < 0.1 ? 0.0095 * min(1.3, o.fang) : 0.0048); }, {0, 1, 0}, "Jaw");
  // (small ones across the front)
  k.teeth({h(0.003, at(o.tip) + 0.003, o.tip - 0.013), h(o.end * 0.7, at(o.tip) + 0.003, o.tip - 0.018)}, 3, 0.0034 * o.hs, {0, -1, 0}, "Head");
  k.teeth({h(0.003, at(o.tip) - 0.009, o.tip - 0.017), h(o.end * 0.6, at(o.tip) - 0.009, o.tip - 0.021)}, 3, 0.0036 * o.hs, {0, 1, 0}, "Jaw");
  if (o.bared) for (double s : {1, -1}) k.spike("tooth", {h(s * o.end * 1.04, at(o.tip) + 0.008, o.tip - 0.014), h(s * o.end * 1.16, at(o.tip) - 0.01, o.tip - 0.012), h(s * o.end * 1.08, at(o.tip) - 0.029, o.tip - 0.019)}, 0.0052 * o.hs, k.on("Head"), {.steps = 5});
  k.cord("tongue", {h(0, at(o.corner) - 0.006, o.corner - 0.01), h(0, at(m) - 0.0075, m), h(0, at(o.tip) - 0.0095, o.tip - 0.024)}, Girth(0.0042 * o.hs, o.wide * 0.72 * o.hs), k.on("Jaw"));
}

void eyes(Kit& k, const EyeOptions& o) {
  EyeOptions dull = o;
  dull.glint = 0;
  k.eye(dull);
  const double r = o.r * (1 + 0.12 * k.traits.toon), g = o.glint;
  k.sides([&](int s, const Str& side) {
    const Vec3 z = v3(o.dir).normalize().multiply(Vec3(s, 1, 1)), x = Vec3(0, 1, 0).cross(z).normalize(), y = Vec3().crossVectors(z, x);
    const double a = 0.75 * o.iris;
    const Vec3 d = z.clone().multiplyScalar(cos(a)).addScaledVector(x, -0.5 * sin(a)).addScaledVector(y, 0.87 * sin(a)).normalize();
    ball(k.sink("glint"), facing(Vec3(o.at[0] * s, o.at[1], o.at[2]).addScaledVector(d, r * 1.02), d, {r * g, r * g, r * 0.035}), k.on(side + (o.bone.empty() ? k.skel.roles.eye : o.bone)), {.rows = 4, .cols = 10});
  });
}
void nose(Kit& k, const V3& at, double r) {
  k.bead("nose", at, {r, r * 0.8, r * 0.85}, k.on("Head"), {.rows = 12, .cols = 18, .warp = [](Vec3& p) {
    p.x *= 1 + 0.28 * p.y;
    if (p.z > 0) p.z -= 0.5 * exp(-pow((abs(p.x) - 0.56) / 0.2, 2) - pow((p.y + 0.12) / 0.26, 2)) + 0.16 * exp(-pow(p.x / 0.1, 2)) * (p.y < 0.2 ? 1 : 0);
  }});
}

double jag(const Spot& p, double gap, double seed) {
  const double v = p.along / gap + 1.6 * noise(p.x, p.y, p.z, gap * 1.7, seed) + p.side * 0.37, i = floor(v), f = v - i, big = 0.45 + 0.75 * hash(i * 7.3 + p.side * 3.1 + seed);
  return (f < 0.74 ? f / 0.74 : (1 - f) / 0.26) * big - 0.4;
}
double fringe(const Spot& p, double n, double seed) {
  const double v = ((p.round * p.side + 180) / 360) * n + 0.8 * noise(p.x, p.y, p.z, 0.05, seed), i = floor(v), f = v - i;
  return (1 - abs(f * 2 - 1)) * (0.45 + 0.75 * hash(i * 5.7 + p.side + seed)) - 0.4;
}

void under(Kit& k, const Sheet& grid, const Sheet* nor) {
  const size_t m = grid.size() >> 1, c = grid[0].size() >> 1;
  List<Vec3> pts;
  if (nor) {
    for (double h : {0.0, 0.035, 0.07, 0.105}) for (size_t i = 0; i < grid.size(); i++) for (size_t j = 0; j < grid[i].size(); j++) pts.push_back(grid[i][j].clone().addScaledVector((*nor)[i][j], h));
  } else for (const auto& r : grid) pts.insert(pts.end(), r.begin(), r.end());
  k.press(pts, min(0.06, max(0.018, grid[m][c].distanceTo(grid[m][c - 1]), grid[m][c].distanceTo(grid[m - 1][c]))));
}

// ---- what they wear ------------------------------------------------------------------------------------------------------------------------------
Sheet cloak(Kit& k, std::string_view channel, const Pts& line, const CoverOptions& o) {
  struct Back { Kit& k; decltype(k.ringBy) ring; decltype(k.trunkAt) trunkAt; ~Back() { k.ringBy = ring; k.trunkAt = trunkAt; } } back{k, k.ringBy, k.trunkAt};
  k.ringBy = [&k, was = k.ringBy](const Pt& c, const Pt& z, int n, double off, bool, const RingOptions&) { return was ? was(c, z, n, off, true, {}) : k.ownRing(c, z, n, off, true); };
  k.trunkAt = k.skinAt;
  return k.cover(channel, line, o);
}
Draped drape(Kit& k, std::string_view channel, const List<Section>& secs, const DrapeOptions& o) {
  const int N = int(secs.size()), rows = o.rows ? o.rows : (N - 1) * 3, cols = k.n(o.cols);
  const Curve line = N > 1 ? curve(mapped(secs, [](const Section& s) { return v3(s.c); })) : Curve();
  const auto way = [&](double f) { return N > 1 ? line(f) : v3(secs[0].c); };
  const auto& skin = o.skin ? o.skin : k.skinAt;
  Draped d;
  List<List<Skin>> skins;
  Doubles far{0};
  for (int i = 1; i < N; i++) far.push_back(far[i - 1] + v3(secs[i].c).distanceTo(v3(secs[i - 1].c)));
  const double all = either(far[N - 1], 1);
  const bool whole = std::none_of(secs.begin(), secs.end(), [](const Section& s) { return s.arc.has_value(); });
  for (int i = 0; i <= rows; i++) {
    const double f = double(i) / rows;
    int a = 0;
    while (a < N - 2 && f * all > far[a + 1]) a++;
    const double t = (f * all - far[a]) / either(a + 1 < N ? far[a + 1] - far[a] : 0, 1);
    const Section &A = secs[a], &B = secs[std::min(N - 1, a + 1)];
    const auto ring = k.ring(way(f), v3(A.z).normalize().lerp(v3(B.z).normalize(), t), 48, 0, o.limbs);
    const V2 r0 = A.arc.value_or(V2{-180, 180}), r1 = B.arc.value_or(V2{-180, 180}), arc{lerp(r0[0], r1[0], t), lerp(r0[1], r1[1], t)};
    const double off = lerp(A.off, B.off, t);
    List<Vec3> row, nr;
    for (int j = 0; j <= cols; j++) {
      const double deg = lerp(arc[0], arc[1], double(j) / cols), g = (mod(mod(deg, 360) + 360, 360) / 360) * 48, e = g - floor(g);
      const int m = int(floor(g)) % 48;
      const Vec3 n = ring[m].n.clone().lerp(ring[(m + 1) % 48].n, e).normalize();
      row.push_back(ring[m].p.clone().lerp(ring[(m + 1) % 48].p, e).addScaledVector(n, off + (o.fold ? o.fold(f, deg) : 0) + o.thick));
      nr.push_back(n);
    }
    skins.push_back(mapped(row, [&](const Vec3& p, int j) { return skin(p.clone().addScaledVector(nr[j], -off - o.thick)); }));
    d.grid.push_back(std::move(row));
    d.nor.push_back(std::move(nr));
  }
  for (const auto& [lift, sign] : {V2{0, 1}, V2{-o.thick, -1}}) {
    Floats P((rows + 1) * (cols + 1) * 3), H(P.size());
    for (int i = 0; i <= rows; i++) for (int j = 0; j <= cols; j++) {
      const Vec3& n = d.nor[i][j];
      const Vec3 q = d.grid[i][j].clone().addScaledVector(n, lift);
      const int m = (i * (cols + 1) + j) * 3;
      for (int e = 0; e < 3; e++) P[m + e] = float(q[e]), H[m + e] = float(n[e] * sign);
    }
    addGrid(k.sink(channel), rows + 1, cols + 1, P, [&](int i, int j) -> const Skin& { return skins[i][j]; }, {.hint = &H});
  }
  const double w = o.thick * (!o.hem.empty() ? 1 : 0.6);
  Sink& sink = k.sink(o.hem.empty() ? channel : std::string_view(o.hem));
  using Place = std::pair<int, int>;
  const auto edge = [&](const List<Place>& e) {
    const int n = int(e.size());
    sweep(sink, mapped(e, [&](const Place& q) { return Vec3(d.grid[q.first][q.second].clone().addScaledVector(d.nor[q.first][q.second], -o.thick * 0.5)); }), w, [&](const Vec3&, double f) { const Place& q = e[int(fx::round(f * n)) % n]; return skins[q.first][q.second]; }, {.closed = true, .cols = 6, .caps = false});
  };
  const auto across = [&](int i) { return filled(cols + (whole ? 0 : 1), [&](int j) { return Place(i, j); }); };
  if (whole) edge(across(0)), edge(across(rows));
  else {
    List<Place> round = across(0);
    for (int i = 0; i < rows - 1; i++) round.push_back({i + 1, cols});
    const auto last = across(rows);
    round.insert(round.end(), last.rbegin(), last.rend());
    for (int i = 0; i < rows - 1; i++) round.push_back({rows - 1 - i, 0});
    edge(round);
  }
  under(k, d.grid, d.nor);
  return d;
}

RingPoint Laid::operator()(double u, double v, double lift) const {
  const Onto q = k->flesh.onto(c.p.clone().addScaledVector(x, u * r[0]).addScaledVector(y, v * r[1]), trunk);
  const Vec3 n = q.n.clone().lerp(c.n, 0.5).normalize();
  return {q.p.clone().addScaledVector(n, off + lift + bulge * max(0.0, 1 - u * u - v * v)), n};
}
Laid laid(Kit& k, std::string_view channel, const Pt& at, const LaidOptions& o) {
  const Onto c = k.flesh.onto(at, o.trunk);
  Vec3 y = v3(o.up);
  const int cols = k.n(o.cols);
  const SkinAt skin = o.skin ? *o.skin : SkinAt(k.skinAt);
  const auto shape = [&](double a) { return o.shape ? o.shape(a) : 1; };
  y.addScaledVector(c.n, -y.dot(c.n)).normalize();
  const Laid place{&k, c, Vec3().crossVectors(y, c.n), y, o.r, o.off + o.thick, o.bulge, o.trunk};
  sheet(k.sink(channel), o.rows, cols, [&](double u, double v, Vec3& out) { const double a = u * TAU, f = shape(a) * max(0.01, v); out = place(cos(a) * f, sin(a) * f).p; }, [&](const Vec3& p) { return skin(p); }, c.n, true);
  List<Vec3> pressed;
  for (double f : {0.25, 0.6, 1.0}) for (int i = 0; i < 16; i++) { const double a = (i / 16.0) * TAU; pressed.push_back(place(cos(a) * shape(a) * f, sin(a) * shape(a) * f).p); }
  k.press(pressed, min(0.06, max(o.r[0], o.r[1]) * 0.42));
  const double w = o.edge.value_or(o.thick * 0.8);
  sweep(k.sink(o.hem.empty() ? channel : std::string_view(o.hem)), filled(cols, [&](int i) { const double a = (double(i) / cols) * TAU; const RingPoint m = place(cos(a) * shape(a), sin(a) * shape(a)); return Vec3(m.p.clone().addScaledVector(m.n, -w * 0.5)); }), w, [&](const Vec3& p) { return skin(p); }, {.closed = true, .cols = 6});
  return place;
}
double shield(double a) { return sin(a) > 0 ? boxed(6)(a) * 0.96 : lerp(1, 0.86, pow(sin(-a * 2), 2)); }
void ribbon(Kit& k, std::string_view channel, const Pts& pts, const Of<double(double f)>& wide, double thick, const Pt& n, const SkinOpt& skin) {
  const Curve c = curve(pts);
  const int m = std::max(5, int(pts.size()) * 3);
  const SkinAt by = skin ? *skin : SkinAt(k.skinAt);
  sweep(k.sink(channel), filled(m + 1, [&](int i) { return c(double(i) / m); }), [&](double f) { return Girth(thick, wide(f)); }, [&](const Vec3& p) { return by(p); }, {.cols = 8, .caps = true, .up = v3(n)});
}
List<RingPoint> wound(Kit& k, std::string_view channel, const Vec3& c, const Vec3& z, double most, double wide, double thick, const Skin& skin) {
  const auto ring = mapped(k.ring(c, z, k.n(20), 0, true), [&](const RingPoint& q) {
    const Vec3 d = q.p.clone().sub(c);
    const double l = d.length();
    return l > most ? RingPoint{c.clone().addScaledVector(d, most / l), d.clone().multiplyScalar(1 / l)} : q;
  });
  const auto row = [&](double s, double up) { return mapped(ring, [&](const RingPoint& q) { return Vec3(q.p.clone().addScaledVector(z, s * wide * 0.5).addScaledVector(q.n, up)); }); };
  sweep(k.sink(channel), row(0, thick * 0.4), Girth(wide * 0.5, thick), skin, {.closed = true, .cols = 8, .up = z});
  under(k, Sheet{row(-1, thick), row(0, thick), row(1, thick)});
  return mapped(ring, [&](const RingPoint& q) { return RingPoint{q.p.clone().addScaledVector(q.n, thick * 1.3), q.n}; });
}
void feather(Kit& k, const Str& vane, std::string_view quill, const Vec3& root, const Vec3& dir, double len, double wide, const Vec3& flat, const Skin& skin, double droop) {
  const Vec3 d = dir.clone().normalize(), side = flat.clone().addScaledVector(d, -flat.dot(d)).normalize();
  for (double s : {1, -1}) k.lock(root.clone().addScaledVector(d, len * 0.16).addScaledVector(side, s * wide * 0.4), d, {.len = len * (s > 0 ? 0.84 : 0.78), .wide = wide * 0.62, .thick = 0.16, .droop = droop, .flat = side, .skin = skin, .points = 6, .sink = vane, .belly = 0.62});
  k.cord(quill, mapped(List<double>{0, 0.35, 0.7, 0.94}, [&](double f) { return Vec3(root.clone().addScaledVector(d, len * f).add(Vec3(0, -droop * len * pow(max(0.0, f - 0.16), 2), 0))); }), wide * 0.11, skin, {.cols = 5});
}
void bell(Kit& k, std::string_view channel, std::string_view dark, const Vec3& at, double r, const Skin& skin) {
  const Mat4 m = Mat4().makeTranslation(at.x, at.y - r * 1.15, at.z);
  k.bead(channel, Vec3(0, 0, 0).applyMatrix4(m), r, skin, {.rows = 9, .cols = 14});
  k.cord(channel, filled(9, [&](int i) { return Vec3(Vec3(cos((i / 8.0) * TAU) * r * 1.03, 0, sin((i / 8.0) * TAU) * r * 1.03).applyMatrix4(m)); }), r * 0.09, skin, {.cols = 5});
  k.cord(dark, mapped(List<double>{-1, -0.4, 0.4, 1}, [&](double f) { return Vec3(Vec3(0, -cos(f) * r * 1.0, sin(f) * r * 1.0).applyMatrix4(m)); }), r * 0.09, skin, {.cols = 5});
  k.cord(channel, filled(7, [&](int i) { return Vec3(Vec3(cos((i / 6.0) * TAU) * r * 0.2, r * (1.1 + 0.2 * sin((i / 6.0) * TAU)), 0).applyMatrix4(m)); }), r * 0.07, skin, {.cols = 5});
}
List<Vec3> hang(Kit& k, const Vec3& from, const Vec3& dir, double len, double off, int n) {
  List<Vec3> out{from};
  const Vec3 d = dir.clone().normalize();
  for (int i = 1; i <= n; i++) {
    Vec3 p = out[i - 1].clone().addScaledVector(d, len / n);
    const Onto q = k.flesh.onto(p, true);
    if (p.clone().sub(q.p).dot(q.n) < off) p = q.p.clone().addScaledVector(q.n, off);
    out.push_back(p);
  }
  return out;
}

namespace {
void lantern(Kit& k) {
  const Anchor &a = k.need("mouth"), &n = k.need("nose");
  const double r = k.need("hat").r * 0.62, z = n.at.z - r * 0.55;
  const Skin s = k.on("Head");
  const auto under = k.flesh.hit({0, n.at.y - r * 0.1, z}, {0, -1, 0}, 0.4);
  const Vec3 line = under ? *under : a.at;
  const double y = lerp(n.at.y, line.y, 0.5);
  const auto lip = k.flesh.hit({0, y, z}, {1, 0, 0}, 0.4);
  const double wide = (lip ? lip->x : r * 0.6) + r * 0.3;
  // the bail: over the tongue behind the fangs, and down on both sides to the cap
  const double top = line.y - r * 0.55;
  const Mat4 m = Mat4().makeTranslation(0, top, z);
  const auto at = [&](double x, double d, double q = 0) { return Vec3(Vec3(x, -d, q).applyMatrix4(m)); };
  k.cord("iron", {Vec3(-wide, y, z), Vec3(0, y - r * 0.05, z), Vec3(wide, y, z)}, r * 0.07, s, {.cols = 6});
  k.sides([&](int x) {
    k.bead("brass", Vec3(x * wide, y, z), r * 0.13, s, {.rows = 6, .cols = 8});
    k.cord("iron", {Vec3(x * wide, y, z), Vec3(x * wide * 1.02, lerp(y, top, 0.55), z), at(x * r * 0.62, r * 0.3)}, r * 0.06, s, {.cols = 6});
  });
  lathe(k.sink("iron"), turned({{r * 0.02, 0}, {r * 0.2, 0}, {r * 0.24, -r * 0.14}, {r * 0.4, -r * 0.2}, {r * 0.82, -r * 0.44}, {r * 0.86, -r * 0.54}, {r * 0.6, -r * 0.55}, {r * 0.02, -r * 0.55}}), m, s, {.cols = 16});
  lathe(k.sink("glass"), turned({{r * 0.56, -r * 0.55}, {r * 0.64, -r * 0.8}, {r * 0.64, -r * 1.55}, {r * 0.56, -r * 1.75}}), m, s, {.cols = 16});
  lathe(k.sink("iron"), turned({{r * 0.02, -r * 1.72}, {r * 0.74, -r * 1.72}, {r * 0.8, -r * 1.8}, {r * 0.8, -r * 1.96}, {r * 0.66, -r * 2.06}, {r * 0.02, -r * 2.06}}), m, s, {.cols = 16});
  for (int i = 0; i < 4; i++) {
    const double q = (i + 0.5) * TAU / 4, x = cos(q), v = sin(q);
    k.cord("iron", {at(x * r * 0.7, r * 0.52, v * r * 0.7), at(x * r * 0.75, r * 1.14, v * r * 0.75), at(x * r * 0.7, r * 1.76, v * r * 0.7)}, r * 0.055, s, {.cols = 5});
  }
  for (double h : {0.86, 1.46}) sweep(k.sink("brass"), filled(16, [&](int i) { return at(cos((i / 16.0) * TAU) * r * 0.7, r * h, sin((i / 16.0) * TAU) * r * 0.7); }), r * 0.035, s, {.closed = true, .cols = 5});
  k.bead("brass", at(0, r * 1.62), {r * 0.26, r * 0.12, r * 0.26}, s);
  k.spike("flame", {at(0, r * 1.52), at(r * 0.05, r * 1.25), at(-r * 0.03, r * 0.8)}, r * 0.2, s, {.tip = 0.04, .cols = 8});
}

void scarf(Kit& k) {
  const Anchor& a = k.need("neck");
  const double r = a.r, t = r * 0.15, off = 0.004;
  const auto tip = [&](double d) { return Vec3(a.ahead.clone().addScaledVector(a.up, d).normalize()); };
  k.strap("knit", a.at.clone().addScaledVector(a.ahead, -r * 0.3), tip(0.22), {.wide = r * 0.62, .thick = t, .off = off, .round = true, .skin = k.skinAt});
  const auto s = k.strap("knit", a.at.clone().addScaledVector(a.ahead, r * 0.16), tip(-0.16), {.wide = r * 0.56, .thick = t * 1.15, .off = off + t * 0.25, .round = true, .skin = k.skinAt});
  const RingPoint& q = s[int(fx::round(double(s.size()) * 0.4))];
  sweep(k.sink("band"), mapped(s, [&](const RingPoint& e) { return Vec3(e.p.clone().addScaledVector(e.n, -t * 0.02)); }), Girth(r * 0.12, t * 0.24), [&](const Vec3& p) { return k.skinAt(p); }, {.closed = true, .cols = 6, .up = tip(-0.16)});
  // the knot, and two ends of it: one down the breast, one past the shoulder
  const Skin ks = k.skinAt(q.p);
  k.bead("knit", q.p.clone().addScaledVector(q.n, t * 0.2), {r * 0.3, r * 0.34, r * 0.26}, ks, {.rows = 9, .cols = 14});
  const auto end = [&](const Vec3& dir, double len, double w) {
    const auto way = hang(k, q.p.clone().addScaledVector(q.n, t * 0.3), dir, len, t * 0.9, 9);
    const Curve c = curve(way);
    const auto out = [&](const Vec3& p) { return Vec3(p.clone().sub(k.flesh.onto(p, true).p).normalize()); };
    const auto side = [&](double f) { const Vec3 d = c(min(1.0, f + 0.05)).sub(c(max(0.0, f - 0.05))).normalize(); return Vec3(Vec3().crossVectors(d, out(c(f))).normalize()); };
    ribbon(k, "knit", way, [&](double f) { return w * (0.55 + 0.45 * min(1.0, f * 3)); }, t * 0.42, out(c(0.5)), SkinAt(k.trunkAt));
    for (const V2& e : {V2{0.34, 0.46}, V2{0.58, 0.7}, V2{0.82, 0.94}}) ribbon(k, "band", mapped(List<double>{0, 0.5, 1}, [&](double v) { return c(lerp(e[0], e[1], v)); }), w * 1.03, t * 0.5, out(c(lerp(e[0], e[1], 0.5))), SkinAt(k.trunkAt));
    const Vec3 p = c(1), x = side(1), d = c(1).sub(c(0.94)).normalize();
    const Skin sk = k.trunkAt(p);
    for (int i = -3; i <= 3; i++) k.lock(p.clone().addScaledVector(x, (i / 3.0) * w * 0.85), d.clone().addScaledVector(x, i * 0.05), {.len = w * 0.95, .wide = w * 0.14, .thick = 0.8, .skin = sk, .points = 3, .sink = i % 2 ? "band" : "knit"});
  };
  end({0, -1, 0.12}, r * 2.1, r * 0.33);
  end({0.3, -1, -0.75}, r * 1.7, r * 0.31);
}

void wraps(Kit& k) {
  k.sides([&](int s, const Str& side) {
    const Vec3 el = v3(k.j(side + "Forearm")), wr = v3(k.j(side + "Hand")), ho = v3(k.j(side + "Foot")), to = v3(k.j(side + "Toe")), d = wr.clone().sub(el), z = d.clone().normalize();
    const double L = d.length(), t = L * 0.028;
    const Skin fore = k.on(side + "Forearm"), hind = k.on(side + "Foot");
    const auto at = [&](double f) { return Vec3(el.clone().lerp(wr, f).add(Vec3(0, 0, 0.004))); };
    const auto sec = [&](double f, double off) { return Section{.c = at(f), .z = z, .off = off}; };
    const Draped g = drape(k, "leather", {sec(0.4, t * 0.5), sec(0.58, t * 0.35), sec(0.76, t * 0.3), sec(0.9, t * 0.4)}, {.thick = t, .rows = 6, .cols = 18, .limbs = true, .skin = [&](const Vec3&) { return fore; }});
    onTop(k, [&] { for (double f : {0.36, 0.93}) k.strap("linen", at(f), z, {.wide = L * 0.1, .thick = t * 0.8, .off = t * 0.2, .cols = 16, .limbs = true, .round = true, .skin = [&](const Vec3&) { return fore; }}); });
    // laced down its outer side, with studs before and behind
    const int n = int(g.grid[0].size()) - 1;
    const auto col = [&](double deg) { return int(fx::round(((deg * s + 180) / 360) * n)); };
    const int c0 = col(100), c1 = col(66);
    const auto p = [&](int i, int c) { return Vec3(g.grid[i][c].clone().addScaledVector(g.nor[i][c], t * 0.25)); };
    for (int i = 0; i < 6; i++) k.cord("lace", {p(i, c0), p(i + 1, c1)}, t * 0.3, fore, {.cols = 5}), k.cord("lace", {p(i, c1), p(i + 1, c0)}, t * 0.3, fore, {.cols = 5});
    for (int i : {1, 3, 5}) for (double e : {16, 150}) k.bead("metal", p(i, col(e)), t * 0.62, fore, {.rows = 5, .cols = 8});
    const auto top = k.ring(at(0.33), z, 16, t, true);
    for (int i = 0; i < int(top.size()); i++) k.lock(top[i].p, top[i].n.clone().addScaledVector(z, i % 2 ? 0.7 : 1.3), {.len = L * 0.17, .wide = L * 0.06, .thick = 0.5, .skin = fore, .points = 4, .sink = "trim"});
    // the linen round the hind foot, wound on a slant
    const Vec3 hz = to.clone().sub(ho).normalize();
    onTop(k, [&] {
      for (const auto& [f, e] : {V2{0.24, 0.3}, V2{0.4, -0.22}, V2{0.56, 0.3}, V2{0.7, -0.15}}) k.strap("linen", ho.clone().lerp(to, f), hz.clone().add(Vec3(e * s, 0, e * 0.4)), {.wide = L * 0.13, .thick = t * 0.7, .off = t * (e > 0 ? 0.1 : 0.55), .cols = 14, .limbs = true, .round = true, .skin = [&](const Vec3&) { return hind; }});
    });
  });
}
}  // namespace

List<WearDef> CANID_WEAR() {
  const List<Str> both{"wolf", "fox"};
  return {
    {.id = "fox-lantern", .label = "Lantern", .about = "An iron lantern carried by its ring in the mouth, to light the way home.", .slot = "face",
     .channels = {{"iron", {"metal", "#4b4743"}}, {"brass", {"metal", "#c79a45"}}, {"glass", {"glass", "#ffd98a", 0.35}}, {"flame", {"glow", "#ffb638"}}}, .for_ = both, .build = lantern},
    {.id = "fox-scarf", .label = "Long scarf", .about = "Wound twice round the neck and still long enough to trip over: somebody knitted it with love and without a pattern.", .slot = "neck",
     .channels = {{"knit", {"knit", "#c9882c"}}, {"band", {"knit", "#7d2f2a"}}}, .for_ = both, .build = scarf},
    {.id = "wolf-wraps", .label = "Leg wraps", .about = "Leather guards laced over linen on the forelegs, a trim of fur at the top, and linen round the hind feet.", .slot = "feet",
     .channels = {{"leather", {"leather", "#6a4128"}}, {"linen", {"cloth", "#cbbd9e"}}, {"lace", {"leather", "#33241c"}}, {"metal", {"metal", "#b99a58"}}, {"trim", {"hair", "#e3d8c2"}}}, .for_ = both, .build = wraps},
  };
}

// ---- what wild dogs do ---------------------------------------------------------------------------------------------------------------------------
AnimalClip over(const Str& name, const ClipFn& more) {
  const AnimalClip& plan = QUADRUPED().at(name);
  return plan.with({.fn = [first = plan.fn, more](APose& p, double t, double u, const ClipContext& a) { first(p, t, u, a); more(p, t, u, a); }});
}

void wind(APose& p, double deg, double up, double early) {
  const List<Str>& t = p.skel.roles.tail;
  const double c = cos((up * PI) / 180), s = sin((up * PI) / 180);
  const auto w = filled(int(t.size()), [&](int i) { return (i ? 1 : 0.4 + 0.6 * early) * exp(-early * 0.55 * i); });
  double all = 0;
  for (double x : w) all += x;
  all = either(all, 1);
  for (size_t i = 0; i < t.size(); i++) { const double d = (deg * w[i]) / all; p.turn(t[i], 0, -d * c, d * s); }
}
void curl(APose& p, double k, const TailWays& tail) {
  const double d = clamp(k, 0, 1);
  p.lie = max(p.lie, d);
  p.sink = 0.002 * d;
  p.roll += 7 * d;
  p.spine({.arch = 10 * d, .left = 112 * d});
  p.neck({.up = -30 * d, .left = 62 * d}).head({.up = -4 * d, .left = 26 * d, .tilt = 10 * d});
  p.leg("F", {.splay = 4, .free = d, .joints = {-50, 134, 4, -84}}).leg("H", {.splay = 14, .free = d, .joints = {44, -66, 88, -66}});
  p.tail({.up = tail.lie * d, .curl = tail.curl * d});
  wind(p, 150 * d, (tail.lie + tail.curl * 0.5) * d);
  p.ears({.back = 12 * d, .out = 6 * d});
}
void tailSeat(APose& p, double k, const TailWays& tail, const ClipContext& a) {
  p.tail({.up = (tail.sit + (tail.more ? tail.more(a.body) : 0)) * k, .curl = tail.curl * k});
  wind(p, tail.sitRound * k, (tail.sit + tail.curl * 0.5 - 66) * k, 0.4);
}
OwnClips canidClips(const TailWays& tail) {
  using A = const ClipContext&;
  // (halfway down the tail is lifted over the ground)
  const auto seat = [tail](APose& p, double k, A a) { tailSeat(p, k, tail, a); p.tail({.up = 9 * sin(PI * k)}); };
  const auto laid = [tail](APose& p, double k, double round = 34) { p.tail({.up = tail.lie * k, .curl = tail.curl * k}); wind(p, round * k, (tail.lie + tail.curl * 0.5) * k); };
  return {
    {"SneakFast", HUNTING()["SneakFast"]},
    {"SitDown", over("SitDown", [=](APose& p, double t, double, A a) { seat(p, ramp(t, 0.1, 0.9), a); })},
    {"Sit", over("Sit", [=](APose& p, double, double, A a) { seat(p, 1, a); })},
    {"StandUp", over("StandUp", [=](APose& p, double t, double, A a) { seat(p, 1 - ramp(t, 0, 0.75), a); })},
    {"LieDown", over("LieDown", [=](APose& p, double t) { laid(p, ramp(t, 0, 1.1)); })},
    {"Lie", over("Lie", [=](APose& p) { laid(p, 1); })},
    {"FallAsleep", over("FallAsleep", [=](APose& p, double t) { laid(p, 1, 34 + 46 * ramp(t, 0.3, 2.2)); })},
    {"Sleep", over("Sleep", [=](APose& p) { laid(p, 1, 80); })},
    {"GetUp", over("GetUp", [=](APose& p, double t) { laid(p, 1 - ramp(t, 0.35, 1.4)); })},

    {"CurlUp", own("Curl up", "rest", 3.2, false, [=](APose& p, double t, double, A a) {
      carried(p, a);
      // it treads the place first, nose down to it, and lets itself down behind
      const double look = hold(t, 0.1, 0.7, 1.1, 1.9);
      const auto step = [&](double at) { return hold(t, at, at + 0.14, at + 0.16, at + 0.32); };
      p.neck({.up = -22 * look, .left = 24 * look}).head({.up = -16 * look, .left = 14 * look});
      p.spine({.left = 22 * look});
      for (const auto& [id, at] : {std::pair("FL", 0.3), std::pair("HR", 0.5), std::pair("FR", 0.75), std::pair("HL", 0.95)}) p.leg(id, {.up = 0.16 * step(at), .flat = 1 - 0.7 * step(at), .flex = 40 * step(at)});
      p.y -= 0.16 * hold(t, 0.8, 1.6, 1.7, 2.6);
      curl(p, ramp(t, 1.2, 2.75), tail);
      p.neck({.up = 8 * hold(t, 2.2, 2.6, 2.7, 3.1)});
      p.blink(max(blinks(t, 0.6), ramp(t, 2.7, 3.15)));
    }, {.into = "Curled"})},
    {"Curled", own("Asleep in its tail", "rest", 5, true, [=](APose& p, double t, double u, A a) {
      carried(p, a);
      curl(p, 1, tail);
      p.breathe(u, 2);
      p.blink(1);
      p.ears({.back = -8 * hold(t, 2.9, 3, 3.1, 3.4), .turn = 20 * hold(t, 2.9, 3, 3.1, 3.4)}, 'R');
      wind(p, 5 * wave(u + 0.2), tail.lie + tail.curl * 0.5);
    })},
    {"Uncurl", own("Wake and get up", "rest", 2.6, false, [=](APose& p, double t, double, A a) {
      carried(p, a);
      const double k = 1 - ramp(t, 0.75, 2.1), up = hold(t, 0.2, 0.6, 0.9, 1.5);
      curl(p, k, tail);
      p.neck({.up = 26 * up}).head({.up = 6 * up});
      p.up += 9 * hold(t, 0.9, 1.4, 1.5, 2.2);
      p.jaw(26 * hold(t, 0.35, 0.65, 0.8, 1.05));
      p.blink(1 - ramp(t, 0.1, 0.4) + hold(t, 0.4, 0.6, 0.8, 1));
      p.ears({.out = 10 * hold(t, 0.4, 0.6, 0.8, 1)});
    }, {.into = "Idle"})},

    {"Scratch", own("Scratch itself", "tricks", 2.4, true, [=](APose& p, double t, double u, A a) {
      carried(p, a);
      sit(p, 1, a);
      seat(p, 1, a);
      // the hind foot goes to the neck behind the ear, twelve strokes and a rest; the head comes down to meet it, and all of it shakes
      const double s = hold(t, 0.12, 0.42, 1.8, 2.2), q = wave(t * 5) * hold(t, 0.35, 0.5, 1.7, 1.85), go = sin(PI * s);
      const LegPose h = p.legs.at("HL");
      p.leg("HL", {.out = lerp(h.out, 0.24, s) + 0.2 * go, .up = 1.2 * s + 0.09 * q, .ahead = lerp(h.ahead, 0.98, s) - 0.07 * q, .flat = 1 - ramp(s, 0.02, 0.4), .curl = 24 * s, .lay = 1 - ramp(s, 0, 0.35), .splay = lerp(h.splay, 46, s)});
      p.tail({.up = 7 * s});
      p.x -= 0.05 * s;
      p.roll += -7 * s + 0.8 * q;
      p.spine({.left = 20 * s, .twist = 6 * s});
      p.neck({.up = -12 * s, .left = 30 * s}).head({.up = 4 * s, .left = 10 * s, .tilt = 24 * s + 2.5 * q});
      p.ears({.back = 10 * s, .out = 22 * s + 8 * q}, 'L').ears({.back = 14 * s}, 'R');
      p.jaw(9 * s);
      p.blink(0.75 * s);
      p.breathe(u * 2);
    })},
    {"Dig", own("Dig", "tricks", 1.2, true, [=](APose& p, double t, double u, A a) {
      carried(p, a);
      // both forepaws in turn, fast; the hips stay up and the earth goes out between the hind legs
      p.up -= 13;
      p.y -= 0.1;
      p.spine({.arch = 9 + 2 * wave(u * 6)});
      p.y += 0.012 * wave(u * 6);
      p.shift("H", {.out = 0.12, .ahead = 0.05});
      for (const auto& [id, off] : {std::pair("FL", 0.0), std::pair("FR", 0.5)}) {
        const double v = u * 3 + off, way = wave(v), lift = max(0.0, wave(v - 0.25));
        p.leg(id, {.out = -0.03, .up = 0.02 + 0.15 * lift, .ahead = 0.16 + 0.24 * way, .flat = 1 - 0.7 * lift, .tip = 26 * max(0.0, -way), .flex = 40 * lift});
        p.roll += (id[1] == 'L' ? 1 : -1) * 1.6 * lift;
      }
      p.neck({.up = -M0(a).neck - 24, .left = 5 * wave(u)}).head({.up = -14 + 2 * wave(u * 3)});
      p.ears({.back = -6});
      p.tail({.up = 12, .wave = 5, .at = u * 2});
      p.blink(0.3 + blinks(t, 0.8) * 0.7);
    }, {.marks = {{"dig", 0.1}}})},
    {"PlayFight", own("Play fight", "fight", 3, true, [=](APose& p, double t, double, A a) {
      carried(p, a);
      // down on its elbows with its hips in the air, from side to side; then up on the hind legs with both paws going
      const double bow = hold(t, 0, 0.35, 0.85, 1.2), up = hold(t, 1.05, 1.5, 2.35, 2.8), v = (t - 1.45) * 1.7, L = max(0.0, wave(v)), R = max(0.0, wave(v + 0.5));
      p.up += -19 * bow + 37 * up;
      p.y += -0.16 * bow - 0.05 * up + 0.05 * hold(t, 0.95, 1.1, 1.15, 1.4);
      p.z += -0.13 * bow + 0.1 * up;
      p.hips(-6 * bow + 14 * up, 7 * wave(t * 2.2) * bow);
      p.x += 0.05 * wave(t * 1.18) * bow;
      p.shift("H", {.out = 0.07 * up, .ahead = 0.2 * up});
      p.shift("F", {.out = 0.05 * bow, .ahead = 0.17 * bow});
      p.leg("FL", {.splay = 6, .free = up, .joints = {28 + 34 * L, 52 - 34 * L, -40 + 26 * L, -20}}).leg("FR", {.splay = 6, .free = up, .joints = {28 + 34 * R, 52 - 34 * R, -40 + 26 * R, -20}});
      p.neck({.up = 12 * bow - 8 * up, .left = 16 * wave(v * 0.5 + 0.1) * up + 9 * wave(t * 1.18) * bow}).head({.up = 12 * bow - 16 * up, .tilt = 15 * wave(v * 0.5) * up + 9 * wave(t * 1.18 + 0.1) * bow});
      p.jaw(13 + 9 * max(0.0, wave(t * 2)) * up + 2 * wave(t * 3));
      p.ears({.back = 8 + 20 * up});
      p.tail({.up = 14 * bow + (tail.sit - 12) * up, .wave = 15 * bow, .at = t * 2.4, .turns = 0.35});
      p.blink(blinks(t, 1.3, 2.6));
    })},
  };
}

}  // namespace fx::animals::canids
