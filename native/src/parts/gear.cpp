#include "gear.h"

#include "../carry.h"
#include "back.h"
#include "boots.h"
#include "capes.h"
#include "hair.h"
#include "lie.h"
#include "pockets.h"
#include "things.h"

namespace fx::parts {

using gear::Gap, gear::on, gear::strap, gear::Y;

// ---- placing things ---------------------------------------------------------------

Pt gear::on(const Tube& tube, double t, double theta, double off) {
  Pt at;
  tube.surf(t, theta, at.p, at.n);
  at.p.addScaledVector(at.n, off);
  return at;
}

Mat4 frame(const Pt& at, const Vec3& up, double lift) {
  const Vec3 z = at.n.clone().normalize();
  const Vec3 y = up.clone().addScaledVector(z, -up.dot(z)).normalize();
  const Vec3 x = Vec3().crossVectors(y, z);
  return Mat4().makeBasis(x, y, z).setPosition(at.p.clone().addScaledVector(z, lift));
}

void slab(Sink& sink, const Pt& at, const Vec3& up, double w, double h, double d, const Skin& skin, const SlabOpts& o) {
  const double sq = o.square;
  const double taper = o.taper;
  const Mat4 m = frame(at, up).scale(Vec3(w / 2, h / 2, d * sq));
  ball(sink, m, skin, {
    .rows = o.rows,
    .cols = o.cols,
    .warp = [&](Vec3& q) {
      q.multiplyScalar(1 / max(abs(q.x), abs(q.y), sq));
      if (taper) q.x *= 1 + taper * q.y;
    },
  });
}

void plate(Sink& sink, const Pt& at, const Vec3& up, double w, double h, double d, const Skin& skin) {
  box(sink, frame(at, up, d / 2 - 0.002), {w, h, d + 0.004}, skin);
}

void ringOn(Sink& sink, const Pt& at, double r, double wire, const Skin& skin, double squash) {
  const Mat4 m = frame(at, Y, wire);
  List<Vec3> pts;
  for (int i = 0; i < 12; i++) pts.push_back(Vec3(cos((double(i) / 12) * TAU) * r, sin((double(i) / 12) * TAU) * r * squash, 0).applyMatrix4(m));
  sweep(sink, pts, wire, skin, {.closed = true, .cols = 5, .up = at.n});
}

void spike(Sink& sink, const Pt& at, double r, double len, const Skin& skin) {
  const Vec3 z = at.n.clone().normalize();
  const Vec3 x = Vec3().crossVectors(abs(z.y) > 0.9 ? Vec3(1, 0, 0) : Y, z).normalize();
  const Mat4 m = Mat4().makeBasis(x, z, Vec3().crossVectors(x, z)).setPosition(at.p.clone().addScaledVector(z, len / 2 - 0.001));
  cyl(sink, m, 0.0006, r, len, skin, 7);
}

void pouch(Ctx& c, const Str& body, const Str& flap, const Str& snap, const Pt& at, const Vec3& up, double w, double h, double d, const Skin& skin) {
  const Vec3 y = up.clone().addScaledVector(at.n, -up.dot(at.n)).normalize();
  slab(c.m(body), {at.p.clone().addScaledVector(at.n, d * 0.15), at.n}, up, w, h, d * 0.85, skin, {.square = 0.74});
  const Vec3 fp = at.p.clone().addScaledVector(y, h * 0.23).addScaledVector(at.n, d * 0.36);
  slab(c.m(flap), {fp, at.n}, up, w * 1.07, h * 0.58, d * 0.82, skin, {.square = 0.8, .taper = 0.06});
  stud(c.m(snap), at.p.clone().addScaledVector(y, h * 0.03).addScaledVector(at.n, d * 1.17), at.n, min(w, h) * 0.085, skin);
}

void gear::strap(Ctx& c, const Str& channel, const Tube& tube, double t0, double t1, const Of<double(double theta, double t)>& gap, double thick) {
  c.loft(channel, tube, {.from = t0, .to = t1, .steps = 4, .offset = [=](double k, double th, double t) { return gap(th, t) + thick * pow(max(0, sin(PI * k)), 0.35); }});
}

// ---- what is worn underneath ------------------------------------------------------

Gap waistGap(Ctx& c, bool apron) {
  const bool b = c.wears("bottom");
  // a belt goes on over an apron; the apron itself asks without
  const double more = apron && c.has("harness", "apron") ? 0.0075 : 0;
  const double under = (!b ? LAYER.under : c.has("bottom", "armor") ? LAYER.armor + 0.006 : c.has("bottom", "bulky") ? LAYER.bottom + 0.009 : LAYER.bottom + 0.004) + more;
  const bool top = c.wears("top");
  if (!top || c.has("top", "cropped")) return [=] { return under; };
  const Ease ease = topEase(c);
  const double over = topLayer(c) + (c.has("top", "skirted") ? 0.014 : 0.003) + more;
  return [=](double th, double t) { return max(under, over + ease(th, t)); };
}

double legGap(Ctx& c, bool low) {
  const bool b = c.wears("bottom");
  // bare skin carries muscle the tube does not know about: stay clear of it
  double g = BARE;
  if (b) {
    if (c.has("bottom", "armor")) g = LAYER.armor + 0.004;
    else if (c.has("bottom", "bulky")) g = LAYER.bottom + 0.012;
    else if (c.has("bottom", "short")) g = low ? BARE : LAYER.bottom + 0.008;
    else if (c.has("bottom", "trousers")) g = LAYER.bottom + 0.005;
  }
  return g;
}
double shinGap(Ctx& c) {
  const bool tall = c.has("boots", "tall");
  return max(legGap(c, true), tall ? LAYER.boot + 0.012 : 0);
}

double armGap(Ctx& c, bool fore) {
  const bool top = c.wears("top");
  double g = BARE;
  if (top) {
    if (c.has("top", "armor")) g = LAYER.armor + 0.006;
    else if (c.has("top", "thicksleeves")) g = LAYER.outer + 0.007;
    else if (c.has("top", "sleeves")) g = LAYER.top + 0.004;
    else if (c.has("top", "halfsleeves") && !fore) g = LAYER.top + 0.004;
  }
  if (fore && c.has("gloves", "cuffed")) g = max(g, LAYER.boot + 0.012);
  return g;
}

// ---- belts ---------------------------------------------------------------------------

BeltAt belt(Ctx& c, const Str& channel, const BeltOpts& o) {
  const Tube* torso = &c.t.torso;
  const Gap gap = waistGap(c);
  const double thick = o.thick;
  const double extra = o.extra;
  const auto yAt = [=, y = o.y, drop = o.drop, dropAt = o.dropAt](double th) { return y - drop * (0.5 + 0.5 * cos(th - dropAt)); };
  const double hw = o.width / 2 / torso->length;
  c.loft(channel, "torso", {
    .from = [=](double th) { return torso->tOf(yAt(th)) - hw; },
    .to = [=](double th) { return torso->tOf(yAt(th)) + hw; },
    .cols = 44,
    .steps = 4,
    .offset = [=](double k, double th, double t) { return gap(th, t) + extra + thick * pow(max(0, sin(PI * k)), 0.3); },
  });
  return {[=](double th, double lift, double dy) {
    const double t = torso->tOf(yAt(th) + dy);
    return on(*torso, t, th, gap(th, t) + extra + thick + lift);
  }};
}
Skin hipSkin(Ctx& c, const Vec3& p) { return skinAt(c.t.torso, c.t.torso.tOf(p.y)); }

void plateBuckle(Ctx& c, const Str& channel, const Pt& at, double w, double h) {
  const Skin sk = hipSkin(c, at.p);
  plate(c.m(channel), at, Y, w * 0.82, h * 0.8, 0.004, sk);
  const Mat4 m = frame(at, Y, 0.0055);
  const auto P = [&](double x, double y) { return Vec3(Vec3((x * w) / 2, (y * h) / 2, 0).applyMatrix4(m)); };
  const double k = 0.74;
  sweep(c.m(channel), {P(1, k), P(k, 1), P(-k, 1), P(-1, k), P(-1, -k), P(-k, -1), P(k, -1), P(1, -k)}, 0.0042, sk, {.closed = true, .cols = 5, .up = at.n});
  sweep(c.m(channel), {P(-0.1, 0.9), P(-0.1, -0.9)}, 0.003, sk, {.cols = 4, .up = at.n});
}

// ---- harnesses ---------------------------------------------------------------------

SlingAt sling(Ctx& c, const SlingOpts& o) {
  const double gap = topGap(c) + (c.has("cape") ? 0.016 : 0.003) + o.extra;
  const double yc = (o.hi + o.lo) / 2;
  const double A = (o.hi - o.lo) / 2;
  return {[=, &c, top = o.top](double th, double lift) { return onTorso(c, th, yc + A * cos(th - top), gap + lift); }};
}
void slingStrap(Ctx& c, const Str& channel, const Fn<Pt(double theta)>& at, double halfW, double thick) {
  const int N = c.n(46);
  List<Pt> pts;
  for (int i = 0; i < N; i++) pts.push_back(at((double(i) / N) * TAU));
  ribbon(c.m(channel), pts, halfW, thick, torsoSkin(c), true);
}

void shoulderGuard(Ctx& c, Side side, const Str& main, const Str& trim, int spikes) {
  const Dims& d = c.d;
  const double sgn = side == Side::L ? 1 : -1;
  const Tube& arm = c.t.armL;
  const Tube& tube = c.tube("arm", side);
  const double A = armGap(c) + 0.014;
  const double r = arm.ring(arm.m("shoulder")).r[2];
  // (the cap of the shoulder, `Deltoid`, and not the arm's own bone: a plate on a shoulder does not turn about the arm with it)
  const Skin mix = side == Side::L ? mixSkin({{LeftDeltoid, 0.6}, {LeftShoulder, 0.4}}) : mixSkin({{RightDeltoid, 0.6}, {RightShoulder, 0.4}});
  const double R = r + A + 0.012;
  const auto dome = [](Vec3& q) {
    if (q.y < 0) q.y *= 0.4;
    q.y += 0.12 * max(0, 1 - abs(q.x) * 3.5) * max(0, q.y);
  };
  const Mat4 m = xf({sgn * (d.shX + 0.008), d.shoulderY + 0.012, 0}, {0, 0, -sgn * 0.32}, {R * 1.14, R * 0.96, R * 1.2});
  ball(c.m(main), m, mix, {.rows = 10, .cols = 16, .warp = dome});
  const auto lame = [&](double f0, double f1, double base) {
    c.loft(main, tube, {.from = arm.m("shoulder", f0), .to = arm.m("shoulder", f1), .steps = 4, .offset = [=](double k) { return base + 0.008 * k * k; }, .lipStart = 0.006, .lipEnd = 0.007});
  };
  lame(0.03, 0.088, A + 0.004);
  lame(0.074, 0.132, A - 0.001);
  strap(c, trim, tube, arm.m("shoulder", 0.112), arm.m("shoulder", 0.13), A + 0.006, 0.0026);
  rivets(c, trim, tube, arm.m("shoulder", 0.066), {30 * DEG, 90 * DEG, 150 * DEG}, A + 0.0105, 0.0046);
  for (int i = 0; i < spikes; i++) {
    const double a = ((i - double(spikes - 1) / 2) / max(1, spikes)) * 1.9;
    Vec3 n = Vec3(sgn * 0.42, 0.78, sin(a) * 0.75).normalize();
    const Vec3 p = Vec3(n.x * 0.94, max(0, n.y) * 1.02, n.z * 0.94).applyMatrix4(m);
    n.applyAxisAngle(Vec3(0, 0, 1), -sgn * 0.32);
    spike(c.m(trim), {p, n}, 0.0085, 0.034, mix);
  }
}

// ---- arms ------------------------------------------------------------------------------

void wrapping(Ctx& c, const Str& channel, const Tube& tube, double t0, double t1, double gap, double pitch, const Str& ink) {
  const double L = tube.length;
  // the edge of each turn, drawn in
  const int turns = toInt(floor(((t1 - t0) * L) / pitch));
  const int first = toInt(ceil((t0 * L) / pitch + 0.15));
  for (int i = 0; i < turns - 1; i++) {
    const int n = first + i + 1;
    piping(c, ink, tube, [&](double f) {
      const double th = f * TAU;
      return V2{((n - f) * pitch) / L, th};
    }, gap + 0.0046, [&](double f) { return 0.0004 + 0.0011 * sin(PI * min(1, f * 1.2 + (i % 3) * 0.1)); }, 14, 4);
  }
  c.loft(channel, tube, {
    .from = t0,
    .to = t1,
    .rows = L / 0.0042,
    .cols = 20,
    .offset = [=](double, double th, double t) {
      const double x = (t * L) / pitch + th / TAU;
      return gap + 0.0016 + 0.0034 * pow(x - floor(x), 1.6);
    },
    .lipStart = 0.004,
    .lipEnd = 0.004,
  });
}

void jointPad(Ctx& c, const Str& pad, const Str& cap, const Str& strapCh, const Tube& tube, double tJ, double theta, double gap, double w, double h, double dp) {
  const Skin sk = skinAt(tube, tJ);
  const Pt at = on(tube, tJ, theta, gap);
  const double half = h / tube.length;
  for (const double k : {-0.31, 0.31}) strap(c, strapCh, tube, tJ + (k - 0.085) * half, tJ + (k + 0.085) * half, gap, 0.0034);
  slab(c.m(pad), at, tube.axis, w, h, dp * 0.75, sk, {.square = 0.72, .rows = 8, .cols = 14});
  slab(c.m(cap), {at.p.clone().addScaledVector(at.n, dp * 0.55), at.n}, tube.axis, w * 0.66, h * 0.56, dp * 0.78, sk, {.square = 0.6, .rows = 6, .cols = 12});
}

void bracer(Ctx& c, Side side, const Str& main, const Str& plateCh, const Str& metal) {
  const Tube& arm = c.t.armL;
  const Tube& tube = c.tube("arm", side);
  const double g = armGap(c, true);
  const double t0 = arm.m("elbow", 0.055);
  const double t1 = arm.m("wrist", -0.016);
  c.loft(main, tube, {.from = t0, .to = t1, .rows = 30, .offset = [=](double k) { return g + 0.0045 + 0.002 * sin(PI * k); }, .lipStart = 0.005, .lipEnd = 0.005});
  // the plate lies along the top of the forearm
  c.loft(plateCh, tube, {
    .from = lerp(t0, t1, 0.08),
    .to = lerp(t0, t1, 0.9),
    .cols = 8,
    .steps = 8,
    .theta = V2{90 * DEG - 1.0, 90 * DEG + 1.0},
    .offset = [=](double k, double th) { return g + 0.006 + 0.006 * pow(max(0, cos(((th - 90 * DEG) / 1.0) * (PI / 2))), 0.4) * pow(sin(PI * min(1, max(0, k))), 0.3); },
    .lipStart = 0.004,
    .lipEnd = 0.004,
  });
  for (const double f : {0.2, 0.5, 0.8}) {
    const double t = lerp(t0, t1, f);
    const double hw = 0.0085 / tube.length;
    c.loft(main, tube, {.from = t - hw, .to = t + hw, .cols = 12, .steps = 3, .theta = V2{90 * DEG + 1.02, 90 * DEG + TAU - 1.02}, .offset = [=](double k) { return g + 0.0062 + 0.0026 * sin(PI * k); }});
    const Pt b = on(tube, t, 0, g + 0.0092);
    boots::buckle(c.m(metal), b.p, b.n, Y, 0.0085, 0.011, skinAt(tube, t), 0.0016);
  }
  rivets(c, metal, tube, lerp(t0, t1, 0.14), {90 * DEG - 0.6, 90 * DEG + 0.6}, g + 0.0112, 0.004);
  rivets(c, metal, tube, lerp(t0, t1, 0.84), {90 * DEG - 0.6, 90 * DEG + 0.6}, g + 0.0112, 0.004);
}

void armBand(Ctx& c, Side side, const Str& channel, const Str& metal, double at, double width) {
  const Tube& arm = c.t.armL;
  const Tube& tube = c.tube("arm", side);
  const double g = armGap(c);
  const double t = arm.m("bicep", at);
  const double hw = width / 2 / tube.length;
  strap(c, channel, tube, t - hw, t + hw, g, 0.0042);
  const Pt b = on(tube, t, 30 * DEG, g + 0.0046);
  boots::buckle(c.m(metal), b.p, b.n, Y, 0.0095, width * 0.46, skinAt(tube, t), 0.0018);
}

void spikedCuff(Ctx& c, Side side, const Str& channel, const Str& metal) {
  const Tube& arm = c.t.armL;
  const Tube& tube = c.tube("arm", side);
  const double g = armGap(c, true);
  const double t0 = arm.m("wrist", -0.062);
  const double t1 = arm.m("wrist", -0.018);
  strap(c, channel, tube, t0, t1, g, 0.005);
  const double t = (t0 + t1) / 2;
  const Skin sk = skinAt(tube, t);
  for (int i = 0; i < 9; i++) spike(c.m(metal), on(tube, t, (double(i) / 9) * TAU + 0.3, g + 0.0048), 0.0068, 0.022, sk);
}

// ---- legs ------------------------------------------------------------------------------

void kneePad(Ctx& c, Side side, const Str& pad, const Str& cap, const Str& strapCh) {
  const Tube& leg = c.t.legL;
  jointPad(c, pad, cap, strapCh, c.tube("leg", side), leg.m("knee", 0.006), 90 * DEG, legGap(c, true) + 0.002, 0.112, 0.15, 0.03);
}

void shinGuard(Ctx& c, Side side, const Str& main, const Str& strapCh, const Str& metal) {
  const Tube& leg = c.t.legL;
  const Tube& tube = c.tube("leg", side);
  const double g = shinGap(c);
  const double t0 = leg.m("knee", 0.075);
  const double t1 = leg.m("ankle", -0.055);
  const double W = 1.12;
  for (const double f : {0.2, 0.74}) {
    const double t = lerp(t0, t1, f);
    strap(c, strapCh, tube, t - 0.011 / tube.length, t + 0.011 / tube.length, g, 0.0036);
  }
  c.loft(main, tube, {
    .from = t0,
    .to = t1,
    .rows = 30,
    .cols = 12,
    .theta = V2{90 * DEG - W, 90 * DEG + W},
    .offset = [=](double k, double th) {
      const double x = (th - 90 * DEG) / W;
      // a keel down the middle, a rolled edge all round
      return g + 0.005 + 0.007 * pow(max(0, 1 - x * x), 0.35) + 0.0035 * max(0, 1 - abs(x) * 5) + 0.004 * smoothstep(0.12, 0, k);
    },
    .lipStart = 0.006,
    .lipEnd = 0.006,
  });
  for (const double f : {0.2, 0.74}) rivets(c, metal, tube, lerp(t0, t1, f), {90 * DEG - 0.78, 90 * DEG + 0.78}, g + 0.0105, 0.0046);
}

void thighRig(Ctx& c, Side side, const Str& main, const Str& pouchCh, const Str& metal) {
  const double sgn = side == Side::L ? 1 : -1;
  const Tube& leg = c.t.legL;
  const Tube& tube = c.tube("leg", side);
  const double g = legGap(c);
  const double th = sgn > 0 ? 18 * DEG : 162 * DEG;
  const double tP = leg.m("hip", 0.215);
  const Skin sk = skinAt(tube, tP);
  for (const double ds : {0.178, 0.25}) {
    strap(c, main, tube, leg.m("hip", ds - 0.012), leg.m("hip", ds + 0.012), g, 0.0038);
    const Pt b = on(tube, leg.m("hip", ds), 90 * DEG + sgn * 0.2, g + 0.0042);
    boots::buckle(c.m(metal), b.p, b.n, Vec3(1, 0, 0), 0.0095, 0.0125, skinAt(tube, leg.m("hip", ds)), 0.0018);
  }
  const Pt at = on(tube, tP, th, g + 0.004);
  pouch(c, pouchCh, main, metal, at, Y, 0.082, 0.11, 0.034, sk);
  const Tube& torso = c.t.torso;
  const double tb = torso.tOf(c.d.hipY + 0.065);
  const Pt a = on(torso, tb, sgn > 0 ? 6 * DEG : 174 * DEG, waistGap(c)(0, tb) + 0.002);
  const Skin hips = skinAt(torso, tb);
  const Vec3 topP = at.p.clone().add(Vec3(0, 0.06, 0));
  sweep(c.m(main), {a.p, a.p.clone().lerp(topP, 0.5).addScaledVector(a.n, 0.005), topP}, Girth(0.012, 0.0028), [&](const Vec3&, double f) { return f < 0.4 ? hips : sk; }, {.cols = 6, .up = a.n});
}

namespace {

void bring() {
  registerPart({
    .id = "utility",
    .slot = "belt",
    .filed = filed("modern scifi wasteland"),
    .label = "Utility belt",
    .keeps = {{"pouchL", ITEM}, {"pouchR", ITEM}},
    .channels = {
      {"main", {.label = "Belt", .color = "#33261c", .kind = "leather"}},
      {"pouch", {.label = "Pouches", .color = "#6b5335", .kind = "leather"}},
      {"buckle", {.label = "Buckle & snaps", .color = "#b5ad98", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const BeltAt at = belt(c, "main", {.y = c.d.hipY + 0.07, .width = 0.046});
      plateBuckle(c, "buckle", at(FRONT), 0.056, 0.05);
      // two pouches on the left hip, a bigger one on the right, a small one behind
      struct Bag { int deg; double w, h, dp; };
      for (const auto& [deg, w, h, dp] : {
        Bag{44, 0.05, 0.064, 0.028},
        Bag{10, 0.06, 0.074, 0.032},
        Bag{150, 0.07, 0.08, 0.034},
        Bag{232, 0.05, 0.06, 0.026},
      }) {
        const Pt a = at(deg * DEG, 0, -0.014);
        pouch(c, "pouch", "main", "buckle", a, Y, w, h, dp, hipSkin(c, a.p));
        // a hand goes to the one at each side
        if (deg == 10 || deg == 150) beltPouch(c, a, h, dp);
      }
      for (const double deg : {72, 108, 126, 190, 212, 262, 290, 320}) {
        const Pt a = at(deg * DEG);
        stud(c.m("buckle"), a.p, a.n, 0.0042, hipSkin(c, a.p));
      }
    },
  });

  registerPart({
    .id = "gunbelt",
    .slot = "belt",
    .filed = filed("steam machine frontier | modern wasteland"),
    .label = "Gun belt & holster",
    .keeps = {{"thighR", "pistol"}},
    .channels = {
      {"main", {.label = "Belts", .color = "#4a3220", .kind = "leather"}},
      {"holster", {.label = "Holster", .color = "#33241a", .kind = "leather"}},
      {"buckle", {.label = "Buckles", .color = "#b5ad98", .kind = "metal"}},
      {"shell", {.label = "Cartridges", .color = "#b88f3c", .kind = "metal"}},
      {"gun", {.label = "Pistol", .color = "#3b3d42", .kind = "metal"}},
      {"grip", {.label = "Grip", .color = "#6e4a2c", .kind = "plastic"}},
    },
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const BeltAt level = belt(c, "main", {.y = d.hipY + 0.078, .width = 0.03});
      plateBuckle(c, "buckle", level(FRONT), 0.036, 0.036);
      // the gun belt hangs low on the right hip
      const double right = 180 * DEG;
      const BeltAt slung = belt(c, "main", {.y = d.hipY + 0.07, .width = 0.04, .drop = 0.075, .dropAt = right, .extra = 0.0055});
      const Pt bk = slung(FRONT + 14 * DEG);
      boots::buckle(c.m("buckle"), bk.p, bk.n, slung(FRONT + 8 * DEG).p.sub(slung(FRONT + 20 * DEG).p).normalize(), 0.017, 0.024, hipSkin(c, bk.p), 0.0026);
      // a row of cartridges in loops on the left
      for (const double th : spread(8 * DEG, 68 * DEG, 9)) {
        const Pt a = slung(th, 0.0055);
        ball(c.m("shell"), frame(a, Y).scale(Vec3(0.0058, 0.02, 0.0058)), hipSkin(c, a.p), {.rows = 5, .cols = 7});
      }
      // holster strapped to the right thigh
      const Tube& leg = c.t.legR;
      const double g = legGap(c);
      const double th = right - 22 * DEG;
      const double tH = leg.m("hip", 0.2);
      // stiff on the thigh, as the pistol's carry point is
      const Skin sk = c.rigid(RightUpperLeg);
      const Pt h = on(leg, tH, th, g + 0.004);
      const Vec3 out = h.n.clone().setY(0).normalize();
      const Vec3 fwd = Vec3().crossVectors(Y, out);
      const auto at = [&](double u, double v, double w) { return Vec3(h.p.clone().addScaledVector(fwd, u).addScaledVector(out, w).setY(h.p.y + v)); };
      // the pistol: muzzle down, the end of the slide and the grip standing out of the top where the hanging hand finds them
      const Mat4 M = c.keep("thighR", {.bone = RightUpperLeg, .at = at(-0.0475, 0.107, 0.0135), .y = fwd, .z = Vec3(0, -1, 0), .pull = {0, 0, -0.15}}, [&](const Mat4& M) { pistol(c, "gun", "grip", M, sk); });
      holster(c.m("holster"), M, sk, 0.2);
      strap(c, "main", leg, leg.m("hip", 0.215), leg.m("hip", 0.243), g, 0.004);
      strap(c, "main", leg, leg.m("hip", 0.27), leg.m("hip", 0.292), g, 0.004);
      for (const double ds : {0.229, 0.281}) {
        const Pt b = on(leg, leg.m("hip", ds), 90 * DEG + 0.25, g + 0.0045);
        boots::buckle(c.m("buckle"), b.p, b.n, Vec3(1, 0, 0), 0.01, 0.013, skinAt(leg, leg.m("hip", ds)), 0.0018);
      }
      // the drop strap from the belt
      const Pt a = slung(th);
      const Skin hips = hipSkin(c, a.p);
      const Vec3 topP = h.p.clone().add(Vec3(0, 0.085, 0));
      sweep(c.m("main"), {a.p, a.p.clone().lerp(topP, 0.5).addScaledVector(a.n, 0.004), topP}, Girth(0.014, 0.003), [&](const Vec3&, double f) { return f < 0.4 ? hips : sk; }, {.cols = 6, .up = a.n});
      stud(c.m("buckle"), at(0.004, 0.035, 0.0305), out, 0.006, sk);
    },
  });

  registerPart({
    .id = "wrap",
    .slot = "belt",
    .filed = filed("prehistoric ancient medieval-steam wasteland"),
    .label = "Hip wrap",
    .keeps = {{"pouchR", ITEM}},
    .channels = {
      {"main", {.label = "Belt", .color = "#2e2620", .kind = "leather"}},
      {"cloth", {.label = "Cloth", .color = "#8a2f24", .kind = "cloth"}},
      {"buckle", {.label = "Buckle", .color = "#b79a54", .kind = "metal"}},
      {"pouch", {.label = "Pouch", .color = "#5d4a33", .kind = "leather"}},
    },
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const Tube& torso = c.t.torso;
      const double y = d.hipY + 0.072;
      const double g = waistGap(c)(0, torso.tOf(y));
      // a torn length of cloth knotted round the hips, hanging down the left leg
      skirt(c, "cloth", {
        .top = y + 0.012,
        .hem = d.hipY - 0.34,
        .offset = g + 0.005,
        .flare = 0.1,
        .theta = V2{-95 * DEG, 78 * DEG},
        .hemFn = [](double th) { return 0.07 * sin(th * 2.6 + 0.6) + 0.035 * sin(th * 8 + 1) + 0.16 * smoothstep(20 * DEG, 78 * DEG, th); },
        .rows = 16,
        .cols = 30,
        .stiff = 0.25,
        .clear = 0.026,
      });
      const BeltAt at = belt(c, "main", {.y = y, .width = 0.04, .extra = 0.008});
      const Pt b = at(FRONT - 12 * DEG);
      ringOn(c.m("buckle"), b, 0.021, 0.0046, hipSkin(c, b.p));
      stud(c.m("buckle"), b.p.clone().addScaledVector(b.n, 0.002), b.n, 0.008, hipSkin(c, b.p));
      const Pt a = at(146 * DEG, 0, -0.012);
      pouch(c, "pouch", "main", "buckle", a, Y, 0.062, 0.07, 0.03, hipSkin(c, a.p));
      beltPouch(c, a, 0.07, 0.03);
    },
  });

  registerPart({
    .id = "heavy",
    .slot = "belt",
    .filed = filed("prehistoric ancient medieval-steam wasteland"),
    .label = "Studded belt",
    .channels = {
      {"main", {.label = "Belt", .color = "#28211d", .kind = "leather"}},
      {"buckle", {.label = "Buckle & studs", .color = "#c2b48a", .kind = "metal"}},
      {"inlay", {.label = "Buckle inlay", .color = "#8b2a22", .kind = "plastic"}},
    },
    .build = [](Ctx& c) {
      const BeltAt at = belt(c, "main", {.y = c.d.hipY + 0.07, .width = 0.058, .thick = 0.005});
      // an oversized oval buckle
      const Pt b = at(FRONT);
      const Skin sk = hipSkin(c, b.p);
      slab(c.m("buckle"), b, Y, 0.098, 0.076, 0.0075, sk, {.square = 0.4, .rows = 8, .cols = 18});
      slab(c.m("inlay"), {b.p.clone().addScaledVector(b.n, 0.0125), b.n}, Y, 0.058, 0.04, 0.006, sk, {.square = 0.5, .rows = 6, .cols = 14});
      ringOn(c.m("buckle"), {b.p.clone().addScaledVector(b.n, 0.0115), b.n}, 0.036, 0.0036, sk, 0.74);
      for (const List<double>& row : {spread(0, 62 * DEG, 5), spread(118 * DEG, 180 * DEG, 5), spread(205 * DEG, 335 * DEG, 8)}) {
        for (const double th : row) {
          for (const double dy : {-0.014, 0.014}) {
            const Pt a = at(th, 0, dy);
            stud(c.m("buckle"), a.p, a.n, 0.0048, hipSkin(c, a.p), 0.004);
          }
        }
      }
    },
  });

  registerPart({
    .id = "chain",
    .slot = "belt",
    .label = "Chain belt",
    .about = "A length of heavy chain slung low on one hip and shut with a padlock, its loose end hanging beside it: a raider, a punk, a cultist of the wastes, a prisoner who kept what held him.",
    .walks = {"rogue", "labourer", "performer"},
    .channels = {{"main", {.label = "Chain", .color = "#8f9296", .kind = "metal"}}, {"lock", {.label = "Padlock", .color = "#b08a3a", .kind = "metal"}}},
    .build = [](Ctx& c) {
      // a length of chain slung low on one hip and shut with a padlock, its loose end hanging beside it
      const BeltAt at = belt(c, "main", {.y = c.d.hipY + 0.065, .width = 0.007, .drop = 0.03, .dropAt = 0, .thick = 0.003});
      for (int i = 0; i < 36; i++) {
        const Pt a = at((i * TAU) / 36, 0.002);
        ringOn(c.m("main"), a, 0.0155, 0.0034, hipSkin(c, a.p), i % 2 ? 0.22 : 0.66);
      }
      const Pt b = at(FRONT, 0, -0.016);
      const auto sk = belted(c, BeltFront, b.p.y + 0.012, 0.012);
      slab(c.m("lock"), b, Y, 0.03, 0.03, 0.009, sk(b.p), {.square = 0.6, .rows = 6, .cols = 10});
      ringOn(c.m("lock"), at(FRONT, 0.003, 0.004), 0.009, 0.0028, hipSkin(c, b.p), 1.2);
      for (int j = 1; j <= 4; j++) {
        const Pt a = at(FRONT + 0.3, 0.002, -j * 0.021);
        ringOn(c.m("main"), a, 0.008, 0.0032, sk(a.p), j % 2 ? 1.8 : 0.5);
      }
    },
  });

  // ---- harnesses ---------------------------------------------------------------------

  registerPart({
    .id = "bandolier",
    .slot = "harness",
    .filed = filed("steam-modern wasteland"),
    .label = "Bandolier",
    .channels = {
      {"main", {.label = "Strap", .color = "#4a3524", .kind = "leather"}},
      {"shell", {.label = "Shells", .color = "#a8322a", .kind = "plastic"}},
      {"brass", {.label = "Brass & buckle", .color = "#b88f3c", .kind = "metal"}},
      {"pouch", {.label = "Pouch", .color = "#6b5335", .kind = "leather"}},
    },
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const double top = 172 * DEG;
      const SlingAt at = sling(c, {.hi = d.shoulderY + 0.046, .lo = d.hipY + 0.11, .top = top});
      slingStrap(c, "main", at, 0.024);
      const auto skin = torsoSkin(c);
      // shotgun shells across the chest: a red case with a brass head
      for (const double th : spread(138 * DEG, 62 * DEG, 10)) {
        const Pt a = at(th, 0.0035);
        const Vec3 tan = at(th + 0.03).p.sub(at(th - 0.03).p).normalize();
        Vec3 side = Vec3().crossVectors(a.n, tan).normalize();
        if (side.y < 0) side.negate();
        const Skin sk = skin(a.p);
        const Mat4 m = Mat4().makeBasis(tan, side, a.n).setPosition(a.p.clone().addScaledVector(a.n, 0.0055));
        cyl(c.m("shell"), m.clone().multiply(Mat4().makeTranslation(0, 0.004, 0)), 0.0062, 0.0062, 0.03, sk, 8);
        cyl(c.m("brass"), m.clone().multiply(Mat4().makeTranslation(0, -0.015, 0)), 0.0068, 0.0068, 0.009, sk, 8);
        // the loop that holds it
        sweep(c.m("main"), {a.p.clone().addScaledVector(tan, -0.0085), a.p.clone().addScaledVector(a.n, 0.0125), a.p.clone().addScaledVector(tan, 0.0085)}, Girth(0.0075, 0.0014), sk, {.cols = 4, .up = side});
      }
      const Pt b = at(150 * DEG);
      back::buckle(c.m("brass"), b, at(146 * DEG).p.sub(at(154 * DEG).p).normalize(), 0.028, 0.013, c.rigid(Chest));
      const Pt p = at(34 * DEG, 0.002);
      pouch(c, "pouch", "main", "brass", p, Y, 0.06, 0.07, 0.028, skin(p.p));
    },
  });

  registerPart({
    .id = "straps",
    .slot = "harness",
    .filed = filed("wasteland"),
    .label = "Harness",
    .channels = {
      {"main", {.label = "Straps", .color = "#2d2823", .kind = "leather"}},
      {"metal", {.label = "Rings & buckles", .color = "#a9a595", .kind = "metal"}},
      {"pouch", {.label = "Pouch", .color = "#58614a", .kind = "cloth"}},
      {"sheath", {.label = "Sheath", .color = "#4a3524", .kind = "leather"}},
      {"grip", {.label = "Knife grip", .color = "#1d1c1c", .kind = "rubber"}},
    },
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      const double gap = topGap(c) + (c.has("cape") ? 0.02 : 0.003);
      const double sY = d.shoulderY;
      const auto skin = torsoSkin(c);
      const double low = d.hipY + 0.1 - sY;
      // two straps from the belt line over the shoulders and down the back
      const auto path = back::smooth(List<V2>{{-58, low}, {-62, -0.2}, {-64, -0.08}, {-56, -0.008}, {-24, 0.046}, {22, 0.05}, {54, 0.002}, {62, -0.075}, {62, -0.2}, {59, low}}, 4);
      for (const double sgn : {1, -1}) {
        List<Pt> pts;
        for (const auto& k : path) pts.push_back(onTorso(c, sgn > 0 ? k[0] * DEG : PI - k[0] * DEG, sY + k[1], gap));
        ribbon(c.m("main"), pts, 0.0155, 0.004, skin);
        const int i = toInt(round(pts.size() * 0.8));
        back::buckle(c.m("metal"), pts[i], pts[i + 1].p.clone().sub(pts[i - 1].p).normalize(), 0.02, 0.011, c.rigid(Chest));
      }
      // a strap across the chest through a ring, and one across the back
      for (const auto& [a0, a1, y] : {V3{62, 118, sY - 0.115}, V3{242, 298, sY - 0.1}}) {
        List<Pt> st;
        for (int i = 0; i <= 10; i++) st.push_back(onTorso(c, lerp(a0, a1, double(i) / 10) * DEG, y, gap + 0.002));
        ribbon(c.m("main"), st, 0.0125, 0.0036, c.rigid(Chest));
        const Pt& mid = st[5];
        ringOn(c.m("metal"), {mid.p.clone().addScaledVector(mid.n, 0.004), mid.n}, 0.019, 0.0036, c.rigid(Chest));
      }
      // a pouch on the left strap, a knife hung handle-down on the right
      const Pt pl = onTorso(c, 62 * DEG, sY - 0.19, gap + 0.004);
      pouch(c, "pouch", "main", "metal", pl, Y, 0.05, 0.066, 0.026, skin(pl.p));
      const Pt kn = onTorso(c, 119 * DEG, sY - 0.17, gap + 0.0045);
      const Skin ks = skin(kn.p);
      slab(c.m("sheath"), kn, Y, 0.028, 0.1, 0.009, ks, {.square = 0.8, .taper = -0.35});
      const Pt gr = onTorso(c, 119 * DEG, sY - 0.25, gap + 0.006);
      slab(c.m("grip"), gr, Y, 0.02, 0.06, 0.009, ks, {.square = 0.75});
      plate(c.m("metal"), onTorso(c, 119 * DEG, sY - 0.222, gap + 0.006), Y, 0.034, 0.007, 0.01, ks);
    },
  });

  registerPart({
    .id = "guard",
    .slot = "harness",
    .filed = filed("ancient medieval renaissance wasteland"),
    .label = "Shoulder guard",
    .tags = {"shoulder"},
    .channels = {
      {"main", {.label = "Plate", .color = "#7d8087", .kind = "metal"}},
      {"trim", {.label = "Rivets & spikes", .color = "#c5c0ae", .kind = "metal"}},
      {"strap", {.label = "Strap", .color = "#3b2b1f", .kind = "leather"}},
    },
    .build = [](Ctx& c) {
      const Dims& d = c.d;
      shoulderGuard(c, Side::L, "main", "trim", 3);
      // held on by a strap under the right arm
      const SlingAt at = sling(c, {.hi = d.shoulderY + 0.022, .lo = d.chestY - 0.035, .top = 10 * DEG});
      slingStrap(c, "strap", at, 0.017);
      const Pt b = at(FRONT + 6 * DEG);
      back::buckle(c.m("trim"), b, at(FRONT + 2 * DEG).p.sub(at(FRONT + 10 * DEG).p).normalize(), 0.021, 0.012, c.rigid(Chest));
    },
  });

  // ---- arms ------------------------------------------------------------------------------

  registerPart({
    .id = "wraps",
    .slot = "arms",
    .filed = filed("prehistoric ancient medieval-steam wasteland"),
    .label = "Forearm wraps",
    .channels = {{"main", WRAP}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& arm = c.t.armL;
      c.sides([&](Side side, double, SideBone) { wrapping(c, "main", c.tube("arm", side), arm.m("elbow", side == Side::L ? 0.05 : 0.11), arm.m("wrist", -0.012), armGap(c, true)); });
    },
  });

  registerPart({
    .id = "bracer",
    .slot = "arms",
    .filed = filed("prehistoric ancient medieval renaissance wasteland"),
    .label = "Bracer & armband",
    .channels = {
      {"main", {.label = "Leather", .color = "#4a3524", .kind = "leather"}},
      {"plate", {.label = "Plate", .color = "#80838a", .kind = "metal"}},
      {"metal", {.label = "Buckles", .color = "#b5ad98", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      bracer(c, Side::L, "main", "plate", "metal");
      armBand(c, Side::R, "main", "metal");
      armBand(c, Side::R, "main", "metal", 0.056, 0.016);
    },
  });

  registerPart({
    .id = "spiked",
    .slot = "arms",
    .filed = filed("wasteland"),
    .label = "Spiked cuffs",
    .channels = {
      {"main", {.label = "Leather", .color = "#231d1a", .kind = "leather"}},
      {"metal", {.label = "Spikes", .color = "#c2bdaa", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      c.sides([&](Side side, double, SideBone) { spikedCuff(c, side, "main", "metal"); });
      armBand(c, Side::L, "main", "metal", 0.03, 0.03);
    },
  });

  registerPart({
    .id = "pads",
    .slot = "arms",
    .filed = filed("modern wasteland"),
    .label = "Elbow pads",
    .channels = {
      {"main", {.label = "Pads", .color = "#33363b", .kind = "rubber"}},
      {"cap", {.label = "Caps", .color = "#c9772a", .kind = "plastic"}},
      {"strap", {.label = "Straps", .color = "#1f1f22", .kind = "cloth"}},
    },
    .build = [](Ctx& c) {
      const Tube& arm = c.t.armL;
      c.sides([&](Side side, double, SideBone) { jointPad(c, "main", "cap", "strap", c.tube("arm", side), arm.m("elbow", 0.004), 180 * DEG, armGap(c), 0.082, 0.11, 0.022); });
    },
  });

  registerPart({
    .id = "rig",
    .slot = "arms",
    .filed = filed("wasteland"),
    .label = "Armoured arm",
    .channels = {
      {"main", {.label = "Plates", .color = "#8b5a2b", .kind = "metal"}},
      {"trim", {.label = "Rivets & buckles", .color = "#c5c0ae", .kind = "metal"}},
      {"leather", {.label = "Leather", .color = "#33261c", .kind = "leather"}},
      {"pad", {.label = "Elbow pad", .color = "#2d2f33", .kind = "rubber"}},
      {"wrap", WRAP},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      // everything on the right arm, a wrap on the left: nothing matches
      const Tube& arm = c.t.armL;
      shoulderGuard(c, Side::R, "main", "trim");
      jointPad(c, "pad", "main", "leather", c.t.armR, arm.m("elbow", 0.004), 180 * DEG, armGap(c), 0.082, 0.105, 0.022);
      bracer(c, Side::R, "leather", "main", "trim");
      wrapping(c, "wrap", c.t.armL, arm.m("elbow", 0.07), arm.m("wrist", -0.012), armGap(c, true));
    },
  });

  // ---- legs ------------------------------------------------------------------------------

  registerPart({
    .id = "kneepads",
    .slot = "legs",
    .filed = filed("modern scifi wasteland"),
    .label = "Knee pads",
    .channels = PAD_CHANNELS,
    .build = [](Ctx& c) {
      c.sides([&](Side side, double, SideBone) { kneePad(c, side, "main", "cap", "strap"); });
    },
  });

  registerPart({
    .id = "shinguards",
    .slot = "legs",
    .filed = filed("wasteland"),
    .label = "Shin guards",
    .channels = {
      {"main", {.label = "Plates", .color = "#7d8087", .kind = "metal"}},
      {"cap", {.label = "Knee caps", .color = "#7d8087", .kind = "metal"}},
      {"pad", {.label = "Knee pads", .color = "#2d2f33", .kind = "rubber"}},
      {"strap", {.label = "Straps", .color = "#33261c", .kind = "leather"}},
      {"trim", {.label = "Rivets", .color = "#c5c0ae", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      c.sides([&](Side side, double, SideBone) {
        shinGuard(c, side, "main", "strap", "trim");
        kneePad(c, side, "pad", "cap", "strap");
      });
    },
  });

  registerPart({
    .id = "thighrig",
    .slot = "legs",
    .filed = filed("modern scifi wasteland"),
    .label = "Thigh pouch",
    .channels = {
      {"main", {.label = "Straps", .color = "#2d2823", .kind = "leather"}},
      {"pouch", {.label = "Pouch", .color = "#58614a", .kind = "cloth"}},
      {"metal", {.label = "Buckles", .color = "#a9a595", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      thighRig(c, Side::L, "main", "pouch", "metal");
    },
  });

  registerPart({
    .id = "wraps",
    .slot = "legs",
    .filed = filed("prehistoric ancient medieval-machine wasteland"),
    .label = "Shin wraps",
    .tags = {"wound"},
    .channels = {{"main", WRAP}, {"ink", INK}},
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      c.sides([&](Side side, double, SideBone) { wrapping(c, "main", c.tube("leg", side), leg.m("knee", 0.085), leg.m("ankle", -0.03), shinGap(c), 0.028); });
    },
  });

  registerPart({
    .id = "scavenger",
    .slot = "legs",
    .filed = filed("wasteland"),
    .label = "Mismatched kit",
    .tags = {"wound"},
    .channels = {
      {"main", {.label = "Knee pad", .color = "#33363b", .kind = "rubber"}},
      {"cap", {.label = "Cap & plate", .color = "#9a5a2a", .kind = "metal"}},
      {"strap", {.label = "Straps", .color = "#2d2823", .kind = "leather"}},
      {"pouch", {.label = "Pouch", .color = "#6b5335", .kind = "leather"}},
      {"metal", {.label = "Buckles", .color = "#a9a595", .kind = "metal"}},
      {"wrap", WRAP},
      {"ink", INK},
    },
    .build = [](Ctx& c) {
      const Tube& leg = c.t.legL;
      // a knee pad and a wrapped shin on the left, a pouch and a shin plate on the right
      kneePad(c, Side::L, "main", "cap", "strap");
      wrapping(c, "wrap", c.t.legL, leg.m("knee", 0.11), leg.m("ankle", -0.04), shinGap(c), 0.028);
      thighRig(c, Side::R, "strap", "pouch", "metal");
      shinGuard(c, Side::R, "cap", "strap", "metal");
    },
  });

  // ---- neck ------------------------------------------------------------------------------

  registerPart({
    .id = "choker",
    .slot = "neck",
    .filed = filed("modern"),
    .label = "Choker",
    .channels = {
      {"main", {.label = "Band", .color = "#1c1917", .kind = "leather"}},
      {"metal", {.label = "Ring & studs", .color = "#b5ad98", .kind = "metal"}},
    },
    .build = [](Ctx& c) {
      const Tube& torso = c.t.torso;
      const double t = torso.m("neckMid", -0.006);
      const double hw = 0.0105 / torso.length;
      // over the cords of the neck behind, and out with it to the skull
      const auto out = [&c, torso = &torso](double th, double tt) { return 0.6 * napeAt(c, th, torso->sOf(tt)) + 0.001 * smoothstep(0.9, 1.6, abs(angDiff(th, FRONT))); };
      c.loft("main", "torso", {.from = t - hw, .to = t + hw, .cols = 40, .steps = 4, .offset = [=](double k, double th, double tt) { return out(th, tt) + 0.0016 + 0.0028 * pow(max(0, sin(PI * k)), 0.35); }});
      const Skin sk = skinAt(torso, t);
      const Pt f = on(torso, t - 0.012 / torso.length, FRONT, 0.003);
      ringOn(c.m("metal"), f, 0.0095, 0.002, sk);
      for (const List<double>& row : {spread(FRONT - 1.25, FRONT - 0.4, 3), spread(FRONT + 0.4, FRONT + 1.25, 3), List<double>{BACK}}) {
        for (const double th : row) {
          const Pt a = on(torso, t, th, 0.0046 + out(th, t));
          stud(c.m("metal"), a.p, a.n, 0.0034, sk);
        }
      }
    },
  });
}

}  // namespace

}  // namespace fx::parts

namespace fx {
void bring_parts_gear() { parts::bring(); }
}  // namespace fx
