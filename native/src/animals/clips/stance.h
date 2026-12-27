#pragma once
#include "../types.h"

/** How an animal on four legs stands, lies and has fallen: what its everyday clips (`quadruped.h`) and those of a fight (`fight.h`) both begin from. */
namespace fx::animals::quadruped_clips {

/** Its manner, with what is usual where it says nothing. */
struct Bearing { double neck, head, tail, tailRun, curl, wag, wagRate, graze, bow; };
Bearing M(const ClipContext& a);
/** The neck and the tail as this kind carries them about; `run` 0 to 1 from standing to running. */
void carried(APose& p, const ClipContext& a, double run = 0);
/** How it is made, in its own units: the shoulder and the hips above the ground, the length between them, `leggy`: 1 for a shepherd, a third of that for a dachshund; and `room`: how far it can still go down on its hind legs, 1 for one that stands on them nearly straight, a third for one that crouches already, as a hare does. */
struct Frame { double fore = 0, hips = 0, back = 0, leggy = 0, room = 1; };
Frame frame(const APose& p);
/** Lying on its belly, `k` of the way: the hind legs folded under it, the forelegs out ahead. */
void lie(APose& p, double k);
/** Lying on its side as if thrown there, `k` of the way over (to its right). */
void down(APose& p, double k);

}  // namespace fx::animals::quadruped_clips
