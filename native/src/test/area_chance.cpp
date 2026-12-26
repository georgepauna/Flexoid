// What no preset asks for: people drawn by chance in every style, and animals of any breed, shape, coat and age of what they wear.
#include "../animals/types.h"
#include "../game/data.h"
#include "../random.h"
#include "areas.h"

namespace fx::test {

namespace {
Job somebody(int i) {
  Rng r = rng(9000 + i);
  const StyleOption style = i % 5 < 4 ? StyleOption(STYLE_NAMES[i % 5]) : StyleOption(r());
  const int lod = int(floor(r() * 4));
  const bool own = r() < 0.7;
  game::GameOptions how{.lod = lod, .face = r() < 0.8};
  if (!own) how.atlas = std::array{1024, 512, 256, 256}[lod];
  const bool things = r() < 0.6;
  const Str at = "somebody " + std::to_string(i) + " " + std::to_string(lod);
  return {personNames(at), [=]() -> List<Str> {
    FlexoidConfig config = randomConfig(5000 + i);
    config.style = style;
    // (what is refused, as an atlas that is too small, has to be refused by both)
    try {
      return person(at, *gameBuild(config, how, things));
    } catch (const Refused& e) {
      const Str why = e.what();
      if (startsWith(why, "not written yet")) throw;
      return {line(at, {{"refused", hash({why})}})};
    }
  }};
}

Job animal(int i) {
  Rng r = rng(7000 + i);
  const auto of = [&](const auto& all) { return all.begin()[size_t(floor(r() * double(all.size())))]; };
  const animals::SpeciesDef& s = *of(animals::listSpecies());
  animals::AnimalConfig config{.species = s.id, .style = STYLES.inked};
  config.breed = of(s.breeds).first;
  config.size = 0.8 + r() * 0.5;
  config.seed = i;
  config.detail = 0.3 + r() * 0.3;
  // (the styles of the dial: the faceted look, the last of them, has prints of its own)
  config.style = of(List<Str>(STYLE_NAMES.begin(), STYLE_NAMES.end() - 1));
  config.worn = floor(r() * 4);
  // (which of them first, and then how far each)
  const auto some = [&](const auto& all) {
    List<size_t> at;
    for (size_t k = 0; k < all.size(); k++) if (r() < 0.4) at.push_back(k);
    return at;
  };
  for (const size_t k : some(s.sliders)) {
    const auto& [name, d] = s.sliders.begin()[k];
    config.body[name] = d.min + r() * (d.max - d.min);
  }
  for (const size_t k : some(s.options)) {
    const auto& [name, o] = s.options.begin()[k];
    config.options[name] = of(o.values);
  }
  if (!s.patterns.empty() && r() < 0.5) config.pattern = of(s.patterns);
  const List<const animals::WearDef*> things = animals::wearFor(s.id);
  for (int n = 0; n < 2 && !things.empty(); n++) {
    const animals::WearDef& w = *of(things);
    config.wear[w.slot] = animals::WearPick(w.id);
  }
  const Str name = std::to_string(i) + " " + s.id + " " + config.breed;
  return {{name}, [=] { return List<Str>{beast(name, config)}; }};
}
}  // namespace

List<Job> area_chance() {
  List<Job> out;
  for (int i = 0; i < 96; i++) out.push_back(somebody(i));
  for (int i = 0; i < 64; i++) out.push_back(animal(i));
  return out;
}

}  // namespace fx::test
