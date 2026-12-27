// Holds what a C++ game is given (flexoid.h) to what the TypeScript gives: people made, and figures of them that move.
// native/test/door.ts writes the same lines.
//   door            the lines
//   door speed      how long it takes
#include "flexoid.h"
#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <thread>
using namespace flexoid;

struct Hash {
  uint32_t h = 2166136261u;
  template <class T> Hash& of(const std::vector<T>& a) { const unsigned char* b = (const unsigned char*)a.data(); for (size_t i = 0; i < a.size() * sizeof(T); i++) h = (h ^ b[i]) * 16777619u; return *this; }
};
template <class T> static std::string mark(const std::vector<T>& a) { char s[12]; std::snprintf(s, sizeof s, "%08x", Hash().of(a).h); return s; }
// What is kept, by what is in it: the entries of its text (the first 12 bytes say how long that is) in the order of the alphabet, as the two sides do not write the names of a clip's notes in the same order; then its numbers.
static std::string kept(const std::vector<uint8_t>& a) {
  uint32_t n;
  std::memcpy(&n, a.data() + 8, 4);
  std::vector<std::string> text(1);
  for (size_t i = 12; i < 12 + size_t(n); i++) if (std::strchr(",{}[]", a[i])) text.emplace_back(); else text.back() += char(a[i]);
  std::sort(text.begin(), text.end());
  std::vector<char> all;
  for (const std::string& s : text) { if (&s != &text[0]) all.push_back('\n'); all.insert(all.end(), s.begin(), s.end()); }
  return mark(all) + " " + mark(std::vector<uint8_t>(a.begin() + 12 + n, a.end()));
}
static std::string marked(Piece& p) {
  std::string m = p.kind + " " + mark(p.at) + " " + mark(p.look) + " " + mark(p.index);
  if (p.shapes) m += " " + mark(p.shapes->at) + " " + mark(p.shapes->turn) + " " + mark(p.shapes->tint), p.shapes->at.clear(), p.shapes->turn.clear(), p.shapes->tint.clear();
  p.at.clear(), p.look.clear(), p.index.clear();
  return m;
}
static void show(std::vector<Level>& levels) {
  for (Level& l : levels) {
    std::printf("level %g: %s %s %s %s %s\n", l.level, mark(l.atlas).c_str(), mark(l.made).c_str(), mark(l.glow).c_str(), mark(l.relief).c_str(), mark(l.stuff).c_str());
    for (Piece& x : l.pieces) std::printf("%s\n", marked(x).c_str());
    for (Thing& t : l.things) std::printf("%s\n", marked(t.piece).c_str());
    l.atlas.clear(), l.made.clear(), l.glow.clear(), l.relief.clear(), l.stuff.clear();
  }
}
static void show(Person& p) {
  show(p.levels);
  std::printf("kept %s\n", kept(p.kept).c_str());
  p.kept.clear();
  std::printf("%s\n", json(p).c_str());
}
static std::string marked(std::vector<Placed>& all) {
  std::string m;
  for (Placed& t : all) m += (m.empty() ? "" : " ") + mark(t.at) + " " + mark(t.shapes), t.at.clear(), t.shapes.clear();
  return m;
}
static void show(Props& p) {
  show(p.levels);
  const std::string lying = marked(p.lying), standing = marked(p.standing);
  std::printf("kept %s %s %s\n", kept(p.kept).c_str(), lying.c_str(), standing.c_str());
  p.kept.clear();
  std::printf("%s\n", json(p).c_str());
}
static void show(Pose p) {
  const std::string things = marked(p.things), props = marked(p.props), places = marked(p.places), m = mark(p.bones) + " " + mark(p.face) + " " + things + " " + props + " " + mark(p.grips) + (places.empty() ? "" : " " + places);
  p.bones.clear(), p.face.clear(), p.grips.clear();
  std::printf("pose %s %s\n", m.c_str(), json(p).c_str());
}
static void show(const Answer<Patched>& a) {
  if (!a) { std::printf("refused: %s\n", a.why.c_str()); return; }
  Patched p = *a;
  std::string s;
  for (Piece& x : p.pieces) s += marked(x) + " ";
  std::printf("patched %s%s\n", s.c_str(), json(p).c_str());
}
/** Every kind of wound, each in several places. */
static std::vector<Patch> everywhere() {
  std::vector<Patch> all;
  const char *kinds[] = {"cut", "gash", "stab", "graze", "bandage"}, *places[] = {"head", "cheek", "neck", "shoulder", "chest", "belly", "side", "back", "upperArm", "forearm", "thigh", "shin"};
  for (int i = 0; i < 24; i++) {
    Patch& p = all.emplace_back(Patch{.what = kinds[i % 5], .where = places[i % 12], .side = i < 12 ? "L" : "R", .bleeds = i % 2 == 0, .size = 0.7 + i * 0.03, .along = (i - 12) * 0.02, .round = (i - 12) * 4.0, .seed = i + 1.0});
    if (i % 3 == 0) p.turn = i * 7.0;
  }
  return all;
}
static void said(const Answer<bool>& a) { a ? std::printf("done\n") : std::printf("refused: %s\n", a.why.c_str()); }
static void whether(const Answer<bool>& a) { a ? std::printf("%s\n", *a ? "true" : "false") : std::printf("refused: %s\n", a.why.c_str()); }
static void said(const Answer<double>& a) {
  if (!a) { std::printf("refused: %s\n", a.why.c_str()); return; }
  // (a number as JavaScript writes it: the library does so itself)
  ClipOf c;
  c.seconds = *a;
  const std::string s = json(c), k = "\"seconds\":";
  const size_t i = s.find(k) + k.size();
  std::printf("%s\n", s.substr(i, s.find_first_of(",}", i) - i).c_str());
}
static void said(const Answer<Stood>& a) { a ? std::printf("%s\n", json(*a).c_str()) : std::printf("refused: %s\n", a.why.c_str()); }
static void said(const Answer<Load>& a) { a ? std::printf("done\n") : std::printf("refused: %s\n", a.why.c_str()); }
/** Four places, as `toFixed` writes them. */
static std::string fixed(double v) { char s[32]; std::snprintf(s, sizeof s, "%.4f", v); return s; }
static void said(const Answer<Gone>& a) { a ? std::printf("%s\n", json(*a).c_str()) : std::printf("refused: %s\n", a.why.c_str()); }
static void said(const Answer<std::vector<std::string>>& a) {
  if (!a) { std::printf("refused: %s\n", a.why.c_str()); return; }
  for (const std::string& x : *a) std::printf("%s\"%s\"", &x == &(*a)[0] ? "[" : ",", x.c_str());
  std::printf("]\n");
}
static void listed(const char* name, const Answer<std::vector<std::string>>& a) { std::string s; for (const std::string& x : *a) s += (s.empty() ? "" : ",") + x; std::printf("%s %s\n", name, s.c_str()); }

using Clock = std::chrono::steady_clock;
static double since(Clock::time_point a) { return std::chrono::duration<double, std::milli>(Clock::now() - a).count(); }
static int speed() {
  auto t = Clock::now();
  start();
  std::printf("start %.0f ms\n", since(t));
  Person last;
  for (int l = 0; l < 4; l++) {
    Making how;
    how.levels = {(double)l}, how.clips = {"Walk"};
    t = Clock::now();
    auto p = make(*preset("Knight"), how);
    if (!p) return std::printf("%s\n", p.why.c_str()), 1;
    size_t bytes = 0;
    for (const Piece& x : p->levels[0].pieces) bytes += x.at.size() * 2 + x.look.size() * 2 + x.index.size() * 2;
    std::printf("level %d: %.0f ms, %.0f triangles, %.0f KB of mesh, %.0f KB of picture, %.0f KB kept\n", l, since(t), p->levels[0].triangles, bytes / 1024.0, p->levels[0].atlas.size() / 1024.0, p->kept.size() / 1024.0);
    last = std::move(*p);
  }
  // wounds and bandages put on somebody who is made, and taken off again (nothing is left of them)
  for (int l = 0; l < 4; l++) {
    const auto p = make(*preset("Knight"), {.levels = {(double)l}});
    const std::vector<Patch> badly = *wounds("badly", true), one = {{.what = "bandage", .where = "thigh", .side = "R"}};
    for (const auto* list : {&badly, &one}) {
      double took = 1e9, n = 0;
      for (int i = 0; i < 5; i++) { t = Clock::now(); const auto laid = patched(*p, l, *list); took = std::min(took, since(t)), n = laid->triangles; }
      std::printf("level %d, %s: %.1f ms, %.0f triangles\n", l, list == &badly ? "badly hurt" : "one bandage", took, n);
    }
  }
  std::vector<Figure> crowd;
  t = Clock::now();
  for (int i = 0; i < 100; i++) crowd.push_back(*Figure::make(last.kept, i));
  std::printf("100 figures of one: %.1f ms each\n", since(t) / 100);
  // the first figure on this thread of somebody who was made on another, and has a figure there: no dearer than the second
  {
    Person other;
    Figure there;
    std::thread([&] { other = *make(*preset("Hunter"), {.levels = {3}, .clips = {"Walk"}}), there = *Figure::make(other.kept); }).join();
    for (const char* which : {"first", "second"}) { t = Clock::now(); const auto f = Figure::make(other.kept); std::printf("%s figure here of one from another thread: %.1f ms\n", which, since(t)); }
  }
  // somebody with as much as a player has: the first figure of them, the next seven, and a gesture for the left hand
  Making much;
  much.levels = {3}, much.bothWays = {"Point", "Throw"};
  much.clips = {"Idle", "Walk", "Run", "Sprint", "TurnLeft", "TurnRight", "Attack", "Guard", "Slash", "Stab", "Block", "Parry", "Hit", "HitHead", "HitGut", "HitBehind", "HitSide", "KnockedBack", "Knockdown", "Fallen", "GetUp", "Die", "Dodge", "DodgeRoll", "Drink", "PickUp", "Interact", "Cheer", "Jump", "Land", "Climb", "Sneak", "DrawSword", "SheatheSword", "Talk"};
  const auto player = make(*preset("Knight"), much);
  if (!player) return std::printf("%s\n", player.why.c_str()), 1;
  std::vector<Figure> team;
  t = Clock::now();
  team.push_back(*Figure::make(player->kept, 0));
  const double first = since(t);
  t = Clock::now();
  for (int i = 1; i < 8; i++) team.push_back(*Figure::make(player->kept, i));
  std::printf("with %zu clips kept and two both ways round, %.0f KB: the first figure %.2f ms, the next seven %.2f ms each\n", much.clips.size(), player->kept.size() / 1024.0, first, since(t) / 7);
  Gesturing left;
  left.mirror = true;
  for (int i = 6; i < 8; i++) for (const char* which : {"new", "again"}) {
    t = Clock::now();
    team[i].gesture("Point", left), team[i].update(1 / 60.0);
    std::printf("a gesture the other way round, %s: %.2f ms\n", which, since(t));
  }
  t = Clock::now();
  crowd[0].play("Run");
  std::printf("a clip that was not baked with it: %.1f ms\n", since(t));
  // a bench of another height for each clip that has one: a figure that is told of it, and what a person made with ten of them weighs more
  Making bare, benches;
  bare.levels = benches.levels = {3};
  bare.clips = {"Hammer"}, benches.clips = {"Hammer"};
  for (int i = 0; i < 10; i++) benches.worked.push_back({"Hammer", {.height = 0.6 + 0.05 * i}, {}});
  const auto one = make(*preset("Knight"), bare), ten = make(*preset("Knight"), benches);
  const Figure smith = *Figure::make(one->kept), told = *Figure::make(ten->kept);
  for (const char* clip : {"Hammer", "Saw", "Forge", "Chisel", "ChopLog"}) {
    t = Clock::now();
    for (int i = 0; i < 10; i++) smith.workAt(clip, {.height = 0.6 + 0.02 * i});
    std::printf("%s told of another height: %.2f ms each\n", clip, since(t) / 10);
  }
  t = Clock::now();
  for (int i = 0; i < 10; i++) told.workAt("Hammer", {.height = 0.6 + 0.05 * i});
  std::printf("baked with the person: %.3f ms each, and %.1f KB\n", since(t) / 10, (ten->kept.size() - one->kept.size()) / 10240.0);
  for (size_t i = 0; i < crowd.size(); i++) { Playing how; how.at = i * 0.01; crowd[i].play("Walk", how); }
  t = Clock::now();
  for (int f = 0; f < 60; f++) for (const Figure& x : crowd) x.update(1 / 60.0), x.pose();
  std::printf("a frame of 100 that walk: %.2f ms\n", since(t) / 60);
  return 0;
}

// `door animals [all]`: animals alone; else they come after the people.
static int beasts(bool every) {
  const auto kinds = animals();
  for (const AnimalOf& a : *kinds) std::printf("animal %s\n", json(a).c_str());
  const auto refused = [](const Answer<Person>& a) { std::printf("%s%s\n", a ? "made" : "refused: ", a.why.c_str()); };
  for (const char* wrong : {"{}", R"({"species":"nobody"})", R"({"species":"sheep","breed":"none"})", R"({"species":"sheep","wear":{"neck":"nothing"}})"}) refused(makeAnimal(wrong));
  refused(makeAnimal(R"({"species":"sheep"})", {.atlas = 64})), refused(makeAnimal(R"({"species":"sheep"})", {.clips = {"Fly"}}));
  std::vector<std::pair<std::string, Making>> asked;
  if (every) for (const AnimalOf& a : *kinds) asked.push_back({"{\"species\":\"" + a.species + "\"}", {}});
  else {
    asked.push_back({R"({"species":"sheep"})", {.clips = {"Idle", "Walk", "Run", "Eat", "Hurt", "Die"}}});
    asked.push_back({R"({"species":"boar","seed":4,"size":1.1})", {.levels = {0, 2}, .clips = {"Walk", "Run", "Scrape", "Charge", "Attack", "Gore", "Hurt", "Die", "Dead"}, .atlas = 512}});
    asked.push_back({R"({"species":"horse","wear":{"body":"","neck":{"id":"collar","colors":{"strap":"#335577"}}},"body":{"legs":9},"style":"cartoon"})", {.levels = {3}}});
    asked.push_back({R"({"species":"dog","style":"faceted"})", {.levels = {2}, .clips = {"Walk"}}});
    asked.push_back({R"({"species":"wolf"})", {.levels = {3}, .clips = {"Idle", "Walk", "Run", "Attack", "Hurt", "Die", "IdleHurt", "IdleBadly", "WalkBadly", "LungeReady", "LungeHold", "LungeStrike", "StepLeft", "Dead"}}});
    asked.push_back({R"({"species":"deer","stripped":true})", {.levels = {1, 3}, .clips = {"Die", "Dead"}}});
    asked.push_back({R"({"species":"gatebreaker"})", {.levels = {2}, .clips = {"Idle", "Walk", "WalkBadly", "KickHold", "KickStrike", "SweepStrike", "Die", "Dead"}}});
    asked.push_back({R"({"species":"palejaw","breed":"lead","pattern":"cold"})", {.levels = {2}, .clips = {"Idle", "Run", "SneakFast", "PackHowl", "LeapStrike", "DieRunning"}}});
    for (const char* s : {"crab", "butterfly", "octopus", "snake", "fish", "chicken"}) {
      Making how{.levels = {1, 3}};
      const auto& has = std::find_if(kinds->begin(), kinds->end(), [&](const AnimalOf& a) { return a.species == s; })->clips;
      for (const char* c : {"Idle", "Attack", "Die"}) if (std::find(has.begin(), has.end(), c) != has.end()) how.clips.push_back(c);
      asked.push_back({std::string("{\"species\":\"") + s + "\"}", how});
    }
  }
  for (const auto& [config, how] : asked) {
    auto p = makeAnimal(config, how);
    std::printf("animal %s\n", config.c_str());
    if (!p) { std::printf("refused: %s\n", p.why.c_str()); continue; }
    const auto kept = p->kept;
    for (const Level& l : p->levels) show(patched(*p, l.level, *wounds("badly", true, 3))), show(patched(*p, l.level, *wounds("badly", false, 4))), show(patched(*p, l.level, everywhere()));
    show(*p);
    const auto made = Animal::make(kept);
    if (!made) { std::printf("refused: %s\n", made.why.c_str()); continue; }
    const Animal& a = *made;
    const auto step = [&](int n) {
      for (int i = 1; i <= n; i++) {
        const auto m = a.update(1 / 30.0);
        if (!m->empty()) { std::printf("marks {\"m\":["); for (const Mark& x : *m) std::printf("%s%s", &x == &(*m)[0] ? "" : ",", json(x).c_str()); std::printf("]}\n"); }
        if (i % 10 == 0) show(*a.pose());
      }
    };
    const auto list = *a.clips();
    for (const ClipOf& c : list) std::printf("clip %s\n", json(c).c_str());
    listed("bones", a.bones()), std::printf("body %s\n", json(*a.body()).c_str()), show(*a.pose()), step(1);
    for (size_t i = 0; i < list.size() && i < 9; i++) said(a.play(list[i].name)), step(list[i].loop ? 20 : 60), std::printf("%s ", a.playing()->c_str()), said(a.time());
    AnimalPlaying once{.fade = 0, .loop = false, .speed = 1.5, .at = 0.1}, stay{.goOn = false};
    said(a.play(list[0].name, once)), said(a.watch({2, 0.6, 1})), step(20), said(a.watch({-0.4, 0, 1})), step(20), said(a.watch({0, 1, -3})), step(20), said(a.watchOff()), step(60);
    said(a.play(list.back().name, stay)), whether(a.pace(0.5)), step(20), whether(a.pace(-1)), said(a.play("Nothing")), said(a.watch({0, NAN, 0})), said(a.stop()), step(10), whether(a.pace(1));
    const auto walk = std::find_if(list.begin(), list.end(), [](const ClipOf& c) { return c.name == "Walk"; });
    said(a.play(walk == list.end() ? list[0].name : walk->name, {.speed = 1.2}));
    constexpr double BLOWS[][2] = {{0, 1}, {90, 1.5}, {180, 0.6}, {-90, 1}, {40, 9}};
    for (const auto& [from, much] : BLOWS) said(a.flinch(from, much)), step(10);
    said(a.flinch(0)), step(2), said(a.flinch(120)), step(20);
    for (const char* how : {"hurt", "badly", "whole", "badly", "dead"}) said(a.condition(how)), step(20), std::printf("%s\n", a.playing()->c_str());
    said(a.play(list[0].name)), step(20), std::printf("%s\n", a.playing()->c_str()), said(a.flinch(NAN)), said(a.stop()), step(10);
  }
  return 0;
}

int main(int argc, char** argv) {
  if (argc > 1 && !std::strcmp(argv[1], "animals")) return beasts(argc > 2);
  if (argc > 1 && !std::strcmp(argv[1], "speed")) return speed();
  listed("presets", presets()), listed("worlds", worlds()), listed("themes", themes()), listed("expressions", expressions()), listed("faceShapes", faceShapes()), listed("bones", bones()), listed("gaits", gaits());
  const auto picture = facetPicture();
  std::string some;
  for (size_t i = 0; i < picture->size(); i += 2003) some += (i ? "," : "") + std::to_string(int((*picture)[i]));
  std::printf("facetPicture %zu %s\n", picture->size(), some.c_str());
  const auto all = clips();
  for (const ClipOf& c : *all) std::printf("clip %s\n", json(c).c_str());
  for (const CarryOf& c : *carries()) std::printf("carry %s\n", json(c).c_str());
  for (const char* how : {"light", "heavy", "down", "dead"}) for (const double from : {-400.0, -180.0, -135.0, -134.5, -90.0, -45.0, 0.0, 45.5, 90.0, 135.0, 200.0, 630.0}) std::printf("struck %s\n", json(*struckFrom(from, how)).c_str());
  std::printf("refused: %s\n", struckFrom(0, "hard").why.c_str());
  // bodies among each other: two that brush, slide past and run into each other, a crowd that thins, and who sees them coming
  for (const double off : {0.52, 0.3, 0.04}) {
    const Crowd crowd;
    std::array<double, 3> a{}, b{off, 0, 2.4};
    for (int i = 0; i < 60; i++) {
      std::vector<Body> bodies{{.who = 7, .at = a, .going = {0, 0, 1.4}, .yaw = 0, .mass = 90}, {.who = 3, .at = b, .going = {0, 0, -1.8}, .yaw = 180}, {.who = 1, .at = {4, 0, 0}, .planted = true}};
      if (i < 20) bodies.push_back({.who = 2, .at = {4.3, 0, 0.1}, .mass = 25});
      const auto all = *crowd.update(1 / 30.0, bodies);
      a[0] += all[0].push[0], a[2] += all[0].push[2] + (1.4 * all[0].slow) / 30, b[0] += all[1].push[0], b[2] += all[1].push[2] - (1.8 * all[1].slow) / 30;
      if (i % 6 == 0 || std::any_of(all.begin(), all.end(), [](const Pushed& p) { return !p.met.empty(); })) for (const Pushed& p : all) std::printf("pushed %s\n", json(p).c_str());
    }
    std::printf("steers %s\n", json(Carried{*steer({.going = {0, 0, 2}}, {{.at = {off / 2, 0, 2.5}, .going = {0, 0, -1}}, {.at = {0, 0, 1}, .away = true}}, {0, 0, 2}, 0.7)}).c_str());
  }
  std::printf("refused: %s\n", Crowd().update(0.1, {{.who = 1}, {.who = 1, .at = {1, 0, 0}}}).why.c_str()), std::printf("refused: %s\n", Crowd().update(0.1, {{.radius = 0}}).why.c_str()), std::printf("refused: %s\n", steer({}, {}, {0, 0, 1}, 2).why.c_str());
  // and one that is struck, harder and harder, blown at and dropped
  for (const bool small : {false, true}) {
    const Footing feet = small ? Footing(1.2, 30) : Footing(1.75);
    const auto on = [&](int n) {
      for (int i = 1; i <= n; i++) {
        const Carried m = *feet.update(1 / 30.0);
        if (i % 5 == 0) std::printf("carried %s tilt %s %s\n", json(m).c_str(), json(*feet.tilt(30)).c_str(), feet.state().c_str());
      }
    };
    for (const Impact& by : {Impact{"Chest", {0, 0, -1}, 1, 20}, Impact{"Head", {1, 0, 0.2}, 2, 15}, Impact{"Hips", {1, 0, 0}, 3, 30}, Impact{"Spine", {-1, 0, 1}, 2.5, 40}, Impact{"LeftLowerLeg", {1, 0, 0}, 5, 40}}) {
      const Upset u = *feet.hit(by, 0.7, 30);
      std::printf("upset %s %s\n", json(u).c_str(), feet.state().c_str()), on(30);
    }
    const auto says = [](bool b) { return b ? "true" : "false"; };
    feet.down();
    const Upset none = *feet.hit({.dir = {0, 0, 1}, .speed = 9, .mass = 80});
    std::printf("%s %s\n", json(none).c_str(), says(feet.canRise())), on(60), std::printf("%s\n", says(feet.canRise())), feet.rise(), feet.up();
    for (int i = 0; i < 60; i++) {
      feet.shove({3, 0, 1}, 1 / 30.0);
      if (i % 10 == 0) on(1);
      feet.update(1 / 30.0);
      if (i % 15 == 0) std::printf("%s %s\n", feet.state().c_str(), json(*feet.tilt(0)).c_str());
    }
    for (const auto& [drop, speed] : {std::pair{0.4, 0.0}, std::pair{1.2, 0.0}, std::pair{2.4, 4.0}, std::pair{5.0, 0.0}}) std::printf("%s\n", feet.land(drop, speed)->c_str());
    std::printf("refused: %s\n", feet.hit({.bone = "Snout", .dir = {0, 0, 1}}).why.c_str()), std::printf("refused: %s\n", feet.hit({.dir = {0, 0, 1}}, 2).why.c_str());
  }
  for (const PropOf& p : *props()) std::printf("prop %s\n", json(p).c_str());
  std::printf("refused: %s\n", preset("nobody").why.c_str());
  // what goes into hands: things that bend, ropes, a net, one in a colour of its own, one stiff, and what the clips below are drawn with
  std::vector<Prop> wanted = {{.id = "cup"}, {.id = "longbow"}, {.id = "crossbow"}, {.id = "crossbow", .key = "far", .whole = true}, {.id = "sword", .key = "red", .colors = {{"grip", "#8a2b2b"}}, .condition = "ragged"}, {.id = "board", .hand = 0.8, .body = 0.85}};
  const auto with = [](std::optional<bool> mirror = {}, std::optional<double> at = {}) { Playing o; o.props = true, o.mirror = mirror, o.at = at; return o; };
  const auto rather = [](const char* key) { Playing o; o.prefer = {key}; return o; };
  const std::pair<const char*, Playing> played[] = {{"Drink", with()}, {"Shoot", rather("longbow")}, {"TakeNotes", with(true)}, {"Stir", with()}, {"Push", with()}, {"Pump", with({}, 0.3)}, {"Lasso", with()}, {"CastNet", with(true)}, {"Juggle", with()}, {"Cradle", with()}, {"SetDownPail", with()}, {"RaiseLantern", with()}, {"Attack", rather("red")}};
  for (const ClipOf& c : *all) for (const auto& [name, how] : played) if (c.name == name) for (const std::string& id : c.props) if (std::none_of(wanted.begin(), wanted.end(), [&](const Prop& w) { return w.id == id; })) wanted.push_back({.id = id});
  for (const std::vector<Prop>& wrong : std::vector<std::vector<Prop>>{{}, {{.id = "nothing"}}, {{.id = "cup", .key = "hipL"}}, {{.id = "cup", .key = "a/b"}}, {{.id = "cup"}, {.id = "sword", .key = "cup"}}, {{.id = "cup", .colors = {{"nose", "#ffffff"}}}}, {{.id = "cup", .condition = "new"}}, {{.id = "cup", .hand = 0}}}) std::printf("refused: %s\n", makeProps(wrong).why.c_str());
  auto things = makeProps(wanted, {.levels = {0, 1, 3}, .atlas = 256});
  if (!things) return std::printf("refused: %s\n", things.why.c_str()), 1;
  const auto bag = things->kept;
  show(*things);
  // and every prop there is, thinned as for somebody some way off
  std::vector<Prop> every;
  for (const PropOf& p : *props()) every.push_back({.id = p.id});
  auto shelf = makeProps(every, {.levels = {2}, .atlas = 512});
  if (!shelf) return std::printf("refused: %s\n", shelf.why.c_str()), 1;
  show(*shelf);
  // on foot: any way, round from one to another, back again, at a run, moved by something else, in leaps and standing in a clip of its own
  const struct { double v, way; int n; Going how; } going[] = {{1.5, 0, 20, {}}, {3, 45, 30, {}}, {3, 90, 20, {}}, {2.5, 170, 40, {}}, {5.5, -100, 40, {}}, {6.2, -60, 20, {}}, {4, 135, 20, {.now = true}}, {1, -135, 20, {.now = true}}, {9, 0, 40, {.leaps = true}}, {0, 0, 30, {}}, {2, -90, 20, {.idle = "Guard"}}, {0, 0, 30, {.idle = "Guard"}}, {-1, 0, 1, {}}, {1, 0, 1, {.idle = "Nothing"}}};
  auto flat = makeProps({{.id = "sword"}, {.id = "longbow"}, {.id = "lantern"}}, {.levels = {0, 2}, .style = "faceted"});
  if (!flat) return std::printf("refused: %s\n", flat.why.c_str()), 1;
  show(*flat);
  std::printf("refused: %s\n", makeProps({{.id = "cup"}}, {.style = "paper"}).why.c_str());
  // wounds and a bandage where a leg is missing, and what cannot be laid; how somebody is, by what they have
  for (const char* how : {"whole", "hurt", "badly"}) for (const bool bleeds : {false, true}) for (const double seed : {1.0, 2.0}) {
    std::string w;
    for (const Patch& p : *wounds(how, bleeds, seed)) w += (w.empty() ? "" : ",") + json(p);
    std::printf("wounds {\"w\":[%s]}\n", w.c_str());
  }
  const auto lame = make("{\"missing\":{\"leg\":\"L\",\"legAt\":\"thigh\"}}", {.levels = {3}});
  show(patched(*lame, 3, {{.what = "cut", .where = "shin"}, {.what = "bandage", .where = "shin", .side = "R"}, {.what = "cut", .where = "thigh", .size = 9}}));
  show(patched(*lame, 2, {})), show(patched(*lame, 3, {{.what = "burn", .where = "shin"}})), show(patched(*lame, 3, {{.what = "cut", .where = "nose"}}));
  show(patched(*lame, 3, {{.what = "cut", .where = "shin", .side = "M"}})), show(patched(*lame, 3, {{.what = "cut", .where = "shin", .seed = std::nan("")}}));
  std::printf("refused: %s\n", wounds("dead").why.c_str());
  Chance classical;
  classical.world = "classical";
  Making plain, armed, far, still, facets;
  armed.levels = {0, 2}, armed.clips = {"Walk"}, armed.bothWays = {"Wave", "Throw"}, armed.atlas = 512;
  armed.worked = {{"Hammer", {.height = 0.7}, {}}, {"Hammer", {.height = 0.9, .ahead = 0.45}, true}, {"Forge", {.height = 0.62}, {}}};
  far.levels = {3}, far.things = false;
  still.levels = {2}, still.face = false;
  facets.levels = {0, 3}, facets.clips = {"Walk"};
  const struct { const char* name; std::string config; Making how; } asked[] = {
      {"Knight", *preset("Knight"), plain},
      {"armed", "{\"parts\":{\"belt\":\"gunbelt\",\"glasses\":\"goggles\",\"hat\":\"none\"},\"body\":{\"height\":1.62}}", armed},
      {"anyone", *anyone(7, classical), far},
      {"still", *anyone(12), still},
      {"facets", "{\"style\":\"faceted\",\"parts\":{\"belt\":\"gunbelt\"}}", facets},
  };
  std::vector<uint8_t> last;
  for (const auto& a : asked) {
    // (made on a thread of its own, as a game does it, and moved on this one)
    Answer<Person> p;
    std::thread([&] { p = make(a.config, a.how); }).join();
    std::printf("%s %s\n", a.name, a.config.c_str());
    if (!p) { std::printf("refused: %s\n", p.why.c_str()); continue; }
    const auto kept = p->kept;
    for (const Level& l : p->levels) show(patched(*p, l.level, *wounds("badly", true, 3))), show(patched(*p, l.level, *wounds("badly", false, 4))), show(patched(*p, l.level, everywhere()));
    show(*p);
    const auto made = Figure::make(kept, 5);
    if (!made) { std::printf("refused: %s\n", made.why.c_str()); continue; }
    const Figure& f = *made;
    const auto step = [&](int n) {
      for (int i = 1; i <= n; i++) {
        const auto m = f.update(1 / 30.0);
        if (!m) { std::printf("refused: %s\n", m.why.c_str()); return; }
        std::string s;
        for (const Mark& x : *m) s += (s.empty() ? "" : ",") + json(x);
        if (!s.empty()) std::printf("marks {\"m\":[%s]}\n", s.c_str());
        if (i % 10 == 0) show(*f.pose());
      }
    };
    show(*f.pose());
    said(f.play("Walk")), step(20);
    Gesturing wave;
    wave.fade = 0.1;
    said(f.gesture("Wave", wave)), step(20);
    said(f.express("angry", 0.8, true)), said(f.lookAt({1, 1.5, 2})), step(10);
    Playing idle, run;
    idle.fade = 0.4, idle.mirror = true, run.speed = 1.2, run.at = 0.1;
    said(f.say("Good morning to you all")), said(f.play("Idle", idle)), step(30);
    said(f.atEase()), said(f.lookAway()), said(f.letGo()), said(f.talk(true));
    const auto now = f.pose();
    if (!now->things.empty()) said(f.take(now->things[0].id)), step(10), said(f.putBack("R", now->things[0].id));
    said(f.play("Run", run)), step(20), said(f.time());
    said(f.wear({{"grief", 0.8}, {"angry", 0.3}}, 1)), step(20), said(f.wear({{"smile"}}, 0.5)), step(10), said(f.atEase(0.8)), step(30);
    said(f.wear({{"grief"}, {"nohow"}})), said(f.wear({{"grief", 2}})), said(f.wear({{"grief"}}, -1)), said(f.atEase(-1));
    said(f.take("nowhere")), said(f.play("Nothing")), said(f.express("nohow"));
    // a blow whose speed is changed at its mark, one that waits, and gestures that do both
    whether(f.pace(2)), whether(f.pause()), whether(f.resume()), whether(f.paceGesture(2));
    Playing slow;
    slow.speed = 0.5;
    said(f.play("Attack", slow)), step(35), whether(f.pace(2)), step(5), said(f.time()), step(10);
    said(f.play("Smash")), whether(f.pause(0.9)), step(40), said(f.time()), whether(f.pace(0.5)), whether(f.resume()), step(10), whether(f.pause()), step(10), whether(f.resume()), step(50);
    said(f.play("Run")), whether(f.pause(0.05)), step(30), said(f.time()), whether(f.resume()), step(10);
    Gesturing held;
    held.hold = 0.57, held.speed = 1.5;
    said(f.gesture("Throw", held)), step(20), said(f.letGo("L")), whether(f.paceGesture(0.5, "R")), step(20), said(f.gesture("Wave")), said(f.letGo("L")), step(10), said(f.letGo("R")), step(10);
    whether(f.pace(-1)), whether(f.paceGesture(-1)), whether(f.paceGesture(1, "leg"));
    // something of the game's own in a hand, and in both
    said(f.grasp("R")), said(f.play("Attack")), step(20), said(f.grasp("L", {0.05, 0.03})), step(10), said(f.open("R")), step(10), said(f.open("L")), said(f.open("L")), said(f.grasp("R", {0, 1}));
    if (const auto has = f.pose(); !has->things.empty()) said(f.take(has->things[0].id)), said(f.grasp("R")), step(10), said(f.take(has->things[0].id)), said(f.open("R")), step(10);
    // props: before there are any, in both hands, with a clip, with a gesture over another clip, worked, put where nothing hangs, and gone
    said(f.take("cup")), said(f.play("Drink", with())), step(10), said(f.play("Drink", rather("cup"))), said(f.bring(bag));
    said(f.take("cup")), said(f.play("Walk")), step(10), said(f.take("cup", "L")), step(10), said(f.open("R")), step(10);
    for (const auto& [clip, how] : played) said(f.play(clip, how)), step(40);
    Gesturing drink, sip;
    drink.props = true, sip.props = true, sip.part = "R";
    said(f.play("Walk")), step(10), said(f.take("red")), said(f.gesture("Drink", drink)), step(20), said(f.letGo()), step(10);
    said(f.play("Stir", with())), step(10), said(f.gesture("Drink", sip)), step(20), said(f.take("red", "R")), step(10), said(f.play("Idle")), step(10);
    said(f.take("crossbow")), whether(f.work("crossbow", "slack", 0.4)), step(10), whether(f.work("crossbow", "nothing", 1)), whether(f.work("cup", "lid", 1));
    for (const char* place : {"hipL", "hipR", "thighR", "chest"}) said(f.putBack("R", place)), step(10);
    said(f.take("board", "R")), said(f.take("hipL", "L")), step(10), said(f.open("R")), said(f.open("L")), step(10);
    said(f.play("Drink", with())), step(5), said(gaits({.idle = "Guard", .leaps = true}));
    for (const auto& [v, way, n, how] : going) said(f.go(v, way, how)), step(n), said(f.going());
    said(f.gesture("Throw")), step(20), said(f.play("Hit")), step(10), said(f.going()), said(f.go(2, 120)), step(20);
    // blows and spells over its steps, whichever way they go, and knocks meanwhile
    said(f.go(3, -90)), step(20), said(f.gesture("CutQuick")), step(12), said(f.jolt(40, 0.8)), step(6), said(f.jolt(-120)), step(30), said(f.go(1.5, 100)), said(f.gesture("BurstQuick")), step(20), said(f.jolt()), step(10), said(f.letGo("upper")), step(20), said(f.jolt(std::nan("")));
    // the head to a point, with the eyes and without, and with the chest; what plays aimed, by angles and at a point, over a gait too; a hand sent
    said(f.play("Idle")), said(f.watch({2, 1.6, 1})), step(20), said(f.lookAt({0, 1.5, 3})), step(10), said(f.watch({-2, 0.9, 0.6}, 1)), step(20), said(f.lookAway()), step(10);
    said(f.aim(10, 35)), said(f.play("Cast")), step(30), said(f.play("Walk")), said(f.gesture("AimCrossbow")), step(20), said(f.aimAt({-0.4, 0.2, 2})), step(20), said(f.aimShort()), said(f.watchOff()), said(f.aimOff()), step(20);
    said(f.letGo()), said(f.reach("R", {-0.3, 1.1, 0.35})), said(f.reach("L", {0.3, 1.3, 0.3}, 0.5)), step(10), whether(f.pause()), step(10), said(f.reachOff("R")), step(10), whether(f.resume()), said(f.reachOff("L")), step(10);
    const double none = std::nan("");
    said(f.watch({1.5, 1.5, 0.9}, 0.5, 1)), step(12), said(f.watch({1.5, 1.45, 0.95}, 0.5, 1)), step(50), said(f.watch({-1, 1.2, 1}, 0, 0.6)), step(30), said(f.watchOff(0.7)), step(50);
    said(f.watch({0, 1, 1}, 0, -1)), said(f.watchOff(-1));
    said(f.watch({0, none, 1})), said(f.watch({0, 1, 1}, 2)), said(f.aim(none, 0)), said(f.reach("R", {0, 1, 1}, -1)), said(f.place({0, 0, 0}, none));
    // at benches: those it was baked for and others, one that is out of reach, what cannot be told, and as it was drawn again
    const auto at = [&](const char* clip, const Workplace& place) {
      const auto spots = f.workAt(clip, place);
      if (!spots) { std::printf("refused: %s\n", spots.why.c_str()); return; }
      std::string s;
      for (const WorkSpot& x : *spots) s += (s.empty() ? "" : ",") + json(x);
      std::printf("works {\"at\":[%s]}\n", s.c_str());
    };
    Playing turned;
    turned.mirror = true;
    said(f.reachOff("R")), said(f.watchOff()), at("Hammer", {.height = 0.7}), said(f.play("Hammer")), step(20), at("Hammer", {.height = 0.9, .ahead = 0.45}), step(20), said(f.play("Hammer", turned)), step(20);
    at("Forge", {.height = 0.62}), said(f.play("Forge")), step(20), at("Saw", {.height = 1.4, .ahead = 0.2}), said(f.play("Saw")), step(20), at("Chisel", {.ahead = 0.4}), said(f.play("Chisel")), step(20), at("Chisel", {}), step(10), at("Stir", {.height = 0.4});
    at("Walk", {.height = 0.7}), at("Slice", {.ahead = 0.5}), at("Hammer", {.height = none}), at("Hammering", {});
    // over a slope at a slant, up steps, put elsewhere, and off the ground again
    const auto land = [](double x, double z, double = 0) { return z < 3 ? 0.3 * z + 0.1 * x : 0.9 + 0.1 * x + 0.18 * std::floor((z - 3) / 0.6); };
    said(f.ground(land)), said(f.go(2));
    for (int i = 0; i < 90; i++) {
      const double z = i / 15.0;
      said(i < 60 ? f.place({0.3, land(0.3, z), z}, 10) : f.place({0.3, 0, 0}, 90)), step(1);
      if (i % 6 == 0) show(*f.pose());
    }
    said(f.groundOff()), step(10), said(f.watch({1, 1, 1})), said(f.reach("R", {-0.3, 1.1, 0.35})), said(f.ground(land)), step(10);
    f.stop(), step(10);
    // and the next one of the same person, who has what the first one read
    const auto next = Figure::make(kept, 6);
    if (!next) { std::printf("refused: %s\n", next.why.c_str()); continue; }
    const Figure& g = *next;
    const auto on = [&](int n) { for (int i = 0; i < n; i++) g.update(1 / 30.0); show(*g.pose()); };
    Gesturing left;
    Playing other;
    left.mirror = other.mirror = true;
    said(g.play("Walk")), on(5), said(g.gesture("Wave", left)), on(10), said(g.play("Throw", other)), on(10);
    // two whose hands meet: this one and whoever came before, in the clips for two, hand in hand on a walk, and with one who lies still
    Figure h = *Figure::make(last.empty() ? kept : last, 7);
    last = kept;
    const auto both = [&](int n) {
      for (int i = 1; i <= n; i++) {
        h.update(1 / 30.0), f.update(1 / 30.0);
        if (i % 8 == 0) std::printf("two %.5f %.5f ", *f.touchShort("L"), *f.touchShort("R")), show(*f.pose()), show(*h.pose());
      }
    };
    said(f.with(f)), said(f.with(h));
    struct Two { const char *clip, *theirs; bool mirror; };
    const auto list = *clips();
    for (const Two& t : {Two{"Drag", "Dragged", false}, Two{"HelpUpGive", "HelpUpTakeSide", true}, Two{"Cuff", "Cuffed", false}, Two{"Take", "Give", true}, Two{"Handshake", "Handshake", false}}) {
      const auto c = std::find_if(list.begin(), list.end(), [&](const ClipOf& x) { return x.name == t.clip; });
      const auto w = std::find_if(c->with.begin(), c->with.end(), [&](const auto& x) { return x.clip == t.theirs; });
      const double s = t.mirror ? -1 : 1;
      Playing at;
      at.fade = 0, at.mirror = t.mirror;
      said(f.play(t.clip, at));
      at.at = std::max(0.0, -w->after);
      said(h.play(t.theirs, at));
      f.place({1, 0.2, 2}, 0), h.place({1 + s * w->left, 0.2, 2 + w->ahead}, s * w->yaw), both(std::string(t.clip) == "HelpUpGive" ? 96 : 40);
    }
    said(f.withOff()), said(f.play("Walk")), said(h.play("Walk")), f.place({0, 0, 0}, 0), h.place({-0.5, 0, 0}, 0);
    said(f.touch("R", h, "hand")), both(24), said(f.touch("L", h, "chest", "R", 0.6)), both(8), said(f.touchOff("L")), said(f.touch("R", h, "hand", "L", 0.5)), both(8), said(f.touch("R", h, "hand", "L", 1, 0)), both(8), said(f.touchOff("R")), both(8);
    said(h.play("Lie")), h.place({0, 0.45, 0}, 0), f.place({0.6, 0, -0.1}, -90), said(f.play("Kneel")), said(f.touch("R", h, "hand", "L", 1, 0)), said(f.touch("L", h, "forehead")), both(24), said(f.touchOff("L")), said(f.touchOff("R")), both(8);
    said(f.touch("R", h, "elbow")), said(f.touch("R", h, "hand", "M")), said(f.touch("R", f, "hand")), said(f.touch("R", h, "hand", "L", 2)), said(f.touch("R", h, "hand", "L", 1, -1));
    said(f.touch("L", h, "shoulder")), both(8), said(f.bend(-9, 5, 14, -6)), both(8), said(f.watch({2, 1.5, 0}, 1)), both(8), said(f.play("Cast")), said(f.aim(20, 5)), both(16), said(f.bend(0)), both(8), said(f.bend(std::nan(""))), said(f.bend(4, 0, 9)), both(8), f.stop(), both(8);
    // the one before is carried by this one, every way there is, on the one side and the other; and two of them have a thing between them
    const auto borne = [&](int k) {
      for (int i = 1; i <= k; i++) {
        f.place({0.02 * i, 0, 0.03 * i}, 40 + i), f.update(1 / 30.0), g.place({0.02 * i, 0, 1 + 0.03 * i}, 40 + i), g.update(1 / 30.0), h.update(1 / 30.0);
        if (i % 8) continue;
        const Stood a = *h.carriedAt();
        const auto s = *h.carriedShort();
        std::printf("borne %s %s %s %s short %s %s %s %s ", fixed(a.at[0]).c_str(), fixed(a.at[1]).c_str(), fixed(a.at[2]).c_str(), fixed(a.yaw).c_str(), fixed(s[0]).c_str(), fixed(s[1]).c_str(), fixed(s[2]).c_str(), fixed(s[3]).c_str()), show(*h.pose()), show(*f.pose());
      }
    };
    h.stop(), h.place({1, 0, 0}, 0);
    for (const CarryOf& c : *carries()) {
      const bool mirror = c.how == "arm" || c.how == "beside", pair = !c.also.empty();
      Playing now;
      now.fade = 0;
      Gesturing hold;
      said(f.letGo()), said(f.play(c.by == "Sit" ? "Sit" : "Walk", now));
      if (pair) said(f.gesture(c.by, hold)), said(g.gesture(c.also, hold));
      else if (c.by != "Sit") hold.mirror = mirror, said(f.gesture(c.by, hold));
      now.mirror = mirror;
      said(h.play(c.clip, now)), said(h.carriedBy(f, c.how, c.how == "lap" ? 0.5 : 1, pair ? &g : nullptr)), borne(16);
    }
    said(h.carriedBy(f, "nose")), said(h.carriedBy(h, "lap")), said(h.carriedBy(f, "lap", 2)), said(h.carriedOff()), borne(8), h.stop(), f.stop();
    said(h.play("Walk")), said(f.play("Walk"));
    for (const std::string what : {"stretcher", "bucket", ""}) {
      const Load load = what.empty() ? *Load::make({{{-0.2, 0, 0}, {0, 0, 1}}, {{0.2, 0, 0}, {0, 0, 2}}}) : *Load::make(what);
      if (what == "stretcher") said(load.by(0, f, "R", "shoulder")), said(load.by(1, f, "L")), said(load.by(2, h, "R", "hand", 0.7)), said(load.by(3, h, "L"));
      else said(load.by(0, f, "L")), said(load.by(1, h, "R"));
      for (int i = 1; i <= 16; i++) {
        f.place({0, 0, 0.03 * i}, 0), h.place(what == "stretcher" ? std::array<double, 3>{0, 0.1, 2.2 + 0.03 * i} : std::array<double, 3>{0.7, 0, 0.03 * i}, 0), f.update(1 / 30.0), h.update(1 / 30.0);
        const auto at = *load.update();
        if (i % 8) continue;
        std::printf("load");
        for (const float v : at) std::printf(" %s", fixed(v).c_str());
        std::printf(" short %s %s ", fixed(*load.shortBy(0)).c_str(), fixed(*load.shortBy(1)).c_str()), show(*f.pose()), show(*h.pose());
      }
      said(load.by(7, f, "R")), said(load.by(0, f, "R", "head")), said(load.leave(0)), said(load.leave(1));
    }
    said(Load::make("sword")), said(Load::make(std::vector<Handle>{}));
    f.stop(), h.stop();
    // (and one who is gone while a hand is on them: nothing of theirs is touched again)
    f.with(h), f.touch("R", h, "hand"), f.play("Walk"), h.play("Walk"), h.update(1 / 30.0), f.update(1 / 30.0);
    h = Figure(), f.update(1 / 30.0), f.stop();
  }
  // somebody who is changed while they walk, wave and pull a face, with a blade in the hand: skin, hair, the features, another body without a belt, another look; some levels alone; and what cannot be
  const std::pair<const char*, std::vector<double>> others[] = {
      {"{\"parts\":{\"top\":\"shirt\",\"bottom\":\"trousers\",\"belt\":\"gunbelt\",\"hat\":\"cowboy\",\"hair\":\"ponytail\"}}", {}},
      {"{\"parts\":{\"top\":\"shirt\",\"bottom\":\"trousers\",\"belt\":\"gunbelt\",\"hat\":\"cowboy\",\"hair\":\"ponytail\"},\"colors\":{\"skin\":\"#5a7387\"}}", {3}},
      {"{\"parts\":{\"top\":\"shirt\",\"bottom\":\"trousers\",\"belt\":\"gunbelt\",\"hair\":\"long\"},\"colors\":{\"skin\":\"#5a7387\"}}", {}},
      {"{\"parts\":{\"top\":\"shirt\",\"bottom\":\"trousers\",\"belt\":\"gunbelt\",\"hair\":\"long\"},\"colors\":{\"skin\":\"#5a7387\"},\"body\":{\"noseSize\":1.3,\"jaw\":1.2},\"face\":{\"brows\":\"thick\",\"lines\":\"aged\"}}", {3, 1, 3}},
      {"{\"parts\":{\"top\":\"shirt\",\"bottom\":\"trousers\",\"hair\":\"long\"},\"body\":{\"height\":1.6}}", {3}},
      {"{\"parts\":{\"top\":\"shirt\",\"bottom\":\"trousers\",\"hair\":\"long\"},\"body\":{\"height\":1.6},\"style\":\"faceted\"}", {3}},
  };
  {
    const Maker maker({.levels = {1, 3}, .clips = {"Walk"}});
    Figure f;
    const auto step = [&](int n) {
      for (int i = 1; i <= n; i++) {
        std::string s;
        for (const Mark& x : *f.update(1 / 30.0)) s += (s.empty() ? "" : ",") + json(x);
        if (!s.empty()) std::printf("marks {\"m\":[%s]}\n", s.c_str());
        if (i % 5 == 0) show(*f.pose());
      }
    };
    for (const auto& [who, levels] : others) {
      auto p = maker.make(who, levels);
      if (!p) { std::printf("refused: %s\n", p.why.c_str()); continue; }
      const auto kept = p->kept;
      show(*p);
      if (f) said(f.change(kept)), show(*f.pose());
      else f = *Figure::make(kept, 3), said(f.bring(bag)), said(f.play("Walk")), said(f.take("red", "L")), said(f.gesture("Wave")), said(f.express("angry", 0.8));
      step(10), said(f.time());
    }
    std::printf("refused: %s\n", maker.make("{}", {2}).why.c_str()), std::printf("refused: %s\n", Maker({.clips = {"Nothing"}}).make("{}").why.c_str());
  }
  // a banner in two colours of the game's: borne, over a walk too, set down and left standing in the wind, and had again
  auto flags = makeProps({{.id = "banner", .colors = {{"main", "#7a1f2a"}, {"paint", "#e8d8a0"}}}, {.id = "bucket"}, {.id = "banner", .key = "far", .whole = true}}, {.levels = {1}});
  if (!flags) return std::printf("refused: %s\n", flags.why.c_str()), 1;
  const auto kit = flags->kept;
  const auto standing = flags->standing, lying = flags->lying;
  show(*flags);
  const Figure b = *Figure::make(last, 9);
  const auto go = [&](int n) { for (int i = 1; i <= n; i++) { const auto m = b.update(1 / 30.0); if (!m->empty()) { std::string s; for (const Mark& x : *m) s += (s.empty() ? "" : ",") + json(x); std::printf("marks {\"m\":[%s]}\n", s.c_str()); } if (i % 5 == 0) show(*b.pose()); } };
  Gesturing borne;
  borne.props = true;
  said(b.bring(kit)), said(b.play("BannerShoulder", with())), go(20), said(b.wind({.speed = 8, .heading = 90})), b.place({2, 0, 1}, 30), go(20);
  said(b.play("Walk")), said(b.gesture("BannerShoulder", borne)), go(20), said(b.letGo()), said(b.play("BannerSet", with())), go(50), said(b.standsAt("banner")), go(45), said(b.standsAt("banner")), said(b.play("Walk")), go(20), said(b.standsAt("banner"));
  for (int i = 0; i < 12; i++) show(*alone(standing, "banner", {.speed = (double)i, .heading = 40.0 * i}, i * 0.37));
  show(*alone(standing, "bucket")), show(*alone(lying, "far", {.speed = 5}, 1));
  said(b.play("BannerTake", with())), go(80), said(b.wind({.speed = -1})), said(b.wind({.heading = NAN}));
  std::printf("refused: %s\n", alone(standing, "cup").why.c_str()), std::printf("refused: %s\n", alone(standing, "bucket", {}, NAN).why.c_str());
  return beasts(false);
}
