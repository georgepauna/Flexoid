// What is there, in the order it is registered, and what chance makes of it.
#include "../animals/types.h"
#include "../config.h"
#include "../json.h"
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
/** The same data as JSON with every object's names in the order of the alphabet: a preset says the same whatever order it is written in. */
void ordered(Json& j, const JsonValue& v) {
  switch (v.kind) {
    case JsonValue::Kind::null: j.null(); break;
    case JsonValue::Kind::boolean: j.value(v.boolean); break;
    case JsonValue::Kind::number: j.value(v.number); break;
    case JsonValue::Kind::string: j.value(v.string); break;
    case JsonValue::Kind::list:
      j.openList();
      for (const JsonValue& one : v.list) ordered(j, one);
      j.closeList();
      break;
    case JsonValue::Kind::object: {
      List<const std::pair<Str, JsonValue>*> by;
      for (const auto& field : v.fields) by.push_back(&field);
      std::sort(by.begin(), by.end(), [](const auto* a, const auto* b) { return a->first < b->first; });
      j.open();
      for (const auto* field : by) j.key(field->first), ordered(j, field->second);
      j.close();
    }
  }
}
Str ordered(const JsonValue& v) {
  Json j;
  ordered(j, v);
  return j.out;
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
    List<Str> all;
    for (const auto& [name, config] : PRESETS()) all.push_back(name + ordered(readJson(jsonOf(config))));
    return join(all, "\n");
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
