#pragma once
#include "index.h"
#include "stance.h"

/** The clips every animal on four legs starts from, and what they are written with. A species says `bring_animals_clips_quadruped()` and `using namespace quadruped_clips;`. */
namespace fx { void bring_animals_clips_quadruped(); }
namespace fx::animals::quadruped_clips {

/** The weight on one side. */
void lean(APose& p, double side);
/** The tail wagged. */
inline APose& wag(APose& p, double t, double much, double rate) { return p.tail({.left = much * wave(t * rate), .wave = much * 0.5, .at = t * rate, .turns = 0.35}); }
void graze(APose& p, const ClipContext& a, double k, double over = 0.03);
double low(APose& p, double k);
void sit(APose& p, double k, const ClipContext& a);

const Clips& QUADRUPED();
/** What one that hunts on four legs has besides: `SneakFast`, a creep for getting nearer in a hurry. */
const Clips& HUNTING();

}  // namespace fx::animals::quadruped_clips
