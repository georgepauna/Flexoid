#pragma once
#include "../gait.h"
#include "../swimmers.h"
#include "index.h"

/**
 * What everything can do that lives in the water without legs, sideways or up and down as its `SwimStyle` says. Lengths
 * are body units (about the length of the animal), the stroke is a gait: `swim` to get about, `swimfast` in a hurry, `time`
 * seconds a beat of an animal of one metre and `stride` how far a beat takes it, tuned in the species' `gaits`.
 * Every clip begins with `adrift`. There is no `Walk` and no `Run`: `Swim` and `SwimFast` stand in for them.
 * A species says `bring_animals_clips_swimmer()` and `using namespace swimmer_clips;`.
 */
namespace fx { void bring_animals_clips_swimmer(); }
namespace fx::animals::swimmer_clips {

/** First in every clip of a swimmer: there is no ground under it, and the head is where this one carries it. */
void adrift(APose& p, const ClipContext& a);
/** How often something goes round in a loop `length` long that would like to go `rate` times a second: whole rounds, or it does not close. */
inline double rounds(const ClipContext& a, double rate) { return max(1, round(a.length * rate)); }
/** The fins at work to stay where it is: the paired ones by turns, the others rippling, `at` in rounds, `much` of what this one does. */
void scull(APose& p, double at, double much = 1);
/** The fins laid along the body (`k` 0 to 1), for speed; under 0 they are spread as wide as they go. */
void fold(APose& p, double k);
/** All of it bent into a curve, degrees from the head to the tail: to its left, and `up`. */
void bow(APose& p, double deg, double up = 0);
/** Breath: the mouth and the gills open and shut, `at` in rounds. */
inline APose& breathe(APose& p, double at, double much = 1) { return p.jaw(much * (3.2 + 3 * wave(at))); }
/** A clip of a swimmer: with `adrift` before it. Your own are made with it too. */
AnimalClip clip(const Str& label, const ClipKind& kind, const ClipLength& length, bool loop, ClipFn fn, const ClipMore& more = {});
/** Hanging in the water: it is never quite still. (`float` in the TypeScript.) */
void float_(APose& p, double u, double much = 1);

struct Leap { double y = 0, up = 0, air = 0, back = 0, v0 = 0; };
/**
 * Up out of the water and back in, for a leap that begins at `from` seconds and would rise `high` units: where it is, how it points,
 * when it is back and how fast it comes out. No body falls faster than 1 g (a small one is let fall slower, or nobody would see it), so what is very big does not get as high in the time there is (`most`).
 */
Leap leap(const ClipContext& a, double t, double from, double high, double most = 1.35);
/** How deep it is round a leap: a dive to `dip` first, up again as fast as it leaves the water, and under it once more after it, until `end`. */
double plunge(const Leap& l, double t, double from, double dip, double end);

const Clips& SWIMMER();

}  // namespace fx::animals::swimmer_clips
