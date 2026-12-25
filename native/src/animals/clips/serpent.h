#pragma once
#include "../gait.h"
#include "../serpents.h"
#include "index.h"

/**
 * What everything can do that lies on the ground its whole length. A clip is drawn on a `Line` (`serpents.h`): lying
 * straight ahead at the start of every frame, made into bones at its end. Lengths are units, `l.long_` all of it; how
 * far a thing of this kind bends, coils and rises is its `SerpentStyle`.
 * A species says `bring_animals_clips_serpent()` and `using namespace serpent_clips;`.
 */
namespace fx { void bring_animals_clips_serpent(); }
namespace fx::animals::serpent_clips {

using serpents::Line;
using LineFn = Fn<void(APose& p, double t, double u, const ClipContext& a, Line& l)>;
/** A clip on a line. Your own are made with it too. */
AnimalClip clip(const Str& label, const ClipKind& kind, const ClipLength& length, bool loop, LineFn fn, const ClipMore& more = {});
/** The end of the tail, which is never quite still. */
Line& twitch(Line& l, double much, double at);
/** The head and what is behind it turned to a side, `long_` units of it, degrees in all: the head goes first. */
Line& peer(Line& l, double left, double long_ = 0.5);
/** Lying in a coil with its head on top, `k` of the way from lying at ease; `down` lays the head right down in the middle to sleep. */
Line& nest(Line& l, double k, double down = 0, double late = 0.6);
/** Raised to threaten, `k` of the way from lying at ease: what stays down goes into a ring behind it, the tighter the more this one is on its guard. */
Line& stand(Line& l, double k, const serpents::Rear& o = {});
/** Gone limp, its belly up from behind the neck: `k` of the way from lying at ease. */
Line& dead(Line& l, double k);
/** Rolled into a ball, the head in the middle under all the rest. */
Line& ball(Line& l, double k);

const Clips& SERPENT();

}  // namespace fx::animals::serpent_clips
