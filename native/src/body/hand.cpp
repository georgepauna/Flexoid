#include "hand.h"

#include "../core/math.h"
#include "../parts/types.h"

namespace fx::body {
using parts::Ctx;
namespace {

// a coarse build's: thinned to its four corners (`fingerGrid`) a finger is the box inside its form, and that of a round one is a blade
constexpr double COARSE_SQUARE = 4.5;
// (squarer than round: a finger has a back, two sides and a pad)
constexpr double FINGER_SQUARE = 2.5;
// how far under the palm tube's skin the root of a coarse finger keeps, in finger radii
constexpr double ROOT_UNDER = 0.35;

using Share = std::pair<const Skin*, double>;
Skin blend(const List<Share>& parts) {
  Skin out{};
  for (const auto& [s, k] : parts) for (int b = 0; b < BONE_COUNT; b++) out[b] = float(double(out[b]) + double((*s)[b]) * k);
  return out;
}

}  // namespace

V3 FingerForm::at(double s) const {
  if (s <= K[0][0]) return {K[0][1] * r, K[0][2] * r, K[0][3] * r};
  for (size_t i = 1; i < K.size(); i++)
    if (s <= K[i][0]) {
      const V4 &a = K[i - 1], &b = K[i];
      const double u = smoothstep(a[0], b[0], s);
      return {(a[1] + (b[1] - a[1]) * u) * r, (a[2] + (b[2] - a[2]) * u) * r, (a[3] + (b[3] - a[3]) * u) * r};
    }
  // the round of the tip
  const double tc = total - 0.8 * r;
  const V4& last = K.back();
  const double k = sqrt(max(0, 1 - pow(min(1, (s - tc) / (0.8 * r)), 2)));
  return {last[1] * r * k, last[2] * r * k, last[3] * r * k};
}
Vec3 FingerForm::on(double s, double a, double lift) const {
  const auto [w, top, pad] = at(s);
  const double ca = cos(a), sa = sin(a);
  const double y = (ca >= 0 ? top + lift : -(pad + lift)) * pow(abs(ca), pw), z = (w + lift) * sign(sa) * pow(abs(sa), pw);
  return base.clone().addScaledVector(dir, s).addScaledVector(up, y).addScaledVector(side, z);
}

FingerForm fingerForm(const Rig& rig, Finger name, double sgn, bool fit, const Fn<V2(double)>& under, double square) {
  const FingerLayout& L = rig.fingers[name];
  const auto [l0, l1, l2] = L.len;
  const double r = L.radius, total = l0 + l1 + l2;
  const bool isThumb = name == Finger::Thumb;
  Vec3 base = L.base, dir = L.dir;
  base.x *= sgn;
  dir.x *= sgn;
  Vec3 up = isThumb ? Vec3(-0.3 * sgn, 0.6, 0.74) : Vec3(0, 1, 0);
  up.addScaledVector(dir, -up.dot(dir)).normalize();
  const Vec3 side = Vec3().crossVectors(dir, up).multiplyScalar(sgn).normalize();
  // [where, half width, back, pad], the last three in finger radii
  List<V4> K;
  if (isThumb)
    K = {
      // the ball of the thumb, which the palm's own skin runs into
      {0.24 * l0, 1.4, 1.05, 1.5}, {0.6 * l0, 1.3, 1.02, 1.6}, {0.96 * l0, 1.06, 1.06, 1.1},
      {l0 + 0.3 * r, 1.04, 1.14, 0.94}, {l0 + 0.5 * l1, 0.84, 0.82, 0.98}, {l0 + l1 - 0.55 * r, 0.86, 0.84, 0.84},
      {l0 + l1, 0.98, 1.0, 0.78}, {l0 + l1 + 0.34 * l2, 0.96, 0.78, 1.02}, {l0 + l1 + 0.66 * l2, 0.9, 0.7, 0.98}, {total - 0.8 * r, 0.76, 0.6, 0.84},
    };
  else
    K = {
      // the knuckle stands out of the back of the hand, with a pad under it on the palm; the fingers part at the web
      {-2 * r, 1.0, 1.62, 1.34}, {-1.0 * r, 1.04, 1.8, 1.62}, {-0.1 * r, 1.08, 2.02, 1.72}, {1.25 * r, 1.02, 1.1, 1.0}, {0.5 * l0 + 0.3 * r, 0.94, 0.88, 1.08}, {l0 - 0.75 * r, 0.93, 0.9, 0.88},
      {l0, 1.08, 1.2, 0.78}, {l0 + 0.75 * r, 0.9, 0.88, 0.86}, {l0 + 0.5 * l1, 0.84, 0.78, 0.98}, {l0 + l1 - 0.6 * r, 0.84, 0.8, 0.8},
      {l0 + l1, 0.94, 0.96, 0.72}, {l0 + l1 + 0.32 * l2, 0.84, 0.72, 0.98}, {l0 + l1 + 0.64 * l2, 0.78, 0.64, 0.94}, {total - 0.8 * r, 0.66, 0.54, 0.78},
    };
  // under a glove that leaves the fingers bare, nothing stands further out than the hand the glove is cut for
  if (fit)
    for (V4& k : K)
      if (k[0] < (isThumb ? 0.98 : 0.9) * l0) {
        const bool knuckle = !isThumb && k[0] < 0;
        k[1] = min(k[1], knuckle ? 1.08 : isThumb ? 0.98 : 1);
        k[2] = min(k[2], knuckle ? 1.5 : isThumb ? 0.98 : 1.02);
        k[3] = min(k[3], knuckle ? 1.45 : isThumb ? 0.98 : 1.02);
      }
  // on the palm tube of a coarse build (`under`: how far the tube's back and its underside stand off the finger's line) a
  // root keeps under the tube's skin by what thinning takes off that: a knuckle that stands out of a palm thinned to a
  // plate is a thorn on the back of the hand, and more of one when the finger closes
  if (under && !isThumb)
    for (V4& k : K)
      if (k[0] < 0) {
        const V2 over = under(k[0]);
        k[2] = min(k[2], max(0.8, over[0] / r - ROOT_UNDER));
        k[3] = min(k[3], max(0.8, over[1] / r - ROOT_UNDER));
      }
  return {.name = name, .base = base, .dir = dir, .up = up, .side = side, .r = r, .len = L.len, .total = total, .K = std::move(K), .pw = 2 / square};
}

int Cage::add(const Vec3& at, const Skin& skin) {
  p.push_back(at);
  w.push_back(skin);
  return static_cast<int>(p.size()) - 1;
}

namespace {
/** An edge by its two ends, whichever comes first. */
struct EdgeKey {
  int64_t N;
  int64_t operator()(int a, int b) const { return a < b ? a * N + b : b * N + a; }
};
}  // namespace

Cage& Cage::orient() {
  const EdgeKey key{static_cast<int64_t>(p.size())};
  std::unordered_map<int64_t, List<int>> at;
  for (size_t i = 0; i < f.size(); i++) for (size_t k = 0; k < f[i].size(); k++) at[key(f[i][k], f[i][(k + 1) % f[i].size()])].push_back(static_cast<int>(i));
  const auto goes = [](const List<int>& f, int a, int b) {
    for (size_t k = 0; k < f.size(); k++) if (f[k] == a && f[(k + 1) % f.size()] == b) return true;
    return false;
  };
  std::vector<uint8_t> seen(f.size());
  for (size_t s = 0; s < f.size(); s++) {
    if (seen[s]) continue;
    seen[s] = 1;
    for (List<int> todo = {static_cast<int>(s)}; !todo.empty();) {
      const List<int>& face = f[todo.back()];
      todo.pop_back();
      for (size_t k = 0; k < face.size(); k++) {
        const int a = face[k], b = face[(k + 1) % face.size()];
        for (const int j : at.at(key(a, b))) {
          if (seen[j]) continue;
          seen[j] = 1;
          if (goes(f[j], a, b)) std::reverse(f[j].begin(), f[j].end());
          todo.push_back(j);
        }
      }
    }
  }
  // (six times its volume, from fans of every face)
  double vol = 0;
  for (const List<int>& face : f) for (size_t k = 1; k + 1 < face.size(); k++) vol += Vec3().crossVectors(p[face[k]], p[face[k + 1]]).dot(p[face[0]]);
  if (vol < 0) for (List<int>& face : f) std::reverse(face.begin(), face.end());
  return *this;
}

Cage Cage::smooth(double keep) const {
  Cage out;
  const EdgeKey key{static_cast<int64_t>(p.size())};
  // a point for every face
  List<int> facePt;
  for (const List<int>& face : f) {
    const double n = static_cast<double>(face.size());
    Vec3 mid;
    List<Share> shares;
    for (const int i : face) {
      mid.add(p[i]);
      shares.push_back({&w[i], 1 / n});
    }
    facePt.push_back(out.add(mid.divideScalar(n), blend(shares)));
  }
  struct Edge { int a, b; List<int> faces; int pt = -1; };
  List<Edge> edges;
  std::unordered_map<int64_t, int> edgeOf;
  struct Around { List<int> faces, edges; };
  List<Around> around(p.size());
  for (size_t i = 0; i < f.size(); i++) {
    const List<int>& face = f[i];
    for (size_t k = 0; k < face.size(); k++) {
      const int a = face[k], b = face[(k + 1) % face.size()];
      const auto [found, fresh] = edgeOf.try_emplace(key(a, b), static_cast<int>(edges.size()));
      const int e = found->second;
      if (fresh) {
        edges.push_back({a, b, {}, -1});
        around[a].edges.push_back(e);
        around[b].edges.push_back(e);
      }
      edges[e].faces.push_back(static_cast<int>(i));
      around[a].faces.push_back(static_cast<int>(i));
    }
  }
  // one for every edge: the middle of its ends and of the two faces' points
  for (Edge& e : edges) {
    Vec3 mid = p[e.a].clone().add(p[e.b]).multiplyScalar(0.5);
    if (e.faces.size() == 2) {
      const int f0 = facePt[e.faces[0]], f1 = facePt[e.faces[1]];
      mid.multiplyScalar(0.5).addScaledVector(out.p[f0], 0.25).addScaledVector(out.p[f1], 0.25);
      e.pt = out.add(mid, blend({{&w[e.a], 0.25}, {&w[e.b], 0.25}, {&out.w[f0], 0.25}, {&out.w[f1], 0.25}}));
    } else e.pt = out.add(mid, blend({{&w[e.a], 0.5}, {&w[e.b], 0.5}}));
  }
  // and every point moved towards its neighbours
  List<int> moved;
  for (size_t i = 0; i < p.size(); i++) {
    const auto& [faces, es] = around[i];
    const double n = static_cast<double>(es.size());
    if (es.size() < 3 || faces.size() != es.size()) {
      moved.push_back(out.add(p[i], w[i]));
      continue;
    }
    Vec3 q, r;
    List<Share> qw;
    const double k = 1 / n;
    for (const int face : faces) {
      q.addScaledVector(out.p[facePt[face]], k / n);
      qw.push_back({&out.w[facePt[face]], k / n});
    }
    for (const int e : es) {
      const Edge& o = edges[e];
      const int next = o.a == static_cast<int>(i) ? o.b : o.a;
      r.addScaledVector(p[next], k / n).addScaledVector(p[i], k / n);
      qw.push_back({&w[next], k / n});
      qw.push_back({&w[i], k / n});
    }
    qw.push_back({&w[i], (n - 3) / n});
    const Skin own = blend(qw);
    moved.push_back(out.add(q.add(r).addScaledVector(p[i], (n - 3) / n), own));
  }
  if (keep > 0) {
    List<Vec3> back;
    for (size_t i = 0; i < p.size(); i++) back.push_back(p[i].clone().sub(out.p[moved[i]]).multiplyScalar(keep));
    for (size_t i = 0; i < p.size(); i++) out.p[moved[i]].add(back[i]);
    for (const Edge& e : edges) out.p[e.pt].addScaledVector(back[e.a], 0.5).addScaledVector(back[e.b], 0.5);
    for (size_t i = 0; i < f.size(); i++) for (const int v : f[i]) out.p[facePt[i]].addScaledVector(back[v], 1 / static_cast<double>(f[i].size()));
  }
  for (size_t i = 0; i < f.size(); i++) {
    const List<int>& face = f[i];
    const size_t n = face.size();
    for (size_t k = 0; k < n; k++) {
      const int a = face[k], next = face[(k + 1) % n], prev = face[(k + n - 1) % n];
      out.face({moved[a], edges[edgeOf.at(key(a, next))].pt, facePt[i], edges[edgeOf.at(key(prev, a))].pt});
    }
  }
  return out;
}

void Cage::emit(Sink& sink, bool mirror) const {
  List<Vec3> n(p.size());
  for (const List<int>& face : f) {
    // (Newell's: the normal of a polygon that need not be flat)
    Vec3 a;
    for (size_t k = 0; k < face.size(); k++) {
      const Vec3 &at = p[face[k]], &q = p[face[(k + 1) % face.size()]];
      a.x += (at.y - q.y) * (at.z + q.z);
      a.y += (at.z - q.z) * (at.x + q.x);
      a.z += (at.x - q.x) * (at.y + q.y);
    }
    for (const int v : face) n[v].add(a);
  }
  const int base = sink.count();
  for (size_t i = 0; i < p.size(); i++) {
    const Vec3& m = n[i].normalize();
    Vec3 a = p[i], b = m;
    if (mirror) a.x = -a.x, b.x = -b.x;
    // real-size skin, laid on from above and from below
    const bool flat = abs(m.y) >= abs(m.z);
    sink.vertex(a, b, p[i].x / UV_UNIT, (flat ? p[i].z : p[i].y) / UV_UNIT, w[i]);
  }
  for (const List<int>& face : f) {
    // (a quad that is not flat is folded along its shorter diagonal)
    const size_t o = face.size() == 4 && p[face[1]].distanceToSquared(p[face[3]]) < p[face[0]].distanceToSquared(p[face[2]]) ? 1 : 0;
    for (size_t k = 1; k + 1 < face.size(); k++) {
      const int x = face[o], y = face[(o + k) % face.size()], z = face[(o + k + 1) % face.size()];
      if (mirror) sink.idx.insert(sink.idx.end(), {base + x, base + z, base + y});
      else sink.idx.insert(sink.idx.end(), {base + x, base + y, base + z});
    }
  }
}

void fingerGrid(Sink& sink, const FingerForm& f, int cols, const Fn<Skin(double)>& skin, double reads) {
  const auto [l0, l1, l2] = f.len;
  const double r = f.r, tc = f.total - 0.8 * r;
  Doubles at = f.name == Finger::Thumb
    ? Doubles{-0.9 * r, -0.3 * r, 0.24 * l0, 0.6 * l0, 0.96 * l0, l0 + 0.3 * r, l0 + 0.5 * l1, l0 + l1 - 0.55 * r}
    : Doubles{-1.7 * r, -1.1 * r, -0.1 * r, 1.25 * r, 0.5 * l0 + 0.3 * r, l0 - 0.75 * r, l0, l0 + 0.75 * r, l0 + 0.5 * l1, l0 + l1 - 0.6 * r};
  at.insert(at.end(), {l0 + l1, l0 + l1 + 0.34 * l2, l0 + l1 + 0.66 * l2, tc, tc + 0.42 * r, tc + 0.7 * r, tc + 0.8 * r});
  const int n = static_cast<int>(at.size());
  Floats P(n * cols * 3), H(n * cols * 3);
  for (int i = 0; i < n; i++) {
    const double s = at[i];
    // (both ends close in a point: the one inside the hand, the other the fingertip; they face as the rows next to them)
    const double near = at[min(max(i, 1), n - 2)];
    const Vec3 mid = f.base.clone().addScaledVector(f.dir, near);
    for (int j = 0; j < cols; j++) {
      const double a = (double(j) / cols + 0.125) * 2 * PI;
      const int o = (i * cols + j) * 3;
      Vec3 p = f.on(near, a, 0).sub(mid);
      H[o] = float(p.x), H[o + 1] = float(p.y), H[o + 2] = float(p.z);
      p = i == 0 ? f.base.clone().addScaledVector(f.dir, s) : f.on(s, a, 0);
      P[o] = float(p.x), P[o + 1] = float(p.y), P[o + 2] = float(p.z);
    }
  }
  List<Skin> skins;
  for (const double s : at) skins.push_back(skin(s));
  const int g = static_cast<int>(sink.grids.size() / 3);
  addGrid(sink, n, cols, P, [&](int i, int) -> const Skin& { return skins[i]; }, {.closed = true, .hint = &H});
  for (int k = 1; k < 4; k++) sink.forms.insert(sink.forms.end(), {double(g), 1, double(k * cols) / 4, reads});
  sink.frame.insert(sink.frame.end(), {g, 0, n - 3});
}

namespace {
// the rows of the palm: two of wrist inside the forearm, four over the back of the hand (as shares of the way to the knuckles), then behind the knuckles, on them, and at the webs (in finger radii from the knuckle)
constexpr int PALMS = 4, KNUCKLES = 3;
constexpr double PALM_ROWS[PALMS] = {0.13, 0.48, 0.82, 0.93};
constexpr V4 KNUCKLE_ROWS[KNUCKLES] = {{-1.3, 0.5, 0.25, 40}, {-0.1, 0.92, 0.7, 44}, {1.25, 1, 1, 52}};

// how far round the back of a fingertip its nail reaches, radians (two thirds of the finger's width: skin shows either side of it), and where along the last bone it begins
constexpr double NAIL_ROUND = 0.64, NAIL_FROM = 0.26;

// (a loop is `s` along the finger, or aslant: further along by `lean` at the angle `to` round it and nearer by as much across from there)
struct Station {
  double s = 0, lean = 0, to = 0;
  bool aslant = false;
  Station(double s) : s(s) {}
  Station(double s, double lean, double to) : s(s), lean(lean), to(to), aslant(true) {}
};
}  // namespace

void bareHand(Ctx& c, const Str& channel, const Opt<Str>& nails, Side side, bool fit) {
  const Rig& rig = c.rig;
  const Tube& tube = rig.tubes.handL;
  const double hd = rig.dims.handLen / 0.172, wx = rig.dims.wristX;
  // built as the left hand, in the rig's space, and mirrored for the right
  const bool left = side == Side::L;
  const Bone palmBone = left ? LeftHand : RightHand;
  const auto only = [](Bone b) {
    Skin w{};
    w[b] = 1;
    return w;
  };
  const Skin hand = only(palmBone);
  List<FingerForm> F;
  for (const Finger n : {Finger::Index, Finger::Middle, Finger::Ring, Finger::Little}) F.push_back(fingerForm(rig, n, 1, fit));
  const FingerForm T = fingerForm(rig, Finger::Thumb, 1, fit);
  const auto fingerSkin = [&](const FingerForm& f, double s, double back) {
    const double l0 = f.len[0], l1 = f.len[1], r = f.r;
    const bool thumb = f.name == Finger::Thumb;
    Skin w{};
    // (under a glove the skin turns at the knuckle where the glove's own pieces do)
    const double a = thumb ? smoothstep(0.08 * l0, 0.45 * l0, s) : fit ? smoothstep(-0.5 * r, 0.4 * r, s) : lerp(smoothstep(-0.95 * r, 0.45 * r, s), smoothstep(-0.2 * r, 1.3 * r, s), back);
    const double b = smoothstep(l0 - (thumb ? 0.35 : 0.7) * r, l0 + 0.7 * r, s), d = smoothstep(l0 + l1 - 0.6 * r, l0 + l1 + 0.6 * r, s);
    w[palmBone] = float(1 - a);
    w[fingerBone(left, f.name, Phalanx::Proximal)] = float(a * (1 - b));
    w[fingerBone(left, f.name, Phalanx::Intermediate)] = float(a * b * (1 - d));
    w[fingerBone(left, f.name, Phalanx::Distal)] = float(a * b * d);
    return w;
  };
  // how big a finger reads, and its nail (reference metres): the middle finger's width and the length of its nail for all five, so that a hand is of one kind
  const double grown = clamp(rig.params.nails, 0, 1);
  const FingerLayout& middle = rig.fingers[Finger::Middle];
  const double reads = 2 * middle.radius, nailReads = (1 - NAIL_FROM) * middle.len[2] + (2.1 * grown - 0.2) * middle.radius;
  const auto digits = [&] {
    if (nails) for (const Finger name : FINGERS) fingerNail(c, *nails, fingerForm(rig, name, left ? 1 : -1, fit, {}, c.detail < HAND_FINE ? COARSE_SQUARE : FINGER_SQUARE), fingerBone(left, name, Phalanx::Distal), grown, nailReads);
  };
  if (c.detail < HAND_FINE) {
    // the coarse hand: its fingers on the palm tube, which the body draws
    for (const Finger name : FINGERS) {
      const FingerForm& own = name == Finger::Thumb ? T : F[static_cast<int>(name) - 1];
      const FingerForm f = fingerForm(rig, name, left ? 1 : -1, true, [&](double s) -> V2 {
        // (measured on the left hand, as everything here is built)
        const double x = own.base.x + own.dir.x * s, y = own.base.y + own.dir.y * s, z = own.base.z + own.dir.z * s;
        const Ring ring = tube.ring(tube.tOf(x));
        const double zeta = clamp((z - ring.c.z) / (z >= ring.c.z ? ring.r[0] : ring.r[1]), -0.97, 0.97);
        const auto k = [&](double e) { return pow(max(0, 1 - pow(abs(zeta), e)), 1 / e); };
        return {ring.c.y + ring.r[2] * k(ring.e) - y, y - (ring.c.y - ring.r[3] * k(ring.eb))};
      }, COARSE_SQUARE);
      fingerGrid(c.m(channel), f, 4 * static_cast<int>(max(2, round(4 * c.detail))), [&](double s) { return fingerSkin(own, s, 0.5); }, reads);
    }
    return digits();
  }
  Cage cage;
  // a point of the palm tube: `zeta` across it (1 the thumb's edge, -1 the little finger's), on its back or underneath
  const auto onPalm = [&](double x, double zeta, bool top, bool ridge = false) {
    const Ring ring = tube.ring(tube.tOf(x));
    const double e = top ? ring.e : ring.eb, k = pow(max(0, 1 - pow(abs(zeta), e)), 1 / e);
    Vec3 out(x, ring.c.y + (top ? ring.r[2] : -ring.r[3]) * k, ring.c.z + zeta * (zeta >= 0 ? ring.r[0] : ring.r[1]));
    // the pads of the palm: the ball of the thumb, the heel under the little finger, and the hollow between
    if (fit) return out;
    if (!top) {
      const auto g = [](double t) { return exp(-t * t); };
      const double u = (x - wx) / hd, on = smoothstep(wx - 0.004, wx + 0.014 * hd, x) * (1 - smoothstep(0.82, 1, abs(zeta)));
      out.y += on * hd * (-0.011 * g((u - 0.036) / 0.03) * g((zeta - 0.56) / 0.5) - 0.008 * g((u - 0.03) / 0.03) * g((zeta + 0.74) / 0.42) + 0.004 * g((u - 0.06) / 0.022) * g(zeta / 0.5));
    } else {
      // the back of the hand: a cord to each knuckle, and a furrow between
      const double u = (x - wx) / hd;
      out.y += hd * (smoothstep(0.02, 0.07, u) * (ridge ? 0.0013 : -0.0009) + 0.0016 * smoothstep(0.05, 0.08, u));
    }
    return out;
  };
  // the twenty columns round the palm: nine over the back (corner, finger, corner, …), the little finger's edge, nine underneath, the thumb's edge
  const Ring wide = tube.ring(tube.tOf(wx + 0.075 * hd));
  const double cz = wide.c.z;
  const auto zetaOf = [&](double z) { return clamp((z - cz) / (z >= cz ? wide.r[0] : wide.r[1]), -0.97, 0.97); };
  const auto edge = [&](int f, double way) { return F[f].base.z + way * F[f].at(0)[0]; };
  Doubles zeta;
  for (int f = 0; f < 4; f++) {
    zeta.push_back(zetaOf(f ? (edge(f - 1, -1) + edge(f, 1)) / 2 : edge(0, 0.8)));
    zeta.push_back(zetaOf(F[f].base.z));
  }
  zeta.push_back(zetaOf(edge(3, -0.8)));
  constexpr int COLS = 20, LITTLE = 9, THUMB = 19;
  const auto TOP = [](int k) { return k; };
  const auto BOTTOM = [](int k) { return 18 - k; };
  // a column's point where the fingers give the form: `k` in finger radii from the knuckle, corners at `deg` round
  const auto formed = [&](int col, double k, double deg) -> Vec3 {
    const double A = (deg * PI) / 180;
    const bool top = col < LITTLE;
    const int i = top ? col : 18 - col;
    if (col == THUMB) return F[0].on(k * F[0].r, PI / 2);
    if (col == LITTLE) return F[3].on(k * F[3].r, -PI / 2);
    const int f = i >> 1;
    const double a = top ? A : PI - A;
    if (i & 1) return F[f].on(k * F[f].r, top ? 0 : PI);
    if (i == 0) return F[0].on(k * F[0].r, a);
    if (i == 8) return F[3].on(k * F[3].r, -a);
    return F[f - 1].on(k * F[f - 1].r, -a).add(F[f].on(k * F[f].r, a)).multiplyScalar(0.5);
  };
  const auto zetaAt = [&](int col) { return col == THUMB ? 1 : col == LITTLE ? -1 : zeta[col < LITTLE ? col : 18 - col]; };
  List<List<int>> rows;
  Doubles far;
  for (int col = 0; col < COLS; col++) far.push_back(formed(col, KNUCKLE_ROWS[0][0], KNUCKLE_ROWS[0][3]).x);
  for (int i = 0; i < 2 + PALMS + KNUCKLES; i++) {
    List<int> row;
    for (int col = 0; col < COLS; col++) {
      const bool top = col < LITTLE, atSide = col == LITTLE || col == THUMB;
      Vec3 p;
      if (i < 2 + PALMS) {
        p = onPalm(i < 2 ? wx - (i ? 0.004 : 0.024) : wx + PALM_ROWS[i - 2] * (far[col] - wx), zetaAt(col), top, top && (col & 1));
        // (the middle of the hole the thumb comes out of)
        if (i == 3 && col == BOTTOM(0)) {
          row.push_back(-1);
          continue;
        }
        // (the edge the thumb leaves under runs down from the back of the hand onto the thumb's own)
        constexpr double DOWN[] = {0.002, 0.0055, 0.005, 0.002};
        if (col == THUMB && i >= 2) p.y += hd * (fit ? 0.3 : 1) * DOWN[i - 2];
      } else {
        const auto [k, w, ws, deg] = KNUCKLE_ROWS[i - 2 - PALMS];
        p = formed(col, k, deg);
        const Vec3 palm = onPalm(min(p.x, wx + 0.1 * hd), zetaAt(col), top, top && (col & 1));
        p.lerp(palm, 1 - (atSide ? ws : w));
      }
      // at the webs the fingers have their own skin; behind that it is the hand's
      Skin skin = hand;
      if (i == 1 + PALMS + KNUCKLES) {
        const double k = KNUCKLE_ROWS[KNUCKLES - 1][0];
        const int n = top ? col : 18 - col, f = n >> 1;
        const auto of = [&](int g, double back) { return fingerSkin(F[g], k * F[g].r, back); };
        const auto shared = [&](const Skin& s) { return blend({{&hand, 0.5}, {&s, 0.5}}); };
        if (col == THUMB) skin = shared(of(0, 0.5));
        else if (col == LITTLE) skin = shared(of(3, 0.5));
        else if (n & 1) skin = of(f, top ? 1 : 0);
        else if (n == 0) skin = shared(of(0, 0.5));
        else if (n == 8) skin = shared(of(3, 0.5));
        else {
          const Skin a = of(f - 1, 0.5), b = of(f, 0.5);
          skin = blend({{&hand, 0.5}, {&a, 0.25}, {&b, 0.25}});
        }
      }
      row.push_back(cage.add(p, skin));
    }
    rows.push_back(std::move(row));
  }
  const auto hole = [&](int i, int col) { return (i == 2 || i == 3) && (col == BOTTOM(1) || col == BOTTOM(0)); };
  for (size_t i = 0; i + 1 < rows.size(); i++) for (int col = 0; col < COLS; col++) if (!hole(static_cast<int>(i), col)) cage.face({rows[i][col], rows[i][(col + 1) % COLS], rows[i + 1][(col + 1) % COLS], rows[i + 1][col]});
  // (the wrist's end is inside the forearm)
  cage.face(rows[0]);

  // a finger from the ring it leaves the hand by: loops of eight, three at each joint, and a round end
  const List<int>& web = rows.back();
  const double kw = KNUCKLE_ROWS[KNUCKLES - 1][0];
  List<int> between;
  for (int f = 1; f <= 3; f++) {
    const Vec3 p = F[f - 1].on(kw * F[f - 1].r, -PI / 2).add(F[f].on(kw * F[f].r, PI / 2)).multiplyScalar(0.5);
    const Skin a = fingerSkin(F[f - 1], kw * F[f - 1].r, 0.5), b = fingerSkin(F[f], kw * F[f].r, 0.5);
    between.push_back(cage.add(p, blend({{&hand, 0.5}, {&a, 0.25}, {&b, 0.25}})));
  }
  const auto loopAt = [](const FingerForm& f, const Station& st, int k, Vec3& out) {
    const double a = (k * PI) / 4, s = st.aslant ? st.s + st.lean * cos(a - st.to) : st.s;
    out = f.on(s, a);
    return s;
  };
  const auto grow = [&](const FingerForm& f, const List<int>& from, List<Station> stations) {
    List<int> last = from;
    const double tc = f.total - 0.8 * f.r;
    stations.insert(stations.end(), {Station(tc), Station(tc + 0.42 * f.r), Station(tc + 0.7 * f.r)});
    for (const Station& st : stations) {
      List<int> loop;
      for (int k = 0; k < 8; k++) {
        Vec3 p;
        const double s = loopAt(f, st, k, p);
        loop.push_back(cage.add(p, fingerSkin(f, s, (cos((k * PI) / 4) + 1) / 2)));
      }
      for (int k = 0; k < 8; k++) cage.face({last[k], last[(k + 1) % 8], loop[(k + 1) % 8], loop[k]});
      last = std::move(loop);
    }
    cage.face(last);
  };
  for (int i = 0; i < 4; i++) {
    const FingerForm& f = F[i];
    const auto [l0, l1, l2] = f.len;
    const double r = f.r;
    const List<int> from = {web[TOP(2 * i + 1)], web[TOP(2 * i)], i ? between[i - 1] : web[THUMB], web[BOTTOM(2 * i)], web[BOTTOM(2 * i + 1)], web[BOTTOM(2 * i + 2)], i < 3 ? between[i] : web[LITTLE], web[TOP(2 * i + 2)]};
    // (the first loop is close to the web, so the fingers part in a round and not in a cut)
    grow(f, from, {1.72 * r, 0.5 * l0 + 0.55 * r, l0 - 0.75 * r, l0, l0 + 0.75 * r, l0 + l1 - 0.6 * r, l0 + l1, l0 + l1 + 0.34 * l2, l0 + l1 + 0.66 * l2});
  }
  // the thumb leaves by a hole in the underside of the palm's edge, over the ball of the thumb. Its first loops lie
  // aslant: on the wrist's side they begin low on the first bone, on the side of the fingers at its far end, where the
  // web is. The first is turned to lie as the hole's rim does.
  {
    const auto [l0, l1, l2] = T.len;
    const double r = T.r;
    const List<int> rim = {rows[2][BOTTOM(1)], rows[2][BOTTOM(0)], rows[2][THUMB], rows[3][THUMB], rows[4][THUMB], rows[4][BOTTOM(0)], rows[4][BOTTOM(1)], rows[3][BOTTOM(1)]};
    constexpr double goes[] = {0.1, 0.25, 0.3, 0.5, 0.3, 0.25, 0.1, 0.15};
    const Skin thumb = only(fingerBone(left, Finger::Thumb, Phalanx::Proximal));
    for (int k = 0; k < 8; k++) cage.w[rim[k]] = blend({{&hand, 1 - goes[k]}, {&thumb, goes[k]}});
    // (the way round the thumb that the fingers are)
    const Vec3 x = Vec3(1, 0, 0).addScaledVector(T.dir, -T.dir.x);
    const double to = atan2(x.dot(T.side), x.dot(T.up));
    // (a glove has no web: there the thumb leaves the hand as its sleeve leaves the palm)
    const Station first(0.62 * l0, (fit ? 0.08 : 0.42) * l0, to);
    List<int> best = rim;
    double least = INF;
    for (const int way : {1, -1})
      for (int shift = 0; shift < 8; shift++) {
        List<int> order;
        for (int k = 0; k < 8; k++) order.push_back(rim[(((way * k + shift) % 8) + 8) % 8]);
        double d = 0;
        for (int k = 0; k < 8; k++) {
          Vec3 p;
          loopAt(T, first, k, p);
          d += cage.p[order[k]].distanceToSquared(p);
        }
        if (d < least) least = d, best = order;
      }
    grow(T, best, {first, Station(l0 + 0.4 * r, (fit ? 0.2 : 0.6) * r, to), l0 + 0.5 * l1, l0 + l1 - 0.55 * r, l0 + l1, l0 + l1 + 0.34 * l2, l0 + l1 + 0.66 * l2});
  }
  cage.orient().smooth(KEEP).emit(c.m(channel), side == Side::R);
  digits();
}

void fingerNail(Ctx& c, const Str& channel, const FingerForm& F, Bone bone, double grown, double reads) {
  // (a coarse build's is a plain arched plate, a little higher off a finger that is thinned under it: no rim to lose. The row where its
  // bed ends stays: without it the plate is one triangle from the cuticle to a point past the fingertip, a claw)
  const bool coarse = c.detail < HAND_FINE;
  // across a nail: its two edges turn down into the skin, so the line where it ends is its own and not where it happens to meet the finger
  const Doubles across = coarse ? Doubles{-1, 0, 1} : Doubles{-1.14, -1, -0.5, 0, 0.5, 1, 1.14};
  Sink& sink = c.m(channel);
  const double r = F.r, end = F.total - 0.5 * r, from = F.len[0] + F.len[1] + NAIL_FROM * F.len[2];
  const double free = r * (0.3 + 2.1 * grown), lift = (coarse ? 0.0015 : 0.0009) * (r / 0.0086);
  // rows: [along the bed, out along the free edge, width]; the first is the cuticle's own turned-down edge
  List<V3> rows = coarse ? List<V3>{{0, 0, 0.8}, {0.4, 0, 1}, {1, 0, 1}} : List<V3>{{-0.08, 0, 0.74}, {0, 0, 0.8}, {0.3, 0, 0.96}, {0.65, 0, 1}, {1, 0, 1}};
  // the free edge keeps the bed's curve, droops a little and narrows to a round end
  for (const double u : coarse ? Doubles{0.5, 0.85, 1} : Doubles{0.3, 0.58, 0.82, 0.96, 1}) rows.push_back({1, u, sqrt(max(0, 1 - pow(u, 2.6)))});
  const int cols = static_cast<int>(across.size()), n = static_cast<int>(rows.size());
  Floats pts(n * cols * 3), hint(n * cols * 3);
  Skin skin{};
  skin[bone] = 1;
  for (int i = 0; i < n; i++) {
    const auto [b, u, wide] = rows[i];
    const double s = from + (end - from) * b;
    for (int j = 0; j < cols; j++) {
      const double v = across[j];
      const int o = (i * cols + j) * 3;
      Vec3 p = F.on(s, v * NAIL_ROUND * wide, b < 0 || abs(v) > 1 ? -1.3 * lift : lift);
      // (drawn in towards its own middle as it narrows, so the end is a point of the plate and not of the finger)
      if (u > 0) p.lerp(F.on(s, 0, lift), 1 - wide).addScaledVector(F.dir, u * free).addScaledVector(F.up, -0.1 * u * u * free);
      pts[o] = float(p.x), pts[o + 1] = float(p.y), pts[o + 2] = float(p.z);
      hint[o] = float(F.up.x), hint[o + 1] = float(F.up.y), hint[o + 2] = float(F.up.z);
    }
  }
  if (coarse) {
    const int g = static_cast<int>(sink.grids.size() / 3);
    sink.frame.insert(sink.frame.end(), {g, 0, 2});
    sink.small.insert(sink.small.end(), {double(g), reads});
  }
  addGrid(sink, n, cols, pts, [&](int, int) -> const Skin& { return skin; }, {.hint = &hint});
}

}  // namespace fx::body
