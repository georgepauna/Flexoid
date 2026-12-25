#pragma once
#include "index.h"

/** The clips every animal on four legs starts from, and what they are written with. A species says `bring_animals_clips_quadruped()` and `using namespace quadruped_clips;`. */
namespace fx { void bring_animals_clips_quadruped(); }
namespace fx::animals::quadruped_clips {

/** The neck and the tail as this kind carries them about; `run` 0 to 1 from standing to running. */
void carried(APose& p, const ClipContext& a, double run = 0);
/** The weight on one side. */
void lean(APose& p, double side);
/** The tail wagged. */
inline APose& wag(APose& p, double t, double much, double rate) { return p.tail({.left = much * wave(t * rate), .wave = much * 0.5, .at = t * rate, .turns = 0.35}); }
void graze(APose& p, const ClipContext& a, double k, double over = 0.03);
struct Frame { double fore = 0, hips = 0, back = 0, leggy = 0; };
Frame frame(const APose& p);
double low(const APose& p, double k);
void sit(APose& p, double k, const ClipContext& a);
void lie(APose& p, double k);
void down(APose& p, double k);

const Clips& QUADRUPED();

}  // namespace fx::animals::quadruped_clips
