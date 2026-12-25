// The ink round a figure, as somebody asks for it (src/ink.ts). The pass that draws it is the renderer's own.
#pragma once
#include "base.h"

namespace fx {

/** The name under which a vertex says which material it is of, for the lines where two meet. */
inline constexpr std::string_view INK_ID = "inkId";

/** Lines that get lighter with distance: as drawn up to `from` metres from the camera, and `least` of that (0 to 1) from `to` metres on. */
struct InkFade {
  double from = 0;
  double to = 0;
  double least = 0;
  bool operator==(const InkFade&) const = default;
};

struct InkOptions {
  /** Line colour. */
  Opt<Str> color = {};
  /** Width of the lines inside the figure, in pixels. */
  Opt<double> thickness = {};
  /** How much heavier the outer silhouette is drawn. */
  Opt<double> silhouette = {};
  /** 0 = lines only where materials meet … 1 = also along every crease. */
  Opt<double> creases = {};
  /** Lines drawn into the hollows of a surface (between muscles, in folds of cloth): 0 = none … 1 = heavy. */
  Opt<double> valleys = {};
  /** How many samples a pixel of the picture has: 4 smooths its edges, 0 is for a weak card. The lines have a smoothing of their own. */
  Opt<int> samples = {};
  /** Left out, a line is as black at any distance, and a crowd far off is more line than colour. */
  Opt<InkFade> fade = {};
  bool operator==(const InkOptions&) const = default;
};

}  // namespace fx
