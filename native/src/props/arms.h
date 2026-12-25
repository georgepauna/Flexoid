#pragma once
#include "base.h"

namespace fx::props {

/** A grip bound in leather along +Y from `y0` to `y1`, with `n` turns of wire or cord standing proud. */
void bound(Sink& grip, Sink& wire, const Skin& sk, double r, double y0, double y1, int n = 4);
/** The same by the names of its channels: which of two sinks is asked for first decides their order in the thing, and among the arguments of one call that is not said. */
inline void bound(const PropDraw& d, const char* grip, const char* wire, double r, double y0, double y1, int n = 4) {
  Sink& g = d.m(grip);
  bound(g, d.m(wire), d.sk, r, y0, y1, n);
}

/** The pistol: where its muzzle is from the fist, for a flash or a shot that leaves it. */
inline constexpr struct { V3 muzzle{0, 0.062, 0.162}; } PISTOL;
/** The rifle: its muzzle from the fist, and where the other hand has its fore-end. */
inline constexpr struct { V3 muzzle{0, 0.07, 0.74}, fore{0, 0.045, 0.36}; } RIFLE;

}  // namespace fx::props
