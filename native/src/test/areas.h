// The areas of the fingerprints (scripts/dev/prints.ts), as jobs that each give a line or more: each area in a file of its own.
#pragma once
#include "../base.h"
#include "../config.h"
#include "../json.h"
#include "../three/geometry.h"
#include "hash.h"

namespace fx::game { struct GameData; struct GameOptions; }
namespace fx::animals { struct AnimalConfig; }

namespace fx::test {

/** A thing to be made, or a few together; what its lines may be called is known before, so that nothing else has to be made. */
struct Job {
  List<Str> names;
  Fn<List<Str>()> make;
};

List<Job> area_maths();
List<Job> area_configs();
List<Job> area_tiles();
List<Job> area_people();
List<Job> area_chance();
List<Job> area_parts();
List<Job> area_clips();
List<Job> area_props();
List<Job> area_animals();
List<Job> area_deep();
List<Job> area_world();
List<Job> area_export();
List<Job> area_motion();
List<Job> area_hands();
List<Job> area_words();
List<Job> area_definitions();
List<Job> area_three();
List<Job> area_played();
List<Job> area_facets();

/** One line: what it is of, then each array's name and hash. */
Str line(const Str& name, const List<std::pair<Str, Str>>& of);
/** The arrays of a geometry by the names of three.js's attributes, sorted, then its index. */
Pieces& geometry(Pieces& to, const Geometry& g);

/** The lines of a game build (area_people.cpp), and what they may be called. */
List<Str> person(const Str& at, const game::GameData& d);
List<Str> personNames(const Str& at);
/** `Flexoid::gameData`, with every thing the outfit keeps out as an object of its own or none (build.cpp). */
std::shared_ptr<const game::GameData> gameBuild(const FlexoidConfig& config, const game::GameOptions& options, bool all);
/** The names of the clips, in their order (build.cpp). */
List<Str> clipNames();
/** The line of an animal: its flesh, its coat's picture, every mesh (area_animals.cpp). */
Str beast(const Str& name, const animals::AnimalConfig& config);

}  // namespace fx::test
