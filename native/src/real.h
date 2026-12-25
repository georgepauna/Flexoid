// What things are made of where the style is a real one (src/real.ts).
#pragma once
#include "textures.h"

namespace fx {

/** The realistic tiles of a kind (`parts::MatKind`) at a wear level: colour, normals, and roughness with metalness; null for what is smooth (glass, eyes, lamps). What is given stays for good. */
const TextureSet* realTextures(std::string_view kind, double wear = 0);
/** The skin's own relief, 0..1: plates under a millimetre, some of them run together, with pores between them. */
double skinGrain(double u, double v);

}  // namespace fx
