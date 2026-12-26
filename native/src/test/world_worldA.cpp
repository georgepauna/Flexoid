// Scenes of what a body does against a world: planted feet, stairs, ladders, ledges, loads, boxes, others in the way, blows,
// aim, cloth and the view of who plays. (native/test/world_worldA.ts is the same for Node.)
#include "../anim/going.h"
#include "../anim/reach.h"
#include "../locomotion.h"
#include "../props/gundata.h"
#include "../props/index.h"
#include "../world/aim.h"
#include "../world/balance.h"
#include "../world/carry.h"
#include "../world/climb.h"
#include "../world/cloth.h"
#include "../world/firstperson.h"
#include "../world/legs.h"
#include "../world/look.h"
#include "../world/perform.h"
#include "../world/plant.h"
#include "../world/ragdoll.h"
#include "../world/room.h"
#include "../world/shots.h"
#include "../world/solids.h"
#include "world.h"

namespace fx::test {

using namespace fx::world;

namespace {

using world::Solid;

Quat about(const Vec3& axis, double angle) { return Quat().setFromAxisAngle(axis, angle); }
const Vec3 X(1, 0, 0), Y(0, 1, 0), Z(0, 0, 1);
void face(Object3D& o, double yaw) { o.quaternion.setFromEuler({0, yaw, 0}); }
Vec3 where(const Flexoid& f, Bone bone) { return f.getBone(bone)->getWorldPosition(); }
/** The same for each of the three bodies. */
void each(List<Scene>& to, const Str& name, const Fn<void(Tale&, const Str& body)>& play) {
  for (const Str& body : BODIES) to.push_back({name + " " + body, [=](Tale& t) { play(t, body); }});
}

/** A body on its feet in a world, moved at the speed its legs give. */
struct Walk {
  std::unique_ptr<Flexoid> made;
  Flexoid& f;
  Locomotion go;
  Planter feet;
  double yaw = 0;
  explicit Walk(const Str& body, const Terrain& terrain = FLAT()) : made(figure(body)), f(*made), go(f), feet(f, terrain) {}
  void step(double want, double turn = 0) {
    const double speed = go.update(DT, want);
    Vec3& at = f.object->position;
    face(*f.object, yaw += turn * DT);
    at.x += sin(yaw) * speed * DT;
    at.z += cos(yaw) * speed * DT;
  }
  /** The clips, then the feet; and what is held of it. */
  void end(Tale& t) {
    f.update(DT);
    feet.update(DT);
    held(t);
  }
  void held(Tale& t) {
    t.touches(feet.contacts);
    t.say("sink", {feet.sink});
    t.step({&f});
  }
};

// ---- the world itself --------------------------------------------------------------------------------------------------------
const Stairs STAIRS{.origin = {2, 0.5, 1}, .dir = {0.6, 0, 0.8}, .rise = 0.17, .run = 0.3, .count = 5, .width = 1.2};
const Ladder LADDER{.base = {1, 0, 2}, .facing = {0, 0, 1}, .top = 2.8, .spacing = 0.28, .first = 0.28, .width = 0.46, .over = 1};
const char* wordOf(LedgeWay way) {
  constexpr const char* WORDS[] = {"step", "vault", "mantle", "hang"};
  return WORDS[static_cast<int>(way)];
}
const char* wordOf(CarryWay way) {
  constexpr const char* WORDS[] = {"hand", "arms", "hug"};
  return WORDS[static_cast<int>(way)];
}
void sums(List<Scene>& to) {
  to.push_back({"sums stairs", [](Tale& t) {
    constexpr V2 FEET[] = {{0.06, 0.2}, {0.19, 0.07}, {0.2, 0.25}};
    for (int i = 0; i < 24; i++) {
      for (int j = 0; j < 9; j++) {
        const double x = 1.4 + i * 0.09, z = 0.7 + j * 0.23;
        t.say("at", {alongStairs(STAIRS, x, z), stairsGround(STAIRS, x, z), stairsSlope(STAIRS, x, z), FLAT().ground(x, z, INF)});
        for (const auto& [heel, toe] : FEET) t.say("tread", {onTread(STAIRS, x, z, heel, toe)});
        t.step();
      }
    }
  }});
  to.push_back({"sums ladder", [](Tale& t) {
    for (int i = -3; i < 14; i++) t.say("rung", {rungHeight(LADDER, i), rungNear(LADDER, i * 0.31), onRung(LADDER, i, i * 0.02)}), t.step();
  }});
  to.push_back({"sums ledge", [](Tale& t) {
    for (const double body : {1.2, 1.75, 1.95}) {
      for (double h = 0.1; h < 3.2; h += 0.1) {
        const auto way = ledgeWay(h, body);
        t.say(way ? wordOf(*way) : "none", {h}), t.step();
      }
    }
  }});
  to.push_back({"sums load", [](Tale& t) {
    const Vec3 SIZES[] = {{0.2, 0.25, 0.2}, {0.3, 0.32, 0.3}, {0.46, 0.36, 0.36}, {0.75, 0.62, 0.5}, {0.5, 0.5, 0.45}, {0.1, 1.9, 0.1}, {1.4, 0.2, 0.7}};
    for (const Vec3& size : SIZES) for (const double mass : {0.5, 3.0, 9.0, 28.0, 60.0}) for (const bool handle : {false, true}) for (const double body : {1.2, 1.75, 1.95}) for (const Opt<double>& own : {Opt<double>(), Opt<double>(45)}) {
      const Carryable c{.size = size, .mass = mass, .at = {2, size.y / 2, 1}, .yaw = 0.3, .handle = handle};
      const CarryLoad load = carryWay(c, body, own);
      t.say(wordOf(load.way), {load.load});
      for (const Vec3& from : {Vec3(2.2, 0, 3), Vec3(4, 0.1, 1.2), Vec3(-1, 0, 0.5)}) {
        const Carrier::Stand s = Carrier::stand(c, from, body);
        t.say("stand", {s.at, s.yaw});
      }
      t.step();
    }
  }});
}

// ---- limbs laid over a clip ----------------------------------------------------------------------------------------------------
void limbs(List<Scene>& to) {
  each(to, "leg to a point", [](Tale& t, const Str& body) {
    const auto made = figure(body);
    Flexoid& f = *made;
    const double K = f.rig.K;
    const auto ours = [&](const Str& word, std::initializer_list<double> left) {
      const bool a = stillOurs(f.getBone(RightUpperLeg)), b = stillOurs(f.getBone(RightLowerLeg)), c = stillOurs(f.getBone(RightFoot));
      if (left.size()) t.say(word, {*left.begin(), *(left.begin() + 1), a, b, c});
      else t.say(word, {a, b, c});
    };
    f.play("Idle", {{.fade = 0}});
    f.update(0);
    f.object->updateMatrixWorld(true);
    const Vec3 was = where(f, RightFoot), goal = was.clone().add(Vec3(-0.05, 0.22, 0.18).multiplyScalar(K));
    for (int i = 0; i < 150; i++) {
      if (i == 60) f.play("Walk", {{.fade = 0.2}});
      f.update(i < 5 ? 0 : DT);
      f.object->updateMatrixWorld(true);
      // turned further and further round, off its place, and out of reach at the last
      const Opt<Quat> turn = i < 20 ? Opt<Quat>() : about(i < 100 ? Y : Vec3(0.3, 0.9, 0.1).normalize(), sin(i / 25.0) * 1.4);
      const Vec3 at = i < 120 ? goal.clone().addScaledVector(X, 0.1 * sin(i / 9.0) * K) : was.clone().add({0, 0, 3});
      const double left = stepTo(f, Side::R, at, turn);
      ours("left", {left, stepped.shortBy});
      if (i % 3) t.say("other", {stepTo(f, Side::L, where(f, LeftFoot).add({0.02, 0.03, 0.05}), turn)});
      t.step({&f});
    }
    stepEnd(f, Side::R);
    stepEnd(f, Side::L);
    ours("back", {});
    t.hold({&f});
  });
  each(to, "bones laid", [](Tale& t, const Str& body) {
    const auto made = figure(body);
    Flexoid& f = *made;
    const double K = f.rig.K;
    f.play("Walk", {{.fade = 0}});
    for (int i = 0; i < 90; i++) {
      f.update(i % 4 ? DT : 0);
      f.object->updateMatrixWorld(true);
      Object3D *hips = f.getBone(Hips), *arm = f.getBone(LeftUpperArm), *thigh = leg(f, i % 2 ? Side::L : Side::R)[0];
      // the hips let down and brought back, an arm turned in the scene's frame, a thigh and its place by hand
      if (i < 60) shiftBone(hips, {0.02 * sin(i / 7.0), -0.05 * K, 0.01});
      else if (i == 60) clipsOwn(hips), forget(hips);
      clipsOwn(arm);
      const Quat had = arm->quaternion;
      turnBone(arm, about(Z, 0.4 * sin(i / 11.0)));
      madeOf(arm, had);
      f.turnShoulders();
      clipsOwn(thigh);
      const Vec3 at = thigh->position;
      thigh->position.x += 0.01 * K;
      madeOf(thigh, at);
      t.say("ours", {stillOurs(hips), stillOurs(arm), stillOurs(thigh)});
      if (i == 80) forget(arm);
      t.step({&f});
    }
  });
  each(to, "trunk leant", [](Tale& t, const Str& body) {
    const auto made = figure(body);
    Flexoid& f = *made;
    for (const Str clip : {"Walk", "Crouch", "Sit"}) {
      f.play(clip, {{.fade = 0.2}});
      for (int i = 0; i < 60; i++) {
        face(*f.object, i * 0.02);
        f.update(DT);
        f.object->updateMatrixWorld(true);
        const double s = sin(i / 10.0);
        if (clip == "Sit") {
          const Mat4 frame = Mat4().makeRotationFromEuler({0.4, i * 0.02, 0});
          leanTrunk(f, f.object, 20 * s, 10, 40 * s, frame);
        } else leanTrunk(f, f.object, 30 * s, 25 * cos(i / 8.0), i > 30 ? 90 * s : 0);
        turnChest(f, f.object, 70 * s, 12 * s);
        turnHead(f, f.object, 100 * cos(i / 12.0), 50 * s);
        t.step({&f});
      }
    }
    f.update(0);
    leanTrunk(f, f.object, 0), turnChest(f, f.object, 0), turnHead(f, f.object, 0);
    t.hold({&f});
  });
  each(to, "hand to a point", [](Tale& t, const Str& body) {
    const auto made = figure(body);
    Flexoid& f = *made;
    const double K = f.rig.K;
    f.play("Idle", {{.fade = 0}});
    Opt<Vec3> side;
    for (int i = 0; i < 300; i++) {
      if (i == 150) f.play("Walk", {{.fade = 0.2}});
      f.update(DT);
      f.object->updateMatrixWorld(true);
      const double s = sin(i / 17.0), c = cos(i / 23.0);
      const Vec3 at = Vec3(-0.3 + 0.3 * s, 1.1 + 0.5 * c, 0.35 + 0.15 * s).multiplyScalar(K);
      // palm down over something up and ahead, the fingers pointing on; and turned about as it goes
      const Quat turn = Quat().setFromRotationMatrix(Mat4().makeBasis(Vec3(0, -0.2, -1).normalize(), Vec3(0, 1, -0.2).normalize(), X)).premultiply(about(Y, 0.8 * s));
      const double w = min(1, (i % 50) / 30.0);
      const HandHow hows[] = {{}, {.turn = turn}, {.turn = turn, .firm = false}, {.turn = turn, .pole = Vec3(-1, -0.5, 0)}, {.turn = turn, .wrist = true, .whole = true}, {.pole = Vec3(-0.2, -1, -0.3), .again = true}};
      t.say("left", {handTo(f, Hand::R, at, w, hows[i / 50])});
      // the other, held to where its elbow was
      if (i % 97 == 96) handClear(f, Hand::L), t.say("clear", {f.grips[Hand::L]->getWorldPosition()});
      const Vec3 away = Vec3(0.25 + 0.1 * c, 1.2 - 0.6 * s, 0.4 * abs(c)).multiplyScalar(K);
      HandHow how;
      if (i % 60 < 30) how.turn = turn;
      if (i > 40 && side) how.near = side, how.most = i % 5 ? 0.05 : 0;
      if (i > 250) how.pin = Vec3(1, -0.2, -0.4);
      t.say("left", {handTo(f, Hand::L, away, 1, how)});
      const auto e = anim::elbowOf(f, Hand::L);
      side.reset();
      if (e) side = e->side;
      t.say("elbow", {side});
      t.step({&f});
    }
    handEnd(f, Hand::R);
    handEnd(f, Hand::L);
    t.hold({&f});
  });
  each(to, "limbs between two clips", [](Tale& t, const Str& body) {
    const auto made = figure(body);
    Flexoid& f = *made;
    for (const char* clip : {"Kick", "Carry", "ClimbUp", "SitGround", "Cheer", "Jump"}) {
      f.play(clip, {{.fade = 0.4}});
      for (int i = 0; i < 30; i++) {
        f.update(DT);
        f.object->updateMatrixWorld(true);
        for (const Hand h : SIDES) legWithin(f, h), armWithin(f, h);
        t.step({&f});
      }
    }
  });
  to.push_back({"sums hip", [](Tale& t) {
    for (int i = 0; i < 200; i++) {
      Quat q = about(Vec3(sin(i), cos(i * 1.7), sin(i * 0.6 + 1)).normalize(), ((i % 23) / 23.0) * 3);
      const bool moved = clampHip(i % 2 == 1, q, (i * 7) % 150);
      t.say("hip", {moved, q}), t.step();
    }
  }});
}

// ---- feet ----------------------------------------------------------------------------------------------------------------------
void feet(List<Scene>& to) {
  each(to, "planted through speeds", [](Tale& t, const Str& body) {
    Walk w(body);
    for (int i = 0; i < 480; i++) w.step(1.6 * (1 + 0.8 * sin(i / 90.0))), w.end(t);
  });
  each(to, "planted round a bend", [](Tale& t, const Str& body) {
    Walk w(body);
    for (int i = 0; i < 300; i++) w.step(i < 200 ? 1.3 : 0, PI / 3), w.end(t);
  });
  each(to, "planted and turned on the spot", [](Tale& t, const Str& body) {
    Walk w(body);
    w.f.play("Idle", {{.fade = 0}});
    for (int i = 0; i < 200; i++) face(*w.f.object, w.yaw += (i < 10 ? 0 : i < 100 ? PI / 3 : -2) * DT), w.end(t);
    for (int i = 0; i < 200; i++) w.step(1.2, 2.6), w.end(t);
  });
  each(to, "planted in clips", [](Tale& t, const Str& body) {
    Walk w(body);
    for (const char* clip : {"Swim", "Hang", "Idle", "Kick", "Dance", "Crouch"}) {
      w.f.play(clip, {{.fade = 0.2}});
      for (int i = 0; i < 40; i++) w.end(t);
    }
  });
  each(to, "planted over a step and a pit", [](Tale& t, const Str& body) {
    Walk w(body, {.ground = [](double, double z, double) { return z > 1.5 && z < 2.7 ? -0.15 : z > 3.5 && z < 4.2 ? -3 : z > 5 ? 0.12 : 0; }});
    for (int i = 0; i < 360; i++) w.step(1.3), w.end(t);
  });
  each(to, "planted on a slope", [](Tale& t, const Str& body) {
    const Terrain terrain{.ground = [](double, double z, double) { return -0.35 * z; }};
    Walk w(body, terrain);
    for (int i = 0; i < 240; i++) w.step(w.go.speedOf("Run")), w.f.object->position.y = terrain.ground(0, w.f.object->position.z, INF), w.end(t);
  });
  each(to, "planted on a slant and over single steps", [](Tale& t, const Str& body) {
    const Terrain slant{.ground = [](double x, double z, double) { return 0.3 * x + 0.22 * z; }};
    Walk a(body, slant);
    for (int i = 0; i < 200; i++) {
      a.step(i < 30 ? 0 : a.go.speedOf(i < 120 ? "Walk" : "Run"), 0.3);
      Vec3& at = a.f.object->position;
      at.y = slant.ground(at.x, at.z, INF);
      a.end(t);
    }
    const auto high = [](double z) { return (z > 1 ? 0.18 : 0) + (z > 2.4 ? 0.18 : 0) - (z > 3.8 ? 0.18 : 0) - (z > 5.2 ? 0.18 : 0); };
    Walk b(body, {.ground = [=](double, double z, double) { return high(z); }});
    for (int i = 0; i < 300; i++) {
      b.step(b.go.speedOf("Walk"));
      const double z = b.f.object->position.z;
      b.f.object->position.y = (high(z - 0.3) + high(z - 0.1) + high(z + 0.1) + high(z + 0.3)) / 4;
      b.end(t);
    }
  });
  each(to, "planted on a belt, stopped, let go and put elsewhere", [](Tale& t, const Str& body) {
    Walk w(body, {.ground = [](double x, double, double) { return x > 0.05 ? 0.06 : 0; }, .motion = [](double, double, double z) { return Vec3(0.1, 0, z > 0.05 ? 0.3 : -0.2); }});
    for (int i = 0; i < 360; i++) {
      w.step(i < 100 || i > 250 ? 1 : 0);
      if (i >= 60 && i < 80) {
        w.feet.update(0);
        w.held(t);
        if (i == 70) w.f.object->position.x += 0.1;
        continue;
      }
      if (i == 130) w.feet.on = false;
      if (i == 170) w.feet.on = true;
      if (i == 210) w.f.object->position.set(3, 0, -2), w.feet.reset();
      if (i == 300) w.feet.leash = 0.1, w.feet.give = 0.02, w.feet.drop = 0.05;
      w.end(t);
    }
  });
  for (const bool up : {true, false}) {
    each(to, up ? "stairs up" : "stairs down", [up](Tale& t, const Str& body) {
      const Stairs s{.origin = {0, 0, 1.5}, .dir = {0, 0, 1}, .rise = 0.17, .run = 0.3, .count = 8, .width = 1.4};
      const double top = s.rise * s.count, end = s.origin.z + s.run * s.count;
      Walk w(body, {.ground = [=](double x, double z, double) { return z >= end ? top : max(0, stairsGround(s, x, z)); }});
      Vec3& at = w.f.object->position.set(0, up ? 0 : top, up ? 0.6 : end + 0.9);
      face(*w.f.object, w.yaw = up ? 0 : PI);
      w.feet.stairs = s;
      w.go.stride = (2 * s.run) / (w.go.speedOf("Walk") * anim::GAIT().at("Walk").time);
      for (int i = 0; i < 420; i++) {
        const double speed = w.go.update(DT, w.go.speedOf("Walk") * w.go.stride);
        at.z += (up ? 1 : -1) * speed * DT;
        at.y = at.z < s.origin.z - 0.15 ? 0 : at.z > end + 0.15 ? top : stairsSlope(s, 0, at.z);
        w.end(t);
      }
    });
  }
}

// ---- climbing ------------------------------------------------------------------------------------------------------------------
void climbs(List<Scene>& to) {
  const auto ladder = [](Tale& t, const Str& body, const Ladder& l, const Fn<double(int)>& up, int frames) {
    const auto made = figure(body);
    Flexoid& f = *made;
    LadderClimb climb(f, l);
    climb.start();
    for (int i = 0; i < frames && !climb.done; i++) {
      climb.update(DT, up(i));
      f.object->position = climb.at;
      face(*f.object, climb.yaw);
      f.update(DT);
      climb.pose();
      t.touches(climb.contacts);
      t.step({&f});
    }
    t.say(!climb.done ? "still on" : climb.done == LadderClimb::End::top ? "top" : "bottom", {climb.at, climb.yaw});
    t.hold({&f});
  };
  each(to, "ladder up", [=](Tale& t, const Str& body) { ladder(t, body, LADDER, [](int) { return 1; }, 700); });
  each(to, "ladder up and down", [=](Tale& t, const Str& body) {
    ladder(t, body, {.base = {}, .facing = {1, 0, 0}, .top = 3, .spacing = 0.3, .first = 0.3, .width = 0.5}, [](int i) { return i < 150 ? 1 : i < 200 ? 0 : -1; }, 700);
  });
  const std::pair<const char*, double> LEDGES[] = {{"0.03", 0.03}, {"0.2", 0.2}, {"0.6", 0.6}, {"1", 1}, {"1.5", 1.5}, {"2.1", 2.1}, {"2.8", 2.8}};
  for (const auto& ledge : LEDGES) {
    each(to, Str("ledge of ") + ledge.first, [h = ledge.second](Tale& t, const Str& body) {
      const Ledge ledge{.a = {-1, h, 3}, .b = {1, h, 3.4}, .inward = Vec3(-0.2, 0, 1).normalize(), .depth = 2};
      const auto made = figure(body);
      Flexoid& f = *made;
      LedgeClimb climb(f);
      f.play("Idle", {{.fade = 0}});
      const auto way = climb.start(ledge, {0.2, 0, 2.5});
      t.say(way ? wordOf(*way) : "none");
      for (int i = 0; i < 400 && climb.way && climb.way != LedgeWay::step && !climb.done; i++) {
        climb.update(DT);
        f.object->position = climb.at;
        face(*f.object, climb.yaw);
        f.update(DT);
        climb.pose();
        t.step({&f});
      }
      t.say(climb.done ? "on it" : "not on it", {climb.at});
      t.hold({&f});
    });
  }
}

// ---- loads ---------------------------------------------------------------------------------------------------------------------
void loads(List<Scene>& to) {
  struct Load { const char* name; Vec3 size; double mass, lies; bool handle = false; };
  const Load LOADS[] = {
    {"pail", {0.3, 0.32, 0.3}, 9, 40, true}, {"cup", {0.1, 0.12, 0.1}, 0.4, 0}, {"box", {0.46, 0.36, 0.36}, 12, 0}, {"bale", {0.75, 0.62, 0.5}, 9, 180}, {"sack", {0.5, 0.48, 0.44}, 40, -140}, {"crate", {0.6, 0.3, 0.4}, 16, 90},
  };
  for (const Load& load : LOADS) {
    each(to, Str("carries a ") + load.name, [load](Tale& t, const Str& body) {
      Walk w(body);
      Flexoid& f = w.f;
      Carrier arms(f);
      const auto thing = std::make_shared<Object3D>();
      const double yaw = (load.lies * PI) / 180;
      thing->position.set(0, load.size.y / 2, 1.5);
      face(*thing, yaw);
      Carryable what{.size = load.size, .mass = load.mass, .at = thing->position, .yaw = yaw, .handle = load.handle};
      const Carrier::Stand stand = Carrier::stand(what, {0.4, 0, 0}, f.rig.params.height);
      f.object->position = stand.at;
      face(*f.object, w.yaw = stand.yaw);
      f.play("Idle", {{.fade = 0}});
      const auto frame = [&] {
        t.say("set", {arms.update(DT)});
        f.update(DT);
        arms.pose();
        t.thing("thing", *thing);
        t.say("arms", {arms.load, arms.busy, arms.stride(), arms.pace()});
        t.step({&f});
      };
      t.say(wordOf(arms.take(thing, what)), {stand.at, stand.yaw});
      for (int i = 0; i < 200 && arms.busy; i++) frame();
      for (int i = 0; i < 120; i++) {
        w.go.stride = arms.stride();
        w.step(min(w.go.speedOf("Walk"), w.go.speedOf("Walk") * arms.pace() * arms.stride()), i > 60 ? 1.2 : 0);
        if (i == 90) arms.lean = -6, arms.aside = 4;
        frame();
      }
      w.go.reset();
      f.play("Idle", {{.fade = 0.2}});
      for (int i = 0; i < 20; i++) frame();
      arms.put();
      for (int i = 0; i < 200 && arms.thing; i++) frame();
      // and once more, knocked out of the arms
      arms.lean = arms.aside = 0;
      what.at = thing->position;
      arms.take(thing, what);
      for (int i = 0; i < 100; i++) frame();
      t.say(arms.drop() == thing ? "dropped" : "lost");
      for (int i = 0; i < 20; i++) frame();
    });
  }
}

// ---- what is solid -------------------------------------------------------------------------------------------------------------
void solid(List<Scene>& to) {
  to.push_back({"solid boxes", [](Tale& t) {
    t.say("sizes", {SKIN, MEETS.brush, MEETS.bump});
    const Solid SOLIDS[] = {{.at = {0, 0, 0}, .size = Vec3(1, 0.8, 0.6), .yaw = 0.4}, {.at = {0.2, 0.1, 0.1}, .radius = 0.4, .height = 1.2}, {.at = {-0.3, -0.5, 0}, .size = Vec3(0.2, 2, 0.9)}};
    for (int which = 0; which < 3; which++) for (int i = 0; i < 6; i++) for (int j = 0; j < 5; j++) for (int k = 0; k < 6; k++) {
      const auto hit = boxIn({.at = {-0.9 + i * 0.35, -0.1 + j * 0.31, -0.8 + k * 0.33}, .size = {0.3, 0.2, 0.5}, .turn = about(Vec3(0.3, 0.8, 0.2).normalize(), i * 0.5 + k * 0.2)}, SOLIDS[which]);
      if (hit) t.say(std::to_string(which), {hit->depth, hit->normal});
      else t.say(std::to_string(which), {Opt<double>(), Opt<Vec3>()});
      t.step();
    }
  }});
  to.push_back({"solid world", [](Tale& t) {
    const auto cupboard = std::make_shared<Object3D>(), chair = std::make_shared<Object3D>(), bag = std::make_shared<Object3D>(), scene = std::make_shared<Object3D>();
    cupboard->position.set(1, 0, 2);
    face(*cupboard, 0.5);
    chair->position.set(-1, 0, 1);
    chair->scale.x = -1;
    scene->add(cupboard), scene->add(chair), scene->add(bag);
    const auto world = std::make_shared<Entries>(Entries{
      Mounted{.on = cupboard, .at = {0, 1, 0.1}, .size = {0.9, 0.05, 0.5}}, Mounted{.on = cupboard, .size = {0.05, 2, 0.5}}, Mounted{.on = chair, .at = {0.2, 0, 0}, .size = {0.5, 0.45, 0.5}}, Mounted{.on = bag, .size = {0.2, 0.2, 0.2}}});
    world->push_back(Solid{.at = {0, 0, 3}, .size = Vec3(3, 0.75, 0.8)});
    world->push_back(Solid{.at = {2, 0, 0}, .radius = 0.3, .height = 1.5});
    const Terrain terrain = solidWorld(world, {.ground = [](double x, double, double) { return 0.1 * x; }});
    const auto told = [&](const Str& word, const Opt<Hit>& hit, bool way, const Opt<double>& more = {}) {
      Opt<double> which;
      if (hit) {
        const Solids all = terrain.solids({});
        which = std::find_if(all.begin(), all.end(), [&](const auto& s) { return s.get() == hit->by; }) - all.begin();
      }
      const Opt<double> depth = hit ? Opt<double>(hit->depth) : std::nullopt;
      const Opt<Vec3> normal = hit ? Opt<Vec3>(hit->normal) : std::nullopt;
      if (way) t.say(word, {hit ? Opt<double>(hit->t) : std::nullopt, depth, normal, which});
      else t.say(word, {depth, normal, which, more});
    };
    for (int i = 0; i < 120; i++) {
      // the cupboard is turned, the chair is pushed, the bag is carried by, and a post is put there later
      face(*cupboard, 0.5 + i * 0.01);
      chair->position.x += 0.02;
      bag->position.set(-1 + i * 0.03, 0.5 + 0.3 * sin(i / 15.0), 1.5);
      if (i == 80) world->push_back(Solid{.at = {0.4, 0, 1.4}, .radius = 0.1, .height = 2});
      if (i == 100) world->erase(world->begin() + 1);
      for (const Skip& skip : {Skip{}, Skip{bag.get()}, Skip{bag.get(), chair.get()}}) for (const auto& s : terrain.solids(skip)) {
        if (s->size) t.say("solid", {s->at, *s->size, s->yaw});
        else t.say("solid", {s->at, s->radius, s->height, 0});
      }
      const Box box{.at = bag->position, .size = {0.2, 0.2, 0.2}, .turn = about({0.6, 0.8, 0}, i * 0.05)};
      for (const Vec3& to : {Vec3(2.5, 0.6, 2.5), Vec3(-1, 0.3, 0.5), Vec3(0, 0.2, 3), box.at.clone().add({0, 0.01, 0})}) told("sweep", terrain.sweep(box, to, {bag.get()}), true);
      told("in", terrain.overlap(box, i % 2 ? Skip{bag.get()} : Skip{}), false, terrain.ground(1.5, 0, INF));
      t.step();
    }
  }});
}

// ---- others in the way -----------------------------------------------------------------------------------------------------------
Room room(double x, double z, double vx = 0, double vz = 0, double mass = 70) { return {.at = {x, 0, z}, .radius = 0.28, .height = 1.75, .going = {vx, 0, vz}, .mass = mass}; }
const char* wordOf(Meeting kind) {
  constexpr const char* WORDS[] = {"clear", "brush", "slide", "bump"};
  return WORDS[static_cast<int>(kind)];
}
using Mets = List<std::shared_ptr<Met>>;
void told(Tale& t, const Met& m, const Mets& all) {
  t.say("met", {m.push, m.shove, m.slow, m.pivot, m.turn, m.lean});
  for (const MeetEvent& e : m.events) {
    t.say(wordOf(e.kind), {std::find_if(all.begin(), all.end(), [&](const auto& x) { return x.get() == e.with; }) - all.begin(), e.speed, e.at, e.normal});
    t.touches({e.contact});
  }
}
/** Bodies that go as they mean to, as a game would run them: move, resolve, push. */
void crowd(Tale& t, List<Room> rooms, double seconds, const Fn<void(Mets&, Rooms&)>& set = {}, const Fn<void(int, Mets&, Rooms&)>& each = {}) {
  Rooms all;
  Mets mets;
  List<Vec3> want, shove(rooms.size());
  for (Room& r : rooms) mets.push_back(all.add(r)), want.push_back(r.going);
  if (set) set(mets, all);
  for (int i = 0; i < seconds * 60; i++) {
    if (each) each(i, mets, all);
    for (size_t k = 0; k < mets.size(); k++) mets[k]->room.at.addScaledVector(want[k], mets[k]->slow * DT).addScaledVector(shove[k].multiplyScalar(exp(-DT / 0.15)), DT);
    all.update(DT);
    for (size_t k = 0; k < mets.size(); k++) {
      Met& m = *mets[k];
      m.room.at.add(m.push), shove[k].add(m.shove);
      told(t, m, mets);
      t.say("at", {m.room.at});
    }
    t.step();
  }
}
void rooms(List<Scene>& to) {
  to.push_back({"met in passing", [](Tale& t) {
    struct Way { double z, vx, vz, theirs, up, ahead = 0.6; };
    const Way WAYS[] = {{-0.6, 0, 1.4, 0, 0}, {-1.5, 0.3, 4.5, -1.4, 0}, {-0.5, 0, 0, 0, 0}, {0.6, 0, -1.4, 0, 0}, {-0.6, 0, 1.4, 0, 3}, {-1.2, -0.2, 1.4, -1, 0.5, 1.6}};
    for (int i = 0; i < 24; i++) {
      for (const Way& w : WAYS) {
        Room other = room(i * 0.05 - 0.2, 0, 0, w.theirs, 90);
        other.at.y = w.up;
        const Passing p = meeting(room(0, w.z, w.vx, w.vz), other, w.ahead);
        t.say(wordOf(p.kind), {p.t, p.miss, p.overlap, p.closing, p.normal, p.side, p.touching}), t.step();
      }
    }
  }});
  for (const char* speed : {"1.4", "4.5", "7"}) {
    for (const char* off : {"0", "0.03", "0.15", "0.3", "0.45", "0.55", "0.7"}) {
      to.push_back({Str("met at ") + speed + ", " + off + " aside", [v = std::stod(speed), x = std::stod(off)](Tale& t) {
        for (const auto& [ma, mb] : {std::pair(70, 70), std::pair(45, 110), std::pair(110, 45)}) for (const double theirs : {0.0, -1.4, -v, v * 0.4}) crowd(t, {room(0, -2, 0, v, ma), room(x, 0, 0, theirs, mb)}, 2.5);
      }});
    }
  }
  to.push_back({"met by one who stands his ground, faces, lies, goes", [](Tale& t) {
    crowd(t, {room(0, -1.5, 0, 1.4), room(0.25, 0, 0, -1.4)}, 2, [](Mets& m, Rooms&) { m[1]->planted = true; });
    crowd(t, {room(0, -2, 0, 4.5, 90), room(0, 0, 0, 0, 60)}, 1, [](Mets& m, Rooms&) { m[1]->yaw = PI; });
    crowd(t, {room(2, 0, -4.5, 0), room(0, 0)}, 1, [](Mets& m, Rooms&) { m[1]->yaw = 0; });
    crowd(t, {room(0, -1.5, 0, 1.4), room(0, 0)}, 2, [](Mets& m, Rooms&) { m[1]->away = true; });
    crowd(t, {room(0, -1.5, 0, 1.4), room(0, 0)}, 3, {}, [](int i, Mets& m, Rooms& all) { if (i == 90) all.remove(m[1].get()); });
    crowd(t, {room(0, -2, 0, 1.4), room(0, 0)}, 2, [](Mets&, Rooms& all) { all.ahead = 1.5; });
  }});
  to.push_back({"met in a row, in a heap, three from three sides", [](Tale& t) {
    crowd(t, {room(0, 0), room(0.56, 0), room(1.1195, 0)}, 1);
    crowd(t, {room(0, 0), room(0.3, 0), room(0.6, 0.05)}, 1);
    crowd(t, {room(0, 0), room(0, 0), room(0, 0)}, 1);
    crowd(t, {room(0, -2, 0, 1.4), room(0, 0), room(0, 0.56)}, 3);
    crowd(t, {room(0, -2, 0, 4.5, 60), room(0.2, 0, 0, -1.4, 80), room(-0.3, 1, 0.3, -1, 70)}, 2);
  }});
  for (const char* care : {"1", "0.5", "0.3", "0"}) {
    to.push_back({Str("steers with a care of ") + care, [care = std::stod(care)](Tale& t) {
      for (List<Room> others : {List<Room>{room(0, 0)}, {room(0, 0), room(-0.6, 0.4, 0.3, -0.5)}, {room(0.3, 0, 0, -1.4)}}) {
        Room me = room(0.05, -3);
        Rooms all;
        Mets mets{all.add(me)};
        List<const Room*> seen;
        for (Room& o : others) mets.push_back(all.add(o)), seen.push_back(&o);
        mets[1]->planted = true;
        for (int i = 0; i < 300 && me.at.z < 2; i++) {
          me.going = steer(me, seen, {-me.at.x * 0.5, 0, 1.4}, care, 1.6);
          me.at.addScaledVector(me.going, mets[0]->slow * DT);
          for (Room& o : others) o.at.addScaledVector(o.going, DT);
          all.update(DT);
          for (const auto& m : mets) m->room.at.add(m->push), told(t, *m, mets);
          t.say("at", {me.at, me.going}), t.step();
        }
      }
    }});
  }
}

// ---- kept on its feet ------------------------------------------------------------------------------------------------------------
const char* wordOf(Balance::State state) {
  constexpr const char* WORDS[] = {"steady", "stepping", "falling", "limp", "rising"};
  return WORDS[static_cast<int>(state)];
}
const char* wordOf(Landing how) {
  constexpr const char* WORDS[] = {"none", "knees", "roll", "down"};
  return WORDS[static_cast<int>(how)];
}
Contact blow(Bone bone, double speed, double mass = INF, const Vec3& dir = {0, 0, -1}) { return {.bone = bone, .blow = Contact::Blow{dir, speed, mass}}; }
void upset(Tale& t, Balancer& b, const Contact& c, double braced = 0.5, const Opt<double>& facing = {}) {
  using Kind = Upset::Kind;
  const Opt<Upset> u = b.hit(c, braced, facing);
  const Opt<double> no;
  if (!u) t.say("nothing", {no, no, no, no});
  else if (u->kind == Kind::lean) t.say("lean -", {no, no, no, no});
  // (there or not, `mirror` is only there where it is thrown aside)
  else if (u->kind == Kind::step) t.say("step " + u->clip, {u->mirror, u->dir, no, no});
  else t.say("fall -", {no, no, u->velocity, u->out});
}
void held(Tale& t, Balancer& b) {
  const Balancer::Moved moved = b.update(DT);
  const Balancer::Tilt tilt = b.tilt(0.4);
  t.say(wordOf(b.state), {moved.carry, moved.stepped, tilt.back, tilt.aside, b.push, b.off, b.out, b.canRise()}), t.step();
}
void balance(List<Scene>& to) {
  to.push_back({"struck", [](Tale& t) {
    for (const double height : {1.2, 1.75, 1.95}) for (const Bone bone : {Chest, Head, Hips, LeftHand, RightLowerLeg, LeftFoot, Spine, RightUpperArm}) for (const double speed : {0.1, 0.4, 1.1, 1.4, 1.8, 2.4, 4.0, 5.0}) for (const double mass : {INF, 5.0, 70.0}) {
      Balancer b({.height = height, .mass = speed == 2.4 ? Opt<double>(100) : std::nullopt});
      const int i = static_cast<int>(round(speed * 10));
      upset(t, b, blow(bone, speed, mass, Vec3(sin(i), 0.1, cos(i)).normalize()), i % 3 == 0 ? 0.5 : i % 3 - 1, i % 2 ? Opt<double>(0.6) : std::nullopt);
      t.say(wordOf(b.state), {b.push, b.off, b.out, b.limits().stand, b.limits().step, b.mass});
      // (one that is down already takes no more)
      upset(t, b, blow(Chest, 1));
      t.step();
    }
    const auto whole = [&](const Contact& c, double braced = 0.5, const Opt<double>& facing = {}) {
      Balancer b({.height = 1.75});
      upset(t, b, c, braced, facing);
    };
    whole({.bone = Chest});
    for (const auto& [x, z] : {std::pair(0.0, -1.0), std::pair(0.0, 1.0), std::pair(1.0, 0.0), std::pair(-1.0, 0.0), std::pair(0.7, 0.7)}) whole(blow(Chest, 1.8, INF, {x, 0, z}), 0.5, 0);
  }});
  to.push_back({"struck and caught again", [](Tale& t) {
    for (const auto& [height, speed] : {std::pair(1.75, 0.5), std::pair(1.75, 1.8), std::pair(1.2, 1.2), std::pair(1.95, 2.1), std::pair(1.75, 5.0)}) {
      Balancer b({.height = height});
      upset(t, b, blow(Chest, speed, INF, {0.6, 0, -0.8}));
      for (int i = 0; i < 150; i++) {
        held(t, b);
        if (i == 60) upset(t, b, blow(Head, speed * 0.8), 0.2, 1);
      }
    }
  }});
  to.push_back({"in a wind and a gale", [](Tale& t) {
    for (const double wind : {2, 6, 14}) {
      Balancer b({.height = 1.75});
      for (int i = 0; i < 180; i++) {
        if (i < 120) b.shove({wind, 0, 1}, DT);
        held(t, b);
      }
    }
  }});
  to.push_back({"lands", [](Tale& t) {
    for (double drop = 0.1; drop < 5; drop += 0.23) for (const double speed : {0.0, 1.5, 3.5, 6.0}) for (const double height : {1.2, 1.75}) {
      Balancer b({.height = height});
      const Landing how = b.land(drop, speed);
      t.say(wordOf(how), {Balancer::impact(drop), b.out}), t.say(wordOf(b.state), {b.push}), t.step();
    }
    Balancer b({.height = 1.75});
    b.land(4, 0);
    b.down();
    for (int i = 0; i < 300; i++) held(t, b);
    b.rise();
    held(t, b);
    b.up();
    held(t, b);
  }});
}

// ---- aim -------------------------------------------------------------------------------------------------------------------------
void aims(List<Scene>& to) {
  to.push_back({"how each clip is aimed", [](Tale& t) {
    constexpr const char* WORDS[] = {"barrel", "trunk", "L", "R", "both"};
    for (const Str& clip : anim::CLIP_NAMES()) {
      const auto way = aimWay(clip);
      t.say(clip + " " + (way ? WORDS[static_cast<int>(*way)] : "none"), {}), t.step();
    }
  }});
  each(to, "whatever plays aimed at a point, and watched", [](Tale& t, const Str& body) {
    const std::pair<Str, Str> PLAYS[] = {{"Walk", "AimCrossbow"}, {"Run", "Cast"}, {"GreatSlash", ""}, {"Channel", ""}, {"Lie", ""}, {"Idle", "WandCast"}, {"Walk", "Punch"}, {"Shoot", ""}};
    for (const bool left : {false, true}) {
      const auto made = figure(body, [&](FlexoidConfig& c) { c.leftHanded = left; });
      Flexoid& f = *made;
      Pointer aim(f);
      Watcher eye(f);
      Vec3 at(0.6, 1.9, 3);
      face(*f.object, 0.5);
      for (const auto& [under, over] : PLAYS) {
        f.play(under, {{.fade = 0.2}});
        if (!over.empty()) f.gesture(over, {{.fade = 0.1}});
        for (int i = 0; i < 28; i++) {
          const double dt = i == 9 ? 0 : 1.0 / 20;
          f.update(dt);
          at.x += 0.03;
          aim.at = i < 22 ? Opt<Vec3>(at) : Opt<Vec3>();
          if (under == "Run") aim.on = i < 24, aim.at.reset(), aim.yaw = -20, aim.pitch = 35 - 4 * i;
          aim.update(dt);
          eye.on = i < 20 ? Opt<Vec3>(at) : Opt<Vec3>();
          eye.chest = under == "Lie" ? 0 : 0.8;
          eye.over = aim.aimer.weight > 0;
          eye.update(dt);
          t.say("aim", {aim.yaw, aim.pitch, aim.shortBy(), aim.aimer.weight, aim.aimer.home, eye.yaw, eye.down, eye.chestYaw});
          t.step({&f});
        }
        aim.on = false;
        at.set(-1.5, 0.4, 2);
      }
      aim.release(), eye.release();
      t.hold({&f});
    }
  });
  each(to, "aims over", [](Tale& t, const Str& body) {
    struct Asked { double yaw, pitch, lean, weight; };
    const Asked ASKED[] = {{0, 0, 0, 1}, {0, 20, 0, 0.4}, {0, -40, 0, 1}, {45, 0, 0, 1}, {0, 0, 20, 0.7}, {-30, 10, -20, 1}, {0, 85, 0, 1}, {0, 0, 0, 0}};
    for (const bool left : {false, true}) {
      const auto made = figure(body, [&](FlexoidConfig& c) { c.leftHanded = left; });
      Flexoid& f = *made;
      const Hand hand = left ? Hand::L : Hand::R;
      const auto gun = props::makeProp("carbine", {.mirror = left});
      Aimer aim(f, hand);
      face(*f.object, 0.8);
      f.armed("carbine"), f.hold(gun.get(), hand, {.fingers = Fingers::open});
      for (const char* gait : {"Idle", "WalkBack", "StrafeLeft", "Run"}) {
        f.play(gait, {{.fade = 0}});
        f.gesture("AimGun", {{.fade = 0}});
        for (const Asked& a : ASKED) for (int i = 0; i < 6; i++) {
          f.update(i == 4 ? 0 : 1.0 / 15);
          aim.yaw = a.yaw, aim.pitch = a.pitch, aim.lean = a.lean, aim.weight = a.weight;
          aim.update();
          t.say("short", {aim.shortBy});
          t.step({&f});
        }
        aim.release();
        t.hold({&f});
      }
    }
  });
}

// ---- cloth -----------------------------------------------------------------------------------------------------------------------
void cloths(List<Scene>& to) {
  const auto worn = [](Tale& t, Flexoid& f, Cloth& cloth, int steps, const Fn<void(int)>& each = {}) {
    for (int i = 0; i < steps; i++) {
      f.update(DT);
      if (each) each(i);
      cloth.update(DT);
      t.say("cape", {cloth.points[0], cloth.points[1], cloth.points[2], cloth.points[3], cloth.points[4]}), t.step({&f});
    }
  };
  const auto has = [](Tale& t, const Cloth& cloth) { t.say("has", {cloth.has.cape, cloth.has.hem, cloth.has.hang}); };
  const auto robe = [](FlexoidConfig& c) { c.parts = {{"top", "robe"}, {"cape", "classic"}}; };
  each(to, "cape and robe", [=](Tale& t, const Str& body) {
    const auto made = figure(body, robe);
    Flexoid& f = *made;
    Cloth cloth(f);
    Vec3& at = f.object->position;
    has(t, cloth);
    f.play("Idle", {{.fade = 0}});
    worn(t, f, cloth, 60);
    worn(t, f, cloth, 60, [&](int) { at.z += 3.5 * DT; });
    worn(t, f, cloth, 40);
    cloth.wind.set(3, 0, -4);
    worn(t, f, cloth, 60, [&](int) { face(*f.object, 0.01 * at.z); });
    cloth.wind.set(0, 0, 0);
    at.set(0, 0, 0);
    for (const char* clip : {"Run", "Crouch", "Kick", "Sit", "Walk"}) f.play(clip, {{.fade = 0.1}}), cloth.going.set(0, 0, anim::CLIP_INFO().at(clip).speed.value_or(0)), worn(t, f, cloth, 50);
    cloth.on = false;
    worn(t, f, cloth, 10);
    cloth.on = true;
    cloth.reset();
    worn(t, f, cloth, 20, [&](int i) { if (i == 10) at.set(5, 0, 5); });
    // two frames that are longer than any, one that is none
    f.update(0.3), cloth.update(0.3), f.update(0), cloth.update(0);
    worn(t, f, cloth, 10);
  });
  each(to, "cape on uneven ground, taken off", [=](Tale& t, const Str& body) {
    const auto made = figure(body, [&](FlexoidConfig& c) { robe(c), c.parts["bottom"] = "longskirt"; });
    Flexoid& f = *made;
    Cloth cloth(f, {.ground = [](double, double z, double) { return z < -0.2 ? 0.4 : 0; }});
    f.play("Kneel", {{.fade = 0}});
    worn(t, f, cloth, 60);
    f.play("Sleep", {{.fade = 0}});
    worn(t, f, cloth, 60);
    f.setPart("cape", nullptr);
    f.play("Walk", {{.fade = 0}});
    worn(t, f, cloth, 20);
    has(t, cloth);
    f.setPart("top", "tee");
    cloth.refresh();
    has(t, cloth);
    worn(t, f, cloth, 20);
  });
  each(to, "amulet, ponytail and lantern", [=](Tale& t, const Str& body) {
    const auto made = figure(body, [](FlexoidConfig& c) { c.parts = {{"neck", "amulet"}, {"hair", "ponytail"}, {"hip", "lantern"}, {"top", "tee"}, {"bottom", "jeans"}}; });
    Flexoid& f = *made;
    Cloth cloth(f);
    Vec3& at = f.object->position;
    has(t, cloth);
    f.play("Idle", {{.fade = 0}});
    worn(t, f, cloth, 60);
    worn(t, f, cloth, 60, [&](int) { at.z += 4 * DT; });
    worn(t, f, cloth, 60);
    f.play("Jump", {{.fade = 0}});
    worn(t, f, cloth, 60, [&](int i) { face(*f.object, i * 0.05); });
    at.x += 3;
    worn(t, f, cloth, 20);
  });
  each(to, "cape on one who falls", [=](Tale& t, const Str& body) {
    const auto made = figure(body, robe);
    Flexoid& f = *made;
    Cloth cloth(f);
    Ragdoll doll(f);
    f.play("Idle", {{.fade = 0}});
    worn(t, f, cloth, 15, [&](int) { doll.update(DT); });
    doll.start({.blow = Blow{.bone = Chest, .dir = {0, 0, 1}, .speed = 3}});
    worn(t, f, cloth, 150, [&](int) { doll.update(DT); });
  });
}

// ---- the view of who plays -------------------------------------------------------------------------------------------------------
/** Arms before a camera that stands somewhere and looks somewhere. */
struct Before {
  std::unique_ptr<Flexoid> made;
  Flexoid& f;
  FirstPerson view;
  std::shared_ptr<Object3D> camera = std::make_shared<Object3D>();
  explicit Before(const Str& body, bool left = false) : made(figure(body, [&](FlexoidConfig& c) { c.leftHanded = left; })), f(*made), view(f) {
    camera->position.set(1, 1.6, -2);
    face(*camera, 0.7);
    camera->add(view.object.get());
    camera->updateMatrixWorld(true);
  }
};
double lasts(const Str& clip) { return anim::CLIP_INFO().at(clip).duration; }
void parts(Tale& t, Object3D& o) {
  o.traverse([&](Object3D* part) { if (part != &o && part->name.find('_') == Str::npos) t.thing(part->name, *part); });
}
void plays(Tale& t, Flexoid& f, FirstPerson& view, const Str& clip, Object3D& gun, double by = 0.05) {
  for (double at = 0; at < lasts(clip); at += by) {
    view.update(at != 0 ? by : 0);
    t.say("time", {view.time(), view.object->position, view.object->quaternion});
    t.thing("gun", gun), parts(t, gun), t.step({&f});
  }
  t.hold({&f});
}
void views(List<Scene>& to) {
  using props::makeProp;
  for (const auto& id : props::GUN_IDS()) {
    each(to, "view with " + Str(id), [id](Tale& t, const Str& body) {
      Before of(body);
      Flexoid& f = of.f;
      FirstPerson& view = of.view;
      const auto gun = makeProp(id), next = makeProp("sidearm");
      t.say("had", {view.take(gun) != nullptr});
      for (const char* clip : {"ViewRaise", "ViewIdle", "ViewAim", "ViewFireAim", "ViewRackAim", "ViewUnaim", "ViewFire", "ViewReload"}) view.play(clip), plays(t, f, view, clip, *gun);
      view.empty = true;
      view.play("ViewReloadEmpty", {{.fade = 0}});
      plays(t, f, view, "ViewReloadEmpty", *gun, 1.0 / 30);
      const bool had = view.take(next) == gun;
      t.say("had", {had, view.empty});
      view.play("ViewIdle");
      plays(t, f, view, "ViewIdle", *next, 0.2);
      view.take(nullptr);
      view.update(DT);
      t.hold({&f});
      view.dispose();
      t.say("left", {f.object->parent != nullptr, gun->parent != nullptr, next->parent != nullptr});
    });
  }
  to.push_back({"view in every clip", [](Tale& t) {
    List<Str> clips;
    for (const auto& [name, info] : anim::CLIP_INFO()) if (info.group == "View") clips.push_back(name);
    for (const char* more : {"Crouch", "AimGun"}) clips.push_back(more);
    for (const bool left : {false, true}) {
      Before of("usual", left);
      const auto gun = makeProp("carbine", {.mirror = left});
      of.view.take(gun);
      for (const Str& clip : clips) of.view.play(clip), plays(t, of.f, of.view, clip, *gun, 0.1);
    }
  }});
  to.push_back({"view with things that leave the hand", [](Tale& t) {
    const std::pair<const char*, const char*> THINGS[] = {{"ViewThrow", "fraggrenade"}, {"ViewInject", "injector"}, {"ViewPlant", "breachcharge"}, {"ViewThrow", "smokegrenade"}};
    for (const bool left : {false, true}) for (const auto& [clip, thing] : THINGS) {
      Before of("usual", left);
      FirstPerson& view = of.view;
      const auto it = makeProp(thing, {.mirror = left}), gun = makeProp("carbine", {.mirror = left});
      view.take(gun);
      view.onLeave = [&t](const std::shared_ptr<Object3D>&, const Mat4& m, const Str& name) { t.say("left " + name, {m}); };
      view.play(clip, {{.fade = 0}}, it);
      for (int i = 0; i < lasts(clip) * 60 + 10; i++) view.update(DT), t.thing("gun", *gun), t.thing("thing", *it), parts(t, *it), t.step({&of.f});
      // and broken off with the thing in the hand
      const auto other = makeProp(thing, {.mirror = left});
      view.play(clip, {}, other);
      for (int i = 0; i < 40; i++) view.update(DT), t.thing("thing", *other), t.step({&of.f});
      view.play("ViewIdle", {{.fade = 0}});
      view.update(0);
      t.thing("gun", *gun), t.thing("thing", *other), t.say("held", {other->parent != nullptr});
      t.hold({&of.f});
    }
  }});
  to.push_back({"view of guns that work by themselves", [](Tale& t) {
    Object3D grip;
    grip.position.set(0.1, 0.2, 0.3);
    face(grip, 0.5);
    for (const auto& id : props::GUN_IDS()) for (const bool mirror : {false, true}) {
      const auto gun = makeProp(id, {.mirror = mirror});
      gun->position.set(0.3, 0, 0.1);
      for (const char* clip : {"ViewFire", "ViewReload", "ViewReloadEmpty", "ViewIdle"}) for (double at = 0; at < lasts(clip); at += 0.07) for (const bool empty : {false, true}) {
        workGun(gun.get(), anim::CLIP_INFO().at(clip).works, at, at > 0.5 ? &grip : nullptr, empty);
        parts(t, *gun), t.step();
      }
    }
    Before of("usual");
    try {
      of.view.take(std::make_shared<Object3D>());
      t.say("taken");
    } catch (const Refused&) {
      t.say("no gun");
    }
  }});
}

// ---- shots -----------------------------------------------------------------------------------------------------------------------
void framed(Tale& t, const Str& name, const Framing& s) {
  const Str side = !s.side ? "-" : *s.side == Side::L ? "L" : "R";
  switch (s.held.size()) {
    case 0: return t.say(name + " " + side, {s.from, s.at, s.fov, s.yaw});
    case 1: return t.say(name + " " + side, {s.from, s.at, s.fov, s.yaw, s.held[0]});
    case 2: return t.say(name + " " + side, {s.from, s.at, s.fov, s.yaw, s.held[0], s.held[1]});
    default: return t.say(name + " " + side, {s.from, s.at, s.fov, s.yaw, s.held[0], s.held[1], s.held[2]});
  }
}
void clear(Tale& t, Cast& cast, Framing shot, double room = 0.2) { framed(t, "clear", clearView(cast, shot, room)); }
void shotsOf(Tale& t, Cast& cast, Performer& a, Performer& b) {
  const std::pair<const char*, ShotSize> SIZES[] = {{"face", ShotSize::face}, {"bust", ShotSize::bust}, {"waist", ShotSize::waist}, {"full", ShotSize::full}};
  for (Performer* who : {&a, &b}) for (const auto& [name, size] : SIZES) framed(t, name, closeUp(*who, {.size = size, .side = 25, .up = 0, .fov = 24})), framed(t, name, closeUp(*who, {.size = size, .side = -40, .up = 15, .fov = 35}));
  for (const bool round : {false, true}) {
    Performer &of = round ? b : a, &on = round ? a : b;
    framed(t, "over", overShoulder(of, on)), framed(t, "over", overShoulder(of, on, {.side = Side::L, .size = ShotSize::face, .back = 0.8})), framed(t, "over", overShoulder(of, on, {.side = Side::R, .size = ShotSize::waist}));
  }
  framed(t, "both", twoShot(a, b)), framed(t, "both", twoShot(b, a, {.side = -1, .fov = 40, .aspect = 1, .room = 0.2}));
  for (const Vec3& from : {Vec3(0.05, 1.2, 0.02), Vec3(1.5, 0.5, 1.4), Vec3(0.3, 1.5, 1.6), Vec3(3, 1, 3)}) clear(t, cast, {.from = from, .at = b.eyes(), .fov = 30}), clear(t, cast, {.from = from, .at = a.eyes(), .fov = 30}, 0.4);
}
void shots(List<Scene>& to) {
  each(to, "shots of two", [](Tale& t, const Str& body) {
    Cast cast({.solids = solids({{.at = {1.6, 0, 1.4}, .size = Vec3(0.8, 1, 0.5), .yaw = 0.3}, {.at = {-1, 0, 0.5}, .radius = 0.3, .height = 2}})});
    const auto f = figure(body), g = figure("usual");
    Performer &ann = *cast.add(*f), &ben = *cast.add(*g);
    ann.place(0, 0, 0);
    ben.place(0.3, 1.6, PI);
    const auto run = [&](int steps, const Fn<void()>& each = {}) {
      for (int i = 0; i < steps; i++) {
        cast.update(DT);
        if (each) each();
        t.step({f.get(), g.get()});
      }
    };
    run(20);
    shotsOf(t, cast, ann, ben);
    Framing close = closeUp(ann), both = twoShot(ann, ben), past = overShoulder(ben, ann), over = overShoulder(ann, ben, {.side = Side::R});
    const auto again = [&] {
      framed(t, "close", closeUp(ann, {}, close)), framed(t, "both", twoShot(ann, ben, {}, both)), framed(t, "past", overShoulder(ben, ann, {}, past)), framed(t, "over", overShoulder(ann, ben, {}, over));
      clear(t, cast, {.from = close.from, .at = close.at, .fov = close.fov});
    };
    ann.gesture("ShakeHead");
    run(60, again);
    ann.watch(Vec3(3, 1.5, 0.2));
    run(60, again);
    ann.watch(nullptr);
    ann.goTo(-2, -1.5, {.straight = true});
    run(150, again);
    shotsOf(t, cast, ann, ben);
  });
}

}  // namespace

List<Scene> world_worldA() {
  List<Scene> out;
  sums(out);
  limbs(out);
  feet(out);
  climbs(out);
  loads(out);
  solid(out);
  rooms(out);
  balance(out);
  aims(out);
  cloths(out);
  views(out);
  shots(out);
  return out;
}

}  // namespace fx::test
