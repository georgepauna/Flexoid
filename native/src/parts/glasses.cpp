#include "glasses.h"

#include "../anim/pose.h"
#include "../body/body.h"
#include "../core/math.h"
#include "../core/prims.h"
#include "hair.h"
#include "worlds.h"

namespace fx::parts {

using glasses::Fit, glasses::Y, hair::stand;

Vec3 glasses::Fit::P(double sgn, double u, double v, double d) const {
  const Basis& b = sgn > 0 ? left : right;
  return Vec3(sgn * at.x, at.y, at.z).addScaledVector(b.r, u).addScaledVector(b.u, v).addScaledVector(b.n, d);
}

Mat4 glasses::Fit::M(double sgn, double u, double v, double d) const {
  const Basis& b = sgn > 0 ? left : right;
  return Mat4().makeBasis(b.r, b.n, b.u * -sgn).setPosition(P(sgn, u, v, d));
}

double thetaAtX(const Ctx& c, double t, double x) {
  double lo = 0;
  double hi = FRONT;
  for (int i = 0; i < 16; i++) {
    const double mid = (lo + hi) / 2;
    Vec3 p, n;
    c.t.head.surf(t, mid, p, n);
    if (p.x > x) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

double earTopT(const Ctx& c) { return c.t.head.m("ears") + 0.135 * c.rig.params.earSize; }

double midZ(Ctx& c, double y, double x) {
  Vec3 p, n;
  c.t.head.surf(c.t.head.tOf(y), FRONT, p, n);
  return p.z + noseAt(c, y, x);
}

Fit fit(Ctx& c, const FitOpts& o) {
  const body::FaceInfo f = body::faceInfo(c);
  const Tube& head = c.t.head;
  // life-size scale: sizes below are real metres on an average head
  const double hs = c.d.hh / 0.235;
  const double ex = f.eyeL.x;
  const double cx = ex * 1.07;
  const double W = min(max(0.74 * ex, 1.15 * f.eyeR0), cx - 0.0085 * hs);
  // (a lens is centred a little under the pupil, as glasses are worn)
  const double cy = f.eyeL.y - 0.0025 * hs;
  const double wrap = o.wrap * DEG;
  const double tilt = o.tilt * DEG;
  // the lens plane: a lash's length in front of the cornea, clear of the brow
  // ridge above and the cheek below (the lens leans in at the bottom)
  double z = f.eyeL.z + (o.seat ? 0.008 : 0.012) * hs;
  if (!o.seat) {
    const double lean = sin(tilt) * 0.9 * W;
    Vec3 p, n;
    head.surf(head.m("brow"), thetaAtX(c, head.m("brow"), ex), p, n);
    z = max(z, p.z + 0.0085 * hs - lean);
    const double tc = head.tOf(cy - 0.9 * W);
    head.surf(tc, thetaAtX(c, tc, cx), p, n);
    z = max(z, p.z + 0.005 * hs + lean);
  }
  z += o.out * hs;
  const auto basis = [&](double sgn) -> Fit::Basis {
    const Vec3 r(sgn * cos(wrap), 0, -sin(wrap));
    const Vec3 u0(0, cos(tilt), sin(tilt));
    const Vec3 n = Vec3().crossVectors(r, u0).multiplyScalar(sgn).normalize();
    const Vec3 u = Vec3().crossVectors(n, r).multiplyScalar(sgn).normalize();
    return {r, u, n};
  };
  return {
    .hs = hs,
    .W = W,
    // the face reports where a temple arm rests: over the top of the ear, at its front
    .ear = f.earL + Vec3(0.0012 * hs, 0.0008 * hs, 0),
    .at = Vec3(cx, cy, z),
    .left = basis(1),
    .right = basis(-1),
  };
}

Vec3 clearHead(Ctx& c, Vec3 p, double clear) {
  const Tube& head = c.t.head;
  const double cz = c.d.headZ;
  const double t = head.tOf(p.y);
  double theta = atan2(p.z - cz, p.x);
  Vec3 q, n;
  for (int i = 0; i < 3; i++) {
    head.surf(t, theta, q, n);
    theta += atan2(p.z - cz, p.x) - atan2(q.z - cz, q.x);
  }
  const double rs = hyp(q.x, q.z - cz) + browEnd(c, t, theta) + clear;
  const double rp = hyp(p.x, p.z - cz);
  if (rp < rs) {
    p.x *= rs / rp;
    p.z = cz + ((p.z - cz) * rs) / rp;
  }
  return p;
}

namespace {
/** Cuts what is turned round a lens's middle to its shape. */
Fn<void(Vec3& p, double a)> shaped(const Shape& shape, double sgn, double W) {
  return [=](Vec3& p, double a) {
    const double k = shape(phiOf(sgn, a)) * W;
    p.x *= k;
    p.z *= k;
  };
}
}  // namespace

void lens(Ctx& c, const Fit& f, double sgn, const Shape& shape, const Str& channel, double scale, double d) {
  const double e = 0.0007 * f.hs;
  lathe(c.m(channel), {{0, -e}, {0.6, -e * 0.8}, {1, 0}, {0.6, e * 1.4}, {0, e * 1.8}}, f.M(sgn, 0, 0, d), c.rigid(Head), {.cols = 24, .warp = shaped(shape, sgn, f.W * scale)});
}

List<Vec3> rimPath(const Fit& f, double sgn, const Shape& shape, double grow, int n, double d) {
  List<Vec3> pts;
  for (int i = 0; i < n; i++) {
    const double phi = (double(i) / n) * TAU;
    const double r = shape(phi) * f.W + grow;
    pts.push_back(f.P(sgn, cos(phi) * r, sin(phi) * r, d));
  }
  return pts;
}

Vec3 rimAt(const Fit& f, double sgn, const Shape& shape, double grow, double deg, double d) {
  const double phi = deg * DEG;
  const double r = shape(phi) * f.W + grow;
  return f.P(sgn, cos(phi) * r, sin(phi) * r, d);
}

void temple(Ctx& c, const Fit& f, double sgn, const Vec3& hinge, const TempleOpts& o) {
  const double hs = f.hs;
  const Skin& hd = c.rigid(Head);
  const double es = c.rig.params.earSize;
  const Vec3 ear(sgn * f.ear.x, f.ear.y, f.ear.z);
  List<Vec3> pts;
  const int n = 6;
  for (int i = 0; i <= n; i++) pts.push_back(clearHead(c, hinge.clone().lerp(ear, double(i) / n), 0.0022 * hs));
  // the hook: down behind the ear, hugging the head
  for (const auto& [dy, dz] : {V2{-0.004, -0.009}, V2{-0.013, -0.015}, V2{-0.026, -0.018}}) pts.push_back(clearHead(c, Vec3(ear.x - sgn * 0.002 * hs, ear.y + dy * es * hs, ear.z + dz * es * hs), 0.0018 * hs));
  const double bend = n / (pts.size() - 1.0);
  const auto rad = [&](double fr) {
    const double k = clamp(fr / bend, 0, 1);
    return Girth(lerp(o.r0[0], o.r1[0], k), lerp(o.r0[1], o.r1[1], k));
  };
  if (!o.tip) {
    sweep(c.m(o.channel), pts, rad, hd, {.cols = 6, .caps = true, .up = Y});
    return;
  }
  // wire arm with a plastic sleeve over the ear
  const int cut = static_cast<int>(round(*o.tip * (pts.size() - 1.0)));
  sweep(c.m(o.channel), {pts.begin(), pts.begin() + cut + 1}, rad, hd, {.cols = 6, .caps = true, .up = Y});
  sweep(c.m(o.tipChannel), {pts.begin() + cut, pts.end()}, [&](double fr) { return Girth(o.r1[0] * (1.9 - 0.5 * fr), o.r1[1] * 1.7); }, hd, {.cols = 6, .caps = true, .up = Y});
}

void pads(Ctx& c, const Fit& f, const Shape& shape, double grow, const Str& channel) {
  const double hs = f.hs;
  const Skin& hd = c.rigid(Head);
  const double y = f.P(1, 0, -0.3 * f.W).y;
  const double x = min(0.0085 * hs, f.P(1, -shape(PI) * f.W, 0).x - 0.0015 * hs);
  for (const double sgn : {1, -1}) {
    const Vec3 a = rimAt(f, sgn, shape, grow, 205);
    const Vec3 pad(sgn * x, y, min(midZ(c, y, x) + 0.0014 * hs, a.z - 0.002 * hs));
    sweep(c.m("main"), {a, a.clone().lerp(pad, 0.5).add(Vec3(0, -0.0025 * hs, 0)), pad}, 0.0005 * hs, hd, {.cols = 4});
    ball(c.m(channel), stand(pad, Vec3(-sgn * 0.8, 0, 0.6), {0.0024 * hs, 0.001 * hs, 0.0048 * hs}, Y), hd, {.rows = 4, .cols = 8});
  }
}

Fit wireFrame(Ctx& c, const Shape& shape, const WireFrame& o) {
  const Fit f = fit(c);
  const double hs = f.hs;
  const Skin& hd = c.rigid(Head);
  const double w = o.wire * hs;
  for (const double sgn : {1, -1}) {
    lens(c, f, sgn, shape, "lens", o.lensScale);
    sweep(c.m("main"), rimPath(f, sgn, shape, w * 0.6), Girth(w * 1.25, w), hd, {.closed = true, .cols = 6, .up = f.N(sgn)});
    // end piece and hinge barrel
    const Vec3 a = rimAt(f, sgn, shape, w, o.hingeAt);
    const Vec3 h = a + Vec3(sgn * 0.0055 * hs, 0, -0.005 * hs);
    sweep(c.m("main"), {a, a + Vec3(sgn * 0.004 * hs, 0, -0.0005 * hs), h}, Girth(w * 1.5, w), hd, {.cols = 4, .up = Y});
    box(c.m("main"), Mat4().makeTranslation(h.x, h.y, h.z - 0.001 * hs), {0.0022 * hs, 0.0042 * hs, 0.003 * hs}, hd);
    temple(c, f, sgn, h + Vec3(0, 0, -0.0025 * hs), {.r0 = {w * 1.3, w * 0.8}, .r1 = {w, w * 0.8}, .tip = 0.6});
  }
  // bridge
  const auto bridge = [&](double deg, double lift, double bow, double r) {
    const Vec3 a = rimAt(f, 1, shape, w, deg);
    const Vec3 b = rimAt(f, -1, shape, w, deg);
    Vec3 mid = a.clone().lerp(b, 0.5).add(Vec3(0, lift * hs, bow * hs));
    mid.z = max(mid.z, midZ(c, mid.y) + r + 0.0006 * hs);
    const auto q = [&](const Vec3& p) {
      Vec3 m = p.clone().lerp(mid, 0.55).add(Vec3(0, lift * 0.35 * hs, 0));
      m.z = max(m.z + bow * 0.3 * hs, midZ(c, m.y, m.x) + r + 0.0006 * hs);
      return m;
    };
    sweep(c.m("main"), {a, q(a), mid, q(b), b}, r, hd, {.cols = 5});
  };
  if (o.doubleBridge) {
    bridge(118, -0.001, 0.001, w);
    bridge(158, 0.0005, 0.0015, w);
  } else bridge(150, 0.003, 0.0015, w * 1.1);
  pads(c, f, shape, w);
  return f;
}

Fit acetateFrame(Ctx& c, const Shape& shape, const AcetateFrame& o) {
  const Fit f = fit(c, {.wrap = 5});
  const double hs = f.hs;
  const Skin& hd = c.rigid(Head);
  const double depth = o.depth * hs;
  const double wide = o.width * hs;
  for (const double sgn : {1, -1}) {
    lens(c, f, sgn, shape);
    sweep(c.m("main"), rimPath(f, sgn, shape, wide * 0.8, 36), [&](double fr) {
      // heavier along the brow
      const double up = max(0, sin(fr * TAU));
      return Girth(depth, wide * (1 + 0.45 * up));
    }, hd, {.closed = true, .cols = 8, .up = f.N(sgn)});
    // the corner lug the temple hinges on, with two pins showing on the front
    const Vec3 a = rimAt(f, sgn, shape, wide * 1.2, 30);
    const Vec3 h = a + Vec3(sgn * 0.0075 * hs, 0.0005 * hs, -0.002 * hs);
    sweep(c.m("main"), {a + Vec3(-sgn * 0.003 * hs, 0, 0), a, h}, Girth(0.0042 * hs, depth), hd, {.cols = 6, .caps = true, .up = Y});
    for (const double dy : {0.0016, -0.0016}) ball(c.m("hinge"), stand(h + Vec3(-sgn * 0.003 * hs, dy * hs, depth * 0.95), Vec3(0, 0, 1), {0.0009 * hs, 0.0004 * hs, 0.0009 * hs}), hd, {.rows = 3, .cols = 6});
    box(c.m("hinge"), Mat4().makeTranslation(h.x - sgn * 0.001 * hs, h.y, h.z - depth - 0.0012 * hs), {0.0026 * hs, 0.005 * hs, 0.0026 * hs}, hd);
    temple(c, f, sgn, h + Vec3(0, 0, -depth - 0.001 * hs), {.r0 = {0.0042 * hs, 0.0015 * hs}, .r1 = {0.0026 * hs, 0.0015 * hs}});
  }
  // keyhole bridge
  const Vec3 a = rimAt(f, 1, shape, wide, 150);
  const Vec3 b = rimAt(f, -1, shape, wide, 150);
  const auto lo = [&](const Vec3& p) { return p + Vec3(0, -0.004 * hs, 0); };
  Vec3 mid = a.clone().lerp(b, 0.5).add(Vec3(0, 0.0015 * hs, 0.001 * hs));
  mid.z = max(mid.z, midZ(c, mid.y - 0.003 * hs) + depth + 0.0005 * hs);
  const auto half = [&](const Vec3& p) {
    Vec3 m = p.clone().lerp(mid, 0.5).add(Vec3(0, 0.0005 * hs, 0));
    m.z = max(m.z, midZ(c, m.y - 0.003 * hs, m.x) + depth + 0.0005 * hs);
    return m;
  };
  sweep(c.m("main"), {lo(a), half(a), mid, half(b), lo(b)}, [&](double fr) { return Girth(depth, wide * (1.5 - 0.5 * sin(PI * fr))); }, hd, {.cols = 8, .up = Vec3(0, 0, 1)});
  return f;
}

namespace {

/** A turned profile whose heights are given for a head of the usual size. */
List<V2> scaled(List<V2> prof, double hs) {
  for (V2& at : prof) at[1] *= hs;
  return prof;
}

void bring() {
  registerPart({
    .id = "round",
    .slot = "glasses",
    .filed = filed("sail-modern"),
    .label = "Round glasses",
    .channels = {{"main", METAL("#8c7440")}, {"lens", CLEAR}, {"tips", {.label = TIPS.label, .color = "#4a2f1c", .kind = TIPS.kind}}, {"pads", PADS}},
    .build = [](Ctx& c) { wireFrame(c, ROUND, {.wire = 0.0013}); },
  });

  registerPart({
    .id = "square",
    .slot = "glasses",
    .filed = filed("modern"),
    .label = "Square glasses",
    .channels = {{"main", {.label = "Frame", .color = "#1b1b1e", .kind = "plastic"}}, {"lens", CLEAR}, {"hinge", HINGE}},
    .build = [](Ctx& c) { acetateFrame(c, SQUARE, {.depth = 0.002, .width = 0.0025}); },
  });

  registerPart({
    .id = "aviator",
    .slot = "glasses",
    .filed = filed("modern wasteland"),
    .label = "Aviators",
    .channels = {{"main", METAL("#b9a05a")}, {"lens", {.label = "Lenses", .color = "#3b4a2c", .kind = "glass", .opacity = 0.72}}, {"tips", TIPS}, {"pads", PADS}},
    .build = [](Ctx& c) { wireFrame(c, AVIATOR, {.wire = 0.0012, .hingeAt = 40, .doubleBridge = true, .lensScale = 1}); },
  });

  registerPart({
    .id = "shades",
    .slot = "glasses",
    .filed = filed("modern scifi"),
    .label = "Sunglasses",
    .channels = {{"main", {.label = "Frame", .color = "#111113", .kind = "plastic"}}, {"lens", {.label = "Lenses", .color = "#0c0f12", .kind = "glass", .opacity = 0.93}}, {"hinge", HINGE}},
    .build = [](Ctx& c) { acetateFrame(c, WAYFARER, {.depth = 0.0022, .width = 0.0028}); },
  });

  registerPart({
    .id = "visor",
    .slot = "glasses",
    .filed = filed("modern scifi"),
    .label = "Sport visor",
    .channels = {
      {"main", {.label = "Frame", .color = "#17181b", .kind = "plastic"}},
      {"lens", {.label = "Shield", .color = "#35506b", .kind = "glass", .opacity = 0.8}},
      {"pads", {.label = "Nose piece & tips", .color = "#c8342c", .kind = "rubber"}},
    },
    .build = [](Ctx& c) {
      const Fit f = fit(c);
      const double hs = f.hs;
      const Tube& head = c.t.head;
      const Skin& hd = c.rigid(Head);
      const double te = head.m("eyes");
      // a one-piece shield wrapped round the face; how far it stands off comes from the lens fit
      const double span = 70;
      Vec3 p, n;
      head.surf(te, FRONT, p, n);
      const double front = max(f.P(1, -f.P(1, 0, 0).x, 0).z - p.z, noseAt(c, head.sOf(te - 0.02)) + 0.004 * hs);
      const auto off = [=](double theta) { return lerp(0.004 * hs, front, pow(cos((min(fromFront(theta), span) / span) * 90 * DEG), 0.8)); };
      const double top = te + 0.085;
      const auto low = [=](double theta) {
        const double a = fromFront(theta);
        // cut up over the nose, swept up towards the temples
        return te - 0.095 + 0.075 * exp(-pow(a / 10, 2)) + 0.1 * pow(smoothstep(30, span, a), 1.6);
      };
      c.loft("lens", "head", {.from = low, .to = top, .cols = 44, .steps = 6, .theta = V2{FRONT - span * DEG, FRONT + span * DEG}, .offset = [=](double, double th) { return off(th); }});
      // brow bar along the top edge, nose piece in the notch
      List<Vec3> bar;
      for (int i = 0; i <= 28; i++) {
        const double th = FRONT + lerp(-span, span, i / 28.0) * DEG;
        head.surf(top, th, p, n);
        bar.push_back(p.addScaledVector(n, off(th) + 0.0005 * hs));
      }
      sweep(c.m("main"), bar, [&](double fr) { return Girth(0.0022 * hs, 0.0048 * hs * (0.75 + 0.5 * sin(PI * fr))); }, hd, {.cols = 6, .caps = true, .up = Vec3(0, 0, 1)});
      List<Vec3> notch;
      for (int i = 0; i <= 8; i++) {
        const double th = FRONT + lerp(-13, 13, i / 8.0) * DEG;
        head.surf(low(th), th, p, n);
        notch.push_back(p.addScaledVector(n, off(th) - 0.0015 * hs));
      }
      sweep(c.m("pads"), notch, Girth(0.004 * hs, 0.002 * hs), hd, {.cols = 6, .caps = true, .up = Vec3(0, 0, 1)});
      for (const double sgn : {1, -1}) {
        const double th = FRONT - sgn * (span - 3) * DEG;
        head.surf(top - 0.02, th, p, n);
        temple(c, f, sgn, p.addScaledVector(n, off(th) + 0.001 * hs), {.r0 = {0.0065 * hs, 0.0018 * hs}, .r1 = {0.003 * hs, 0.0018 * hs}, .tip = 0.55, .tipChannel = "pads"});
      }
    },
  });

  registerPart({
    .id = "monocle",
    .slot = "glasses",
    .filed = filed("steam machine europe"),
    .label = "Monocle",
    .channels = {{"main", METAL("#b9a05a")}, {"lens", CLEAR}, {"cord", {.label = "Cord", .color = "#15151a", .kind = "cloth"}}},
    .build = [](Ctx& c) {
      const Fit f = fit(c, {.wrap = 9, .tilt = 4, .seat = true});
      const double hs = f.hs;
      const Skin& hd = c.rigid(Head);
      const double sgn = -1;
      const Shape shape = [] { return 0.86; };
      const double w = 0.0013 * hs;
      lens(c, f, sgn, shape);
      sweep(c.m("main"), rimPath(f, sgn, shape, w * 0.6), Girth(w * 1.5, w), hd, {.closed = true, .cols = 6, .up = f.N(sgn)});
      // the gallery: a raised flange that grips under the brow and on the cheek
      for (const auto& [d0, d1] : {V2{40, 140}, V2{220, 320}}) {
        List<Vec3> pts;
        for (int i = 0; i <= 10; i++) pts.push_back(rimAt(f, sgn, shape, w * 0.4, lerp(d0, d1, i / 10.0), -0.0035 * hs));
        sweep(c.m("main"), pts, Girth(0.0022 * hs, w * 0.6), hd, {.cols = 5, .caps = true, .up = f.N(sgn)});
      }
      // loop and cord down to the chest
      const Vec3 loop = rimAt(f, sgn, shape, w * 2 + 0.0022 * hs, -60);
      lathe(c.m("main"), {{1, -0.3}, {1.3, 0}, {1, 0.3}, {0.7, 0}}, stand(loop, f.N(sgn), {0.0022 * hs, 0.0022 * hs, 0.0022 * hs}), hd, {.cols = 8});
      const Tube& torso = c.t.torso;
      const double tt = lerp(torso.m("neckBase"), torso.m("chest"), 0.55);
      Vec3 p, n;
      torso.surf(tt, FRONT - 28 * DEG, p, n);
      const Vec3 end = p.clone().addScaledVector(n, topLayer(c) + 0.003).setX(sgn * abs(p.x));
      List<Vec3> pts;
      for (int i = 0; i <= 16; i++) {
        const double k = i / 16.0;
        Vec3 q = loop.clone().lerp(end, k);
        const double sag = sin(PI * pow(k, 0.75));
        q.y -= 0.035 * sag * hs * (1 - k);
        q.x += sgn * 0.02 * sag * hs;
        q.z += 0.012 * sag * hs;
        pts.push_back(q);
      }
      sweep(c.m("cord"), pts, 0.0009 * hs, [&](const Vec3& q) { return hangSkin(c, q.y); }, {.cols = 4});
    },
  });

  registerPart({
    .id = "goggles",
    .slot = "glasses",
    .filed = filed("steam-modern scifi wasteland"),
    .label = "Goggles",
    .channels = {
      {"main", {.label = "Frames", .color = "#8c8f94", .kind = "metal"}},
      {"lens", {.label = "Lenses", .color = "#4a4332", .kind = "glass", .opacity = 0.55}},
      {"pad", {.label = "Padding", .color = "#3a2a20", .kind = "leather"}},
      {"strap", {.label = "Strap", .color = "#2a2a2e", .kind = "cloth"}},
    },
    .build = [](Ctx& c) {
      const Fit f = fit(c, {.wrap = 14, .tilt = 4, .out = 0.003});
      const double hs = f.hs;
      const Tube& head = c.t.head;
      const Skin& hd = c.rigid(Head);
      const Shape shape = [](double phi) { return superellipse(0.98, 0.9, 2.6)(phi) * (1 + 0.05 * cos(phi - 150 * DEG)); };
      const auto tube = [&](const Str& channel, double sgn, const List<V2>& prof) { lathe(c.m(channel), scaled(prof, hs), f.M(sgn), hd, {.cols = 24, .warp = shaped(shape, sgn, f.W)}); };
      for (const double sgn : {1, -1}) {
        lens(c, f, sgn, shape, "lens", 0.97, 0.001 * hs);
        // threaded rim, cup body, and a padded edge against the face
        tube("main", sgn, {{1.1, -0.006}, {1.1, 0.0005}, {1.06, 0.003}, {0.97, 0.003}, {0.95, 0.001}});
        tube("pad", sgn, {{1.02, -0.013}, {1.2, -0.0125}, {1.24, -0.009}, {1.2, -0.0065}, {1.1, -0.006}});
        for (int i = 0; i < 6; i++) {
          const Vec3 a = rimAt(f, sgn, shape, 0.1 * f.W, i * 60 + 30, -0.003 * hs);
          ball(c.m("main"), stand(a, Vec3(cos(i), 0.5, 1), {0.0012 * hs, 0.0012 * hs, 0.0012 * hs}), hd, {.rows = 3, .cols = 6});
        }
      }
      // nose bridge: a short leather tab
      const Vec3 a = rimAt(f, 1, shape, 0.16 * f.W, 180, -0.008 * hs);
      const Vec3 b = rimAt(f, -1, shape, 0.16 * f.W, 180, -0.008 * hs);
      Vec3 tab = a.clone().lerp(b, 0.5).add(Vec3(0, 0.0015 * hs, 0.002 * hs));
      tab.z = max(tab.z, midZ(c, tab.y) + 0.0025 * hs);
      sweep(c.m("pad"), {a, tab, b}, Girth(0.0065 * hs, 0.0018 * hs), hd, {.cols = 6, .caps = true, .up = Y});
      // strap: from the cups, up over the ears, round the back of the head, over any hair
      const double te = head.m("eyes");
      const double a0 = 52;
      const anim::Curve centre = anim::curve({{a0, te + 0.012}, {86, max(te + 0.04, earTopT(c) + 0.05)}, {130, earTopT(c) + 0.07}, {180, earTopT(c) + 0.06}});
      const double half = 0.036;
      const auto off = [&c](double th, double t) { return max(hairOffsetAt(c, t, th), 0) + 0.0018; };
      c.loft("strap", "head", {
        .from = [=](double th) { return centre(fromFront(th)) - half; },
        .to = [=](double th) { return centre(fromFront(th)) + half; },
        .cols = 40,
        .steps = 3,
        .theta = V2{FRONT + a0 * DEG, FRONT + (360 - a0) * DEG},
        .offset = [=](double k, double th, double t) { return off(th, t) + 0.0012 * sqrt(max(0, sin(PI * k))); },
      });
      for (const double sgn : {1, -1}) {
        const double th = FRONT - sgn * a0 * DEG;
        const double t = centre(a0);
        Vec3 s, n;
        head.surf(t, th, s, n);
        s.addScaledVector(n, off(th, t) + 0.0006);
        const Vec3 cup = rimAt(f, sgn, shape, 0.2 * f.W, 0, -0.009 * hs);
        sweep(c.m("strap"), {cup, cup.clone().lerp(s, 0.5), s, s + Vec3(0, 0, -0.004 * hs)}, Girth(half * 0.25 * hs * 0.96, 0.0012 * hs), hd, {.cols = 6, .up = Y});
        // slide buckle
        box(c.m("main"), Mat4().lookAt(Vec3(), n, Y).setPosition(cup.clone().lerp(s, 0.6).addScaledVector(n, 0.0012 * hs)), {0.0045 * hs, half * 0.56 * hs, 0.0016 * hs}, hd);
      }
    },
  });

  registerPart({
    .id = "eyepatch",
    .slot = "glasses",
    .filed = filed("medieval-machine wasteland"),
    .label = "Eyepatch",
    .channels = {{"main", {.label = "Patch", .color = "#17161a", .kind = "leather"}}, {"strap", {.label = "Cord", .color = "#17161a", .kind = "leather"}}},
    .build = [](Ctx& c) {
      const body::FaceInfo info = body::faceInfo(c);
      const Fit f = fit(c, {.wrap = 13, .tilt = 3});
      const double hs = f.hs;
      const Tube& head = c.t.head;
      const Skin& hd = c.rigid(Head);
      const double sgn = -1;
      // seated on the brow and cheek: just clear of the eyeball, edge turned in towards the face
      const double d = info.eyeL.z + 0.0045 * hs - f.P(sgn, 0, 0).z;
      const Shape shape = [](double phi) { return superellipse(0.98, 0.8, 2.4)(phi) * (1 + 0.16 * pow(max(0, -sin(phi)), 2.5)); };
      lathe(c.m("main"), scaled({{1.04, -0.011}, {1.06, -0.004}, {1.0, 0.0005}, {0.8, 0.004}, {0.45, 0.0065}, {0, 0.0075}}, hs), f.M(sgn, 0, 0, d), hd, {.cols = 24, .warp = shaped(shape, sgn, f.W)});
      // the cord: a tilted loop, lowest at the patch, clearing the ear on that side
      const double te = head.tOf(info.eyeL.y);
      const double thP = PI - thetaAtX(c, te, info.eyeL.x);
      const double e0 = te + 0.05;
      const double et = earTopT(c) + 0.025;
      const double k = cos(PI - thP);
      const double A = clamp((et - e0) / (1 - k), 0.1, 0.2);
      const auto line = [=](double th) { return e0 + A * (1 - cos(th - thP)); };
      const double w = 0.0055;
      c.loft("strap", "head", {
        .from = [=](double th) { return line(th) - w; },
        .to = [=](double th) { return line(th) + w; },
        .cols = 56,
        .steps = 2,
        .offset = [&c](double kk, double th, double t) { return overHair(c, t, th) + 0.002 + 0.0008 * sin(PI * kk); },
      });
    },
  });
}

}  // namespace

}  // namespace fx::parts

namespace fx { void bring_parts_glasses() { parts::bring(); } }
