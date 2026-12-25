// What a figure has in its hands, where the other areas have only the things themselves: the hand closed on them on many
// bodies, how a thing is taken, an arm that reaches, cords, what hangs, is kept, thrown and worked, packs of things and a person out of one.
// Node's half, line for line the same and with the reasons, is native/test/hands.ts.
//   python native/port.py check hands --match '^handling ' --as NAME --jobs 2
#include <thread>

#include "../Flexoid.h"
#include "../anim/carry.h"
#include "../anim/clips.h"
#include "../anim/handle.h"
#include "../anim/limits.h"
#include "../anim/pockets.h"
#include "../anim/reach.h"
#include "../carry.h"
#include "../cord.h"
#include "../game/pack.h"
#include "../game/props.h"
#include "../game/serve.h"
#include "../handling.h"
#include "../hold.h"
#include "../host.h"
#include "../limbs.h"
#include "../play.h"
#include "../presets.h"
#include "../props/index.h"
#include "../reach.h"
#include "../three/shapes.h"
#include "../userdata.h"
#include "../works.h"
#include "notes.h"

namespace fx::test {

namespace {
using anim::sided;

/** A place around the middle, and any turn. */
Vec3 place(Rng& r, double k = 1) { const double x = r() * 2 - 1, y = r() * 2 - 1, z = r() * 2 - 1; return {x * k, y * k, z * k}; }
Quat turned(Rng& r, double most = 6) { Vec3 v = place(r); const double by = (r() - 0.5) * most; return Quat().setFromAxisAngle(v.normalize(), by); }

// ---- bodies ----------------------------------------------------------------------------------------------------------------
/** The usual one, one with real proportions, a child, a woman, all sliders at their least and at their most, and some by chance. */
const Str BODIES[] = {"usual", "real", "child", "woman", "least", "most", "chance1", "chance2", "chance3"};
int numberOf(const Str& who) { return int(std::find(std::begin(BODIES), std::end(BODIES), who) - std::begin(BODIES)); }
const Rig& rigOf(const Str& who) {
  static std::map<Str, Rig> rigs;
  if (const auto had = rigs.find(who); had != rigs.end()) return had->second;
  Rng r = rng(numberOf(who));
  SomeBody p;
  if (who == "child") p["height"] = 1.2, p["headSize"] = 1.25, p["cheeks"] = 1.4;
  if (who == "woman") p["bust"] = 0.9, p["hips"] = 1.15, p["waist"] = 0.85, p["shoulders"] = 0.9, p["seat"] = 1.6;
  for (const ParamSpec& s : BODY_PARAMS) {
    if (who == "least") p[s.key] = s.min;
    if (who == "most") p[s.key] = s.max;
    if (startsWith(who, "chance")) p[s.key] = s.min + r() * (s.max - s.min);
  }
  return rigs[who] = buildRig(p, who == "real" || who == "most" ? 1 : who == "woman" ? 0.7 : 0);
}
/** Its bones and grips alone, as a figure has them. */
struct Body {
  std::shared_ptr<Object3D> root = std::make_shared<Object3D>();
  std::array<std::shared_ptr<Joint>, BONE_COUNT> bones;
  anim::PerHand<Object3D*> grips;
  const Rig& rig;
  explicit Body(const Rig& rig) : rig(rig) {
    for (const Bone n : BONES()) {
      const Bone p = parentOf(n);
      const auto b = bones[n] = std::make_shared<Joint>();
      b->name = boneName(n), b->position = rig.joints[n];
      if (p != NO_BONE) b->position.sub(rig.joints[p]);
      b->position.multiplyScalar(rig.K);
      (p != NO_BONE ? *bones[p] : *root).add(b);
    }
    for (const Hand h : SIDES) {
      const auto g = std::make_shared<Object3D>();
      const GripFrame f = gripFrame(rig, h);
      g->name = gripName(h), g->position = f.position, g->quaternion = f.quaternion;
      said(g.get()).closed = closedHand(rig, h), said(g.get()).pinched = pinchedHand(rig, h);
      bones[h == Hand::L ? LeftHand : RightHand]->add(g);
      grips[h] = g.get();
    }
  }
  Joint* getBone(Bone b) const { return bones[b].get(); }
};
/** The same without the body's measures. */
struct Bare {
  const Body& f;
  anim::PerHand<Object3D*> grips = f.grips;
  Joint* getBone(Bone b) const { return f.getBone(b); }
};
void put(Log& to, const FingerTurns& all) { for (const FingerTurn& f : all) to << f.bone << f.q; }

// ---- the hand --------------------------------------------------------------------------------------------------------------
const FistGirth GIRTHS[] = {{-0.005, 0.005, -0.005, 0.005}, {-0.015, 0.015, -0.015, 0.015}, {-0.025, 0.025, -0.01, 0.01}, {-0.01, 0.01, -0.03, 0.03}, {-0.045, 0.045, -0.045, 0.045}, {-0.06, 0.06, -0.06, 0.06}, {-0.003, 0.021, -0.012, 0.034}, {0.0125, 0.0312, -0.0041, 0.0083}};
void put(Log& to, const FistGirth& g) { to << g.x0 << g.x1 << g.z0 << g.z1; }
void put(Log& to, const Opt<FistGirth>& g, const char* none) { if (g) put(to, *g); else to << none; }
Geometry box(double x, double y, double z) { return boxGeometry(x, y, z); }
Geometry rod() { return cylinderGeometry(0.012, 0.02, 0.3, 9); }
/** Its corners one by one, with no index. */
Geometry loose(const Geometry& g) {
  Geometry o;
  for (const uint32_t i : g.index) for (int d = 0; d < 3; d++) o.position.push_back(g.position[i * 3 + d]);
  return o;
}
void hang(Object3D& on, Geometry g, Rng& r, double k) {
  const auto m = std::make_shared<Mesh>(std::make_shared<Geometry>(std::move(g)), nullptr);
  m->position = place(r, k), m->quaternion = turned(r), on.add(m);
}
void hold(Notes& to, const Str& who) {
  const Rig& rig = rigOf(who);
  Rng r = rng(20 + numberOf(who));
  const Body f(rig);
  for (const Hand h : SIDES) {
    const Str H = letter(h);
    const GripFrame g = gripFrame(rig, h);
    const PinchedHand p = pinchedHand(rig, h);
    to.say(H + "-frame", handSize(rig), g.position, g.quaternion);
    Log closed, pinched, fists;
    for (const double c : {GRIP_CURL, 0.0, 0.2, 0.45, 0.62, 1.0}) put(closed, closedHand(rig, h, c));
    to.say(H + "-closed", closed);
    put(pinched, p.fingers), to.say(H + "-pinched", pinched << p.at);
    for (const FistGirth& girth : GIRTHS) { const Fist x = fistOn(rig, h, girth); put(fists, x.fingers), fists << x.at << x.curl << x.thumb; }
    to.say(H + "-fists", fists);
  }
  // what a fist closes on, measured
  Log girths;
  for (int i = 0; i < 8; i++) {
    Group thing;
    hang(thing, box(0.03, 0.2, 0.02), r, 0.02), hang(thing, rod(), r, 0.02), hang(thing, loose(box(0.01, 0.1, 0.03)), r, 0.02);
    thing.position = place(r), thing.quaternion = turned(r);
    put(girths, i % 2 ? girthIn(&thing, handSize(rig)) : girthIn(&thing, 1, 0.03), "none");
  }
  to.say("girths", girths);
  for (const auto& [b, id] : List<std::pair<Bone, Str>>{{Hips, "hipL"}, {Chest, "backR"}, {Head, "seatL"}}) {
    const auto o = std::make_shared<Object3D>();
    o->name = b == Head ? "other" : carryName(id);
    CarryInfo info;
    info.id = id, said(o.get()).carry = info, f.bones[b]->add(o);
  }
  Log carries, closing;
  for (const auto& [id, c] : carryPoints(f.root.get())) carries << id << c.bone;
  to.say("carries", carries);
  // hands that close and let go while something else turns their fingers
  HandGrip left(f.root.get(), Hand::L), right(f.root.get(), Hand::R, Fingers::pinch), wide(f.root.get(), Hand::L, Fingers::closed, fistOn(rig, Hand::L, GIRTHS[4]).fingers);
  const auto look = [&] { for (const Hand h : SIDES) for (const Bone n : fingerBones(h)) closing << f.bones[n]->quaternion; };
  to.say("pinch", right.pinchAt());
  for (int i = 0; i < 12; i++) {
    if (i % 3 != 1) for (const Bone n : {LeftIndexProximal, RightThumbDistal, RightRingIntermediate}) f.bones[n]->quaternion = turned(r);
    const double k = r() * 1.2;
    left.apply(k), right.apply(k * 0.7);
    if (i == 5) left.release(), wide.after(left);
    if (i > 5) wide.apply(k * 0.8);
    if (i == 8) wide.arrived();
    if (i == 9) wide.refresh();
    look();
  }
  left.release(), right.release(), wide.release(), look();
  to.say("closing", closing);
  // what hangs from it, and a bar it keeps level
  anim::PerHand<Opt<Levelled>> lasts;
  Log log;
  for (int i = 0; i < 24; i++) {
    const Hand h = i % 2 ? Hand::L : Hand::R;
    Object3D *lower = f.getBone(sided(h, LeftLowerArm)), *hand = f.getBone(sided(h, LeftHand)), *grip = f.grips[h];
    if (i % 5 != 4) for (const Bone n : {Hips, Chest, sided(h, LeftUpperArm)}) f.bones[n]->quaternion = turned(r);
    if (i % 3) lower->quaternion.setFromAxisAngle({0, 1, 0}, (i % 2 ? -1 : 1) * r() * 2), hand->quaternion.setFromAxisAngle({1, 0, 0}, r() - 0.5);
    Opt<Levelled>& l = lasts[h];
    l = levelBar(lower, hand, grip, h == Hand::R, l, i % 4 == 3 ? 0.5 : 1);
    log << l->lower << l->hand << l->lowerWas << l->handWas;
    const Quat free = turned(r), some = turned(r);
    log << plumb(grip, free) << plumb(grip, some, 0.4);
    const auto o = std::make_shared<Object3D>();
    hangPlumb(o.get()), grip->add(o), hangPlumb(o.get()), log << o->quaternion;
    hangPlumb(o.get(), turned(r), V3{0.1, 0.2, 0.03}, V3{0, 0.4, -0.1}), log << o->quaternion << o->position;
    if (i % 7 == 6) undoLevel(lower, hand, l), log << lower->quaternion << hand->quaternion;
    if (i % 6 == 5) to.say("hangs" + std::to_string(i + 1), log), log = {};
  }
  // how far a skinned mesh comes from a bone, first with no skin at all
  f.root->position = place(r), f.root->quaternion = turned(r), f.root->updateMatrixWorld(true);
  List<Joint*> list;
  for (int i = 0; i < BONE_COUNT; i++) if (i % 7 != 3) list.push_back(f.bones[i].get());
  const int n = 400;
  const auto g = std::make_shared<Geometry>();
  List<uint16_t> of;
  Floats weight;
  for (int i = 0; i < n * 3; i++) g->position.push_back(float(r() * 1.6 - 0.8));
  for (int i = 0; i < n * 4; i++) of.push_back(uint16_t(floor(r() * double(list.size())))), weight.push_back(i % 4 && comes(r, 0.5) ? 0 : float(r()));
  SkinnedMesh mesh(g, nullptr);
  const Vec3 from = place(r, 0.1);
  const Quat turn = turned(r);
  mesh.bind(std::make_shared<Skeleton>(list), Mat4().compose(from, turn, Vec3(1.1, 1, 0.9)));
  const double bare = reachOf(mesh, f.getBone(Hips));
  g->skinIndex = of, g->skinWeight = weight;
  const Joint other;
  to.say("reach", bare, reachOf(mesh, f.getBone(Hips)), reachOf(mesh, f.getBone(Head)), reachOf(mesh, &other));
}

// ---- how a thing is taken --------------------------------------------------------------------------------------------------
void put(Log& to, const Grasp& g) {
  if (const HandleGrasp* h = g.handle()) to << "handle" << (h->hand ? letter(*h->hand) : "any") << h->round << h->handle << h->along << h->front << h->thick << h->either << h->arc;
  else { const SpotGrasp* s = g.spot(); to << "spot" << (s->hand ? letter(*s->hand) : "any") << s->round << s->thumb << s->fingers << s->palm << s->flat; }
}
void put(Log& to, const Handling& h) {
  if (h.grasps) for (const Grasp& g : *h.grasps) put(to, g);
  to << h.mouth << h.tip << h.base << h.up << h.level << h.weight << h.mass;
  if (h.box) to << h.box->at << h.box->size;
  else to << "no box";
  to << h.hangs;
  if (h.lies) for (const auto& [k, l] : *h.lies) to << k << l.base << l.up;
  if (h.spots) to << *h.spots;
  if (h.seats) for (const Handling::Seat& s : *h.seats) to << s.at << s.turn << s.tuck;
}
void put(Log& to, const Pads& p) { to << p.thumb << p.fingers << p.thumbFaces << p.fingersFace << p.lies, put(to, p.q); }
void put(Log& to, const Grip& g) { to << g.spin << g.roll << g.lift << g.position << g.quaternion, put(to, g.fingers), put(to, g.open); }
constexpr P3 SIZES[] = {{0.02, 0.06, 0.003}, {0.21, 0.004, 0.29}, {0.03, 0.03, 0.8}, {0.08, 0.1, 0.08}, {0.3, 0.32, 0.3}, {0.06, 0.2, 0.12}, {0.004, 0.2, 0.15}, {0.15, 0.22, 0.03}};
void kinds(Notes& to) {
  Rng r = rng(40);
  for (int k = 0; k < 8; k++) {
    Log log;
    for (const P3& size : SIZES) put(log, handlingFor(HandledKind(k), {.size = size})), put(log, handlingFor(HandledKind(k), {.at = place(r, 0.1).toArray(), .size = size}));
    to.say(Str(HANDLED_KINDS[k]), log);
  }
  for (int i = 0; i < 10; i++) {
    const auto root = std::make_shared<Group>(), thing = std::make_shared<Group>();
    root->position = place(r), root->quaternion = turned(r), thing->position = place(r), thing->quaternion = turned(r), root->add(thing);
    if (i) hang(*thing, box(0.03, 0.2, 0.02), r, 0.1), hang(*thing, rod(), r, 0.1);
    const KindBox own = ownBox(thing.get());
    Handling more;
    more.tip = 12, more.mass = 0.4, more.spots = Named<P3>{{"clasp", P3{0.1, 0.2, -0.3}}};
    handledAs(thing.get(), HandledKind(i % 8), {}, more);
    const auto how = handlingOf(thing.get());
    Handling heavy;
    heavy.mass = 2;
    Log log;
    log << own.at << own.size, put(log, *how);
    log << spot(thing.get(), "clasp")() << weightOf(how.get()) << weightOf(nullptr) << weightOf(&heavy) << refusal([&] { spot(thing.get(), "eye"); });
    to.say("thing" + std::to_string(i), log);
  }
}
void handling(Notes& to, const Str& who) {
  const Rig& rig = rigOf(who);
  Rng r = rng(60 + numberOf(who));
  for (const Hand h : SIDES) {
    const Str H = letter(h);
    const GripFrame g = gripFrame(rig, h);
    Log pads, shapes, again;
    for (const double c : {-0.3, 0.0, 0.2, 0.55, 1.0, 1.1}) put(pads, handPads(rig, h, c));
    to.say(H + "-pads", pads);
    for (int i = 0; i < 10; i++) {
      HandShape s;
      s.curl = r();
      if (i % 3 == 0) s.index = 0;
      if (i % 2) s.thumb = r();
      s.oppose = r(), s.flat = r(), s.span = r(), s.lay = i % 4 == 1;
      put(shapes, handPads(rig, h, s));
    }
    to.say(H + "-shapes", shapes);
    for (const double w : {0.0, 0.004, 0.013, 0.031, 0.05, 0.077, 0.1, 0.4}) {
      Log log;
      put(log, handOpen(rig, h, w)), put(log, handOpen(rig, h, w, true));
      for (const double lift : {0.0, 0.3, 0.85, 1.2}) { const Pads p = handLaid(rig, h, w, lift); put(log, p), log << laidGap(p); }
      to.say(H + "-wide" + text(w), log);
    }
    List<std::shared_ptr<Object3D>> things;
    const auto thingOf = [&] { return things.emplace_back(std::make_shared<Object3D>()).get(); };
    for (int k = 0; k < 8; k++) handledAs(thingOf(), HandledKind(k), KindBox{.size = SIZES[k]});
    handled(thingOf(), {.grasps = List<Grasp>{SpotGrasp{.hand = Hand::L, .thumb = {0, 0.01, -0.03}, .fingers = {0.01, 0, 0.03}}, SpotGrasp{.round = true, .thumb = {0.01, 0.02, 0}, .fingers = {0, 0.03, 0.05}}}, .mouth = P3{0.001, 0.2, 0}, .up = P3{0.1, 1, 0.2}});
    handled(thingOf(), {.grasps = List<Grasp>{SpotGrasp{.thumb = {0, -0.02, 0.01}, .fingers = {0.01, 0.03, 0.03}, .flat = true}, HandleGrasp{.hand = Hand::R, .handle = {0, 0.1, 0}, .thick = 0.07}}});
    thingOf();
    handled(thingOf(), {.grasps = List<Grasp>{SpotGrasp{.hand = h, .round = true, .thumb = {0, 0.085, -0.034}, .fingers = {0, 0.065, 0.034}, .palm = P3{-1, 0, 0}}}, .mouth = P3{0, 0.15, -0.034}, .tip = 40, .base = P3{0, 0, 0}, .level = true});
    for (size_t t = 0; t < things.size(); t++) {
      Object3D* thing = things[t].get();
      thing->position = place(r), thing->quaternion = turned(r);
      auto grasps = graspsFor(thing, h);
      Log of, taken;
      for (const auto& x : grasps) put(of, *x);
      grasps.insert(grasps.begin(), nullptr);
      for (const auto& grasp : grasps) for (const auto& [spin, roll, lift] : {V3{0, 0, 1}, V3{1.3, 2.2, 0.32}, V3{-0.4, 0.5, 0}}) put(of, gripOn(rig, h, thing, grasp, spin, roll, lift));
      to.say(H + "-grasps" + std::to_string(t), of);
      for (int i = 0; i < 3; i++) {
        const Vec3 from = place(r);
        Opt<Vec3> left, along;
        if (i != 1) left = place(r).normalize();
        const Grip best = i == 2 ? bestGrip(rig, h, thing, from, left, {}, 0.0) : bestGrip(rig, h, thing, from, left);
        const Vec3 at = place(r);
        const Quat turn = turned(r);
        const Vec3 up = place(r), toward = place(r);
        if (i != 1) along = place(r);
        Vec3 outAt;
        Quat outTurn;
        put(taken, best), put(taken, bestGrip(rig, h, thing, from, left, GripAs{at, turn, i ? &best : nullptr}));
        taken << pointFor(thing, &best, h, {0.1, 0.2, 0.3}) << pointFor(nullptr, nullptr, h, {0.1, 0.2, 0.3});
        const Quat way = thingTurn(thing, &best, h, up, toward, along, i == 2, i ? Opt<P3>() : Opt<P3>(P3{0, 0.3, 1}));
        handOn(best, at, way, g.position, outAt, outTurn);
        taken << way << outAt << outTurn;
      }
      to.say(H + "-taken" + std::to_string(t), taken);
    }
    // (asked again the other way about: nothing may hang on the order)
    for (size_t t = 0; t < things.size(); t++) put(again, bestGrip(rig, h, things[t].get(), Vec3(0.1 * double(t), 1, 0.2)));
    to.say(H + "-again", again);
  }
}

// ---- an arm that reaches ---------------------------------------------------------------------------------------------------
void reaching(Notes& to, const Str& who) {
  using namespace anim;
  const Rig& rig = rigOf(who);
  Rng r = rng(80 + numberOf(who));
  const Body f(rig);
  const Bare less{f};
  const Reacher whole(f), bare(less);
  to.say("none", elbowOf(whole, Hand::L).has_value());
  Log log;
  forced.most = 0;
  for (int i = 0; i < 400; i++) {
    const Hand h = i % 3 ? Hand::R : Hand::L;
    const double s = h == Hand::L ? 1 : -1;
    const Reacher& body = i % 10 == 7 ? bare : whole;
    const auto arm = [&] { for (const Bone b : {LeftUpperArm, LeftLowerArm, LeftHand}) log << f.bones[sided(h, b)]->quaternion; };
    if (i % 4 == 0) {
      f.root->position = place(r), f.root->quaternion = turned(r, 6);
      for (const Bone n : {Hips, Spine, Chest, Neck, Head, LeftShoulder, RightShoulder}) f.bones[n]->quaternion = turned(r, 0.6);
      for (const Hand S : SIDES) {
        const double w = S == Hand::L ? -1 : 1;
        Quat up = Quat().setFromAxisAngle({0, 0, 1}, w * r() * 1.4);
        f.bones[sided(S, LeftUpperArm)]->quaternion = up.multiply(turned(r, 0.8));
        f.bones[sided(S, LeftLowerArm)]->quaternion.setFromAxisAngle({0, 1, 0}, w * r() * 2);
        f.bones[sided(S, LeftHand)]->quaternion = turned(r, 1);
      }
    }
    f.bones[Chest]->updateWorldMatrix(true, false);
    const int kind = i % 5;
    const Vec3 p = place(r);
    Vec3 at = kind == 0 ? Vec3(p.x * 0.15, p.y * 0.3, p.z * 0.15) : kind == 1 ? Vec3(p.x * 0.9, p.y * 0.9, p.z * 0.9) : Vec3(s * (0.15 + 0.25 * p.x), 0.1 + 0.6 * p.y, 0.3 + 0.35 * p.z);
    const Vec3 target = f.bones[Chest]->localToWorld(at.multiplyScalar(rig.K));
    const double w = i % 6 == 0 ? 1 : i % 6 == 5 ? 0 : r();
    ReachHow how;
    if (i % 2) how.turn = turned(r);
    if (i % 7 == 2) how.pole = place(r).normalize();
    if (i % 5 == 3) how.wrist = true;
    if (i % 11 == 4) how.whole = true;
    if (i % 13 > 9) how.again = true;
    if (i % 17 == 5) how.pin = place(r).normalize();
    limiting.on = i % 19 != 8;
    if (i % 23 == 0) forced.most = 0;
    const double left = i % 9 ? reachTo(body, h, target, w, how) : reachTo(body, h, target);
    log << left << forced.most;
    const auto e = elbowOf(body, h);
    log << e->side << e->line, arm();
    if (i % 10 == 9) reachClear(body, h), arm();
    if (i % 12 == 11) reachEnd(body, h), arm();
    if (i % 25 == 24) to.say(std::to_string(i + 1), log), log = {};
  }
  limiting.on = true;
}

// ---- cords -----------------------------------------------------------------------------------------------------------------
void cord(Notes& to, const Str& id, bool mirror) {
  const auto g = props::makeProp(id, {.mirror = mirror});
  const auto root = std::make_shared<Group>();
  List<Mesh*> meshes;
  root->add(g), g->traverse([&](Object3D* o) { if (auto* m = dynamic_cast<Mesh*>(o)) meshes.push_back(m); });
  const List<Cord*> cords = cordsOf(g.get());
  Rng r = rng(100);
  Log log;
  for (const Cord* c : cords) log << c->name;
  to.say("names", log, cordOf(g.get()) == cords[0], cordOf(g.get(), cords.back()->name) == cords.back(), cordOf(g.get(), "nothing") != nullptr, cordsOf(root.get()).size());
  log = {};
  const auto tell = [&] {
    for (const Cord* c : cords) log << c->length << c->open << c->flying() << c->tied() << c->points;
    for (const Mesh* m : meshes) {
      const Geometry& a = *m->geometry;
      log << m->visible << a.position << a.normal;
      if (a.boundingSphere) log << a.boundingSphere->center << a.boundingSphere->radius;
      else log << 1e9;
    }
  };
  const auto said = [&](const char* what) { to.say(what, log), log = {}; };
  const auto frames = [&](int n, const char* what, const Fn<CordAround(Cord&, int)>& around, double dt = 1.0 / 60) {
    for (int i = 0; i < n; i++) {
      for (Cord* c : cords) { const CordAround a = around(*c, i); c->update(dt, a); }
      if (i % 5 == 4 || i == n - 1) tell();
    }
    said(what);
  };
  tell(), said("rest");
  root->position.set(0.3, 1.2, -0.2), root->quaternion = turned(r);
  Floats solids(21);
  for (int i = 0; i < 3; i++) {
    const Vec3 a = place(r, 0.6), b = place(r, 0.6);
    Vec3(a.x, a.y + 0.6, a.z).toArray(solids, i * 7), Vec3(b.x, b.y + 0.6, b.z).toArray(solids, i * 7 + 3), solids[i * 7 + 6] = float(0.08 + 0.1 * r());
  }
  const auto floor0 = [](Cord&, int) { return CordAround{.ground = 0.0}; };
  const auto nothing = [](Cord&, int) { return CordAround{}; };
  const auto hand = [](double x = 0.5) { return CordAround{.ground = 0.0, .other = Vec3(x, 1, 0.1)}; };
  frames(6, "still", [&](Cord&, int) { return CordAround{.solids = &solids}; });
  frames(20, "moved", [&](Cord&, int i) { root->position.x += 0.02, g->quaternion.setFromAxisAngle({0, 1, 0}, 0.08 * i), solids[2] = float(solids[2] + 0.01), solids[5] = float(solids[5] - 0.01); return CordAround{.ground = 0.1, .solids = &solids}; });
  frames(6, "slope", [](Cord&, int) { return CordAround{.ground = [](double x, double z) { return 0.2 * x - 0.1 * z + 0.3; }}; });
  frames(20, "swung", [&](Cord& c, int i) { c.swing(Vec3(cos(i * 0.5), 0.1, sin(i * 0.5)), 0.8); return CordAround{.ground = 0.0}; });
  frames(10, "hand", [&](Cord& c, int) { c.swing({}), c.other = true; return hand(); });
  frames(10, "handmoved", [&](Cord&, int i) { return hand(0.5 + 0.01 * i); }, 1.0 / 30);
  for (Cord* c : cords) c->other = false;
  frames(4, "let", floor0);
  for (Cord* c : cords) c->fly({1.5, 1.8, 2.5}, {.holds = true});
  frames(50, "thrown", [&](Cord&, int) { return hand(); });
  root->position.y += 0.1;
  frames(5, "held", nothing);
  for (Cord* c : cords) c->loose();
  frames(5, "loose", nothing);
  for (Cord* c : cords) c->back();
  frames(5, "back", floor0);
  for (Cord* c : cords) c->fly({1, 0.2, 1.4}, {.time = 0.4});
  frames(5, "flying", floor0);
  frames(1, "long", floor0, 0.3);
  frames(35, "flown", floor0);
  const auto post = std::make_shared<Object3D>();
  post->position.set(1, 1, 0.4), post->quaternion = turned(r);
  for (Cord* c : cords) c->tie(post.get(), {0.1, 0.2, 0});
  frames(10, "tied", [&](Cord&, int) { post->position.x += 0.01; return CordAround{.ground = 0.0}; });
  for (Cord* c : cords) c->settle();
  frames(3, "settled", floor0);
  for (Cord* c : cords) c->tie(Vec3(0.4, 0.9, 0.5));
  frames(6, "place", floor0);
  for (Cord* c : cords) c->untie(), c->ground = 0.25;
  frames(8, "own", floor0);
  frames(2, "nothing", nothing, 0);
  root->position.x += 3;
  frames(2, "away", nothing, 0);
  root->scale.set(1.4, 1.4, 1.4);
  frames(10, "large", nothing, 0.007);
}

// ---- aids, and what an outfit keeps ----------------------------------------------------------------------------------------
const Str AIDED[] = {"TPose", "Idle", "Walk", "Stroll", "Limp", "Drunk", "Sneak", "March", "Run", "Jog", "WalkBack", "StrafeLeft", "Skip", "Shamble", "Carry", "Wave", "Bow", "Sit", "SitDown", "SitGround", "StandUp", "Kneel", "KneelBoth", "Squat", "Crouch", "Sleep", "Lie", "Fall", "Die", "Stagger", "Dance", "Jump", "Leap", "TurnLeft", "Talk", "Nod", "Point", "Drink", "Give", "PickUp", "Throw", "HandsOnHips", "ArmsCrossed", "Shrug", "CarryHung", "Climb", "Roll", "Pray", "Mantle", "Swim"};
struct AidWay { const char* key; List<Str> tags; bool mirrored = false; Opt<Missing> missing; };
const AidWay AIDS[] = {{"cane", {"cane"}}, {"staff", {"staff"}}, {"crutch", {"crutch"}, true}, {"left", {"staff"}, false, Missing{.hand = Hand::R}}};
Aid aidOn(const Rig& rig, const AidWay& way) { return aidOf(rig, way.missing, way.tags, way.mirrored); }
Log tracks(const anim::ClipPtr& clip) {
  Log log;
  for (const KeyframeTrack& t : clip->tracks) log << t.name << t.times.size() << t.times << t.values;
  return log;
}
/** A clip with each aid, on one body after the other. */
void aided(Notes& to, const Str& n, int i) {
  for (int k = 0; k < 4; k++) {
    const Rig& rig = rigOf(BODIES[(i + k) % 9]);
    to.say(AIDS[k].key, tracks(anim::bakeClip(n, rig, {.mirror = (i + k) % 2 == 1, .aid = aidOn(rig, AIDS[k])})));
  }
}
/** The clips that take a thing from where it is kept, or put it back. */
List<std::pair<Str, ClipCarry>> carriers() {
  List<std::pair<Str, ClipCarry>> all;
  for (const auto* of : {&anim::HANDLE(), &anim::POCKETS()}) for (const auto& [n, d] : *of) if (d.carry) all.push_back({n, *d.carry});
  return all;
}
void carried(Notes& to, const Str& n, const ClipCarry& use) {
  for (const Str& who : {Str("usual"), Str("child")}) {
    const Rig& rig = rigOf(who);
    List<Kept> kept, other;
    for (const CarryId& id : use.points) for (const Str& holds : use.holds) if (const auto k = anim::usualCarry(rig, id, holds)) kept.push_back(*k);
    Log log;
    for (const Kept& k : kept) log << k.id << k.bone << k.holds << k.thing << k.inside << k.at << k.q << k.pull;
    to.say(who + "-kept", log);
    // (each of the ways on one of the two is enough)
    if (who == "usual") to.say("plain", tracks(anim::bakeClip(n, rig, {.kept = kept}))), to.say("swept", tracks(anim::bakeClip(n, rig, {.kept = kept, .swept = true})));
    else {
      for (const Kept& k : kept) other.push_back(mirrorKept(k));
      to.say("mirror", tracks(anim::bakeClip(n, rig, {.kept = other, .mirror = true})));
      if (!kept.empty()) kept.erase(kept.begin());
      to.say("second", tracks(anim::bakeClip(n, rig, {.kept = kept})));
    }
  }
}
void carrying(Notes& to) {
  Rng r = rng(120);
  Log names, near, turns, mirrored, uses;
  for (const CarryId& id : CARRY_IDS()) {
    const auto u = underTails(id);
    names << id << carryName(id) << mirrorCarry(id);
    if (u) names << u->bone << u->to;
    else names << "nothing";
  }
  to.say("names", names);
  for (const char* h : {"item", "sword", "canteen", "keys", "datapad", "pistol", ""}) near << nearHand(h);
  to.say("near", near);
  for (int i = 0; i < 40; i++) {
    const Vec3 y = place(r), z = place(r), at = place(r);
    Kept k;
    k.id = CARRY_IDS()[i % CARRY_IDS().size()], k.bone = LeftUpperLeg, k.at = at, k.q = turned(r), k.holds = "sword", k.pull = {0, -1, 0}, k.thing = true;
    k = mirrorKept(k);
    turns << carryTurn(y, z), mirrored << k.id << k.bone << k.at << k.q << k.holds << k.pull;
  }
  to.say("turns", turns), to.say("mirrored", mirrored);
  for (const auto& [n, use] : carriers()) { const ClipCarry u = mirrorUse(use); uses << u.hand << u.points << u.holds << u.both; }
  to.say("uses", uses);
  Log girths;
  put(girths, girthOf(0.04)), put(girths, girthOf({0.04, 0.02}));
  to.say("girths", girths);
  for (const Str& who : BODIES) {
    Log aids;
    for (const AidWay& way : AIDS) { const Aid a = aidOn(rigOf(who), way); aids << a.hand << (a.how == Aid::staff ? "staff" : "hang") << a.foot << a.tip << a.fwd; }
    to.say("aids-" + who, aids);
  }
}

// ---- what a clip throws and works ------------------------------------------------------------------------------------------
void throwing(Notes& to) {
  Rng r = rng(140);
  Log log;
  for (int i = 0; i < 200; i++) {
    List<V2> keys(1 + size_t(floor(r() * 4)));
    for (size_t k = 0; k < keys.size(); k++) { const double t = double(k) * 0.4 + r() * 0.3; keys[k] = {t, r()}; }
    log << keyed(keys, r() * 2);
    const auto end = [&]() -> std::array<double, 7> { const Vec3 p = place(r, 0.5); const Quat q = turned(r); return {p.x, p.y, p.z, q.x, q.y, q.z, q.w}; };
    List<TossWay> ways(1 + size_t(floor(r() * 3)));
    for (size_t k = 0; k < ways.size(); k++) {
      TossWay& w = ways[k];
      w.from = double(k) * 0.5 + r() * 0.2;
      w.to = w.from + 0.1 + r() * 0.4;
      w.into = comes(r, 0.5) ? Hand::L : Hand::R;
      w.bounce = comes(r, 0.4);
      w.spin = comes(r, 0.4) ? r() * 3 : 0;
      w.a = end();
      w.b = end();
    }
    const Hand hand = comes(r, 0.5) ? Hand::L : Hand::R;
    const double T = 0.6 + r();
    const bool loop = comes(r, 0.5);
    const Tossed at = tossAt(hand, ways, r() * T, T, loop);
    if (at.way) log << int(at.way - ways.data()) << at.u;
    else log << at.hand;
    Vec3 p;
    Quat q;
    const double u = r();
    const Vec3 middle = place(r, 0.1);
    tossed(ways[0], u, middle.toArray(), r() * 0.1, p, q);
    log << p << q;
    if (i % 20 == 19) to.say(std::to_string(i + 1), log), log = {};
  }
}
/** The parts of the things a clip works: a bolt that is drawn, a drawer, a page. */
void working(Notes& to, const Str& n) {
  const anim::ClipInfo& info = anim::CLIP_INFO().at(n);
  Named<List<anim::GunWork>> by;
  for (const anim::GunWork& w : info.works) if (!w.prop.empty()) by[w.prop].push_back(w);
  for (const auto& [id, works] : by) for (const bool mirror : {false, true}) {
    const auto thing = props::makeProp(id, {.mirror = mirror});
    const auto root = std::make_shared<Object3D>(), L = std::make_shared<Object3D>(), R = std::make_shared<Object3D>();
    Log log;
    root->position.set(0.1, 1.2, 0.3), L->position.set(0.2, 0.1, 0.05), L->quaternion.set(0.1, 0.2, 0.3, 0.9).normalize(), R->position.set(-0.2, 0.15, 0.1), R->quaternion.set(-0.3, 0.1, 0.2, 0.8).normalize();
    root->add(L).add(R), R->add(thing);
    for (int k = 0; k <= 12; k++) {
      workParts(thing.get(), works, (info.duration * k) / 12, {L.get(), R.get()}, mirror ? Hand::R : Hand::L);
      for (const auto& [name, o] : props::propParts(thing.get())) log << name << o->visible << o->position << o->quaternion << o->scale;
    }
    to.say(mirror ? id + "-mirrored" : id, log);
  }
}

// ---- packs of things -------------------------------------------------------------------------------------------------------
/** A thing as it comes out of a pack: all that hangs on it, and what it says of itself. */
Log made(Group& g) {
  const UserData u = saidBy(&g);
  List<Str> names;
  for (const auto& [name, o] : props::propParts(&g)) names.push_back(name);
  names.insert(names.end(), u.bends.begin(), u.bends.end());
  for (const Str& name : names) props::propPart(&g, name, 0.4);
  Log log;
  log << u.prop << u.pinch << u.mirrored << u.bends;
  put(log, u.girth, "no girth");
  if (u.strung) log << u.strung->reach << u.strung->nock << u.strung->with;
  else log << "not strung";
  g.traverse([&](Object3D* o) {
    log << o->name << o->visible << o->position << o->quaternion;
    const auto* m = dynamic_cast<Mesh*>(o);
    if (!m) return;
    const Geometry& a = *m->geometry;
    log << saidBy(m).channel << saidBy(m).noInk << a.position << a.normal << a.index;
    for (const Morph& s : a.morphs) log << s.name << s.position;
    log << m->morphTargetInfluences;
  });
  return log;
}
/** Every seventh thing, in pieces and whole, through a pack and back. */
void packed(Notes& to, const Str& id) {
  game::PropAsk one, whole;
  one.id = whole.id = id, whole.key = "whole", whole.whole = true;
  const game::PropPack pack(game::unpackProps(game::packProps(game::propPackData({one, whole}, {.lod = 1}))));
  for (const Str& key : {id, Str("whole")}) for (const bool mirror : {false, true}) to.say(key + (mirror ? "-mirrored" : ""), made(*pack.make(key, {.mirror = mirror})));
}
void packs(Notes& to) {
  List<game::PropAsk> asks = game::asked({"cup", "sword", "axe", "signshield", "book", "saw"});
  game::PropAsk cup, rifle;
  cup.id = "cup", cup.key = "redcup", cup.colors = {{"main", "#aa2211"}}, cup.hand = 0.8, cup.condition = "torn";
  rifle.id = "rifle", rifle.whole = true;
  asks.push_back(cup), asks.push_back(rifle);
  const List<uint8_t> whole = game::packProps(game::propPackData(asks, {.atlas = 512}));
  const game::PropPackData data = game::unpackProps(whole);
  const game::PropPack pack(data);
  const game::GameArrays& g = data.game.opaque;
  Rng r = rng(160);
  Log entries, near, clips, several;
  for (const auto& p : data.props) entries << p.key << p.id << p.hand << p.body << p.whole;
  to.say("entries", entries << pack.keys());
  to.say("mesh", g.position, g.normal, g.uv, g.index);
  to.say("atlas", data.game.atlas);
  for (const double hand : {0.7, 0.75, 0.9, 0.95, 1.0}) near << pack.keyFor("cup", hand).value_or("none");
  to.say("near", near << pack.keyFor("cup", 1, Str("redcup")).value_or("none") << pack.keyFor("spade").value_or("none"));
  to.say("none", pack.make("spade") != nullptr);
  List<uint8_t> other = whole, later = whole;
  other[0] = 0, later[4] = 9;
  Log damaged;
  for (const List<uint8_t>& b : {List<uint8_t>(), other, later}) damaged << refusal([&] { game::unpackProps(b); });
  to.say("damaged", damaged << refusal([] { game::propPackData(game::asked({"cup", "cup"})); }) << refusal([&] { game::unpackProps(game::packGame(data.game)); }));
  // (one that is cut short is refused by both, each in its own words)
  to.say("short", refusal([&] { game::unpackProps(List<uint8_t>(whole.begin(), whole.end() - 5000)); }) != "nothing");
  const List<Str>& names = anim::CLIP_NAMES();
  for (const Str& n : names) clips << n << join(game::clipProps({n})) << join(game::clipProps({n}, true));
  to.say("clips", clips);
  for (int i = 0; i < 30; i++) {
    List<Str> some;
    for (int k = 0; k < 4; k++) some.push_back(pick(r, names));
    several << join(game::clipProps(some, true));
  }
  to.say("several", several);
}

// ---- a person out of a pack ------------------------------------------------------------------------------------------------
const char* const ARMED = R"({"parts":{"belt":"gunbelt","glasses":"goggles","hat":"none"},"body":{"height":1.62}})";
FlexoidConfig played(const Str& who) { return who == "knight" ? PRESETS().at("Knight") : who == "armed" ? configOf(readJson(ARMED)) : randomConfig(31); }
/** Who walks and jumps by the clips that were kept, comes nearer, and takes a thing. */
void playing(Notes& to, const Str& who) {
  const game::GameData all = Flexoid::gameData(played(who), List<game::GameOptions>{{.lod = 3}, {.lod = 2, .atlas = 256}}, {}, Flexoid::ALL_OUT, {"Walk", "Wave", "Idle", "Jump"});
  const auto it = PlayFigure::fromGameData(std::make_shared<const game::GameData>(game::unpackGame(game::packGame(all))));
  PlayFigure& f = *it;
  Log marks;
  const auto pose = [&] {
    Log log;
    f.object->updateMatrixWorld(true);
    for (const Joint* b : f.skeleton->bones) log << b->matrixWorld;
    log << f.eyePoint(false) << f.playing().value_or("nothing") << f.clipTime();
    f.object->traverse([&](Object3D* o) { if (const auto* m = dynamic_cast<Mesh*>(o)) log << m->morphTargetInfluences; });
    return log;
  };
  const auto step = [&](int n, const char* what) { Log log; for (int i = 1; i <= n; i++) { f.update(1.0 / 30); if (i % 8 == 0 || i == n) log << pose(); } to.say(what, log); };
  f.seed = 5, f.onMark = [&](const anim::ClipMark& m, const Str& clip) { marks << m.kind << m.bone << clip; };
  to.say("clips", f.clipNames(), f.getClip("Walk") != nullptr, f.getClip("Walk", true) != nullptr, f.getClip("Run") != nullptr, f.levels().size(), pose());
  f.play("Walk"), step(40, "walk");
  f.expression().face = "grin", f.expression().say("Good morning to you all");
  PlayClipOptions fast, other;
  fast.fade = 0.1, fast.speed = 1.3, other.mirror = true;
  f.play("Jump", fast), step(40, "jump");
  f.setLevel(1), step(4, "near");
  if (const auto things = f.thingsOut(); !things.empty()) f.hold(things[0], Hand::R), step(9, "holds");
  to.say("refused", refusal([&] { f.play("Run"); }), refusal([&] { f.play("Walk", other); }));
  f.stop(), to.say("stopped", pose(), marks);
}
/** What a worker builds for another thread, and what it says of what cannot be built. */
void served(Notes& to) {
  const auto local = game::localWorker(), thread = game::threadWorker();
  int i = 0;
  for (const char* config : {ARMED, R"({"parts":{"hat":"nothing of ours"}})", R"({"parts":{"top":"tshirt"}})"}) {
    game::BuildRequest wanted;
    wanted.config = configOf(readJson(config)), wanted.game = {.lod = i == 2 ? 2 : 3}, wanted.face = i ? 0 : 64;
    if (i == 2) wanted.game.atlas = 64;
    if (!i) wanted.out = {"hipR"};
    const Str n = std::to_string(i++);
    const auto tell = [&](const char* way, const game::BuildReply& reply) {
      Log all;
      all << (reply.error.empty() ? "built" : reply.error);
      if (const auto& d = reply.data) {
        const game::GameArrays& a = d->opaque;
        all << d->K << a.position << a.normal << a.uv << a.color << a.index << d->atlas << d->stats.triangles;
        if (d->things) for (const game::GameThing& t : *d->things) all << t.id << t.arrays.position;
      }
      to.say(way + n, all);
    };
    tell("answer", game::answer(wanted));
    for (const auto& [way, worker] : {std::pair("local", local), std::pair("thread", thread)}) {
      bool done = false;
      worker->build(wanted, [&, way = way](const game::BuildReply& reply) { tell(way, reply), done = true; });
      while (!done) turn(), std::this_thread::yield();
    }
  }
}
}  // namespace

List<Job> area_hands() {
  List<Job> out{job("kinds", kinds), job("carrying", carrying), job("throwing", throwing), job("packs", packs), job("served", served)};
  for (const char* who : {"knight", "armed", "anyone"}) out.push_back(job(Str("playing ") + who, [=](Notes& to) { playing(to, who); }));
  for (const Str& who : BODIES) {
    out.push_back(job("hold " + who, [=](Notes& to) { hold(to, who); }));
    out.push_back(job("handling " + who, [=](Notes& to) { handling(to, who); }));
    out.push_back(job("reaching " + who, [=](Notes& to) { reaching(to, who); }));
  }
  List<Str> corded;
  for (const props::PropDef& d : props::DEFS().all) if (!d.cords.empty()) corded.push_back(d.id);
  std::sort(corded.begin(), corded.end());
  for (const Str& id : corded) for (const bool mirror : {false, true}) out.push_back(job("cord " + id + (mirror ? " mirrored" : ""), [=](Notes& to) { cord(to, id, mirror); }));
  for (int i = 0; i < int(std::size(AIDED)); i++) out.push_back(job("aided " + AIDED[i], [=](Notes& to) { aided(to, AIDED[i], i); }));
  for (const auto& of : carriers()) out.push_back(job("carried " + of.first, [=](Notes& to) { carried(to, of.first, of.second); }));
  for (const auto& of : anim::CLIP_INFO()) if (std::any_of(of.second.works.begin(), of.second.works.end(), [](const auto& w) { return !w.prop.empty(); })) out.push_back(job("working " + of.first, [n = of.first](Notes& to) { working(to, n); }));
  const auto& ids = props::PROP_IDS();
  for (size_t i = 0; i < ids.size(); i += 7) out.push_back(job("packed " + ids[i], [id = ids[i]](Notes& to) { packed(to, id); }));
  return out;
}

}  // namespace fx::test
