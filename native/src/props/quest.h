#pragma once
#include "base.h"

namespace fx::props {

/** The banner, along its pole from the fist: its foot, how much of that is in the ground where it stands, the bar the cloth hangs from, and how far that comes down. */
inline constexpr struct { double foot = 0.7, in = 0.2, bar = 1.36, drop = 0.768; } BANNER;

/** The binoculars: how far past the grip the eyepieces end, how far in from the barrel that is held the eyepiece of that side is, and where the middle of that eyepiece is (what `Binoculars` puts to the eye). */
inline constexpr struct { double eye = 0.066, inset = 0.022; V3 face{0.022, 0.066, 0}; } BINOCULARS;

/** The hand drum: how far above the fist the middle of its skin is, and its radius. */
inline constexpr struct { double mid = 0.2, r = 0.14; } HANDDRUM;

/** The hand scales: how far under the fist the beam and the pans hang, and how far out along the beam each pan is. */
inline constexpr struct { double beam = -0.07, pan = -0.27, arm = 0.11; } SCALES;

/** A fiddle from the fist on its neck: how far towards the chin the strings are bowed and how far off the neck's line they are there, how far the end under the jaw is, and how far off its stick the hair of the bow is. */
inline constexpr struct { double bowed = 0.25, string = 0.032, chin = 0.42, hair = 0.016; } FIDDLE;

/** A lute or a guitar from the fist on its neck: how far down the strings the other hand plays them, how far off the neck's line they are there, and how far the middle of the body is. */
inline constexpr struct { double played = 0.42, string = 0.018, middle = 0.38; } LUTE;

/** The whistle: how far past the thumb its mouthpiece ends. */
inline constexpr double WHISTLE = 0.052;

/** The tobacco pipe: how far past the thumb the end of its mouthpiece is. */
inline constexpr double TOBACCOPIPE = 0.125;

}  // namespace fx::props
