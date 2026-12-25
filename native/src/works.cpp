#include "works.h"

#include "props/index.h"
#include "userdata.h"

namespace fx {

namespace {
constexpr double G = 9.81;

/** Where on the thing a hand has a part of it (`PropMove.hand`), as the frame the hand's grip point has there; the other way round in a thing that is. */
Mat4 handleOf(const props::PropMove& mv, double s) {
  const props::PropMove::InHand h = mv.hand ? *mv.hand : props::PropMove::InHand{.at = {s * mv.at[0], mv.at[1], mv.at[2]}, .up = {0, 1, 0}, .fwd = {}};
  const V3 fwd = h.fwd ? *h.fwd : V3{0, 0, 1};
  const Vec3 y = Vec3(s * h.up[0], h.up[1], h.up[2]).normalize();
  Vec3 z(s * fwd[0], fwd[1], fwd[2]);
  if (abs(y.dot(z)) > 0.99) z.set(1, 0, 0);
  z.addScaledVector(y, -y.dot(z)).normalize();
  return Mat4().makeBasis(Vec3().crossVectors(y, z), y, z).setPosition(s * h.at[0], h.at[1], h.at[2]);
}

/** Seconds over which a part goes from its place on the thing into the hand, or back into its place. */
constexpr double EASE = 0.09;

/** The one of these stretches of time that `t` is in, its end not counted; null for none. */
const V2* during(const List<V2>& all, double t) {
  for (const V2& w : all) if (t >= w[0] && t < w[1]) return &w;
  return nullptr;
}
}  // namespace

double keyed(const List<V2>& keys, double t) {
  size_t i = 0;
  while (i < keys.size() && keys[i][0] <= t) i++;
  if (!i) return keys[0][1];
  if (i == keys.size()) return keys[i - 1][1];
  const auto [a, x] = keys[i - 1];
  const auto [b, y] = keys[i];
  return x + ((y - x) * (t - a)) / (b - a);
}

void workParts(Object3D* thing, const List<anim::GunWork>& works, double t, const anim::PerHand<Object3D*>& grips, Hand other) {
  const double s = saidBy(thing).mirrored ? -1 : 1;
  const Named<Object3D*> parts = props::propParts(thing);
  for (const anim::GunWork& w : works) {
    Object3D* node = props::propPart(thing, w.part, w.keys.empty() ? 0 : keyed(w.keys, t));
    if (!node || !parts.has(w.part)) continue;
    const props::PropMove& mv = *said(node).moves;
    const V2* had = during(w.held, t);
    const auto away = [&](double at) { return std::any_of(w.gone.begin(), w.gone.end(), [&](const V2& g) { return at >= g[0] - 1e-6 && at < g[1] + 1e-6; }); };
    node->visible = had || (w.gone.empty() ? !mv.loose : !during(w.gone, t));
    if (!had) continue;
    Object3D* grip = grips[w.hand ? (s < 0 ? fx::other(*w.hand) : *w.hand) : other];
    grip->updateWorldMatrix(true, false);
    thing->updateWorldMatrix(true, false);
    const Mat4 m = thing->matrixWorld.clone().invert().multiply(grip->matrixWorld).multiply(handleOf(mv, s).invert()).multiply(Mat4().makeTranslation(mv.at[0], mv.at[1], mv.at[2]));
    // (out of its place and into it again without a jump, where it does come from there)
    const double k = min(1, away((*had)[0]) ? 1 : (t - (*had)[0]) / EASE, away((*had)[1]) ? 1 : ((*had)[1] - t) / EASE);
    Vec3 p, scale;
    Quat q;
    m.decompose(p, q, scale);
    node->position.lerp(p, k), node->quaternion.slerp(q, k);
    node->scale.set(1, 1, 1);
  }
}

Tossed tossAt(Hand hand, const List<TossWay>& ways, double t, double T, bool loop) {
  for (const TossWay& w : ways) {
    if (t >= w.from && t < w.to) return {.way = &w, .u = (t - w.from) / (w.to - w.from), .hand = hand};
    // (a way that goes on past the end of a loop, in its next round)
    if (loop && t + T >= w.from && t + T < w.to) return {.way = &w, .u = (t + T - w.from) / (w.to - w.from), .hand = hand};
  }
  // (where it came down last: in this round of the clip, or in the one before)
  double last = -INF;
  const auto down = [&](const TossWay& w, double to) { if (t >= to && to > last) hand = w.into, last = to; };
  for (const TossWay& w : ways) {
    if (loop) down(w, w.to - T);
    down(w, w.to);
  }
  return {.way = nullptr, .u = 0, .hand = hand};
}

void tossed(const TossWay& w, double u, const V3& middle, double r, Vec3& at, Quat& turn) {
  const double T = w.to - w.from;
  const Quat qa = Quat().fromArray(w.a, 3), qb = Quat().fromArray(w.b, 3);
  const Vec3 a = Vec3(middle).applyQuaternion(qa).add(Vec3().fromArray(w.a)), b = Vec3(middle).applyQuaternion(qb).add(Vec3().fromArray(w.b));
  Vec3 c = Vec3().lerpVectors(a, b, u);
  if (w.bounce) {
    // down faster than it falls, and up again a little slower: the floor under it where it is half way, near enough
    constexpr double down = 0.46;
    const auto y = [](double y0, double y1, double k, double D) { return y0 + (y1 - y0) * k + 0.5 * G * D * D * k * (1 - k); };
    c.y = u < down ? y(a.y, r, u / down, T * down) : y(r, b.y, (u - down) / (1 - down), T * (1 - down));
  } else c.y += 0.5 * G * T * T * u * (1 - u);
  turn.copy(qa).slerp(qb, u);
  if (w.spin != 0) turn.premultiply(Quat().setFromAxisAngle(Vec3(1, 0, 0), w.spin * 2 * PI * u));
  at.fromArray(middle).applyQuaternion(turn).negate().add(c);
}

}  // namespace fx
