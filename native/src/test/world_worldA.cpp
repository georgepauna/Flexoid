// Scenes of what a body does against a world: planted feet, stairs, ladders, ledges, loads, boxes, others in the way, blows,
// aim, cloth and the view of who plays. (native/test/world_worldA.ts is the same for Node.)
#include "../anim/going.h"
#include "../anim/reach.h"
#include "../locomotion.h"
#include "../world/carry.h"
#include "../world/climb.h"
#include "../world/legs.h"
#include "../world/plant.h"
#include "world.h"

namespace fx::test {

using namespace fx::world;

namespace {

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

}  // namespace

List<Scene> world_worldA() {
  List<Scene> out;
  sums(out);
  limbs(out);
  feet(out);
  climbs(out);
  loads(out);
  return out;
}

}  // namespace fx::test
