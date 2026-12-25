#pragma once
#include "../crawlers.h"
#include "../gait.h"
#include "index.h"

/**
 * What everything on six, eight or ten legs can do. A species has all of these in its own proportions and its own ways
 * (`CrawlerWays` in crawlers.h, `Manner`, `gaits` from `crawl(6)`), and puts its own in place of those it does another way,
 * through `alive({ … })`. The words that `APose` has not: `point`, `lift`, `bring` (a leg off the ground, going with the
 * body) and `spin`, `show` from crawlers.h, and here `jaws`, `claws`, `wrist`, `palps`, `feel`, `tail` (the hind body),
 * `gaze`, `squat`, `onBack`, `go`, `cases`, `wings`, `aloft`. "F" is what it threatens and works with: its pincers, or its first legs.
 * Flying ones: `.clips = alive(FLYING(), { … })`.
 *
 * A small thing moves in starts: quick, then quite still, and never stops feeling about. Clips here are timed as for a leg
 * half a metre long; a crawler's play about twice as fast.
 *
 * A species says `bring_animals_clips_crawler()` and `using namespace crawler_clips;`. A `side` is 'L', 'R' or both (0).
 */
namespace fx { void bring_animals_clips_crawler(); }
namespace fx::animals::crawler_clips {

using crawlers::frames;

// ---- words -------------------------------------------------------------------------------------------------------------------------------------
/** The jaws open, 0 shut to 1; a fang on them comes out with them. */
APose& jaws(APose& p, double open, char side = 0);
/** The pincers open, degrees from shut. Said once a frame for a claw (`alive` shuts one of which nothing is said). */
APose& claws(APose& p, double open, char side = 0);
struct Wrist { double up = 0, out = 0, over = 0; };
/** A claw turned at the wrist, degrees: up, to its own outside, over (its outer side down). */
APose& wrist(APose& p, const Wrist& o, char side = 0);
struct Bend { double up = 0, out = 0, curl = 0, wave = 0, at = 0; };
/** The antennae: up, out and curled up along their length, degrees, with a wave running out along them. */
APose& feel(APose& p, const Bend& o, char side = 0);
/** The palps, the two small arms by its mouth: the same. */
APose& palps(APose& p, const Bend& o, char side = 0);
struct Hind { double up = 0, left = 0, curl = 0; };
/** The hind body: up, to its left, and curled up along its length; and the thin tail after it. */
APose& tail(APose& p, const Hind& o);
/** Where it looks: as much of it with the head as this kind can, the rest with all of its body over its feet, and the eyes first. */
APose& gaze(APose& p, const Turn& o, double eyes = 0.4);
/** The trunk let down to the ground between its legs, `k` of the way; `all`: whatever `ways.low` says. Say it after the turns of the trunk. */
APose& squat(APose& p, const ClipContext& a, double k, bool all = false);
/** Its legs drawn in against it, `k` of the way, the feet still on the ground: how it rests, and how it makes itself small. */
APose& drawIn(APose& p, double k, double much = 0.34);
/** Over on its back, `k` of the way (over its left side: `way` 1, or its right; a broad one that goes sideways over its hind end), on the ground with whatever is lowest. */
APose& onBack(APose& p, const ClipContext& a, double k, double way, double down);
inline APose& onBack(APose& p, const ClipContext& a, double k, double way = -1) { return onBack(p, a, k, way, smoothstep(0, 0.12, k)); }
/** Its legs curled in over its belly, off the ground, `k` of the way: a dead spider's; `open` 1 has them stretched out from it. */
APose& curlUp(APose& p, double k, double open = 0);
struct Way { double much = 1; bool back = false; double side = 0, turn = 0; bool straight = false; };
/** On its way in a gait (by its name): sideways where this kind goes so, with its left side ahead and its eyes on the way. */
APose& go(APose& p, const ClipContext& a, const Gait& gait, double u, const Way& o = {});
inline APose& go(APose& p, const ClipContext& a, std::string_view gait, double u, const Way& o = {}) { return go(p, a, a.gaits[gait], u, o); }
inline APose& go(APose& p, const ClipContext& a, const char* gait, double u, const Way& o = {}) { return go(p, a, a.gaits[gait], u, o); }
/** The wing cases open, 0 to 1. */
APose& cases(APose& p, double open, char side = 0);
/** The wings: `open` from how they rest (0) to how they are held in flight (1), `up` where in the beat they are, -1 (down) to 1. */
APose& wings(APose& p, double open, double up = 0, char side = 0);
struct Aloft { double up = 0, bank = 0; };
/** In the air, `k` of the way: its nose up, its legs let go of the ground and trailing. */
APose& aloft(APose& p, const ClipContext& a, double k, const Aloft& o = {});
/** What is never still while it lives: `n` rounds of it in a clip's length, `much` of it. */
APose& fidget(APose& p, double u, double n, double much = 1);
/** Breath, as a small thing has it: the hind body swells and sinks. */
APose& breathe(APose& p, double at, double much = 1);
/** A foot taken up and put down again: `k` how far up it is. */
inline APose& tap(APose& p, std::string_view id, double k, double up = 0.5) { return p.shift(id, {.out = -0.1 * k, .up = up * k}); }

/** Clips a crawler can play: what each says is worked out at the end of it (`settle`). Every table of clips goes through this once; what has been through it is left as it is. */
OwnClips alive(const OwnClips& clips);
/** A plan's, with a species' own over them: `alive({ ...FLYING, ...own })`. */
OwnClips alive(const Clips& plan, const OwnClips& own);

// ---- poses several clips share -------------------------------------------------------------------------------------------------------------------------
/** Down on its belly with its legs drawn in, `k` of the way. */
void lie(APose& p, const ClipContext& a, double k);
/** Sat back on its hind end with its front up and its forelegs in its lap, `k` of the way. */
void sit(APose& p, const ClipContext& a, double k);
/** Its mouth down to `y` (leg lengths) over the ground, `k` of the way: the front let down between spread legs. */
void bow(APose& p, const ClipContext& a, double k, double y = 0.12, double nose = 24);
/** The first legs or the pincers up and wide: `k` of the way, `d` a sway of them. */
void menace(APose& p, double k, double d = 0);

const Clips& CRAWLER();
/** For those with wings. A game lifts it off the ground itself; here it hangs in the air where it stood. */
const Clips& FLYING();
/** Where in its beat a wing is, -1 to 1: quicker down than up. */
double beatAt(double t, double rate);

}  // namespace fx::animals::crawler_clips
