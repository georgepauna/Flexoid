#include "boots.h"

#include "../core/math.h"
#include "../core/prims.h"
#include "worlds.h"

namespace fx::parts {

using boots::X, boots::Y, boots::Z, boots::strap, boots::buckle, boots::sideBone;

// ---- hardware shared with the gloves -------------------------------------------

Fn<Skin(const Vec3& pt, double f)> byIndex(List<Skin> skins, bool closed) {
  return [skins = std::move(skins), closed](const Vec3&, double f) {
    const int n = static_cast<int>(skins.size());
    return skins[closed ? static_cast<int>(round(f * n)) % n : static_cast<int>(round(f * (n - 1)))];
  };
}

void boots::strap(Sink& sink, const List<Vec3>& pts, const SkinAlong& skin, double halfW, double halfT, const Vec3& across, const StrapOpts& o) {
  sweep(sink, pts, Girth(halfW, halfT), skin, {.closed = o.closed, .cols = o.cols, .caps = o.caps.value_or(!o.closed), .up = across});
}

void stud(Sink& sink, const Vec3& pos, const Vec3& normal, double r, const Skin& skin, Opt<double> h, int rows, int cols) {
  const Mat4 m = facing(pos, normal, 1).multiply(Mat4().makeRotationX(PI / 2)).scale(Vec3(r, h.value_or(r * 0.5), r));
  ball(sink, m, skin, {.rows = rows, .cols = cols});
}

void boots::buckle(Sink& sink, const Vec3& pos, const Vec3& normal, const Vec3& along, double w, double h, const Skin& skin, double wire) {
  const Vec3 u = along.clone().addScaledVector(normal, -along.dot(normal)).normalize();
  const Vec3 v = Vec3().crossVectors(normal, u);
  const auto at = [&](double a, double b, double lift = 0) -> Vec3 { return pos.clone().addScaledVector(u, a * w).addScaledVector(v, b * h).addScaledVector(normal, lift); };
  const double k = 0.62;
  const List<Vec3> frame{at(1, k), at(k, 1), at(-k, 1), at(-1, k), at(-1, -k), at(-k, -1), at(k, -1), at(1, -k)};
  sweep(sink, frame, wire, skin, {.closed = true, .cols = 4, .up = normal});
  sweep(sink, {at(-1, 0, wire * 0.6), at(0, 0, wire * 1.5), at(1.05, 0, wire * 1.2)}, wire * 0.75, skin, {.cols = 3, .caps = true, .up = normal});
}

void lacing(Ctx& c, const Str& laceCh, const Str& eyeCh, const List<LaceRow>& rows, const LacingOpts& o) {
  if (rows.empty()) return;
  const double r = o.r;
  const double lift = o.lift;
  Sink& sink = c.m(laceCh);
  // each lace rises from its eyelet, crosses above the surface between the rows and dives into the next
  const auto line = [&](const Vec3& p0, const LaceRow& r0, const Vec3& p1, const LaceRow& r1) {
    const Vec3 a = p0.clone().addScaledVector(r0.n, r * 0.4);
    const Vec3 b = p1.clone().addScaledVector(r1.n, r * 0.4);
    const Vec3 mid = (r0.m + r1.m).multiplyScalar(0.5).addScaledVector((r0.n + r1.n).normalize(), lift);
    sweep(sink, {a, mid, b}, r, byIndex({r0.skin, r0.skin, r1.skin}), {.cols = 3});
  };
  for (size_t i = 0; i < rows.size(); i++) {
    const LaceRow& row = rows[i];
    if (!eyeCh.empty()) for (const Vec3& e : {row.a, row.b}) stud(c.m(eyeCh), e, row.n, o.eye, row.skin, 0.0014, 2, 5);
    if (i == 0) line(row.a, row, row.b, row);
    if (i + 1 == rows.size()) break;
    const LaceRow& next = rows[i + 1];
    line(row.a, row, next.b, next);
    line(row.b, row, next.a, next);
  }
  if (o.bow == 0) return;
  // the bow: a knot, two loops and two loose ends
  const LaceRow& last = rows.back();
  const double L = o.bow;
  const Vec3 d = (last.b - last.a).normalize();
  Vec3 g = Vec3().crossVectors(last.n, d);
  if (g.z - g.y < 0) g.negate();
  const Vec3 centre = last.m.clone().addScaledVector(last.n, lift * 0.9);
  const auto at = [&](double x, double y, double z) -> Vec3 { return centre.clone().addScaledVector(d, x * L).addScaledVector(g, y * L).addScaledVector(last.n, z * L); };
  ball(sink, facing(centre, last.n, {r * 2.2, r * 1.8, r * 1.6}), last.skin, {.rows = 3, .cols = 6});
  for (const double sd : {1, -1}) {
    sweep(sink, {at(0, 0, 0), at(0.55 * sd, -0.1, 0.16), at(1.05 * sd, 0.18, 0.1), at(0.8 * sd, 0.5, 0.04), at(0.12 * sd, 0.1, 0.02)}, r, last.skin, {.cols = 3});
    sweep(sink, {at(0, 0, 0), at(0.3 * sd, 0.55, 0.03), at(0.55 * sd, 1.15, -0.03)}, r, last.skin, {.cols = 3, .caps = true});
  }
}

// ---- the shoe -------------------------------------------------------------------

ToeWarp toeWarp(const Ctx& c, double sgn, Toe kind) {
  const Tube& foot = c.t.footL;
  return {.kind = kind, .cx = c.d.hipX * sgn, .z0 = c.d.toesZ * 0.6, .z1 = foot.s1, .len = foot.length};
}

void ToeWarp::operator()(Vec3& p) const {
  if (kind == Toe::Round) return;
  const double f = smoothstep(z0, z1, p.z);
  if (kind == Toe::Cap) {
    // a roomy toe box
    p.x = cx + (p.x - cx) * (1 + 0.05 * f);
    p.y *= 1 + 0.13 * f;
  } else if (kind == Toe::Point) {
    p.x = cx + (p.x - cx) * (1 - 0.5 * f);
    p.z += 0.14 * len * f * f;
    p.y *= 1 - 0.12 * f;
  } else if (kind == Toe::Long) {
    // drawn out half as long again as the toes are, to a tip that lifts a little off the ground
    const double g = clamp((p.z - z0) / (z1 - z0), 0, 1), w = pow(g, 1.7);
    p.x = cx + (p.x - cx) * (1 - 0.5 * smoothstep(0, 1, g)) * (1 - 0.35 * g * g);
    p.z += 0.42 * len * w * g;
    p.y = p.y * (1 - 0.4 * w) + 0.045 * len * w * w;
  } else {
    // curl: stretch the tip forward, then roll it up and back
    const double g = clamp((p.z - z0) / (z1 - z0), 0, 1);
    p.x = cx + (p.x - cx) * (1 - 0.55 * g);
    const double a = g * g * 150 * DEG;
    const double reach = 0.17 * len * g;
    p.z += reach * cos(a * 0.75) - 0.02 * len * g * g * g;
    p.y = p.y * (1 - 0.35 * g) + 0.2 * len * (1 - cos(a)) * 0.5 + 0.1 * len * g * g * g;
  }
}

Shoe shoe(Ctx& c, Side side, double sgn, const BootSpec& s) {
  const Tube& foot = c.tube("foot", side);
  const Tube& leg = c.tube("leg", side);
  const double ft = c.d.toesZ / 0.11;
  const double zc = (foot.s0 + foot.s1) / 2;
  const double grow = 1 + (2 * (s.margin + s.off)) / foot.length;
  return {
    .c = c,
    .side = side,
    .sgn = sgn,
    .s = s,
    .foot = foot,
    .leg = leg,
    .ft = ft,
    .warp = toeWarp(c, sgn, s.toe),
    .zc = zc,
    .grow = grow,
    .breast = zc + (0.03375 * ft - zc) * grow,
    .ball = c.d.toesZ * 0.94,
    .top = leg.m("ankle", -s.top),
    .footBone = sideBone(side, "Foot"),
    .legBone = sideBone(side, "LowerLeg"),
  };
}

double soleTop(const Shoe& sh, double z) {
  const BootSpec& s = sh.s;
  return s.sole + (s.heel != 0 ? s.heel * (1 - smoothstep(sh.breast - 0.012 * sh.ft, sh.ball, z)) : 0);
}

double soleBottom(const Shoe& sh, double z) {
  const BootSpec& s = sh.s;
  const double top = soleTop(sh, z);
  const double front = smoothstep(sh.breast - 0.0025, sh.breast + 0.0025, z);
  const double notch = s.arch * (1 - smoothstep(sh.ball - 0.042 * sh.ft, sh.ball - 0.014 * sh.ft, z));
  return min(top - 0.004, max(s.lift, front * max(top - s.sole, notch)));
}

Vec3 onUpper(const Shoe& sh, double t, double theta, double extra, Vec3* nrm) {
  Vec3 out, n;
  sh.foot.surf(t, theta, out, n);
  out.addScaledVector(n, sh.s.off + extra);
  const double floor = soleTop(sh, out.z) * 0.6;
  if (out.y < floor) out.y = floor;
  sh.warp(out);
  if (nrm) *nrm = n;
  return out;
}

LoftOpts SomeLoft::over(LoftOpts usual) const {
  if (from) usual.from = from;
  if (to) usual.to = to;
  if (rows) usual.rows = rows;
  if (cols) usual.cols = cols;
  if (steps) usual.steps = steps;
  if (theta) usual.theta = theta;
  if (offset) usual.offset = offset;
  if (lipStart) usual.lipStart = *lipStart;
  if (lipEnd) usual.lipEnd = *lipEnd;
  if (tear) usual.tear = tear;
  return usual;
}

void shell(const Shoe& sh, const Str& channel, double extra, const SomeLoft& o) {
  LoftOpts all = o.over({.rows = 24, .cols = 16, .offset = sh.s.off + extra});
  all.warp = [&](Vec3& p) {
    const double floor = soleTop(sh, p.z) * 0.6;
    if (p.y < floor) p.y = floor;
    sh.warp(p);
  };
  sh.c.loft(channel, sh.foot, all);
}

void upper(const Shoe& sh, const Str& channel, double rows) { shell(sh, channel, 0, {.from = 0, .to = 1, .rows = rows}); }

void sole(const Shoe& sh, const Str& channel, V2 layer) {
  const Tube& foot = sh.foot;
  const BootSpec& s = sh.s;
  const double e = s.crisp;
  const double w0 = 0.015 * sh.ft;
  const bool whole = layer[0] <= 0 && layer[1] >= 1;
  const auto shape = [&](Vec3& p, double, double theta, double t) {
    const Ring ring = foot.ring(t);
    const double end = sqrt(max(0, sin(PI * clamp(t, 0, 1))));
    const double cs = cos(theta);
    const double sn = sin(theta);
    const double w = (cs >= 0 ? ring.r[0] : ring.r[1]) + (s.off + s.margin) * end;
    double z = sh.zc + (ring.s - sh.zc) * sh.grow;
    // gather the rows either side of the heel breast so it stands nearly upright
    const double d = z - sh.breast;
    if ((s.heel != 0 || s.arch != 0) && abs(d) < w0) z = sh.breast + d * pow(abs(d) / w0, 1.5);
    const double top = soleTop(sh, z);
    const double bot = soleBottom(sh, z);
    const double y0 = lerp(bot, top, layer[0]);
    const double y1 = lerp(bot, top, layer[1]);
    const double mid = (y0 + y1) / 2;
    p.x = ring.c.x + w * spow(cs, e);
    p.y = mid + (y1 - mid) * spow(sn, e) * (whole ? end : min(1, end * 3));
    p.z = z;
    sh.warp(p);
  };
  // a curled toe needs rows enough to follow the roll, or the upper shows through the sole
  const double cut = s.toe == Toe::Curl ? foot.tOf(sh.c.d.toesZ * 0.75) : 1;
  for (const auto& [from, to, rows] : cut < 1 ? List<V3>{{0, cut, 20}, {cut, 1, 64}} : List<V3>{{0, 1, 22}}) sh.c.loft(channel, foot, {.from = from, .to = to, .rows = rows, .cols = 14, .warp = shape});
}

List<RimPt> rim(const Shoe& sh, int n, double out, const Fn<double(double z)>& height) {
  const Tube& foot = sh.foot;
  const BootSpec& s = sh.s;
  constexpr int M = 72;
  struct Raw { double x, z, t; };
  List<Raw> raw;
  for (int i = 0; i < M; i++) {
    const double u = double(i) / M;
    const bool left = u < 0.5;
    const double v = left ? u * 2 : 2 - u * 2;
    const double t = 0.5 - 0.5 * cos(PI * v);
    const Ring ring = foot.ring(t);
    const double w = (left ? ring.r[0] : ring.r[1]) + (s.off + s.margin) * sqrt(max(0, sin(PI * t)));
    raw.push_back({ring.c.x + (left ? w : -w), sh.zc + (ring.s - sh.zc) * sh.grow, t});
  }
  Doubles acc{0};
  for (int i = 0; i < M; i++) {
    const Raw& a = raw[i];
    const Raw& b = raw[(i + 1) % M];
    acc.push_back(acc[i] + hyp(b.x - a.x, b.z - a.z));
  }
  const double total = acc[M];
  const double cx = sh.c.d.hipX * sh.sgn;
  List<RimPt> pts;
  int j = 0;
  for (int i = 0; i < n; i++) {
    const double want = (double(i) / n) * total;
    while (j < M - 1 && acc[j + 1] < want) j++;
    const double f = (want - acc[j]) / max(1e-9, acc[j + 1] - acc[j]);
    const Raw& a = raw[j];
    const Raw& b = raw[(j + 1) % M];
    // the two halves meet at the tips, so t never wraps
    pts.push_back({.p = Vec3(lerp(a.x, b.x, f), 0, lerp(a.z, b.z, f)), .t = lerp(a.t, j == M - 1 ? 0 : b.t, f)});
  }
  for (int i = 0; i < n; i++) {
    RimPt& q = pts[i];
    q.tan = (pts[(i + 1) % n].p - pts[(i + n - 1) % n].p).normalize();
    q.nrm.set(q.tan.z, 0, -q.tan.x);
    if (q.nrm.x * (q.p.x - cx) + q.nrm.z * (q.p.z - sh.zc) < 0) q.nrm.negate();
  }
  for (RimPt& q : pts) {
    q.p.addScaledVector(q.nrm, out);
    q.z = q.p.z;
    q.p.y = height(q.z);
    sh.warp(q.p);
  }
  return pts;
}

List<RimPt> heelPath(const Shoe& sh, int n, double out, const Fn<double(double z)>& height, double zMax) {
  const List<RimPt> all = rim(sh, n, out, height);
  List<RimPt> left, right;
  for (size_t i = 0; i < all.size(); i++)
    if (all[i].z < zMax) (i < n / 2.0 ? left : right).push_back(all[i]);
  right.insert(right.end(), left.begin(), left.end());
  return right;
}

namespace {
List<Vec3> places(const List<RimPt>& pts) {
  List<Vec3> all;
  for (const RimPt& q : pts) all.push_back(q.p);
  return all;
}
}  // namespace

void rimLine(const Shoe& sh, const Str& channel, double out, const Fn<double(double z)>& height, double radius, int n) {
  const List<RimPt> pts = rim(sh, n, out, height);
  List<Skin> skins;
  for (const RimPt& q : pts) skins.push_back(skinAt(sh.foot, q.t));
  sweep(sh.c.m(channel), places(pts), radius, byIndex(std::move(skins), true), {.closed = true, .cols = 4});
}

void welt(const Shoe& sh, const Str& channel, double radius) {
  rimLine(sh, channel, -sh.s.margin * 0.45, [&](double z) { return soleTop(sh, z) + 0.001; }, radius);
}

void heelLines(const Shoe& sh, const Str& channel, const List<double>& fracs, double radius) {
  for (const double f : fracs) {
    const List<RimPt> path = heelPath(sh, 40, 0.0004, [&](double z) { return lerp(soleBottom(sh, z), soleTop(sh, z), f); }, sh.breast - 0.004);
    if (path.size() >= 3) sweep(sh.c.m(channel), places(path), radius, sh.c.rigid(sh.footBone), {.cols = 3});
  }
}

void lugs(const Shoe& sh, const Str& channel, int n, const Lugs& o) {
  for (const RimPt& q : rim(sh, n, o.depth * 0.15, [] { return 0; })) {
    if (o.zone && !o.zone(q.z)) continue;
    const double top = soleTop(sh, q.z);
    // lugs stand on the floor, so they have no place under the arch
    if (!o.from && soleBottom(sh, q.z) > sh.s.lift + 0.001) continue;
    const double y0 = o.from.value_or(0) * top;
    const double y1 = o.to * top;
    const Mat4 m = Mat4().makeBasis(q.tan, Y, q.nrm).setPosition(q.p.x, (y0 + y1) / 2, q.p.z);
    box(sh.c.m(channel), m, {o.len, y1 - y0, o.depth}, skinAt(sh.foot, q.t));
  }
}

void treadBars(const Shoe& sh, const Str& channel) {
  const double lift = sh.s.lift;
  if (lift == 0) return;
  int i = 0;
  for (const double zr : {-0.046, -0.022, 0.002, 0.076, 0.1, 0.124, 0.148, 0.172}) {
    const double t = sh.fz(zr);
    const Ring ring = sh.foot.ring(t);
    const double z = sh.zc + (ring.s - sh.zc) * sh.grow;
    const double w = (ring.r[0] + ring.r[1]) / 2 + sh.s.off;
    Vec3 p(ring.c.x, 0, z);
    sh.warp(p);
    const Mat4 m = Mat4().makeRotationY((i % 2 ? 1 : -1) * 0.22 * sh.sgn).setPosition(p.x, (lift + 0.002) / 2, p.z);
    box(sh.c.m(channel), m, {w * 1.7, lift + 0.002, 0.009 * sh.ft}, skinAt(sh.foot, t));
    i++;
  }
}

double topAt(const Shoe& sh, double theta) { return sh.leg.m("ankle", -sh.s.top - (sh.s.topFn ? sh.s.topFn(theta) : 0)); }

double shaftGap(const Shoe& sh, double theta, double t) {
  const auto& off = sh.s.shaftOff;
  const double g = off.isFn() ? off(clamp((t - sh.top) / (1 - sh.top), 0, 1), theta) : off.value();
  const double fit = sh.s.fit;
  if (g <= fit) return g;
  const double ankle = sh.leg.sOf(sh.leg.m("ankle"));
  return lerp(g, fit, smoothstep(ankle - 0.04, ankle, sh.leg.sOf(t)));
}

void throat(const Shoe& sh, Vec3& p, double theta) {
  const double th = sh.s.throat;
  if (th == 0) return;
  const double w = clamp((sh.c.d.ankleY + 0.068 - p.y) / 0.068, 0, 1.5);
  p.z += th * clamp(sh.ft, 0.7, 1.25) * w * w * near(theta, FRONT, 1.5);
}

Vec3 onShaft(const Shoe& sh, double t, double theta, double extra, Vec3* nrm) {
  Vec3 out, n;
  sh.leg.surf(t, theta, out, n);
  out.addScaledVector(n, shaftGap(sh, theta, t) + extra);
  throat(sh, out, theta);
  if (nrm) *nrm = n;
  return out;
}

void shaft(const Shoe& sh, const Str& channel, const Off& extra, const SomeLoft& o) {
  const Tube& leg = sh.leg;
  const BootSpec& s = sh.s;
  const double dense = leg.m("ankle", -0.055);
  // (what a loft is given of its gap and its edges is kept till the boot is done, for what is laid on it: hence a shoe of its own in each)
  LoftOpts usual{.from = sh.top, .to = 1, .rows = [=](double t) { return t > dense ? 64 : 26; }, .lipStart = 0.006};
  if (s.topFn) {
    usual.from = [sh](double th) { return topAt(sh, th); };
    usual.rows = round(9 + s.top * 34);
  }
  LoftOpts all = o.over(std::move(usual));
  all.offset = [sh, extra](double k, double th, double t) { return shaftGap(sh, th, t) + extra(k, th, t); };
  all.warp = [&](Vec3& p, double, double th) { throat(sh, p, th); };
  sh.c.loft(channel, leg, all);
}

void shaftBand(const Shoe& sh, const Str& channel, double h0, double h1, double base, double height, const SomeLoft& o) {
  SomeLoft all = o;
  if (!o.from) all.from = sh.leg.m("ankle", -max(h0, h1));
  if (!o.to) all.to = sh.leg.m("ankle", -min(h0, h1));
  if (!o.steps) all.steps = 5;
  if (!o.lipStart) all.lipStart = 0;
  shaft(sh, channel, [=](double k) { return base + height * sqrt(max(0, sin(PI * k))); }, all);
}

void collar(const Shoe& sh, const Str& channel, double radius, double extra, int n) {
  List<Vec3> pts;
  List<Skin> skins;
  for (int i = 0; i < n; i++) {
    const double th = (double(i) / n) * TAU;
    const double t = topAt(sh, th);
    pts.push_back(onShaft(sh, t, th, extra));
    skins.push_back(skinAt(sh.leg, t));
  }
  sweep(sh.c.m(channel), pts, radius, byIndex(std::move(skins), true), {.closed = true, .cols = 5});
}

void seam(const Shoe& sh, const Str& channel, const Path& path, double extra, double radius, int n) {
  List<Vec3> pts;
  List<Skin> skins;
  for (int i = 0; i <= n; i++) {
    const auto [t, th] = path(double(i) / n);
    pts.push_back(onUpper(sh, t, th, extra));
    skins.push_back(skinAt(sh.foot, t));
  }
  sweep(sh.c.m(channel), pts, radius, byIndex(std::move(skins)), {.cols = 3});
}

void shaftSeam(const Shoe& sh, const Str& channel, const Path& path, double extra, double radius, int n) {
  List<Vec3> pts;
  List<Skin> skins;
  for (int i = 0; i <= n; i++) {
    const auto [h, th] = path(double(i) / n);
    const double t = sh.leg.m("ankle", -h);
    pts.push_back(onShaft(sh, t, th, extra));
    skins.push_back(skinAt(sh.leg, t));
  }
  sweep(sh.c.m(channel), pts, radius, byIndex(std::move(skins)), {.cols = 3});
}

Junction junction(const Shoe& sh) {
  Vec3 a;
  double h = 0.09;
  for (; h > -0.036; h -= 0.004) {
    a = onShaft(sh, sh.leg.m("ankle", -h), FRONT, 0);
    const Vec3 b = onUpper(sh, sh.foot.tOf(a.z), 90 * DEG, 0);
    if (a.y <= b.y + 0.001) break;
  }
  return {h, a.z};
}

LaceRow footRow(const Shoe& sh, double z, double halfW, double extra) {
  const double t = sh.foot.tOf(z);
  const double r = sh.foot.ring(t).r[0] + sh.s.off;
  const double a = asin(pow(clamp(halfW / r, 0, 0.95), 1.2));
  LaceRow row;
  row.skin = skinAt(sh.foot, t);
  row.a = onUpper(sh, t, 90 * DEG - a, extra);
  row.b = onUpper(sh, t, 90 * DEG + a, extra);
  row.m = onUpper(sh, t, 90 * DEG, extra, &row.n);
  return row;
}

LaceRow legRow(const Shoe& sh, double h, double halfW, double extra) {
  const double t = sh.leg.m("ankle", -h);
  const double r = sh.leg.ring(t).r[0] + shaftGap(sh, FRONT, t);
  const double a = asin(clamp(halfW / r, 0, 0.9));
  LaceRow row;
  row.skin = skinAt(sh.leg, t);
  row.a = onShaft(sh, t, FRONT - a, extra);
  row.b = onShaft(sh, t, FRONT + a, extra);
  row.m = onShaft(sh, t, FRONT, extra);
  // the throat tilts the surface, so take the normal from the surface itself
  const double dt = 0.006 / sh.leg.length;
  const Vec3 above = onShaft(sh, max(0, t - dt), FRONT, extra);
  const Vec3 below = onShaft(sh, min(1, t + dt), FRONT, extra);
  row.n.crossVectors(X, above - below).normalize();
  return row;
}

List<LaceRow> laceRows(const Shoe& sh, double zFront, double hTop, double halfW, double pitch, double extra) {
  const Junction J = junction(sh);
  List<LaceRow> rows;
  const double z0 = J.z + 0.007;
  const double nf = zFront > z0 ? max(1, round((zFront - z0) / pitch) + 1) : 0;
  for (int i = 0; i < nf; i++) rows.push_back(footRow(sh, nf > 1 ? lerp(zFront, z0, i / (nf - 1)) : zFront, halfW, extra));
  const double h0 = J.h + 0.014;
  const double nl = hTop > h0 ? max(1, round((hTop - h0) / pitch) + 1) : 0;
  for (int i = 0; i < nl; i++) rows.push_back(legRow(sh, nl > 1 ? lerp(h0, hTop, i / (nl - 1)) : hTop, halfW, extra));
  return rows;
}

void tongue(const Shoe& sh, const Str& channel, double zFront, double hTop, double halfW, double extra, double flare) {
  const Junction J = junction(sh);
  List<Vec3> pts;
  List<Skin> skins;
  const double z0 = J.z + 0.005;
  const int nf = zFront > z0 + 0.008 ? 3 : 1;
  for (int i = 0; i < nf; i++) {
    const double t = sh.foot.tOf(nf > 1 ? lerp(zFront, z0, double(i) / (nf - 1)) : max(zFront, z0));
    pts.push_back(onUpper(sh, t, 90 * DEG, extra));
    skins.push_back(skinAt(sh.foot, t));
  }
  // close steps round the curve of the throat, longer ones up the shin
  const double h0 = J.h + 0.01;
  Doubles hs;
  for (double h = h0; h < hTop - 0.004; h += h < 0.075 ? 0.014 : 0.05) hs.push_back(h);
  hs.push_back(hTop);
  for (const double h : hs) {
    const double f = (h - h0) / max(1e-6, hTop - h0);
    const double t = sh.leg.m("ankle", -h);
    Vec3 p = onShaft(sh, t, FRONT, extra);
    // the free end stands a little away from the shin
    p.z += flare * f * f * f;
    pts.push_back(p);
    skins.push_back(skinAt(sh.leg, t));
  }
  strap(sh.c.m(channel), pts, byIndex(std::move(skins)), halfW, 0.002, X);
}

void pullLoop(const Shoe& sh, const Str& channel, double theta, double halfW, double rise, double drop) {
  const double t0 = topAt(sh, theta);
  const double dt = drop / sh.leg.length;
  Vec3 n;
  const Vec3 p0 = onShaft(sh, t0 + dt, theta, 0.0015);
  const Vec3 p1 = onShaft(sh, t0, theta, 0.003, &n);
  const Vec3 p2 = p1.clone().addScaledVector(n, -0.004).add(Vec3(0, rise, 0));
  const Vec3 p3 = onShaft(sh, t0, theta, -0.01);
  const Vec3 p4 = onShaft(sh, t0 + dt * 0.8, theta, -0.008);
  const Vec3 across = Vec3().crossVectors(Y, n).normalize();
  const List<Vec3> path{p0, p1, p1.clone().lerp(p2, 0.6).addScaledVector(n, 0.002), p2, p3.clone().lerp(p2, 0.5).addScaledVector(n, -0.002), p3, p4};
  strap(sh.c.m(channel), path, skinAt(sh.leg, t0), halfW, 0.0011, across);
}

void buckledStrap(const Shoe& sh, const Str& strapCh, const Str& buckleCh, double h, double width, double base, double at) {
  shaftBand(sh, strapCh, h - width / 2, h + width / 2, base, 0.0022, {.steps = 4});
  const double t = sh.leg.m("ankle", -h);
  Vec3 nrm;
  const Vec3 pos = onShaft(sh, t, sh.ang(at), base + 0.0036, &nrm);
  const Vec3 along = Vec3().crossVectors(Y, nrm).normalize();
  const Skin skin = skinAt(sh.leg, t);
  buckle(sh.c.m(buckleCh), pos, nrm, along, 0.009, width * 0.72, skin, 0.0014);
  // the loose end of the strap, through its keeper
  const Vec3 tip = onShaft(sh, t, sh.ang(at - 38 * DEG), base + 0.0034);
  const Vec3 mid = onShaft(sh, t, sh.ang(at - 19 * DEG), base + 0.004);
  strap(sh.c.m(strapCh), {pos, mid, tip}, skin, width * 0.42, 0.0011, Y);
}

List<Cover> bootCovers(const Ctx& c, const BootSpec& s) {
  const double from = c.t.legL.m("ankle", -s.top + 0.025);
  return {{"footL", 0, 1}, {"footR", 0, 1}, {"legL", from, 1}, {"legR", from, 1}};
}

void toeCap(const Shoe& sh, const Str& channel, double z, double extra, double rows) {
  shell(sh, channel, extra, {.from = sh.fz(z), .to = 1, .rows = rows, .lipStart = 0.003});
}

void heelCounter(const Shoe& sh, const Str& channel, double zLow, double zHigh, double extra) {
  shell(sh, channel, extra, {.from = 0, .to = [sh, zLow, zHigh](double th) { return sh.fz(lerp(zLow, zHigh, smoothstep(0.15, 0.95, sin(th)))); }, .rows = 6, .cols = 12, .lipEnd = 0.003});
}

Vec3 footEdge(const Shoe& sh, const Vec3& from, const Vec3& dir) {
  const auto inside = [&](const Vec3& p) {
    const double t = sh.foot.tOf(p.z);
    if (t <= 0 || t >= 1) return false;
    const Ring ring = sh.foot.ring(t);
    const double dx = (p.x - ring.c.x) / max(1e-6, p.x > ring.c.x ? ring.r[0] : ring.r[1]);
    const double dy = (p.y - ring.c.y) / max(1e-6, p.y > ring.c.y ? ring.r[2] : ring.r[3]);
    return pow(abs(dx), ring.e) + pow(abs(dy), ring.e) < 1;
  };
  double lo = 0;
  double hi = 0.12;
  for (int i = 0; i < 14; i++) {
    const double mid = (lo + hi) / 2;
    if (inside(from.clone().addScaledVector(dir, mid))) lo = mid;
    else hi = mid;
  }
  return from.clone().addScaledVector(dir, lo);
}

// ---- how the boots of this file are cut --------------------------------------------

const BootSpec& SNEAKERS() {
  static const BootSpec s{
    .off = 0.008,
    .top = 0.034,
    // the collar dips under the ankle bones and rises to a tab at the heel
    .topFn = [](double th) { return 0.014 * near(th, BACK, 1.1) - 0.01 * abs(cos(th)); },
    .shaftOff = [](double k) { return 0.012 + 0.003 * (1 - k); },
    .throat = 0.016,
    .sole = 0.024,
    .margin = 0.0045,
    .crisp = 0.3,
    .toe = Toe::Cap,
  };
  return s;
}

const BootSpec& ANKLE() {
  static const BootSpec s{.off = 0.008, .top = 0.1, .shaftOff = [](double k) { return SHAFT + 0.002 * (1 - k); }, .throat = 0.03, .sole = 0.009, .margin = 0.003, .heel = 0.019, .crisp = 0.28, .toe = Toe::Round};
  return s;
}

BootSpec tallSpec(const Ctx& c) {
  return {.off = 0.008, .top = c.d.legL - 0.075, .shaftOff = [](double k) { return SHAFT + 0.003 * (1 - k); }, .throat = 0.03, .sole = 0.009, .margin = 0.003, .heel = 0.021, .crisp = 0.28, .toe = Toe::Round};
}

BootSpec combatSpec(const Ctx& c) {
  return {
    .off = 0.0105,
    .top = min(0.185, c.d.legL * 0.48),
    .shaftOff = [](double k) { return SHAFT + 0.002 + 0.003 * (1 - k); },
    .throat = 0.03,
    .sole = 0.024,
    .margin = 0.0065,
    .heel = 0.007,
    .arch = 0.011,
    .lift = 0.004,
    .crisp = 0.26,
    .toe = Toe::Cap,
  };
}

BootSpec cowboySpec(const Ctx& c) {
  return {
    .off = 0.008,
    .top = min(0.23, c.d.legL * 0.56),
    // scalloped top: high at the sides, dipping front and back
    .topFn = [](double th) { return 0.045 * pow(abs(cos(th)), 1.5) - 0.02; },
    .shaftOff = [](double k) { return SHAFT + 0.012 * (1 - k) * (1 - k); },
    .throat = 0.03,
    .sole = 0.008,
    .margin = 0.002,
    .heel = 0.03,
    .crisp = 0.26,
    .toe = Toe::Point,
  };
}

const BootSpec& SANDALS() {
  static const BootSpec s{.off = 0.0025, .top = 0, .sole = 0.02, .margin = 0.004, .crisp = 0.26, .toe = Toe::Round};
  return s;
}

BootSpec plateSpec(const Ctx& c) {
  return {.off = 0.014, .top = c.d.legL - 0.05, .shaftOff = LAYER.armor - 0.006, .fit = LAYER.armor - 0.01, .throat = 0.02, .sole = 0.012, .margin = 0.002, .crisp = 0.3, .toe = Toe::Point};
}

BootSpec furSpec(const Ctx& c) {
  return {.off = 0.014, .top = min(0.17, c.d.legL * 0.42), .shaftOff = [](double k) { return SHAFT + 0.01 - 0.003 * k; }, .fit = SHAFT + 0.004, .throat = 0.022, .sole = 0.02, .margin = 0.005, .arch = 0.004, .crisp = 0.4, .toe = Toe::Cap};
}

const BootSpec& ELF() {
  static const BootSpec s{
    .off = 0.009,
    .top = 0.07,
    // zigzag cuff
    .topFn = [](double th) { return 0.03 * abs(mod((th / TAU) * 6, 1) - 0.5) * 2 - 0.012; },
    .shaftOff = [](double k) { return SHAFT + 0.016 * (1 - k) * (1 - k); },
    .fit = SHAFT,
    .throat = 0.022,
    .sole = 0.007,
    .margin = 0.0015,
    .crisp = 0.4,
    .toe = Toe::Curl,
  };
  return s;
}

namespace {

void bring() {
  registerPart({
    .id = "sneakers",
    .slot = "boots",
    .filed = filed("modern scifi"),
    .label = "Sneakers",
    .channels = {
      {"main", {.label = "Canvas", .color = "#d4d0c5"}},
      {"sole", {.label = "Sole", .color = "#e3dfd3", .kind = "rubber"}},
      {"accent", {.label = "Toe cap, heel & stripe", .color = "#7d3a33", .kind = "rubber"}},
      {"laces", {.label = "Laces", .color = "#e9e5db"}},
      {"eyelets", {.label = "Eyelets", .color = "#a4a7ab", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, auto) {
        const Shoe sh = shoe(c, side, sgn, SNEAKERS());
        const double ft = sh.ft;
        upper(sh, "main");
        sole(sh, "sole");
        shaft(sh, "main");
        collar(sh, "main", 0.0042, 0.0005);
        // vulcanised rubber: toe cap, heel patch, a stripe round the foxing and a ribbed bumper
        toeCap(sh, "accent", 0.128);
        heelCounter(sh, "accent", -0.036, -0.058);
        rimLine(sh, "accent", 0.0005, [&](double z) { return soleTop(sh, z) * 0.66; }, 0.0017);
        lugs(sh, "sole", 46, {.len = 0.0045 * ft, .depth = 0.0035, .from = 0.12, .to = 0.52, .zone = [&](double z) { return z > 0.135 * ft; }});
        // quarter panels meet the vamp in a curved seam each side
        for (const double a : {1, -1}) seam(sh, "main", [&](double f) -> V2 { return {sh.fz(lerp(0.03, 0.096, f)), (90 - a * lerp(80, 30, sqrt(f))) * DEG}; }, 0.0003, 0.0013, 7);
        const double zFront = 0.112 * ft;
        tongue(sh, "main", zFront + 0.008 * ft, SNEAKERS().top + 0.012, 0.012, 0.0008, 0.006);
        lacing(c, "laces", "eyelets", laceRows(sh, zFront, SNEAKERS().top - 0.016, 0.0155, 0.0125 * ft), {.r = 0.0019, .lift = 0.0036, .bow = 0.02});
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, SNEAKERS()); },
  });

  registerPart({
    .id = "ankle",
    .slot = "boots",
    .filed = filed("sail-modern"),
    .label = "Ankle boots",
    .channels = {
      {"main", {.label = "Leather", .color = "#4a3424", .kind = "leather"}},
      {"sole", {.label = "Sole & heel", .color = "#27201b", .kind = "leather"}},
      {"welt", {.label = "Welt", .color = "#6a543a", .kind = "leather"}},
      {"elastic", {.label = "Elastic & loops", .color = "#211e1c", .kind = "knit"}},
    },
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, auto) {
        const Shoe sh = shoe(c, side, sgn, ANKLE());
        const Tube& leg = sh.leg;
        upper(sh, "main");
        sole(sh, "sole");
        welt(sh, "welt");
        heelLines(sh, "welt", {0.3, 0.55}, 0.001);
        shaft(sh, "main");
        collar(sh, "main", 0.003, 0.0006);
        // elastic gussets either side, rounded at the bottom
        const double t0 = sh.top + 0.003 / leg.length;
        const double t1 = leg.m("ankle", -0.012);
        const double half = 0.5;
        for (const double centre : {0.0, PI}) {
          shaft(sh, "elastic", 0.0011, {.from = t0, .to = [=](double th) { return lerp(t1, t0, 0.42 * pow(abs(th - centre) / half, 2.4)); }, .rows = 7, .cols = 8, .theta = V2{centre - half, centre + half}, .lipStart = 0});
          for (const double e : {-1, 1}) shaftSeam(sh, "main", [&](double f) -> V2 { return {lerp(ANKLE().top - 0.004, 0.03, f), centre + e * (half + 0.03) * (1 - 0.35 * f * f * f)}; }, 0.0006, 0.0012, 6);
        }
        // the back seam, and the seam where the vamp meets the quarters
        ridge(c, "main", leg, sh.top + 0.006 / leg.length, leg.m("ankle", -0.03), BACK, 0.07, [&](double, double th, double t) { return shaftGap(sh, th, t); }, 0.0016, 20);
        for (const double a : {1, -1}) seam(sh, "main", [&](double f) -> V2 { return {sh.fz(lerp(0.012, 0.074, f)), (90 - a * lerp(88, 0, f * f)) * DEG}; }, 0.0003, 0.0013, 8);
        pullLoop(sh, "elastic", BACK, 0.0075, 0.02, 0.03);
        pullLoop(sh, "elastic", FRONT, 0.0075, 0.016, 0.026);
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, ANKLE()); },
  });

  registerPart({
    .id = "tall",
    .slot = "boots",
    .filed = filed("medieval-modern wasteland"),
    .label = "Tall boots",
    .tags = {"tall"},
    .channels = {
      {"main", {.label = "Leather", .color = "#3d2b1f", .kind = "leather"}},
      {"cuff", {.label = "Cuff", .color = "#59412e", .kind = "leather"}},
      {"sole", {.label = "Sole & heel", .color = "#221b17", .kind = "leather"}},
      {"welt", {.label = "Welt", .color = "#5a4630", .kind = "leather"}},
      {"strap", {.label = "Straps", .color = "#2a1e16", .kind = "leather"}},
      {"buckle", {.label = "Buckles", .color = "#8d8873", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const BootSpec s = tallSpec(c);
      c.sides([&](Side side, double sgn, auto) {
        const Shoe sh = shoe(c, side, sgn, s);
        const Tube& leg = sh.leg;
        upper(sh, "main");
        sole(sh, "sole");
        welt(sh, "welt");
        heelLines(sh, "welt", {0.3, 0.55}, 0.001);
        shaft(sh, "main");
        // turned-down cuff with a stitched edge
        shaft(sh, "cuff", [](double k) { return 0.005 + 0.006 * sin(PI * min(1, k * 1.2)); }, {.from = leg.m("ankle", -s.top - 0.005), .to = leg.m("ankle", -s.top + 0.07), .steps = 6, .lipStart = 0.007, .lipEnd = 0.009});
        // back seam, a seam across the vamp and the counter at the heel
        ridge(c, "main", leg, leg.m("ankle", -s.top + 0.07), leg.m("ankle", -0.03), BACK, 0.06, [&](double, double th, double t) { return shaftGap(sh, th, t); }, 0.0016, 22);
        heelCounter(sh, "main", 0.0, -0.04, 0.0018);
        for (const double a : {1, -1}) seam(sh, "main", [&](double f) -> V2 { return {sh.fz(lerp(0.02, 0.082, f)), (90 - a * lerp(86, 0, f * f)) * DEG}; }, 0.0003, 0.0013, 8);
        buckledStrap(sh, "strap", "buckle", 0.062, 0.017);
        buckledStrap(sh, "strap", "buckle", s.top - 0.1, 0.017);
        pullLoop(sh, "strap", BACK, 0.007, 0.012, 0.03);
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, tallSpec(c)); },
  });

  registerPart({
    .id = "combat",
    .slot = "boots",
    .filed = filed("modern scifi wasteland"),
    .label = "Combat boots",
    .tags = {"tall"},
    .channels = {
      {"main", {.label = "Leather", .color = "#27272a", .kind = "leather"}},
      {"sole", {.label = "Sole", .color = "#161617", .kind = "rubber"}},
      {"cap", {.label = "Toe cap & counter", .color = "#1d1d20", .kind = "leather"}},
      {"laces", {.label = "Laces", .color = "#4a4636"}},
      {"welt", {.label = "Welt", .color = "#8a7a4a", .kind = "leather"}},
      {"eyelets", {.label = "Eyelets", .color = "#6c6e72", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const BootSpec s = combatSpec(c);
      c.sides([&](Side side, double sgn, auto) {
        const Shoe sh = shoe(c, side, sgn, s);
        const Tube& leg = sh.leg;
        const double ft = sh.ft;
        upper(sh, "main", 19);
        sole(sh, "sole");
        lugs(sh, "sole", 20, {.len = 0.0145 * ft, .depth = 0.0055, .to = 0.5});
        treadBars(sh, "sole");
        welt(sh, "welt", 0.0027);
        shaft(sh, "main", 0, {.cols = 14});
        toeCap(sh, "cap", 0.124, 0.0022, 22);
        heelCounter(sh, "cap", 0.004, -0.04);
        // padded collar and the backstay down to the counter
        shaftBand(sh, "main", s.top - 0.03, s.top + 0.004, 0.001, 0.0055, {.steps = 4});
        ridge(c, "cap", leg, leg.m("ankle", -s.top + 0.032), leg.m("ankle", -0.02), BACK, 0.11, [&](double, double th, double t) { return shaftGap(sh, th, t); }, 0.0018, 14);
        pullLoop(sh, "cap", BACK, 0.0075, 0.018, 0.03);
        // quarters stitched over the vamp
        for (const double a : {1, -1}) seam(sh, "main", [&](double f) -> V2 { return {sh.fz(lerp(0.016, 0.086, f)), (90 - a * lerp(86, 22, f * f)) * DEG}; }, 0.0003, 0.0014, 6);
        const double zFront = 0.108 * ft;
        tongue(sh, "main", zFront + 0.008 * ft, s.top + 0.012, 0.013, 0.0008, 0.006);
        lacing(c, "laces", "eyelets", laceRows(sh, zFront, s.top - 0.014, 0.017, 0.026), {.r = 0.002, .lift = 0.0038, .bow = 0.022});
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, combatSpec(c)); },
  });

  registerPart({
    .id = "cowboy",
    .slot = "boots",
    .filed = filed("steam machine frontier | modern wasteland"),
    .label = "Cowboy boots",
    .tags = {"tall"},
    .channels = {
      {"main", {.label = "Leather", .color = "#76502f", .kind = "leather"}},
      {"sole", {.label = "Sole & heel", .color = "#30211a", .kind = "leather"}},
      {"trim", {.label = "Stitching & piping", .color = "#c2ad84"}},
      {"welt", {.label = "Welt", .color = "#4b3421", .kind = "leather"}},
    },
    .build = [](Ctx& c) {
      const BootSpec s = cowboySpec(c);
      c.sides([&](Side side, double sgn, auto) {
        const Shoe sh = shoe(c, side, sgn, s);
        upper(sh, "main");
        sole(sh, "sole");
        welt(sh, "welt", 0.0026);
        heelLines(sh, "welt", {0.3, 0.58}, 0.001);
        shaft(sh, "main");
        // piping round the scalloped top and down both side seams, with a pull strap at each
        collar(sh, "trim", 0.0022, 0.0008, 24);
        for (const double th : {0.0, PI}) {
          shaftSeam(sh, "trim", [&](double f) -> V2 { return {lerp(s.top + 0.02, 0.035, f), th}; }, 0.0006, 0.0017, 7);
          pullLoop(sh, "main", th, 0.008, 0.014, 0.034);
        }
        // rows of fancy stitching on the shaft, front and back
        for (const double centre : {FRONT, BACK}) {
          for (const double lvl : {0.46, 0.64, 0.82}) {
            const double wide = lvl < 0.5 ? 0.5 : 0.72;
            shaftSeam(sh, "trim", [&](double f) -> V2 { return {s.top * (lvl - 0.2 * (1 - 4 * (f - 0.5) * (f - 0.5))), centre + (f - 0.5) * 2 * wide}; }, 0.0005, 0.0011, 8);
          }
        }
        // the vamp: its curved top line and the stitched toe "bug"
        for (const double a : {1, -1}) seam(sh, "trim", [&](double f) -> V2 { return {sh.fz(lerp(0.004, 0.088, f)), (90 - a * lerp(84, 0, f * f)) * DEG}; }, 0.0004, 0.0011, 9);
        for (const double zr : {0.118, 0.134}) seam(sh, "trim", [&](double f) -> V2 { return {sh.fz(zr + 0.016 * sin(PI * f)), lerp(28, 152, f) * DEG}; }, 0.0004, 0.001, 8);
      });
    },
    .covers = [](Ctx& c) {
      BootSpec s = cowboySpec(c);
      s.top -= 0.03;
      return bootCovers(c, s);
    },
  });

  registerPart({
    .id = "sandals",
    .slot = "boots",
    .filed = filed("ancient medieval-modern"),
    .label = "Sandals",
    .channels = {
      {"main", {.label = "Straps", .color = "#684930", .kind = "leather"}},
      {"sole", {.label = "Footbed", .color = "#a58862", .kind = "leather"}},
      {"outsole", {.label = "Outsole", .color = "#2a2522", .kind = "rubber"}},
      {"buckle", {.label = "Buckles", .color = "#97907a", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, auto) {
        const Shoe sh = shoe(c, side, sgn, SANDALS());
        const Tube& foot = sh.foot;
        const Tube& leg = sh.leg;
        const double ft = sh.ft;
        const double H = SANDALS().sole;
        sole(sh, "outsole", {0, 0.42});
        sole(sh, "sole", {0.42, 1});
        lugs(sh, "outsole", 34, {.len = 0.007 * ft, .depth = 0.003, .from = 0, .to = 0.3});
        // stitching round the footbed
        rimLine(sh, "main", -0.0052, [&] { return H + 0.0002; }, 0.0011, 30);
        const auto floor = [&](Vec3& p) {
          if (p.y < H * 0.6) p.y = H * 0.6;
        };
        const auto flat = [](double k) { return pow(max(0, sin(PI * k)), 0.35); };
        const Skin& hb = c.rigid(sh.footBone);
        Vec3 p, n;
        // two straps over the forefoot, each with its buckle on the outer side
        for (const auto& [z0, z1] : {V2{0.118, 0.142}, V2{0.064, 0.09}}) {
          c.loft("main", foot, {.from = sh.fz(z0), .to = sh.fz(z1), .cols = 16, .steps = 3, .offset = [=](double k) { return 0.0012 + 0.0026 * flat(k); }, .warp = floor});
          foot.surf(sh.fz((z0 + z1) / 2), sh.ang(38 * DEG), p, n);
          buckle(c.m("buckle"), p.addScaledVector(n, 0.0055), n, Vec3().crossVectors(Z, n).normalize(), 0.0075, 0.0105 * ft, hb, 0.0013);
        }
        // a strap cupping the heel, a riser each side, and the ankle strap with its buckle
        const Vec3 centre(c.d.hipX * sgn, 0.058, -0.012 * ft);
        List<Vec3> cup;
        for (int i = 0; i <= 10; i++) {
          const double a = lerp(-14, 194, i / 10.0) * DEG;
          const Vec3 dir(cos(a) * sgn, 0, -sin(a));
          cup.push_back(footEdge(sh, centre, dir).addScaledVector(dir, 0.0022));
        }
        strap(c.m("main"), cup, hb, 0.0075, 0.0014, Y);
        const double tA = leg.m("ankle", -0.012);
        const Skin lb = skinAt(leg, tA);
        c.loft("main", leg, {.from = tA - 0.011 / leg.length, .to = tA + 0.011 / leg.length, .steps = 3, .offset = [=](double k) { return 0.0014 + 0.0026 * flat(k); }});
        for (const double a : {0, 180}) {
          leg.surf(tA, sh.ang(a * DEG), p, n);
          const Vec3 high = p.clone().addScaledVector(n, 0.003);
          // up the side of the foot from the footbed, then on to the ankle strap
          const Vec3 out(a != 0 ? -sgn : sgn, 0, 0);
          List<Vec3> path;
          for (const double y : {H * 0.8, 0.036, 0.054, 0.07}) path.push_back(footEdge(sh, Vec3(c.d.hipX * sgn, y, 0.002 * ft), out).addScaledVector(out, 0.0022));
          for (Vec3& q : path) if (abs(q.x - c.d.hipX * sgn) < abs(high.x - c.d.hipX * sgn) && q.y > 0.05) q.x = high.x;
          path.push_back(high);
          strap(c.m("main"), path, byIndex({hb, hb, hb, hb, lb}), 0.0075, 0.0013, Z);
        }
        leg.surf(tA, sh.ang(48 * DEG), p, n);
        buckle(c.m("buckle"), p.addScaledVector(n, 0.0056), n, Vec3().crossVectors(Y, n).normalize(), 0.008, 0.0095, lb, 0.0013);
      });
    },
  });

  registerPart({
    .id = "plate",
    .slot = "boots",
    .filed = filed("medieval renaissance europe"),
    .label = "Plate greaves",
    .tags = {"tall"},
    .channels = {
      {"main", {.label = "Plate", .color = "#8b9299", .kind = "metal"}},
      {"trim", {.label = "Trim & rivets", .color = "#84703f", .kind = "metal"}},
      {"sole", {.label = "Sole", .color = "#2a2521", .kind = "leather"}},
      {"strap", {.label = "Straps", .color = "#3a2a1e", .kind = "leather"}},
    },
    .build = [](Ctx& c) {
      const BootSpec s = plateSpec(c);
      c.sides([&](Side side, double sgn, auto) {
        const Shoe sh = shoe(c, side, sgn, s);
        const Tube& foot = sh.foot;
        const Tube& leg = sh.leg;
        // segmented sabaton: overlapping lames from the instep to the toe
        const auto lame = [](double t) { return 0.0045 * (1 - mod(t * 7, 1)) * smoothstep(0.28, 0.34, t) * (1 - smoothstep(0.9, 1, t)); };
        shell(sh, "main", 0, {.from = 0, .to = 1, .rows = 38, .offset = [=, off = s.off](double, double, double t) { return off + lame(t); }});
        sole(sh, "sole");
        // a rivet at each end of every lame
        for (int i = 2; i < 7; i++) {
          const double t = (i + 0.55) / 7;
          for (const double a : {16, 164}) {
            Vec3 nrm;
            const Vec3 pos = onUpper(sh, t, a * DEG, 0.0035, &nrm);
            stud(c.m("trim"), pos, nrm, 0.0028, skinAt(foot, t), 0.0016);
          }
        }
        shaft(sh, "main");
        // two lames over the ankle, then the greave: a ridge down the shin and rolled edges
        shaftBand(sh, "main", 0.02, 0.058, 0.001, 0.004, {.steps = 3});
        shaftBand(sh, "main", 0.05, 0.088, 0.002, 0.004, {.steps = 3});
        ridge(c, "main", leg, leg.m("ankle", -s.top + 0.03), leg.m("ankle", -0.11), FRONT, 0.1, [&](double, double th, double t) { return shaftGap(sh, th, t); }, 0.003, 22);
        shaftBand(sh, "trim", s.top - 0.02, s.top + 0.004, 0.003, 0.005, {.steps = 4});
        shaftBand(sh, "trim", 0.084, 0.102, 0.003, 0.004, {.steps = 4});
        // straps buckled round the calf, riveted to the plate at each side
        for (const double h : {s.top * 0.36, s.top * 0.72}) {
          shaft(sh, "strap", [](double k) { return 0.0012 + 0.002 * sqrt(max(0, sin(PI * k))); }, {.from = leg.m("ankle", -h - 0.009), .to = leg.m("ankle", -h + 0.009), .cols = 10, .steps = 3, .theta = V2{150 * DEG, 390 * DEG}, .lipStart = 0});
          const double t = leg.m("ankle", -h);
          const Skin sk = skinAt(leg, t);
          Vec3 nrm;
          const Vec3 pos = onShaft(sh, t, sh.ang(-28 * DEG), 0.0045, &nrm);
          buckle(c.m("trim"), pos, nrm, Vec3().crossVectors(Y, nrm).normalize(), 0.008, 0.0115, sk, 0.0014);
          for (const double a : {22, 158}) {
            const Vec3 p2 = onShaft(sh, t, sh.ang(a * DEG), 0.001, &nrm);
            stud(c.m("trim"), p2, nrm, 0.0034, sk, 0.002);
          }
        }
        // knee cop: a domed plate over the kneecap with a wing on the outer side
        const double kt = leg.m("knee");
        Vec3 kp, kn;
        leg.surf(kt, FRONT, kp, kn);
        const Skin sk = skinAt(leg, kt);
        const double r = leg.ring(kt).r[2];
        ball(c.m("main"), facing(kp.clone().addScaledVector(kn, -0.012), kn, {r * 1.0 + 0.012, r * 1.05 + 0.018, 0.036}), sk, {.rows = 8, .cols = 14});
        stud(c.m("trim"), kp.clone().addScaledVector(kn, 0.022), kn, 0.011, sk, 0.008, 3);
        Vec3 p, n;
        leg.surf(kt, sh.ang(8 * DEG), p, n);
        ball(c.m("main"), facing(p.clone().addScaledVector(n, LAYER.armor - 0.014), n, {0.034, 0.04, 0.012}), sk, {.rows = 4, .cols = 8});
        stud(c.m("trim"), p.clone().addScaledVector(n, LAYER.armor - 0.002), n, 0.0045, sk, 0.003, 3);
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, plateSpec(c)); },
  });

  registerPart({
    .id = "fur",
    .slot = "boots",
    .filed = filed("prehistoric | medieval renaissance norse steppe"),
    .label = "Fur boots",
    .tags = {"tall"},
    .channels = {
      {"main", {.label = "Suede", .color = "#94714c", .kind = "felt"}},
      {"fur", {.label = "Fur", .color = "#d6cebd", .kind = "fur"}},
      {"sole", {.label = "Sole", .color = "#3f342b", .kind = "rubber"}},
      {"laces", {.label = "Cord", .color = "#4f3d2d", .kind = "leather"}},
    },
    .build = [](Ctx& c) {
      const BootSpec s = furSpec(c);
      c.sides([&](Side side, double sgn, auto) {
        const Shoe sh = shoe(c, side, sgn, s);
        const Tube& leg = sh.leg;
        const double ft = sh.ft;
        upper(sh, "main");
        sole(sh, "sole");
        lugs(sh, "sole", 40, {.len = 0.0055 * ft, .depth = 0.003, .from = 0.08, .to = 0.55});
        rimLine(sh, "main", -s.margin * 0.5, [&](double z) { return soleTop(sh, z) + 0.0012; }, 0.0024);
        shaft(sh, "main");
        // moccasin seam round the toe, a back seam and a stitched heel
        seam(sh, "main", [&](double f) -> V2 { return {sh.fz(0.092 + 0.076 * sin(PI * f)), lerp(8, 172, f) * DEG}; }, 0.0006, 0.002, 12);
        ridge(c, "main", leg, leg.m("ankle", -s.top + 0.04), leg.m("ankle", -0.02), BACK, 0.07, [&](double, double th, double t) { return shaftGap(sh, th, t); }, 0.002, 18);
        heelCounter(sh, "main", -0.004, -0.04, 0.002);
        const double seed = sgn > 0 ? 0 : 37;
        shaft(sh, "fur", [=](double k, double th) { return (0.016 + 0.01 * noise1(th * 5 + seed + k * 3)) * sqrt(max(0, sin(PI * k))); }, {
          .from = leg.m("ankle", -s.top - 0.026),
          .to = leg.m("ankle", -s.top + 0.045),
          .cols = 22,
          .steps = 7,
          .lipStart = 0,
        });
        // a cord wound twice round the ankle, tied at the front with two pom-poms
        const Skin& lb = c.rigid(sh.legBone);
        for (const double h : {0.058, 0.07}) {
          List<Vec3> pts;
          List<Skin> skins;
          for (int i = 0; i < 14; i++) {
            const double th = (i / 14.0) * TAU;
            const double t = leg.m("ankle", -h - 0.004 * sin(th * 2 + h * 90));
            pts.push_back(onShaft(sh, t, th, 0.0012));
            skins.push_back(skinAt(leg, t));
          }
          sweep(c.m("laces"), pts, 0.0022, byIndex(std::move(skins), true), {.closed = true, .cols = 4});
        }
        const Vec3 knot = onShaft(sh, leg.m("ankle", -0.064), FRONT, 0.003);
        ball(c.m("laces"), facing(knot, Z, {0.0055, 0.0075, 0.004}), lb, {.rows = 3, .cols = 6});
        for (const auto& [dx, dy] : {V2{0.014, 0.032}, V2{-0.011, 0.05}}) {
          const Vec3 end = knot + Vec3(dx * sgn, -dy, 0.012);
          sweep(c.m("laces"), {knot, knot.clone().lerp(end, 0.5).add(Vec3(0, 0.004, 0.008)), end}, 0.0018, lb, {.cols = 4});
          ball(c.m("fur"), facing(end, Z, 0.0125), lb, {.rows = 5, .cols = 8});
        }
      });
    },
    .covers = [](Ctx& c) { return bootCovers(c, furSpec(c)); },
  });

  registerPart({
    .id = "elf",
    .slot = "boots",
    .filed = filed("medieval renaissance fantasy"),
    .label = "Elf shoes",
    .tags = {"tall"},
    .channels = {
      {"main", {.label = "Felt", .color = "#4c6647", .kind = "felt"}},
      {"sole", {.label = "Sole", .color = "#40311f", .kind = "leather"}},
      {"bell", {.label = "Bell", .color = "#ad9550", .kind = "metal"}},
      {"trim", {.label = "Stitching", .color = "#b9ac8a"}},
    },
    .build = [](Ctx& c) {
      c.sides([&](Side side, double sgn, auto) {
        const Shoe sh = shoe(c, side, sgn, ELF());
        upper(sh, "main", 30);
        sole(sh, "sole");
        shaft(sh, "main");
        // blanket-stitched cuff, the centre seam along the toe and a stitched sole
        collar(sh, "trim", 0.0017, 0.0006, 36);
        seam(sh, "trim", [&](double f) -> V2 { return {lerp(sh.fz(0.07), 0.985, f), 90 * DEG}; }, 0.0005, 0.0013, 14);
        rimLine(sh, "trim", -ELF().margin, [&](double z) { return soleTop(sh, z) + 0.0012; }, 0.0013, 34);
        // a bell on the tip of the curl, hung on a loop
        Vec3 tip = sh.foot.ring(0.99).c;
        tip.y = max(tip.y, ELF().sole * 0.6);
        sh.warp(tip);
        const Skin& tb = c.rigid(sideBone(side, "Toes"));
        const Vec3 bell = tip + Vec3(0, 0.003, -0.006);
        ball(c.m("bell"), facing(bell, Z, 0.0115), tb, {.rows = 6, .cols = 9});
        sweep(c.m("bell"), {bell + Vec3(-0.008, -0.004, 0), bell + Vec3(0, -0.0118, 0), bell + Vec3(0.008, -0.004, 0)}, 0.0012, tb, {.cols = 4, .caps = true});
        stud(c.m("bell"), bell + Vec3(0, 0.0115, 0), Y, 0.003, tb, 0.003, 3);
      });
    },
    .covers = [](Ctx& c) {
      BootSpec s = ELF();
      s.top -= 0.02;
      return bootCovers(c, s);
    },
  });
}

}  // namespace

}  // namespace fx::parts

namespace fx { void bring_parts_boots() { parts::bring(); } }
