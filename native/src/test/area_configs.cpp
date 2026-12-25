// What is there, in the order it is registered, and what chance makes of it.
#include "../animals/types.h"
#include "../parts/types.h"
#include "../presets.h"
#include "../props/index.h"
#include "../random.h"
#include "areas.h"

namespace fx::test {

namespace {
/** One line, of one text. */
Job said(const Str& name, const Str& what, Fn<Str()> text) {
  return {{name}, [=] { const Str of = text(); return List<Str>{line(name, {{what, hash({of})}})}; }};
}
}  // namespace

List<Job> area_configs() {
  List<Job> out;
  for (const std::string_view slot : parts::SLOTS)
    out.push_back(said("slot " + Str(slot), "ids", [=] {
      List<Str> ids;
      for (const parts::PartDef* p : parts::listParts(slot)) ids.push_back(p->id);
      return join(ids);
    }));
  out.push_back(said("props", "ids", [] { return join(props::PROP_IDS()); }));
  out.push_back(said("clips", "ids", [] { return join(clipNames()); }));
  out.push_back(said("species", "ids", [] {
    List<Str> ids;
    for (const animals::SpeciesDef* s : animals::listSpecies()) {
      List<Str> breeds;
      for (const auto& [breed, def] : s->breeds) breeds.push_back(breed);
      ids.push_back(s->id + ":" + join(breeds));
    }
    return join(ids);
  }));
  out.push_back(said("presets", "all", [] {
    Json j;
    j.open();
    for (const auto& [name, config] : PRESETS()) j.key(name).raw(jsonOf(config));
    return j.close().out;
  }));
  for (int i = 1; i <= 200; i++) out.push_back(said("random " + std::to_string(i), "json", [=] { return jsonOf(randomConfig(i)); }));
  for (const std::string_view theme : parts::THEMES)
    for (int seed = 1; seed <= 3; seed++)
      out.push_back(said("random " + std::to_string(seed) + " theme " + Str(theme), "json", [=] { return jsonOf(randomConfig(seed, {.theme = Str(theme)})); }));
  for (const Str& world : parts::WORLD_IDS())
    for (int seed = 1; seed <= 3; seed++)
      out.push_back(said("random " + std::to_string(seed) + " world " + world, "json", [=] { return jsonOf(randomConfig(seed, {.world = world})); }));
  return out;
}

}  // namespace fx::test
