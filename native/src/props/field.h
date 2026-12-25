#pragma once
#include "base.h"

namespace fx::props {

/** The flail: how far past the thumb its staff runs, how long its beater is, and the way that lies from the staff's end ([y, z] of the grip). */
inline constexpr struct { double staff = 1.05, beater = 0.5; V2 turn{0.8, -0.6}; } FLAIL;

struct HaftOpts { double swell = 1.25, bow = 0; };
/** A haft along +Y from `y0` to `y1`, oval in section (wider along the prop's Z, the way a blow goes), with a swell at its butt. */
void haft(Sink& sink, const Skin& sk, double r, double y0, double y1, const HaftOpts& o = {});

/** A band round a haft at `y`: an iron ring, a binding. */
inline void collar(Sink& sink, const Skin& sk, double r, double y, double h = 0.014) { cyl(sink, xf({0, y, 0}, {0, 0, 0}, {0.86, 1, 1.14}), r, r, h, sk, 8); }

/** The watering can: how far ahead of the fist the rose is, and how far under it. */
inline constexpr struct { V3 rose{0, -0.02, 0.47}; } WATERINGCAN;
/** An oar: how far out past the thumb it lies in its rowlock. */
inline constexpr struct { double lock = 0.6; } OAR;
/** How far down from the top fist the middle of a paddle's blade is. */
inline constexpr double PADDLE = 1.3;

}  // namespace fx::props
