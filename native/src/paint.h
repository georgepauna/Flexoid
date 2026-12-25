// A figure's painted colours held against a game's hard light (src/paint.ts).
#pragma once
#include "style.h"

namespace fx {

struct PaintHoldOptions {
  /** How far the paint holds against light stronger than `level`, 0..1: 0 is lit as any material, 1 gets no brighter than at `level`. */
  double hold = 0.6;
  /** The same against light weaker than `level`: the side away from the sun, and night. 0 leaves the dark as dark as the light makes it. */
  double shade = 0.5;
  /**
   * The light the paint is pulled towards: 1 is the light in which a white surface sends back its own colour. The
   * default is the light over the page's turntable on the side that faces its lamp, which is what the paint was made for.
   */
  double level = 2;
  /** What is left of the shine of what is matte, 0..1. Metal, glass and whatever is polished keep theirs. */
  double shine = 0.3;
  /** Undo what the renderer's tone mapping does to the colours, where that can be undone (ACES Filmic). */
  bool tone = true;
  /** The exposure that tone mapping is done at. Default: the renderer's. */
  Opt<double> exposure = {};
};

/**
 * What the ACES Filmic tone mapping has to be given, at exposure 1, for `[r, g, b]` (each 0..1, linear) to come
 * out of it. For a pure colour, one with nothing of the other two in it, that is a little less than nothing of them:
 * it is what the mapping needs, and a float target keeps it.
 */
V3 unAces(const V3& rgb);

/** What a shader that holds the paint is given, once a frame. */
struct PaintUniforms {
  double hold = 0, shade = 0, level = 1, shine = 1;
  /** Whether the tone mapping is undone. */
  bool tone = false;
  double exposure = 1;
};

/**
 * Holds a figure's painted colours in a game that lights it hard: under a strong sun the lit side washes out, every
 * matte surface gets a pale sheen, and a filmic tone mapping greys what is left. `src/paint.ts` puts lines of its own
 * into three.js's shaders, which mean nothing without that library: here are the numbers, and `held` is what those lines do
 * to the light on a surface, for a renderer to do it in its own.
 */
struct PaintHold : PaintHoldOptions {
  PaintHold(const PaintHoldOptions& o = {}) : PaintHoldOptions(o) {}
  /** The light a held surface is shown in, for the light that falls on it: both as levels, 1 being the light in which white sends back its own colour. */
  double shown(double light) const;
  /** What light (diffuse, as a level) on a surface is multiplied by. */
  double held(double light) const;
  /** What is left of the shine of a surface. */
  double shineOf(double metalness, double roughness) const;
  PaintUniforms uniforms(ToneMapping toneMapping = ToneMapping::Neutral, double toneMappingExposure = 1) const;
};

}  // namespace fx
