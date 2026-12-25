// Scenes of those who act: bodies that fall, and performers in a cast who go, sit, look, reach, take, give, are led, fall
// and leap. (native/test/world_worldB.ts is the same for Node.)
#include "../world/perform.h"
#include "../world/ragdoll.h"
#include "../world/solids.h"
#include "world.h"

namespace fx::test {

using namespace fx::world;
using world::Solid;

namespace {

Solid box(double x, double z, double w, double d, double h = 0.75, double yaw = 0) { return {.at = {x, 0, z}, .size = Vec3(w, h, d), .yaw = yaw}; }
Solid post(double x, double z, double radius, double height) { return {.at = {x, 0, z}, .radius = radius, .height = height}; }
Solid table() { return box(0, 1.5, 1.4, 0.8); }
void face(Object3D& o, double yaw) { o.quaternion.setFromEuler({0, yaw, 0}); }
/** The same for each of the three bodies. */
void each(List<Scene>& to, const Str& name, const Fn<void(Tale&, const Str& body)>& play) {
  for (const Str& body : BODIES) to.push_back({name + " " + body, [=](Tale& t) { play(t, body); }});
}

// ---- bodies that fall --------------------------------------------------------------------------------------------------------
/** A body that stands (or whatever else its clip has it do) and is a doll from some moment on. */
struct Doll {
  Tale& t;
  std::unique_ptr<Flexoid> made;
  Flexoid& f;
  Ragdoll doll;
  Doll(Tale& t, const Str& body, const Str& clip, double at = 0, const Terrain& terrain = FLAT(), const Fn<void(FlexoidConfig&)>& dress = {}) : t(t), made(figure(body, dress)), f(*made), doll(f, terrain) {
    f.play(clip, {{.fade = 0, .at = at}});
    run(8);
  }
  void step() {
    f.update(DT);
    doll.update(DT);
    t.say("doll", {doll.active(), doll.atRest()});
    if (doll.active()) for (const auto& p : doll.points) t.say(boneName(p.bone), {p.at, p.radius});
    // (the shoulders' own bones, which go with whatever turned the arm: here the doll, after the figure's `update`)
    f.object->updateMatrixWorld(true);
    for (const Bone bone : {LeftDeltoid, LeftArmTwist, RightDeltoid, RightArmTwist}) t.thing(boneName(bone), *f.getBone(bone));
    t.step({&f});
  }
  void run(int steps) { for (int i = 0; i < steps; i++) step(); }
  void start(const FallOptions& opts = {}) { doll.start(opts); }
  /** Down until it lies still. */
  void down(int most = 300) { for (int i = 0; i < most && !doll.atRest(); i++) step(); }
  Lying lies() {
    const Lying l = doll.lies();
    t.say(Str(l.on == Lying::back ? "back" : "front") + " " + l.clip, {l.at, l.yaw});
    return l;
  }
  /** And up again, the clip taking it from the doll. */
  void up() {
    const Lying l = lies();
    f.object->position = l.at;
    face(*f.object, l.yaw);
    f.play(l.clip, {{.fade = 0}});
    f.update(0);
    doll.release(0.3);
    doll.update(0);
    run(60);
  }
};
FallOptions blow(Bone bone, double x, double y, double z, double speed) { return {.blow = Blow{.bone = bone, .dir = {x, y, z}, .speed = speed}}; }
void falls(List<Scene>& to) {
  each(to, "ragdoll falls back and gets up", [](Tale& t, const Str& body) {
    Doll d(t, body, "Idle");
    d.start(blow(Chest, 0, 0, -1, 4));
    d.down();
    d.up();
  });
  each(to, "ragdoll falls on its front out of a walk", [](Tale& t, const Str& body) {
    Doll d(t, body, "Walk");
    d.start(blow(Chest, 0, 0, 1, 4));
    d.down();
    d.up();
  });
  each(to, "ragdoll goes limp", [](Tale& t, const Str& body) {
    Doll d(t, body, "Idle");
    d.start();
    d.run(20);
    d.lies();
    d.down();
    d.doll.release();
    d.run(30);
  });
  each(to, "ragdoll is thrown", [](Tale& t, const Str& body) {
    Doll d(t, body, "Fall");
    d.f.object->position.y = 1.5;
    face(*d.f.object, 0.7);
    d.run(5);
    d.start({.velocity = Vec3(2, -3, 0)});
    d.run(40);
    // struck again on its way, and again as it lies
    d.start({.velocity = Vec3(0.5, 1, 0.5), .blow = Blow{.bone = LeftHand, .dir = {0.3, 1, 0.2}, .speed = 5}});
    d.down();
    d.start(blow(Head, 1, 0.2, 0, 7));
    d.down();
  });
  each(to, "ragdoll is struck off its feet to the side", [](Tale& t, const Str& body) {
    Doll d(t, body, "Idle", 0.78);
    d.start(blow(Hips, 1, 0, 0, 12));
    d.down(400);
    d.lies();
  });
  each(to, "ragdoll falls against what is solid", [](Tale& t, const Str& body) {
    Doll d(t, body, "Idle", 0, {.ground = [](double x, double, double from) {
      const double h = x < -0.7 ? 2 : 0;
      return h > from + 0.36 ? 0 : h;
    }});
    d.doll.solids = world::solids({box(0, -1, 1.2, 0.6, 0.6), box(0.9, -0.2, 0.4, 0.4, 0.5, 0.6), post(0.5, 0.4, 0.2, 2)});
    d.start(blow(Chest, -0.6, 0, -1, 4));
    d.down(400);
  });
  each(to, "ragdoll falls down a slope", [](Tale& t, const Str& body) {
    Doll d(t, body, "Run", 0.2, {.ground = [](double, double z, double) { return max(-1.2, min(0, -0.5 * z)); }});
    d.start({.velocity = Vec3(0, 0, 3), .blow = Blow{.bone = Spine, .dir = {0.2, 0, 1}, .speed = 3}});
    d.down(400);
    d.up();
  });
  each(to, "ragdoll falls off a seat", [](Tale& t, const Str& body) {
    Doll d(t, body, "Sit");
    d.doll.solids = world::solids({box(0, -0.2, 0.5, 0.4, 0.4)});
    d.start(blow(Head, 0.4, 0, 1, 3));
    d.down(400);
  });
  each(to, "ragdoll falls, lies and is dragged", [](Tale& t, const Str& body) {
    Doll d(t, body, "Run", 0.1);
    d.start({.velocity = Vec3(0.4, 0, 1.5), .blow = Blow{.bone = RightHand, .dir = {0.5, 0.6, -1}, .speed = 6}});
    d.down();
    d.lies();
    d.run(12);
    // by a hand along the ground, by both arms, and by a box that shoves it on
    for (int i = 0; i < 15; i++) d.start(blow(LeftHand, 1, 0.3, -0.4, 2.2)), d.run(5);
    for (int i = 0; i < 10; i++) d.start(blow(i % 2 ? LeftLowerArm : RightLowerArm, -0.2, 0.5, -1, 2.5)), d.run(4);
    d.doll.solids = world::solids({box(d.doll.points[0].at.x, d.doll.points[0].at.z + 1.6, 2, 0.4, 0.5, 0.2)});
    d.start();
    for (int i = 0; i < 60; i++) d.doll.solids[0]->at.z -= 1.5 * DT, d.step();
    d.down();
    d.up();
  });
  each(to, "ragdoll falls without a shin", [](Tale& t, const Str& body) {
    Doll d(t, body, "Idle", 0, FLAT(), [](FlexoidConfig& c) { c.missing = Missing{.leg = Hand::L, .legAt = "shin"}; });
    d.start(blow(Chest, 0, 0, -1, 4));
    d.down();
  });
  each(to, "ragdoll falls without a hand and a thigh", [](Tale& t, const Str& body) {
    Doll d(t, body, "Idle", 0, FLAT(), [](FlexoidConfig& c) { c.missing = Missing{.leg = Hand::R, .legAt = "thigh", .hand = Hand::L}; });
    d.start(blow(Chest, 0.5, 0, 1, 4));
    d.down();
    d.up();
  });
}

// ---- a stage -----------------------------------------------------------------------------------------------------------------
using Kind = CastEvent::Kind;
const char* wordOf(Kind kind) {
  constexpr const char* WORDS[] = {"took", "let", "short", "blocked", "moved", "fell", "landed", "leapt"};
  return WORDS[static_cast<int>(kind)];
}
const char* wordOf(LetWhy why) {
  constexpr const char* WORDS[] = {"put", "given", "freed", "taken", "reset"};
  return WORDS[static_cast<int>(why)];
}
Str wordOf(Hand hand) { return hand == Hand::L ? "L" : "R"; }

/** A cast, what there is in its scene, and all that comes of it told every step. */
class Stage {
  List<std::unique_ptr<Flexoid>> made;
  /** (all there have been: one who goes from the cast in the middle of something is still there to go) */
  List<std::shared_ptr<Performer>> been;

 public:
  Tale& t;
  const std::shared_ptr<Object3D> scene = std::make_shared<Object3D>();
  List<std::pair<Str, std::shared_ptr<Object3D>>> what;
  std::unique_ptr<Cast> own;
  List<std::pair<Str, std::shared_ptr<Performer>>> who;

  explicit Stage(Tale& t, const CastOptions& opts = {}) : t(t) { world(opts); }
  ~Stage() { who.clear(), been.clear(); }
  Cast& cast() { return *own; }
  /** Another cast in another world, with nobody in it yet. */
  void world(const CastOptions& opts = {}) {
    for (const auto& [name, p] : who) own->remove(p);
    who.clear(), been.clear();
    own = std::make_unique<Cast>(opts);
    own->on([this](const CastEvent& e) { told(e); });
  }
  Performer& join(const Str& name, Flexoid& f, const PerformerOptions& opts = {}) {
    scene->add(opts.root ? opts.root : f.object);
    who.push_back({name, own->add(f, opts)});
    been.push_back(who.back().second);
    return *been.back();
  }
  /** One who is in no cast yet. */
  Flexoid& make(const Str& body, const Fn<void(FlexoidConfig&)>& dress = {}) {
    made.push_back(figure(body, dress));
    return *made.back();
  }
  Performer& body(const Str& name, const Str& body, const PerformerOptions& opts = {}, const Fn<void(FlexoidConfig&)>& dress = {}) { return join(name, make(body, dress), opts); }
  void part(const Performer& p) {
    own->remove(const_cast<Performer*>(&p));
    std::erase_if(who, [&](const auto& w) { return w.second.get() == &p; });
  }
  Object3D* thing(const Str& name, const std::shared_ptr<Object3D>& o, const Vec3& at) {
    o->position = at;
    scene->add(o);
    what.push_back({name, o});
    return o.get();
  }
  /** What says so when it is called. */
  Fn<void()> says(const Str& word) { return [this, word] { t.say(word); }; }
  Fn<void(Unable)> fails(const Str& word) { return [this, word](Unable why) { t.say(word + (why == Unable::taken ? ": taken" : ": short")); }; }
  void step(double dt = DT) {
    own->update(dt);
    hear();
  }
  void run(double seconds, const Fn<void()>& also = {}) {
    for (int i = 0, n = static_cast<int>(round(seconds * 60)); i < n; i++) {
      step();
      if (also) also();
    }
  }
  /** Until nobody is busy, or for so long. */
  void until(double seconds = 20, const Fn<void()>& also = {}) {
    for (int i = 0, n = static_cast<int>(round(seconds * 60)); i < n; i++) {
      step();
      if (also) also();
      if (i > 12 && std::none_of(own->all.begin(), own->all.end(), [](const auto& p) { return p->busy(); })) break;
    }
  }

 private:
  Str nameOf(const std::shared_ptr<Performer>& p) const {
    for (const auto& [name, q] : who) if (q == p && p) return name;
    return p ? "somebody" : "nobody";
  }
  Str called(const std::shared_ptr<Object3D>& o) const {
    for (const auto& [name, q] : what) if (q == o && o) return name;
    return o ? "something" : "nothing";
  }
  void told(const CastEvent& e) {
    const Str word = nameOf(e.who) + " " + wordOf(e.kind) + " " + (e.hand ? wordOf(*e.hand) : Str("-")) + " " + called(e.thing);
    if (e.kind == Kind::took) t.say(word + " from " + nameOf(e.from));
    else if (e.kind == Kind::let) t.say(word + " " + wordOf(e.why), {e.velocity});
    else if (e.kind == Kind::fellShort || e.kind == Kind::blocked) t.say(word, {e.by});
    else if (e.kind == Kind::moved) t.say(word + " " + called(e.part));
    else if (e.kind == Kind::landed) t.say(word, {e.drop});
    else t.say(word);
  }
  void hear() {
    for (const auto& [name, p] : who) t.say(name, {p->at(), p->yaw(), static_cast<int>(p->state), p->busy(), p->looks.head, p->looks.down, p->looks.chest, p->looks.waist});
    for (const auto& [name, o] : what) t.thing(name, *o);
    const auto f = [&](int i) { return &who[i].second->flexoid; };
    if (who.empty()) t.step();
    else if (who.size() == 1) t.step({f(0)});
    else if (who.size() == 2) t.step({f(0), f(1)});
    else t.step({f(0), f(1), f(2)});
  }
};
double size(const Performer& p) { return p.flexoid.rig.params.height / 1.75; }
/** A place before somebody, as it is for a body of 1.75 m, in the scene. */
Vec3 before(const Performer& p, double x, double y, double z) {
  p.root->updateWorldMatrix(true, false);
  return p.root->localToWorld(Vec3(x, y, z).multiplyScalar(size(p)));
}
Quat turned(double x, double y, double z) { return Quat().setFromEuler({x, y, z}); }

// ---- things ------------------------------------------------------------------------------------------------------------------
std::shared_ptr<Object3D> thing(Handling how) {
  auto o = std::make_shared<Object3D>();
  handled(o.get(), std::move(how));
  return o;
}
std::shared_ptr<Object3D> plain() { return std::make_shared<Object3D>(); }
std::shared_ptr<Object3D> aCup() { return thing({.grasps = List<Grasp>{SpotGrasp{.round = true, .thumb = {0, 0.028, -0.04}, .fingers = {0, 0.002, 0.038}, .palm = P3{-1, 0, 0}}}, .mouth = P3{0, 0.188, 0}, .tip = 14, .base = P3{0, -0.065, 0}, .level = true}); }
std::shared_ptr<Object3D> aBurger() { return thing({.grasps = List<Grasp>{SpotGrasp{.round = true, .thumb = {-0.03, -0.034, -0.025}, .fingers = {-0.052, 0.036, -0.025}, .palm = P3{-1, 0, 0}, .flat = true}}, .mouth = P3{0, 0.004, -0.065}, .tip = 8, .base = P3{0, -0.039, 0}, .level = true}); }
std::shared_ptr<Object3D> anApple() { return thing({.grasps = List<Grasp>{SpotGrasp{.round = true, .thumb = {0, 0, -0.038}, .fingers = {0, 0, 0.038}}}, .mouth = P3{0, 0.01, -0.036}, .tip = 5, .base = P3{0, -0.038, 0}}); }
std::shared_ptr<Object3D> aBag() {
  Handling how{.grasps = List<Grasp>{HandleGrasp{.round = true, .handle = {0, 0, 0}, .thick = 0.022, .either = true, .arc = 100}}, .weight = P3{0, 0, 0.2}, .box = Handling::Box{.at = P3{0, 0, 0.2}, .size = {0.1, 0.44, 0.3}}};
  how.lies.emplace()["flat"] = {.base = {-0.05, 0, 0.2}, .up = {1, 0, 0}};
  return thing(std::move(how));
}
std::shared_ptr<Object3D> aStrap() {
  Handling how{.grasps = List<Grasp>{HandleGrasp{.round = true, .handle = {0, 0, 0}, .thick = 0.02, .either = true}}};
  how.spots.emplace()["tip"] = {0, 0.22, 0};
  return thing(std::move(how));
}
std::shared_ptr<Object3D> aKnob() { return thing({.grasps = List<Grasp>{HandleGrasp{.round = true, .handle = {0, 0, 0}, .along = {1, 0, 0}, .thick = 0.022, .either = true}}}); }
std::shared_ptr<Object3D> seats(List<Handling::Seat> all) { return thing({.seats = std::move(all)}); }
std::shared_ptr<Object3D> aBench() { return seats({{.at = {-0.35, 0.45, 0}, .tuck = 0.2}, {.at = {0.35, 0.45, 0}, .tuck = 0.2}}); }
std::shared_ptr<Object3D> aCouch() { return seats({{.at = {0, 0.45, 0}}, {.at = {0.7, 0.45, 0}}}); }

// ---- the sums ----------------------------------------------------------------------------------------------------------------
void sums(List<Scene>& to) {
  to.push_back({"perform ways round", [](Tale& t) {
    const auto way = [&](const Str& name, const Vec3& from, const Vec3& to, const Solids& all, double room = 0.3, double height = 1.75) {
      const List<Vec3> marks = wayRound(from, to, all, room, height);
      t.say(name, {marks.size()});
      for (const Vec3& m : marks) t.say("by", {m});
      t.step();
    };
    way("nothing", {0, 0, 0}, {0, 0, 3}, {});
    way("beside", {0, 0, 0}, {2, 0, 0}, solids({table()}));
    way("table", {0, 0, 0}, {0, 0, 3}, solids({table()}), 0.3);
    way("against", {0, 0, 3}, {0, 0, 0.95}, solids({table()}), 0.3);
    way("rug", {0, 0, 0}, {0, 0, 3}, solids({{.at = {0, 0, 1.5}, .size = Vec3(2, 0.02, 2)}}));
    way("lamp", {0, 0, 0}, {0, 0, 3}, solids({{.at = {0, 2.1, 1.5}, .size = Vec3(1, 0.3, 1)}}));
    way("lamp for a giant", {0, 0, 0}, {0, 0, 3}, solids({{.at = {0, 2.1, 1.5}, .size = Vec3(1, 0.3, 1)}}), 0.4, 2.3);
    way("from against", {0, 0, 1.09}, {0, 0, 3}, solids({table()}), 0.3);
    way("from in it", {0, 0, 1.15}, {0, 0, 3}, solids({table()}), 0.3);
    way("to against", {0.1, 0, 2.6}, {0.1, 0, 1.095}, solids({table()}), 0.3);
    way("into a gap", {0, 0, -1.5}, {0, 0, 0.55}, solids({box(0, 0, 1.6, 0.8), box(0, 1.1, 1.6, 0.8)}), 0.34);
    for (const V2& at : {V2{0.65, 1}, V2{0.55, 1.05}}) {
      const double door = at[0], x = at[1], l = 0.67 - door / 2 + 3, r = 3 - 0.67 - door / 2;
      way("door", {-1.6, 0, 3.6}, {x, 0, -0.9}, solids({box(0, -3, 6, 0.2, 2.5), box(-3, 0, 0.2, 6, 2.5), box(3, 0, 0.2, 6, 2.5), box(-3 + l / 2, 3, l, 0.2, 2.5), box(3 - r / 2, 3, r, 0.2, 2.5), box(0, -0.6, 1.8, 0.8)}), 0.34);
    }
    way("big", {-0.35, 0, 0.65}, {-1.92, 0, 0.5}, solids({box(0, 0, 2, 0.9), box(0, 1.025, 1.8, 0.35, 0.45), box(-0.7, -1.055, 0.45, 0.45, 0.9), box(0, -1.055, 0.45, 0.45, 0.9), box(0.7, -1.055, 0.45, 0.45, 0.9), box(1.605, 0, 0.45, 0.45, 0.9)}), 0.4, 2.05);
    way("turned", {-2, 0, 0}, {2, 0, 0.1}, solids({box(0, 0, 1, 1, 1, 0.5), post(1, -0.6, 0.3, 1), post(-1, 0.5, 0.2, 2), box(0.2, 1.2, 0.5, 2, 1, -0.3)}));
    // shut in on all sides
    way("no way", {0, 0, 0}, {0, 0, 3}, solids({box(0, 1, 3, 0.2), box(0, -1, 3, 0.2), box(1, 0, 0.2, 3), box(-1, 0, 0.2, 3)}));
  }});
  to.push_back({"perform kept out", [](Tale& t) {
    const Solids all = solids({table(), post(3, 0, 0.2, 2), box(-2, 0, 1, 0.4, 1, 0.7)});
    const auto out = [](Vec3 p, const Solids& of, double room = 0, double height = 1.75) { return keepOut(p, of, room, height); };
    for (int i = 0; i < 40; i++) {
      const double x = -3 + (i % 8) * 0.9, z = -0.4 + (i / 8) * 0.55;
      t.say("out", {out({x, 0, z}, all, 0.2), out({x, 0, z}, all), out({x, 0.8, z}, all, 0.1, 1.2)});
      t.step();
    }
    Vec3 p(0.6, 0, 1.5);
    t.say("post", {out({3, 0, 0}, all, 0.1), out({3.05, 0, 0}, {all[1]}, 0.1), keepOut(p, *all[0], 0.2)});
  }});
  to.push_back({"perform turns", [](Tale& t) {
    for (int i = 0; i < 12; i++) {
      const double a = i * 0.7;
      const Vec3 x(cos(a), 0.3 * sin(2 * a), sin(a)), y(0.2, 1, 0.1 * i);
      t.say("hand", {handTurn(Hand::L, x, y), handTurn(Hand::R, x, y)});
      const auto o = plain(), bag = aBag();
      const Where wants{{0.1 * i, 1, 0.3}, turned(a, 0.3, 0.1 * i)}, out = hanging(bag.get(), wants, {0.1 * i, 1.1, 0.25});
      t.say("hangs", {out.at, out.turn});
      // (one whose weight is at the hand hangs as it is)
      const Where as = hanging(plain().get(), wants, wants.at);
      t.say("as it is", {as.at, as.turn});
      o->position.set(1, 2, 3), o->quaternion.setFromEuler({0.1, a, 0}), o->scale.set(2, 2, 2);
      o->add(bag);
      writeInto(bag.get(), Mat4().compose(out.at, out.turn, {1, 1, 1}), Written::held);
      t.say("in", {bag->position, bag->quaternion, bag->scale});
      bag->removeFromParent();
      writeInto(bag.get(), Mat4().compose(out.at, out.turn, {1, 2, 1}), Written::part);
      t.say("alone", {bag->position, bag->quaternion, bag->scale});
      t.step();
    }
  }});
}

// ---- going about -------------------------------------------------------------------------------------------------------------
void goes(List<Scene>& to) {
  each(to, "perform goes round a table", [](Tale& t, const Str& body) {
    Stage s(t, {.solids = solids({table()})});
    Performer& ann = s.body("ann", body);
    ann.place(0, 0, 0).goTo(0.2, 3, {.face = -PI / 2, .then = s.says("there")});
    s.until();
    ann.goTo(-2.2, 0.96, {.then = s.says("there")});
    s.until();
    // from right up against it, out of it, and to a place against it
    ann.place(0, 1.15, 0).goTo(0, 3, {.then = s.says("there")});
    s.until();
    ann.place(0.1, 2.6, 0).goTo(0.1, 1.095, {.then = s.says("there")});
    s.until();
    ann.place(0.84, 1.5, 0).goTo(-2.2, 0.96, {.then = s.says("there")});
    s.until();
  });
  each(to, "perform goes at every pace", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer& ann = s.body("ann", body);
    s.run(0.3);
    ann.goTo(0, 6, {.pace = "Run", .then = s.says("there")});
    s.until();
    // sent on before it is there, and stopped
    ann.goTo(1, 1, {.pace = 3.1, .straight = true, .then = s.says("never")});
    s.run(1.2);
    ann.goTo(6, 4, {.pace = "Sprint", .face = FaceTo([] { return Vec3(0, 1, 0); }), .then = s.says("there")});
    s.until();
    ann.goTo(0, 0, {.pace = 0.5, .then = s.says("never")});
    s.run(1);
    ann.halt();
    s.run(0.5);
    ann.goTo(ann.at().x + 0.05, ann.at().z, {.face = 0, .then = s.says("hardly gone")});
    s.until();
    ann.goTo(ann.at().x, ann.at().z + 2);
    s.run(0.7);
    ann.halt(false);
    s.run(0.7);
  });
  each(to, "perform goes with its face to somebody", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer &ann = s.body("ann", body), &ben = s.body("ben", "usual");
    ben.place(0, 1, PI);
    ann.place(0, 0, 0);
    s.run(0.3);
    ann.goTo(0, -1.3, {.face = ben, .facing = true, .then = s.says("back")});
    s.until(8);
    ann.goTo(1.4, -1.3, {.face = ben, .facing = true, .then = s.says("aside")});
    s.until(8);
    ann.goTo(0, -1.3, {.face = ben, .then = s.says("round")});
    s.until(8);
    ann.goTo(-1.4, 0, {.pace = "Run", .face = 0.4, .facing = true, .care = 0.5});
    s.until(8);
  });
  each(to, "perform turns where it stands", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer &ann = s.body("ann", body), &ben = s.body("ben", "usual");
    ben.place(2, -2, 0);
    ann.place(0, 0, 0).goTo(0, -2.5);
    s.until();
    ann.turnTo(ben, s.says("to ben"));
    s.until();
    ann.turnTo(ann.yaw() + 8 * DEG, s.says("a little"));
    s.until();
    ann.turnTo(ann.yaw() - 100 * DEG, s.says("round"));
    s.until();
    ann.turnTo(ann.yaw() + 0.001, s.says("at once"));
    s.until();
    ann.turnTo(Vec3(-3, 0, 1), s.says("never"));
    s.run(0.2);
    ann.turnTo([&ben] { return ben.at(); }, s.says("to where he is"));
    s.until();
    t.say("facing", {ann.facing(), ann.eyes(), ann.head()});
  });
  each(to, "perform goes with what it is in", [](Tale& t, const Str& body) {
    const auto loose = plain(), root = plain(), cup = aCup();
    Stage s(t, {.loose = loose});
    Flexoid& f = s.make(body);
    root->add(f.object);
    s.scene->add(loose);
    loose->position.set(1, 0.5, 0), face(*loose, 0.6);
    Performer& ann = s.join("ann", f, {.root = root});
    ann.place(0.5, 0, 2.5).goTo(0, 1.6, {.face = 1, .then = s.says("there")});
    s.until();
    t.thing("its own", *f.object);
    // what was in nothing goes into the hand, and from there to where what is let go of goes
    ann.take(Hand::R, cup.get(), {.now = true});
    s.run(0.4);
    s.cast().free(cup.get());
    s.run(0.1);
    t.say("loose", {cup->parent == loose.get(), cup->position, cup->quaternion});
    ann.lead(0, 1.6, 1, 0.4);
    s.run(0.2);
    ann.lead(0.1, 1.7, 1.1, 0.5);
    s.run(0.4);
  });
  each(to, "perform goes through others", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer &ann = s.body("ann", body), &ben = s.body("ben", "usual"), &cal = s.body("cal", "child", {.stance = "Sit"});
    cal.fixed = true;
    cal.place(0.3, 3.4, 0);
    ann.place(0, -2, 0).goTo(0, 2, {.then = s.says("ann there")});
    ben.place(0, 2, PI).goTo(0, -2, {.then = s.says("ben there")});
    s.until();
    ann.goTo(0.4, 5, {.then = s.says("ann past")});
    ben.goTo(0.1, 5.5, {.pace = "Run", .care = 0, .straight = true, .then = s.says("ben past")});
    s.until();
  });
  each(to, "perform finds its way out", [](Tale& t, const Str& body) {
    // moved by the scene behind a box as it sets off
    Stage s(t, {.solids = solids({box(0, 1.63, 1.6, 0.35, 0.45), box(0, 2.6, 1.6, 0.8)})});
    Performer& ann = s.body("ann", body);
    Flexoid& f = ann.flexoid;
    ann.place(-0.69, 1.93, 0).goTo(-0.55, 1.97, {.then = s.says("there")});
    s.step();
    ann.at().set(-0.55, 0, 1.34);
    s.until(10);
    // a corridor, set off in it turned towards one side
    s.world({.solids = solids({box(0, -0.5, 8, 1), box(0, 0.7, 8, 1)})});
    Performer& ben = s.join("ben", f);
    for (const double yaw : {PI + 50 * DEG, PI - 50 * DEG}) {
      ben.place(0, 0.1, yaw).goTo(2.2, 0.1, {.then = s.says("through")});
      s.until(10);
    }
    // a door narrower than the room a body is given, and past the corner of a table to a place against it
    const double l = 0.67 - 0.325 + 3, r = 3 - 0.67 - 0.325;
    s.world({.solids = solids({box(0, -3, 6, 0.2, 2.5), box(-3, 0, 0.2, 6, 2.5), box(3, 0, 0.2, 6, 2.5), box(-3 + l / 2, 3, l, 0.2, 2.5), box(3 - r / 2, 3, r, 0.2, 2.5), box(0, -0.6, 1.8, 0.8)})});
    Performer& cal = s.join("cal", f);
    cal.place(-1.6, 3.6, PI).goTo(1, -0.9, {.then = s.says("in")});
    s.until(15);
  });
  each(to, "perform goes to a corner where a child stands", [](Tale& t, const Str& body) {
    Stage s(t, {.solids = solids({box(0, 0, 1.6, 0.8)})});
    Performer &ann = s.body("ann", body), &kid = s.body("kid", "child");
    Flexoid& f = ann.flexoid;
    kid.place(0.6, -1, 0);
    ann.place(1.6, -0.6, -PI / 2).goTo(0.3, -0.58, {.then = s.says("there")});
    s.until(10);
    // out along a table a little turned, from between it and its chair
    const double yaw = -0.018;
    s.world({.solids = solids({box(0, 0, 1.206, 0.686, 0.75, yaw), box(-0.125, 0.815, 0.45, 0.45, 0.9, yaw), box(0.365, 0.791, 0.45, 0.45, 0.9, yaw), box(-0.209, -0.949, 0.45, 0.45, 0.9, yaw), box(-1.161, 1.6, 1.32, 0.366, 2, yaw)})});
    Performer& ben = s.join("ben", f);
    ben.place(-0.105, 0.497, 0).goTo(2.885, -1.349, {.then = s.says("out")});
    s.until(12);
  });
  each(to, "perform is stopped with no time", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer &ann = s.body("ann", body), &ben = s.body("ben", "usual");
    const double k = size(ann);
    ann.place(0, 0, 0);
    ben.place(1.6, 0.4, PI);
    Object3D *bag = s.thing("bag", aBag(), {0, 0, 0}), *head = ann.flexoid.getBone(Head);
    // (a palm to its own jaw: the place and the turn of the hand are the head's, as it is turned to whom it watches)
    const auto jaw = [=] { return head->localToWorld(Vec3(-0.09, 0.02, 0.09).multiplyScalar(k)); };
    const auto lie = [=] {
      const Quat h = head->getWorldQuaternion();
      return handTurn(Hand::R, Vec3(-0.15, 0.95, -0.25).applyQuaternion(h), Vec3(-0.85, 0, 0.5).applyQuaternion(h));
    };
    ann.watch(ben).reach(Hand::R, jaw, {.turn = lie, .pole = Vec3(-0.25, -1, 0.2), .grasp = false}).take(Hand::L, bag, {.now = true, .keep = hanging});
    ben.goTo(1.6, -2.5);
    for (int i = 0; i < 90; i++) {
      s.step();
      if (i % 9 == 4) for (int j = 0; j < 3; j++) s.step(0);
    }
    // and what is asked for at once is there at once
    ann.reach(Hand::L, before(ann, 0.2, 1.1, 0.45), {.ease = 0});
    s.step(0);
    s.step(0);
    s.step();
  });
}

// ---- looking -----------------------------------------------------------------------------------------------------------------
void looks(List<Scene>& to) {
  each(to, "perform looks about", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer& ann = s.body("ann", body);
    ann.place(0, 0, 0);
    s.run(0.2);
    const double y = ann.eyes().y;
    const auto at = [=](double deg) { return Vec3(sin(deg * DEG) * 3, y, cos(deg * DEG) * 3); };
    ann.watch(at(30));
    s.run(1);
    ann.watch(at(-95));
    s.run(1.5);
    ann.watch(at(170));
    s.run(1);
    ann.watch(at(60), {.head = 0.5, .chest = 0, .firm = true});
    s.run(1);
    ann.watch(Vec3(0.3, 0.1, 0.6), {.trunk = 0.7});
    s.run(1);
    ann.watch(nullptr);
    s.run(1);
    t.say("eyes", {ann.eyes(), ann.head(), ann.facing()});
  });
  each(to, "perform looks round from a seat and a bed", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer& ann = s.body("ann", body);
    ann.place(0, 0, 0).stand("Sit", {.fade = 0});
    s.run(0.4);
    const double y = ann.eyes().y;
    const auto at = [=](double deg) { return Vec3(sin(deg * DEG) * 1.4, y, cos(deg * DEG) * 1.4); };
    ann.watch(at(70));
    s.run(1);
    ann.watch(at(70), {.trunk = 1});
    s.run(1);
    ann.watch(at(-120), {.trunk = 1});
    s.run(1.5);
    ann.watch(nullptr);
    s.run(1);
    ann.stand("Lie", {.fade = 0});
    s.run(0.4);
    for (const int side : {1, -1}) {
      ann.watch(Vec3(0.8 * side, 1.5, ann.eyes().z + 0.5), {.trunk = 0.3});
      s.run(1.2);
      s.step(0);
    }
    ann.watch(nullptr);
    s.run(1);
    ann.stand("Sit");
    s.run(0.6);
  });
  each(to, "perform watches somebody go by", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer &ann = s.body("ann", body), &ben = s.body("ben", "usual");
    Object3D* lamp = s.thing("lamp", plain(), {0, 2, 4});
    ann.place(0, 0, 0).watch(ben);
    ben.watch(ann, {.firm = true});
    ben.place(-2.5, 1.6, PI / 2).goTo(2.5, 1.6);
    s.until();
    ann.watch(lamp);
    s.run(1, [=] { lamp->position.x += 0.02; });
  });
}

// ---- reaching ----------------------------------------------------------------------------------------------------------------
void reaches(List<Scene>& to) {
  each(to, "perform reaches for a place", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer& ann = s.body("ann", body);
    ann.place(0, 0, 0.3);
    s.run(0.3);
    ann.reach(Hand::R, before(ann, -0.15, 1.2, 0.45), {.ease = 0.3, .then = s.says("near"), .fail = s.fails("near")});
    s.run(0.8);
    ann.reach(Hand::R, before(ann, -0.2, 1, 0.55), {.ease = 0.4, .then = s.says("far"), .fail = s.fails("far")});
    s.run(1);
    ann.reach(Hand::R, nullptr, {.ease = 0.3});
    s.run(0.5);
    ann.reach(Hand::L, before(ann, 0.3, 1.3, 0.35), {.turn = turned(0.3, 0.2, 1), .pole = Vec3(1, 0, 0), .wrist = true, .then = s.says("turned")});
    s.run(0.8);
    ann.reach(Hand::L, nullptr);
    s.run(0.5);
  });
  each(to, "perform reaches all round itself", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer& ann = s.body("ann", body);
    ann.place(0, 0, 0);
    s.run(0.2);
    for (const V3& p : {V3{-0.6, 0.6, 0}, V3{-0.4, 1.8, 0}, V3{-0.2, 0.9, 0.5}, V3{0.2, 1.2, 0.25}, V3{0, 1.5, -0.3}, V3{-0.6, 1.2, 0.25}, V3{0.2, 0.6, 0.5}, V3{-0.4, 0.9, -0.3}, V3{-0.2, 1.7, 0.55}}) {
      bool failed = false;
      ann.reach(Hand::R, before(ann, p[0], p[1], p[2]), {.ease = 0.3, .then = s.says("there"), .fail = [&](Unable why) { s.fails("not there")(why), failed = true; }});
      s.step();
      if (failed) ann.reach(Hand::R, nullptr, {.ease = 0.2});
      s.run(failed ? 0.2 : 0.7);
      ann.reach(Hand::R, nullptr, {.ease = 0.2});
      s.run(0.3);
    }
  });
  each(to, "perform is sent on, and after a handle that moves", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer& ann = s.body("ann", body);
    Object3D* door = s.thing("door", plain(), {0, 0, 0});
    const auto knob = aKnob();
    double yaw = 0;
    door->add(knob);
    ann.place(0, 0, 0);
    s.run(0.3);
    ann.reach(Hand::R, before(ann, -0.3, 1.45, 0.4), {.ease = 0.3});
    s.run(0.6);
    ann.reach(Hand::R, before(ann, -0.1, 0.95, 0.42), {.ease = 0.4, .then = s.says("on")});
    s.run(0.2);
    ann.reach(Hand::R, before(ann, -0.4, 1.2, 0.3), {.ease = 0.4, .turn = [] { return turned(0, 0.4, -0.5); }, .then = s.says("and on")});
    s.run(0.8);
    ann.reach(Hand::R, nullptr, {.ease = 0.2});
    s.run(0.1);
    knob->position = before(ann, -0.25, 1.1, 0.45);
    ann.reach(Hand::R, knob, {.ease = 0.3, .then = s.says("knob")});
    s.run(0.8, [&] { face(*door, yaw -= 0.004); });
    ann.reach(Hand::R, nullptr, {.ease = 0.4});
    s.run(0.6, [&] { door->position.x += 0.6 * DT; });
    // one well over the shoulder is not gone for
    door->position.set(0, 0, 0), face(*door, 0);
    knob->position = before(ann, -0.2, 1.75, 0.6);
    ann.reach(Hand::R, knob, {.ease = 0.3, .then = s.says("over"), .fail = s.fails("over")});
    s.run(0.5);
    // and one that goes out of reach is let go of
    knob->position = before(ann, -0.2, 1.1, 0.45);
    ann.reach(Hand::R, knob, {.ease = 0.2, .fail = s.fails("lost")});
    s.run(1.5, [&] { door->position.z += 0.5 * DT; });
  });
  each(to, "perform points", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer& ann = s.body("ann", body);
    ann.place(0, 0, 0);
    ann.point(Hand::L, Vec3(6, 2.6, 5), {.then = s.says("shown")});
    s.run(1);
    ann.point(Hand::L, Vec3(-2, 1.2, 6), {.hand = PointOptions::With::open, .palm = PointOptions::Palm::in});
    s.run(1);
    ann.point(Hand::L, Vec3(0.5, 1.4, -6), {.fail = s.fails("behind")});
    s.run(1.2);
    ann.point(Hand::L, nullptr);
    ann.point(Hand::R, [] { return Vec3(-1, 6, 0.1); }, {.ease = 0.3});
    s.run(0.8);
    ann.reach(Hand::R, before(ann, -0.2, 1.2, 0.4));
    s.run(0.6);
  });
  each(to, "perform brings a point of a thing to a place", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer& ann = s.body("ann", body);
    Object3D* strap = s.thing("strap", aStrap(), {0, 0, 0});
    ann.place(0, 0, 0).take(Hand::R, strap, {.now = true});
    Vec3 place = before(ann, -0.1, 1.25, 0.38);
    ann.reach(Hand::R, [&place] { return place; }, {.ease = 0.4, .by = "tip", .then = s.says("the tip")});
    s.run(1.2);
    place = before(ann, -0.2, 1.1, 0.42);
    s.run(0.4);
    ann.reach(Hand::R, place, {.ease = 0.4, .by = P3{0, 0.1, 0}, .then = s.says("its middle")});
    s.run(1);
    ann.reach(Hand::R, place, {.by = "no such spot"});
    s.run(0.4);
  });
}

// ---- clips and gestures ------------------------------------------------------------------------------------------------------
void acts(List<Scene>& to) {
  each(to, "perform plays and shows", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer& ann = s.body("ann", body, {.stance = "Stand"});
    ann.place(0, 0, 0);
    ann.play("Shrug", {.then = [&] { t.say("shrugged"), ann.turnTo(0.4, s.says("and turned")); }});
    s.until();
    ann.play("DrawPistol");
    s.until();
    ann.play("Wait");
    s.run(0.4);
    ann.play("Bow", {.fade = 0.1, .speed = 1.4, .at = 0.2, .hold = true, .then = s.says("bowed")});
    s.until();
    ann.stand("Idle", {.fade = 0.1});
    ann.gesture("Nod", {.then = s.says("never")});
    s.run(0.3);
    ann.gesture("Nod", {.then = s.says("nodded")});
    s.run(2.5);
    ann.gesture("Point", {.fade = 0.1, .part = "R", .then = s.says("never")});
    s.run(0.3);
    ann.letGo();
    s.run(0.4);
    ann.play("Attack", {.then = s.says("never")});
    s.run(0.3);
    ann.goTo(1, 1);
    s.until();
  });
  each(to, "perform is made anew as it plays", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer& ann = s.body("ann", body);
    Flexoid& f = ann.flexoid;
    ann.place(0, 0, 0);
    ann.gesture("Point", {.then = s.says("pointed")});
    ann.play("Bow", {.then = s.says("bowed")});
    s.run(0.3);
    f.setBody({{"height", f.rig.params.height + 0.1}});
    s.run(0.5);
    s.until(6);
    ann.play("Attack", {.then = s.says("struck")});
    s.run(0.2);
    f.setLeftHanded(true);
    s.until(4);
    s.run(1);
  });
  each(to, "perform stands the other way round", [](Tale& t, const Str& body) {
    Stage s(t);
    Flexoid& f = s.make(body);
    const auto couch = seats({{.at = {0, 0.45, 0}}});
    s.world({.terrain = solidWorld({Mounted{.on = couch, .at = {0, 0, -0.1}, .size = {0.8, 0.45, 0.7}}})});
    s.thing("couch", couch, {0, 0, -2});
    Performer& ann = s.join("ann", f, {.play = [&](const ClipName& name, const PlayOptions& o) { return t.say("plays " + name, {o.mirror ? int(*o.mirror) : 2}), f.play(name, o); }});
    Performer& ben = s.body("ben", "usual", {.stance = "Listen", .mirror = true});
    ann.place(0, 0, 0);
    ben.place(2, 0, 0);
    ann.stand("Listen", {.fade = 0});
    s.run(0.4);
    ann.stand("Listen", {.fade = 0, .mirror = true});
    s.run(0.4);
    ann.goTo(0, 1);
    s.until();
    ann.play("Nod");
    s.until();
    ann.turnTo(1.2);
    s.until();
    ann.sit(couch.get());
    s.until();
    ann.rise();
    s.until();
    ann.play("Wait", {.fade = 0, .mirror = true});
    ann.stand("Wait", {.mirror = false});
    ann.stand("Wait", {.fade = 0.2});
    s.run(0.5);
  });
}

// ---- sitting -----------------------------------------------------------------------------------------------------------------
/** A table, and a bench at it that two sit on. */
struct AtTable {
  Stage s;
  Object3D* bench;
  Performer &ann, &ben;
  AtTable(Tale& t, const Str& body) : AtTable(t, body, aBench()) {}

 private:
  AtTable(Tale& t, const Str& body, const std::shared_ptr<Object3D>& made)
      : s(t, {.terrain = solidWorld({box(0, 2.6, 1.6, 0.8), Mounted{.on = made, .at = {0, 0, -0.05}, .size = {1.2, 0.45, 0.35}}})}), bench(s.thing("bench", made, {0, 0, 1.68})), ann(s.body("ann", body)), ben(s.body("ben", "usual")) {
    ann.place(-0.5, 0.6, 0);
    ben.place(0.5, 0.6, 0);
  }
};
void sits(List<Scene>& to) {
  each(to, "perform sits on a seat", [](Tale& t, const Str& body) {
    Stage s(t, {.solids = solids({box(2, 2, 0.5, 0.5, 0.45)})});
    Performer& ann = s.body("ann", body);
    const auto seat = std::make_shared<const Seat>(Seat{.at = {2, 0.45, 2}, .yaw = PI / 2});
    ann.place(0, 0, 0).sit(seat, {.then = s.says("sat")});
    s.until();
    t.say("seated", {ann.seat == seat, ann.fixed});
    ann.gesture("Wave", {.part = "L"});
    ann.sit(seat, {.now = true});
    s.run(0.5);
    ann.rise(s.says("up"));
    s.run(0.4);
    t.say("seated", {ann.seat == seat});
    s.until();
    ann.goTo(0, 0);
    s.until();
    // found seated, on a seat of another height; told to go, to jump, to turn, it gets up first
    ann.sit(Seat{.at = {-2, 0.6, 0}}, {.now = true, .then = s.says("found")});
    ann.goTo(-2, 1.5, {.then = s.says("gone")});
    s.until();
    ann.sit(Seat{.at = {-2, 0.4, 2.5}, .yaw = 1}, {.now = true});
    ann.jump(0.6, s.says("jumped"));
    // (up first; and one who jumps on the spot is not said to be busy)
    s.until();
    s.run(3);
    ann.sit(Seat{.at = {-2, 0.4, 2.5}, .yaw = 1}, {.now = true});
    ann.turnTo(-1, s.says("turned"));
    s.until();
    ann.sit(Seat{.at = {-2, 0.4, 2.5}, .yaw = 1}, {.now = true});
    ann.sit(Seat{.at = {-1, 0.45, 0.5}, .yaw = 2, .tuck = 0.15}, {.pace = "Run", .care = 0.5, .then = s.says("elsewhere")});
    s.until();
    ann.sit(ann.seat, {.now = true});
    s.run(0.3);
    ann.rise();
    s.until();
  });
  each(to, "perform sits on a chair at a table", [](Tale& t, const Str& body) {
    Stage s(t);
    Flexoid& f = s.make(body);
    const V3 c = f.contacts("Sit")->seat;
    const auto chair = seats({{.at = {0, c[1], c[2]}, .tuck = 0.2}});
    const auto world = std::make_shared<Entries>();
    int parts = 0;
    s.world({.terrain = solidWorld(world), .write = [&](Object3D* thing, const Mat4& m, Written why) { t.say(why == Written::held ? "written held" : "written part"), parts++, writeInto(thing, m, why); }});
    s.thing("chair", chair, {2, 0, 0});
    world->push_back(Mounted{.on = chair, .at = {0, 0, 0.1}, .size = {0.46, c[1], 0.4}});
    world->push_back(box(2, 1, 1.4, 0.8));
    Performer& ann = s.join("ann", f);
    ann.place(0, 0, 0).sit(chair.get(), {.then = s.says("sat")});
    s.until();
    ann.rise(s.says("up"));
    s.until();
    // stopped as it draws it in, and as it pushes it back
    ann.sit(chair.get());
    for (int i = 0; i < 1200 && chair->position.z < 0.06; i++) s.step();
    ann.halt();
    s.run(0.5);
    ann.rise();
    for (int i = 0; i < 300 && chair->position.z > 0.03; i++) s.step();
    ann.halt();
    s.run(0.5);
    ann.rise();
    s.until();
    ann.sit(chair.get());
    s.until();
    ann.place(0, 0, 0);
    s.run(0.3);
    t.say("parts", {parts});
  });
  each(to, "perform sits as it can", [](Tale& t, const Str& body) {
    // without the clips to sit down and to stand up with, and with another way to sit asked for meanwhile
    Stage s(t);
    Flexoid& f = s.make(body);
    Object3D *chair = s.thing("chair", seats({{.at = {0, 0.45, -0.05}, .tuck = 0.2}}), {0, 0, -1.03}), *couch = s.thing("couch", seats({{.at = {0, 0.45, 0}, .turn = 90}}), {1, 0, 1});
    couch->scale.x = -1;
    Performer& ann = s.join("ann", f, {.play = [&f](const ClipName& name, const PlayOptions& o) { return name == "SitDown" || name == "StandUp" ? nullptr : f.play(name, o); }});
    ann.place(0, 0, 0).sit(couch, {.now = true});
    s.run(0.2);
    ann.place(0, -2.2, 0).sit(chair, {.then = s.says("sat")});
    bool asked = false;
    s.until(15, [&] { if (ann.seat && !asked) asked = true, ann.stand("Wave"); });
    s.run(0.3);
    ann.rise(s.says("up"));
    s.until();
    s.world();
    Performer& ben = s.join("ben", f);
    ben.place(0, -2.2, 0).sit(chair, {.then = s.says("sat")});
    s.until(15, [&] { if (f.playing() == "SitDown" && ben.stance != "Wave") ben.play("Wave"); });
    ben.play("SitDown");
    s.run(0.2);
    ben.stand("Sit");
    s.run(0.3);
    ben.play("Startled", {.then = s.says("never")});
    s.run(0.4);
    ben.goTo(-2, 0);
    s.until();
  });
  each(to, "perform two sit on a couch", [](Tale& t, const Str& body) {
    const auto made = aCouch();
    Stage s(t, {.terrain = solidWorld({Mounted{.on = made, .at = {0.35, 0, -0.1}, .size = {1.5, 0.45, 0.7}}})});
    Object3D* couch = s.thing("couch", made, {0, 0, 2});
    Performer &ann = s.body("ann", body), &ben = s.body("ben", "usual");
    ann.place(0.9, 3.4, PI).sit(couch, {.then = s.says("ann sat")});
    ben.place(0.5, 3.6, PI).sit(couch, {.then = s.says("ben sat")});
    s.until(15);
    ann.sit(couch, {.seat = 0, .fail = s.fails("hers")});
    ann.sit(couch, {.seat = 1, .fail = s.fails("his")});
    s.run(0.3);
    // (it goes with them when it is moved)
    couch->position.x += 0.5, face(*couch, 0.3);
    s.run(0.2);
    ann.rise();
    s.run(0.3);
    ann.stand("Idle");
    ann.goTo(1.4, 3.6, {.then = s.says("ann gone")});
    s.until(12);
    ben.goTo(-1, 4, {.then = s.says("ben gone")});
    s.until(12);
    ann.sit(couch, {.now = true});
    s.run(0.2);
    s.cast().reset();
    s.run(0.4);
  });
  each(to, "perform two at a bench", [](Tale& t, const Str& body) {
    AtTable a(t, body);
    Stage& s = a.s;
    Performer &ann = a.ann, &ben = a.ben;
    ann.sit(a.bench, {.then = s.says("ann sat")});
    ben.sit(a.bench, {.then = s.says("ben sat")});
    s.until(15);
    ann.rise();
    s.until(6);
    ben.rise();
    s.until(6);
    ben.goTo(0, 3.4, {.then = s.says("round")});
    s.until(15);
    ben.sit(a.bench, {.now = true});
    ben.rise();
    s.run(1);
    ben.stand("Wait");
    ben.place(2, 0);
    // everyone is stood up as she sits down
    ann.sit(a.bench);
    for (int i = 0; i < 900 && !ann.seat; i++) s.step();
    s.cast().reset();
    s.run(0.3);
  });
  each(to, "perform a bench drawn in by one who is gone", [](Tale& t, const Str& body) {
    AtTable a(t, body);
    Stage& s = a.s;
    Performer &ann = a.ann, &ben = a.ben;
    std::shared_ptr<Performer> drew;
    s.cast().on([&](const CastEvent& e) { if (e.kind == Kind::moved && !drew) drew = e.who; });
    ann.sit(a.bench);
    ben.sit(a.bench);
    s.until(15);
    const bool hers = drew.get() == &ann;
    Performer& stays = hers ? ben : ann;
    s.part(hers ? ann : ben);
    stays.rise();
    s.until(6);
    stays.goTo(0.5, 0.6, {.then = s.says("back")});
    s.until(15);
  });
  each(to, "perform a bench that waits for another", [](Tale& t, const Str& body) {
    AtTable a(t, body);
    Stage& s = a.s;
    Performer &ann = a.ann, &ben = a.ben;
    ben.place(2.5, -3, 0);
    ann.sit(a.bench, {.then = s.says("ann sat")});
    ben.sit(a.bench, {.then = s.says("never")});
    s.run(4);
    ben.goTo(3, -3);
    s.run(4);
    ann.rise();
    s.until(8);
    // she gets up as he draws it in
    ben.sit(a.bench, {.now = true, .seat = 1});
    ann.sit(a.bench, {.seat = 0});
    for (int i = 0; i < 900 && a.bench->position.z < 1.72; i++) s.step();
    ben.rise();
    s.until(10);
    // one who stands before it keeps it from being drawn in; beside it, not
    ben.place(0.35, 2.03, PI);
    ann.place(-0.5, 0.6, 0).sit(a.bench, {.seat = 0});
    s.run(6);
    ben.goTo(2, 0);
    s.run(4);
    ann.sit(a.bench, {.now = true, .seat = 0});
    ann.rise();
    s.until(8);
  });
  each(to, "perform sits by the gap a body fits, and past a child", [](Tale& t, const Str& body) {
    // three chairs a little short of a table: in by the end of the row, and along between the chairs and the table
    Stage s(t);
    const auto world = std::make_shared<Entries>(Entries{box(0, 1.2, 3, 0.8)});
    s.world({.terrain = solidWorld(world)});
    List<std::shared_ptr<Object3D>> chairs;
    for (const double x : {-0.7, 0.0, 0.7}) {
      const auto chair = seats({{.at = {0, 0.45, -0.05}, .tuck = 0.2}});
      s.thing("chair " + std::to_string(chairs.size()), chair, {x, 0, 0.22});
      world->push_back(Mounted{.on = chair, .size = {0.46, 0.45, 0.4}});
      chairs.push_back(chair);
    }
    Performer &ann = s.body("ann", body), &kid = s.body("kid", "child");
    Flexoid &f = ann.flexoid, &small = kid.flexoid;
    kid.place(4, -2, 0);
    ann.place(0, -1, 0).sit(chairs[1].get(), {.then = s.says("sat")});
    s.until();
    // a child standing still at the far end of the gap between a bench and its table
    const auto bench = seats({{.at = {-0.55, 0.45, 0}, .tuck = 0.2}, {.at = {0, 0.45, 0}, .tuck = 0.2}, {.at = {0.55, 0.45, 0}, .tuck = 0.2}});
    s.world({.terrain = solidWorld({box(0, 2.6, 1.6, 0.8), Mounted{.on = bench, .at = {0, 0, -0.05}, .size = {1.6, 0.45, 0.35}}})});
    s.thing("bench", bench, {0, 0, 1.68});
    Performer &ben = s.join("ben", f), &cal = s.join("cal", small);
    cal.place(-0.7, 1.95, 0);
    ben.place(0.3, 3.24, PI).sit(bench.get(), {.seat = 2, .then = s.says("sat")});
    s.until();
  });
  each(to, "perform a bench with one behind it and beside it", [](Tale& t, const Str& body) {
    AtTable a(t, body);
    Stage& s = a.s;
    Performer &ann = a.ann, &ben = a.ben;
    for (const V2& at : {V2{0, 1.2}, V2{1, 1.68}}) {
      ben.place(at[0], at[1], PI);
      ann.place(-0.5, 0.6, 0).sit(a.bench, {.seat = 0, .then = s.says("sat")});
      s.until(15);
      ann.rise(s.says("up"));
      s.until(8);
    }
    // a seat that is part of nothing, sat on again at a stroke, is as far in
    const auto seat = std::make_shared<const Seat>(Seat{.at = {0, 0.45, -2}, .tuck = 0.2});
    ben.place(3, 0);
    ann.place(0, -3, 0).sit(seat);
    s.until(15);
    ann.sit(seat, {.now = true});
    ann.play("Startled", {.then = s.says("never")});
    s.run(0.6);
    ann.goTo(-2, 0, {.then = s.says("gone")});
    s.until(10);
  });
}

// ---- things ------------------------------------------------------------------------------------------------------------------
void handles(List<Scene>& to) {
  each(to, "perform takes a thing, gives it, puts it down", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer &ann = s.body("ann", body), &ben = s.body("ben", "usual");
    ann.place(0, 0, 0);
    ben.place(0, 1.1, PI);
    Object3D* cup = s.thing("cup", plain(), before(ann, -0.2, 1, 0.45));
    ann.watch(Vec3(3, ann.eyes().y, 0.5));
    ann.take(Hand::R, cup, {.then = s.says("taken")});
    s.run(1.6);
    const auto has = ann.has(Hand::R);
    t.say("holder", {s.cast().holder(cup).get() == &ann, has ? Opt<Vec3>(has->velocity) : Opt<Vec3>(), !ann.has(Hand::L)});
    ann.give(Hand::R, ben, {.then = s.says("given"), .fail = s.fails("given")});
    s.run(2);
    const auto holder = s.cast().holder(cup);
    Performer& p = holder ? *holder : ben;
    const Hand hand = p.flexoid.holding(Hand::L) == cup ? Hand::L : Hand::R;
    p.put(hand, before(p, hand == Hand::L ? 0.2 : -0.2, 0.95, 0.45), {.onto = s.scene, .then = s.says("put"), .fail = s.fails("put")});
    s.run(2);
  });
  each(to, "perform carries a cup", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer& ann = s.body("ann", body);
    ann.place(0, 0, 0);
    Object3D* cup = s.thing("cup", aCup(), before(ann, -0.2, 1, 0.45));
    s.run(0.2);
    ann.take(Hand::R, cup, {.then = s.says("taken")});
    s.run(1.4);
    ann.goTo(0, 2);
    s.until();
    ann.sit(Seat{.at = {1, ann.flexoid.contacts("Sit")->seat[1], 2}});
    s.until();
    s.run(0.5);
    ann.put(Hand::R, before(ann, -0.2, 0.75, 0.42), {.then = s.says("put"), .fail = s.fails("put")});
    s.run(1.6);
  });
  each(to, "perform drinks and hands it over", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer &ann = s.body("ann", body), &ben = s.body("ben", "usual");
    Object3D* cup = s.thing("cup", aCup(), {0, 0, 0});
    ann.place(0, 0, 0);
    ben.place(0, 1.15, PI);
    ann.flexoid.hold(cup, Hand::L);
    ann.watch(Vec3(-2, ann.eyes().y, 1.5));
    s.run(0.6);
    ann.gesture("Drink", {.then = s.says("drunk")});
    s.run(3);
    ann.watch(nullptr);
    ann.give(Hand::L, ben, {.hand = Hand::R, .then = s.says("given"), .fail = s.fails("given")});
    s.run(2.2);
  });
  each(to, "perform eats", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer& ann = s.body("ann", body);
    ann.place(0, 0, 0);
    Object3D *burger = s.thing("burger", aBurger(), before(ann, -0.2, 0.84, 0.42)), *apple = s.thing("apple", anApple(), before(ann, 0.2, 1, 0.4));
    s.run(0.2);
    ann.take(Hand::R, burger, {.then = s.says("taken"), .fail = s.fails("taken")});
    s.run(1.4);
    ann.gesture("Eat", {.loop = false, .part = "R"});
    s.run(3);
    ann.put(Hand::R, before(ann, -0.2, 0.8, 0.42), {.then = s.says("put"), .fail = s.fails("put")});
    s.run(1.6);
    ann.take(Hand::L, apple, {.ease = 0.3});
    s.run(1.2);
    ann.gesture("Eat", {.loop = false, .part = "L"});
    s.run(3);
  });
  each(to, "perform lays a hand on things and takes one from the game", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer& ann = s.body("ann", body);
    Flexoid& f = ann.flexoid;
    ann.place(0, 0, 0);
    Object3D *bar = s.thing("bar", thing({.grasps = List<Grasp>{HandleGrasp{.handle = {0, 0, 0}, .front = {0, 0, 1}, .thick = 0.02}}}), before(ann, -0.2, 1.15, 0.45)), *crate = s.thing("crate", plain(), before(ann, 0.4, 1.2, 0.3));
    s.run(0.2);
    ann.reach(Hand::R, bar, {.then = s.says("on it")});
    s.run(0.8);
    ann.reach(Hand::R, bar, {.grasp = false});
    s.run(0.4);
    ann.reach(Hand::R, nullptr);
    s.scene->updateWorldMatrix(true, true);
    f.hold(crate, Hand::L, {.ease = 0.2});
    s.run(0.4);
    f.release(Hand::L);
    s.run(0.3);
  });
  each(to, "perform carries a case", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer& ann = s.body("ann", body);
    ann.place(0, 0, 0);
    Object3D* bag = s.thing("bag", aBag(), before(ann, -0.22, 1.2, 0.45));
    bag->quaternion.setFromRotationMatrix(Mat4().makeBasis({0, 0, -1}, {1, 0, 0}, {0, -1, 0}));
    s.run(0.2);
    ann.take(Hand::R, bag, {.keep = hanging, .then = s.says("taken"), .fail = s.fails("taken")});
    s.run(1.8);
    ann.goTo(0.5, 2, {.pace = "Run"});
    s.until(8);
    const auto has = ann.has(Hand::R);
    t.say("how", {bag->quaternion, has ? Opt<bool>(has->blocked) : Opt<bool>()});
    ann.put(Hand::R, before(ann, -0.2, 0.95, 0.4), {.onto = s.scene, .turn = Euler(0, 0.4, PI / 2), .then = s.says("put"), .fail = s.fails("put")});
    s.run(1.6);
    // held by a keep of the scene's own, which is taken off it again
    ann.take(Hand::R, bag, {.now = true});
    ann.keep(Hand::R, [](Object3D*, const Where& wants, const Vec3&) { return Where{Vec3(wants.at).setY(wants.at.y + 0.05), wants.turn}; });
    s.run(0.6);
    ann.keep(Hand::R, nullptr);
    s.run(0.3);
    ann.keep(Hand::L, hanging);
    ann.reach(Hand::R, before(ann, -0.3, 1, 0.4));
    s.run(0.6);
  });
  each(to, "perform takes a case out of a cupboard", [](Tale& t, const Str& body) {
    Stage s(t);
    Flexoid& f = s.make(body);
    const double k = f.rig.params.height / 1.75;
    const auto board = [=](double x, double y, double z, double w, double h, double d) { return Solid{.at = {x * k, y * k, z * k}, .size = Vec3(w * k, h * k, d * k)}; };
    s.world({.terrain = solidWorld({board(0, 0.97, 0.73, 0.7, 0.03, 0.36), board(0, 1.6, 0.73, 0.7, 0.03, 0.36), board(0, 0.97, 0.92, 0.7, 0.66, 0.03), board(-0.36, 0.97, 0.73, 0.03, 0.66, 0.36), board(0.36, 0.97, 0.73, 0.03, 0.66, 0.36)})});
    Performer& ann = s.join("ann", f);
    Object3D* bag = s.thing("bag", aBag(), {-0.1 * k, 1.37 * k, 0.72 * k});
    bag->quaternion.setFromEuler({PI / 2, PI / 2, 0, Euler::YXZ});
    ann.place(0, 0.12 * k, 0);
    s.run(0.2);
    ann.take(Hand::R, bag, {.keep = hanging, .way = Vec3(0, 0, -1), .then = s.says("taken"), .fail = s.fails("taken")});
    s.run(3);
    ann.put(Hand::R, before(ann, -0.45, 0.8, 0.33), {.lie = "flat", .face = ann, .then = s.says("put"), .fail = s.fails("put")});
    s.run(1.8);
    ann.take(Hand::R, bag, {.by = 0.1, .then = s.says("again"), .fail = s.fails("again")});
    s.run(1.8);
    ann.put(Hand::R, before(ann, -0.3, 0.8, 0.4), {.ease = 0.3, .face = 0.5});
    s.run(1.2);
  });
  each(to, "perform has something caught on a wall", [](Tale& t, const Str& body) {
    // (a board by its edge, across a passage that a body goes through and the board does not)
    Stage s(t, {.terrain = solidWorld({box(-0.8, 2.2, 1, 1.4, 2.5), box(0.8, 2.2, 1, 1.4, 2.5)})});
    Performer& ann = s.body("ann", body);
    Object3D* board = s.thing("board", thing({.grasps = List<Grasp>{HandleGrasp{.round = true, .handle = {0, 0, 0}, .thick = 0.022, .either = true, .arc = 100}}, .weight = P3{0, 0, 0.2}, .box = Handling::Box{.at = P3{0, 0, 0.2}, .size = {0.9, 0.1, 0.3}}}), {0, 0, 0});
    ann.place(0, 0, 0).take(Hand::R, board, {.now = true, .keep = hanging});
    s.run(0.3);
    ann.goTo(0, 3.5, {.straight = true, .then = s.says("through")});
    s.until(5);
    const auto has = ann.has(Hand::R);
    t.say("caught", {has ? Opt<bool>(has->blocked) : Opt<bool>()});
    ann.goTo(0, 0, {.straight = true});
    s.until(5);
  });
  each(to, "perform handles things of every kind", [](Tale& t, const Str& body) {
    constexpr KindBox SIZES[] = {
      {.size = {0.022, 0.003, 0.07}}, {.size = {0.21, 0.001, 0.297}}, {.size = {0.15, 0.03, 0.22}}, {.size = {0.022, 0.022, 0.6}},
      {.at = {0, 0.0475, 0}, .size = {0.076, 0.095, 0.076}}, {.at = {0, 0.19, 0}, .size = {0.26, 0.38, 0.26}}, {.at = {0, 0.25, 0}, .size = {0.34, 0.5, 0.3}}, {.at = {0, 0.035, 0}, .size = {0.16, 0.07, 0.1}},
    };
    Stage s(t);
    Performer& ann = s.body("ann", body);
    ann.place(0, 0, 0);
    for (size_t i = 0; i < std::size(HANDLED_KINDS); i++) {
      const auto made = plain();
      handledAs(made.get(), static_cast<HandledKind>(i), SIZES[i]);
      Object3D* thing = s.thing(Str(HANDLED_KINDS[i]), made, before(ann, -0.18, 0.95, 0.42));
      ann.take(Hand::R, thing, {.ease = 0.3, .then = s.says("taken"), .fail = s.fails("taken")});
      s.run(1.4);
      ann.put(Hand::R, before(ann, -0.15, 0.95, 0.4), {.ease = 0.3, .look = false});
      s.run(0.5);
      s.cast().reset();
      s.step();
      s.scene->remove(thing);
      s.what.pop_back();
    }
  });
}

// ---- whose a thing is --------------------------------------------------------------------------------------------------------
void changes(List<Scene>& to) {
  each(to, "perform a thing goes from hand to hand", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer &ann = s.body("ann", body), &ben = s.body("ben", "usual");
    ann.place(0, 0, 0);
    ben.place(0, 1.15, PI);
    Object3D* cup = s.thing("cup", aCup(), before(ann, -0.2, 1, 0.45));
    ann.take(Hand::R, cup, {.ease = 0.3});
    s.run(1.2);
    ann.give(Hand::R, ben, {.ease = 0.3, .hand = Hand::R});
    s.run(1.6);
    const auto holder = s.cast().holder(cup);
    Performer& has = holder ? *holder : ann;
    has.put(Hand::R, before(has, -0.2, 0.95, 0.42), {.ease = 0.3});
    s.run(1.2);
    ben.take(Hand::R, cup, {.ease = 0.3, .fail = s.fails("ben")});
    s.run(0.2);
    // the scene takes it away
    cup->position.set(3, 0, 3);
    s.run(0.6);
    ann.take(Hand::R, cup, {.now = true});
    s.run(0.2);
    ann.take(Hand::L, cup, {.now = true});
    s.run(0.2);
    cup->position = before(ann, 0.25, 0.95, 0.4);
    ann.take(Hand::L, cup, {.ease = 0.3, .then = s.says("again")});
    s.run(1);
    s.cast().reset();
    s.run(0.2);
  });
  each(to, "perform a pistol goes back to its holster", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer& ann = s.body("ann", body, {}, [](FlexoidConfig& c) { c.parts["hip"] = "holster"; });
    Flexoid& f = ann.flexoid;
    ann.place(0, 0, 0);
    Object3D *far = s.thing("far", aCup(), before(ann, -0.2, 1, 2.5)), *near = s.thing("near", aCup(), before(ann, -0.2, 1, 0.45));
    ann.take(Hand::R, far, {.then = s.says("never"), .fail = s.fails("far")});
    s.run(1.2);
    Object3D* gun = f.thing("hipR");
    f.hold(gun, Hand::R);
    ann.take(Hand::R, near, {.now = true});
    s.run(0.2);
    t.say("in the holster", {gun->parent != s.scene.get(), gun->position});
    f.hold(gun, Hand::R);
    s.scene->attach(gun);
    ann.take(Hand::R, near, {.now = true});
    s.run(0.2);
    ann.take(Hand::R, gun, {.now = true});
    s.run(0.1);
    ann.take(Hand::L, gun, {.now = true});
    s.run(0.2);
    ann.take(Hand::L, near, {.now = true});
    s.run(0.2);
    t.say("gun", {gun->position, gun->quaternion});
  });
  each(to, "perform the scene takes a thing back", [](Tale& t, const Str& body) {
    // (what the scene is put in: it outlives the stage)
    const auto outer = plain();
    Stage s(t);
    Performer &ann = s.body("ann", body), &ben = s.body("ben", "usual");
    Flexoid &f = ann.flexoid, &b = ben.flexoid;
    ann.place(0, 0, 0);
    ben.place(1.2, 0, PI);
    Object3D* cup = s.thing("cup", aCup(), before(ann, -0.25, 1, 0.35));
    ann.take(Hand::R, cup, {.now = true});
    s.run(0.3);
    ann.put(Hand::R, before(ann, -0.3, 0.9, 0.4), {.ease = 0, .then = s.says("never")});
    cup->position.x += 0.4;
    s.run(0.5);
    // what the game passes from hand to hand itself, and what it took from a cart goes back there
    const auto apple = plain(), mug = aCup();
    Object3D *cart = s.thing("cart", plain(), before(ann, -0.4, 0.8, 0.4)), *plate = s.thing("plate", plain(), before(ann, -0.3, 1, 0.4));
    f.hold(apple.get(), Hand::R);
    s.step();
    b.hold(apple.get(), Hand::L);
    s.step();
    f.release(Hand::R);
    b.release(Hand::L);
    cart->add(mug);
    face(*cart, 30 * DEG);
    f.hold(mug.get(), Hand::R);
    s.run(0.1);
    ann.take(Hand::R, plate, {.now = true});
    s.cast().free(plate);
    f.hold(mug.get(), Hand::R);
    ann.put(Hand::R, before(ann, -0.2, 0.95, 0.35), {.turn = Euler(), .then = s.says("put")});
    s.run(1.6);
    t.say("mug", {mug->position, mug->quaternion, mug->parent == cart});
    ann.take(Hand::R, mug.get(), {.now = true});
    s.run(0.2);
    outer->add(s.scene);
    s.run(0.1);
    s.scene->remove(cart);
    s.run(0.1);
    // a shelf the game puts it on, and things in what is not to scale
    ann.take(Hand::R, cup, {.now = true});
    s.run(0.2);
    plate->attach(cup);
    s.run(0.2);
    for (const double k : {0.01, 10.0}) {
      const auto node = plain(), c = aCup();
      const Vec3 at = before(ann, 0.3, 0.9, 0.35);
      s.scene->add(node);
      node->scale.set(k, k, k);
      node->add(c);
      c->position = at.clone().divideScalar(k);
      ann.take(Hand::L, c.get(), {.now = true});
      s.run(0.2);
      c->position.x += 0.03 / k;
      s.run(0.1);
      c->position.x += 0.3 / k;
      s.run(0.1);
    }
  });
  each(to, "perform what is cut short", [](Tale& t, const Str& body) {
    const auto world = std::make_shared<Entries>();
    Stage s(t, {.terrain = solidWorld(world)});
    Performer &ann = s.body("ann", body), &ben = s.body("ben", "usual");
    Flexoid& f = ann.flexoid;
    ann.place(0, 0, 0);
    ben.place(0, 1.15, PI);
    const auto made = aCup();
    Object3D *cup = s.thing("cup", made, before(ann, -0.2, 1, 0.45)), *far = s.thing("far", aCup(), before(ann, -0.2, 1, 2.5));
    const Vec3 down = before(ann, -0.2, 0.95, 0.42);
    const auto letGo = [&] { for (int i = 0; i < 180 && f.holding(Hand::R); i++) s.step(); };
    // everyone reset, or the thing taken, as it slides to its place
    ann.take(Hand::R, cup, {.now = true});
    ann.put(Hand::R, down);
    letGo();
    s.cast().reset();
    s.step();
    ann.take(Hand::R, cup, {.now = true});
    ann.put(Hand::R, down);
    letGo();
    ben.take(Hand::R, cup, {.now = true});
    s.step();
    cup->removeFromParent();
    s.step();
    const auto apple = aCup();
    ben.take(Hand::R, apple.get(), {.now = true});
    s.step();
    apple->removeFromParent();
    s.step();
    // a thing with a box of its own is not in the way of the one who has it
    s.scene->add(cup);
    world->push_back(Mounted{.on = made, .at = {0, -0.065, 0}, .size = {0.08, 0.2, 0.08}});
    ann.take(Hand::R, cup, {.now = true});
    s.run(0.4);
    world->clear();
    s.cast().free(cup);
    ann.take(Hand::R, far, {.keep = hanging, .fail = s.fails("far")});
    s.run(0.8);
    ann.take(Hand::R, cup, {.now = true});
    ann.gesture("Nod", {.then = s.says("never")});
    s.run(0.4);
    ann.letGo();
    s.run(0.4);
    // a hand that is not there
    f.setMissing(Missing{.hand = Hand::L});
    ann.take(Hand::L, cup, {.now = true, .fail = s.fails("no hand")});
    ann.take(Hand::L, cup, {.fail = s.fails("no hand")});
    s.step();
    s.cast().free(cup);
    ben.take(Hand::R, cup, {.now = true});
    ben.give(Hand::R, ann, {.then = s.says("given"), .fail = s.fails("given")});
    s.run(1.6);
    ben.give(Hand::R, ann, {.hand = Hand::L, .fail = s.fails("not to that hand")});
    ann.give(Hand::R, ben, {.then = s.says("and back"), .fail = s.fails("gone")});
    s.run(0.2);
    s.part(ben);
    s.run(0.5);
  });
  each(to, "perform a give that is gone on from", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer &ann = s.body("ann", body), &ben = s.body("ben", "usual");
    Flexoid& f = ann.flexoid;
    ann.place(0, 0, 0);
    ben.place(0, 1.1, PI);
    Object3D *cup = s.thing("cup", aCup(), {0, 0, 0}), *far = s.thing("far", aCup(), {-0.2, 1, 4});
    const auto give = [&](Performer& from, Performer& to) { from.give(Hand::R, to, {.ease = 0.4, .hand = Hand::R, .then = s.says("given"), .fail = s.fails("given")}); };
    ann.take(Hand::R, cup, {.now = true});
    give(ann, ben);
    s.run(0.15);
    ben.reach(Hand::R, nullptr);
    s.run(1);
    give(ann, ben);
    s.run(0.15);
    ann.reach(Hand::R, nullptr);
    s.run(1);
    Fn<void()> off = s.cast().on([&](const CastEvent& e) { if (e.kind == Kind::took && e.who.get() == &ben) ben.reach(Hand::R, nullptr); });
    give(ann, ben);
    s.run(1.6);
    off();
    off = s.cast().on([&](const CastEvent& e) { if (e.kind == Kind::let && e.who.get() == &ben && e.why == LetWhy::given) ben.take(Hand::R, far, {.fail = s.fails("far")}); });
    give(ben, ann);
    s.run(2);
    off();
    // begun anew, and by other means
    give(ann, ben);
    s.run(0.15);
    give(ann, ben);
    s.run(0.2);
    ben.flexoid.hold(cup, Hand::L);
    s.run(1);
    // into a hand that has something else
    Object3D* full = s.thing("full", aCup(), {0, 0, 0});
    ann.take(Hand::R, full, {.now = true});
    ben.take(Hand::R, cup, {.now = true});
    give(ben, ann);
    s.run(1.6);
    s.cast().free(full), s.cast().free(cup);
    // both hands at once, the one's end overtaking the other's
    cup->position = before(ann, 0.2, 1, 0.45), full->position = before(ann, -0.2, 1, 0.45);
    ben.place(3, 0);
    ann.take(Hand::L, cup, {.ease = 0.4, .then = [&] { ann.reach(Hand::R, before(ann, -0.3, 1.2, 0.4), {.then = s.says("reached")}); }});
    ann.take(Hand::R, full, {.ease = 0.4, .then = s.says("taken")});
    s.run(1.6);
    // one with a full hand goes to another thing, and one who goes from the cast as it is told
    Object3D* next = s.thing("next", aCup(), before(ann, -0.25, 0.95, 0.45));
    ann.take(Hand::R, next, {.ease = 0.4});
    s.run(1.2);
    ann.give(Hand::L, ben, {.fail = [&](Unable) { t.say("too far"), s.part(ann); }});
    s.run(0.2);
    t.say("has", {f.holding(Hand::L) == cup, f.holding(Hand::R) == next});
  });
  each(to, "perform too far apart to give", [](Tale& t, const Str& body) {
    for (const double apart : {1.4, 2.2}) {
      Stage s(t);
      Performer &ann = s.body("ann", body), &ben = s.body("ben", "usual");
      ann.place(0, 0, 0);
      ben.place(0, apart, PI);
      Object3D* cup = s.thing("cup", plain(), before(ann, 0.25, 1, 0.35));
      ann.take(Hand::L, cup, {.now = true});
      ann.give(Hand::L, ben, {.then = s.says("given"), .fail = s.fails("given")});
      s.run(1.2);
      ann.give(Hand::R, ben, {.then = s.says("nothing given"), .fail = s.fails("nothing given")});
      s.run(0.3);
      ann.reach(Hand::R, before(ann, -0.3, 1.1, 0.4));
      s.run(0.3);
    }
  });
  each(to, "perform a give sent on as it falls short", [](Tale& t, const Str& body) {
    // a child the giver can hold a thing out to and that cannot get to it: in which frame its reach falls short, and
    // then that frame with the giver's hand sent on
    const auto once = [&](int k) {
      Stage s(t);
      Performer &a = s.body("ann", body), &b = s.body("kid", "child");
      Object3D* cup = s.thing("cup", plain(), {0, 0, 0});
      a.place(0, 0, 0);
      b.place(0, 1.4 * size(a), PI);
      cup->position = before(a, 0.25, 1, 0.35);
      a.take(Hand::L, cup, {.now = true});
      int i = 1, failed = 0;
      a.give(Hand::L, b, {.fail = [&](Unable why) { s.fails("given")(why), failed = i; }});
      for (; i < 200 && !failed; i++) {
        if (i == k) a.reach(Hand::L, before(a, 0.3, 1.1, 0.4));
        s.step();
      }
      t.say("failed", {failed});
      return failed;
    };
    once(once(0));
  });
}

// ---- led, falling and leaping ------------------------------------------------------------------------------------------------
/** Where one is led to, and the way it is to face there, if that is said. */
struct To { double x, z; Opt<double> yaw = {}; };
/** Leads one along a way for some seconds, its place given so many times a second. */
void lead(Stage& s, Performer& p, double seconds, const Fn<To(double t)>& where, int hz = 10) {
  const int every = 60 / hz;
  for (int i = 0, n = static_cast<int>(round(seconds * 60)); i < n; i++) {
    if (i % every == 0) {
      const To at = where(i * DT);
      p.lead(at.x, at.z, at.yaw);
    }
    s.step();
  }
}
void led(List<Scene>& to) {
  each(to, "perform is led", [](Tale& t, const Str& body) {
    Stage s(t, {.solids = solids({table()})});
    Performer &ann = s.body("ann", body), &ben = s.body("ben", "usual");
    ben.place(0.15, 2.6, PI);
    ann.place(0, 0, 0);
    lead(s, ann, 2.5, [](double u) { return To{0, 1.3 * u}; });
    lead(s, ann, 0.8, [](double) { return To{0, 3.25}; });
    lead(s, ann, 1.5, [](double u) { return To{0, 3.25 + 3.5 * u}; }, 60);
    // somewhere else at a stroke, and on its own again
    ann.lead(20, 20, 1);
    lead(s, ann, 0.4, [](double) { return To{20, 20, 1}; });
    ann.lead(nullptr);
    ann.goTo(20, 21);
    s.until();
    ann.goTo(20, 30);
    lead(s, ann, 0.7, [](double) { return To{20, 21.5}; });
    ann.place(0, 0);
    s.run(0.2);
  });
  each(to, "perform is led with its face told", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer& ann = s.body("ann", body);
    ann.place(0, 0, 0);
    lead(s, ann, 2, [](double u) { return To{1.4 - 0.7 * u, -1.4, 0}; });
    lead(s, ann, 0.5, [](double) { return To{0, -1.4, 0}; });
    lead(s, ann, 1.5, [](double u) { return To{0, -1.4, min(u, 1) * 2}; });
    ann.watch(Vec3(3, 1.6, 2));
    lead(s, ann, 1, [](double u) { return To{0, -1.4 - 0.8 * u, 0}; });
    ann.play("Shrug");
    lead(s, ann, 1, [](double u) { return To{0, -2.2 + 1.3 * u, 0}; });
    ann.jump(0.8);
    lead(s, ann, 1, [](double u) { return To{0, -0.9 + 1.3 * u, 0}; });
  });
  each(to, "perform is led to a seat", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer& ann = s.body("ann", body);
    const auto seat = std::make_shared<const Seat>(Seat{.at = {1, 0.45, 1}, .yaw = PI / 2});
    const Performer::Front front = ann.seatFront(*seat);
    t.say("front", {front.x, front.z, front.yaw});
    ann.place(0, 0, 0);
    const double secs = hypot(front.x, front.z) / 1.3;
    lead(s, ann, secs + 0.5, [=](double u) { return To{front.x * min(1, u / secs), front.z * min(1, u / secs), u < secs ? Opt<double>() : Opt<double>(front.yaw)}; });
    ann.sit(seat, {.then = s.says("sat")});
    lead(s, ann, 2, [=](double) { return To{front.x, front.z, front.yaw}; });
    lead(s, ann, 0.3, [](double) { return To{0, 0, 0}; });
    ann.rise(s.says("up"));
    lead(s, ann, 2, [=](double) { return To{front.x, front.z, front.yaw}; });
    lead(s, ann, 1, [=](double u) { return To{front.x, front.z - 1.3 * u}; });
    ann.sit(seat, {.now = true});
    lead(s, ann, 0.3, [](double) { return To{5, 5, 0}; });
  });
  each(to, "perform is posed every third frame", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer &ann = s.body("ann", body), &ben = s.body("ben", "usual");
    ann.every = 3, ann.planting = false, ann.flexoid.expression().on = false;
    ben.every = 2;
    ann.place(0, 0, 0);
    ben.place(1, 0, 0).goTo(1, 3);
    lead(s, ann, 2, [](double u) { return To{0, 1.3 * u}; });
    lead(s, ann, 0.6, [](double) { return To{0, 2.6}; });
    ann.play("Kick", {.then = s.says("kicked")});
    lead(s, ann, 1.6, [](double) { return To{0, 2.6}; }, 60);
    ann.play("Wave", {.loop = false, .then = s.says("waved")});
    lead(s, ann, 3, [](double) { return To{0, 2.6}; });
    ann.every = 1, ann.planting = true, ann.flexoid.expression().on = true;
    lead(s, ann, 0.5, [](double) { return To{0, 2.6}; });
  });
  each(to, "perform falls when the ground goes", [](Tale& t, const Str& body) {
    bool open = false;
    Stage s(t, {.terrain = Terrain{.ground = [&open](double x, double, double) { return open && abs(x) < 1 ? -4 : 0; }}});
    Performer& ann = s.body("ann", body);
    ann.place(0, 0, 0);
    s.run(0.3);
    open = true;
    s.run(2.5);
  });
  each(to, "perform goes over a drop", [](Tale& t, const Str& body) {
    Stage s(t, {.terrain = Terrain{.ground = [](double, double z, double y) { return z < 3 && !(y < 0.7) ? 1.2 : 0; }}});
    Performer &ann = s.body("ann", body), &ben = s.body("ben", "usual");
    ann.place(0, 0, 0).goTo(0, 6, {.straight = true, .then = s.says("there")});
    // (one that stops short of the edge does not leap)
    ben.place(1, 0, 0).goTo(1, 2.6, {.pace = "Run", .straight = true});
    s.until(12);
  });
  each(to, "perform leaps a gap", [](Tale& t, const Str& body) {
    struct Trial { double wide, from; bool leaps; const char* pace; };
    for (const Trial& of : {Trial{1.6, 0, true, "Run"}, Trial{1.2, 0.6, true, "Run"}, Trial{2.6, 0, true, "Sprint"}, Trial{4.5, 1, true, "Run"}, Trial{2.6, 2, false, "Walk"}}) {
      Stage s(t, {.terrain = Terrain{.ground = [wide = of.wide](double, double z, double y) { return (z > 5 && z < 5 + wide) || y < -0.5 ? -3 : 0; }}});
      Performer& ann = s.body("ann", body);
      ann.leaps = of.leaps;
      ann.place(0, of.from, 0).goTo(0, 9, {.pace = of.pace, .straight = true, .then = s.says("there")});
      s.until(8);
    }
  });
  each(to, "perform jumps", [](Tale& t, const Str& body) {
    Stage s(t);
    Performer& ann = s.body("ann", body);
    Flexoid& f = ann.flexoid;
    ann.jump(1.2, s.says("jumped"));
    s.run(3.5);
    ann.jump(0.5).goTo(0, 8, {.pace = "Run", .then = s.says("there")});
    s.run(1.8);
    ann.jump(1);
    s.until(6);
    ann.jump();
    s.run(0.2);
    ann.jump(1, s.says("never"));
    ann.stand("Wait");
    s.run(1.2);
    // a step up, a slope and a jump down
    s.world({.terrain = Terrain{.ground = [](double, double z, double) { return z < 1 ? 0 : z < 2 ? 0.18 : z < 4 ? 0.18 + (z - 2) * 0.3 : 0.5; }}});
    Performer& ben = s.join("ben", f);
    ben.place(0, 0, 0).goTo(0, 5.5, {.straight = true});
    s.run(1.5);
    ben.jump(0.6);
    s.until(8);
    const Vec3 on = ben.place(0, 1.5).at(), off = ben.place(0, 0.5, 1, 0.3).at();
    t.say("place", {on, off});
  });
}

}  // namespace

List<Scene> world_worldB() {
  List<Scene> to;
  for (const auto& some : {falls, sums, goes, looks, reaches, acts, sits, handles, changes, led}) some(to);
  return to;
}

}  // namespace fx::test
