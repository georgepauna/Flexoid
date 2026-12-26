#include "util.h"

#include "../body/hip.h"
#include "../body/shoulder.h"
#include "../core/prims.h"

namespace fx::parts {

const Tube& AnyTube::in(const Ctx& c) const { return own ? *own : c.t[name]; }

namespace {
Ease always(const Over& o) {
  if (o.isFn()) return o.fn();
  return [v = o.value()](double, double) { return v; };
}
double extent(const Ring& g, double cs, double sn) { return g.c.x * cs + g.c.z * sn + hyp((cs >= 0 ? g.r[0] : g.r[1]) * cs, (sn >= 0 ? g.r[2] : g.r[3]) * sn); }
template <class T> void put(T& own, const Opt<T>& said) { if (said) own = *said; }
template <class T> void put(Opt<T>& own, const Opt<T>& said) { if (said) own = said; }
template <class T> void fill(Opt<T>& own, const Opt<T>& other) { if (!own) own = other; }
}  // namespace

SkirtOpts SkirtOpts::with(const SkirtMore& m) const {
  SkirtOpts o = *this;
  put(o.top, m.top), put(o.hem, m.hem), put(o.offset, m.offset), put(o.flare, m.flare), put(o.pleats, m.pleats), put(o.pleatDepth, m.pleatDepth);
  put(o.sharp, m.sharp);
  if (m.theta) o.theta = *m.theta;
  put(o.hemFn, m.hemFn), put(o.rows, m.rows), put(o.cols, m.cols), put(o.stiff, m.stiff);
  if (m.range) o.range = *m.range;
  put(o.extra, m.extra), put(o.lip, m.lip), put(o.bloom, m.bloom), put(o.on, m.on), put(o.over, m.over), put(o.blend, m.blend);
  put(o.clear, m.clear), put(o.room, m.room), put(o.seat, m.seat), put(o.split, m.split), put(o.crease, m.crease);
  put(o.whole, m.whole), put(o.sewn, m.sewn), put(o.unseen, m.unseen), put(o.sweep, m.sweep);
  return o;
}
SkirtOpts ownThigh(SkirtOpts o) {
  fill(o.blend, OWN_THIGH.blend), fill(o.split, OWN_THIGH.split);
  return o;
}
SkirtOpts hipLength(SkirtOpts o) {
  fill(o.blend, HIP_LENGTH.blend), fill(o.clear, HIP_LENGTH.clear), fill(o.seat, HIP_LENGTH.seat), fill(o.split, HIP_LENGTH.split), fill(o.crease, HIP_LENGTH.crease);
  return o;
}

void band(Ctx& c, const Str& channel, const AnyTube& tube, double t0, double t1, double base, double height, const LoftOpts& extra) {
  LoftOpts o = extra;
  if (!o.from) o.from = min(t0, t1);
  if (!o.to) o.to = max(t0, t1);
  if (!o.steps) o.steps = 5;
  if (!o.offset) o.offset = [=](double k) { return base + height * sqrt(max(0.0, sin(PI * k))); };
  c.loft(channel, tube.in(c), o);
}

double near(double theta, double centre, double width) {
  double d = mod(abs(mod(theta - centre, TAU) + TAU), TAU);
  if (d > PI) d = TAU - d;
  return 1 - smoothstep(0, width, d);
}

double topLayer(Ctx& c) {
  if (!c.wears("top")) return 0;
  if (c.has("top", "armor")) return LAYER.armor + 0.008;
  // a quilted jacket stands off by its filling ('padded'), and what is worn over it lies on the tubes
  if (c.has("top", "outer")) return LAYER.outer + (c.has("top", "padded") ? 0.008 : 0);
  return LAYER.top;
}

double bustSpan(Ctx& c, std::string_view slot) {
  const auto top = [&](const char* tag) { return c.has("top", tag); };
  if (!c.wears("top") || (slot == "neck" && top("lowneck"))) return slot == "neck" ? 0 : 0.3;
  return top("armor") ? 1 : top("outer") ? 0.65 : top("skintight") ? 0.12 : top("fitted") ? 0.25 : 0.4;
}

double frontLayer(Ctx& c) { return c.has("top", "open") ? LAYER.top : topLayer(c); }

Skin skinAt(const Tube& tube, double t) {
  Skin s{};
  tube.skin(t, s);
  return s;
}

// ---- tailoring -----------------------------------------------------------------

Ease torsoEase(Ctx& c, double amount, Opt<double> from, Opt<double> to, double most) {
  const Tube* torso = &c.t.torso;
  const double t0 = from ? *from : torso->m("hips"), t1 = to ? *to : torso->m("chest");
  const Ring a = torso->ring(t0), b = torso->ring(t1);
  return [=](double theta, double t) -> double {
    if (t <= t0 || t >= t1) return 0;
    const double cs = cos(theta), sn = sin(theta);
    const Ring g = torso->ring(t);
    return min(most, amount * max(0.0, lerp(extent(a, cs, sn), extent(b, cs, sn), (t - t0) / (t1 - t0)) - extent(g, cs, sn)));
  };
}

Ease topEase(Ctx& c) {
  return c.memo("topEase", [&]() -> Ease { return c.has("top", "ease") ? torsoEase(c) : Ease([](double, double) { return 0.0; }); });
}

Ease creases(const Tube& tube, double at, double side, double depth, double spread, double pitch) {
  const double L = tube.length;
  return [=](double theta, double t) -> double {
    const double ds = (t - at) * L;
    if (abs(ds) > spread * 2.4) return 0;
    // folds wander and fade round the limb, so they never read as stacked rings
    const double wander = 1.9 * sin(theta * 2 + at * 37) + 0.9 * sin(theta * 5 + 1.3);
    const double fade = 0.55 + 0.45 * sin(theta * 3 + ds * 60 + at * 11);
    // each fold swells slowly and breaks off sharply, like cloth stacked on itself
    const double x = ds / pitch + wander / TAU;
    const double saw = 2 * pow(x - floor(x), 1.7) - 0.75;
    return 0.75 * depth * exp(-(ds * ds) / (spread * spread)) * saw * fade * (0.2 + 0.8 * near(theta, side, 1.9));
  };
}
Fn<double(double t)> finer(const Tube& tube, double at, double base, double reach) {
  const double L = tube.length;
  return [=](double t) { return abs(t - at) * L < reach ? max(base, 4.2 / (0.042 / L)) : base; };
}

void ridge(Ctx& c, const Str& channel, const AnyTube& tube, double from, double to, double theta, double half, const Off& off, double height, const Of<double(double t)>& rows) {
  // straight to the kernel: a seam needs only three vertices across. It moves as the cloth it is sewn to, or its end
  // at a hip stands off the trouser leg where the thigh turns out
  const Tube& tb = tube.in(c);
  LoftOpts o;
  o.from = from, o.to = to, o.cols = 2;
  if (rows.isFn()) o.rows = [&](double t) { return rows(t) * c.detail; };
  else o.rows = rows.value() * c.detail;
  o.theta = V2{theta - half, theta + half};
  o.across = {theta - half * 0.82, theta + half * 0.82};
  o.offset = [&](double k, double th, double t) { return off(k, th, t) + (abs(th - theta) < half * 0.9 ? height : -0.0025); };
  Sink& sink = c.m(channel);
  loft(sink, tb, laid(c.floors, tb, o, c.held(tb)));
}

void patch(Ctx& c, const Str& channel, const AnyTube& tube, double t0, double t1, double th0, double th1, const Off& off, double puff, int steps) {
  LoftOpts o;
  o.from = t0;
  o.to = t1;
  o.theta = V2{th0, th1};
  // (its edge is where it comes up out of the cloth: rows and columns close to it, or the line of it wanders)
  Doubles ks{0, 0.03, 0.1};
  for (int i = 0; i < max(1, steps - 2); i++) {
    const double k = double(i + 1) / max(2, steps - 1);
    if (k > 0.15 && k < 0.85) ks.push_back(k);
  }
  for (double k : {0.9, 0.97, 1.0}) ks.push_back(k);
  o.ks = ks;
  o.cols = 6;
  o.across = {th0 + (th1 - th0) * 0.03, th0 + (th1 - th0) * 0.97};
  o.offset = [=](double k, double th, double t) { return off(k, th, t) - 0.0025 + (puff + 0.0025) * pow(max(0.0, sin(PI * k) * sin((PI * (th - th0)) / (th1 - th0))), 0.3); };
  c.loft(channel, tube.in(c), o);
}

void piping(Ctx& c, const Str& channel, const AnyTube& tube, const Path& path, const Over& offset, const Of<double(double f)>& radius, int n, int cols, const Opt<Facets>& facets) {
  const Tube& tb = tube.in(c);
  List<Vec3> pts;
  List<Skin> skins;
  const Ease off = always(offset);
  // it moves as the cloth it is sewn to does, by the shoulder and the hip as well
  const auto held = c.held(tb);
  const auto at = [&](double t, double th) {
    Vec3 p, nr;
    tb.surf(t, th, p, nr);
    return p.addScaledVector(nr, off(th, t));
  };
  const Doubles fs = crossings(c.floors, tb, path, off, n);
  const int last = static_cast<int>(fs.size()) - 1;
  for (const double f : fs) {
    const auto [t, th] = path(f);
    Vec3 p;
    if (facets && c.floors.empty()) {
      const double j = floor((th - facets->from) / facets->step);
      p = at(t, facets->from + j * facets->step);
      p.lerp(at(t, facets->from + (j + 1) * facets->step), (th - facets->from) / facets->step - j);
    } else p = at(t, th);
    pts.push_back(p);
    Skin s = skinAt(tb, t);
    if (held) held(s, 0, th, t, p);
    lay(c.floors, tb, th, t, off(th, t), pts.back(), &s);
    skins.push_back(s);
  }
  const Of<Girth(double f)> girth = radius.isFn() ? Of<Girth(double f)>([&](double f) { return Girth(radius(fs[toInt(round(f * last))])); }) : Of<Girth(double f)>(radius.value());
  sweep(c.m(channel), pts, girth, [&](const Vec3&, double f) { return skins[toInt(round(f * last))]; }, {.cols = cols, .caps = true});
}

// ---- shoulders -----------------------------------------------------------------

Fn<double(double theta, double t, Vec3* outP, double* past)> shoulderLift(Ctx& c) {
  return [torso = &c.t.torso, blend = body::shoulderBlend(c)](double theta, double t, Vec3* outP, double* past) {
    Vec3 p, n;
    torso->surf(t, theta, p, n);
    body::Past info;
    const double lift = blend(p, n, &info);
    if (past) *past = info.past;
    if (outP) *outP = p.addScaledVector(n, lift);
    return lift;
  };
}

Fn<Vec3(double theta, double t, double off)> shoulderPoint(Ctx& c) {
  return [lift = shoulderLift(c), facing = shoulderFacing(c), torso = &c.t.torso, shX = c.d.shX, shoulderY = c.d.shoulderY](double th, double t, double off) -> Vec3 {
    constexpr double e = 0.004;
    Vec3 out, n;
    torso->surf(t, th, out, n);
    if (abs(out.x) < shX - 0.11 || abs(out.y - shoulderY) > 0.14) return out.addScaledVector(n, off);
    lift(th, t, &out, nullptr);
    if (facing(th, t, n)) return out.addScaledVector(n, off);
    Vec3 a, b, v, w;
    lift(th + e, t, &a, nullptr), lift(th - e, t, &b, nullptr), lift(th, t + e, &v, nullptr), lift(th, t - e, &w, nullptr);
    return out.addScaledVector(v.sub(w).cross(a.sub(b)).normalize(), off);
  };
}

const ShoulderGrid& shoulderGrid(Ctx& c) {
  return c.memo("shoulder", [&] {
    const Dims& d = c.d;
    const Tube& torso = c.t.torso;
    ShoulderGrid g;
    const int W = g.W = 44, H = g.H = 36, n = (W + 1) * (H + 1);
    const auto lift = shoulderLift(c);
    const double t0 = torso.tOf(d.shoulderY - 0.125), t1 = torso.tOf(d.shoulderY + 0.085);
    g.th.resize(n), g.t.resize(n), g.past.resize(n), g.pos.resize(n), g.nor.resize(n);
    for (int v = 0; v < n; v++) {
      g.th[v] = -1.08 + (2.16 * (v % (W + 1))) / W;
      g.t[v] = t0 + ((t1 - t0) * (v / (W + 1))) / H;
      lift(g.th[v], g.t[v], &g.pos[v], &g.past[v]);
    }
    for (int v = 0; v < n; v++) {
      const int i = v / (W + 1), j = v % (W + 1);
      const Vec3 a = g.pos[j < W ? v + 1 : v] - g.pos[j ? v - 1 : v];
      Vec3 b = g.pos[i < H ? v + W + 1 : v] - g.pos[i ? v - W - 1 : v];
      g.nor[v] = b.cross(a).normalize();
    }
    return g;
  });
}

Fn<bool(double theta, double t, Vec3& out)> shoulderFacing(Ctx& c) {
  const ShoulderGrid* g = &shoulderGrid(c);
  const double t0 = g->t.front(), t1 = g->t.back(), a0 = g->th.front(), a1 = g->th.back();
  return [=](double theta, double t, Vec3& out) {
    const bool right = cos(theta) < 0;
    const double a = right ? PI - theta : theta, th = a - TAU * round(a / TAU);
    const double u = ((th - a0) / (a1 - a0)) * g->W, v = ((t - t0) / (t1 - t0)) * g->H;
    if (u < 0 || v < 0 || u > g->W || v > g->H) return false;
    const int j = min(g->W - 1, toInt(floor(u))), i = min(g->H - 1, toInt(floor(v))), o = i * (g->W + 1) + j;
    const double fu = u - j, fv = v - i;
    out.set(0, 0, 0).addScaledVector(g->nor[o], (1 - fu) * (1 - fv)).addScaledVector(g->nor[o + 1], fu * (1 - fv));
    out.addScaledVector(g->nor[o + g->W + 1], (1 - fu) * fv).addScaledVector(g->nor[o + g->W + 2], fu * fv).normalize();
    if (right) out.x = -out.x;
    return true;
  };
}

double seamAt(const Dims& d, double th) { return d.shX + 0.002 - 0.03 * max(0.0, sin(th)) - 0.008 * pow(cos(th), 2); }

Fn<double(double x, double theta)> shoulderCloth(Ctx& c, const Fn<double(double theta, double t, double ax)>& gap) {
  const ShoulderGrid& g = shoulderGrid(c);
  const Dims& d = c.d;
  constexpr double DX = 0.004;
  constexpr int NX = 40, NA = 72;
  const double X0 = d.shX - 0.06;
  Doubles map(NX * NA);
  List<V3> pts;
  for (int v = 0; v < static_cast<int>(g.pos.size()); v++) {
    const Vec3 &p = g.pos[v], &nr = g.nor[v];
    const double x = abs(p.x), k = gap(g.th[v], g.t[v], x);
    const double y = p.y + nr.y * k - d.shoulderY, z = p.z + nr.z * k;
    pts.push_back({(x + nr.x * k - X0) / DX, (atan2(y, z) / TAU) * NA, hyp(y, z)});
  }
  const auto tri = [&](int a, int b, int e) {
    if (g.past[a] > 0.002 || g.past[b] > 0.002 || g.past[e] > 0.002) return;
    const auto [ax, aa, aq] = pts[a];
    auto [bx, ba, bq] = pts[b];
    auto [ex, ea, eq] = pts[e];
    ba -= NA * round((ba - aa) / NA);
    ea -= NA * round((ea - aa) / NA);
    const double det = (bx - ax) * (ea - aa) - (ex - ax) * (ba - aa);
    if (abs(det) < 1e-9 || max(aa, ba, ea) - min(aa, ba, ea) > NA / 4) return;
    for (int i = toInt(max(0.0, ceil(min(ax, bx, ex)))); i <= min(double(NX - 1), max(ax, bx, ex)); i++)
      for (int k = toInt(ceil(min(aa, ba, ea))); k <= max(aa, ba, ea); k++) {
        const double u = ((i - ax) * (ea - aa) - (ex - ax) * (k - aa)) / det, v = ((bx - ax) * (k - aa) - (i - ax) * (ba - aa)) / det;
        if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
        const int o = i * NA + (((k % NA) + NA) % NA);
        const double q = aq + u * (bq - aq) + v * (eq - aq);
        if (q > map[o]) map[o] = q;
      }
  };
  for (int i = 0; i < g.H; i++) for (int j = 0; j < g.W; j++) {
    const int v = i * (g.W + 1) + j, w = v + g.W + 1;
    tri(v, v + 1, w);
    tri(v + 1, w + 1, w);
  }
  return [map = std::move(map), X0](double x, double theta) -> double {
    const double u = clamp((x - X0) / DX, 0, NX - 1.001), v = mod(mod((theta / TAU) * NA, NA) + NA, NA);
    const int i = toInt(floor(u)), k = toInt(floor(v));
    const double fu = u - i, fv = v - k;
    double sum = 0, all = 0;
    // (of the four points round it, those that have cloth)
    const auto take = [&](int a, int b, double w) {
      const double q = map[a * NA + (b % NA)];
      if (q > 0) sum += w * q, all += w;
    };
    take(i, k, (1 - fu) * (1 - fv));
    take(i + 1, k, fu * (1 - fv));
    take(i, k + 1, (1 - fu) * fv);
    take(i + 1, k + 1, fu * fv);
    return all > 0.05 ? sum / all : 0;
  };
}

void sleeveTube(Ctx& c, const Str& channel, const Tube& tube, double to, const Ease& off, const SleeveOpts& o) {
  const Dims& d = c.d;
  const double a = tube.tOf(d.shX - 0.01);
  const auto cloth = c.shoulderCloth;
  const body::ShoulderSkin& ss = c.shoulders();
  const Tube& torso = c.t.torso;
  // close rows as far as it is the shoulder's
  const double b = min(tube.tOf(d.shX + 0.07), a + (to - a) * 0.6);
  const int n = toInt(max(3.0, round(10 * c.detail)));
  Doubles ks;
  for (int i = 0; i < n; i++) ks.push_back(a + ((b - a) * i) / n);
  for (const double t : tube.stations(b, to, [&](double t) { return o.rows(t) * c.detail; })) ks.push_back(t);
  for (double& t : ks) t = (t - a) / (to - a);
  LoftOpts l;
  l.from = [tube = &tube, d = &d](double th) { return tube->tOf(seamAt(*d, th)); };
  l.to = to;
  l.ks = std::move(ks);
  l.offset = [off](double, double th, double t) { return off(th, t); };
  l.lipEnd = o.lip;
  l.cols = o.cols;
  l.warp = [cloth, shX = d.shX, shoulderY = d.shoulderY](Vec3& p) {
    const double x = abs(p.x);
    if (!cloth || x > shX + 0.095) return;
    const double dy = p.y - shoulderY, q = hyp(dy, p.z), r = cloth(x, atan2(dy, p.z));
    if (r <= q || q < 1e-5) return;
    p.y = shoulderY + (dy * r) / q;
    p.z *= r / q;
  };
  l.skin = [&](Skin& s, double, double, double, const Vec3& p) {
    const double x = abs(p.x), k = smoothstep(0, 0.045, x - seamAt(d, atan2(p.y - d.shoulderY, p.z)));
    ss.arm(s, p);
    if (k >= 1) return;
    Skin w{};
    ss.torso(torso.skin(torso.tOf(p.y), w), p);
    for (int i = 0; i < BONE_COUNT; i++) s[i] = float(s[i] * k + w[i] * (1 - k));
  };
  c.loft(channel, tube, l);
}

void armholeSeam(Ctx& c, const Str& channel, const Ease& off, double width, Opt<Side> only) {
  const Dims& d = c.d;
  constexpr int N = 36;
  const body::ShoulderSkin& ss = c.shoulders();
  const Tube& torso = c.t.torso;
  Doubles far;
  for (int k = 0; k < N; k++) {
    const double th = (double(k) / N) * TAU, t = c.t.armL.tOf(seamAt(d, th));
    Vec3 p, n;
    c.t.armL.surf(t, th, p, n);
    p.addScaledVector(n, off(th, t));
    far.push_back(max(hyp(p.y - d.shoulderY, p.z), c.shoulderCloth ? c.shoulderCloth(seamAt(d, th), th) : 0) + 0.0006);
  }
  c.sides([&](Side side, double sgn, SideBone) {
    if (only && side != *only) return;
    List<Vec3> path;
    List<Skin> skins;
    for (int k = 0; k < N; k++) {
      const double r = far[k], a = (double(k) / N) * TAU;
      path.push_back({sgn * seamAt(d, a), d.shoulderY + r * sin(a), r * cos(a)});
    }
    for (const Vec3& v : path) {
      Skin s = skinAt(torso, torso.tOf(v.y));
      ss.torso(s, v);
      skins.push_back(s);
    }
    sweep(c.m(channel), path, width, [&](const Vec3&, double f) { return skins[toInt(round(f * N)) % N]; }, {.closed = true, .cols = 4});
  });
}

void shoulderCaps(Ctx& c, Str channel, const Of<double(double ax)>& gap, const Fn<double(double theta)>& top, bool whole, Opt<Side> only) {
  const Dims& d = c.d;
  const Tube& torso = c.t.torso;
  const double L = torso.length;
  const auto lift = shoulderLift(c);
  const double t0 = torso.tOf(d.shoulderY - 0.125);
  const double t1 = torso.tOf(d.shoulderY + 0.085);
  constexpr double e = 0.004;
  const auto facing = shoulderFacing(c);
  if (!c.bodies.has(channel) && !c.bodies.empty()) channel = c.bodies.back().first;
  const Opt<Ctx::Body> body = c.bodies.has(channel) ? Opt<Ctx::Body>(c.bodies.at(channel)) : std::nullopt;
  const Fn<double(double, double, double)> cloth = [&, body](double th, double t, double ax) { return max(0.0025, lerp((body ? body->off(th, t) : gap(ax)) + 0.0004, gap(ax), smoothstep(d.shX - 0.04, d.shX + 0.03, ax))); };
  c.shoulderCloth = shoulderCloth(c, cloth);
  // The garment's own body gives way to it, on the part of the chest and the back that an arm does not move: its wide
  // faces would bend otherwise than these do, and come through them.
  if (body) {
    Sink& sink = *body->sink;
    for (int v = body->from; v < body->to; v++) {
      Vec3 a;
      a.fromArray(sink.pos, v * 3);
      const double k = capped(d, a);
      if (k > 0 && !(only && (*only == Side::L) != (a.x > 0))) for (int i = 0; i < 3; i++) sink.pos[v * 3 + i] -= 0.007 * k * sink.nor[v * 3 + i];
    }
    c.bodies.find(channel)->to = body->from;
  }
  int from = -1;
  if (body) for (int i = 0; i < static_cast<int>(c.floors.size()) && from < 0; i++) {
    const Floor& f = c.floors[i];
    if (f.sink == body->sink && f.grid.base - body->from < 3 * f.grid.vc && f.grid.base >= body->from) from = i;
  }
  for (const double side : {0.0, PI}) {
    if (only && (*only == Side::L) != (side == 0)) continue;
    LoftOpts o;
    o.from = t0;
    if (top) o.to = [=](double th) { return max(t0 + 0.01, min(t1, top(th) - 0.012 / L)); };
    else o.to = t1;
    o.theta = V2{side - CAP.sweep, side + CAP.sweep};
    o.steps = 30;
    o.cols = CAP.cols;
    o.warp = [&](Vec3& p, double, double th, double t) {
      // the lifted skin, pushed out along its own normal
      Vec3 at, out;
      double past = 0;
      const double h = lift(th, t, &at, &past);
      if (!facing(th, t, out)) {
        Vec3 b, a, u;
        lift(th + e, t, &b, nullptr), lift(th - e, t, &a, nullptr), lift(th, t + e, &out, nullptr), lift(th, t - e, &u, nullptr);
        out.sub(u).cross(b.sub(a)).normalize();
      }
      // It leaves the garment's own body at the body's gap, along the same surface, so that no edge shows, and comes
      // to the sleeve's where it lands on the arm.
      p.copy(at).addScaledVector(out, cloth(th, t, abs(at.x)) - (body ? 0 : 0.003 * (1 - smoothstep(0, 0.003, h))));
      // past the seam it goes under the sleeve
      if (!whole && past <= 0) {
        const double dy = p.y - d.shoulderY, q = hyp(dy, p.z), under = q > 1e-5 && q < 0.13 ? 0.008 * smoothstep(0.004, 0.012, abs(p.x) - seamAt(d, atan2(dy, p.z))) : 0;
        p.y -= (dy / either(q, 1)) * under;
        p.z -= (p.z / either(q, 1)) * under;
      }
      if (past > 0) {
        // past where it lands on the arm the cap goes under the sleeve for good, as the skin does under the arm's
        const double dy = p.y - d.shoulderY;
        const double q = hyp(dy, p.z);
        const double dive = min(0.012 * smoothstep(0, 0.015, past), q * 0.5);
        if (q > 1e-5) {
          p.y -= (dy / q) * dive;
          p.z -= (p.z / q) * dive;
        }
      }
    };
    const Opt<LoftGrid> cap = c.loft(channel, "torso", o);
    if (from >= 0 && cap) runOn(c.floors[from], c.m(channel), *cap);
  }
}

// ---- drawn lines ---------------------------------------------------------------

bool drawnLine(const Str& channel, const Str& label) {
  if (channel != "ink") return false;
  for (const char* const of : {"Seams", "Stitch", "Pleats", "Crimps"}) if (startsWith(label, of)) return true;
  return false;
}
Opt<Str> clothUnder(const PartDef& def) {
  for (const auto& [name, channel] : def.channels) if (channel.color != INK.color) return name;
  return std::nullopt;
}

namespace {
constexpr double FOLD[] = {-1, -0.7, -0.42, -0.16, 0.1, 0.36, 0.66, 1};
/**
 * The same stroke as a fold of the cloth itself: a low ridge with a trough along one side, wide where it starts and
 * run out at its end. It is a strip of the piece under it (its colour, its weights), and lies in it at both edges.
 */
void fold(Ctx& c, const Tube& tb, const Ease& off, const Stroke& s, double arc, double bow, int i) {
  const auto [t0, t1, a0, a1] = s;
  const Floor* mid = under(c.floors, tb, (a0 + a1) / 2, (t0 + t1) / 2, off((a0 + a1) / 2, (t0 + t1) / 2));
  // (a build with few triangles has better use for them: the cloth's own relief shows it wrinkled)
  if (c.headDetail || !mid || arc < 0.03) return;
  Sink& sink = *mid->sink;
  const int n = toInt(max(5.0, min(12.0, round(arc / 0.011)))), nc = 8;
  const auto held = c.held(tb);
  const double half = clamp(0.24 * arc, 0.007, 0.021), high = 0.17 * half * (0.8 + 0.4 * hash(i * 7.3 + t0 * 91)), side = i % 2 ? -1 : 1, L = abs(tb.length);
  Floats P((n + 1) * nc * 3), H(P.size());
  List<Skin> skins;
  Doubles tone;
  List<V2> at;
  for (int r = 0; r <= n; r++) {
    const double f = double(r) / n, t = lerp(t0, t1, f) + bow * sin(PI * f), th = lerp(a0, a1, f);
    // across the way it runs, on the cloth: metres along the tube and round it
    Vec3 p, nr, q, e;
    tb.surf(t, th, p, nr);
    tb.surf(t, th + 0.02, q, e);
    const double R = max(0.01, q.distanceTo(p) / 0.02), dt = (t1 - t0) * L + bow * L * PI * cos(PI * f), da = (a1 - a0) * R, len = either(hyp(dt, da), 1);
    const double grow = smoothstep(0, 0.3, f) * pow(1 - f, 0.8) * 1.25, w = half * (0.35 + 0.65 * grow);
    for (int j = 0; j < nc; j++) {
      const double u = FOLD[j], tt = t - ((da / len) * u * w) / L, aa = th + ((dt / len) * u * w) / R, o = off(aa, tt);
      const int v = r * nc + j;
      tb.surf(tt, aa, p, nr);
      Skin sk = skinAt(tb, tt);
      q = p;
      q.addScaledVector(nr, o);
      if (held) held(sk, 0, aa, tt, q);
      lay(c.floors, tb, aa, tt, o, q, &sk);
      // (it falls off steeply on one side, and runs out into the cloth on the other)
      const double lean = u * side, x = lean < -0.2 ? (lean + 0.2) / 0.8 : (lean + 0.2) / 1.2, c2 = pow(cos((PI / 2) * x), 2);
      q.addScaledVector(nr, high * grow * c2 - (r == 0 || r == n || abs(u) > 0.9 ? 0.0003 : 0));
      q.toArray(P, v * 3);
      nr.toArray(H, v * 3);
      skins.push_back(sk);
      at.push_back({aa, tt});
      tone.push_back(1 - 0.13 * grow * exp(-pow((lean + 0.72) / 0.22, 2)) + 0.03 * grow * c2);
    }
  }
  const int base = sink.count(), idx = static_cast<int>(sink.idx.size());
  addGrid(sink, n + 1, nc, P, [&](int r, int j) -> const Skin& { return skins[r * nc + j]; }, {.hint = &H});
  // it is shaded as the cloth is there, turned by as much as the fold turns it: nothing at its edges
  for (int v = 0; v < static_cast<int>(tone.size()); v++) {
    sink.tone(base + v, tone[v]);
    const int o = (base + v) * 3, r = v / nc, j = v % nc;
    const double f = double(r) / n;
    Vec3 nr;
    nr.fromArray(H, v * 3);
    weaveAt(*mid, at[v][0], at[v][1], sink, base + v, &nr);
    const double share = min(1.0, 5 * f) * min(1.0, 5 * (1 - f)) * (j == 0 || j == nc - 1 ? 0 : 1);
    for (int k = 0; k < 3; k++) sink.nor[o + k] = lerp(nr.getComponent(k), sink.nor[o + k], share);
    nr.fromArray(sink.nor, o).normalize().toArray(sink.nor, o);
  }
  c.tears.exempt(sink, idx, static_cast<int>(sink.idx.size()));
}
}  // namespace

void strokes(Ctx& c, const Str& channel, const AnyTube& tube, const Over& offset, const List<Stroke>& list, const StrokeOpts& o) {
  const Tube& tb = tube.in(c);
  const double w = o.width;
  const bool taper = o.taper;
  const double bow = orElse(o.bow, taper ? 0.006 : 0) / tb.length;
  const Ease off = always(offset);
  for (int i = 0; i < static_cast<int>(list.size()); i++) {
    const auto [t0, t1, a0, a1] = list[i];
    const double arc = abs(a1 - a0) * 0.06 + abs(t1 - t0) * tb.length;
    // (a cartoon has a crease or two where the ink has a sheaf of them)
    if (c.flat && taper && (i % 2 || arc < (abs(t1 - t0) * tb.length < 0.03 ? 0.1 : 0.035))) continue;
    const double b = bow * (i % 2 ? -1 : 1);
    if (c.modelled && taper) {
      fold(c, tb, off, list[i], arc, b, i);
      continue;
    }
    const int n = o.n ? *o.n : toInt(max(4.0, min(14.0, round(arc / 0.012))));
    const Path path = [t0 = t0, t1 = t1, a0 = a0, a1 = a1, b](double f) { return V2{lerp(t0, t1, f) + b * sin(PI * f), lerp(a0, a1, f)}; };
    const Of<double(double f)> radius = taper ? Of<double(double f)>([w](double f) { return max(0.0005, w * min(1.0, f * 7 + 0.35) * pow(1 - f, 0.75)); }) : Of<double(double f)>(w);
    piping(c, channel, tb, path, [&](double th, double t) { return off(th, t) - w * 0.1; }, radius, n, 4, o.facets);
  }
}

void torsoStrokes(Ctx& c, const Str& channel, const Over& offset, const List<Stroke>& list, const StrokeOpts& o, double centre) {
  List<Stroke> both;
  for (const auto& [t0, t1, a0, a1] : list) {
    both.push_back({t0, t1, centre + a0, centre + a1});
    both.push_back({t0, t1, centre - a0, centre - a1});
  }
  strokes(c, channel, c.t.torso, offset, both, o);
}

void joint(Ctx& c, const Str& channel, const AnyTube& tube, double at, double side, const Over& offset, const JointOpts& o) {
  const Tube& tb = tube.in(c);
  const int count = o.count;
  const double reach = o.reach / tb.length;
  const double arc = o.arc;
  List<Stroke> list;
  for (int i = 0; i < count; i++) {
    const double u = count == 1 ? 0 : (double(i) / (count - 1)) * 2 - 1;
    const double dir = i % 2 ? 1 : -1;
    const double len = arc * (0.7 + 0.3 * cos(i * 2.4));
    list.push_back({at + u * reach * 0.3, at + u * reach, side + dir * 0.12, side + dir * (0.12 + len)});
  }
  strokes(c, channel, tb, offset, list, {.width = o.width});
}

// ---- trousers ----------------------------------------------------------------

double seat(Ctx& c, const Str& channel, double offset, double rise) {
  const double top = c.t.torso.m("belt", rise);
  c.loft(channel, c.t.torso, {.from = 0, .to = top, .rows = 60, .offset = offset, .lipEnd = 0.006});
  return top;
}

void trouserLegs(Ctx& c, const Str& channel, const Of<double(double sgn)>& to, const Of<double(double k, double theta, double t, double sgn)>& offset, double lip, const Of<double(double t)>& rows, Opt<bool> tear) {
  c.sides([&](Side side, double sgn, SideBone) {
    LoftOpts o;
    o.from = 0;
    o.to = to(sgn);
    if (offset.isFn()) o.offset = [offset, sgn](double k, double th, double t) { return offset(k, th, t, sgn); };
    else o.offset = offset.value();
    o.lipEnd = lip;
    o.rows = rows;
    o.tear = tear;
    c.loft(channel, c.tube("leg", side), o);
  });
}

Cover seatCover(Ctx&, double top) { return {"torso", 0, top - 0.012}; }
List<Cover> legCover(double to) { return {{"legL", 0, to - 0.02}, {"legR", 0, to - 0.02}}; }

namespace {
// every bottom covers the hip and the top of the thigh itself, and slip shorts under it would lie in the same place as it does
bool slips(Ctx& c) { return !c.part || c.part->slot != "top" || !c.has("bottom"); }
}  // namespace
void underBriefs(Ctx& c, const Str& channel) {
  if (!slips(c)) return;
  seat(c, channel, LAYER.under, 0);
  trouserLegs(c, channel, c.t.legL.m("hip", TRUNK), LAYER.under, 0.004, 26, false);
}
List<Cover> underBriefsCovers(Ctx& c) {
  if (!slips(c)) return {};
  List<Cover> all{seatCover(c, c.t.torso.m("belt"))};
  for (Cover& v : legCover(c.t.legL.m("hip", TRUNK))) all.push_back(std::move(v));
  return all;
}

// ---- skirts --------------------------------------------------------------------

Opt<double> slipFlare(Ctx& c, double hem, double flare) {
  List<const SkirtOpts*> gowns;
  for (const Hung& h : c.skirts()) if (h.slot == "top" && !h.shape.theta && h.shape.hem < hem + 0.25) gowns.push_back(&h.shape);
  for (const SkirtOpts* s : gowns) if (s->hem < hem) return std::nullopt;
  for (const SkirtOpts* s : gowns) flare = max(0.0, min(flare, s->flare * 0.6 - 0.04));
  return flare;
}

Fn<double(double sgn, double theta, double t)> hemmedIn(Ctx& c) {
  if (!c.has("top", "skirted")) return [](double, double, double) { return 1.0; };
  const Tube& leg = c.t.legL;
  const double a = leg.m("knee", -0.24), b = leg.m("knee", -0.07), e = leg.m("knee", 0.13), f = leg.m("knee", 0.27);
  return [=](double sgn, double th, double t) { return (1 - 0.5 * near(th, sgn > 0 ? PI : 0, 1.3) * (1 - smoothstep(e, f, t))) * (1 - near(th, BACK, 1.9) * smoothstep(a, b, t) * (1 - smoothstep(e, f, t))); };
}

double trouserRoom(Ctx& c, const SkirtOpts& o) { return !o.room ? 0 : c.has("bottom", "bulky") || c.has("bottom", "full") ? 0.02 : c.has("bottom", "trousers") ? 0.01 : 0; }

namespace {
// directions either side of one, to find how far out a shape reaches along it from how wide it is across each
const std::array<V2, 21>& FAN() {
  static const auto all = [] {
    std::array<V2, 21> f;
    for (int k = 0; k < 21; k++) f[k] = {cos((k - 10) * 0.08), sin((k - 10) * 0.08)};
    return f;
  }();
  return all;
}
}  // namespace

Fn<double(double cx, double cz, double y)> outsideThighs(Ctx& c, const SkirtOpts& o) {
  const Tube* leg = &c.t.legL;
  const double hipY = c.d.hipY, hipX = c.d.hipX;
  const double room = trouserRoom(c, o);
  const double flat = (o.clear ? *o.clear : max(0.014, o.offset * 0.7)) + room;
  // a stiff skirt cannot go with a leg: it keeps its room from the top, and stands as far off as the thighs are wide
  // across its direction, which is where a thigh swings to
  const double hard = smoothstep(0.1, 0.3, o.stiff);
  const double close = lerp(min(flat, 0.004 + room), flat, hard);
  const double crease = orElse(o.crease, 0);
  // a thigh that is lifted brings its front up past the hip joint: with a crease, the room for it starts 4 cm higher
  const double from = hipY + (crease != 0 ? 0.08 : 0.04);
  const double full = hipY + (crease != 0 ? 0.02 : -0.02);
  return [=, fan = &FAN()](double cx, double cz, double y) -> double {
    if (y >= from) return 0;
    const Ring ring = leg->ring(leg->tOf(max(0.02, hipY - y)));
    const double rx = ring.r[0], zf = ring.r[2], zb = ring.r[3];  // the outer radius, whichever leg is on this side
    const double clear = lerp(close, flat, smoothstep(0, 0.25, hipY - y)) + crease * smoothstep(hipY - 0.13, hipY - 0.03, y);
    // The thighs are |ax| hipX + |(rx ax, rz az)| wide across a direction (ax, az). Along one they reach as far as the
    // nearest of the lines that touch them does, which is less wherever it does not go through the middle of a thigh:
    // 2 cm at the front corners, where a coat's fronts hang
    const double ux = abs(cx);
    const double across = ux * hipX + hyp(rx * ux, (cz >= 0 ? zf : zb) * cz) + clear;
    double need = across;
    if (hard < 1) {
      for (const auto& [fc, fs] : *fan) {
        const double ax = ux * fc - cz * fs, az = cz * fc + ux * fs;
        need = min(need, (abs(ax) * hipX + hyp(rx * ax, (az >= 0 ? zf : zb) * az) + clear) / fc);
      }
      need = lerp(need, across, hard);
    }
    return need * smoothstep(from, full, y);
  };
}

namespace {
constexpr int SEAT_ROWS = 10;
constexpr Bone LEGS[2][7] = {{LeftUpperLeg, LeftBend, LeftFall, LeftLap, LeftBendLap, LeftDrape, LeftHem}, {RightUpperLeg, RightBend, RightFall, RightLap, RightBendLap, RightDrape, RightHem}};

/** How far cloth stands out where a fold is at its lightest: the fold itself is in the tones. */
constexpr double OUT = 0.011;
/** The cloth of one skirt while it is drawn, and for as long as somebody has a way to find a place on it (`Sewn`). */
struct Cloth {
  Ctx& c;
  SkirtOpts o;
  const Tube& torso = c.t.torso;
  const Tube& leg = c.t.legL;
  const Dims& d = c.d;
  Lines on;
  const HemRag* rag = nullptr;
  double ragDepth = 0;
  bool teeth = false;
  int folds = 0;
  double keep = 0, a0 = 0, step = 0;
  double kneeY = d.hipY - d.legU, stiff = o.stiff, split = orElse(o.split, 0.13), belt = torso.sOf(torso.m("waist", -0.02)), widest = torso.m("hips"), hipsY = torso.sOf(widest), extra = o.extra, bloom = o.bloom, lip = 0;
  double seatRoom = 0;
  // over trousers the cloth needs more room than over bare legs: bottoms say how much with a tag
  Fn<double(double cx, double cz, double y)> thighs;
  double lapness = 1 - smoothstep(0.08, 0.3, stiff);
  double sinA = sin(LAP_TURN), cosA = 1 - cos(LAP_TURN);
  std::unordered_map<double, std::array<float, SEAT_ROWS + 1>> seats;
  // `shift`: what the last point had added
  double shift = 0;
  Skin own{}, held{};
  double piece = 0;

  Cloth(Ctx& c, const SkirtOpts& o) : c(c), o(o) {}

  // how far out the seat is in a direction, at its fullest between a height (0 where the torso ends between the legs, 1 at the hips) and the hips
  double seatOut(double theta, double k) {
    auto [it, fresh] = seats.try_emplace(theta);
    auto& m = it->second;
    if (fresh) for (int i = SEAT_ROWS; i >= 0; i--) {
      Vec3 q, n;
      torso.surf((widest * i) / SEAT_ROWS, theta, q, n);
      m[i] = float(max(i == 0 ? 0 : hyp(q.x, q.z), i < SEAT_ROWS ? m[i + 1] : 0));
    }
    const double u = k * SEAT_ROWS;
    const int i = min(SEAT_ROWS - 1, toInt(floor(u)));
    return lerp(m[i], m[i + 1], u - i);
  }

  // `bare`: where the cloth itself is, without what this strip adds to it
  Vec3 point(double theta, double v, bool inLip, bool bare = false) {
    const double more = bare ? 0 : extra - (inLip ? lip : 0);
    shift = more;
    const double hem = o.hem - (o.hemFn ? o.hemFn(theta) : 0);
    double y = o.top + (hem - o.top) * v;
    if (rag) {
      // what hangs below the tear is gathered into its edge; a band drawn higher up stays where it was
      const double torn = hem + ragDepth * rag->rag(theta);
      if (y < torn) y = torn - (0.002 * (torn - y)) / (torn - hem);
    }
    // follow the torso down to the hips, then keep the hip outline and flare
    const double t = max(torso.tOf(y), widest);
    Vec3 p, n;
    torso.surf(t, theta, p, n);
    const double below = smoothstep(o.top, hem, y);
    const double drop = max(0.0, hipsY - y);
    const double grow = 1 + o.flare * below + drop * 0.12;
    double gap = o.offset + more + bloom * smoothstep(0, 0.07, o.top - y);
    const double fold = folds ? OUT * min(1, 5 * folds::down(belt, y)) * folds::stands(folds::foldAt(folds::folds(folds), folds::across(folds, theta), folds::down(belt, y))) : 0;
    if (folds) gap += fold;
    else if (o.pleats != 0) {
      const double ph = (theta * o.pleats) / TAU;
      gap += o.pleatDepth * below * (o.sharp ? pow(max(0.0, ph - floor(ph + 1e-6)), 1.3) : 0.5 + 0.5 * cos(theta * o.pleats));
    }
    // lifted as a whole, folds and all: flattening them where it is lifted would twist the row of cells below
    if (o.over && !bare) gap += max(0.0, o.over(theta, y) - o.offset - bloom * smoothstep(0, 0.07, o.top - y));
    double x = p.x * grow + n.x * gap;
    double z = p.z * grow + n.z * gap;
    // outside the seat as well: under the hips it stands out behind a little further than the line of the hips does,
    // and what is worn under a skirt lies on it, thick trousers further out over the cheeks than thin ones. From where
    // the seat is fullest the cloth hangs: it does not go in under it
    if (y < hipsY + 0.03) {
      const double now = hyp(x, z), cheeks = seatRoom * smoothstep(hipsY + 0.03, hipsY - 0.03, y) * smoothstep(0, -0.6, z / now);
      const double rs = y < hipsY ? seatOut(theta, max(0.0, torso.tOf(y)) / widest) + gap + cheeks : now + cheeks;
      if (rs > now) x *= rs / now, z *= rs / now;
    }
    // never let a thigh show through: stay outside both legs at this height
    const double r = either(hyp(x, z), 1e-6);
    const double cx = x / r;
    const double cz = z / r;
    const double need = thighs(cx, cz, y);
    if (need != 0 && need + more + fold > r) {
      x = cx * (need + more + fold);
      z = cz * (need + more + fold);
    }
    return {x, y, z};
  }

  // The front of the leg under a point of cloth, as far forward as the cloth comes down to: the thigh at its height,
  // the knee from there down (what hangs from a knee hangs plumb, it does not follow the shin in), a hollow between
  // the two legs and nothing beside them. A little more room round the knee, where the cloth goes round in facets.
  double lapOf(double x, double y) const {
    const Ring ring = leg.ring(leg.tOf(clamp(d.hipY - y, 0.02, d.legU)));
    const double dx = abs(x) - ring.c.x, k = dx / (1.5 * ring.r[dx > 0 ? 0 : 1]);
    return ring.c.z + ring.r[2] * max(0.0, 1 - k * k) + keep + (0.008 / c.detail) * smoothstep(0.12, 0.05, abs(y - kneeY));
  }

  const Skin& skinOf(const Vec3& p) { return skinOf(p, p.y); }
  // `at`: the height that says which piece of the front a point is of, where that is not its own (a point between two rows of the skirt it lies on)
  const Skin& skinOf(const Vec3& p, double at) {
    Skin& s = own;
    // hips at the waist; further down each side follows its own leg
    const double low = orElse(o.seat, 0) * smoothstep(0.02, -0.05, p.z);
    const double left = smoothstep(-split, split, p.x);
    // Behind, and wherever the cloth is stiff or a hand sweeps it back, the cloth passes from the thigh to the hem's bone
    // (the shin in every clip that does not lift the thigh, a hanging cloth where a `Cloth` runs) over a hand's width
    // below the knee. In front it is three stiff pieces, the thigh's, the knee's (`Bend`, which turns half as far) and
    // the hem's: each point is of one of them, and shares its weight with that piece's lap bone by how far it stands
    // off the leg, so that it comes down on a lifted thigh and hangs from the knee. Passing from one piece to the next
    // by degrees as well would be eight bones to a point between the legs, where a mesh has four.
    const double soft = smoothstep(kneeY + 0.03, kneeY - 0.16, p.y);
    const double r = either(hyp(p.x, p.z), 1), bx = p.x - (shift * p.x) / r, bz = p.z - (shift * p.z) / r;
    const double front = o.sweep != 0 ? o.sweep * smoothstep(-0.5, -0.08, atan2(p.z, abs(p.x) - d.hipX)) : 0;
    const double hard = lapness * (1 - front) * smoothstep(-0.04, 0.01, bz);
    // (what lies on a leg is the leg's alone: a twenty-fifth of it left with the hips is a centimetre into a thigh that is level)
    const double w = smoothstep(d.hipY + (o.blend ? (*o.blend)[0] : 0.05) - low, d.hipY + (o.blend ? (*o.blend)[1] : -0.1) - low * 1.6, p.y) * lerp(0.96 - 0.6 * stiff, 1, hard);
    const int part = at > kneeY + LAP_BEND ? 0 : at < kneeY - LAP_BEND ? 2 : 1;
    const double fall = hard > 0 ? bz - lapOf(bx, p.y) : 0;
    const double lap = fall > 0 ? min(1.0, fall / (max(0.06, d.hipY - p.y) * sinA + bz * cosA)) * smoothstep(0.03, 0.09, d.hipY - p.y) : 0;
    // above the hips the cloth moves exactly like the torso under it
    torso.skin(torso.tOf(p.y), s);
    for (int i = 0; i < BONE_COUNT; i++) s[i] = float(s[i] * (1 - w));
    s[LeftLowerLeg] = s[RightLowerLeg] = 0;
    for (int side = 0; side < 2; side++) {
      const double ws = w * (side ? 1 - left : left);
      const Bone* B = LEGS[side];
      for (int k = 0; k < 3; k++) {
        const double mine = part == k ? ws * hard : 0;
        s[B[k]] = float((k == 0 ? ws * (1 - hard) * (1 - soft) : 0) + mine * (1 - lap));
        s[B[k + 3]] = float(mine * lap);
      }
      s[B[6]] = float(ws * (1 - hard) * soft);
    }
    // behind, the cloth lies on the seat down to the fold under it and moves as the seat does: each cheek a little way
    // with its own thigh, the rest with the hips. Hung from both legs there, it stays behind where the hips tip or a
    // leg swings, and the seat comes through it. From the fold down it hangs free
    const double lies = smoothstep(0.03, -0.05, p.z) * smoothstep(d.hipY - 0.2, d.hipY - 0.1, p.y);
    if (lies > 0) {
      Skin sb{};
      torso.skin(torso.tOf(p.y), sb);
      c.hip().torso(sb, p);
      for (int i = 0; i < BONE_COUNT; i++) s[i] = float(lerp(s[i], sb[i], lies));
    }
    if (o.sweep != 0) {
      // what the thighs had of the front goes to the bone on this side's thigh, by the angle round that thigh: all of
      // it from just behind the side seam forward, so it slides round as one piece, and a narrow strip behind that
      // to stretch. At rest the bone is the thigh, so the front follows its own leg; near the waist the hips keep
      // what they had. What hangs below the knee stays on the hem's bone: a front that reaches the calf is on the
      // shin there like the rest of the cloth, and hangs from the knee of a leg that is bent; on the thigh's bone it
      // stood out ahead of a seated knee as a board.
      double legs = 0;
      for (const Bone n : {LeftUpperLeg, RightUpperLeg}) {
        legs += s[n];
        s[n] = float(s[n] * (1 - front));
      }
      s[p.x >= 0 ? LeftSkirt : RightSkirt] = float(front * legs);
    }
    return s;
  }

  // What lies on another skirt moves as the cloth under it does: a point on its lines with the weights of the cloth
  // there, a point between them with those of the points round it. Weights of its own, a few millimetres further out,
  // would carry it through the cloth as the legs part.
  Vec3 corner(double theta, double v, bool inLip, double share) {
    const Skin& sk = skinOf(point(theta, v, false, true), piece);
    for (int i = 0; i < BONE_COUNT; i++) held[i] = float(held[i] + sk[i] * share);
    return point(theta, v, inLip);
  }

  // A cell of the other skirt is two triangles, and where it is twisted (cloth pushed out over a thigh beside cloth that
  // is not) their shared edge is a ridge standing above the flat between the four corners: how far, outward along (nx, nz).
  double ridgeOf(double tl, double vu, bool inLip, double nx, double nz) {
    const double dv = 1 / on->rows;
    Vec3 q = point(tl + step, vu, inLip);
    q.add(point(tl, vu + dv, inLip));
    q.sub(point(tl, vu, inLip));
    q.sub(point(tl + step, vu + dv, inLip));
    return q.x * nx + q.z * nz;
  }

  // where a line is, and the lines either side of it with how far between them
  static V3 cell(double x, double by, double from) {
    const double f = (x - from) / by;
    if (abs(f - round(f)) < 1e-6) return {x, x, 0};
    return {from + floor(f) * by, from + (floor(f) + 1) * by, f - floor(f)};
  }

  /** Where a point of the cloth is as it is drawn; on another skirt's lines `held` has its weights. */
  Vec3 lie(double theta, double v, bool inLip) {
    if (!on) return point(theta, v, inLip);
    // an edge between the other skirt's lines lies on the flat of its cells, not on the shape they were cut from
    const auto [va, vb, fv] = cell(v, 1 / on->rows, 0);
    const auto [ta, tb, ft] = teeth ? V3{theta, theta, 0} : cell(theta, step, a0);
    held.fill(0);
    // (the piece of the front its nearest row is of: corners of two pieces would be eight bones)
    piece = point(ft < 0.5 ? ta : tb, fv < 0.5 ? va : vb, false, true).y;
    Vec3 out = corner(ta, va, inLip, (1 - ft) * (1 - fv));
    if (ft != 0) out.lerp(corner(tb, va, inLip, ft * (1 - fv)), ft);
    if (fv != 0) {
      Vec3 qb = corner(ta, vb, inLip, (1 - ft) * fv);
      if (ft != 0) qb.lerp(corner(tb, vb, inLip, ft * fv), ft);
      out.lerp(qb, fv);
    }
    if (ft == 0 && fv == 0) return out;
    // an edge that crosses cells has to clear their ridges
    const double r = either(hyp(out.x, out.z), 1);
    const double nx = out.x / r;
    const double nz = out.z / r;
    const double dv = 1 / on->rows;
    double lift;
    if (ft == 0) {
      const double one = ridgeOf(ta - step, va, inLip, nx, nz), two = ridgeOf(ta, va, inLip, nx, nz);
      lift = max(one, two) * fv * (1 - fv);
    } else if (fv == 0) {
      const double one = ridgeOf(ta, va - dv, inLip, nx, nz), two = ridgeOf(ta, va, inLip, nx, nz);
      lift = max(one, two) * ft * (1 - ft);
    } else lift = ridgeOf(ta, va, inLip, nx, nz) * max(fv * (1 - fv), ft * (1 - ft));
    if (lift > 0) {
      out.x += nx * lift;
      out.z += nz * lift;
    }
    return out;
  }

  Stitch place(double theta, double v, double lift) {
    constexpr double e = 0.03;
    Vec3 n = point(theta - e, v, false);
    n.sub(point(theta + e, v, false));
    Vec3 up = point(theta, max(0.0, v - 0.02), false);
    up.sub(point(theta, min(1.0, v + 0.02), false));
    n = Vec3().crossVectors(up, n).normalize();
    Vec3 p = lie(theta, v, false);
    if (n.x * p.x + n.z * p.z < 0) n.negate();
    const Skin s = on ? held : skinOf(p);
    return {p.addScaledVector(n, lift), n, s};
  }
};
}  // namespace

void skirt(Ctx& c, const Str& channel, const SkirtOpts& o) {
  const auto cloth = std::make_shared<Cloth>(c, o);
  Cloth& k = *cloth;
  const V2 range = o.range.value_or(V2{0, 1});
  const double v0 = range[0], v1 = range[1];
  const Str slot = c.part ? c.part->slot : Str();
  // a trim lies on the lines of the skirt it trims, like anything laid on a skirt: two grids of one cut show through each other
  Lines on = o.on;
  if (!on) for (const Cut& h : c.cut) if (h.shape.top == o.top && h.shape.hem == o.hem && h.shape.offset == o.offset && h.shape.flare == o.flare && h.shape.pleats == o.pleats && h.shape.hemFn == o.hemFn) {
    on = h.lines;
    break;
  }
  k.on = on;
  const double lip = k.lip = o.range && v1 < 1 ? 0 : o.lip;
  const double th0 = o.theta ? (*o.theta)[0] : 0;
  const double th1 = o.theta ? (*o.theta)[1] : TAU;
  // the other skirt's lines between two edges; one that all but falls on an edge is left to the edge
  const auto lines = [](double a, double b, double step, double from) {
    Doubles out{a};
    for (double i = ceil((a - from) / step + 0.12); from + i * step < b - step * 0.12; i++) out.push_back(from + i * step);
    out.push_back(b);
    return out;
  };
  const Doubles vs = on ? lines(v0, v1, 1 / on->rows, 0) : Doubles();
  const int rows = on ? static_cast<int>(vs.size()) - 1 : toInt(max(2.0, round((o.rows ? *o.rows : max(6.0, (o.top - o.hem) * 26)) * c.detail * (v1 - v0))));
  const int total = rows + (lip != 0 ? 2 : 0);
  // a worn hem: the whole skirt and every trim on it share one ragged edge
  if (!o.unseen && (!o.range || v1 >= 1 || v0 <= 0)) c.tears.noteSkirt();
  const double mine = o.cols ? *o.cols : o.pleats != 0 ? o.pleats * 4 : 32;
  const bool strip = o.cols && *o.cols != 0 && *o.cols <= 4;
  const HemRag* rag = k.rag = o.whole ? nullptr : c.tears.hemRag(channel, mine);
  const int own = c.n(rag && !strip ? rag->cols : mine);
  Doubles ths;
  const double a0 = k.a0 = on && on->theta ? (*on->theta)[0] : 0;
  const double step = k.step = on ? ((on->theta ? (*on->theta)[1] : TAU) - a0) / on->cols : 0;
  // a ragged edge needs columns of its own as well, for the teeth
  const bool teeth = k.teeth = rag && !strip;
  if (on) {
    ths = lines(th0, th1, step, a0);
    if (teeth) {
      for (int j = 1; j < own; j++) {
        const double th = th0 + ((th1 - th0) * j) / own;
        if (std::all_of(ths.begin(), ths.end(), [&](double x) { return abs(x - th) > step * 0.12; })) ths.push_back(th);
      }
      std::stable_sort(ths.begin(), ths.end());
    }
  }
  // (what lies on a skirt lies in its folds. The many knife pleats of a kilt stay what they are, and what is stiff has none)
  const ChannelDef* const made = c.part ? c.part->channels.find(channel) : nullptr;
  const bool falls = c.facet && !(o.sharp && o.pleats > 12 && o.top - o.hem < 0.6) && o.stiff <= 0.2 && !(made && (made->kind.find("metal") != Str::npos || made->kind.find("plastic") != Str::npos));
  if (on) k.folds = on->folds;
  else if (falls) {
    const auto worn = [&](const auto& all) { for (const auto& h : all) if (!k.folds) k.folds = h.lines->folds; };
    worn(c.skirts()), worn(c.hung), worn(c.cut);
    if (!k.folds) k.folds = o.flare + 0.12 * (o.top - o.hem) > 0.36 ? folds::FULL : folds::CLOSE;
  }
  const int folds = k.folds;
  if (folds && !on) ths = lines(th0, th1, TAU / (folds * folds::COLS), 0);
  const int cols = ths.empty() ? own : static_cast<int>(ths.size()) - 1;
  // Where a thigh is lifted under it the cloth comes down on the leg (LAP_BONES), as near as its own layer over what
  // is worn on the leg: what lies on another skirt as near as that one and its own `extra`, what is worn over the
  // skirts of the top and the bottom (an apron on its own) clear of those, and a coarse grid by what its facets cut off
  Opt<double> laid;
  if (on) {
    for (const Hung& h : c.hung) if (!laid && h.lines == on) laid = h.keep;
    for (const Cut& h : c.cut) if (!laid && h.lines == on) laid = h.keep;
  }
  double under = 0;
  if (!laid && slot != "top" && slot != "bottom") for (const Hung& h : c.skirts()) if (h.shape.hem < o.top - 0.02) under = max(under, h.keep);
  if (laid) k.keep = *laid;
  else {
    // (a top's or a bottom's offset is its own layer; an apron's is what is stacked under its waist, and none of that is on the thigh)
    // Over full trousers it lies on their fullest, which is more than the room a skirt keeps from them at rest: they came through the lap of whoever sat.
    const double layer = slot == "top" || slot == "bottom" ? max(o.offset, 0.006) : 0.006;
    k.keep = max(layer + trouserRoom(c, o) + (o.room && c.has("bottom", "full") ? 0.018 : 0.003), under != 0 ? under + 0.006 : 0) + 0.002 / (c.detail * c.detail);
  }
  const auto drawn = [&] { return std::make_shared<const SkirtLines>(folds && !on ? SkirtLines{double(rows), double(folds * folds::COLS), {}, folds} : SkirtLines{double(rows), double(cols), o.theta}); };
  if (!o.range && !on && !o.unseen) c.cut.push_back({o, drawn(), k.keep});
  if (!o.range && !o.unseen && (slot == "top" || slot == "bottom")) c.hung.push_back({slot, o, on ? on : drawn(), k.keep});
  k.ragDepth = rag ? min(rag->depth, (o.top - o.hem) * 0.45) : 0;
  k.thighs = outsideThighs(c, o);
  k.seatRoom = 0.8 * trouserRoom(c, o);
  Sink& sink = c.m(channel);
  const int i0 = static_cast<int>(sink.idx.size());
  const int first = sink.count();
  const Sewn place{[cloth](double theta, double v, double lift) { return cloth->place(theta, v, lift); }};
  if (o.unseen) {
    if (o.sewn) o.sewn(place);
    return;
  }
  sheet(
    sink, total, cols,
    [&](double u, double vv, Vec3& out) {
      // the last two rows fold back inside the hem
      const int i = toInt(round(vv * total));
      const bool inLip = i > rows;
      const double v = on && i <= rows ? vs[i] : v0 + (v1 - v0) * (i <= rows ? double(i) / rows : i == rows + 1 ? 1 : 0.97);
      const double theta = !ths.empty() ? ths[toInt(round(u * cols))] : th0 + (th1 - th0) * u;
      out = k.lie(theta, v, inLip);
    },
    [&](const Vec3& p) { return on ? k.held : k.skinOf(p); },
    [](const Vec3& p) { return Vec3(p.x, 0, p.z); },
    !o.theta);
  // hanging cloth is not cut by the tears of what it hangs over
  c.tears.exempt(sink, i0, static_cast<int>(sink.idx.size()));
  sink.loose.push_back(first), sink.loose.push_back(sink.count());
  // (by its columns: the first and the last of what goes all the way round are in one place)
  if (folds) sink.hang(first, folds, true, [&](int v) { const int j = (v - first) % (cols + 1); return V3{folds::across(folds, !ths.empty() ? ths[j] : th0 + ((th1 - th0) * j) / cols), folds::down(k.belt, sink.pos[size_t(v) * 3 + 1]), 1}; });
  // (a trim made of the options of the skirt it lies on does not sew everything on again)
  if (!o.sewn || o.range) return;
  // on the cloth as it was drawn, flat between its lines: on the shape it was cut from, what is sewn on sinks where a leg bends it
  if (on) o.sewn(place);
  else skirt(c, channel, o.with({.on = drawn(), .unseen = true}));
}

Sewn overCloth(Ctx& c) {
  struct One { Sewn at; SkirtOpts shape; };
  List<One> all;
  for (const char* slot : {"top", "bottom"}) {
    const auto h = std::find_if(c.hung.begin(), c.hung.end(), [&](const Hung& x) { return x.slot == slot && !x.shape.theta; });
    if (h == c.hung.end()) continue;
    const SkirtOpts shape = h->shape;
    skirt(c, "main", shape.with({.on = h->lines, .whole = true, .sewn = [&](const Sewn& at) { all.push_back({at, shape}); }, .unseen = true}));
  }
  if (all.empty()) return {};
  return {[all](double th, double y, double lift) {
    const auto hem = [&](const One& o) { return o.shape.hem - (o.shape.hemFn ? o.shape.hemFn(th) : 0); };
    const One* h = nullptr;
    for (const One& x : all) if (!h && y >= hem(x)) h = &x;
    if (!h) {
      h = &all[0];
      for (const One& x : all) if (hem(x) < hem(*h)) h = &x;
    }
    const double low = hem(*h);
    Stitch q = h->at(th, clamp((h->shape.top - y) / (h->shape.top - low), 0, 1), lift);
    if (y < low) q.p.y += y - low;
    return q;
  }};
}

void skirtLines(Ctx& c, const Str& channel, const SkirtOpts& o, const List<double>& angles, V2 range, double width) {
  for (const double a : angles) skirt(c, channel, o.with({.theta = V2{a - width, a + width}, .rows = o.rows ? *o.rows : max(6.0, (o.top - o.hem) * 26), .cols = 2, .range = range, .extra = o.extra + 0.0012, .lip = 0}));
}
List<double> pleatLines(const SkirtOpts& o, double every, double shift) {
  const double n = o.pleats;
  List<double> out;
  for (double i = shift; i < n; i += every) out.push_back(((i + 1) * TAU) / n - 0.034);
  return out;
}

void rivets(Ctx& c, const Str& channel, const AnyTube& tube, double t, const List<double>& angles, const Over& offset, double size) {
  const Tube& tb = tube.in(c);
  const Skin skin = skinAt(tb, t);
  for (const double th : angles) {
    Vec3 at, n;
    tb.surf(t, th, at, n);
    const double off = offset(th, t);
    at.addScaledVector(n, off);
    Skin own = skin;
    lay(c.floors, tb, th, t, off, at, &own);
    ball(c.m(channel), facing(at, n, Size3(size, size, size * 0.6)), own, {.rows = 3, .cols = 6});
  }
}
List<double> spread(double a0, double a1, int n) {
  List<double> all;
  for (int i = 0; i < n; i++) all.push_back(n == 1 ? (a0 + a1) / 2 : a0 + ((a1 - a0) * i) / (n - 1));
  return all;
}

}  // namespace fx::parts
