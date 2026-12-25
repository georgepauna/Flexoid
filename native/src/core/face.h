#pragma once
#include "params.h"
#include "rig.h"

namespace fx {

/**
 * Where the features of a face lie, from the sliders and the rig alone: what a clip, a hand or a look at something has
 * to know of a face that is made (`body/head.cpp`) or came ready made with a game build.
 */

// Stylised, not measured: the eyes sit a little below the middle of the head and the
// lower face is short, which leaves a big cranium and makes room for big eyes.
inline constexpr double FE = 0.461; // eye line, as a fraction of the head height
inline constexpr double FM = 0.184; // mouth line
inline constexpr double FN = 0.269; // base of the nose

/** The shape of an eye by `FaceOptions.eyes`: `EYE_SHAPE.round`, `EYE_SHAPE[face.eyes]`. */
inline constexpr struct EyeShapes {
  // drawn a size up from life: big, readable eyes carry a comic face
  V3 round{0.0148, 0.0084, 0.006};
  V3 tall{0.0146, 0.0102, 0.0066};
  V3 sleepy{0.0148, 0.0062, 0.0054};
  V3 narrow{0.0146, 0.0066, 0.0047};
  const V3& operator[](std::string_view eyes) const;
} EYE_SHAPE;
/** An eye is this much bigger than its shape says, at a slider of 1. */
inline constexpr double EYE_SCALE = 1.17;

struct EyePlace {
  double xc, w, es, tall;
};
/**
 * Where an eye lies on a face 0.235 m high: its middle from the middle of the face, half its width (`w0`: the half
 * width of its shape) and its size against that shape. The sliders say how big the eyes are and how far apart, and a
 * broad face has them further apart; but their inner corners are never in the nose, nor their outer ones round the
 * side of the head: on a narrow face the biggest eyes are as big as there is room for. A caricature's (over 1.3) take
 * some more room either way, and grow taller where they can grow no wider (`tall`: their height against that shape).
 */
EyePlace eyePlace(const BodyParams& P, double w0 = EYE_SHAPE.round[0]);

/**
 * The left eye of a body as it stands in the bind pose, in the rig's own lengths (the right one is its mirror): the
 * middle of its opening, on the front of the ball. What is held up to an eye is brought here (a reach from 'eye', a
 * grip aimed at 'eye'). From the rig alone, so a head that was never drawn has it; within 5 mm of the drawn eye.
 */
Vec3 eyeOf(const Rig& rig);

/**
 * The mouth of a body as it stands in the bind pose, in the rig's own lengths: the middle of the line where the lips
 * meet, on their front. What is drunk from is brought here (a reach from 'mouth', a grip aimed at 'mouth'). From the
 * rig alone, as `eyeOf`; within a millimetre of the drawn lips, whose upper one stands 2 mm further out above it.
 */
Vec3 mouthOf(const Rig& rig);

}  // namespace fx
