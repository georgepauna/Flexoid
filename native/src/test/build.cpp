// What the areas ask of a whole character.
#include "../Flexoid.h"
#include "areas.h"

namespace fx::test {

game::GameData gameBuild(const FlexoidConfig& config, const game::GameOptions& options, bool all) { return Flexoid::gameData(config, options, std::nullopt, all ? Flexoid::ALL_OUT : Flexoid::Out{}); }

List<Str> clipNames() { return Flexoid::animations(); }

}  // namespace fx::test
