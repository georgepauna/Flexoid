#include "back.h"

#include "../body/shoulder.h"
#include "../carry.h"
#include "../core/math.h"
#include "../core/prims.h"
#include "capes.h"
#include "pockets.h"
#include "worlds.h"

namespace fx::parts {

double back::stand(Ctx& c) { return backLine(c)(c.d.chestY + 0.06) + topGap(c) + (c.has("cape") ? 0.052 : 0.005); }

double backScale(Ctx& c) { return clamp(c.t.torso.pos(c.t.torso.m("chest"), 0).x / 0.176, 0.85, 1.3); }

Pt onTorso(Ctx& c, double theta, double y, double off) {
  const Tube& torso = c.t.torso;
  const auto& over = c.memo("onTorso", [&] { return shoulderPoint(c); });
  const double t = torso.tOf(y), gap = off + topEase(c)(theta, t);
  Vec3 p, n;
  torso.surf(t, theta, p, n);
  const double out = gap + 0.004 * smoothstep(c.d.shX - 0.06, c.d.shX, abs(p.x));
  p = over(theta, t, out);
  n = over(theta, t, out + 0.01);
  return {p, n.sub(p).normalize()};
}

namespace {

template <class V> List<V> smoothed(const List<V>& keys, int per) {
  List<V> out;
  const int n = static_cast<int>(keys.size());
  for (int i = 0; i < n - 1; i++) {
    const V& a = keys[std::max(0, i - 1)];
    const V& b = keys[i];
    const V& c = keys[i + 1];
    const V& d = keys[std::min(n - 1, i + 2)];
    for (int j = 0; j < per; j++) {
      const double u = double(j) / per;
      V at;
      for (size_t k = 0; k < at.size(); k++) at[k] = 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u);
      out.push_back(at);
    }
  }
  out.push_back(keys[n - 1]);
  return out;
}

}  // namespace

List<V2> back::smooth(const List<V2>& keys, int per) { return smoothed(keys, per); }
List<V3> back::smooth(const List<V3>& keys, int per) { return smoothed(keys, per); }

void ribbon(Sink& sink, const List<Pt>& pts, const Of<double(double f)>& halfW, const Of<double(double f)>& thick, const SkinAt& skinAt, bool closed) {
  const int n = static_cast<int>(pts.size());
  const int rows = closed ? n : n - 1;
  // which way is out of the strap at the point drawn last
  Vec3 way;
  sheet(sink, rows, 6, [&](double u, double v, Vec3& out) {
    const int r = static_cast<int>(round(v * rows));
    const int i = closed ? r % n : r;
    const Pt& a = closed ? pts[(i - 1 + n) % n] : pts[std::max(0, i - 1)];
    const Pt& b = closed ? pts[(i + 1) % n] : pts[std::min(n - 1, i + 1)];
    const Vec3 along = (b.p - a.p).normalize();
    const Vec3 side = Vec3().crossVectors(along, pts[i].n).normalize();
    const double ang = u * TAU;
    const double f = double(r) / rows;
    out = pts[i].p;
    out.addScaledVector(side, cos(ang) * halfW(f)).addScaledVector(pts[i].n, (sin(ang) * 0.5 + 0.5) * thick(f));
    way = side;
    way.multiplyScalar(cos(ang)).addScaledVector(pts[i].n, sin(ang) * 2.5);
  }, skinAt, [&](const Vec3&) { return way; }, true);
}

void back::buckle(Sink& sink, const Pt& at, const Vec3& along, double w, double h, const Skin& skin) {
  const Vec3 side = Vec3().crossVectors(along, at.n).normalize();
  const Vec3 tan = Vec3().crossVectors(at.n, side).normalize();
  const Mat4 m = Mat4().makeBasis(side, tan, at.n).setPosition(at.p.clone().addScaledVector(at.n, 0.0055));
  const auto P = [&](double x, double y, double z = 0) -> Vec3 { return Vec3(x, y, z).applyMatrix4(m); };
  sweep(sink, {P(-w, -h), P(w, -h), P(w, h), P(-w, h)}, 0.0026, skin, {.closed = true, .cols = 5});
  sweep(sink, {P(-w, 0), P(w, 0)}, 0.002, skin, {.cols = 5});
  sweep(sink, {P(0, 0, 0.001), P(0, h * 1.05, 0.0025)}, 0.0016, skin, {.cols = 4, .caps = true});
}

Fn<Skin(const Vec3& p)> torsoSkin(Ctx& c) {
  return [&c](const Vec3& p) {
    Skin s{};
    return c.shoulders().trunk(p, s);
  };
}

Fn<Pt(double th)> baldric(Ctx& c, const Str& channel, const Str& metal, double halfW) {
  const auto& d = c.d;
  const double gap = topGap(c) + (c.has("cape") ? 0.016 : 0.003);
  const double th0 = 172 * DEG;
  const double yHi = d.shoulderY + 0.046;
  const double yLo = d.spineY + 0.035;
  const double yc = (yHi + yLo) / 2;
  const double A = (yHi - yLo) / 2;
  const auto at = [&c, yc, A, th0, gap](double th) { return onTorso(c, th, yc + A * cos(th - th0), gap); };
  const int N = c.n(44);
  List<Pt> pts;
  for (int i = 0; i < N; i++) pts.push_back(at(th0 + (double(i) / N) * TAU));
  ribbon(c.m(channel), pts, halfW, 0.0038, torsoSkin(c), true);
  // buckle on the chest, and the loose end of the strap tucked past it
  const Pt b = at(FRONT + 20 * DEG);
  const Vec3 along = (at(FRONT + 16 * DEG).p - at(FRONT + 24 * DEG).p).normalize();
  back::buckle(c.m(metal), b, along, halfW + 0.004, 0.011, c.rigid(Chest));
  const Pt keeper = at(FRONT + 2 * DEG);
  const Vec3 side = Vec3().crossVectors(along, keeper.n).normalize();
  sweep(c.m(channel), {keeper.p.clone().addScaledVector(side, halfW + 0.001), keeper.p.clone().addScaledVector(keeper.n, 0.005), keeper.p.clone().addScaledVector(side, -halfW - 0.001)}, 0.0028, c.rigid(Chest), {.cols = 5});
  return at;
}

/** How far up the back scabbard is closed, in its own frame (its tip is at -0.49, its mouth at 0.28): the rim of the cup the point sits in. */
static const double BACK_CUP = -0.14;

Mat4 slung(Ctx& c, double depth, double lift, double angle, double x) { return xf({x, c.d.chestY + lift, -(back::stand(c) + depth)}, {0, 0, angle}); }

void wing(Ctx& c, double sgn, double z0, double k) {
  const Skin& chest = c.rigid(Chest);
  const double sY = c.d.shoulderY;
  // leading edge: out of the shoulder blade, up to the wrist, down along the primaries
  const List<V3> edge = back::smooth(List<V3>{
    {0.045, sY - 0.08, -z0},
    {0.15 * k, sY + 0.1, -z0 - 0.055},
    {0.31 * k, sY + 0.2, -z0 - 0.1},
    {0.44 * k, sY + 0.1, -z0 - 0.115},
    {0.51 * k, sY - 0.14, -z0 - 0.105},
    {0.53 * k, sY - 0.4, -z0 - 0.085},
  }, 6);
  const int E = static_cast<int>(edge.size()) - 1;
  const auto lead = [&](double u) {
    const double f = clamp(u, 0, 1) * E;
    const int i = std::min(E - 1, static_cast<int>(floor(f)));
    const V3& a = edge[i];
    const V3& b = edge[i + 1];
    return Vec3(sgn * lerp(a[0], b[0], f - i), lerp(a[1], b[1], f - i), lerp(a[2], b[2], f - i));
  };
  // feathers hang down and fan a little outwards; the longest grow from the wrist
  const auto dirX = [](double u) { return lerp(-0.08, 0.3, smoothstep(0, 0.55, u)) - 0.16 * smoothstep(0.6, 1, u); };
  const auto length = [](double u) { return lerp(0.4, 0.74, smoothstep(0, 0.45, u)) * (1 - 0.55 * pow(smoothstep(0.55, 1, u), 1.5)); };
  const auto layer = [&](const char* channel, int feathers, double share, double lift, int rows, int per, bool outer, double u0 = 0, double u1 = 1) {
    sheet(c.m(channel), rows, feathers * per, [&](double uu, double v, Vec3& out) {
      const double u = lerp(u0, u1, uu);
      const double s = mod(uu * feathers, 1);
      const double q = 2 * (uu * feathers >= feathers ? 1 : s) - 1;
      const double arch = sqrt(max(0, 1 - q * q));
      out = lead(u);
      const double len = length(u) * share * (1 - 0.16 * (1 - arch) * v * v);
      const double dx = dirX(u);
      out.x += sgn * dx * len * v;
      out.y -= len * v * sqrt(max(0.2, 1 - dx * dx));
      // the wing is cupped, and every feather is a shallow barrel of its own
      out.z += -lift - 0.03 * sin(PI * v) * share - (outer ? 0.007 * arch * (0.3 + 0.7 * v) : -0.004);
      out.z += 0.05 * v * v * smoothstep(0.5, 1, u);
    }, [&] { return chest; }, Vec3(0, 0.15, outer ? -1 : 1));
  };
  layer("tips", 12, 1, 0, 5, 4, true);
  layer("main", 9, 0.56, 0.01, 3, 4, true, 0, 0.93);
  layer("main", 7, 0.3, 0.019, 2, 4, true, 0, 0.86);
  layer("tips", 12, 1, 0, 4, 2, false);
  // the arm of the wing along the leading edge
  List<Vec3> arm;
  for (int i = 0; i <= 12; i++) arm.push_back(lead(i / 12.0) + Vec3(0, 0.004, -0.004));
  sweep(c.m("main"), arm, [](double f) { return lerp(0.02, 0.008, f); }, chest, {.cols = 7, .caps = true});
}

namespace {

using back::stand, back::smooth, back::buckle;

void bring() {
  registerPart({
    .id = "backpack",
    .slot = "back",
    .filed = filed("modern scifi wasteland"),
    .label = "Backpack",
    .keeps = {{"packL", ITEM}, {"packR", ITEM}},
    .channels = {
      {"main", {.label = "Canvas", .color = "#5b6b4a"}},
      {"pocket", {.label = "Pockets", .color = "#4c5a3e"}},
      {"strap", {.label = "Straps", .color = "#2e2f2b"}},
      {"trim", {.label = "Zips & buckles", .color = "#9aa0a6", .kind = "metal"}},
      {"roll", {.label = "Bedroll", .color = "#a8815a", .kind = "felt"}},
    },
    .build = [](Ctx& c) {
      const auto& d = c.d;
      const Skin& chest = c.rigid(Chest);
      const double k = backScale(c);
      const double hw = 0.132 * k;
      const double hh = 0.19;
      const double hd = 0.068;
      const double z0 = stand(c);
      const Vec3 C(0, d.chestY + 0.02, -(z0 + hd * 0.42));
      // a rounded box: flat against the back, fuller towards the bottom
      const auto shape = [](Vec3& p) {
        p.set(spow(p.x, 0.5), spow(p.y, 0.55), spow(p.z, 0.6));
        p.x *= 1 - 0.1 * max(0, p.y);
        if (p.z > 0) p.z *= 0.4;
        else p.z *= 1 + 0.18 * max(0, -p.y) - 0.12 * max(0, p.y);
      };
      const Mat4 M = xf({C.x, C.y, C.z}, {0, 0, 0}, {hw, hh, hd});
      ball(c.m("main"), M, chest, {.rows = 12, .cols = 22, .warp = shape});
      const auto on = [&](double x, double y, double z, double lift) -> Vec3 {
        Vec3 p = Vec3(x, y, z).normalize();
        shape(p);
        p.applyMatrix4(M);
        const Vec3 n = (p - C).normalize();
        return p.addScaledVector(n, lift);
      };
      // main zip: an arch over the top, with its pull
      List<Vec3> zip;
      for (int i = 0; i <= 18; i++) {
        const double a = lerp(-118, 118, i / 18.0) * DEG;
        zip.push_back(on(sin(a), cos(a) * 0.9, -0.42, 0.0015));
      }
      sweep(c.m("trim"), zip, 0.0035, chest, {.cols = 5});
      box(c.m("trim"), xf(zip[0].toArray(), {0, 0, 0.2}), {0.006, 0.02, 0.004}, chest);
      // front pocket with its own zip
      const Vec3 PC(C.x, C.y - hh * 0.36, C.z - hd * 0.92);
      const auto pocket = [](Vec3& p) {
        p.set(spow(p.x, 0.5), spow(p.y, 0.55), spow(p.z, 0.7));
        if (p.z > 0) p.z *= 0.3;
      };
      const Mat4 PM = xf({PC.x, PC.y, PC.z}, {0, 0, 0}, {hw * 0.76, hh * 0.46, 0.036});
      ball(c.m("pocket"), PM, chest, {.rows = 8, .cols = 16, .warp = pocket});
      List<Vec3> pz;
      for (int i = 0; i <= 10; i++) {
        Vec3 p = Vec3(lerp(-0.82, 0.82, i / 10.0), 0.62, -0.75).normalize();
        pocket(p);
        pz.push_back(p.applyMatrix4(PM).add(Vec3(0, 0, -0.0015)));
      }
      sweep(c.m("trim"), pz, 0.003, chest, {.cols = 5});
      box(c.m("trim"), xf(pz[10].toArray()), {0.005, 0.018, 0.004}, chest);
      // bottle pockets on the sides
      for (const double sgn : {1, -1}) {
        // a hand comes to one from above and in front, past the ribs
        keepAt(c, {"packL", "packR"}, Chest, {Vec3(C.x + sgn * hw * 0.93, C.y - hh * 0.5 + 0.07, C.z - hd * 0.25), Vec3(sgn, 0, 0)}, {.deep = -0.01, .tilt = 10, .lean = V2{0.2, -0.8}});
        ball(c.m("pocket"), xf({C.x + sgn * hw * 0.93, C.y - hh * 0.5, C.z - hd * 0.25}, {0, 0, 0}, {0.03, 0.075, 0.05}), chest, {.rows = 6, .cols = 10, .warp = [](Vec3& p) { p.y = spow(p.y, 0.6); }});
      }
      // grab handle
      const double top = C.y + hh * 0.985;
      const double hz = C.z + hd * 0.1;
      List<Vec3> handle;
      for (const V3& q : smooth(List<V3>{{-0.036, top - 0.01, hz}, {-0.03, top + 0.026, hz - 0.004}, {0, top + 0.036, hz - 0.006}, {0.03, top + 0.026, hz - 0.004}, {0.036, top - 0.01, hz}}, 3)) handle.push_back(Vec3(q));
      sweep(c.m("strap"), handle, Girth(0.009, 0.0045), chest, {.cols = 6, .up = Vec3(0, 0, 1)});
      // a bedroll strapped across the top
      const double rr = 0.043;
      const Vec3 RC(C.x, top + rr * 0.72, C.z - hd * 0.3);
      ball(c.m("roll"), xf({RC.x, RC.y, RC.z}, {0, 0, 90 * DEG}, {rr, hw * 1.12, rr}), chest, {
        .rows = 10,
        .cols = 14,
        .warp = [](Vec3& p) {
          // a rolled blanket: a drum with flat, slightly dished ends
          const double r = either(hyp(p.x, p.z), 1e-6);
          const double e = min(1, r / 0.5);
          p.x *= e / r;
          p.z *= e / r;
          p.y = sign(p.y) * min(1, abs(p.y) * 1.6) * (1 - 0.06 * (1 - e));
        },
      });
      for (const double sgn : {1, -1}) {
        List<Vec3> ring;
        for (int i = 0; i < 12; i++) {
          const double a = (i / 12.0) * TAU;
          ring.push_back(Vec3(RC.x + sgn * hw * 0.52, RC.y + cos(a) * (rr + 0.002), RC.z + sin(a) * (rr + 0.002)));
        }
        sweep(c.m("strap"), ring, Girth(0.0025, 0.008), chest, {.closed = true, .cols = 6, .up = Vec3(sgn, 0, 0)});
        box(c.m("trim"), xf({RC.x + sgn * hw * 0.52, RC.y + 0.01, RC.z - rr - 0.003}, {0.2, 0, 0}), {0.022, 0.018, 0.005}, chest);
        // the spiral of the roll, seen end on
        List<Vec3> sp;
        for (int i = 0; i <= 14; i++) {
          const double a = (i / 14.0) * TAU * 1.6;
          const double r = rr * (0.2 + 0.62 * (i / 14.0));
          sp.push_back(Vec3(RC.x + sgn * (hw * 1.12 * 0.985 + 0.001), RC.y + cos(a) * r, RC.z + sin(a) * r));
        }
        sweep(c.m("strap"), sp, 0.0022, chest, {.cols = 4, .caps = true});
      }
      // compression straps across the lower pocket, each with a buckle
      for (const double sgn : {1, -1}) {
        List<Pt> pts;
        for (int i = 0; i <= 8; i++) {
          Vec3 p = Vec3(sgn * 0.42, lerp(0.75, -0.95, i / 8.0), -1).normalize();
          pocket(p);
          pts.push_back({p.applyMatrix4(PM), Vec3(0, i == 0 ? 0.6 : i == 8 ? -0.6 : 0, -1).normalize()});
        }
        const Pt first{pts[0].p + Vec3(0, 0.05, 0.018), Vec3(0, 0.3, -1).normalize()};
        pts.insert(pts.begin(), first);
        ribbon(c.m("strap"), pts, 0.009, 0.003, chest);
        buckle(c.m("trim"), pts[3], Vec3(0, 1, 0), 0.012, 0.009, chest);
      }

      // shoulder straps: padded over the shoulder, webbing back under the arm
      const double gap = topGap(c) + (c.has("cape") ? 0.02 : 0.003);
      const double sY = d.shoulderY;
      const List<V2> path = smooth(List<V2>{{-66, -0.06}, {-55, -0.004}, {-24, 0.046}, {22, 0.05}, {52, 0.0}, {64, -0.08}, {61, -0.16}, {42, -0.235}, {10, -0.29}, {-28, -0.33}, {-54, -0.345}}, 3);
      const auto skin = torsoSkin(c);
      for (const double sgn : {1, -1}) {
        List<Pt> pts;
        for (const auto& [th, dy] : path) pts.push_back(onTorso(c, sgn > 0 ? th * DEG : PI - th * DEG, sY + dy, gap));
        // both ends leave the body for the pack
        pts.front().p.z = min(pts.front().p.z, -z0 + 0.004);
        pts.back().p.z = min(pts.back().p.z, -z0 + 0.004);
        const auto pad = [](double f) { return 1 - smoothstep(0.5, 0.58, f); };
        ribbon(c.m("strap"), pts, [&](double f) { return lerp(0.0105, 0.021, pad(f)); }, [&](double f) { return lerp(0.0035, 0.009, pad(f) * smoothstep(0, 0.08, f)); }, skin);
        const int i = static_cast<int>(round(double(pts.size()) * 0.6));
        buckle(c.m("trim"), pts[i], (pts[i + 1].p - pts[i - 1].p).normalize(), 0.014, 0.009, c.rigid(Chest));
      }
      // sternum strap
      List<Pt> st;
      for (int i = 0; i <= 8; i++) st.push_back(onTorso(c, lerp(63, 117, i / 8.0) * DEG, sY - 0.105, gap + 0.008));
      ribbon(c.m("strap"), st, 0.0075, 0.003, c.rigid(Chest));
      box(c.m("trim"), Mat4().makeBasis(Vec3(1, 0, 0), Vec3(0, 1, 0), st[4].n).setPosition(st[4].p.clone().addScaledVector(st[4].n, 0.003)), {0.026, 0.02, 0.007}, c.rigid(Chest));
    },
  });

  registerPart({
    .id = "quiver",
    .slot = "back",
    .filed = filed("prehistoric ancient medieval renaissance"),
    .label = "Quiver",
    .channels = {
      {"main", {.label = "Leather", .color = "#6b4426", .kind = "leather"}},
      {"trim", {.label = "Bands", .color = "#4a2d18", .kind = "leather"}},
      {"strap", {.label = "Strap", .color = "#3d2716", .kind = "leather"}},
      {"buckle", {.label = "Buckle", .color = "#b08d57", .kind = "metal"}},
      {"shaft", {.label = "Shafts", .color = "#c9a875"}},
      {"fletching", {.label = "Fletching", .color = "#e8e2d2"}},
    },
    .build = [](Ctx& c) {
      const Skin& chest = c.rigid(Chest);
      baldric(c, "strap", "buckle");
      const Mat4 M = slung(c, 0.044, 0.05, 38 * DEG, 0.01).multiply(xf({0, 0, 0}, {0.06, 0, 0}));
      const Mat4 flat = M.clone().multiply(xf({0, 0, 0}, {0, 0, 0}, {1, 1, 0.82}));
      const auto r = [](double y) { return lerp(0.036, 0.047, (y + 0.26) / 0.5); };
      // body with a rolled mouth; the profile turns back down inside so it reads as hollow
      lathe(c.m("main"), {{0, -0.262}, {0.026, -0.262}, {0.034, -0.254}, {r(-0.2), -0.2}, {r(0), 0}, {r(0.2), 0.2}, {0.05, 0.228}, {0.052, 0.24}, {0.049, 0.25}, {0.043, 0.25}, {0.041, 0.2}, {0.039, 0.1}}, flat, chest, {.cols = 16});
      // stitched bands and a toe cap
      for (const double y : {0.15, -0.1}) lathe(c.m("trim"), {{r(y) + 0.0005, y - 0.017}, {r(y) + 0.0035, y - 0.012}, {r(y) + 0.0035, y + 0.012}, {r(y) + 0.0005, y + 0.017}}, flat, chest, {.cols = 16});
      lathe(c.m("trim"), {{0, -0.268}, {0.028, -0.267}, {0.037, -0.256}, {0.039, -0.225}, {0.037, -0.218}}, flat, chest, {.cols = 16});
      // seam down the outside
      List<Vec3> seam;
      for (const double y : {-0.21, -0.1, 0.02, 0.13}) seam.push_back(Vec3(0, y, -(r(y) * 0.82 + 0.001)).applyMatrix4(M));
      sweep(c.m("trim"), seam, 0.0028, chest, {.cols = 4});
      // arrows: shaft, nock and three vanes each
      int i = 0;
      for (const auto& [x, z, up] : List<V3>{{0.012, 0.012, 0.05}, {-0.016, 0.006, 0.02}, {0.002, -0.016, 0.065}, {0.02, -0.01, 0.0}, {-0.008, 0.02, 0.085}, {-0.022, -0.014, 0.04}}) {
        const Mat4 A = M.clone().multiply(xf({x, 0, z}, {z * 2.2, 0, -x * 2.2}));
        const double topY = 0.4 + up;
        cyl(c.m("shaft"), A.clone().multiply(xf({0, topY - 0.19, 0})), 0.0034, 0.0034, 0.38, chest, 6);
        cyl(c.m("fletching"), A.clone().multiply(xf({0, topY + 0.006, 0})), 0.0042, 0.0042, 0.014, chest, 6);
        for (int v = 0; v < 3; v++) {
          // each vane: a swept-back blade standing off the shaft, and its other side
          const Mat4 V = A.clone().multiply(xf({0, topY - 0.05, 0}, {0, (v / 3.0) * TAU + i * 0.7, 0}));
          for (const double side : {1, -1})
            sheet(c.m("fletching"), 3, 1, [&](double u, double w, Vec3& out) {
              const double h = 0.014 * sin(PI * pow(w, 0.7)) * (0.35 + 0.65 * w) * 1.25;
              out.set(0.0034 + u * h, lerp(0.04, -0.04, w), 0).applyMatrix4(V);
            }, [&] { return chest; }, Vec3(0, 0, side).transformDirection(V));
        }
        i++;
      }
    },
  });

  registerPart({
    .id = "wings",
    .slot = "back",
    .filed = filed("medieval-machine fantasy"),
    .label = "Wings",
    .channels = {{"main", {.label = "Coverts", .color = "#f3efe6"}}, {"tips", {.label = "Flight feathers", .color = "#d9d2c3"}}},
    .build = [](Ctx& c) {
      const double z0 = stand(c) - 0.01;
      const double k = backScale(c);
      wing(c, 1, z0, k);
      wing(c, -1, z0, k);
    },
  });

  registerPart({
    .id = "sword",
    .slot = "back",
    .filed = filed("ancient medieval renaissance wasteland"),
    .label = "Sheathed sword",
    .keeps = {{"backR", "sword"}},
    .channels = {
      {"main", {.label = "Scabbard", .color = "#3a2a20", .kind = "leather"}},
      {"trim", {.label = "Fittings", .color = "#b9bdc4", .kind = "metal"}},
      {"grip", {.label = "Grip", .color = "#2b1c14", .kind = "leather"}},
      {"strap", {.label = "Strap", .color = "#3d2716", .kind = "leather"}},
    },
    .build = [](Ctx& c) {
      // the scabbard and its sword are on a bone of their own, which a draw tips over the shoulder; the baldric stays on the body
      const Skin& chest = c.rigid(BackGear);
      baldric(c, "strap", "trim");
      const Mat4 M = slung(c, 0.02, 0.05, 36 * DEG, 0.01);
      const Mat4 blade = M.clone().multiply(xf({0, 0, 0}, {0, 0, 0}, {1, 1, 0.38}));
      // No arm is long enough to pull a blade this long all the way out behind the shoulder. So only the lower part is a
      // closed scabbard, a cup for the point; above its rim the face away from the back is open, a tray the blade lies in,
      // slides up along and is lifted out of.
      const double cup = BACK_CUP;
      const V2 face{-35 * DEG, 215 * DEG};
      // the cup is as wide where the blade is widest as at its rim, and its tip is one ring: thinned for a game build its wall is a straight line from rim to tip, which must not cut the blade's edge
      lathe(c.m("main"), {{0, -0.47}, {0.019, -0.44}, {0.0262, -0.3}, {0.027, cup}, {0.0248, cup}, {0, cup - 0.006}}, blade, chest, {.cols = 12});
      lathe(c.m("main"), {{0.027, cup}, {0.029, 0.275}, {0.0265, 0.275}, {0.0248, cup}}, blade, chest, {.cols = 10, .arc = face});
      // the tray's two edges, rolled
      for (const double a : face) {
        const auto at = [&](double y, double r) -> Vec3 { return Vec3(cos(a) * r, y, sin(a) * r).applyMatrix4(blade); };
        sweep(c.m("main"), {at(cup, 0.026), at(0.275, 0.0278)}, 0.0026, chest, {.cols = 4, .caps = true});
      }
      const auto middle = [&](double y, double z = 0) -> Vec3 { return Vec3(0, y, z).applyMatrix4(M); };
      sweep(c.m("main"), {middle(-0.4, -0.0105), middle(-0.3, -0.0105), middle(cup - 0.04, -0.0105)}, 0.002, chest, {.cols = 4});
      // fittings: a band round the cup's rim, and two that clasp the tray from behind (the throat and the one below it), open where the blade leaves; the tip (chape)
      lathe(c.m("trim"), {{0.0266, cup - 0.036}, {0.0292, cup - 0.033}, {0.0292, cup - 0.004}, {0.0276, cup}}, blade, chest, {.cols = 12});
      lathe(c.m("trim"), {{0.03, 0.2}, {0.0325, 0.204}, {0.0325, 0.276}, {0.031, 0.282}, {0.0285, 0.282}, {0.027, 0.277}, {0.0265, 0.24}}, blade, chest, {.cols = 10, .arc = face});
      lathe(c.m("trim"), {{0, -0.492}, {0.006, -0.49}, {0.008, -0.482}, {0.0125, -0.474}, {0.0215, -0.44}, {0.0255, -0.37}, {0.0235, -0.366}}, blade, chest, {.cols = 12});
      lathe(c.m("trim"), {{0.0285, 0.04}, {0.0305, 0.043}, {0.0305, 0.067}, {0.0285, 0.07}}, blade, chest, {.cols = 10, .arc = face});
      // the baldric's hanger rings
      for (const double y : {0.24, 0.055}) {
        List<Vec3> ring;
        for (int i = 0; i < 8; i++) ring.push_back(Vec3(0.034 + 0.008 * cos((i / 8.0) * TAU), y + 0.008 * sin((i / 8.0) * TAU), 0).applyMatrix4(M));
        sweep(c.m("trim"), ring, 0.0022, chest, {.closed = true, .cols = 4});
      }
      // the sword is the thing kept here, its hilt over the right shoulder for the right hand
      const auto dir = [&](double x, double y) -> Vec3 { return Vec3(x, y, 0).transformDirection(M); };
      // free once the point is over the cup's rim: from there it is lifted out of the tray
      c.keep("backR", {.bone = BackGear, .at = middle(0.3625), .y = dir(0, -1), .z = dir(-1, 0), .pull = V3{0, -(cup + 0.445 + 0.015), 0}}, [&] {
        // crossguard: a bar that swells at the centre and droops at the tips
        List<Vec3> guard;
        for (int i = 0; i <= 10; i++) {
          const double x = lerp(-0.105, 0.105, i / 10.0);
          guard.push_back(Vec3(x, 0.297 - 0.02 * pow(abs(x) / 0.105, 2.2), 0).applyMatrix4(M));
        }
        sweep(c.m("trim"), guard, [](double f) {
          const double swell = exp(-pow((f - 0.5) * 9, 2));
          return Girth(0.0075 + 0.004 * swell, 0.0065 + 0.004 * swell);
        }, chest, {.cols = 7, .caps = true});
        for (const double sx : {-1, 1}) ball(c.m("trim"), M.clone().multiply(xf({sx * 0.107, 0.277, 0}, {0, 0, 0}, {0.0105, 0.0105, 0.0095})), chest, {.rows = 5, .cols = 8});
        // grip bound in cord, and a wheel pommel
        List<V2> wrap{{0.011, 0.305}};
        for (int i = 0; i <= 14; i++) {
          const double y = lerp(0.31, 0.415, i / 14.0);
          const double swell = 0.0128 + 0.0022 * sin((PI * i) / 14);
          wrap.push_back({swell + (i % 2 ? 0.0011 : 0), y});
        }
        wrap.push_back({0.0105, 0.42});
        lathe(c.m("grip"), wrap, M.clone().multiply(xf({0, 0, 0}, {0, 0, 0}, {1, 1, 0.8})), chest, {.cols = 10});
        lathe(c.m("trim"), {{0.012, 0.416}, {0.0135, 0.419}, {0.0135, 0.424}, {0.011, 0.427}}, M, chest, {.cols = 10});
        lathe(c.m("trim"), {{0, -0.011}, {0.008, -0.011}, {0.0105, -0.007}, {0.019, -0.007}, {0.023, -0.004}, {0.023, 0.004}, {0.019, 0.007}, {0.0105, 0.007}, {0.008, 0.011}, {0, 0.011}}, M.clone().multiply(xf({0, 0.448, 0}, {90 * DEG, 0, 0})), chest, {.cols = 14});
        ball(c.m("trim"), M.clone().multiply(xf({0, 0.474, 0}, {0, 0, 0}, {0.005, 0.005, 0.005})), chest, {.rows = 4, .cols = 6});
        // the blade lies in the open tray, so it is there whether the sword is worn or in a hand: a diamond section
        const double taper[] = {1, 0.96, 0.86, 0.08};
        sweep(c.m("trim"), {middle(0.292), middle(0.05), middle(-0.3), middle(-0.445)}, [&](double f) { return Girth(0.0235 * taper[static_cast<int>(round(f * 3))], 0.0052 - 0.002 * f); }, chest, {.cols = 4, .caps = true, .up = dir(1, 0)});
      });
    },
  });

  registerPart({
    .id = "shield",
    .slot = "back",
    .filed = filed("ancient | medieval europe norse"),
    .label = "Round shield",
    .keeps = {{"backL", "shield"}},
    .channels = {
      {"main", {.label = "Face", .color = "#2f4f7a"}},
      {"accent", {.label = "Quarters", .color = "#d9c27a"}},
      {"rim", {.label = "Rim & boss", .color = "#9a9da3", .kind = "metal"}},
      {"back", {.label = "Boards", .color = "#7a5a3a"}},
      {"strap", {.label = "Straps", .color = "#3d2716", .kind = "leather"}},
    },
    .build = [](Ctx& c) {
      baldric(c, "strap", "rim", 0.017);
      const double R = 0.255 * min(1.15, backScale(c));
      // +Y of the lathe points away from the body; the shield leans with the strap, and stands off the back by the hand that goes to its bar
      const Mat4 M = xf({0.02, c.d.chestY - 0.07, -(stand(c) + 0.042)}, {-90 * DEG, 0, 0}).multiply(xf({0, 0, 0}, {0, 12 * DEG, 0}));
      c.keep("backL", {.bone = BackGear, .at = Vec3(0, -0.028, 0).applyMatrix4(M), .y = Vec3(0, 0, -1).transformDirection(M), .z = Vec3(0, 1, 0).transformDirection(M), .pull = {0, 0, 0.09}}, [&](const Mat4&) {
        const Skin& chest = c.rigid(BackGear);
        const auto face = [&](double r) { return 0.008 + 0.036 * (1 - (r / R) * (r / R)); };
        const Doubles steps{0.2, 0.38, 0.56, 0.72, 0.86, 0.94};
        // boards behind, painted face in front
        List<V2> boards{{0, face(0) - 0.012}}, front;
        for (const double f : steps) boards.push_back({f * R, face(f * R) - 0.012});
        lathe(c.m("back"), boards, M, chest, {.cols = 28});
        for (size_t i = steps.size(); i-- > 0;) front.push_back({steps[i] * R, face(steps[i] * R)});
        front.push_back({0.05, face(0.05)});
        lathe(c.m("main"), front, M, chest, {.cols = 28});
        for (const double a : {0, 180}) {
          List<V2> quarter{{0.925 * R, face(0.925 * R) + 0.0012}};
          for (const double f : {0.72, 0.5, 0.3}) quarter.push_back({f * R, face(f * R) + 0.0012});
          quarter.push_back({0.062, face(0.062) + 0.0012});
          lathe(c.m("accent"), quarter, M, chest, {.cols = 8, .arc = V2{a * DEG, (a + 90) * DEG}});
        }
        // iron rim, riveted through
        const double yo = face(0.93 * R);
        lathe(c.m("rim"), {{0.92 * R, yo - 0.0135}, {0.97 * R, yo - 0.016}, {R + 0.004, yo - 0.011}, {R + 0.005, yo - 0.004}, {R + 0.002, yo + 0.002}, {0.97 * R, yo + 0.004}, {0.925 * R, yo + 0.0035}, {0.925 * R, yo}}, M, chest, {.cols = 28});
        for (int i = 0; i < 12; i++) {
          const double a = ((i + 0.5) / 12) * TAU;
          ball(c.m("rim"), M.clone().multiply(xf({cos(a) * 0.958 * R, yo + 0.004, sin(a) * 0.958 * R}, {0, 0, 0}, {0.006, 0.0035, 0.006})), chest, {.rows = 4, .cols = 6});
        }
        // boss: a flanged dome over the grip
        const double y0 = face(0.06);
        lathe(c.m("rim"), {{0.072, y0 - 0.002}, {0.074, y0 + 0.004}, {0.058, y0 + 0.006}, {0.054, y0 + 0.012}, {0.05, y0 + 0.03}, {0.038, y0 + 0.046}, {0.02, y0 + 0.055}, {0, y0 + 0.058}}, M, chest, {.cols = 16});
        for (int i = 0; i < 4; i++) {
          const double a = (i / 4.0) * TAU + 0.6;
          ball(c.m("rim"), M.clone().multiply(xf({cos(a) * 0.066, y0 + 0.006, sin(a) * 0.066}, {0, 0, 0}, {0.0045, 0.003, 0.0045})), chest, {.rows = 4, .cols = 6});
        }
        // arm straps on the inside
        for (const double x : {-0.07, 0.085}) {
          List<Vec3> pts;
          for (int i = 0; i <= 6; i++) {
            const double u = i / 6.0;
            const double z = lerp(-0.075, 0.075, u);
            pts.push_back(Vec3(x, face(hyp(x, z)) - 0.013 - 0.012 * sin(PI * u), z).applyMatrix4(M));
          }
          sweep(c.m("strap"), pts, Girth(0.012, 0.0028), chest, {.cols = 6, .caps = true, .up = Vec3(1, 0, 0)});
        }
        // and the bar behind the boss, which the fist goes round
        const double by = face(0.1) - 0.014;
        List<Vec3> bar;
        for (const V2& p : {V2{by, 0.1}, V2{-0.026, 0.062}, V2{-0.028, 0}, V2{-0.026, -0.062}, V2{by, -0.1}}) bar.push_back(Vec3(0, p[0], p[1]).applyMatrix4(M));
        sweep(c.m("back"), bar, 0.0115, chest, {.cols = 6, .caps = true});
      });
    },
  });
}

}  // namespace

}  // namespace fx::parts

namespace fx { void bring_parts_back() { parts::bring(); } }
