#pragma once
#include "../types.h"

namespace fx::animals {

/** The libraries of clips a species starts from, by `SpeciesDef.plan`. A species includes the file of its plan and calls its `bring_…`, which puts it here. */
const Rec<Clips>& CLIP_PLANS();
void registerPlan(std::string_view name, const Clips& clips);

}  // namespace fx::animals
