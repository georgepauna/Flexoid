// Ready-made characters (src/presets.ts).
#pragma once
#include "config.h"
#include "parts/worlds.h"

namespace fx {

/** Ready-made characters. Use them as-is or as starting points. */
const Named<FlexoidConfig>& PRESETS();
const List<Str>& PRESET_NAMES();

struct PresetGroup {
  parts::WorldId world;
  /** The theme the world's eras come to, as it was when the presets were listed by theme. */
  parts::Theme theme;
  Str label;
  List<Str> names;
  /** The ordinary people among the names. */
  List<Str> everyday;
};
/** The presets by the world they are most at home in, oldest world first, for menus. */
const List<PresetGroup>& PRESET_GROUPS();
/**
 * The groups of presets that belong among what is asked: those of a theme, as ever; of a world by name; or, for an era
 * or a culture, of every world that has it.
 */
List<PresetGroup> presetGroupsIn(const parts::Among& among);

}  // namespace fx
