// Ordinary clothes of every world, and the people in them (src/parts/everyday.ts), as other files use it.
#pragma once
#include "../presets.h"
#include "util.h"

namespace fx { struct FlexoidConfig; }

namespace fx::parts {

/**
 * Ordinary people, dressed from their own world only. They say who they are with `age`, `build` and `frame`
 * and leave the sliders alone, which is the way to write a townsperson.
 */
const Named<EverydayPreset>& EVERYDAY_PRESETS();

struct ApronOpts {
  /** A bib over the chest on a strap round the neck; without one the apron starts at the waist. */
  bool bib;
  /** Hem, metres below the hip joint. */
  double len;
  /** How far round the body the panel reaches to each side (radians). */
  double wrap;
  bool pocket = false;
  /** Rivets at the corners, in this channel. */
  Str rivets = {};
};
/** An apron hanging from the waist: a front panel that swings with the legs, ties knotted at the back. */
void apron(Ctx& c, const ApronOpts& o);

struct PeakOpts { double r1 = 1.68, reach = 57, slope = 0.032; Opt<double> droop = {}; double lift = 0.006; };
/** A stiff peak at the front of a cap, in band units: `reach` degrees to each side, out to radius `r1`. */
void peak(Ctx& c, const Str& channel, double t0, double gap, const PeakOpts& o = {});

}  // namespace fx::parts
