// What the areas ask of a whole character.
#include "../Flexoid.h"
#include "../game/pack.h"
#include "areas.h"

namespace fx::test {

std::shared_ptr<const game::GameData> gameBuild(const FlexoidConfig& config, const game::GameOptions& options, bool all) {
  return std::make_shared<const game::GameData>(Flexoid::gameData(config, options, std::nullopt, all ? Flexoid::ALL_OUT : Flexoid::Out{}));
}

List<Str> clipNames() { return Flexoid::animations(); }

}  // namespace fx::test
