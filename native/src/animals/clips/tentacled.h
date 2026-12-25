#pragma once
#include "../gait.h"
#include "../tentacled.h"
#include "index.h"

/**
 * What everything can do that is a middle with arms round it. The clips say it on a `Moment` (`tentacled.h`), in the words of its
 * `TentStyle`: `STANDING` is an octopus' (up on its arms), `LYING` a starfish's (flat), `HANGING` a jellyfish's (in the water, whatever
 * hangs from it trailing). A species takes one of them (`TentStyle q = STANDING();`) and says over what it does otherwise.
 * Lengths are the units it is modelled in, `m.skel.high` how high its middle is.
 * A species says `bring_animals_clips_tentacled()` and `using namespace tentacled_clips;`.
 */
namespace fx { void bring_animals_clips_tentacled(); }
namespace fx::animals::tentacled_clips {

using tentacled::Arm;
using tentacled::Moment;
using tentacled::TentStyle;
using TentFn = Fn<void(APose& p, double t, double u, const ClipContext& a, Moment& m)>;
/** A clip on a moment. Your own are made with it too. */
AnimalClip clip(const Str& label, const ClipKind& kind, const ClipLength& length, bool loop, TentFn fn, const ClipMore& more = {});

/** A bone made bigger or smaller, over what is said of it already. */
void grow(APose& p, std::string_view bone, double x, double y, double z);
inline void grow(APose& p, std::string_view bone, double x, double y) { grow(p, bone, x, y, x); }
inline void grow(APose& p, std::string_view bone, double x) { grow(p, bone, x, x, x); }
/** The mantle filled and let go, `at` in rounds: slowly in, faster out; the siphon opens as it empties. */
void breathe(Moment& m, double at, double much = 1);
/** The mantle left behind by what the rest does: degrees it leans back (over 0), to its left, and its end `late` times that. */
void sack(APose& p, double back, double left = 0, double late = 1.4);
/** Where it looks: the head, and the eyes further. */
void gaze(APose& p, double left, double up = 0, double tilt = 0);
/** An arm lying as it likes: winding a little, its tip curled up, no two alike; `wind` and `curl` in shares of what this one does. */
Arm& lie(Arm& a, const Moment& m, double at, double much = 1, double wind = 1, double curl = 1);
struct Step { double way = 0, up = 0; };
/** Where in its step an arm is: `way` 1 as far ahead as it comes to -1, `up` 0 to 1 off the ground. */
Step step(double at, double down);

/** Up on its arms: they arch down to the ground and lie on it from their middle on, the tips curled. */
const TentStyle& STANDING();
/** Level in the water with the arms ahead (a crown at `AHEAD`): a squid, a cuttlefish, a nautilus. Fins or a hem do the work (`m.fins`); away from danger it goes the other way about. */
const TentStyle& LEVEL();
/** Hanging in the water by its bell: a jellyfish. It goes by beating, and what hangs from it comes after. */
const TentStyle& HANGING();
/** Flat on the ground, going on a thousand little feet: a starfish. (What of it is thin and long, `wind` over 20, rows.) */
const TentStyle& LYING();

/** How far a bell is shut, `v` of a beat: in with a snap, out at leisure. */
double squeeze(double v);
/** One beat of a bell, `k` of all it can: its rim folds in, its crown goes up, and what hangs from it streams and then billows. */
void beat(Moment& m, double v, double k = 1);
/** What hangs from a bell: straight down but for a slow wave, no two in step; `wide` how far it stands off (degrees), `stiff` how far it goes with the bell. */
void hangs(Moment& m, double at, double much, double wide = 7, double stiff = 0.25);
/** What lies flat turned about its own middle (`Disc`): `up` degrees up on its edge, the arm behind it on top and its back ahead; `spin` round its own axis; `over` rolled on its back. */
void edge(Moment& m, double up, double spin = 0, double over = 0);

/** (Each of them first looks whether the animal has one by that name of its `own`.) */
const Clips& TENTACLED();
tentacled::Pace gaitOf(const ClipContext& a, std::string_view name);

}  // namespace fx::animals::tentacled_clips
