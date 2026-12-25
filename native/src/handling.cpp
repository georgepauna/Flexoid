#include "handling.h"

#include "anim/pose.h"
#include "core/rig.h"
#include "hands.h"
#include "three/scene.h"
#include "userdata.h"

namespace fx {

using anim::Pose;
using anim::Solver;

Handling& Handling::take(const Handling& more) {
  const auto over = [](auto& mine, const auto& theirs) { if (theirs) mine = theirs; };
  over(grasps, more.grasps), over(mouth, more.mouth), over(tip, more.tip), over(base, more.base), over(up, more.up), over(level, more.level);
  over(weight, more.weight), over(mass, more.mass), over(box, more.box), over(lies, more.lies), over(spots, more.spots), over(seats, more.seats), over(hangs, more.hangs);
  return *this;
}

Object3D* handled(Object3D* thing, Handling how) {
  said(thing).handling = std::make_shared<const Handling>(std::move(how));
  return thing;
}

Handling handlingFor(HandledKind kind, const KindBox& box) {
  const P3 &c = box.at, &s = box.size;
  P3 lo, hi;
  for (int i = 0; i < 3; i++) lo[i] = c[i] - s[i] / 2, hi[i] = c[i] + s[i] / 2;
  // the sides by their length, and a point or a direction said along three of them in whatever order
  std::array<int, 3> by{0, 1, 2};
  std::stable_sort(by.begin(), by.end(), [&](int a, int b) { return s[a] < s[b]; });
  const int thin = by[0], longest = by[2];
  const auto at = [&](std::initializer_list<std::pair<int, double>> said) {
    P3 p = c;
    for (const auto& [axis, v] : said) p[axis] = v;
    return p;
  };
  const auto dir = [](int axis, double sign = 1) {
    P3 d{};
    d[axis] = sign;
    return d;
  };
  // laid on a side: by the edge at the lower end of `e`, the index finger a little off the middle of the other (`o`), to the one side or the other
  const auto laid = [&](int e, int o, double way, int across, double top, double under) {
    const double off = c[o] + way * min(0.025, s[o] * 0.2);
    return SpotGrasp{.thumb = at({{e, lo[e] + 0.035}, {o, off}, {across, under}}), .fingers = at({{e, lo[e] + 0.013}, {o, off}, {across, top}}), .palm = dir(e, -1), .flat = true};
  };
  Handling out;
  out.box = Handling::Box{.at = c, .size = s};
  const P3 foot{c[0], lo[1], c[2]};
  switch (kind) {
    case HandledKind::key: {
      // the bow: an eighth of its length in from that end, a thumb on one face and the fingers on the other
      const double bow = lo[longest] + min(0.012, s[longest] * 0.2), t = max(s[thin], 0.002) / 2;
      out.grasps = {SpotGrasp{.thumb = at({{longest, bow}, {thin, c[thin] - t}}), .fingers = at({{longest, bow}, {thin, c[thin] + t}}), .palm = dir(longest, -1)}};
      out.base = at({{thin, lo[thin]}});
      out.up = dir(thin);
      break;
    }
    case HandledKind::sheet:
    case HandledKind::book: {
      // laid as it lies: `thin` is up for it; the two edges a hand comes to are the one turned to the holder and the one on the hand's side
      const int a = thin == 0 ? 2 : 0, b = thin == 1 ? 2 : 1;
      const double top = hi[thin], under = lo[thin];
      out.grasps = {laid(b, a, 1, thin, top, under), laid(a, b, -1, thin, top, under)};
      out.base = at({{thin, under}});
      out.up = dir(thin);
      out.level = true;
      break;
    }
    case HandledKind::bar:
      out.grasps = {HandleGrasp{.round = true, .handle = c, .along = dir(longest), .front = dir(longest == 2 ? 0 : 2), .thick = min(max(s[by[1]], 0.012), 0.05), .either = true}};
      out.base = at({{1, lo[1]}});
      break;
    case HandledKind::cup: {
      const double r = min(s[0], s[2], 0.09) / 2;
      out.grasps = {SpotGrasp{.round = true, .thumb = {c[0], lo[1] + 0.57 * s[1], c[2] - r}, .fingers = {c[0], lo[1] + 0.43 * s[1], c[2] + r}, .palm = P3{-1, 0, 0}}};
      out.mouth = P3{c[0], hi[1], c[2] - min(s[0], s[2]) / 2};
      out.tip = 40;
      out.level = true;
      out.base = foot;
      break;
    }
    case HandledKind::bucket:
      out.grasps = {HandleGrasp{.round = true, .handle = {c[0], hi[1] - 0.008, c[2]}, .along = {1, 0, 0}, .front = {0, -1, 0}, .thick = 0.016, .either = true, .arc = 100}};
      out.weight = P3{c[0], lo[1] + 0.4 * s[1], c[2]};
      out.hangs = true;
      out.base = foot;
      break;
    case HandledKind::sack:
      // a fist across the top of its neck, as on a bail: a thing that does not bend hangs straight from nothing else
      out.grasps = {HandleGrasp{.round = true, .handle = {c[0], hi[1] - min(0.02, 0.05 * s[1]), c[2]}, .along = {1, 0, 0}, .front = {0, -1, 0}, .thick = 0.024, .either = true, .arc = 100}};
      out.weight = P3{c[0], lo[1] + 0.35 * s[1], c[2]};
      out.hangs = true;
      out.base = foot;
      break;
    case HandledKind::box: {
      // across its narrower side where a hand opens that wide, the palm on the side of the hand; else laid on its top by the edge turned to the holder
      const bool deep = s[2] <= s[0];
      const int narrow = deep ? 2 : 0;
      if (s[narrow] <= 0.085) {
        out.grasps = {SpotGrasp{
          .round = abs(s[0] - s[2]) < 0.01,
          .thumb = at({{narrow, deep ? lo[2] : hi[0]}, {1, c[1] + 0.07 * s[1]}}),
          .fingers = at({{narrow, deep ? hi[2] : lo[0]}, {1, c[1] - 0.07 * s[1]}}),
          .palm = deep ? P3{-1, 0, 0} : P3{0, 0, -1},
        }};
      } else {
        const double under = max(lo[1], hi[1] - 0.08);
        out.grasps = {laid(2, 0, 1, 1, hi[1], under), laid(0, 2, -1, 1, hi[1], under)};
      }
      out.level = true;
      out.base = foot;
      break;
    }
  }
  return out;
}

KindBox ownBox(Object3D* thing) {
  thing->updateWorldMatrix(true, true);
  const Mat4 inv = thing->matrixWorld.clone().invert();
  Box3 box;
  thing->traverse([&](Object3D* o) {
    const Mesh* m = dynamic_cast<const Mesh*>(o);
    if (!m || !m->geometry) return;
    Geometry& g = *m->geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const Vec3 &lo = g.boundingBox->min, &hi = g.boundingBox->max;
    const Mat4 own = Mat4().multiplyMatrices(inv, o->matrixWorld);
    for (int i = 0; i < 8; i++) box.expandByPoint(Vec3(i & 1 ? hi.x : lo.x, i & 2 ? hi.y : lo.y, i & 4 ? hi.z : lo.z).applyMatrix4(own));
  });
  if (box.isEmpty()) return {};
  // (to a tenth of a millimetre: a mesh's corners are single floats)
  const auto fine = [](const Vec3& v) { return P3{round(v.x * 1e4) / 1e4, round(v.y * 1e4) / 1e4, round(v.z * 1e4) / 1e4}; };
  return {.at = fine(box.getCenter()), .size = fine(box.getSize())};
}

Object3D* handledAs(Object3D* thing, HandledKind kind, const Opt<KindBox>& box, const Handling& more) {
  return handled(thing, handlingFor(kind, box ? *box : ownBox(thing)).take(more));
}

std::shared_ptr<const Handling> handlingOf(const Object3D* thing) { return thing ? saidBy(thing).handling : nullptr; }

Fn<Vec3()> spot(Object3D* thing, const Str& name) {
  const auto how = handlingOf(thing);
  const P3* p = how && how->spots ? how->spots->find(name) : nullptr;
  if (!p) throw Refused("This thing has no spot \"" + name + "\" (handled(thing, { spots }))");
  return [thing, at = Vec3(*p)] { return thing->localToWorld(at.clone()); };
}

Vec3 weightOf(const Handling* how) {
  if (how && how->weight) return Vec3(*how->weight);
  return how && how->box && how->box->at ? Vec3(*how->box->at) : Vec3();
}

namespace {

/** A point or a direction of a thing, on its other side where a left hand has it as a right one would. */
Vec3 v3(const P3& p, bool mirror = false) { return Vec3(p).multiply(Vec3(mirror ? -1 : 1, 1, 1)); }
Vec3 upOf(const Handling* how) { return Vec3(how && how->up ? *how->up : P3{0, 1, 0}).normalize(); }
double hd(const Rig& rig) { return (rig.dims.handLen / 0.172) * rig.K; }

/** The pads of a hand that is shaped so. What it gives stays where it is until the next that is asked for. */
const Pads& padsOf(const Rig& rig, Hand hand, const HandShape& sh) {
  const double curl = sh.curl, thumb = orElse(sh.thumb, min(1.1, curl + 0.2));
  using Key = std::tuple<Hand, double, double, double, double, double, bool, Opt<double>>;
  struct All : std::map<Key, Pads> {};
  All& all = knownOf<All>(rig);
  const auto k3 = [](double x) { return keyFixed(x, 3); };
  const Key key{hand, k3(curl), k3(thumb), k3(sh.oppose), k3(sh.flat), k3(sh.span), sh.lay, sh.index ? Opt<double>(k3(*sh.index)) : std::nullopt};
  if (const auto had = all.find(key); had != all.end()) return had->second;
  if (all.size() > 2000) all.clear();
  Pose p;
  p.fingers(hand, curl, sh.index, thumb).hand(hand, sh.oppose, sh.flat, sh.span);
  const anim::Frame frame = Solver(rig, false).solve(p);
  struct Pad { Vec3 at, faces; };
  const auto tip = [&](Finger finger, bool first = false) -> Pad {
    BentFinger bent = bentFinger(rig, hand, finger, frame, first ? 1 : 3);
    // the last bone is about as long as the one before it; the pad is short of its end, on the skin of the side that closes
    Vec3 pad = finger == Finger::Thumb ? Vec3(0.3 * (hand == Hand::L ? 1 : -1), -0.6, -0.74).normalize() : Vec3(0, -1, 0);
    const Vec3 faces = pad.clone().applyQuaternion(bent.turn);
    // (the first joint's own pad is the middle of its bone)
    if (first) {
      const bool left = hand == Hand::L;
      bent.step.subVectors(rig.joints[fingerBone(left, finger, Phalanx::Intermediate)], rig.joints[fingerBone(left, finger, Phalanx::Proximal)]).multiplyScalar(0.55 / 0.7);
    }
    Vec3 at = bent.joints[first ? 0 : 2];
    at.add(bent.step.multiplyScalar(0.7).applyQuaternion(bent.turn)).add(pad.multiplyScalar(rig.fingers[finger].radius).applyQuaternion(bent.turn)).multiplyScalar(rig.K);
    return {at, faces};
  };
  const Pad under = tip(Finger::Thumb), on = sh.lay ? tip(Finger::Index, true) : tip(Finger::Middle);
  Pads pads{.thumb = under.at, .fingers = on.at, .thumbFaces = under.faces, .fingersFace = on.faces, .lies = {}, .q = fingerTurns(hand, frame)};
  // (laid, the fingers touch the thing from the first joint to the tips: that line is the way they lie, the hand's own width left out of it)
  if (sh.lay) pads.lies = tip(Finger::Middle).at.sub(pads.fingers).setZ(0).normalize();
  return all[key] = std::move(pads);
}

/** The way the backs of laid fingers face, in the hand's axes: square to the way they lie, the thing under them the other way. */
Vec3 laidBack(const Pads& p) { return Vec3(0, 1, 0).addScaledVector(*p.lies, -p.lies->y).normalize(); }

/** The most a hand closes with something between thumb and fingers: past it the fingers go by the thumb. */
constexpr double SHUT = 0.66;
/**
 * The fingers laid on a thing: bent at the knuckles and all but straight beyond, so that the palm stands behind the
 * thing's edge and not on top of it (`curl`); over a thing that still lies, bent back there, the palm raised over
 * it as a hand comes at a table from above (`over`). The thumb, standing out from the palm, curls that much of its
 * span back to lie under the thing (`out`); come all the way in, it curls up under the fingers by `up` at the most.
 */
constexpr struct { double over = -0.2, curl = 0.29, flat = 0.85, out = 0.8, up = 0.9; } LAY;

/** A shape between `lo` and `hi` with that much between the thumb and the fingers, which are the nearer the further it is on: the end where even that is not enough. */
template <class Gap> double shutTo(double want, double hi, const Gap& gap) {
  double lo = 0;
  if (want >= gap(lo)) return lo;
  if (want <= gap(hi)) return hi;
  for (int i = 0; i < 8; i++) {
    const double mid = round(((lo + hi) / 2) * 200) / 200;
    (gap(mid) > want ? lo : hi) = mid;
  }
  return hi;
}

}  // namespace

Pads handPads(const Rig& rig, Hand hand, const HandShape& shape) { return padsOf(rig, hand, shape); }

double laidGap(const Pads& p) { return p.fingers.clone().sub(p.thumb).dot(laidBack(p)); }

Pads handOpen(const Rig& rig, Hand hand, double width, bool flat) {
  if (flat) return handLaid(rig, hand, width);
  // (to the half centimetre: the pads are soft)
  const double want = round(width * 200) / 200, w = want / either(hd(rig), 1);
  const double span = min(1, max(0, (w - 0.03) / 0.05));
  const auto shape = [&](double k) { return HandShape{.curl = k, .thumb = 0.15, .oppose = 1, .span = span}; };
  return padsOf(rig, hand, shape(shutTo(want, SHUT, [&](double k) {
    const Pads& p = padsOf(rig, hand, shape(k));
    return p.thumb.distanceTo(p.fingers);
  })));
}

Pads handLaid(const Rig& rig, Hand hand, double thick, double lift) {
  const double want = round(thick * 200) / 200, u = max(0, min(1, lift));
  const auto shape = [](double k, double u) {
    return HandShape{.curl = lerp(LAY.over, LAY.curl, u), .thumb = k < 1 ? (1 - k) * LAY.out * u : (k - 1) * LAY.up, .oppose = 1, .flat = LAY.flat, .span = max(0, 1 - k), .lay = true};
  };
  const auto end = [&](double u) {
    // (beside a thing that lies, the thumb is short of what it lies on)
    return shape(shutTo(want, 2, [&](double k) { return laidGap(padsOf(rig, hand, shape(k, u))) + (u != 0 ? 0 : min(0.015 * hd(rig), want / 2)); }), u);
  };
  if (u <= 0 || u >= 1) return padsOf(rig, hand, end(u));
  // (on the way round, each joint is that far between where the two ends have it)
  const HandShape a = end(0), b = end(1);
  HandShape between = a;
  between.curl = lerp(a.curl, b.curl, u), between.span = lerp(a.span, b.span, u), between.thumb = lerp(*a.thumb, *b.thumb, u);
  return padsOf(rig, hand, between);
}

List<std::shared_ptr<const Grasp>> graspsFor(const Object3D* thing, Hand hand) {
  List<std::shared_ptr<const Grasp>> out;
  const auto how = handlingOf(thing);
  if (!how || !how->grasps) return out;
  // (each keeps the whole of what the thing said)
  for (const Grasp& g : *how->grasps) if (!g.hand() || *g.hand() == hand) out.emplace_back(how, &g);
  return out;
}

namespace {

/** The turn that has its x along `u` and its y as near to `v` as is square to that. */
Quat frameOf(const Vec3& u, const Vec3& v) {
  const Vec3 a = u.clone().normalize();
  Vec3 b = v.clone().addScaledVector(a, -v.dot(a));
  // (no side to speak of: any one will do)
  if (b.lengthSq() < 1e-10) b.set(a.y, a.z, a.x), b.addScaledVector(a, -b.dot(a));
  b.normalize();
  return Quat().setFromRotationMatrix(Mat4().makeBasis(a, b, Vec3().crossVectors(a, b)));
}

/** A fist on a handle: its place, its turn and its fingers. */
void inFist(Grip& out, const Rig& rig, Hand hand, const HandleGrasp& on) {
  const GripFrame g = gripFrame(rig, hand);
  Vec3 y = Vec3(on.along).normalize(), z(on.front);
  z.addScaledVector(y, -z.dot(y)).normalize();
  if (on.round) z.applyAxisAngle(y, out.spin);
  // (the other way round: the thumb to the other end, the knuckles where they were)
  if (on.either && cos(out.roll) < 0) y.negate();
  const Quat frame = Quat().setFromRotationMatrix(Mat4().makeBasis(Vec3().crossVectors(y, z), y, z));
  // the grip point of the hand on the handle, its axes along the handle's
  out.quaternion = frame.clone().multiply(g.quaternion.clone().invert());
  out.position = Vec3(on.handle).sub(g.position.clone().applyQuaternion(out.quaternion));
  // the fist as far closed as the handle is thick, and a handle too thick for the hollow of it against the palm (`fistOn`)
  const Fist fist = fistOn(rig, hand, girthOf(on.thick));
  out.position.sub(Vec3(fist.at).applyQuaternion(frame));
  out.fingers = fist.fingers;
  out.open = padsOf(rig, hand, {.curl = fist.curl - 0.3, .thumb = 0.1, .oppose = 0.7, .span = 0.4}).q;
}

/** A hand laid on a thing. */
void laidOn(Grip& out, const Rig& rig, Hand hand, const Vec3& u, const Vec3& F, const Opt<Vec3>& palm) {
  // the fingers run across it away from the palm's side (with none named, a way turned by `roll`), and it
  // is as thick as the thumb's spot is from theirs square to that. The fingers lie on their spot along the thing,
  // whatever the hand: it is the thumb that is where this hand has it under them, and what the hand does not open
  // (or shut) of the way to its spot is shared between the two
  const Vec3 a = palm ? palm->clone().negate().normalize() : Vec3(u.y, u.z, u.x).cross(u).normalize().applyAxisAngle(u.clone().normalize(), out.roll);
  Vec3 n = u.clone().addScaledVector(a, -u.dot(a));
  const double thick = n.length();
  const Pads pads = handLaid(rig, hand, thick, out.lift);
  out.quaternion = frameOf(a, n).multiply(frameOf(*pads.lies, Vec3(0, 1, 0)).invert());
  // (shared once the thumb is under it; laid over it, the fingers are on their spot and the thumb beside the thing)
  const double off = (laidGap(handLaid(rig, hand, thick, 1)) - thick) * out.lift;
  out.position = F.clone().sub(pads.fingers.clone().applyQuaternion(out.quaternion)).addScaledVector(n.normalize(), off / 2);
  out.fingers = pads.q;
  out.open = handLaid(rig, hand, thick + 0.035 * hd(rig), out.lift).q;
}

/** A hand round a thing, between the thumb and the fingers. */
void roundIt(Grip& out, const Rig& rig, Hand hand, const Vec3& u, const Vec3& T, const Vec3& F, const Opt<Vec3>& palm) {
  const Pads pads = handOpen(rig, hand, T.distanceTo(F));
  // in the hand: from the thumb's pad to the fingers', and the way the back of the hand faces (what is held is before the palm)
  Vec3 mid = pads.thumb.clone().add(pads.fingers).multiplyScalar(0.5);
  Quat inHand = frameOf(pads.fingers.clone().sub(pads.thumb), Vec3(0, 1, 0));
  // on the thing: from spot to spot, and the palm's side (or, with none named, a side turned by `roll`)
  Quat onThing = frameOf(u, palm ? *palm : Vec3(u.y, u.z, u.x).cross(u));
  if (!palm) onThing.premultiply(Quat().setFromAxisAngle(u.clone().normalize(), out.roll));
  out.quaternion = onThing.multiply(inHand.invert());
  out.position = T.clone().add(F).multiplyScalar(0.5).sub(mid.applyQuaternion(out.quaternion));
  out.fingers = pads.q;
  out.open = handOpen(rig, hand, T.distanceTo(F) + 0.035 * hd(rig)).q;
}

}  // namespace

Grip gripOn(const Rig& rig, Hand hand, const Object3D* thing, const std::shared_ptr<const Grasp>& grasp, double spin, double roll, double lift) {
  // (a hand comes round the edge of a thing in twenty steps)
  lift = grasp && grasp->flat() ? round(max(0, min(1, lift)) * 20) / 20 : 1;
  // (worked out once for a body: a grasp is tried from all sides every frame a hand is on its way. Each grip has its grasp, so that one stays as long as this does)
  struct Made : std::map<std::tuple<const Grasp*, Hand, double, double, double>, Grip> {};
  Made& made = knownOf<Made>(rig);
  const Made::key_type key{grasp.get(), hand, keyFixed(spin, 4), keyFixed(roll, 4), lift};
  if (const auto had = made.find(key); had != made.end()) return had->second;
  if (made.size() > 2000) made.clear();
  Grip out{.grasp = grasp, .spin = spin, .roll = roll, .lift = lift, .position = {}, .quaternion = {}, .fingers = {}, .open = {}};
  const SpotGrasp* on = grasp ? grasp->spot() : nullptr;
  if (!on) inFist(out, rig, hand, grasp ? *grasp->handle() : HandleGrasp());
  else {
    const bool mirror = hand == Hand::L && !on->hand;
    const Vec3 up = upOf(handlingOf(thing).get());
    Vec3 T = v3(on->thumb, mirror), F = v3(on->fingers, mirror);
    Opt<Vec3> palm;
    if (on->palm) palm = v3(*on->palm, mirror);
    if (on->round) {
      T.applyAxisAngle(up, spin), F.applyAxisAngle(up, spin);
      if (palm) palm->applyAxisAngle(up, spin);
    }
    const Vec3 u = F.clone().sub(T);
    if (on->flat) laidOn(out, rig, hand, u, F, palm);
    else roundIt(out, rig, hand, u, T, F, palm);
  }
  return made[key] = out;
}

Grip bestGrip(const Rig& rig, Hand hand, Object3D* thing, const Vec3& from, const Opt<Vec3>& left, const Opt<GripAs>& as, const Opt<double>& lifted) {
  const Grip* has = as ? as->grip : nullptr;
  const double lift = lifted ? *lifted : has ? has->lift : 1, s = hand == Hand::L ? 1 : -1;
  const auto grasps = has ? List<std::shared_ptr<const Grasp>>{has->grasp} : graspsFor(thing, hand);
  if (grasps.empty() || !grasps[0]) return has ? *has : gripOn(rig, hand, thing, nullptr);
  thing->updateWorldMatrix(true, false);
  const Quat turn = as ? as->turn : thing->getWorldQuaternion();
  Opt<Grip> best;
  double most = -INF;
  for (const auto& grasp : grasps) {
    const SpotGrasp* on = grasp->spot();
    const HandleGrasp* haft = grasp->handle();
    const int spins = grasp->round() ? 16 : 1, rolls = has ? 1 : haft ? (haft->either ? 2 : 1) : on->palm ? 1 : 12;
    // (a handle that is not free all round: over the arc it is)
    const double arc = haft && haft->round && haft->arc < 180 ? (haft->arc * PI) / 180 : 0;
    for (int i = 0; i < spins; i++)
      for (int j = 0; j < rolls; j++) {
        const double spin = arc != 0 ? (double(i) / (spins - 1) - 0.5) * 2 * arc : (double(i) / spins) * PI * 2;
        Grip grip = gripOn(rig, hand, thing, grasp, spin, has ? has->roll : (double(j) / rolls) * PI * 2, lift);
        const Vec3 at = as ? grip.position.clone().applyQuaternion(turn).add(as->at) : thing->localToWorld(grip.position.clone());
        Vec3 arm = at.clone().sub(from);
        const double far = arm.length();
        arm.divideScalar(either(far, 1));
        const Quat q = turn.clone().multiply(grip.quaternion);
        const Vec3 along = Vec3(s, 0, 0).applyQuaternion(q), thumb = Vec3(0, 0, 1).applyQuaternion(q);
        // the hand along the arm, the thumb's side up, and the wrist on the near side of the thing
        double score = along.dot(arm) + 0.25 * thumb.y - 0.6 * far;
        // (the thumb's side of a right hand to the body's left, of a left hand to its right)
        if (left) score -= 0.35 * s * thumb.dot(*left);
        if (score > most) most = score, best = std::move(grip);
      }
  }
  return best.value();
}

Vec3 pointFor(const Object3D* thing, const Grip* grip, Hand hand, const P3& p) {
  const SpotGrasp* g = grip && grip->grasp ? grip->grasp->spot() : nullptr;
  Vec3 out = v3(p, g && hand == Hand::L && !g->hand);
  if (g && g->round) out.applyAxisAngle(upOf(handlingOf(thing).get()), grip->spin);
  return out;
}

Quat thingTurn(const Object3D* thing, const Grip* grip, Hand hand, const Vec3& up, const Vec3& toward, const Opt<Vec3>& along, bool any, const Opt<P3>& own) {
  const auto how = handlingOf(thing);
  const Vec3 u = own ? Vec3(*own).normalize() : upOf(how.get());
  // its own side that is turned there: where the mouth is from its middle, level
  bool sided = how && how->mouth;
  Vec3 a = pointFor(thing, grip, hand, sided ? *how->mouth : P3{0, 0, -1});
  a.addScaledVector(u, -a.dot(u));
  if (a.lengthSq() < 2.5e-5) {
    a = pointFor(thing, grip, hand, {0, 0, -1});
    a.addScaledVector(u, -a.dot(u));
    sided = false;
  }
  if (a.lengthSq() < 1e-8) a.set(u.y, u.z, u.x), a.addScaledVector(u, -a.dot(u));
  a.normalize();
  const Quat from = Quat().setFromRotationMatrix(Mat4().makeBasis(Vec3().crossVectors(u, a), u, a)).invert();
  const Vec3 U = up.clone().normalize();
  Vec3 A = toward.clone().addScaledVector(U, -toward.dot(U)).normalize();
  if (along && grip && grip->grasp && grip->grasp->round() && (any || !sided)) {
    // the hand's own length on the thing, level: that goes along `along`, and the thing with it
    Vec3 h = Vec3(hand == Hand::L ? 1 : -1, 0, 0).applyQuaternion(grip->quaternion);
    h.addScaledVector(u, -h.dot(u));
    if (h.lengthSq() > 0.09) A = along->clone().addScaledVector(U, -along->dot(U)).normalize().applyAxisAngle(U, -atan2(Vec3().crossVectors(a, h).dot(u), a.dot(h)));
  }
  return Quat().setFromRotationMatrix(Mat4().makeBasis(Vec3().crossVectors(U, A), U, A)).multiply(from);
}

void handOn(const Grip& grip, const Vec3& origin, const Quat& turn, const Vec3& gripAt, Vec3& outAt, Quat& outTurn) {
  outTurn = turn.clone().multiply(grip.quaternion);
  outAt = gripAt.clone().applyQuaternion(outTurn).add(grip.position.clone().applyQuaternion(turn)).add(origin);
}

}  // namespace fx
