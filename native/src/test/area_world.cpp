// The scenes, of all the files that have some: what each comes to is a line (native/test/world.ts is Node's half).
#include "world.h"

namespace fx::test {

FlexoidConfig bodyOf(const Str& body) {
  FlexoidConfig c;
  if (body == "child") c.age = "child";
  if (body == "big") c.build = "heavy", c.body["height"] = 1.95;
  return c;
}
std::unique_ptr<Flexoid> figure(const Str& body, const Fn<void(FlexoidConfig&)>& dress) {
  FlexoidConfig c = bodyOf(body);
  if (dress) dress(c);
  return std::make_unique<Flexoid>(c, FlexoidOptions{.faceResolution = 64});
}

void Tale::say(const Str& word, std::initializer_list<Said> said) {
  Doubles n;
  for (const Said& s : said) n.insert(n.end(), s.n.begin(), s.n.end());
  all.keep(word);
  all.keep(std::move(n));
}
void Tale::touches(const List<world::Contact>& touching) {
  using world::Contact;
  constexpr const char* PARTS[] = {"joint", "heel", "ball", "grip", "palm", "tip"};
  constexpr const char* HOLDS[] = {"nothing", "pin", "fix", "slide"};
  for (const Contact& c : touching) {
    const auto blow = [&](auto of) { return c.blow ? Opt<decltype(of(*c.blow))>(of(*c.blow)) : std::nullopt; };
    say(boneName(c.bone) + " " + PARTS[static_cast<int>(c.part)] + " " + HOLDS[static_cast<int>(c.holds)],
        {c.at, c.normal, c.along, c.weight, blow([](const Contact::Blow& b) { return b.dir; }), blow([](const Contact::Blow& b) { return b.speed; }), blow([](const Contact::Blow& b) { return b.mass; })});
  }
}
void Tale::hold(std::initializer_list<const Flexoid*> who) {
  for (const Flexoid* f : who) {
    // (as it is when it is drawn: Node's shoulders are set as the matrices are made)
    f->object->updateMatrixWorld(true);
    Doubles n;
    const auto put = [&](const Object3D& o) { for (const double x : {o.position.x, o.position.y, o.position.z, o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w}) n.push_back(x); };
    put(*f->object);
    for (const Bone b : BONES()) put(*f->getBone(b));
    all.keep(std::move(n));
  }
  if (all.all.empty()) return;
  Str at = std::to_string(steps);
  if (std::any_of(of.begin(), of.end(), [&](const auto& o) { return o.first == at; })) at += "-" + std::to_string(of.size());
  of.push_back({at, all.hash()});
  all = {};
}

List<Job> area_world() {
  List<Job> out;
  // (a line for each file of scenes)
  for (const auto& scenes : {world_worldA, world_worldB}) {
    for (Scene& s : scenes()) {
      out.push_back({{s.name}, [s = std::move(s)] {
        Tale t;
        s.play(t);
        t.hold();
        return List<Str>{line(s.name, t.of)};
      }});
    }
  }
  return out;
}

}  // namespace fx::test
