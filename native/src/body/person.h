#pragma once
#include "../base.h"

namespace fx::body {

/**
 * What a person's face has over the comic's broad forms: the fat and the muscle under the skin, and the folds between
 * them. All of it in metres on a life-size head: `ax` from the middle, `y` over the chin, `turn` degrees round the head.
 */
struct Marks {
  /** The eye: its middle, its line, half its width, and how far its lower lid hangs. */
  double xc = 0, ye = 0, w = 0, hl = 0;
  /** The mouth: its line and half its width; the foot of the nose and the nose's width (1 is usual). */
  double ym = 0, wm = 0, yN = 0, noseW = 0;
  /** 0..1 each: a hard man's bones, age, a child's roundness; and how full the cheeks are (1 is usual). */
  double hard = 0, aged = 0, round = 0, cheeks = 0;
};
double flesh(double ax, double y, double turn, const Marks& m);

}  // namespace fx::body
