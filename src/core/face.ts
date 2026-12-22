import { Vector3 } from 'three';
import type { FaceOptions } from '../body/body';
import { HH } from './ear';
import { clamp, lerp, smoothstep as ss } from './math';
import type { BodyParams } from './params';
import type { Rig } from './rig';

/**
 * Where the features of a face lie, from the sliders and the rig alone: what a clip, a hand or a look at something has
 * to know of a face that is made (`body/head.ts`) or came ready made with a game build.
 */

// Stylised, not measured: the eyes sit a little below the middle of the head and the
// lower face is short, which leaves a big cranium and makes room for big eyes.
export const FE = 0.461; // eye line, as a fraction of the head height
export const FM = 0.184; // mouth line
export const FN = 0.269; // base of the nose

export const EYE_SHAPE: Record<FaceOptions['eyes'], [number, number, number]> = {
  // drawn a size up from life: big, readable eyes carry a comic face
  round: [0.0148, 0.0084, 0.006],
  tall: [0.0146, 0.0102, 0.0066],
  sleepy: [0.0148, 0.0062, 0.0054],
  narrow: [0.0146, 0.0066, 0.0047],
};
/** An eye is this much bigger than its shape says, at a slider of 1. */
export const EYE_SCALE = 1.17;

/**
 * Where an eye lies on a face 0.235 m high: its middle from the middle of the face, half its width (`w0`: the half
 * width of its shape) and its size against that shape. The sliders say how big the eyes are and how far apart, and a
 * broad face has them further apart; but their inner corners are never in the nose, nor their outer ones round the
 * side of the head: on a narrow face the biggest eyes are as big as there is room for. A caricature's (over 1.3) take
 * some more room either way, and grow taller where they can grow no wider (`tall`: their height against that shape).
 */
export function eyePlace(P: BodyParams, w0 = EYE_SHAPE.round[0]): { xc: number; w: number; es: number; tall: number } {
  const more = clamp((P.eyeSize - 1.3) / 0.5, 0, 1);
  const IN = 0.0115 - 0.002 * more, out = (0.055 + 0.0065 * more) * lerp(1, P.faceWidth, 0.8), k = w0 * (1 - 0.1 * ss(1.12, 1.4, P.cheeks));
  const es = Math.min(EYE_SCALE * P.eyeSize, (out - IN) / (2 * k)), w = k * es;
  return { xc: Math.max(Math.min(0.0326 * P.eyeSpacing * lerp(1, P.faceWidth, 0.6), out - w), w + IN), w, es, tall: lerp(es, EYE_SCALE * P.eyeSize, 0.7 * more) };
}

/**
 * The left eye of a body as it stands in the bind pose, in the rig's own lengths (the right one is its mirror): the
 * middle of its opening, on the front of the ball. What is held up to an eye is brought here (a reach from 'eye', a
 * grip aimed at 'eye'). From the rig alone, so a head that was never drawn has it; within 5 mm of the drawn eye.
 */
export function eyeOf(rig: Rig): Vector3 {
  const U = rig.dims.hh / HH;
  return new Vector3(eyePlace(rig.params).xc * U, rig.dims.chinY + FE * rig.dims.hh, rig.dims.headZ + 0.0855 * U);
}

/**
 * The mouth of a body as it stands in the bind pose, in the rig's own lengths: the middle of the line where the lips
 * meet, on their front. What is drunk from is brought here (a reach from 'mouth', a grip aimed at 'mouth'). From the
 * rig alone, as `eyeOf`; within a millimetre of the drawn lips, whose upper one stands 2 mm further out above it.
 */
export function mouthOf(rig: Rig): Vector3 {
  return new Vector3(0, rig.dims.chinY + FM * rig.dims.hh, rig.dims.headZ + 0.0957 * (rig.dims.hh / HH));
}
