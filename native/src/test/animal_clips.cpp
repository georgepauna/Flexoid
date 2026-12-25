// What the fingerprints do not have of a species: every breed, everything it wears and every clip of every breed.
// native/test/animal-clips.ts builds this, runs it beside its own other half, and says what differs:
//   npx tsx native/test/animal-clips.ts dog
// (animal_clips share shares wardrobe|own regex species ...)
#include <cstdio>
#include <cstdlib>
#include <regex>

#include "../anim/pose.h"
#include "../animals/Animal.h"
#include "../three/scene.h"
#include "areas.h"

namespace fx {
void bringAll();
}  // namespace fx

namespace fx::test {
namespace {
using namespace animals;

/** One animal to be made, by the name of its line; `clips` where its clips are baked as well. */
struct Look { Str name; AnimalConfig config; bool clips = false; /** Painted anew after it was built, and after another one was built. */ Opt<AnimalConfig> again{}; };

/** Every breed, bare; whatever pattern and choice no breed has; and all it wears, in as few rounds as it has slots for. */
List<Look> looksOf(const SpeciesDef& s, bool wardrobe) {
  List<Look> out;
  const Str& first = s.breeds.front().first;
  const auto of = [&](const Str& breed) { AnimalConfig c; c.species = s.id, c.breed = breed, c.detail = 0.4; return c; };
  for (const auto& b : s.breeds) out.push_back({s.id + " " + b.first, of(b.first), true});
  const List<Str> all = s.patterns.empty() ? List<Str>{""} : s.patterns;
  for (size_t i = 0; i < all.size(); i++) {
    AnimalConfig was = of(s.breeds.data()[i % s.breeds.size()].first), c = was;
    c.seed = 7, c.colors[s.colors.begin()->first] = "#4a8f6c";
    if (!s.patterns.empty()) c.pattern = all[i];
    out.push_back({.name = s.id + " again " + all[i], .config = was, .again = c});
  }
  List<Str> patterns;
  for (const auto& b : s.breeds) patterns.push_back(b.second.pattern ? *b.second.pattern : s.patterns.empty() ? Str() : s.patterns[0]);
  for (const Str& p : s.patterns) if (!includes(patterns, p)) { AnimalConfig c = of(first); c.pattern = p; out.push_back({s.id + " pattern " + p, c}); }
  for (const auto& o : s.options) for (const Str& v : o.second.values) {
    const bool had = std::any_of(s.breeds.begin(), s.breeds.end(), [&](const auto& b) { const Str* own = b.second.options.find(o.first); return (own ? *own : o.second.values[0]) == v; });
    if (!had) { AnimalConfig c = of(first); c.options[o.first] = v; out.push_back({s.id + " " + o.first + " " + v, c}); }
  }
  Named<List<Str>> slots;
  size_t rounds = 0;
  const auto put = [&](const WearDef& w) { auto& l = slots[w.slot]; l.push_back(w.id); rounds = std::max(rounds, l.size()); };
  if (wardrobe) for (const WearDef* w : wearFor(s.id)) put(*w);
  else for (const WearDef& w : s.wear) put(w);
  const auto dressed = [&](const Str& breed, size_t round) {
    AnimalConfig c = of(breed);
    for (const auto& l : slots) c.wear[l.first] = WearPick(l.second[round % l.second.size()]);
    out.push_back({s.id + " " + breed + " dressed " + text(double(round + 1)), c});
  };
  for (size_t r = 0; r < rounds; r++) dressed(first, r);
  if (rounds) for (size_t b = 1; b < s.breeds.size(); b++) dressed(s.breeds.data()[b].first, b % rounds);
  return out;
}

// (`line` and `geometry` of prints.cpp are beside its `main`, so these are this program's own)
Str written(const Str& name, const List<std::pair<Str, Str>>& of) {
  Str out = name;
  for (const auto& e : of) out += "\t" + e.first + ":" + e.second;
  return out;
}
Str arrays(const Str& name, const Geometry& g) {
  Pieces to;
  to.add(name);
  const auto some = [&](const auto& a) { if (!a.empty()) to.add(a); };
  if (!g.color8.empty()) to.add(g.color8);
  else some(g.color);
  some(g.flow);
  some(g.inkId);
  some(g.normal);
  some(g.position);
  some(g.shade);
  some(g.skinIndex);
  some(g.skinWeight);
  some(g.uv);
  return to.index(g.index, g.wide).hash();
}

Str body(const Look& l, Animal& a) {
  const FleshMesh& skin = a.inside().skin;
  List<std::pair<Str, Str>> of{{"body", hash({skin.pos, skin.nor, skin.idx, skin.si, skin.sw})}};
  a.object->traverse([&](const Object3D* o) {
    const auto* m = dynamic_cast<const SkinnedMesh*>(o);
    if (!m) return;
    of.push_back({m->name, arrays(m->name, *m->geometry)});
    if (const Texture& map = m->material->map; map && map->name == "coat" && of.size() == 2) of.push_back({"painted", hash({map->data})});
  });
  // (an outfit goes by its place in the list of what there is: with a garment not written yet it is another one)
  Str worn;
  for (const auto& w : l.config.wear) worn += (worn.empty() ? "" : ",") + w.second.id;
  if (!worn.empty()) of.push_back({"wears", worn});
  return written(l.name, of);
}

Str clips(const Look& l, Animal& a) {
  List<std::pair<Str, Str>> of;
  for (const Str& name : a.clipNames()) {
    const AnimalClipInfo& i = a.info(name);
    const auto clip = a.getClip(name);
    Pieces p;
    Str said = i.label + "|" + i.kind + "|" + (i.loop ? "loop" : "once") + "|" + i.into;
    Doubles numbers{i.duration, i.speed};
    for (const auto& m : i.marks) said += "|" + m.first, numbers.push_back(m.second);
    p.keep(std::move(said)).keep(std::move(numbers));
    for (const auto& t : clip->tracks) p.add(t.name).add(t.times).add(t.values);
    of.push_back({name, p.hash()});
  }
  return written(l.name + " clips", of);
}

int run(int share, int shares, bool wardrobe, const Str& match, const List<Str>& species) {
  int bad = 0, nth = 0;
  bringAll();
  const std::regex wanted(match);
  for (const Str& id : species) for (const Look& l : looksOf(getSpecies(id), wardrobe)) {
    const bool look = std::regex_search(l.name, wanted), move = l.clips && std::regex_search(l.name + " clips", wanted);
    if ((!look && !move) || nth++ % shares != share) continue;
    try {
      Animal a(l.config);
      if (l.again) { AnimalConfig other = l.config; other.seed = 3; { const Animal second(other); } a.set(*l.again); }
      if (look) std::printf("%s\n", body(l, a).c_str());
      if (move) std::printf("%s\n", clips(l, a).c_str());
    } catch (const std::exception& e) {
      std::fprintf(stderr, "%s: %s\n", l.name.c_str(), e.what()), bad = 1;
    }
    std::fflush(stdout);
  }
  return bad;
}
}  // namespace
}  // namespace fx::test

int main(int argc, char** argv) {
  if (argc < 6) return std::fprintf(stderr, "animal_clips share shares wardrobe|own regex species ...\n"), 2;
  try {
    return fx::test::run(std::atoi(argv[1]), std::atoi(argv[2]), fx::Str(argv[3]) == "wardrobe", argv[4], fx::List<fx::Str>(argv + 5, argv + argc));
  } catch (const std::exception& e) {
    return std::fprintf(stderr, "%s\n", e.what()), 1;
  }
}
