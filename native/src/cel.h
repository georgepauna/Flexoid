#pragma once
#include "materials.h"

namespace fx {

/**
 * How paint takes the light, where the style is a drawn one of its own: a cartoon's flat colour has light and shadow with
 * one hard edge between them, a storybook's paint two soft steps with a warm edge. `src/cel.ts` puts the lines for that
 * into three.js's own shaders; a renderer in C++ has its own, and goes by what the material says of itself.
 * `how` is `Shading::flat` or `Shading::painted`.
 */
Material& celled(Material& m, Shading how);

}  // namespace fx
