#include "index.h"

namespace fx::animals {

namespace {
Rec<Clips>& plans() { static Rec<Clips> all; return all; }
}  // namespace

const Rec<Clips>& CLIP_PLANS() { return plans(); }
void registerPlan(std::string_view name, const Clips& clips) { plans()[name] = clips; }

}  // namespace fx::animals
