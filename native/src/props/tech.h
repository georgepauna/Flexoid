#pragma once
#include "base.h"

namespace fx::props {

/** The camera: where its viewfinder's eyepiece and the middle of its lens are from the grip. */
inline constexpr struct { V3 finder{0.062, 0.052, -0.022}, lens{0.062, 0, 0.05}; } CAMERA;
/** The microphone: how far past the thumb the middle of its head is. */
inline constexpr double MICROPHONE = 0.088;

}  // namespace fx::props
