// Holds what a C++ game is given (flexoid.h) to what the TypeScript gives: people made, and figures of them that move.
// native/test/door.ts writes the same lines.
//   door            the lines
//   door speed      how long it takes
#include "flexoid.h"
#include <chrono>
#include <cstdio>
#include <cstring>
#include <thread>
using namespace flexoid;

struct Hash {
  uint32_t h = 2166136261u;
  template <class T> Hash& of(const std::vector<T>& a) { const unsigned char* b = (const unsigned char*)a.data(); for (size_t i = 0; i < a.size() * sizeof(T); i++) h = (h ^ b[i]) * 16777619u; return *this; }
};
template <class T> static std::string mark(const std::vector<T>& a) { char s[12]; std::snprintf(s, sizeof s, "%08x", Hash().of(a).h); return s; }
static std::string marked(Piece& p) {
  std::string m = p.kind + " " + mark(p.at) + " " + mark(p.look) + " " + mark(p.index);
  if (p.shapes) m += " " + mark(p.shapes->at) + " " + mark(p.shapes->turn) + " " + mark(p.shapes->tint), p.shapes->at.clear(), p.shapes->turn.clear(), p.shapes->tint.clear();
  p.at.clear(), p.look.clear(), p.index.clear();
  return m;
}
static void show(Person& p) {
  for (Level& l : p.levels) {
    std::printf("level %g: %s %s %s %s %s\n", l.level, mark(l.atlas).c_str(), mark(l.made).c_str(), mark(l.glow).c_str(), mark(l.relief).c_str(), mark(l.stuff).c_str());
    for (Piece& x : l.pieces) std::printf("%s\n", marked(x).c_str());
    for (Thing& t : l.things) std::printf("%s\n", marked(t.piece).c_str());
    l.atlas.clear(), l.made.clear(), l.glow.clear(), l.relief.clear(), l.stuff.clear();
  }
  std::printf("kept %s\n", mark(p.kept).c_str());
  p.kept.clear();
  std::printf("%s\n", json(p).c_str());
}
static void show(Pose p) {
  std::string m = mark(p.bones) + " " + mark(p.face) + " ";
  for (Placed& t : p.things) m += mark(t.at) + " ", t.at.clear();
  m += mark(p.grips);
  p.bones.clear(), p.face.clear(), p.grips.clear();
  std::printf("pose %s %s\n", m.c_str(), json(p).c_str());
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
  std::vector<Figure> crowd;
  t = Clock::now();
  for (int i = 0; i < 100; i++) crowd.push_back(*Figure::make(last.kept, i));
  std::printf("100 figures of one: %.1f ms each\n", since(t) / 100);
  t = Clock::now();
  crowd[0].play("Run");
  std::printf("a clip that was not baked with it: %.1f ms\n", since(t));
  for (size_t i = 0; i < crowd.size(); i++) { Playing how; how.at = i * 0.01; crowd[i].play("Walk", how); }
  t = Clock::now();
  for (int f = 0; f < 60; f++) for (const Figure& x : crowd) x.update(1 / 60.0), x.pose();
  std::printf("a frame of 100 that walk: %.2f ms\n", since(t) / 60);
  return 0;
}

int main(int argc, char** argv) {
  if (argc > 1 && !std::strcmp(argv[1], "speed")) return speed();
  listed("presets", presets()), listed("worlds", worlds()), listed("themes", themes()), listed("expressions", expressions()), listed("faceShapes", faceShapes()), listed("bones", bones());
  const auto all = clips();
  for (const ClipOf& c : *all) std::printf("clip %s\n", json(c).c_str());
  std::printf("refused: %s\n", preset("nobody").why.c_str());
  Chance classical;
  classical.world = "classical";
  Making plain, armed, far, still;
  armed.levels = {0, 2}, armed.clips = {"Walk"}, armed.atlas = 512;
  far.levels = {3}, far.things = false;
  still.levels = {2}, still.face = false;
  const struct { const char* name; std::string config; Making how; } asked[] = {
      {"Knight", *preset("Knight"), plain},
      {"armed", "{\"parts\":{\"belt\":\"gunbelt\",\"glasses\":\"goggles\",\"hat\":\"none\"},\"body\":{\"height\":1.62}}", armed},
      {"anyone", *anyone(7, classical), far},
      {"still", *anyone(12), still},
  };
  for (const auto& a : asked) {
    // (made on a thread of its own, as a game does it, and moved on this one)
    Answer<Person> p;
    std::thread([&] { p = make(a.config, a.how); }).join();
    std::printf("%s %s\n", a.name, a.config.c_str());
    if (!p) { std::printf("refused: %s\n", p.why.c_str()); continue; }
    const auto kept = p->kept;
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
    f.stop(), step(10);
  }
}
