// Beards and moustaches (src/parts/beards.ts), and what those of other files are made of.
#pragma once
#include "types.h"
#include "util.h"

namespace fx::parts {

inline const Named<ChannelDef> BEARD{{"main", {.label = "Hair", .color = "@hair", .kind = "hair"}}};

/** Two lobes under the nose. `droop` pulls the ends down, `size` thickens it, `curl` flicks the tips up. */
void moustache(Ctx& c, double size = 1, double droop = 1, double width = 21, double curl = 0);

/**
 * Beard hugging the jaw. `top` is the upper edge (head t) by degrees from the
 * front; it thins out to nothing at its edges so it blends into the cheeks.
 */
void jawBeard(Ctx& c, const Fn<double(double a)>& top, double thick, double reach = 98, double chin = 0.012);

/** How wide a tuft is along its length, 0 to 1. */
double tuftW(double f);
/** Head t (real) of the edge of the jaw at an angle: below it the head turns under. */
double jawT(const Ctx& c, double th);

struct Tuft {
  /** Root and tip: angle round the head and real head t. */
  double th0 = 0, t0 = 0, th1 = 0, t1 = 0;
  /** Half-width, half-height and distance from the skin (head units). */
  double w = 0, h = 0, lift = 0;
  /** Past its tip the tuft hangs down this far and juts forward this far. */
  double hang = 0, fwd = 0;
};
/** One chunky tuft of beard: lies on the face from its root and ends in a point. */
void tuft(Ctx& c, const Tuft& o);

/**
 * Break a jaw beard into tufts: a row down the cheeks and a fringe along the
 * jaw whose points hang clear of it. `len` is how far they hang at the chin.
 */
void jawTufts(Ctx& c, const Fn<double(double a)>& top, double thick, double reach, double len, double chin = 0.012);

/** The upper edge of a full beard, by degrees from the front. */
double FULL_TOP(double a);

namespace beards {
using parts::FRONT, parts::BEARD, parts::moustache, parts::jawBeard, parts::tuftW, parts::jawT, parts::Tuft, parts::tuft, parts::jawTufts, parts::FULL_TOP;
}  // namespace beards

}  // namespace fx::parts
