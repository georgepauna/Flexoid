// What the things of a file say of themselves, as JSON: three.js's `userData`, which a glTF file has as `extras`.
#pragma once
#include "materials.h"
#include "three/mixer.h"
#include "three/scene.h"

namespace fx {

namespace anim { struct Stance; }  // anim/fit.h

/** What an object says (`UserData`): a carry point, a grip, a prop and its parts, how ink is drawn on a mesh. Empty for one that says nothing, as for all of these. */
Str extrasOf(const Object3D& object);
/** What a material says: its kind, how worn it is, how much shading is painted on it. */
Str extrasOf(const Material& material);
/** What a clip says: its `ClipData`, with everything in the order the TypeScript has it. */
Str extrasOf(const AnimationClip& clip);
/** What the root bone of an exported character says: its measures, under `flexoid`. */
Str extrasOf(const anim::Stance& stance);

/**
 * Where a clip's fields stand in another order in its source than `extrasOf` writes them in, or it says a thing that goes
 * without saying: by the clip's name, then by the place in it (`face.keys.3`, "" for the clip itself), the names in their
 * order; `name=false` for what is only said there. Made by `npx tsx native/test/export.ts --orders`.
 */
const Named<Named<Str>>& CLIP_ORDERS();

}  // namespace fx
