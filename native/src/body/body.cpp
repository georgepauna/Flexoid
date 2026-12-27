#include "body.h"

#include "../core/builder.h"
#include "../core/face.h"
#include "../core/math.h"
#include "../core/weld.h"
#include "../limbs.h"
#include "../parts/types.h"
#include "foot.h"
#include "hand.h"
#include "lower.h"
#include "muscle.h"
#include "nape.h"
#include "shoulder.h"
#include "whisker.h"

namespace fx::body {
using parts::Ctx, parts::Cover;

FaceOptions SomeFace::over(FaceOptions face) const {
  if (mouth) face.mouth = *mouth;
  if (brows) face.brows = *brows;
  if (eyes) face.eyes = *eyes;
  if (stubble) face.stubble = *stubble;
  if (lines) face.lines = *lines;
  if (lashes) face.lashes = *lashes;
  return face;
}
SomeFace& SomeFace::take(const SomeFace& other) {
  if (other.mouth) mouth = other.mouth;
  if (other.brows) brows = other.brows;
  if (other.eyes) eyes = other.eyes;
  if (other.stubble) stubble = other.stubble;
  if (other.lines) lines = other.lines;
  if (other.lashes) lashes = other.lashes;
  return *this;
}

const Named<List<Str>>& FACE_OPTIONS() {
  static const Named<List<Str>> all = {
    {"mouth", {"neutral", "smile", "frown", "open"}},
    {"brows", {"soft", "thin", "thick", "angry", "worried", "none"}},
    {"eyes", {"round", "tall", "sleepy", "narrow"}},
    {"stubble", {"none", "light", "heavy"}},
    {"lines", {"none", "light", "heavy", "aged"}},
    {"lashes", {"plain", "full"}},
  };
  return all;
}

const FaceOptions& DEFAULT_FACE() {
  static const FaceOptions face;
  return face;
}

FaceInfo faceInfo(Ctx& c) {
  const Tube& head = c.t.head;
  const BodyParams& P = c.rig.params;
  Vec3 p, n;
  // life-size scale: the eyes sit in their sockets, the nose stands proud of the face
  const double U = c.d.hh / 0.235;
  const double x = eyePlace(P).xc * U;
  head.surf(head.m("eyes"), acos(min(1, x / (0.074 * U))), p, n);
  // (at the height of the eye line itself, where the pupils are: what is worn on the eyes is centred on them, not on the brow)
  const Vec3 eyeL(x, c.d.chinY + FE * c.d.hh, p.z - 0.0043 * U);
  const Vec3 eyeR(-x, eyeL.y, eyeL.z);
  head.surf(head.m("ears"), 0, p, n);
  const Vec3 earL = p.clone().add(Vec3(0.002 * U, 0.02 * U, -0.012 * U));
  const Vec3 nose = noseTip(c);
  head.surf(head.m("mouth"), 90 * DEG, p, n);
  return {.eyeL = eyeL, .eyeR = eyeR, .eyeDir = Vec3(0, 0, 1), .eyeR0 = 0.019 * U, .earL = earL, .nose = nose, .mouth = p};
}

namespace {

using Warp = Fn<void(Vec3& p, double k, double theta, double t)>;

/** Parts of a tube left visible after the worn parts have claimed their covers. */
List<V2> visible(const List<Cover>& covers, TubeName tube) {
  List<Cover> cs;
  for (const Cover& c : covers) if (c.tube == TUBE_NAMES[static_cast<int>(tube)] && c.to > c.from) cs.push_back(c);
  std::stable_sort(cs.begin(), cs.end(), [](const Cover& a, const Cover& b) { return a.from < b.from; });
  List<V2> out;
  double at = 0;
  for (const Cover& c : cs) {
    if (c.from > at + 1e-3) out.push_back({at, c.from});
    at = max(at, c.to);
  }
  if (at < 1 - 1e-3) out.push_back({at, 1});
  return out;
}

bool wholly(const List<V2>& v) { return v.size() == 1 && v[0][0] < 1e-3 && v[0][1] > 1 - 1e-3; }

/**
 * Surface anatomy for bare skin: collarbones, chest, the line down the
 * stomach, navel, spine, shoulder blades and the cleft of the seat. Every bump stays under the
 * thinnest clothing layer, so garments still cover it.
 */
class Anatomy {
 public:
  explicit Anatomy(Ctx& c)
      : d(c.d), torso(&c.t.torso), sh(c.rig.params.shoulders), seat(c.rig.params.seat), lean(1 - 0.7 * c.rig.params.belly), full(c.rig.cheeks ? c.rig.cheeks->full : 0),
        bust(c.rig.bust), plates(1 - smoothstep(0, 0.25, c.rig.params.bust)), blend(shoulderBlend(c)), trunk(trunkMuscle(c.rig.params)), cloth(trunkCloth(c.rig.params)),
        neck(neckMuscle(c.rig.params, c.d.headY - c.d.shoulderY)) {}

  void warp(Vec3& p, double theta, double t) const {
    if (!bust) return muscle(p, theta, t, true);
    // the drawing goes on the chest wall, and the bust on that: bare, with the hollow between that cloth would span
    const Vec3 wallAt = Tube::ringPoint(torso->ring(t), torso->u, torso->v, theta);
    p = wallAt;
    muscle(p, theta, t);
    bust->lift(p, 0, wallAt);
  }
  /** The same drawing for a point that has no place on the torso's tube, where the trunk runs into the legs. */
  void soft(Vec3& p) const { muscle(p, 0, 0); }

 private:
  const Dims& d;
  const Tube* torso;
  double sh, seat, lean, full;
  // chest plates and a six-pack are not drawn on a body with a bust
  std::shared_ptr<Bust> bust;
  double plates;
  // the chest runs onto the arm: an arc tangent to both, instead of a seam
  ShoulderBlend blend;
  TrunkMuscle trunk;
  Fn<double(double ax, double y, double z)> cloth;
  Fn<double(double y, double a)> neck;

  static double g(double x, double sx, double y, double sy) { return exp(-(x * x) / (sx * sx) - (y * y) / (sy * sy)); }

  void shoulder(Vec3& p, double theta, double t) const {
    if (abs(p.x) < d.shX - 0.1 || abs(p.y - d.shoulderY) > 0.13) return;
    Vec3 sp, nT;
    torso->surf(t, theta, sp, nT);
    Past info;
    const double lift = blend(p, nT, &info);
    if (lift > 0) p.addScaledVector(nT, lift);
    if (info.past > 0) {
      // under the arm's skin the torso drops away towards the arm's axis, so the two never lie in each other
      const double dy = p.y - d.shoulderY;
      const double q = hyp(dy, p.z);
      const double dive = min(0.014 * smoothstep(0, 0.02, info.past), q * 0.5);
      if (q > 1e-5) {
        p.y -= (dy / q) * dive;
        p.z -= (p.z / q) * dive;
      }
    }
  }
  /** `under`: the point is one of the tube's surface as clothes have it, with part of the back's muscle in it already. */
  void muscle(Vec3& p, double theta, double t, bool under = false) const {
    shoulder(p, theta, t);
    if (p.y < d.hipY - 0.11) return;
    const double r = hyp(p.x, p.z);
    if (r < 1e-4) return;
    const double ax = abs(p.x);
    double h = neck(p.y - d.shoulderY, atan2(p.z + 0.006, p.x));
    // (across the middle of the side, where front and back meet, both are drawn, each by its share)
    const double side = smoothstep(-0.03, 0.03, p.z), yh = p.y - d.hipY;
    if (side > 0) h += side * trunk(ax, yh, true);
    if (side < 1) h += (1 - side) * trunk(ax, yh, false);
    if (under) h -= cloth(ax, yh, p.z);
    if (p.y > d.shoulderY + 0.07) {
      // the neck alone, from here up
    } else if (p.z > 0) {
      const double f = smoothstep(0, 0.03, p.z);
      // collarbones rise gently from the notch to the shoulders
      const double cy = d.shoulderY + 0.042 + 0.01 * smoothstep(0.02, 0.15 * sh, ax);
      h += 0.006 * exp(-((p.y - cy) * (p.y - cy)) / (0.006 * 0.006)) * smoothstep(0.012, 0.03, ax) * (1 - smoothstep(0.13 * sh, 0.165 * sh, ax)) * f;
      h -= 0.003 * g(p.x, 0.014, p.y - (d.shoulderY + 0.05), 0.012) * f;
      // chest: two soft plates with a groove between and a crease below
      // chest: two slabs, each with a lower edge that sweeps up and out into the armpit, a groove between them
      const double u = ax / d.shX;
      const double yLow = d.shoulderY - 0.135 + (u > 0.42 ? 0.3 * (u - 0.42) * (u - 0.42) : 0.1 * (0.42 - u) * (0.42 - u));
      const double slab = smoothstep(yLow - 0.004, yLow + 0.02, p.y) * (1 - smoothstep(d.shoulderY - 0.02, d.shoulderY + 0.035, p.y)) * smoothstep(0.006, 0.035, ax);
      // their outer edge is thick where it runs up into the arm: the front wall of the armpit
      // (kept low enough to stay under the edge of a vest's armhole)
      const double wall = g(ax - (d.shX - 0.05), 0.03, p.y - (d.shoulderY - 0.045), 0.05) * smoothstep(0.01, 0.05, p.z);
      h += plates * 0.0075 * slab * f * (1 - 0.55 * wall) + max(plates, 0.5) * 0.0042 * wall;
      // the ribs stand back from them
      h -= 0.006 * plates * lean * (1 - smoothstep(yLow - 0.008, yLow + 0.004, p.y)) * smoothstep(yLow - 0.075, yLow - 0.012, p.y) * f;
      h -= 0.006 * plates * exp(-(p.x * p.x) / (0.009 * 0.009)) * smoothstep(d.chestY + 0.01, d.chestY + 0.05, p.y) * (1 - smoothstep(d.shoulderY - 0.03, d.shoulderY + 0.02, p.y)) * f;
      // stomach
      h -= 0.004 * lean * (0.55 + 0.45 * plates) * exp(-(p.x * p.x) / (0.007 * 0.007)) * smoothstep(d.hipY + 0.13, d.hipY + 0.17, p.y) * (1 - smoothstep(d.chestY, d.chestY + 0.04, p.y)) * f;
      h -= 0.0055 * g(p.x, 0.007, p.y - (d.hipY + 0.115), 0.006) * f;
    } else {
      const double f = smoothstep(0, 0.03, -p.z);
      h -= 0.0065 * exp(-(p.x * p.x) / (0.01 * 0.01)) * smoothstep(d.hipY + 0.04, d.hipY + 0.1, p.y) * (1 - smoothstep(d.shoulderY - 0.02, d.shoulderY + 0.04, p.y)) * f;
      // the seat: a deep cleft from the small of the back down to between the thighs, in a wide shallow valley that
      // rounds each cheek towards it (cut into the skin only: cloth spans it); between the cheeks of a full seat it runs further up
      const double cleft = CLEFT.depth * exp(-(p.x * p.x) / (CLEFT.width * CLEFT.width)) + CLEFT.valley * exp(-(p.x * p.x) / (0.05 * 0.05));
      h -= cleft * min(1.2, seat) * smoothstep(d.hipY - 0.108, d.hipY - 0.08, p.y) * (1 - smoothstep(d.hipY - 0.03 + 0.035 * full, d.hipY + 0.075, p.y)) * smoothstep(0.02, 0.06, -p.z);
      // dimples above the seat
      h -= 0.002 * g(ax - 0.035, 0.012, p.y - (d.hipY + 0.07), 0.012) * f;
    }
    p.x += (p.x / r) * h;
    p.z += (p.z / r) * h;
  }
};

/**
 * How far a point is outside the torso (reference metres, negative inside). The torso is a stack of rings along Y;
 * the nearest surface point is searched over the rings a few centimetres above and below.
 */
double torsoField(const Tube& torso, const Vec3& p) {
  const double lo = torso.sOf(0), hi = torso.sOf(1);
  constexpr double REACH = 0.06, STEP = 0.004;
  constexpr int N = 15;  // REACH / STEP
  double gs[2 * N + 1];
  double best = 1e9, g0 = 9, q0 = 0;
  for (int i = -N; i <= N; i++) {
    const double y = p.y + i * STEP;
    if (y < lo || y > hi) {
      gs[i + N] = 9;
      continue;
    }
    const Ring r = torso.ring(torso.tOf(y));
    const double dx = p.x - r.c.x, dz = p.z - r.c.z;
    const double rx = max(1e-4, dx >= 0 ? r.r[0] : r.r[1]), rz = max(1e-4, dz >= 0 ? r.r[2] : r.r[3]);
    const double g = pow(pow(abs(dx) / rx, r.e) + pow(abs(dz) / rz, r.e), 1 / r.e), q = hyp(dx, dz);
    gs[i + N] = g;
    if (i == 0) g0 = g, q0 = q;
    // the nearest point of this ring, along the ray from its centre
    if (g > 1) best = min(best, hyp(q * (1 - 1 / g), i * STEP));
  }
  // straight up or down: where the rings stop covering the point
  double vert = 1e9;
  for (int i = 0; i < 2 * N; i++) {
    const double a = gs[i], b = gs[i + 1];
    if ((a > 1) != (b > 1)) vert = min(vert, abs((i - N + (1 - a) / (b - a)) * STEP));
  }
  // inside: the nearer of the way out sideways and the way out up or down
  return g0 > 1 ? min(best, vert, REACH) : -min(q0 * (1 / max(g0, 1e-3) - 1), vert);
}

/**
 * Where each column of a limb meets the skin of what it runs into, going from
 * t0 towards t1: the shin in a bare foot, the forearm in a bare hand, an arm or
 * a leg in the torso (limb t per column, t1 where it never does). The other
 * tube is built as it will be drawn and each column is traced to it in K
 * straight steps, so the limb can stop on that surface instead of running
 * through it.
 */
Doubles entry(const Tube& leg, const Warp& legWarp, double t0, double t1, int K, int n, const Tube& foot, const Warp& footWarp, const Doubles& ts, int m) {
  constexpr double TAU = PI * 2;
  const int stations = static_cast<int>(ts.size());
  Floats Pf(stations * m * 3);
  for (int i = 0; i < stations; i++)
    for (int j = 0; j < m; j++) {
      const double th = (double(j) / m) * TAU;
      Vec3 p = foot.pos(ts[i], th);
      if (footWarp) footWarp(p, ts[i], th, ts[i]);
      const int o = (i * m + j) * 3;
      Pf[o] = float(p.x), Pf[o + 1] = float(p.y), Pf[o + 2] = float(p.z);
    }
  // (as the numbers they were kept as, so that nothing below is reckoned in floats)
  const Doubles P(Pf.begin(), Pf.end());
  // the limb's own extent over the stretch bounds what can matter
  Vec3 lo(1e9, 1e9, 1e9), hi(-1e9, -1e9, -1e9);
  Floats Qf(n * (K + 1) * 3);
  for (int j = 0; j < n; j++)
    for (int i = 0; i <= K; i++) {
      const double tt = t0 + ((t1 - t0) * i) / K;
      const double th = (double(j) / n) * TAU;
      Vec3 p = leg.pos(tt, th);
      if (legWarp) legWarp(p, 0, th, tt);
      const int o = (j * (K + 1) + i) * 3;
      Qf[o] = float(p.x), Qf[o + 1] = float(p.y), Qf[o + 2] = float(p.z);
      lo.min(p);
      hi.max(p);
    }
  const Doubles Q(Qf.begin(), Qf.end());
  List<int> tris;
  const auto inBox = [&](int o) { return P[o] > lo.x - 0.01 && P[o] < hi.x + 0.01 && P[o + 1] > lo.y - 0.01 && P[o + 1] < hi.y + 0.01 && P[o + 2] > lo.z - 0.01 && P[o + 2] < hi.z + 0.01; };
  for (int i = 0; i < stations - 1; i++)
    for (int j = 0; j < m; j++) {
      const int a = (i * m + j) * 3, b = (i * m + ((j + 1) % m)) * 3, e = a + m * 3, f = b + m * 3;
      if (!(inBox(a) || inBox(b) || inBox(e) || inBox(f))) continue;
      tris.insert(tris.end(), {a, b, e, b, f, e});
    }
  const int corners = static_cast<int>(tris.size());
  // each triangle's box, to turn most of them away cheaply
  Doubles box(corners * 2);
  for (int q = 0; q < corners; q += 3)
    for (int k = 0; k < 3; k++) {
      const double a = P[tris[q] + k], b = P[tris[q + 1] + k], e = P[tris[q + 2] + k];
      box[q * 2 + k] = min(a, b, e);
      box[q * 2 + 3 + k] = max(a, b, e);
    }
  Doubles out;
  const double len = abs(leg.length);
  // stop a hair past the surface, so no gap can show
  const double past = (sign(t1 - t0) * 0.0008) / len;
  for (int j = 0; j < n; j++) {
    double found = t1;
    for (int i = 0; i < K; i++) {
      const int o = (j * (K + 1) + i) * 3;
      const double ox = Q[o], oy = Q[o + 1], oz = Q[o + 2];
      const double dx = Q[o + 3] - ox, dy = Q[o + 4] - oy, dz = Q[o + 5] - oz;
      double best = 2;
      const double x0 = min(ox, ox + dx), x1 = max(ox, ox + dx);
      const double y0 = min(oy, oy + dy), y1 = max(oy, oy + dy);
      const double z0 = min(oz, oz + dz), z1 = max(oz, oz + dz);
      for (int q = 0; q < corners; q += 3) {
        const int o2 = q * 2;
        if (box[o2] > x1 || box[o2 + 3] < x0 || box[o2 + 1] > y1 || box[o2 + 4] < y0 || box[o2 + 2] > z1 || box[o2 + 5] < z0) continue;
        const int a = tris[q], b = tris[q + 1], e = tris[q + 2];
        // Möller–Trumbore, on the segment
        const double e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2];
        const double e2x = P[e] - P[a], e2y = P[e + 1] - P[a + 1], e2z = P[e + 2] - P[a + 2];
        const double px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
        const double det = e1x * px + e1y * py + e1z * pz;
        if (abs(det) < 1e-14) continue;
        const double inv = 1 / det;
        const double sx = ox - P[a], sy = oy - P[a + 1], sz = oz - P[a + 2];
        const double u = (sx * px + sy * py + sz * pz) * inv;
        if (u < 0 || u > 1) continue;
        const double qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
        const double v = (dx * qx + dy * qy + dz * qz) * inv;
        if (v < 0 || u + v > 1) continue;
        const double w = (e2x * qx + e2y * qy + e2z * qz) * inv;
        if (w >= 0 && w <= 1 && w < best) best = w;
      }
      if (best <= 1) {
        found = clamp(t0 + ((t1 - t0) * (i + best)) / K + past, min(t0, t1), max(t0, t1));
        break;
      }
    }
    out.push_back(found);
  }
  return out;
}

/**
 * The root of a bare arm that lies on the torso and is not sewn to it (the torso is covered there, or the build is
 * one that is thinned): its weights go from the torso's to its own over a few centimetres from the torso's skin, so
 * the join stays closed when the arm moves. `warp` only measures: the chest comes out to meet the arm (`Anatomy`).
 */
class RootOnTorso {
 public:
  RootOnTorso(Ctx& c, const ShoulderSkin& shoulder) : d(c.d), torso(c.t.torso), shoulder(shoulder) {}
  /** Switched off while an arm is drawn whose root is under a garment. */
  bool on = true;
  void warp(const Vec3& p) {
    last = 1;
    if (!on || abs(p.x) > d.shX + 0.07) return;
    last = hyp(p.y - d.shoulderY, p.z) < 1e-5 ? -1 : torsoField(torso, p);
  }
  void skin(Skin& s, const Vec3& p) const {
    if (last >= 1) return;
    // (sooner under the arm than over it)
    const double dy = p.y - d.shoulderY, q = hyp(dy, p.z);
    const double w = 1 - smoothstep(0, 0.034 - 0.01 * max(0, q > 1e-6 ? -dy / q : 0), last);
    if (w <= 0) return;
    Skin tw{};
    shoulder.trunk(p, tw);
    for (int i = 0; i < BONE_COUNT; i++) s[i] = float(double(s[i]) * (1 - w) + double(tw[i]) * w);
  }

 private:
  const Dims& d;
  const Tube& torso;
  const ShoulderSkin& shoulder;
  // how far outside the torso the vertex just measured is (1: too far to matter, -1: on the arm's own axis)
  double last = 1;
};

/** The bony bumps either side of an ankle. */
Fn<void(Vec3&)> malleoli(const Dims& d, double sgn) {
  const double cx = d.hipX * sgn, ankleY = d.ankleY;
  return [=](Vec3& p) {
    if (abs(p.y - ankleY) > 0.05) return;
    const double dx = (p.x - cx) * sgn;
    const double outer = exp(-pow(p.y - ankleY + 0.008, 2) / (0.013 * 0.013) - pow(p.z + 0.006, 2) / (0.014 * 0.014)) * smoothstep(0.012, 0.03, dx);
    const double inner = exp(-pow(p.y - ankleY - 0.002, 2) / (0.013 * 0.013) - (p.z * p.z) / (0.014 * 0.014)) * smoothstep(0.012, 0.03, -dx);
    p.x += sgn * (0.0055 * outer - 0.005 * inner);
  };
}

/** What the skin has over a leg's tube, or over the bare rings of it (`whole`), which the trunk's grid is laid on. */
Fn<void(Vec3&)> legForm(const Dims& d, const BodyParams& P, double sgn, bool whole = false) {
  return [a = legAnatomy(d, P, sgn, whole), b = malleoli(d, sgn)](Vec3& p) { a(p), b(p); };
}

TubeName tubeOn(const char* name, Side side) { return tubeOf(Str(name) + letter(side)); }

}  // namespace

HeadGrid buildBody(Ctx& c, const FaceOptions& face, const List<Cover>& covers) {
  const Tubes& t = c.t;
  const Dims& d = c.d;
  const BodyParams& P = c.rig.params;
  const Str skin = "skin";
  const auto draw = [&](TubeName name, double rows, const Warp& warp, const Opt<int>& cols) {
    for (const auto& [from, to] : visible(covers, name)) c.loft(skin, t[name], {.from = from, .to = to, .rows = rows, .cols = cols, .warp = warp});
  };

  const double belt = t.torso.m("belt");
  const Anatomy form(c);
  // (close together where the neck turns out into the head)
  const double throat = t.torso.m("neckTop", -0.055);
  const Nape nape = napeBlend(c, throat);
  const NapeBare bareNeck = [&](Vec3& p, double th, double tt) {
    p = t.torso.pos(min(1, tt), th);
    p.y += max(0, tt - 1) * t.torso.length;
    form.warp(p, th, min(1, tt));
  };
  const Warp torsoWarp = [&](Vec3& p, double, double th, double tt) { tt > throat ? nape.place(p, th, tt, bareNeck) : form.warp(p, th, tt); };
  // The skin of the shoulder hangs partly from the upper arm, more so the further
  // out it is, and the skin of the hip from the thigh. The torso and a bare limb
  // take their weights from these fields, so where they meet they move as one skin in any pose.
  const ShoulderSkin shSkin = shoulderSkin(c);
  const HipSkin& hip = c.hip();
  const auto torsoWeights = [&](Skin& s, const Vec3& p) { shSkin.torso(s, p), hip.torso(s, p), nape.skin(s, p); };
  const auto torsoRows = [&](double tt) -> double { return tt < belt ? 100 : tt < throat ? 135 : 180; };
  const List<V2> torsoSpans = visible(covers, TubeName::torso);
  struct Both { List<V2> L, R; const List<V2>& operator[](Side s) const { return s == Side::L ? L : R; } };
  const Both legSpans{visible(covers, TubeName::legL), visible(covers, TubeName::legR)};
  const auto bareFeet = [bareL = wholly(visible(covers, TubeName::footL)), bareR = wholly(visible(covers, TubeName::footR))](Side s) { return s == Side::L ? bareL : bareR; };
  // in a fine build a bare foot stops short of its toes, and its front is their skin
  const Opt<ToeCut> toeEnd = c.detail >= HAND_FINE ? Opt<ToeCut>(toeCut(c)) : std::nullopt;
  Lower low = lower(c, {
    .n = static_cast<int>(max(4, round(double(c.n(88)) / 2))),
    .rows = torsoRows,
    .warp = [&](Vec3& p, double th, double tt) { torsoWarp(p, 0, th, tt); },
    .skin = [&](Skin& s, const Vec3& p) { shSkin.torso(s, p); },
    .soft = [&](Vec3& p) { form.soft(p); },
    .hip = hip,
    .leg = legForm(d, P, 1, true),
    .foot = bareFoot(c, 1),
    .toes = toeEnd ? Opt<double>(toeEnd->t) : std::nullopt,
  });
  // Bare from the waist to below the crotch, the trunk and the legs are one skin: the torso's stretch that reaches
  // the crotch is drawn with both legs as far down as both are on show. Where something is worn over the join,
  // each is drawn by itself as far as it shows, as what is worn there is.
  const auto reaches = [&](const List<V2>& g) { return !g.empty() && g[0][0] < 1e-3 && g[0][1] > low.below + 0.02; };
  const bool joined = !torsoSpans.empty() && torsoSpans[0][0] < 1e-3 && t.torso.sOf(torsoSpans[0][1]) > d.hipY + 0.09 && reaches(legSpans.L) && reaches(legSpans.R);
  const auto legEnd = [&](Side s, double to) { return Shown{.to = to, .foot = to > 1 - 1e-3 && bareFeet(s)}; };
  // The body is one skin: an arm is sewn to the trunk it comes out of, a hand to its forearm and a foot to its toes
  // (`weld`). In a build that is thinned to a budget afterwards each still lies on the other, and the weld is made in
  // what is left of them. `under`: what of the one is inside the other; `again`: the ring's first point a second
  // time, where its grid closes.
  Sink& sink = c.m(skin);
  const bool sewn = !c.headDetail;
  // (muscle is broad and low: in a flat light it is the paint in its hollows that shows it)
  sink.relief = 1.5;
  const auto sew = [&](const List<int>& ring, Stretch& on, const Fn<bool(const Vec3&)>& under, Opt<int> second = {}) {
    const int again = second.value_or(ring.back() + 1);
    on.to -= weld(sink, ring, on.from, on.to, under, !sewn);
    for (int k = 0; k < 3; k++) sink.nor[again * 3 + k] = sink.nor[ring[0] * 3 + k];
  };
  const auto corners = [&] { return static_cast<int>(sink.idx.size()); };
  /** The last grid drawn, and a row of it without the point its seam has twice. */
  struct Last { int base, R, C; };
  const auto lastGrid = [&] {
    const size_t n = sink.grids.size();
    return Last{sink.grids[n - 3], sink.grids[n - 2], sink.grids[n - 1]};
  };
  const auto rowOf = [](const Last& g, int i) {
    List<int> row;
    for (int j = 0; j < g.C - 1; j++) row.push_back(g.base + i * g.C + j);
    return row;
  };
  Stretch trunk{corners(), 0};
  const size_t first = sink.pos.size();
  const double legsDone = joined ? low.trunk(sink, torsoSpans[0][1], legEnd(Side::L, legSpans.L[0][1]), legEnd(Side::R, legSpans.R[0][1])) : 0;
  for (size_t i = joined ? 1 : 0; i < torsoSpans.size(); i++)
    c.loft(skin, t.torso, {.from = torsoSpans[i][0], .to = torsoSpans[i][1], .rows = torsoRows, .cols = 88, .warp = torsoWarp, .skin = [&](Skin& s, double, double, double, const Vec3& p) { torsoWeights(s, p); }});
  trunk.to = corners();
  for (size_t i = first; i < sink.pos.size(); i += 3) {
    Vec3 n(sink.nor[i], sink.nor[i + 1], sink.nor[i + 2]);
    const double k = nape.light(n, Vec3(sink.pos[i], sink.pos[i + 1], sink.pos[i + 2]));
    if (k > 0) sink.nor[i] = n.x, sink.nor[i + 1] = n.y, sink.nor[i + 2] = n.z, sink.even.emplace_back(int(i / 3), k);
  }
  // an arm whose root is on show starts exactly where it comes out of the torso
  /** The rows the torso is drawn with between two heights, where all of that stretch is on show. */
  const auto torsoGrid = [&](double y0, double y1) -> Opt<Doubles> {
    const V2* span = nullptr;
    for (const V2& s : torsoSpans) if (t.torso.sOf(s[0]) <= y0 + 2e-3 && t.torso.sOf(s[1]) >= y1 - 2e-3) { span = &s; break; }
    if (!span) return {};
    const Doubles rows = t.torso.stations((*span)[0], (*span)[1], [&](double tt) { return torsoRows(tt) * c.detail; });
    Doubles out;
    const int n = static_cast<int>(rows.size());
    for (int i = 0; i < n; i++) {
      const double y = t.torso.sOf(rows[i]);
      const double yPrev = t.torso.sOf(rows[max(0, i - 1)]);
      const double yNext = t.torso.sOf(rows[min(n - 1, i + 1)]);
      if (max(y, yPrev, yNext) >= y0 - 0.05 && min(y, yPrev, yNext) <= y1 + 0.05) out.push_back(rows[i]);
    }
    return out;
  };
  /** Where a limb runs into what comes after it: how far along, column by column, and the bone of that. */
  struct Ends { Doubles t; Bone bone; };
  // (`form`: what of `warp` gives the limb its shape)
  const auto drawLimb = [&](TubeName name, double split, const Opt<Doubles>& joined, const Warp& warp, int cols, RootOnTorso& root, const Opt<Ends>& end, const Warp& form) -> List<int> {
    const Tube& tube = t[name];
    /** The ring the limb ends in, where it runs into what `end` is of. */
    List<int> last;
    const double len = abs(tube.length);
    const int n = c.n(cols);
    const auto col = [=](double theta) { return (toInt(round((theta / (PI * 2)) * n)) % n + n) % n; };
    const auto density = [&](double tt) { return (tt < split ? 170 : 110) * c.detail; };
    for (const auto& span : visible(covers, name)) {
      const double from = span[0], to = span[1];
      const bool cutHere = joined && from <= 1e-3 && to >= split + 0.05;
      const bool endHere = end && to > 1 - 1e-3;
      // under a garment that covers its root the limb keeps the tube's own shape and weights, as the garment does
      root.on = from <= 1e-3;
      if (!cutHere && !endHere) {
        c.loft(skin, tube, {.from = from, .to = to, .rows = [=](double tt) -> double { return tt < split ? 170 : 110; }, .cols = cols, .warp = warp, .skin = [&](Skin& s, double, double, double, const Vec3& p) { root.skin(s, p); }});
        continue;
      }
      Doubles cut;
      if (cutHere) {
        // each column starts on the torso's skin as drawn, traced in from where the limb is surely clear of it
        const Doubles raw = entry(tube, warp, split, 0, 16, n, t.torso, torsoWarp, *joined, c.n(88));
        // Where the two surfaces run into each other at a tangent the crossing is ill-defined and
        // jumps from column to column: no column may start later than the median of its neighbours.
        for (int j = 0; j < n; j++) {
          double near[5];
          for (int k = -2; k <= 2; k++) near[k + 2] = raw[(j + k + n) % n];
          std::stable_sort(near, near + 5);
          cut.push_back(min(raw[j], near[2]));
        }
        // Sewn to the torso, a column may start further out than where it meets it, and the band covers what is
        // between: none starts so much deeper than the one beside it that the edge would run along the limb in a flap.
        if (sewn) {
          const V4 r = tube.ring(split).r;
          const double most = (1.25 * PI * (r[0] + r[1] + r[2] + r[3])) / n / len;
          for (const int way : {1, n - 1}) for (int k = 0, j = 0; k < 2 * n; k++, j = (j + way) % n) cut[(j + way) % n] = max(cut[(j + way) % n], cut[j] - most);
        }
      }
      const auto sk = [&](Skin& s, double, double theta, double tt, const Vec3& p) {
        const int j = col(theta);
        if (cutHere) shSkin.arm(s, p);
        else root.skin(s, p);
        if (endHere) {
          // the far edge is held by what it runs into
          const double w = 1 - smoothstep(0, 0.03, (end->t[j] - tt) * len);
          if (w > 0) {
            for (int i = 0; i < BONE_COUNT; i++) s[i] = float(double(s[i]) * (1 - w));
            s[end->bone] = float(double(s[end->bone]) + w);
          }
        }
      };
      // rows: close together from the root to `split`, then at the tube's own stations
      const auto mean = [&](const Doubles& v) {
        double sum = 0;
        for (const double x : v) sum += x;
        return sum / n;
      };
      const double a0 = cutHere ? mean(cut) : from;
      const double b0 = endHere ? mean(end->t) : to;
      Doubles ks;
      double first = a0;
      if (cutHere) {
        const int nRoot = static_cast<int>(max(6, round((split - a0) * 190 * c.detail)));
        for (int i = 0; i < nRoot; i++) ks.push_back(((split - a0) / (b0 - a0)) * (double(i) / nRoot));
        first = split;
      }
      for (const double st : tube.stations(first, b0, density)) ks.push_back(clamp((st - a0) / (b0 - a0), 0, 1));
      LoftOpts o{.cols = cols, .ks = ks, .warp = warp, .skin = sk};
      if (cutHere) o.from = [&](double theta) { return cut[col(theta)]; };
      else o.from = from;
      if (endHere) o.to = [&](double theta) { return end->t[col(theta)]; };
      else o.to = to;
      c.loft(skin, tube, o);
      const Last g = lastGrid();
      if (cutHere) sew(rowOf(g, 0), trunk, within(tube, form, 0.0015));
      if (endHere) last = rowOf(g, g.R - 1);
    }
    return last;
  };
  // a limb that is missing ends in a closed stump; an arm's shows in the cuff of a sleeve, a leg's is under the cloth closed over it
  const auto closeStump = [&](TubeName name, const Warp& warp, int cols, int round) {
    const Stump* st = nullptr;
    for (const Stump& x : c.stumps) if (x.tube == &t[name]) { st = &x; break; }
    if (!st) return;
    const List<V2> seen = visible(covers, name);
    if (!std::any_of(seen.begin(), seen.end(), [&](const V2& v) { return v[0] < st->t - 1e-3 && v[1] > st->t - 2e-3; })) {
      if (st->limb == "leg") return;
      c.loft(skin, t[name], {.from = st->t - 0.07 / abs(st->tube->length), .to = st->t, .rows = 84, .cols = cols, .warp = warp});
    }
    stumpCap(c.m(skin), *st, {.warp = warp}, round);
  };
  const Warp floor = [](Vec3& p, double, double, double) {
    if (p.y < 0) p.y = 0;
  };
  const auto allHand = [&](Side s) { return wholly(visible(covers, tubeOn("hand", s))); };
  for (const Side s : SIDES) {
    const double sgn = s == Side::L ? 1 : -1;
    // arms and legs grow out of the torso: dense rows where they leave it
    const TubeName armName = tubeOn("arm", s), handName = tubeOn("hand", s), footName = tubeOn("foot", s);
    const Tube &armTube = t[armName], &handTube = t[handName];
    RootOnTorso armRoot(c, shSkin);
    const Warp armForm = [a = armAnatomy(d, P, sgn)](Vec3& p, double, double, double) { a(p); };
    const Warp armWarp = [&](Vec3& p, double k, double th, double tt) { armForm(p, k, th, tt), armRoot.warp(p); };
    // above a bare hand the forearm stops where it goes under the hand's skin
    const List<V2> hand = visible(covers, handName);
    Opt<Ends> wrist;
    if (!hand.empty() && hand[0][0] < 1e-3)
      wrist = Ends{entry(armTube, armWarp, armTube.m("wrist", -0.05), 1, 8, c.n(40), handTube, {}, handTube.stations(0, 1, 150 * c.detail), c.n(28)), s == Side::L ? LeftHand : RightHand};
    const List<int> cuff = drawLimb(armName, 0.24, torsoGrid(d.shoulderY - 0.09, d.shoulderY + 0.07), armWarp, 40, armRoot, wrist, armForm);
    closeStump(armName, armWarp, 40, c.n(40));
    // a hand bare from wrist to fingertips is one skin of its own; under a glove or a stump it is the tube as far as it shows
    Stretch palm{corners(), 0};
    if (allHand(s)) bareHand(c, skin, Str("nail"), s, c.has("gloves", "onhand"));
    const int palmAt = static_cast<int>(sink.grids.size() / 3);
    if (!allHand(s) || c.detail < HAND_FINE) draw(handName, 150, {}, 28);
    for (int g = palmAt; g < static_cast<int>(sink.grids.size() / 3); g++) sink.firm.push_back(g);
    palm.to = corners();
    if (!cuff.empty()) sew(cuff, palm, within(armTube, armForm, 0.0015));
    // what of a leg the trunk's grid has not drawn; a shin runs on into a bare foot as one skin
    bool footDone = joined && legsDone == 1;
    for (size_t i = 0; i < legSpans[s].size(); i++) {
      const auto [from, to] = legSpans[s][i];
      if (joined && !i && legsDone >= to - 1e-3) continue;
      const bool withFoot = to > 1 - 1e-3 && bareFeet(s);
      low.leg(sink, sgn, joined && !i ? legsDone : from, to, withFoot);
      footDone = footDone || withFoot;
    }
    closeStump(tubeOn("leg", s), [a = legForm(d, P, sgn)](Vec3& p, double, double, double) { a(p); }, 36, low.n);
    if (bareFeet(s)) {
      // a whole bare foot gets toes; under a leg that is covered to its end it is the foot's tube by itself
      Opt<End> end = s == Side::L ? low.ends.L : low.ends.R;
      if (!footDone) {
        c.loft(skin, t[footName], {.from = 0, .to = toeEnd ? toeEnd->t : 1, .rows = [](double tt) -> double { return tt < 0.36 ? 90 : 26; }, .cols = 40, .warp = [a = bareFoot(c, sgn)](Vec3& p, double, double, double) { a(p); }});
        const Last g = lastGrid();
        end = End{rowOf(g, g.R - 1), g.base + g.R * g.C - 1};
      }
      if (toeEnd && end) {
        Stretch box = toeBox(c, skin, s);
        sew(end->ring, box, toeEnd->behind, end->again);
      } else toes(c, skin, s, sgn);
    } else draw(footName, 14, floor, {});
  }

  // ---- thumbs (only when the hand itself is visible) --------------------------
  for (const Side side : SIDES) {
    const double sgn = side == Side::L ? 1 : -1;
    const List<V2> vis = visible(covers, tubeOn("hand", side));
    if (vis.empty() || vis[0][0] > 0.2) continue;
    if (allHand(side)) continue;
    thumb(c, skin, sgn, 0);
    fingers(c, skin, sgn, 0);
  }

  HeadGrid grid = buildHeadGrid(c, face);
  drawHead(c, grid);
  grid.hairs.reset();
  if (c.combed) faceHairs(c, grid, face);
  if (c.facet) faceShards(c, grid, face);
  if (!c.hideEars()) for (const double sgn : {1, -1}) drawEar(c, sgn);
  return grid;
}

void thumb(Ctx& c, const Str& channel, double sgn, double grow) { finger(c, channel, sgn, Finger::Thumb, grow); }

void fingers(Ctx& c, const Str& channel, double sgn, double grow) {
  for (const Finger f : FINGERS) if (f != Finger::Thumb) finger(c, channel, sgn, f, grow);
}

void finger(Ctx& c, const Str& channel, double sgn, Finger name, double grow) {
  const FingerLayout& L = c.rig.fingers[name];
  const bool left = sgn > 0, isThumb = name == Finger::Thumb;
  const auto [l0, l1, l2] = L.len;
  const double total = l0 + l1 + l2;
  const double r0 = L.radius;
  // stations along the finger (distance from the knuckle) and their radii
  List<V2> st;
  const auto add = [&](double s, double r) { st.push_back({s, r + grow}); };
  if (isThumb) {
    // the ball of the thumb: a wide root that runs into the palm instead of sticking out of it
    add(-0.013 * (r0 / 0.0115), r0 * 1.22);
    add(0, r0 * 1.44);
    add(l0 * 0.24, r0 * 1.34);
    add(l0 * 0.5, r0 * 1.12);
  } else {
    add(-0.014 * (r0 / 0.0086), r0 * 1.12);
    add(0, r0 * 1.1);
    add(l0 * 0.5, r0 * 0.98);
  }
  add(l0 - r0 * 0.5, r0 * 1.0);
  add(l0, r0 * 1.05);
  add(l0 + r0 * 0.5, r0 * 0.97);
  add(l0 + l1 * 0.55, r0 * 0.9);
  add(l0 + l1, r0 * 0.95);
  add(l0 + l1 + l2 * 0.4, r0 * 0.86);
  const double rt = r0 * 0.8 + grow;
  const double tc = total - r0 * 0.8;
  add(tc, rt);
  for (const double k : {0.45, 0.75, 0.93}) st.push_back({tc + rt * k, rt * sqrt(1 - k * k)});
  List<Vec3> pts;
  List<Skin> skins;
  const Bone hand = left ? LeftHand : RightHand;
  const Bone b0 = fingerBone(left, name, Phalanx::Proximal), b1 = fingerBone(left, name, Phalanx::Intermediate), b2 = fingerBone(left, name, Phalanx::Distal);
  for (const auto& [s, r] : st) {
    Vec3 p = L.base.clone().addScaledVector(L.dir, s);
    p.x *= sgn;
    pts.push_back(p);
    Skin w{};
    const double a = smoothstep(-0.007, 0.006, s);
    const double b = smoothstep(l0 - 0.006, l0 + 0.006, s);
    const double d2 = smoothstep(l0 + l1 - 0.005, l0 + l1 + 0.005, s);
    w[hand] = float(1 - a);
    w[b0] = float(a * (1 - b));
    w[b1] = float(a * b * (1 - d2));
    w[b2] = float(a * b * d2);
    skins.push_back(w);
  }
  const int n = static_cast<int>(st.size());
  const auto at = [=](double f) { return static_cast<int>(min(n - 1, max(0, round(f * (n - 1))))); };
  // slightly flattened, like a real finger
  sweep(c.m(channel), pts, [&, l0 = l0](double f) { return Girth(st[at(f)][1] * (isThumb ? 0.8 + 0.12 * smoothstep(0, l0 * 0.6, st[at(f)][0]) : 0.92), st[at(f)][1] * 1.04); }, [&](const Vec3&, double f) { return skins[at(f)]; },
        {.cols = static_cast<int>(max(6, round(12 * c.detail))), .caps = true, .up = Vec3(0, 1, 0)});
}

Fn<void(Vec3& p, double theta, double t)> skinForm(Ctx& c, TubeName tube) {
  const std::string_view name = TUBE_NAMES[static_cast<int>(tube)];
  if (tube == TubeName::torso) return [form = std::make_shared<const Anatomy>(c)](Vec3& p, double theta, double t) { form->warp(p, theta, t); };
  const double sgn = endsWith(name, "R") ? -1 : 1;
  if (startsWith(name, "arm")) return [a = armAnatomy(c.d, c.rig.params, sgn)](Vec3& p, double, double) { a(p); };
  if (startsWith(name, "leg")) return [a = legForm(c.d, c.rig.params, sgn)](Vec3& p, double, double) { a(p); };
  return [](Vec3&, double, double) {};
}

}  // namespace fx::body
