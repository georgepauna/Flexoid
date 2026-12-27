#pragma once
#include "../patch.h"
#include "Animal.h"
#include "body.h"

namespace fx::animals {

/** How large a wound is on it, against one on a person of 1.75 m. */
double woundSize(const List<AnimalShape>& shapes);

/**
 * Where an animal may have a wound or a bandage: the places a person has, by the same names, as far as it has such a part.
 * `upperArm` and `forearm` are of its foreleg, `thigh` and `shin` of its hind leg. Blood runs down it as it stands on its feet.
 */
List<PatchPlace> animalPlaces(const Animal& animal, const List<AnimalShape>& shapes);

}  // namespace fx::animals
